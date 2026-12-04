import type {
  ArrivalCard,
  ArrivalSnapshot,
  NotificationDto,
  QAttentionItem,
  QAttentionReport,
  QAttentionSource,
  WorkforceJobDetailDto,
} from "@capital-q/contracts";

/**
 * "Everything that needs you", as one report (RECOVERY-2026-10 lead
 * contract `QAttentionReport`), for the arrival briefing. From the Arrival
 * Snapshot when it was read; else bridged from the briefing's own reads.
 * A source whose read failed is listed in `unread` and said as "I couldn't
 * check …", never as "nothing needs you" (live 2026-10-08).
 */

/**
 * W1: the welcome's "what needs you" report, from the snapshot, so every
 * line the welcome says is a headline Q's follow-ups are answered from. The
 * same items, in the same order, with the same keys and words.
 */
export function attentionFromSnapshot(
  snapshot: ArrivalSnapshot,
): QAttentionReport {
  return {
    items: snapshot.items.map((item): QAttentionItem => {
      const ids = item.ids;
      const entity =
        ids.relationshipId !== null
          ? { kind: "RELATIONSHIP" as const, id: ids.relationshipId }
          : ids.approvalId !== null
            ? { kind: "APPROVAL" as const, id: ids.approvalId }
            : ids.jobId !== null
              ? { kind: "JOB" as const, id: ids.jobId }
              : ids.meetingId !== null
                ? { kind: "MEETING" as const, id: ids.meetingId }
                : ids.documentId !== null
                  ? { kind: "DOCUMENT" as const, id: ids.documentId }
                  : undefined;
      return {
        key: item.key,
        source: item.kind,
        title: item.headline,
        ...(item.facts.note === null ? {} : { note: item.facts.note }),
        ...(entity === undefined ? {} : { entity }),
        ...(item.counterpart?.name == null
          ? {}
          : { counterpart: clip(item.counterpart.name, 120) }),
        since: item.since,
        decidable: item.decidable,
      };
    }),
    activity: snapshot.activity,
    unread: snapshot.unread,
    readAt: snapshot.asOf,
  };
}

/** Which attention source a NEEDS_YOU notice is, by its kind. */
const NOTICE_SOURCE: Partial<
  Readonly<Record<NotificationDto["kind"], QAttentionSource>>
> = {
  CHAT_MESSAGE: "UNANSWERED_MESSAGE",
  Q_MESSAGE: "UNANSWERED_MESSAGE",
  EMAIL_RECEIVED: "UNANSWERED_MESSAGE",
  DILIGENCE: "DOCUMENT_REQUEST",
  INTEREST_RECEIVED: "INTEREST_REQUEST",
  CONNECTION_REQUESTED: "INTEREST_REQUEST",
  TIME_PROPOSED: "MEETING",
  MEETING_SCHEDULED: "MEETING",
  REMINDER: "REMINDER",
};

export function sourceOfNotice(
  kind: NotificationDto["kind"],
): QAttentionSource {
  return NOTICE_SOURCE[kind] ?? "NOTICE";
}

/** The sources this bridge reads through notices. */
const NOTICE_SOURCES: readonly QAttentionSource[] = [
  "UNANSWERED_MESSAGE",
  "DOCUMENT_REQUEST",
  "INTEREST_REQUEST",
  "MEETING",
  "REMINDER",
  "NOTICE",
];

export type AttentionReads = {
  /** The decision cards; null when the approvals read failed. */
  readonly cards: readonly ArrivalCard[] | null;
  /** Unread NEEDS_YOU notices; null when the notices read failed. */
  readonly notices: readonly NotificationDto[] | null;
  /** Their agents' recent jobs; null when the read failed. */
  readonly jobs: readonly WorkforceJobDetailDto[] | null;
  /**
   * Investors only: how many new matching companies; null when the slate
   * read failed; undefined when the person is not an investor.
   */
  readonly newMatches?: number | null | undefined;
  readonly since: string;
  readonly now: Date;
};

const key = (source: QAttentionSource, id: string) =>
  `${source}:${id}`.slice(0, 160);

/** Within the contract's bounds, whatever a read returned. */
function clip(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

export function attentionFromReads(reads: AttentionReads): QAttentionReport {
  const items: QAttentionItem[] = [];
  const unread = new Set<QAttentionSource>();

  if (reads.cards === null) {
    unread.add("APPROVAL");
    unread.add("HELD_DRAFT");
  } else {
    for (const card of reads.cards) {
      items.push({
        key: key(card.kind === "HELD" ? "HELD_DRAFT" : "APPROVAL", card.key),
        source: card.kind === "HELD" ? "HELD_DRAFT" : "APPROVAL",
        title: clip(card.title, 200),
        note: clip(card.summary, 600),
        ...(card.approvalId === null
          ? {}
          : { entity: { kind: "APPROVAL" as const, id: card.approvalId } }),
        ...(card.counterpart === null
          ? {}
          : { counterpart: clip(card.counterpart, 120) }),
        since: card.at,
        decidable: card.canDecide,
      });
    }
  }

  if (reads.notices === null) {
    for (const source of NOTICE_SOURCES) unread.add(source);
  } else {
    for (const notice of reads.notices) {
      if (notice.priority !== "NEEDS_YOU" || notice.read) continue;
      const source = sourceOfNotice(notice.kind);
      items.push({
        key: key(source, notice.id),
        source,
        title: clip(notice.title, 200),
        ...(notice.body === null ? {} : { note: clip(notice.body, 600) }),
        since: notice.createdAt,
        decidable: false,
      });
    }
  }

  if (reads.jobs === null) {
    unread.add("AGENT_BLOCKED");
  } else {
    const from = Date.parse(reads.since);
    for (const { job } of reads.jobs) {
      if (job.status !== "FAILED" || Date.parse(job.updatedAt) < from) continue;
      items.push({
        key: key("AGENT_BLOCKED", job.id),
        source: "AGENT_BLOCKED",
        // Q's work, never an agent (QA 2026-10-24).
        title: clip(`Q's work on “${job.goal.trim()}” stopped`, 200),
        entity: { kind: "JOB", id: job.id },
        since: job.updatedAt,
        decidable: false,
      });
    }
  }

  if (reads.newMatches === null) unread.add("NEW_MATCHES");
  else if (reads.newMatches !== undefined && reads.newMatches > 0) {
    items.push({
      key: key("NEW_MATCHES", reads.since),
      source: "NEW_MATCHES",
      title:
        reads.newMatches === 1
          ? "A new company fits your mandate"
          : `${String(reads.newMatches)} new companies fit your mandate`,
      since: reads.since,
      decidable: false,
    });
  }

  return {
    items: items.slice(0, 50),
    // What Q did comes from the work-since read, beside this report.
    activity: null,
    unread: [...unread],
    readAt: reads.now.toISOString(),
  };
}
