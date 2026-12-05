import type { FastifyInstance } from "fastify";

import {
  CAPITAL_OBJECTIVE_CURRENT_SEGMENT,
  CAPITAL_OBJECTIVES_SUFFIX,
  CapitalObjectiveDtoSchema,
  COMPANIES_PATH,
  CompanyDtoSchema,
  INVESTOR_MANDATES_SUFFIX,
  InvestorMandateDtoSchema,
  INVESTORS_CURRENT_PATH,
  INVESTORS_PATH,
  InvestorOrganisationDtoSchema,
  ListInvestorMandatesResponseSchema,
  ME_PROFILE_ANSWERS_PATH,
  MY_ORGANISATIONS_PATH,
  MyOrganisationsDtoSchema,
  ONBOARDING_CURRENT_SEGMENT,
  ONBOARDING_PATH,
  ONBOARDING_SESSIONS_SEGMENT,
  OnboardingSessionViewSchema,
  PROFILE_ANSWERS_TAXONOMY_IDS_MAX,
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  ProfileAnswersDtoSchema,
  ProfileAnswersQuerySchema,
  type CapitalObjectiveDto,
  type InvestorMandateDto,
  type OnboardingSessionView,
  type ProfileAnswersPart,
} from "@capital-q/contracts";
import { FOUNDER_STEPS } from "@capital-q/founder-onboarding";
import { INVESTOR_STEPS } from "@capital-q/investor-onboarding";
import {
  TaxonomyNodeIdSchema,
  type TaxonomyQueryPort,
} from "@capital-q/taxonomy";
import {
  resolveOwnContextFrom,
  type OwnContextReads,
} from "@capital-q/q-core/arrival";

import {
  requireOnboardingActorHook,
  type OnboardingActorDependencies,
} from "../security/onboarding-actor.js";
import {
  ownReader,
  ownReadRefused,
  segment,
  type OwnRead,
} from "./own-reads.js";

/**
 * `GET /v1/me/profile/answers` (mobile page loaders, item 10; was the web
 * `/profile` page's `loadProfileAnswers`). Every fact is this app's own
 * route asked in process under the caller's own token, so each owner's
 * authorization runs as for a direct call; the side they act for is
 * resolved as `GET /v1/q/me/context` resolves it (q-core). Taxonomy names
 * are reference data, read in one batch rather than one read per node.
 */
export type ProfileAnswersRoutesDependencies = OnboardingActorDependencies & {
  /**
   * Taxonomy nodes by id, in one read (reference data). Absent or failing:
   * no labels, and LABELS is named unavailable.
   */
  readonly taxonomyNodes?:
    | ((
        ids: readonly string[],
      ) => Promise<
        readonly { readonly id: string; readonly displayName: string }[]
      >)
    | undefined;
};

/** Steps whose answers name taxonomy nodes (the web profile's own list). */
const TAXONOMY_STEP_KEYS: ReadonlySet<string> = new Set([
  FOUNDER_STEPS.categories,
  INVESTOR_STEPS.geography,
  INVESTOR_STEPS.sectors,
  INVESTOR_STEPS.sectorsAvoid,
  INVESTOR_STEPS.businessModels,
  INVESTOR_STEPS.customerTypes,
  INVESTOR_STEPS.sectorExclusions,
]);

/** The taxonomy ids the answers name (at most 40), in answer order. */
export function profileTaxonomyIds(
  view: OnboardingSessionView,
): readonly string[] {
  const ids = new Set<string>();
  for (const response of view.responses) {
    if (
      TAXONOMY_STEP_KEYS.has(response.stepKey) &&
      response.value.type === "RESOURCE_REFERENCE"
    ) {
      for (const id of response.value.resourceIds) ids.add(id);
    }
  }
  return [...ids].slice(0, PROFILE_ANSWERS_TAXONOMY_IDS_MAX);
}

const noWait = (): Promise<void> => Promise.resolve();

function contextReads(read: OwnRead): OwnContextReads {
  return {
    founderJourney: () =>
      read(currentSession("founder"), OnboardingSessionViewSchema),
    myOrganisations: () =>
      read(MY_ORGANISATIONS_PATH, MyOrganisationsDtoSchema)
        .then((list) => list.items)
        .catch(() => null),
    companyName: (companyId) =>
      read(`${COMPANIES_PATH}/${segment(companyId)}`, CompanyDtoSchema).then(
        (company) => company.canonicalName,
      ),
    currentInvestor: () =>
      read(INVESTORS_CURRENT_PATH, InvestorOrganisationDtoSchema),
    isAbsence: ownReadRefused,
    // In process: a second ask straight away (no network to wait out).
    wait: noWait,
  };
}

