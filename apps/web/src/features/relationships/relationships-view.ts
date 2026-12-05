import type {
  CommitmentNextStep,
  NeedsYouCardDto,
  NotificationDto,
  RelationshipNextStep,
  RelationshipStateV2,
  RelationshipSummaryDto,
  ReminderDto,
} from "@capital-q/contracts";
import {
  LIST_PAGE_SIZE,
  needsYouCards as needsYouCodes,
  nextStepOf,
  type RowFacts,
  type StepSide,
} from "@capital-q/network/steps";

import { money } from "@/features/capital/money";
import {
  DECK_REVIEW_TITLE,
  deckReviewLine,
} from "@/features/company/material/deck-pending";

import { relationshipHref as relationshipHrefOf } from "./relationship-words";

// The rules themselves are the Network context's (mobile page loaders,
// 5 Dec 2026), shared with the API: this module only words them.
export {
  commitmentFacts,
  cursorOf,
  lastActivityAt,
  laterAction,
  laterNote,
  listOrder,
  NEEDS_YOU_LATER,
  pageAfter,
  rowFacts,
  snoozedRelationships,
  withoutName,
  type CommitmentFact,
  type RowFacts,
} from "@capital-q/network/steps";

/**
 * The Relationships list's view model (founder critique 2026-10-04: "next
 * steps are not obvious, what is important is ambiguous"). Pure, so the
 * words and the order are tested as words and order:
 *   - one next step per relationship, as a button, with a short why;
 *   - "Needs you" deduped to one card per relationship and kind;
 *   - keyset cursors over the list's own order.
 * Nothing is scored or ranked: the order is the projection's own time.
 */

export type ListSide = StepSide;

const COMMITMENT_STEP: Readonly<Record<CommitmentNextStep, string>> = {
  CONFIRM_AMOUNT: "Confirm amount",
  MARK_SENT: "Mark as sent",
  CONFIRM_RECEIVED: "Confirm received",
};

export type NextStep = {
  /** The button's words; null when nothing is theirs to do. */
  readonly label: string | null;
  readonly href: string | null;
  readonly icon:
    "upload" | "file" | "reply" | "calendar" | "answer" | "money" | null;
  /** One short line under the name on a phone. */
  readonly why: string;
  /** Theirs to do now: sorts first under Needs you and gets the strong button. */
  readonly urgent: boolean;
  /** The step as the Network context decided it (what the words say). */
  readonly code: RelationshipNextStep;
};

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const callTime = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "now", "5m", "3h", "2d", else "27 Sep": the time since, at a glance. */
export function since(iso: string, now: number): string {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${String(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${String(hours)}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${String(days)}d`;
  return shortDate.format(new Date(iso));
}

const STAGE_TONES: Readonly<
  Record<RelationshipStateV2, "positive" | "waiting" | "accent" | "neutral">
> = {
  DISCOVERED: "neutral",
  INTEREST_EXPRESSED: "waiting",
  CONNECTED: "positive",
  MEETING_HELD: "positive",
  IN_DILIGENCE: "accent",
  INVESTED: "positive",
  // A pause or a pass is neutral, never an alarm (Pass is neutral, not red).
  PAUSED: "neutral",
  PASSED: "neutral",
  DECLINED: "neutral",
};

export function stageTone(state: RelationshipStateV2) {
  return STAGE_TONES[state];
}

/**
 * The ONE next step for a relationship, from the side reading it. The list
 * row and the relationship page's hero both say this, so they never differ.
 */
export function nextStepFor(
  item: Pick<RelationshipSummaryDto, "stateSince" | "nextStep">,
  facts: RowFacts | undefined,
  side: ListSide,
  now: number,
  base: string,
): NextStep {
  return nextStepWords(nextStepOf(item, facts, side, now), side, now, base);
}

/** A step the Network context decided, in this page's words and links. */
export function nextStepWords(
  code: RelationshipNextStep,
  side: ListSide,
  now: number,
  base: string,
): NextStep {
  const step = (
    label: string | null,
    href: string | null,
    icon: NextStep["icon"],
    why: string,
  ): NextStep => ({ label, href, icon, why, urgent: code.urgent, code });
  switch (code.kind) {
    case "UPLOAD_SHARE":
      return step(
        "Upload & share",
        `${base}/diligence`,
        "upload",
        code.openRequests === 1 && code.firstOpenTitle !== null
          ? `Asked for ${code.firstOpenTitle}`
          : `${String(code.openRequests)} documents requested`,
      );
    case "REVIEW_FILES":
      return step(
        "Review files",
        `${base}/diligence`,
        "file",
        code.unopenedShares === 1
          ? "1 new document shared"
          : `${String(code.unopenedShares)} new documents shared`,
      );
    case "COMMITMENT":
      // Money waits on this side: done on Capital, where the card asks once
      // more before anything is recorded.
      return step(
        COMMITMENT_STEP[code.next],
        capitalHref(side),
        "money",
        `Commitment ${money(code.amount, code.currencyCode)}`,
      );
    case "ANSWER":
      return step(
        "Answer",
        base,
        "answer",
        side === "COMPANY" ? "Interested in your company" : "Wants to connect",
      );
    case "REPLY":
      return step(
        "Reply",
        `${base}/messages`,
        "reply",
        code.unread === 1
          ? "1 new message"
          : `${String(code.unread)} new messages`,
      );
    case "FOLLOW_UP":
      return step(
        "Follow up",
        `${base}/messages`,
        "reply",
        code.reminderDue ? "Reminder due" : "After your call",
      );
    case "DECIDE":
      return step("Decide next step", base, null, "After your call");
    case "RESUME":
      return step("Resume", base, null, "Paused");
    case "CALL_BOOKED":
      return step(
        null,
        null,
        null,
        `Call ${callTime.format(new Date(code.startsAt))}`,
      );
    case "CALLS_UNREAD":
      // Unknown is not "none booked": no Book a call over a call we can't see.
      return step(null, null, null, "Calls couldn't be read just now");
    case "BOOK_CALL":
      return step(
        "Book a call",
        `${base}#calls`,
        "calendar",
        `Connected ${since(code.connectedSince, now)}`,
      );
    case "AWAIT_ANSWER":
      return step(null, null, null, "Waiting on them");
    case "EXPRESS_INTEREST":
      return step("Express interest", base, null, "Not yet in touch");
    case "NONE":
      return step(null, null, null, "");
  }
}

