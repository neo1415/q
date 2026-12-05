import {
  discoverCompanies,
  getChatThread,
  getCompanyDeck,
  getFitProfiles,
  getQApproval,
  getQWorkSince,
  getReadiness,
  getWorkforceJob,
  listInvestorRelationships,
  listNotifications,
  listPendingQApprovals,
  listQWorkDone,
  listWorkforceJobs,
  localiseWords,
  type ApiSession,
} from "@capital-q/api-client";
import {
  ArrivalSnapshotSchema,
  fitScoreOutOf10,
  Q_ARRIVAL_SNAPSHOT_PATH,
  Q_ATTENTION_PATH,
  QAttentionReportSchema,
  type ArrivalBriefing,
  type ArrivalBriefingRequest,
  type ArrivalMatches,
  type ArrivalSnapshot,
  type FitProfileDto,
  type QAttentionReport,
  type ReadinessDto,
} from "@capital-q/contracts";
import {
  ARRIVAL_MATCHES_MAX,
  deckReviewHref,
  matchOpinion,
  newMatchesFor,
  pendingDeckSections,
  readArrival,
  resolveOwnContextFrom,
  type ArrivalOwnContext,
  type ArrivalReads,
} from "@capital-q/q-core/arrival";

import { signupContextFromToken } from "../voice/interview-steps.js";
import { assembleHomeBlock, homeReadsFor } from "./home-block.js";
import {
  boundedFetch,
  createMeContextReader,
  ownContextReadsFor,
} from "./me-context.js";
import { createRoomCardReader } from "./room-cards.js";
import { createSearchPaletteReader } from "./search-palette.js";
import { createExploreSearchReader } from "./explore-search.js";

/**
 * The arrival briefing, assembled by the Q API (mobile phase 2, owner
 * decision 4 Dec 2026), so a phone and the web are told the same thing.
 *
 * Every source is read through its owner's public contract under the
 * person's own bearer token, exactly as the web read it: the Capital Q
 * API's over HTTP, and the Q API's own routes in process (Fastify
 * `inject`, so the same authentication, Context Firewall, plan and role
 * checks run as for any caller). Nothing reads another context's tables,
 * and nothing here takes an actor, tenant or organisation from the
 * request: the token is the only identity, and every owner verifies it.
 *
 * The composition itself (what is said first, ordering, wording) is
 * q-core's `readArrival`; a read that fails or runs past its budget is
 * absent there (unknown stays unknown). No model is called.
 */

export type ArrivalBriefingSources = {
  /** The Capital Q API's base URL (CQ_API_URL). */
  readonly apiBaseUrl: string;
  /** Network fetch for the Capital Q API (test seam). */
  readonly fetch?: typeof fetch | undefined;
};

/** Q.01: the questions put beside Q at once. */
const QUESTIONS_MAX = 5;
/** How far into the slate the arrival looks for new matches. */
const SLATE_LOOK = 20;
/** Recent jobs read in full, as the Work page reads them. */
const JOBS_SHOWN = 6;
/** The Capital Q API's own per-request bound (the per-source budget). */
const API_TIMEOUT_MS = 6_000;

/** The canonical fit out of 10 Q and Discover order by; null when none. */
function scoreOf(profile: FitProfileDto | null): number | null {
  const shown = profile === null ? null : fitScoreOutOf10(profile);
  return shown === null ? null : Number(shown);
}

/**
 * The context the arrival is about, by the one rule the web and
 * `GET /v1/q/me/context` share (q-core `resolveOwnContextFrom`).
 */
export function resolveArrivalContext(
  api: ApiSession,
  wait?: (ms: number) => Promise<void>,
): Promise<ArrivalOwnContext> {
  return resolveOwnContextFrom(ownContextReadsFor(api, wait));
}

/** Stored questions in the language the person reads, as the web did. */
async function inTheirLanguage(
  readiness: ReadinessDto,
  language: string | undefined,
  q: ApiSession,
): Promise<ReadinessDto> {
  if (readiness.followUps.length === 0) return readiness;
  if (language === undefined) return readiness;
  const tag = language.toLowerCase();
  if (tag === "en" || tag.startsWith("en-")) return readiness;
  const shown = readiness.followUps.slice(0, 6);
  const texts = shown.flatMap((followUp) => [
    followUp.question,
    followUp.why ?? "",
    ...followUp.quickAnswers,
  ]);
  const asked = texts.filter((text) => text.length > 0).slice(0, 40);
  const said = await localiseWords(q, asked).catch(() => null);
  if (said === null) return readiness;
  const words = new Map<string, string>();
  asked.forEach((text, i) => {
    const translated = said.texts[i];
    if (translated !== null && translated !== undefined) {
      words.set(text, translated);
    }
  });
  const put = (text: string) => words.get(text) ?? text;
  return {
    ...readiness,
    followUps: readiness.followUps.map((followUp) => ({
      ...followUp,
      question: put(followUp.question).slice(0, 500),
      why: followUp.why === null ? null : put(followUp.why).slice(0, 500),
      quickAnswers: followUp.quickAnswers.map((answer) =>
        put(answer).slice(0, 120),
      ),
    })),
  };
}

