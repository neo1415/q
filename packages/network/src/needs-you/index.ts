import type {
  NotificationDto,
  RelationshipBrief,
  RelationshipCommitmentsDto,
  RelationshipNeedsYouDto,
  RelationshipStateV2,
  RelationshipStepEntry,
  RelationshipSummaryDto,
  ReminderDto,
} from "@capital-q/contracts";

import { stepDigest } from "../digests/index.js";
import {
  lastActivityAt,
  listOrder,
  needsYouCards,
  nextStepOf,
  pageAfter,
  portfolioOf,
  PORTFOLIO_READ_LIMIT,
  recordCard,
  rowFacts,
  snoozedRelationships,
  unrecordedInvestments,
  type CommitmentFact,
  type StepSide,
} from "../steps/index.js";

/**
 * The Relationships "Needs you" composition (mobile page loaders, 5 Dec
 * 2026; was the web page's): the rules of `../steps` over reads made as
 * the asking person. Server-side only; the rules stay importable alone.
 */

/** Cards read in full for their facts; beyond this, state and dates only. */
const STEP_FACTS_LIMIT = 20;

/**
 * Each read, as the asking person (their own token): the caller decides
 * how, and each owner's authorization applies there, never here.
 */
export type NeedsYouReads = {
  /** The person's own list (the per-party projection). */
  readonly ownRelationships: () => Promise<readonly RelationshipSummaryDto[]>;
  readonly briefs: (
    relationshipIds: readonly string[],
  ) => Promise<readonly RelationshipBrief[]>;
  readonly reminders: () => Promise<readonly ReminderDto[]>;
  readonly notices: () => Promise<readonly NotificationDto[]>;
  /** Unread chat by relationship id. */
  readonly unread: () => Promise<ReadonlyMap<string, number>>;
  /** The side's commitments (the Capital book or the investor's own). */
  readonly commitments: () => Promise<Readonly<Record<string, CommitmentFact>>>;
  /** One relationship's commitments as this side sees them. */
  readonly relationshipCommitments: (
    relationshipId: string,
  ) => Promise<RelationshipCommitmentsDto>;
  /** Founder: deck sections Q read that they have not checked (0: none). */
  readonly deckPending: () => Promise<number>;
};

/**
 * Every relationship's own next step, decided exactly as the list decides
 * it: the first page (the list's own order) read in full through ONE
 * batched brief read, unread chat and commitments for all. A source that
 * fails is unknown for its part.
 */
export async function relationshipStepsOf(
  reads: Pick<NeedsYouReads, "briefs" | "unread" | "commitments">,
  input: {
    readonly side: StepSide;
    readonly items: readonly RelationshipSummaryDto[];
    readonly reminders: readonly ReminderDto[];
    readonly now: number;
  },
): Promise<readonly RelationshipStepEntry[]> {
  if (input.items.length === 0) return [];
  const page = pageAfter(input.items.toSorted(listOrder), null).items.slice(
    0,
    STEP_FACTS_LIMIT,
  );
  const [briefs, unread, commitments] = await Promise.all([
    reads
      .briefs(page.map((item) => item.relationshipId))
      .then(
        (list) => new Map(list.map((brief) => [brief.relationshipId, brief])),
      )
      .catch(() => new Map<string, RelationshipBrief>()),
    reads.unread().catch(() => new Map<string, number>()),
    reads
      .commitments()
      .catch(() => ({}) as Readonly<Record<string, CommitmentFact>>),
  ]);
  const read = new Set(page.map((item) => item.relationshipId));
  return input.items.map((item) => {
    const facts = rowFacts(
      read.has(item.relationshipId)
        ? stepDigest(
            item,
            briefs.get(item.relationshipId),
            input.reminders,
            input.now,
          )
        : undefined,
      unread.get(item.relationshipId) ?? 0,
      commitments[item.relationshipId],
    );
    return {
      relationship: item,
      step: nextStepOf(item, facts, input.side, input.now),
      at: lastActivityAt(item, facts),
    };
  });
}

/**
 * The Overview's "Needs you" and Pipeline's steps: notices and reminders
 * (notices unreadable is said, never "nothing"; reminders unreadable are
 * none), every relationship's step, the founder's deck review, and the
 * investor's invested companies with no amount recorded. The own list
 * failing is the caller's failure (nothing to read against).
 */
export async function readNeedsYou(
  reads: NeedsYouReads,
  input: {
    readonly side: StepSide;
    readonly now: number;
    /** False: only the steps and counts (the queue is not read). */
    readonly queue: boolean;
  },
): Promise<RelationshipNeedsYouDto> {
  const itemsRead = reads.ownRelationships();
  const [items, notices, reminders] = await Promise.all([
    itemsRead,
    input.queue
      ? reads.notices().catch(() => null)
      : Promise.resolve([] as readonly NotificationDto[]),
    reads.reminders().catch(() => [] as readonly ReminderDto[]),
  ]);
  const portfolio =
    input.queue && input.side === "INVESTOR" ? portfolioOf(items) : [];
  const [steps, deckPending, held] = await Promise.all([
    relationshipStepsOf(reads, {
      side: input.side,
      items,
      reminders,
      now: input.now,
    }),
    input.queue && input.side === "COMPANY"
      ? reads.deckPending().catch(() => 0)
      : Promise.resolve(0),
    Promise.all(
      portfolio
        .slice(0, PORTFOLIO_READ_LIMIT)
        .map(
          async (item) =>
            [
              item.relationshipId,
              await reads
                .relationshipCommitments(item.relationshipId)
                .catch(() => undefined),
            ] as const,
        ),
    ),
  ]);
  const counts: Partial<Record<RelationshipStateV2, number>> = {};
  for (const item of items) counts[item.state] = (counts[item.state] ?? 0) + 1;
  const base = {
    side: input.side,
    total: items.length,
    counts,
    steps: [...steps],
    unavailable: input.queue && notices === null,
  };
  if (!input.queue) return { ...base, cards: null };
  const snoozed = snoozedRelationships(reminders, input.now);
  const records = unrecordedInvestments(portfolio, new Map(held))
    .filter((item) => !snoozed.has(item.relationshipId))
    .map(recordCard);
  const listed = needsYouCards({
    notices: notices ?? [],
    reminders,
    items,
    side: input.side,
    now: input.now,
    steps: steps.map((entry) => ({
      item: entry.relationship,
      step: entry.step,
      at: entry.at,
    })),
    deckReview:
      deckPending > 0
        ? { pending: deckPending, at: new Date(input.now).toISOString() }
        : null,
  });
  // A money gap sorts with the rest by when it happened, newest first; the
  // deck review leads.
  const cards = [...listed, ...records].toSorted(
    (a, b) =>
      (b.key === "deck-review" ? 1 : 0) - (a.key === "deck-review" ? 1 : 0) ||
      Date.parse(b.latestAt) - Date.parse(a.latestAt),
  );
  return { ...base, cards };
}
