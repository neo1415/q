import {
  ApiProblemError,
  discoverCompanies,
  getChatThread,
  getCompany,
  getCompanyDeck,
  getCurrentInvestorOrganisation,
  getCurrentOnboardingSession,
  getFitProfiles,
  getMyOrganisations,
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
  companyFromMemberships,
  deckReviewHref,
  matchOpinion,
  newMatchesFor,
  pendingDeckSections,
  readArrival,
  type ArrivalOwnContext,
  type ArrivalReads,
} from "@capital-q/q-core/arrival";

import { signupContextFromToken } from "../voice/interview-steps.js";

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
/** One short pause before the context lookups ask once more. */
const RETRY_AFTER_MS = 300;

/** The canonical fit out of 10 Q and Discover order by; null when none. */
function scoreOf(profile: FitProfileDto | null): number | null {
  const shown = profile === null ? null : fitScoreOutOf10(profile);
  return shown === null ? null : Number(shown);
}

type Lookup<T> =
  | { readonly status: "FOUND"; readonly value: T }
  | { readonly status: "ABSENT" }
  | { readonly status: "UNAVAILABLE" };

/**
 * Only a problem the Capital Q API itself produced can mean "absent"
 * (CQ-VERIFY-001): a transport error, a 401 or a 5xx says nothing about
 * whether this person has a company or an investor organisation.
 */
const ABSENCE_CODES: ReadonlySet<string> = new Set([
  "RESOURCE_NOT_FOUND",
  "INVALID_REQUEST",
  "PERMISSION_DENIED",
]);

async function lookup<T>(
  read: () => Promise<T>,
  wait: (ms: number) => Promise<void>,
): Promise<Lookup<T>> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return { status: "FOUND", value: await read() };
    } catch (error: unknown) {
      const absent =
        error instanceof ApiProblemError &&
        error.problem !== undefined &&
        ABSENCE_CODES.has(error.code);
      if (absent) return { status: "ABSENT" };
      if (attempt >= 1) return { status: "UNAVAILABLE" };
      await wait(RETRY_AFTER_MS);
    }
  }
}

/**
 * The context the arrival is about, by the web's own rule (features/q/
 * context.ts): a founder's company (membership first, then the journey's
 * bound company), else an investor's organisation, else NONE.
 */
export async function resolveArrivalContext(
  api: ApiSession,
  wait: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<ArrivalOwnContext> {
  const founder = async (): Promise<Lookup<ArrivalOwnContext>> => {
    const [journey, mine] = await Promise.all([
      lookup(() => getCurrentOnboardingSession(api, "founder"), wait),
      getMyOrganisations(api)
        .then((list) => list.items)
        .catch(() => null),
    ]);
    const member = companyFromMemberships(mine);
    if (member === "FIRM") return { status: "ABSENT" };
    if (member !== null) {
      return {
        status: "FOUND",
        value: {
          kind: "FOUNDER",
          companyId: member.companyId,
          label: member.label,
        },
      };
    }
    if (journey.status !== "FOUND") return journey;
    const subject = journey.value.session.subject;
    if (subject === null || subject.type !== "COMPANY") {
      return { status: "ABSENT" };
    }
    const label = await getCompany(api, subject.id)
      .then((company) => company.canonicalName)
      .catch(() => null);
    return {
      status: "FOUND",
      value: { kind: "FOUNDER", companyId: subject.id, label },
    };
  };
  const investor = async (): Promise<Lookup<ArrivalOwnContext>> => {
    const found = await lookup(() => getCurrentInvestorOrganisation(api), wait);
    return found.status !== "FOUND"
      ? found
      : {
          status: "FOUND",
          value: {
            kind: "INVESTOR",
            investorOrganisationId: found.value.id,
            label: found.value.displayName,
          },
        };
  };
  const [asFounder, asInvestor] = await Promise.all([founder(), investor()]);
  if (asFounder.status === "FOUND") return asFounder.value;
  if (asInvestor.status === "FOUND") return asInvestor.value;
  return asFounder.status === "UNAVAILABLE" ||
    asInvestor.status === "UNAVAILABLE"
    ? { kind: "NONE", unavailable: true }
    : { kind: "NONE" };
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
}): ArrivalReads {
  const { api, q } = input;
  // One context and one readiness read serve every source that needs them.
  let context: Promise<ArrivalOwnContext> | null = null;
  const contextOnce = () => (context ??= resolveArrivalContext(api));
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

/** Network fetch bounded per request, so an abandoned read stops too. */
function boundedFetch(base: typeof fetch, ms: number): typeof fetch {
  return (url, init) =>
    base(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(ms) });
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
  return readArrival(
    arrivalReadsFor({
      api,
      q,
      accessToken: input.accessToken,
      language: input.request.language,
    }),
    {
      now,
      since,
      hoursAway:
        requested === null
          ? null
          : Math.max(0, (now - Date.parse(requested)) / 3_600_000),
      seenMatches: input.request.browser?.seenMatches,
      dismissedHeld: input.request.browser?.dismissedHeld ?? [],
      timings: input.timings,
      readTimeoutMs: input.readTimeoutMs,
    },
  );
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

/** The assembler when the API's address is configured (CQ_API_URL); otherwise none, and no route. */
export function arrivalBriefingFor(
  apiBaseUrl: string | undefined,
): ReturnType<typeof createArrivalBriefingAssembler> | undefined {
  return apiBaseUrl === undefined
    ? undefined
    : createArrivalBriefingAssembler(apiBaseUrl);
}