/** Where a commitment's step is done: the side's commitments on Capital. */
function capitalHref(side: ListSide): string {
  return side === "COMPANY"
    ? "/relationships?view=capital&tab=raise#commitments"
    : "/relationships?view=capital#commitments";
}

export const PAGE_SIZE = LIST_PAGE_SIZE;

// ---------------------------------------------------------------------------
// Needs you: one card per relationship and kind (founder screenshot: ten
// raw notices, "New call: check something" twice, "Rehearse your call"
// twice, "Q is waiting to be let in" twice).
// ---------------------------------------------------------------------------

export type NeedsYouCard = {
  readonly key: string;
  readonly title: string;
  /** The relationship it is about, when its link names one. */
  readonly relationship: RelationshipSummaryDto | null;
  readonly latestAt: string;
  /** How many notices this card stands for. */
  readonly count: number;
  readonly noticeIds: readonly string[];
  readonly reminderId: string | null;
  readonly action: { readonly label: string; readonly href: string | null };
  /**
   * A relationship's own next step (not a notice): it leaves when the step
   * is done, so it has no dismiss.
   */
  readonly step?: boolean;
  /** A second line for a card about no one relationship (the deck review). */
  readonly detail?: string;
  /**
   * An invested company whose amount is not recorded (investor): the card
   * opens the record sheet in place instead of a link.
   */
  readonly record?: {
    readonly relationshipId: string;
    readonly name: string;
    readonly since: string;
  };
};

/** Tomorrow at 09:00 in the reader's own time zone (Later's "morning"). */
export function tomorrowMorning(now: Date): string {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  return next.toISOString();
}

/**
 * The one definition of "Needs you" for a relationship (live check
 * 2026-10-16: the Overview said nothing while Pipeline and Capital each
 * listed steps): its next step is the person's own to do now. Pipeline's
 * filter counts these; the Overview lists every one of them beside the
 * notices; Capital's commitments reach it through `RowFacts.commitment`.
 */
export function isOwnStep(step: NextStep): boolean {
  return step.urgent && step.label !== null;
}

