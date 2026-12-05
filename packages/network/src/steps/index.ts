import type {
  CommitmentNextStep,
  NeedsYouCardDto,
  NotificationDto,
  RelationshipBrief,
  RelationshipCommitmentsDto,
  RelationshipNeedsYouDto,
  RelationshipNextStep,
  RelationshipStateV2,
  RelationshipStepEntry,
  RelationshipSummaryDto,
  ReminderDto,
} from "@capital-q/contracts";

import { stepDigest } from "../digests/index.js";

/**
 * A relationship's one next step and the "Needs you" queue (mobile page
 * loaders, 5 Dec 2026; were the web's relationships-view.ts and the
 * Relationships page). Pure rules over the facts the owning reads give,
 * plus one composition (`readNeedsYou`) over injected reads made as the
 * asking person. Codes and data only: the client words every button, link
 * and line. Nothing is scored or ranked here: the list's order is the
 * projection's own time, and state and "since" stay the projector's.
 *
 * Types from the contracts only, so a browser can share the same rules.
 */

export type StepSide = "INVESTOR" | "COMPANY";

/** The money step a commitment waits on this side for. */
export type CommitmentFact = {
  readonly next: CommitmentNextStep;
  readonly amount: string;
  readonly currencyCode: string;
};

/** What a row knows beyond the summary row, when it was read. */
export type RowFacts = {
  readonly unread: number;
  readonly followUpDue: boolean;
  readonly nextCallAt: string | null;
  /** False: the calls could not be read, so nextCallAt is unknown (R1). */
  readonly callsRead?: boolean | undefined;
  readonly lastMessageAt: string | null;
  /** Founder: requests still open. Investor: shares not yet opened. */
  readonly diligence: {
    readonly openRequests: number;
    readonly firstOpenTitle: string | null;
    readonly unopenedShares: number;
  } | null;
  /**
   * A commitment on it waiting on this side (Capital's "Needs you"): the
   * server's own next step for the viewing side, never inferred here.
   */
  readonly commitment?: CommitmentFact | null | undefined;
};

/**
 * The commitment waiting on this side for each relationship, from the
 * Capital read (LedgerCommitmentDto.next). One per relationship: the
 * newest, since only one button fits a row.
 */
export function commitmentFacts(
  commitments: readonly {
    readonly relationshipId: string;
    readonly next: CommitmentNextStep | null;
    readonly amount: string;
    readonly currencyCode: string;
    readonly at: string;
  }[],
): Readonly<Record<string, CommitmentFact>> {
  const out: Record<string, CommitmentFact & { at: string }> = {};
  for (const one of commitments) {
    if (one.next === null) continue;
    const held = out[one.relationshipId];
    if (held !== undefined && Date.parse(held.at) >= Date.parse(one.at)) {
      continue;
    }
    out[one.relationshipId] = {
      next: one.next,
      amount: one.amount,
      currencyCode: one.currencyCode,
      at: one.at,
    };
  }
  return Object.fromEntries(
    Object.entries(out).map(([id, { next, amount, currencyCode }]) => [
      id,
      { next, amount, currencyCode },
    ]),
  );
}

/**
 * A row's facts from what was read about it: the card digest (when this
 * relationship was among those read in full), its unread chat count and
 * the commitment waiting on this side. Undefined: nothing is known beyond
 * the summary row.
 */
export function rowFacts(
  digest:
    | {
        readonly followUpDue: boolean;
        readonly nextCall: { readonly startsAt: string } | null;
        readonly callsRead?: boolean | undefined;
        readonly messages: {
          readonly last: { readonly sentAt: string } | null;
        } | null;
        readonly diligence?: RowFacts["diligence"] | undefined;
      }
    | undefined,
  unread: number,
  commitment: CommitmentFact | undefined = undefined,
): RowFacts | undefined {
  if (digest === undefined) {
    return unread > 0 || commitment !== undefined
      ? {
          unread,
          followUpDue: false,
          nextCallAt: null,
          // Unknown, so no "Book a call" over a call we could not see.
          callsRead: false,
          lastMessageAt: null,
          diligence: null,
          commitment: commitment ?? null,
        }
      : undefined;
  }
  return {
    unread,
    followUpDue: digest.followUpDue,
    nextCallAt: digest.nextCall?.startsAt ?? null,
    callsRead: digest.callsRead,
    lastMessageAt: digest.messages?.last?.sentAt ?? null,
    diligence: digest.diligence ?? null,
    commitment: commitment ?? null,
  };
}