/** One of the Q API's own reads, schema-validated; null on any failure. */
async function readOwn<T>(
  q: ApiSession,
  path: string,
  parse: (body: unknown) => T | null,
): Promise<T | null> {
  const doFetch = q.fetch ?? fetch;
  const response = await doFetch(`${q.baseUrl}${path}`, {
    headers: { authorization: `Bearer ${q.accessToken}` },
  });
  if (!response.ok) return null;
  return parse(await response.json());
}

/**
 * The reads `readArrival` composes, each the same public read the web made
 * for this person. `api` and `q` carry the person's own token.
 */
export function arrivalReadsFor(input: {
  readonly api: ApiSession;
  readonly q: ApiSession;
  readonly accessToken: string;
  readonly language?: string | undefined;
  /** The context, when the caller shares one read with Home's block. */
  readonly context?: (() => Promise<ArrivalOwnContext>) | undefined;
}): ArrivalReads {
  const { api, q } = input;
  // One context and one readiness read serve every source that needs them.
  let context: Promise<ArrivalOwnContext> | null = null;
  const contextOnce =
    input.context ?? (() => (context ??= resolveArrivalContext(api)));
  let readiness: Promise<ReadinessDto | null> | null = null;
  const readinessOnce = () =>
    (readiness ??= getReadiness(api)
      .then((read) => inTheirLanguage(read, input.language, q))
      .catch(() => null));
  return {
    // The name they registered with, from their verified token's metadata.
    account: () =>
      Promise.resolve({
        displayName: signupContextFromToken(input.accessToken).displayName,
      }),
    workSince: (from) => getQWorkSince(q, from),
    approvals: async () => (await listPendingQApprovals(q)).items,
    approval: (approvalId) => getQApproval(q, approvalId),
    workforce: async () => {
      const list = await listWorkforceJobs(q, { limit: JOBS_SHOWN });
      const details = await Promise.all(
        list.items.map((job) => getWorkforceJob(q, job.id).catch(() => null)),
      );
      return { jobs: details.filter((one) => one !== null) };
    },
    done: async () => (await listQWorkDone(q, { limit: 10 })).items,
    notices: async () => (await listNotifications(api)).items,
    context: () => contextOnce(),
    matches: (seen) => readMatches(api, q, seen),
    questions: async () => {
      const read = await readinessOnce();
      return read === null
        ? null
        : read.followUps
            .filter((item) => item.answerable)
            .slice(0, QUESTIONS_MAX);
    },
    deckReview: async () => {
      const own = await contextOnce();
      if (own.kind !== "FOUNDER") return null;
      const view = await getCompanyDeck(api, own.companyId).catch(() => null);
      const pending = pendingDeckSections(view);
      return pending === 0
        ? null
        : { pending, href: deckReviewHref(own.companyId) };
    },
    readiness: () => readinessOnce(),
    thread: (relationshipId) => getChatThread(api, relationshipId),
    snapshot: () =>
      readOwn<ArrivalSnapshot>(q, Q_ARRIVAL_SNAPSHOT_PATH, (body) => {
        const read = ArrivalSnapshotSchema.safeParse(body);
        return read.success ? read.data : null;
      }),
    attention: (since) =>
      readOwn<QAttentionReport>(
        q,
        `${Q_ATTENTION_PATH}?${new URLSearchParams({ since }).toString()}`,
        (body) => {
          const read = QAttentionReportSchema.safeParse(body);
          return read.success ? read.data : null;
        },
      ),
  };
}

/**
 * Investors: the new companies in their own slate that fit their mandate,
 * each with Q's take from its fit profile (one batched read). Null when
 * the slate or the relationships could not be read ("not acted on" cannot
 * then be claimed).
 */
async function readMatches(
  api: ApiSession,
  q: ApiSession,
  seen: ReadonlySet<string> | null,
): Promise<ArrivalMatches | null> {
  const [slate, relationships] = await Promise.all([
    discoverCompanies(api, { limit: SLATE_LOOK }).catch(() => null),
    listInvestorRelationships(api).catch(() => null),
  ]);
  if (slate === null || relationships === null) return null;
  const touched = new Set(
    relationships.items.map((item) => item.counterpart.id),
  );
  const fresh = newMatchesFor({ items: slate.items, touched, seen });
  const shown = fresh.slice(0, ARRIVAL_MATCHES_MAX);
  const ids = [...new Set(shown.map((item) => item.companyId))];
  const fits =
    ids.length === 0
      ? null
      : await getFitProfiles(q, ids)
          .then((read) => read.items)
          .catch(() => null);
  const profiles = new Map(
    (fits ?? []).map((fit) => [fit.companyId, fit.profile] as const),
  );
  return {
    label: seen === null ? "NOT_LOOKED_AT" : "SINCE_LAST_VISIT",
    total: fresh.length,
    items: shown.map((item) => {
      const profile = profiles.get(item.companyId) ?? null;
      return {
        companyId: item.companyId,
        name: item.canonicalName,
        line: item.shortDescription,
        stage: item.currentStageCode,
        country: item.headquartersCountry,
        band: profile?.band ?? null,
        score: scoreOf(profile),
        take: matchOpinion({ profile, reasons: item.reasons }),
      };
    }),
  };
}

