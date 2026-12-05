import type { PipelinePeriod } from "@capital-q/q-core";

import {
  countryWords,
  stageWords,
  type DeclaredProfile,
} from "./named-company-fact.js";

/**
 * Lead 2026-10-16 (live: "summarise my pipeline this month" first text at
 * 6.2 s, "compare Tensorgate and Ledgerfold on traction" at 7.6 s, the
 * whole wait spent on the model's tool round and the start of its
 * answer): an analysis answer opens with one grounded line code can say
 * from what this run already read through its authorised tools -- the
 * person's own relationships, or the named companies' declared profiles --
 * published the moment the model is asked, so the person hears something
 * true at once and the model's analysis follows it.
 *
 * Counts and declared fields only: no judgement, no score, nothing the
 * model would have to take back. Unknown stays unknown. Null when the
 * reads say nothing useful; the answer then starts as before.
 */

const PIPELINE_ASK =
  /\b(?:summar(?:y|i[sz]e)|overview|round[-\s]?up|recap|status|how\s+(?:is|are|'s)|where\s+(?:do|does|am|are)\s+(?:i|we|things)|update\s+(?:me|on))\b[^.?!]*\b(?:pipeline|relationships?|deals?|portfolio|crm|investors?|companies)\b|\b(?:pipeline|relationships?|deals?|portfolio|crm)\b[^.?!]*\b(?:summar(?:y|i[sz]e)|overview|round[-\s]?up|recap|status)\b/iu;
const COMPARE_ASK =
  /\b(?:compare|comparison|versus|vs\.?|side\s+by\s+side)\b/iu;
const THIS_MONTH = /\bthis\s+month\b/iu;
const THIS_WEEK = /\bthis\s+week\b/iu;

const STATE_WORDS: Readonly<Record<string, string>> = {
  DISCOVERED: "discovered",
  INTEREST_EXPRESSED: "interest expressed",
  CONNECTED: "connected",
  MEETING_HELD: "met",
  IN_DILIGENCE: "in diligence",
  PAUSED: "paused",
  PASSED: "passed",
  INVESTED: "invested",
  DECLINED: "not taken forward",
};
/** Furthest along first, as a pipeline is read. */
const STATE_ORDER = [
  "INVESTED",
  "IN_DILIGENCE",
  "MEETING_HELD",
  "CONNECTED",
  "INTEREST_EXPRESSED",
  "DISCOVERED",
  "PAUSED",
  "PASSED",
  "DECLINED",
];

type Row = {
  readonly state?: unknown;
  readonly stateSince?: unknown;
  readonly lastMessage?: { readonly from?: unknown } | null;
  readonly messagesRead?: unknown;
};

/** list_my_relationships returns at most this many (q-tools). */
const RELATIONSHIPS_LISTED_MAX = 100;

/**
 * QA F-25 (23 Oct 2026): "Show me my fundraising pipeline" showed three
 * relationship cards and said the pipeline was empty (the model read the
 * empty Capital page). Their own pipeline, asked after in any words, is
 * their relationships.
 */
const OWN_PIPELINE =
  /\b(?:my|our)\s+(?:(?:fundraising|fund-raising|investor|deal|raise|current)\s+)?pipeline\b/iu;

/**
 * Live recheck 651a3bd50 T4: "Do I already have Ajopot in my pipeline?" is
 * a yes-or-no question about one thing, not a summary: it was opened with
 * "You have 13 relationships on Capital Q: ...", which they did not ask
 * for. A question that opens with a yes-or-no verb and asks whether
 * something is in (or on) their pipeline is answered directly.
 */
const PIPELINE_MEMBERSHIP =
  /^\s*(?:(?:so|and|ok(?:ay)?|q)[,\s]+)*(?:is|are|was|were|do|does|did|have|has|am)\b[^.?!]*\b(?:in|on|part\s+of)\s+(?:my|our)\s+(?:(?:fundraising|fund-raising|investor|deal|raise|current)\s+)?pipeline\b/iu;

export type { PipelinePeriod };

/**
 * The ask is for a summary of their own pipeline or relationships. The
 * no-reading fallback only: with a reading, v101's `pipelineSummary`
 * decides (map-and-pipeline-reading.ts). Never widened.
 */
export function asksForPipelineSummary(text: string): boolean {
  const plain = text.replace(/[’]/gu, "'");
  if (PIPELINE_MEMBERSHIP.test(plain)) return false;
  return PIPELINE_ASK.test(plain) || OWN_PIPELINE.test(plain);
}

/** The period the words limit it to; the no-reading fallback only. */
export function pipelinePeriodOfWords(text: string): PipelinePeriod | null {
  return THIS_WEEK.test(text)
    ? "THIS_WEEK"
    : THIS_MONTH.test(text)
      ? "THIS_MONTH"
      : null;
}

/**
 * Told to the model with the pipeline lead: the pipeline is the
 * relationships the lead counted, never the Capital page's records.
 */
export const PIPELINE_NOTE =
  "Their pipeline is these relationships and their states (interest expressed, connected, met, in diligence and so on), as the line above counts them and the cards show them. The Capital section (rounds, money raised, commitments) is a separate record: it being empty never makes the pipeline empty. Never say the pipeline is empty while relationships exist.";

/** The ask compares named things. */
export function asksForComparison(text: string): boolean {
  return COMPARE_ASK.test(text);
}

const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * "You have 7 relationships on Capital Q: 2 in diligence, 3 connected and
 * 2 interest expressed. 2 changed stage this month, and 1 is waiting on
 * your reply." From `list_my_relationships`' own result, for the period
 * the reading (or, unread, the words) limits it to.
 *
 * Said before the model answers, so it states only what the final answer
 * cannot contradict (audit item 12): a read that failed says nothing (never
 * "none yet"); a full page is "at least"; who is waiting on them is said
 * only when every chat was read.
 */
export function pipelineLead(
  data: unknown,
  period: PipelinePeriod | null,
  now: Date = new Date(),
): string | null {
  if (typeof data !== "object" || data === null) return null;
  const record = data as {
    readonly relationships?: unknown;
    readonly relationshipsRead?: unknown;
  };
  if (record.relationshipsRead === "UNAVAILABLE") return null;
  const rows = record.relationships;
  if (!Array.isArray(rows)) return null;
  const typed = rows.filter(
    (row): row is Row => typeof row === "object" && row !== null,
  );
  if (typed.length === 0) {
    return "You don't have any relationships on Capital Q yet.";
  }
  const full = typed.length >= RELATIONSHIPS_LISTED_MAX;
  const counts = new Map<string, number>();
  for (const row of typed) {
    const state = typeof row.state === "string" ? row.state : "";
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  const parts = STATE_ORDER.flatMap((state) => {
    const n = counts.get(state) ?? 0;
    const words = STATE_WORDS[state];
    return n === 0 || words === undefined ? [] : [`${String(n)} ${words}`];
  });
  const listed =
    parts.length <= 1
      ? parts.join("")
      : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
  const since =
    period === "THIS_WEEK"
      ? { from: new Date(now.getTime() - 7 * 86_400_000), words: "this week" }
      : period === "THIS_MONTH"
        ? {
            from: new Date(
              Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
            ),
            words: "this month",
          }
        : null;
  const moved =
    since === null
      ? null
      : typed.filter((row) => {
          const at =
            typeof row.stateSince === "string"
              ? Date.parse(row.stateSince)
              : Number.NaN;
          return Number.isFinite(at) && at >= since.from.getTime();
        }).length;
  // A chat that was not read is unknown: no count of who waits is said
  // then, as it could be fewer than the answer finds.
  const chatsRead = typed.every(
    (row) => row.messagesRead === undefined || row.messagesRead === "OK",
  );
  const waiting = typed.filter(
    (row) => row.lastMessage?.from === "THEM",
  ).length;
  const tail = [
    moved === null || since === null || full
      ? null
      : `${moved === 0 ? "None" : String(moved)} changed stage ${since.words}`,
    waiting === 0 || !chatsRead || full
      ? null
      : `${String(waiting)} ${waiting === 1 ? "is" : "are"} waiting on your reply`,
  ].filter((part): part is string => part !== null);
  const head = full
    ? `You have at least ${String(typed.length)} relationships on Capital Q.`
    : `You have ${plural(typed.length, "relationship", "relationships")} on Capital Q${listed.length === 0 ? "" : `: ${listed}`}.`;
  return tail.length === 0 ? head : `${head} ${tail.join(", and ")}.`;
}

/**
 * Each named company's declared stage and place, before the comparison:
 * "Tensorgate is at the seed stage. … Ledgerfold is based in Lagos, …".
 * Only companies whose authorised profiles this run read.
 */
export function comparisonLead(
  profiles: readonly DeclaredProfile[],
): string | null {
  if (profiles.length < 2) return null;
  const lines = profiles.slice(0, 4).map((profile) => {
    const stage =
      profile.currentStageCode === null
        ? "no stage given yet"
        : `${stageWords(profile.currentStageCode)} stage`;
    const where = [
      profile.headquartersCity,
      profile.headquartersCountry === null
        ? null
        : countryWords(profile.headquartersCountry),
    ].filter((part): part is string => part !== null);
    return `${profile.canonicalName}: ${stage}, ${where.length === 0 ? "no base given yet" : `based in ${where.join(", ")}`}.`;
  });
  // HQ-2 (owner 20 Nov 2026): each company's own profile, attributed in the
  // lead, never "That is what each declares on Capital Q." after it.
  return `Here's how each describes itself. ${lines.join(" ")}`;
}

/**
 * The line said as a public-web search starts, when nothing has been said
 * yet: what Q is doing at that moment, in a few words, and true because
 * the call is being made. Streamed to the person, never stored with the
 * answer (by then it would be past).
 */
export function researchLead(subject: string | null): string {
  return subject === null
    ? "I'm checking the public web for that now."
    : `I'm checking what's public on ${subject} now.`;
}