/** The latest thing that happened: a state change or a message. */
export function lastActivityAt(
  item: Pick<RelationshipSummaryDto, "stateSince">,
  facts: RowFacts | undefined,
): string {
  const said = facts?.lastMessageAt ?? null;
  return said !== null && Date.parse(said) > Date.parse(item.stateSince)
    ? said
    : item.stateSince;
}

/**
 * The ONE next step for a relationship, from the side reading it. The list
 * row, the relationship page's hero and "Needs you" all say this.
 */
export function nextStepOf(
  item: Pick<RelationshipSummaryDto, "stateSince" | "nextStep">,
  facts: RowFacts | undefined,
  side: StepSide,
  now: number,
): RelationshipNextStep {
  const diligence = facts?.diligence ?? null;
  if (side === "COMPANY" && diligence !== null && diligence.openRequests > 0) {
    return {
      kind: "UPLOAD_SHARE",
      urgent: true,
      openRequests: diligence.openRequests,
      firstOpenTitle: diligence.firstOpenTitle,
    };
  }
  if (
    side === "INVESTOR" &&
    diligence !== null &&
    diligence.unopenedShares > 0
  ) {
    return {
      kind: "REVIEW_FILES",
      urgent: true,
      unopenedShares: diligence.unopenedShares,
    };
  }
  const commitment = facts?.commitment ?? null;
  if (commitment !== null) {
    // Money waits on this side: done on Capital, where the card asks once
    // more before anything is recorded.
    return {
      kind: "COMMITMENT",
      urgent: true,
      next: commitment.next,
      amount: commitment.amount,
      currencyCode: commitment.currencyCode,
    };
  }
  if (item.nextStep === "ANSWER_INTEREST") {
    return { kind: "ANSWER", urgent: true };
  }
  const unread = facts?.unread ?? 0;
  if (unread > 0) return { kind: "REPLY", urgent: true, unread };
  if (facts?.followUpDue === true || item.nextStep === "FOLLOW_UP") {
    return {
      kind: "FOLLOW_UP",
      urgent: true,
      reminderDue: facts?.followUpDue === true,
    };
  }
  if (item.nextStep === "DECIDE_NEXT_STEP") {
    return { kind: "DECIDE", urgent: true };
  }
  if (item.nextStep === "RESUME") return { kind: "RESUME", urgent: false };
  const nextCall = facts?.nextCallAt ?? null;
  if (nextCall !== null && Date.parse(nextCall) > now) {
    return { kind: "CALL_BOOKED", urgent: false, startsAt: nextCall };
  }
  if (item.nextStep === "SCHEDULE_MEETING" && facts?.callsRead === false) {
    // Unknown is not "none booked": no Book a call over a call we can't see.
    return { kind: "CALLS_UNREAD", urgent: false };
  }
  if (item.nextStep === "SCHEDULE_MEETING") {
    return {
      kind: "BOOK_CALL",
      urgent: false,
      connectedSince: item.stateSince,
    };
  }
  if (item.nextStep === "AWAIT_ANSWER") {
    return { kind: "AWAIT_ANSWER", urgent: false };
  }
  if (item.nextStep === "EXPRESS_INTEREST") {
    return { kind: "EXPRESS_INTEREST", urgent: false };
  }
  return { kind: "NONE", urgent: false };
}

/**
 * The one definition of "Needs you" for a relationship: its next step is
 * the person's own to do now (every urgent step has a button).
 */
export function isOwnStepCode(step: RelationshipNextStep): boolean {
  return step.urgent;
}

