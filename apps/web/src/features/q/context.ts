import "server-only";

import { cache } from "react";

import {
  ApiProblemError,
  getCompany,
  getCurrentInvestorOrganisation,
  getCurrentOnboardingSession,
  getMyOrganisations,
  getQStanding,
  isAbsenceProblem,
  type ApiSession,
} from "@capital-q/api-client";
import { loadWebServerConfig } from "@capital-q/config/web";
import type {
  MyOrganisationDto,
  QOnboardingState,
  QStandingDto,
} from "@capital-q/contracts";
import {
  companyFromMemberships,
  composeOwnContext,
  founderContextLookup,
  investorContextLookup,
  onboardingStateOf,
  ownJourneyOf,
  type ContextLookup,
  type OwnContextReads,
} from "@capital-q/q-core/arrival";

import { getSessionAccessToken } from "@/auth/session";

/**
 * The context this person's Q questions are about (CQ-PRE-REC-001 §7).
 *
 * Resolved on the server, once per request, from what Capital Q already
 * knows: a founder's journey binds a canonical company; an investor's
 * organisation is read through the investor API under their own token.
 * Nothing here is authority — a subject named from this is a request the
 * Q API resolves and authorises again — and nothing here guesses: a person
 * with no company and no investor organisation is `NONE`, and Q still
 * answers generic questions for them. Never "the first row in the database".
 *
 * `NONE` is only ever the API's own answer. When the API could not be
 * asked — the local stack restarting, a proxy answering in its place, a
 * session the API no longer accepts — the answer is still `NONE` for every
 * consumer's purposes, but it is marked `unavailable`, so a page can say
 * "couldn't load" instead of telling a real investor to set up first.
 */
export type OwnContext =
  | {
      readonly kind: "FOUNDER";
      readonly companyId: string;
      /** The company's canonical name, for the context cue. */
      readonly label: string | null;
    }
  | {
      readonly kind: "INVESTOR";
      readonly investorOrganisationId: string;
      readonly label: string | null;
    }
  | {
      readonly kind: "NONE";
      /**
       * Present when Capital Q was not asked successfully, so "no context"
       * is not known to be true. Absent when the API itself said so.
       */
      readonly unavailable?: true;
    };

export async function apiSession(): Promise<ApiSession | null> {
  const { apiBaseUrl } = loadWebServerConfig();
  if (apiBaseUrl === undefined) {
    return null;
  }
  const accessToken = await getSessionAccessToken();
  return accessToken === null ? null : { baseUrl: apiBaseUrl, accessToken };
}

/** The same person's session against the Q API. */
export async function qApiSession(): Promise<ApiSession | null> {
  const { qApiBaseUrl } = loadWebServerConfig();
  if (qApiBaseUrl === undefined) {
    return null;
  }
  const accessToken = await getSessionAccessToken();
  return accessToken === null ? null : { baseUrl: qApiBaseUrl, accessToken };
}

/**
 * Q's standing with this person (founder direction 2026-09-30): their
 * chosen personality and whether Q paused the account. Null when the Q API
 * could not be asked; a pause is then enforced by Q itself, never guessed.
 */
export const resolveQStanding = cache(
  async (): Promise<QStandingDto | null> => {
    const session = await qApiSession();
    if (session === null) return null;
    return getQStanding(session).catch(() => null);
  },
);

/**
 * One lookup's outcome. ABSENT is the API's statement that this person has
 * no such thing; UNAVAILABLE is every other failure (CQ-VERIFY-001, P1).
 * The rule, its retry and the absence codes are q-core's and api-client's
 * (mobile phase 2: one rule for the web and `GET /v1/q/me/context`).
 */
type Lookup<T> = ContextLookup<T>;

type ContextLookups = {
  readonly founder: (session: ApiSession) => Promise<Lookup<OwnContext>>;
  readonly investor: (session: ApiSession) => Promise<Lookup<OwnContext>>;
};

const defaultWait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** The person's organisations, or null when they could not be read. */
type OrganisationsReader = (
  session: ApiSession,
) => Promise<readonly MyOrganisationDto[] | null>;

const readNoOrganisations: OrganisationsReader = () => Promise.resolve(null);

const readMyOrganisations: OrganisationsReader = (session) =>
  getMyOrganisations(session)
    .then((mine) => mine.items)
    .catch(() => null);

// F11/F23: shared with the arrival briefing the Q API assembles.
export { companyFromMemberships };

/** The reads the shared rule asks, each the API's own route for this person. */
function readsFor(
  session: ApiSession,
  wait: (ms: number) => Promise<void>,
  readOrganisations: OrganisationsReader,
): OwnContextReads {
  return {
    founderJourney: () => getCurrentOnboardingSession(session, "founder"),
    myOrganisations: () => readOrganisations(session),
    companyName: (companyId) =>
      getCompany(session, companyId).then((company) => company.canonicalName),
    currentInvestor: () => getCurrentInvestorOrganisation(session),
    isAbsence: isAbsenceProblem,
    wait,
  };
}

function founderLookup(
  wait: (ms: number) => Promise<void>,
  readOrganisations: OrganisationsReader,
): ContextLookups["founder"] {
  // F11: a member who joined (rather than onboarded) has no journey
  // subject; their membership is their context (q-core). The server still
  // authorises every read of that company.
  return (session) =>
    founderContextLookup(readsFor(session, wait, readOrganisations));
}

function investorLookup(
  wait: (ms: number) => Promise<void>,
): ContextLookups["investor"] {
  return (session) =>
    investorContextLookup(readsFor(session, wait, readNoOrganisations));
}

