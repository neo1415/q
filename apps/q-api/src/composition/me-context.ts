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
} from "@capital-q/contracts";
import {
  journeyOf,
  onboardingStateOf,
  resolveOwnContextFrom,
  type ArrivalOwnContext,
  type JourneyView,
  type OwnContextReads,
} from "@capital-q/q-core/arrival";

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
async function journeyViews(api: ApiSession): Promise<JourneyView[]> {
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

export async function readMeContext(
  api: ApiSession,
  wait: (ms: number) => Promise<void> = realWait,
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
  return QMeContextSchema.parse({
    context,
    journey: journeyOf(context, views),
    onboarding,
  });
}

/** `GET /v1/q/me/context` for the person whose verified token this is. */
export type MeContextReader = (accessToken: string) => Promise<QMeContext>;

export function createMeContextReader(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
  wait?: (ms: number) => Promise<void>,
): MeContextReader {
  return (accessToken) =>
    readMeContext(
      {
        baseUrl: apiBaseUrl,
        accessToken,
        fetch: boundedFetch(fetchImpl ?? fetch, API_TIMEOUT_MS),
      },
      wait,
    );
}