// ---------------------------------------------------------------------------
// The list's own order: keyset over (stateSince desc, relationshipId desc).
// ---------------------------------------------------------------------------

export const LIST_PAGE_SIZE = 20;

export function listOrder(
  a: Pick<RelationshipSummaryDto, "stateSince" | "relationshipId">,
  b: Pick<RelationshipSummaryDto, "stateSince" | "relationshipId">,
): number {
  const byTime = Date.parse(b.stateSince) - Date.parse(a.stateSince);
  return byTime !== 0
    ? byTime
    : b.relationshipId.localeCompare(a.relationshipId);
}

export function cursorOf(
  item: Pick<RelationshipSummaryDto, "stateSince" | "relationshipId">,
): string {
  return `${item.stateSince}~${item.relationshipId}`;
}

/** The page after `cursor` (null: the first), and the cursor for the next. */
export function pageAfter<
  T extends Pick<RelationshipSummaryDto, "stateSince" | "relationshipId">,
>(
  ordered: readonly T[],
  cursor: string | null,
  size: number = LIST_PAGE_SIZE,
): { readonly items: readonly T[]; readonly next: string | null } {
  let start = 0;
  if (cursor !== null) {
    const [at, id] = cursor.split("~");
    const time = Date.parse(at ?? "");
    start = ordered.findIndex((item) => {
      const t = Date.parse(item.stateSince);
      return t < time || (t === time && item.relationshipId < (id ?? ""));
    });
    if (start === -1) return { items: [], next: null };
  }
  const items = ordered.slice(start, start + size);
  const last = items.at(-1);
  return {
    items,
    next:
      last === undefined || start + size >= ordered.length
        ? null
        : cursorOf(last),
  };
}

// ---------------------------------------------------------------------------
// Needs you: one card per relationship and kind.
// ---------------------------------------------------------------------------

/**
 * "Later" on a Needs you card: a reminder for tomorrow morning, marked in
 * its note so the queue knows it. Until it is due the relationship's step
 * stays off the queue; once due it comes back with its own action.
 */
export const NEEDS_YOU_LATER = "Later from Needs you";

/** The reminder note for "Later": the marker, and the action to come back to. */
export function laterNote(action: {
  readonly label: string;
  readonly href: string | null;
}): string {
  return action.href === null
    ? NEEDS_YOU_LATER
    : `${NEEDS_YOU_LATER} · ${action.label} · ${action.href}`;
}

const LATER_NOTE = new RegExp(
  `^${NEEDS_YOU_LATER}(?: · ([^·]{1,40}) · (/[^\\s]{1,300}))?$`,
  "u",
);

/** The action a "Later" reminder carries; null when it is not one. */
export function laterAction(
  reminder: Pick<ReminderDto, "note">,
): { readonly label: string; readonly href: string | null } | null {
  const match = reminder.note === null ? null : LATER_NOTE.exec(reminder.note);
  if (match === null) return null;
  const label = match[1];
  const href = match[2];
  return label === undefined || href === undefined
    ? { label: "Done", href: null }
    : { label, href };
}

/** Relationships put off with "Later" whose reminder is not due yet. */
export function snoozedRelationships(
  reminders: readonly ReminderDto[],
  now: number,
): ReadonlySet<string> {
  return new Set(
    reminders.flatMap((reminder) =>
      reminder.relationshipId !== null &&
      reminder.status === "PENDING" &&
      Date.parse(reminder.dueAt) > now &&
      laterAction(reminder) !== null
        ? [reminder.relationshipId]
        : [],
    ),
  );
}

/**
 * The card already names who: "Savanna Seed Partners asked for Pitch deck"
 * reads "Asked for Pitch deck" under their name.
 */