/**
 * A person who is both (rare, and legitimate) is treated as the founder of
 * the company they are onboarding: that is the context whose evidence and
 * Q Knowledge exist. If neither resolves, Q has no subject and says so.
 *
 * Exported for the regression test; pages use `resolveOwnContext`.
 */
export async function resolveOwnContextWith(
  session: ApiSession | null,
  lookups: ContextLookups = {
    founder: founderLookup(defaultWait, readMyOrganisations),
    investor: investorLookup(defaultWait),
  },
): Promise<OwnContext> {
  if (session === null) {
    return { kind: "NONE" };
  }
  // Both at once (founder live 2026-09-29: every click waited on these one
  // after the other); founder still wins when both exist.
  const [founder, investor] = await Promise.all([
    lookups.founder(session),
    lookups.investor(session),
  ]);
  // Founder first; a person whose lookups both failed is not known to be
  // nobody (q-core composeOwnContext).
  return composeOwnContext(founder, investor);
}

/** Test seam: the lookups with an injectable pause. */
export function createContextLookups(
  wait: (ms: number) => Promise<void>,
  readOrganisations: OrganisationsReader = readNoOrganisations,
): ContextLookups {
  return {
    founder: founderLookup(wait, readOrganisations),
    investor: investorLookup(wait),
  };
}

/** The person's companies and firms, read once per render (switcher + context). */
export const resolveMyOrganisations = cache(
  async (): Promise<readonly MyOrganisationDto[]> => {
    const session = await apiSession();
    if (session === null) return [];
    return (await readMyOrganisations(session)) ?? [];
  },
);

/**
 * Both journeys' current sessions, asked side by side and once per render
 * (L1 latency sweep, 2026-10-06: the app layout asked founder, then
 * investor, one after the other on every page, ~180 ms each hosted, and
 * the setup check asked the same two again). Founder first, as before.
 */
const currentOnboardingViews = cache(async () => {
  const session = await apiSession();
  if (session === null) return null;
  return Promise.all(
    (["founder", "investor"] as const).map(async (journey) => {
      try {
        const value = await getCurrentOnboardingSession(session, journey);
        return { journey, view: { status: "fulfilled", value } as const };
      } catch (reason: unknown) {
        return { journey, view: { status: "rejected", reason } as const };
      }
    }),
  );
});

/**
 * The person's own journey: the one they started first (production
 * re-test 2026-10-28). The rule is q-core's, shared with the Q API.
 */
export { ownJourneyOf };

/**
 * The person's journey for routing: their founder or investor context when
 * they have one, else the onboarding they started first, else null (only
 * then is the welcome choice theirs to make).
 */
export const resolveOwnJourney = cache(
  async (): Promise<"founder" | "investor" | null> => {
    const context = await resolveOwnContext();
    if (context.kind === "FOUNDER") return "founder";
    if (context.kind === "INVESTOR") return "investor";
    const views = await currentOnboardingViews();
    return views === null ? null : ownJourneyOf(views);
  },
);

/**
 * The journey this person started and has not finished, if any: Home offers
 * the way back in ("Continue setup"), because once a company or investor
 * organisation exists the setup paths for a stranger are no longer shown
 * (CQ-PRE-REC-001 §22, §43–§44). Founder first, as for the context.
 */
export const resolveUnfinishedSetup = cache(
  async (): Promise<"founder" | "investor" | null> => {
    const views = await currentOnboardingViews();
    if (views === null) {
      return null;
    }
    // A rejection is no such journey for this person: a normal state. Of
    // two, the one they started first is theirs (a stray second session,
    // opened by a redirect, is not their setup).
    const own = ownJourneyOf(views);
    return own !== null && ownJourneyOf(views, ["ACTIVE"]) === own ? own : null;
  },
);

/**
 * Where this person stands with onboarding (founder direction 2026-09-30:
 * "the user must always onboard"). DONE once either journey completed, or
 * when an account from before onboarding existed has a context and no
 * session at all. UNKNOWN when Capital Q could not be asked: routing then
 * never traps anybody.
 */
export type OnboardingState = QOnboardingState;

export const resolveOnboardingState = cache(
  async (): Promise<OnboardingState> =>
    // q-core's rule, shared with `GET /v1/q/me/context`: completed is DONE;
    // their own active journey is UNFINISHED unless they work in a team
    // they did not create (F11); a failed read other than "none" (404) is
    // UNKNOWN; no setup at all is NEW only without a context.
    onboardingStateOf({
      views: await currentOnboardingViews(),
      isNone: (reason) =>
        reason instanceof ApiProblemError && reason.status === 404,
      organisations: () => resolveMyOrganisations(),
      context: () => resolveOwnContext(),
    }),
);

/** Where somebody who has not finished onboarding continues it, with Q. */
export function onboardingPath(state: OnboardingState): string | null {
  if (state.kind === "UNFINISHED") {
    // F15: resuming opens the screen they were on (the form), never live
    // voice nobody asked for; "Talk it through" is the explicit way in.
    return `/onboarding/${state.journey}?from=home`;
  }
  return state.kind === "NEW" ? "/welcome" : null;
}

/**
 * Whether the app shell holds the person to the way in (owner 2026-10-16:
 * the app is fully usable with setup incomplete). Only somebody who has
 * not started a journey at all is held, to the welcome; an unfinished
 * setup keeps the whole shell.
 */
export function onboardingGate(state: OnboardingState): string | null {
  return state.kind === "NEW" ? onboardingPath(state) : null;
}

export const resolveOwnContext = cache(async (): Promise<OwnContext> =>
  resolveOwnContextWith(await apiSession(), {
    // The switcher's own read, shared within the render.
    founder: founderLookup(defaultWait, () => resolveMyOrganisations()),
    investor: investorLookup(defaultWait),
  }),
);