function actionFor(
  kind: NotificationDto["kind"],
  side: ListSide,
  href: string | null,
): { readonly label: string; readonly href: string | null } {
  switch (kind) {
    case "DILIGENCE":
      return {
        label:
          side === "COMPANY" && href?.endsWith("/diligence") === true
            ? "Upload & share"
            : side === "INVESTOR"
              ? "Review files"
              : "Open",
        href,
      };
    case "INTEREST_RECEIVED":
    case "CONNECTION_REQUESTED":
      return { label: "Answer", href };
    // Accepted: the conversation is open, so the next move is to write.
    case "INTEREST_ACCEPTED":
      return { label: "Open", href };
    case "CHAT_MESSAGE":
    case "Q_MESSAGE":
    case "EMAIL_RECEIVED":
      return { label: "Reply", href };
    case "MEETING_PREP_READY":
      return { label: "Rehearse", href };
    case "MEETING_NOTES_READY":
      return { label: "Read notes", href };
    case "Q_WORK":
    case "Q_ERRAND":
    case "Q_STAND_IN":
    case "COMMITMENT_DETECTED":
    case "COMMITMENT":
    case "STARTUP_ALERT":
      return { label: "Review", href };
    // Q Workspace §8: never "get in touch"; viewing and saving are not
    // an invitation (§6.7.14).
    case "COMPANY_SAVED":
    case "VIEWING_DIGEST":
      return { label: "See analytics", href };
    case "REMINDER":
    case "MEETING_SCHEDULED":
    case "MEETING_CANCELLED":
    case "Q_SCOUT":
    case "MEETING_RECORDING_DECLINED":
    case "ACCOUNT_PAUSED":
    case "TIME_PROPOSED":
    case "HUMAN_REVIEW":
    case "VERIFICATION_DECIDED":
    case "VERIFICATION_REQUESTED":
    case "RELATIONSHIP_OUTCOME":
    case "DATA_EXPORT_READY":
      return href === null
        ? { label: "Got it", href: null }
        : { label: "Open", href };
  }
}

/**
 * Unread notices and due reminders, folded to one card per relationship
 * and kind, newest first (the Network context's rule, shared with the
 * API's `GET /v1/network/relationships/needs-you`), in this page's words.
 */
export function needsYouCards(input: {
  readonly notices: readonly NotificationDto[];
  readonly reminders: readonly ReminderDto[];
  readonly items: readonly RelationshipSummaryDto[];
  readonly side: ListSide;
  readonly now: number;
  /** Each relationship's own next step, from nextStepFor. */
  readonly steps?: readonly {
    readonly item: RelationshipSummaryDto;
    readonly step: NextStep;
    /** When it last moved: a message, else the state change. */
    readonly at: string;
  }[];
  /**
   * Founders (lead 2026-10-16): deck sections Q read that they have not
   * checked yet. A step, not a notice: it leaves when they are checked.
   */
  readonly deckReview?:
    | { readonly pending: number; readonly href: string; readonly at: string }
    | null
    | undefined;
}): readonly NeedsYouCard[] {
  const review = input.deckReview ?? null;
  return needsYouCodes({
    notices: input.notices,
    reminders: input.reminders,
    items: input.items,
    side: input.side,
    now: input.now,
    steps: input.steps?.map(({ item, step, at }) => ({
      item,
      step: step.code,
      at,
    })),
    deckReview:
      review === null ? null : { pending: review.pending, at: review.at },
  }).map((card) =>
    needsYouCardWords(card, input.side, input.now, review?.href ?? null),
  );
}

/** One card the Network context composed, in this page's words. */
export function needsYouCardWords(
  card: NeedsYouCardDto,
  side: ListSide,
  now: number,
  deckHref: string | null,
): NeedsYouCard {
  const base = {
    key: card.key,
    relationship: card.relationship,
    latestAt: card.latestAt,
    count: card.count,
    noticeIds: card.noticeIds,
    reminderId: card.reminderId,
  };
  switch (card.source) {
    case "NOTICE":
      return {
        ...base,
        title: card.title ?? "",
        action:
          card.notice === null
            ? { label: "Open", href: null }
            : actionFor(card.notice.kind, side, card.notice.linkPath),
      };
    case "REMINDER":
      return {
        ...base,
        title: card.title ?? "",
        action: card.later ?? { label: "Done", href: null },
      };
    case "STEP": {
      const step =
        card.step === null || card.relationship === null
          ? null
          : nextStepWords(
              card.step,
              side,
              now,
              relationshipHrefOf(card.relationship),
            );
      return {
        ...base,
        title: step?.why ?? "",
        action: { label: step?.label ?? "Open", href: step?.href ?? null },
        step: true,
      };
    }
    case "RECORD":
      return {
        ...base,
        title: "Record what you invested",
        action: { label: "Record amount", href: null },
        step: true,
        ...(card.relationship === null
          ? {}
          : {
              record: {
                relationshipId: card.relationship.relationshipId,
                name: card.relationship.counterpart.name,
                since: card.relationship.stateSince,
              },
            }),
      };
    case "DECK_REVIEW":
      return {
        ...base,
        title: DECK_REVIEW_TITLE,
        detail: deckReviewLine(card.deckPending ?? 0),
        action: { label: "Review sections", href: deckHref },
        step: true,
      };
  }
}