function currentSession(journey: "founder" | "investor"): string {
  return `${ONBOARDING_PATH}${ONBOARDING_SESSIONS_SEGMENT}${ONBOARDING_CURRENT_SEGMENT}?journeyType=${journey}`;
}

/** Not there (a refusal) is null; anything else is thrown. */
async function orAbsent<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error: unknown) {
    if (ownReadRefused(error)) return null;
    throw error;
  }
}

async function activeMandate(
  read: OwnRead,
  investorOrganisationId: string,
): Promise<InvestorMandateDto | null> {
  const base = `${INVESTORS_PATH}/${segment(investorOrganisationId)}${INVESTOR_MANDATES_SUFFIX}`;
  const page = await read(
    `${base}?status=ACTIVE&limit=1`,
    ListInvestorMandatesResponseSchema,
  );
  const first = page.items[0];
  if (first === undefined) return null;
  return read(`${base}/${segment(first.id)}`, InvestorMandateDtoSchema);
}

export function registerProfileAnswersRoutes(
  app: FastifyInstance,
  dependencies: ProfileAnswersRoutesDependencies,
): void {
  const withPerson = requireOnboardingActorHook(dependencies);

  app.get(
    ME_PROFILE_ANSWERS_PATH,
    { onRequest: withPerson },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      if (!ProfileAnswersQuerySchema.safeParse(request.query ?? {}).success) {
        const problem = createProblemDetails({
          code: "VALIDATION_FAILED",
          requestId: request.id,
          detail: "The request is not valid.",
        });
        return reply
          .status(problem.status)
          .type(PROBLEM_CONTENT_TYPE)
          .send(problem);
      }
      const read = ownReader(app, request);
      const context = await resolveOwnContextFrom(contextReads(read));
      if (context.kind === "NONE") {
        return ProfileAnswersDtoSchema.parse({
          status: context.unavailable === true ? "UNAVAILABLE" : "NONE",
        });
      }
      const journey = context.kind === "FOUNDER" ? "founder" : "investor";
      const unavailable = new Set<ProfileAnswersPart>();
      const part = <T>(
        name: ProfileAnswersPart,
        promise: Promise<T | null>,
      ): Promise<T | null> =>
        promise.catch(() => {
          unavailable.add(name);
          return null;
        });

      const [view, objective, mandate] = await Promise.all([
        orAbsent(read(currentSession(journey), OnboardingSessionViewSchema))
          // Unreadable (not absent): the whole answer is unavailable.
          .catch(() => undefined),
        context.kind === "FOUNDER"
          ? part<CapitalObjectiveDto>(
              "OBJECTIVE",
              orAbsent(
                read(
                  `${COMPANIES_PATH}/${segment(context.companyId)}${CAPITAL_OBJECTIVES_SUFFIX}${CAPITAL_OBJECTIVE_CURRENT_SEGMENT}`,
                  CapitalObjectiveDtoSchema,
                ),
              ),
            )
          : Promise.resolve(null),
        context.kind === "INVESTOR"
          ? part("MANDATE", activeMandate(read, context.investorOrganisationId))
          : Promise.resolve(null),
      ]);

      if (view === undefined) {
        return ProfileAnswersDtoSchema.parse({ status: "UNAVAILABLE" });
      }
      if (view === null && objective === null) {
        return ProfileAnswersDtoSchema.parse({ status: "NONE" });
      }

      const ids = view === null ? [] : profileTaxonomyIds(view);
      const labels: Record<string, string> = {};
      if (ids.length > 0) {
        const nodes =
          dependencies.taxonomyNodes === undefined
            ? null
            : await dependencies.taxonomyNodes(ids).catch(() => null);
        if (nodes === null) unavailable.add("LABELS");
        for (const node of nodes ?? []) labels[node.id] = node.displayName;
      }

      return ProfileAnswersDtoSchema.parse({
        status: "READ",
        journey,
        session: view,
        completed: view?.session.status === "COMPLETED",
        labels,
        mandate,
        objective,
        unavailable: [...unavailable].sort(),
      });
    },
  );
}

/** The batch reader over the taxonomy query port (ids that are not node ids are skipped). */
export function taxonomyNodesFrom(
  query: Pick<TaxonomyQueryPort, "findNodesByIds">,
): NonNullable<ProfileAnswersRoutesDependencies["taxonomyNodes"]> {
  return async (ids) => {
    const nodeIds = ids.flatMap((id) => {
      const parsed = TaxonomyNodeIdSchema.safeParse(id);
      return parsed.success ? [parsed.data] : [];
    });
    if (nodeIds.length === 0) return [];
    return query.findNodesByIds(nodeIds);
  };
}
