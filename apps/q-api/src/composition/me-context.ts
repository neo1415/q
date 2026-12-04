import {
  ApiProblemError,
  getCompany,
  getCurrentInvestorOrganisation,
  getCurrentOnboardingSession,
  getMyOrganisations,
  isAbsenceProblem,
  type ApiSession,
} from "@capital-q/api-client";
import {
  QMeContextSchema,
  type MyOrganisationDto,
  type QMeContext,
  type QMeContextQuery,
} from "@capital-q/contracts";
import {
  decideArrival,
  journeyOf,
  onboardingStateOf,
  resolveOwnContextFrom,
  type ArrivalOwnContext,
  type JourneyView,
  type OwnContextReads,
} from "@capital-q/q-core/arrival";

import { intendedJourneyFromToken } from "../voice/interview-steps.js";

/**
 * Who the person acts as (mobile phase 2, owner 4 Dec 2026), read through
 * the Capital Q API's public contracts under the person's own bearer token.
 * The rule is q-core's (`resolveOwnContextFrom`, `onboardingStateOf`), the
 * same one the web's pages and the arrival briefing use; nothing here takes
 * an actor, tenant or organisation from the request. No model is called.
 */

/** The Capital Q API's own per-request bound. */
const API_TIMEOUT_MS = 6_000;

/** Network fetch bounded per request, so an abandoned read stops too. */
export function boundedFetch(base: typeof fetch, ms: number): typeof fetch {
  return (url, init) =>
    base(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(ms) });
}

const realWait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** The context reads, each the Capital Q API's own route for this person. */
export function ownContextReadsFor(
  api: ApiSession,
  wait: (ms: number) => Promise<void> = realWait,
): OwnContextReads {
  return {
    founderJourney: () => getCurrentOnboardingSession(api, "founder"),
    myOrganisations: () =>
      getMyOrganisations(api)
        .then((list) => list.items)
        .catch(() => null),
    companyName: (companyId) =>
      getCompany(api, companyId).then((company) => company.canonicalName),
    currentInvestor: () => getCurrentInvestorOrganisation(api),
    isAbsence: isAbsenceProblem,
    wait,
  };
}

/** Both journeys' current setup sessions; a failed read is kept as such. */
export async function journeyViews(api: ApiSession): Promise<JourneyView[]> {
  return Promise.all(
    (["founder", "investor"] as const).map(async (journey) => {
      try {
        const value = await getCurrentOnboardingSession(api, journey);
        return { journey, view: { status: "fulfilled", value } as const };
      } catch (reason: unknown) {
        return { journey, view: { status: "rejected", reason } as const };
      }
    }),
  );
}

/** What the device told the read, and the journey the account chose. */
export type MeContextDevice = {
  readonly query?: QMeContextQuery | undefined;
  /** The journey chosen at registration, from the verified token. */
  readonly intendedJourney?: "founder" | "investor" | null | undefined;
};

export async function readMeContext(
  api: ApiSession,
  wait: (ms: number) => Promise<void> = realWait,
  device: MeContextDevice = {},
): Promise<QMeContext> {
  const reads = ownContextReadsFor(api, wait);
  let organisations: Promise<readonly MyOrganisationDto[]> | null = null;
  const organisationsOnce = () =>
    (organisations ??= reads.myOrganisations().then((mine) => mine ?? []));
  const [context, views] = await Promise.all([
    resolveOwnContextFrom({ ...reads, myOrganisations: organisationsOnce }),
    journeyViews(api),
  ]);
  const onboarding = await onboardingStateOf({
    views,
    isNone: (reason) =>
      reason instanceof ApiProblemError && reason.status === 404,
    organisations: organisationsOnce,
    context: (): Promise<ArrivalOwnContext> => Promise.resolve(context),
  });
  const query = device.query ?? {};
  return QMeContextSchema.parse({
    context,
    journey: journeyOf(context, views),
    onboarding,
    // Page loaders item 5: where they go on arrival, by q-core's rule. The
    // account's own choice of journey first, then the sign-up path's.
    arrival: decideArrival({
      state: onboarding,
      again: query.again === "1",
      workspaces: await organisationsOnce(),
      workspaceChosen: query.workspaceChosen === "1",
      intendedJourney: device.intendedJourney ?? query.journey ?? null,
    }),
  });
}

/** `GET /v1/q/me/context` for the person whose verified token this is. */
export type MeContextReader = (
  accessToken: string,
  query?: QMeContextQuery,
) => Promise<QMeContext>;

export function createMeContextReader(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
  wait?: (ms: number) => Promise<void>,
): MeContextReader {
  return (accessToken, query) =>
    readMeContext(
      {
        baseUrl: apiBaseUrl,
        accessToken,
        fetch: boundedFetch(fetchImpl ?? fetch, API_TIMEOUT_MS),
      },
      wait,
      { query, intendedJourney: intendedJourneyFromToken(accessToken) },
    );
}