export function withoutName(title: string, name: string): string {
  if (!title.toLowerCase().startsWith(`${name.toLowerCase()} `)) return title;
  const rest = title.slice(name.length + 1).trim();
  return rest.length === 0
    ? title
    : `${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
}

type Family = "reply" | "answer" | "files" | "money" | "other";

/** What a notice is about, so a step and its notice make one card. */
const NOTICE_FAMILY: Partial<Record<NotificationDto["kind"], Family>> = {
  CHAT_MESSAGE: "reply",
  Q_MESSAGE: "reply",
  EMAIL_RECEIVED: "reply",
  INTEREST_RECEIVED: "answer",
  CONNECTION_REQUESTED: "answer",
  DILIGENCE: "files",
  COMMITMENT: "money",
  COMMITMENT_DETECTED: "money",
};

const STEP_FAMILY: Partial<Record<RelationshipNextStep["kind"], Family>> = {
  REPLY: "reply",
  FOLLOW_UP: "reply",
  ANSWER: "answer",
  UPLOAD_SHARE: "files",
  REVIEW_FILES: "files",
  COMMITMENT: "money",
};

const LINK =
  /^\/relationships\/(company|investor)\/([0-9a-f-]{36})(?:\/(messages|diligence))?/i;

type CardDraft = Omit<NeedsYouCardDto, "noticeIds" | "count"> & {
  noticeIds: string[];
  count: number;
};

function card(
  fields: Pick<NeedsYouCardDto, "key" | "source" | "latestAt"> &
    Partial<NeedsYouCardDto>,
): CardDraft {
  return {
    relationship: null,
    title: null,
    count: 1,
    reminderId: null,
    notice: null,
    later: null,
    step: null,
    deckPending: null,
    ...fields,
    noticeIds: [...(fields.noticeIds ?? [])],
  };
}

/**
 * Unread notices, due reminders and each relationship's own step, folded
 * to one card per relationship and kind (or per kind and title when the
 * notice names no relationship), newest first; the founder's deck review
 * leads. The relationship is matched from the notice's own link against
 * the person's own list, never from the notice's words.
 */
export function needsYouCards(input: {
  readonly notices: readonly NotificationDto[];
  readonly reminders: readonly ReminderDto[];
  readonly items: readonly RelationshipSummaryDto[];
  readonly side: StepSide;
  readonly now: number;
  readonly steps?:
    | readonly {
        readonly item: RelationshipSummaryDto;
        readonly step: RelationshipNextStep;
        readonly at: string;
      }[]
    | undefined;
  readonly deckReview?:
    | { readonly pending: number; readonly at: string }
    | null
    | undefined;
}): readonly NeedsYouCardDto[] {
  const byCounterpart = new Map(
    input.items.map((item) => [item.counterpart.id.toLowerCase(), item]),
  );
  const byRelationship = new Map(
    input.items.map((item) => [item.relationshipId, item]),
  );
  const cards = new Map<string, CardDraft>();
  /** relationship|family pairs a card already stands for. */
  const families = new Set<string>();
  const ordered = input.notices
    .filter((notice) => !notice.read)
    .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const notice of ordered) {
    const match = notice.linkPath === null ? null : LINK.exec(notice.linkPath);
    const relationship =
      match?.[2] === undefined
        ? null
        : (byCounterpart.get(match[2].toLowerCase()) ?? null);
    const key =
      relationship === null
        ? `${notice.kind}|${notice.title.trim().toLowerCase()}`
        : `${relationship.relationshipId}|${notice.kind}`;
    const existing = cards.get(key);
    if (existing !== undefined) {
      existing.count += 1;
      existing.noticeIds.push(notice.id);
      continue;
    }
    cards.set(
      key,
      card({
        key,
        source: "NOTICE",
        title:
          relationship === null
            ? notice.title
            : withoutName(notice.title, relationship.counterpart.name),
        relationship,
        latestAt: notice.createdAt,
        noticeIds: [notice.id],
        notice: { kind: notice.kind, linkPath: notice.linkPath },
      }),
    );
    if (relationship !== null) {
      families.add(
        `${relationship.relationshipId}|${NOTICE_FAMILY[notice.kind] ?? "other"}`,
      );
    }
  }
  const snoozed = snoozedRelationships(input.reminders, input.now);
  /** Due "Later" reminders by relationship: a step that is back takes them. */
  const laterDue = new Map<string, string>();
  for (const reminder of input.reminders) {
    const due =
      reminder.status === "DELIVERED" ||
      (reminder.status === "PENDING" &&
        Date.parse(reminder.dueAt) <= input.now);
    if (!due || reminder.meetingId !== null) continue;
    const later = laterAction(reminder);
    if (later !== null && reminder.relationshipId !== null) {
      laterDue.set(reminder.relationshipId, reminder.id);
    }
    const relationship =
      reminder.relationshipId === null
        ? null
        : (byRelationship.get(reminder.relationshipId) ?? null);
    cards.set(
      `reminder|${reminder.id}`,
      card({
        key: `reminder|${reminder.id}`,
        source: "REMINDER",
        title: reminder.title,
        relationship,
        latestAt: reminder.dueAt,
        reminderId: reminder.id,
        later,
      }),
    );
    if (relationship !== null) {
      // A due reminder is the relationship's follow-up.
      families.add(`${relationship.relationshipId}|follow-up`);
    }
  }
  for (const { item, step, at } of input.steps ?? []) {
    if (!isOwnStepCode(step)) continue;
    if (snoozed.has(item.relationshipId)) continue;
    const family = STEP_FAMILY[step.kind] ?? "other";
    const followUp = step.kind === "FOLLOW_UP";
    if (
      (family !== "other" &&
        families.has(`${item.relationshipId}|${family}`)) ||
      (followUp && families.has(`${item.relationshipId}|follow-up`))
    ) {
      continue;
    }
    const key = `${item.relationshipId}|step`;
    // A "Later" that came due for this relationship: the step is back, so
    // its reminder card is folded into it and cleared with it.
    const later = laterDue.get(item.relationshipId);
    if (later !== undefined) cards.delete(`reminder|${later}`);
    cards.set(
      key,
      card({
        key,
        source: "STEP",
        relationship: item,
        latestAt: at,
        reminderId: later ?? null,
        step,
      }),
    );
  }
  const sorted = [...cards.values()].toSorted(
    (a, b) => Date.parse(b.latestAt) - Date.parse(a.latestAt),
  );
  const review = input.deckReview;
  if (
    input.side !== "COMPANY" ||
    review === null ||
    review === undefined ||
    review.pending <= 0
  ) {
    return sorted;
  }
  return [
    card({
      key: "deck-review",
      source: "DECK_REVIEW",
      latestAt: review.at,
      deckPending: review.pending,
    }),
    ...sorted,
  ];
}

// ---------------------------------------------------------------------------
// The investor's portfolio: invested companies whose amount is unrecorded.
// ---------------------------------------------------------------------------

/** How many portfolio rows read their commitment beside the list. */
export const PORTFOLIO_READ_LIMIT = 12;

/** INVESTED relationships (the projector's state), newest first. */
export function portfolioOf(
  items: readonly RelationshipSummaryDto[],
): readonly RelationshipSummaryDto[] {
  return items
    .filter((item) => item.state === "INVESTED")
    .toSorted(
      (a, b) =>
        Date.parse(b.stateSince) - Date.parse(a.stateSince) ||
        a.counterpart.name.localeCompare(b.counterpart.name),
    );
}

/**
 * Invested companies whose amount is not recorded: their commitment read
 * answered and holds none. A read that failed is not "none" and is left
 * out.
 */
export function unrecordedInvestments(
  portfolio: readonly RelationshipSummaryDto[],
  commitments: ReadonlyMap<string, RelationshipCommitmentsDto | undefined>,
): readonly RelationshipSummaryDto[] {
  return portfolio.slice(0, PORTFOLIO_READ_LIMIT).filter((item) => {
    const read = commitments.get(item.relationshipId);
    return read !== undefined && read.current === null;
  });
}

// ---------------------------------------------------------------------------
// The composition, over reads made as the asking person.
// ---------------------------------------------------------------------------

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
    .map((item) =>
      card({
        key: `${item.relationshipId}|record`,
        source: "RECORD",
        relationship: item,
        latestAt: item.stateSince,
      }),
    );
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
