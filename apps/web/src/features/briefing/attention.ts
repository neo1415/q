import {
  ArrivalSnapshotSchema,
  Q_ARRIVAL_SNAPSHOT_PATH,
  Q_ATTENTION_PATH,
  type ArrivalSnapshot,
  QAttentionReportSchema,
  type QAttentionItem,
  type QAttentionReport,
  type QAttentionSource,
} from "@capital-q/contracts";

/**
 * "Everything that needs you", as one report (RECOVERY-2026-10 lead
 * contract `QAttentionReport`; workstream B owns the server read).
 *
 * Until B's endpoint is composed, the arrival builds the same report from
 * the reads it already makes under the person's session: the decision
 * cards (approvals and held drafts), their NEEDS_YOU notices, and their
 * agents' jobs. A source whose read failed -- or that this bridge cannot
 * read at all -- is listed in `unread`, and is said as "I couldn't check
 * …", never as "nothing needs you" (live 2026-10-08: "nothing is waiting"
 * while an investor's message had waited 21 hours).
 *
 * Swap point: `AttentionReader`. When B's reader lands, the arrival's
 * read uses it and this adapter becomes its fallback.
 */

export type AttentionReader = (
  since: string,
) => Promise<QAttentionReport | null>;

/** Workstream B's read (q-api `GET /v1/q/attention`), from contracts. */
export const Q_ATTENTION_READ_PATH = Q_ATTENTION_PATH;

/**
 * RECOVERY-2026-10 B1: the attention report from the Q API -- the same
 * reader Q's own "what needs me" answer uses, every source, unread sources
 * named. Null when it could not be read (the arrival then uses the bridge
 * below); never an empty report standing in for a failure. The session is
 * the caller's (server-side); nothing here reads cookies, so the module
 * stays safe to import from the arrival's client components.
 */
export function createQApiAttentionReader(
  session: { readonly baseUrl: string; readonly accessToken: string } | null,
  fetchImpl: typeof fetch = fetch,
): AttentionReader {
  return async (since) => {
    if (session === null) return null;
    try {
      const url = new URL(Q_ATTENTION_READ_PATH, session.baseUrl);
      url.searchParams.set("since", since);
      const response = await fetchImpl(url, {
        headers: { authorization: `Bearer ${session.accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(6_000),
      });
      if (!response.ok) return null;
      const read = QAttentionReportSchema.safeParse(await response.json());
      return read.success ? read.data : null;
    } catch {
      return null;
    }
  };
}

/**
 * W1: the Arrival Snapshot from the Q API, the one read the welcome, Q's
 * turns, the live voice and the Work list share. Null when it could not be
 * read (the arrival then uses the attention read and its bridge); never an
 * empty snapshot standing in for a failure.
 */
export function createQApiArrivalSnapshotReader(
  session: { readonly baseUrl: string; readonly accessToken: string } | null,
  fetchImpl: typeof fetch = fetch,
): () => Promise<ArrivalSnapshot | null> {
  return async () => {
    if (session === null) return null;
    try {
      const response = await fetchImpl(
        new URL(Q_ARRIVAL_SNAPSHOT_PATH, session.baseUrl),
        {
          headers: { authorization: `Bearer ${session.accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (!response.ok) return null;
      const read = ArrivalSnapshotSchema.safeParse(await response.json());
      return read.success ? read.data : null;
    } catch {
      return null;
    }
  };
}

// The report's bridge is shared with the arrival briefing the Q API
// assembles (mobile phase 2): one rule for both, in q-core.
export {
  attentionFromReads,
  attentionFromSnapshot,
  sourceOfNotice,
  type AttentionReads,
} from "@capital-q/q-core/arrival";

const UNREAD_WORDS: Readonly<Record<QAttentionSource, string>> = {
  UNANSWERED_MESSAGE: "your messages",
  APPROVAL: "approvals",
  HELD_DRAFT: "held drafts",
  AGENT_BLOCKED: "your agents",
  DOCUMENT_REQUEST: "document requests",
  INTEREST_REQUEST: "interest requests",
  MEETING: "meetings",
  REMINDER: "reminders",
  NEW_MATCHES: "your feed",
  NOTICE: "notifications",
};

/** The unread sources, said once each, in contract order. */
export function unreadWords(
  unread: readonly QAttentionSource[],
): string | null {
  // Notices fail as one read: say it once, as the person thinks of it.
  const said = new Set<string>();
  for (const source of unread) said.add(UNREAD_WORDS[source]);
  const named = [...said];
  if (named.length === 0) return null;
  if (named.includes("notifications")) {
    const rest = named.filter(
      (word) =>
        word === "approvals" ||
        word === "held drafts" ||
        word === "your agents" ||
        word === "your feed",
    );
    return `I couldn't check ${listOf(["your messages and requests", ...rest])} just now, so I can't say nothing's waiting there.`;
  }
  return `I couldn't check ${listOf(named)} just now.`;
}

function listOf(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/**
 * The attention lines not already a decision card: what waits on them
 * that is acted on elsewhere (a message to answer, a document request).
 */
export function attentionLines(
  report: QAttentionReport,
): readonly QAttentionItem[] {
  // One line per item: an item read twice (its stable key repeated) is
  // still one thing waiting (live 20 Nov: "Your plan is ready, Your plan
  // is ready and 7 more").
  const seen = new Set<string>();
  return report.items.filter((item) => {
    if (
      item.source === "APPROVAL" ||
      item.source === "HELD_DRAFT" ||
      item.source === "NEW_MATCHES" ||
      seen.has(item.key)
    ) {
      return false;
    }
    seen.add(item.key);
    return true;
  });
}

/** Where an attention line is acted on, from its own notice link or kind. */
export function attentionHref(
  item: QAttentionItem,
  links: ReadonlyMap<string, string>,
): string {
  const link = links.get(item.key);
  if (link !== undefined && link.startsWith("/") && !link.startsWith("//")) {
    return link;
  }
  return ATTENTION_HOME[item.source];
}

/** Where each source is acted on when its notice carries no link. */
const ATTENTION_HOME: Readonly<Record<QAttentionSource, string>> = {
  UNANSWERED_MESSAGE: "/relationships",
  APPROVAL: "/work",
  HELD_DRAFT: "/work",
  AGENT_BLOCKED: "/work",
  DOCUMENT_REQUEST: "/documents",
  INTEREST_REQUEST: "/relationships",
  MEETING: "/relationships",
  REMINDER: "/work",
  NEW_MATCHES: "/discover",
  NOTICE: "/work",
};