/**
 * The whole briefing for the person whose verified token this is.
 * `ownFetch` answers the Q API's own routes in process.
 */
export async function assembleArrivalBriefing(
  sources: ArrivalBriefingSources,
  input: {
    readonly accessToken: string;
    readonly request: ArrivalBriefingRequest;
    readonly ownFetch: typeof fetch;
    readonly now?: number | undefined;
    readonly timings?: Record<string, number> | undefined;
    readonly readTimeoutMs?: number | undefined;
  },
): Promise<ArrivalBriefing> {
  const now = input.now ?? Date.now();
  const requested = input.request.since;
  const since = requested ?? new Date(now - 24 * 3_600_000).toISOString();
  const api: ApiSession = {
    baseUrl: sources.apiBaseUrl,
    accessToken: input.accessToken,
    fetch: boundedFetch(sources.fetch ?? fetch, API_TIMEOUT_MS),
  };
  // The base is never used to leave the process: ownFetch serves it.
  const q: ApiSession = {
    baseUrl: "http://q-api.internal",
    accessToken: input.accessToken,
    fetch: input.ownFetch,
  };
  // One context read for the arrival and Home's block.
  let context: Promise<ArrivalOwnContext> | null = null;
  const contextOnce = () => (context ??= resolveArrivalContext(api));
  const homeRequest = input.request.home;
  const home =
    homeRequest === undefined
      ? undefined
      : assembleHomeBlock(
          homeReadsFor({
            api,
            q,
            accessToken: input.accessToken,
            context: contextOnce,
          }),
          homeRequest,
          now,
        );
  if (homeRequest?.only === true && home !== undefined) {
    // Home's block alone: the arrival's own reads are not made, and the
    // answer says so (`scope`), so empty cards claim nothing.
    return {
      firstName: firstNameOf(
        signupContextFromToken(input.accessToken).displayName,
      ),
      timeZone: null,
      activity: null,
      hoursAway: hoursAwayOf(requested, now),
      cards: [],
      scope: "HOME_ONLY",
      home: await home,
    };
  }
  const briefing = await readArrival(
    arrivalReadsFor({
      api,
      q,
      accessToken: input.accessToken,
      language: input.request.language,
      context: contextOnce,
    }),
    {
      now,
      since,
      hoursAway: hoursAwayOf(requested, now),
      seenMatches: input.request.browser?.seenMatches,
      dismissedHeld: input.request.browser?.dismissedHeld ?? [],
      timings: input.timings,
      readTimeoutMs: input.readTimeoutMs,
    },
  );
  return home === undefined ? briefing : { ...briefing, home: await home };
}

function hoursAwayOf(requested: string | null, now: number): number | null {
  return requested === null
    ? null
    : Math.max(0, (now - Date.parse(requested)) / 3_600_000);
}

/** The first word of a name, for a greeting (as `readArrival` takes it). */
function firstNameOf(display: string | null): string | null {
  const first = display?.trim().split(/\s+/u)[0];
  return first === undefined || first.length === 0 ? null : first.slice(0, 40);
}

/** The route's assembler, bound to the Capital Q API's base URL. */
export function createArrivalBriefingAssembler(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
): (input: {
  readonly accessToken: string;
  readonly request: ArrivalBriefingRequest;
  readonly ownFetch: typeof fetch;
  readonly timings: Record<string, number>;
}) => Promise<ArrivalBriefing> {
  return (input) =>
    assembleArrivalBriefing({ apiBaseUrl, fetch: fetchImpl }, input);
}

/**
 * The arrival briefing, who the person acts as and the Q room cards, when
 * the API's address is configured (CQ_API_URL); otherwise none, and no
 * routes.
 */
export function arrivalModulesFor(apiBaseUrl: string | undefined): {
  readonly arrivalBriefing?:
    ReturnType<typeof createArrivalBriefingAssembler> | undefined;
  readonly meContext?: ReturnType<typeof createMeContextReader> | undefined;
  readonly roomCard?: ReturnType<typeof createRoomCardReader> | undefined;
  readonly searchPalette?:
    ReturnType<typeof createSearchPaletteReader> | undefined;
  readonly exploreSearch?:
    ReturnType<typeof createExploreSearchReader> | undefined;
} {
  return apiBaseUrl === undefined
    ? {}
    : {
        arrivalBriefing: createArrivalBriefingAssembler(apiBaseUrl),
        meContext: createMeContextReader(apiBaseUrl),
        roomCard: createRoomCardReader(apiBaseUrl),
        searchPalette: createSearchPaletteReader(apiBaseUrl),
        exploreSearch: createExploreSearchReader(apiBaseUrl),
      };
}
