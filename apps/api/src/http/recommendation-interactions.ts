import type { FastifyInstance, FastifyRequest } from "fastify";

import {
  DISCOVERY_PASSED_PATH,
  DISCOVERY_INTERACTIONS_PATH,
  DISCOVERY_SAVED_PATH,
  InteractionRecordedDtoSchema,
  parseContract,
  RecordInteractionRequestSchema,
  SavedCompaniesDtoSchema,
  type SavedCompanyPreviewDto,
} from "@capital-q/contracts";
import type {
  InteractionCommand,
  InteractionOutcome,
  InteractionSignalService,
} from "@capital-q/discovery";

import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * `/v1/discovery` interactions (CQ-REC-008 D; doc 19 §66–§69).
 *
 * Decisions get explicit commands on a named company, so a request cannot
 * change its own meaning: `/save`, `/unsave`, `/pass`. Observations get one
 * bounded ingest whose `type` admits exactly four values.
 *
 * What is deliberately not here is a single `POST /interactions` taking an
 * open type plus the caller's own tenant, organisation and rank. That
 * endpoint is how an analytics dump becomes an authorisation hole, and
 * there is no field on any request below for an organisation, a position
 * or a ranking version — the server resolves all three.
 *
 * Every refusal is the same 404. A slate that is not yours, a company you
 * may no longer see and a company that never existed must be
 * indistinguishable, or the endpoint becomes a way to ask which is which.
 */

export type RecommendationInteractionRoutesDependencies =
  ActorContextDependencies & {
    readonly interactions: InteractionSignalService;
    /**
     * Mobile loaders (audit item 4): Saved and Passed as preview rows,
     * read in one batch under the company's network-preview rule. Absent,
     * or failing: identities only, as before.
     */
    readonly previews?:
      | ((
          actor: ReturnType<typeof getActorContext>,
          companyIds: readonly string[],
        ) => Promise<ReadonlyMap<string, SavedCompanyPreviewDto>>)
      | undefined;
  };

const SAVED_DEFAULT_LIMIT = 50;

/** The ids, then the rows the reader may still see, in the same order. */
async function savedAnswer(
  previews: RecommendationInteractionRoutesDependencies["previews"],
  actor: ReturnType<typeof getActorContext>,
  companyIds: readonly string[],
): Promise<unknown> {
  const rows =
    previews === undefined
      ? null
      : await previews(actor, companyIds).catch(() => null);
  return SavedCompaniesDtoSchema.parse({
    companyIds: [...companyIds],
    ...(rows === null
      ? {}
      : {
          items: companyIds.flatMap((id) => {
            const row = rows.get(id);
            return row === undefined ? [] : [row];
          }),
        }),
  });
}

/** One shape for every answer, so no route leaks what another refuses. */
function answer(
  outcome: InteractionOutcome,
  reply: { callNotFound: () => void },
): unknown {
  if (outcome.kind !== "RECORDED") {
    reply.callNotFound();
    return undefined;
  }
  return InteractionRecordedDtoSchema.parse({
    recorded: true,
    deduplicated: outcome.deduplicated,
    // Only what the person can already see on their own screen. No rank,
    // no ranking version, no score: telling a caller what the server
    // resolved hands them the vocabulary to forge it next time.
    state:
      outcome.state === undefined
        ? null
        : { saved: outcome.state.saved, passed: outcome.state.passed },
  });
}

export function registerRecommendationInteractionRoutes(
  app: FastifyInstance,
  dependencies: RecommendationInteractionRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const interactions = dependencies.interactions;

  const commandFrom = (
    request: FastifyRequest,
    companyId: string,
    body: {
      readonly clientEventId: string;
      readonly sessionId?: string | undefined;
      readonly slateId?: string | undefined;
      readonly surface:
        | "RECOMMENDATION_FEED"
        | "COMPANY_PROFILE"
        | "SAVED_LIST"
        | "SEARCH"
        | "Q_CONVERSATION";
    },
  ): InteractionCommand => ({
    actor: getActorContext(request),
    companyId,
    surface: body.surface,
    clientEventId: body.clientEventId,
    ...(body.sessionId === undefined ? {} : { sessionId: body.sessionId }),
    ...(body.slateId === undefined ? {} : { slateId: body.slateId }),
  });

  // Observations: what the client saw. Bounded by the schema, and the four
  // types it admits are the four a client is allowed to report.
  app.post(
    DISCOVERY_INTERACTIONS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const input = parseContract(
        RecordInteractionRequestSchema,
        request.body,
        "The interaction is not valid.",
      );
      const outcome = await interactions.observe(input.type, {
        ...commandFrom(request, input.companyId, input),
        ...(input.mediaAssetId === undefined
          ? {}
          : { mediaAssetId: input.mediaAssetId }),
        ...(input.watchMilestone === undefined
          ? {}
          : { watchMilestone: input.watchMilestone }),
      });
      void reply.header("Cache-Control", "no-store");
      return answer(outcome, reply);
    },
  );

  // Decisions (Save, Unsave, Pass, Undo pass) are declared once in the
  // app's action registry (ADR 0040); their routes, each on its own path,
  // are generated from it (http/app-actions.ts), as Q's tools are.

  // The Saved section. Identities only: a company that has since become
  // private must not leak because it was once saved, so the caller reads
  // it back through the ordinary company path, which re-checks disclosure.
  app.get(
    DISCOVERY_SAVED_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const actor = getActorContext(request);
      const companyIds = await interactions.savedCompanyIds({
        actor,
        limit: SAVED_DEFAULT_LIMIT,
      });
      void reply.header("Cache-Control", "no-store");
      return savedAnswer(dependencies.previews, actor, companyIds);
    },
  );

  // The Passed section (doc 19 §68), for Undo pass. Same shape and the same
  // rule as Saved: identities only, read back through the company path.
  app.get(
    DISCOVERY_PASSED_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const actor = getActorContext(request);
      const companyIds = await interactions.passedCompanyIds({
        actor,
        limit: SAVED_DEFAULT_LIMIT,
      });
      void reply.header("Cache-Control", "no-store");
      return savedAnswer(dependencies.previews, actor, companyIds);
    },
  );
}
