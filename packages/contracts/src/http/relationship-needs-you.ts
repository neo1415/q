import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { CurrencyCodeSchema } from "../common/money.js";
import { UtcTimestampSchema } from "../common/time.js";
import { CommitmentNextStepSchema } from "./capital-rounds.js";
import {
  RelationshipStateV2Schema,
  RelationshipSummaryDtoSchema,
} from "./relationships.js";
import { NotificationKindSchema } from "./schedule.js";

/**
 * A relationship's ONE next step from the side reading it (mobile page
 * loaders, 5 Dec 2026; was the web's `nextStepFor`). Decided by the
 * Network context (`@capital-q/network/steps`) from the facts the reads
 * own: open diligence requests or unopened shares, a commitment waiting on
 * this side, the projector's own next step, unread chat, a due reminder,
 * the next call. Codes and data only: the client words the button, its
 * link and the short why. `urgent`: theirs to do now.
 */
export const RelationshipNextStepSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("UPLOAD_SHARE"),
      urgent: z.literal(true),
      openRequests: z.number().int().min(1),
      firstOpenTitle: z.string().nullable(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("REVIEW_FILES"),
      urgent: z.literal(true),
      unopenedShares: z.number().int().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("COMMITMENT"),
      urgent: z.literal(true),
      next: CommitmentNextStepSchema,
      amount: z.string(),
      currencyCode: CurrencyCodeSchema,
    })
    .strict(),
  z.object({ kind: z.literal("ANSWER"), urgent: z.literal(true) }).strict(),
  z
    .object({
      kind: z.literal("REPLY"),
      urgent: z.literal(true),
      unread: z.number().int().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("FOLLOW_UP"),
      urgent: z.literal(true),
      /** True: a reminder came due; false: the projector's own follow-up. */
      reminderDue: z.boolean(),
    })
    .strict(),
  z.object({ kind: z.literal("DECIDE"), urgent: z.literal(true) }).strict(),
  z.object({ kind: z.literal("RESUME"), urgent: z.literal(false) }).strict(),
  z
    .object({
      kind: z.literal("CALL_BOOKED"),
      urgent: z.literal(false),
      startsAt: UtcTimestampSchema,
    })
    .strict(),
  /** The calls could not be read: no "Book a call" over a call unseen. */
  z
    .object({ kind: z.literal("CALLS_UNREAD"), urgent: z.literal(false) })
    .strict(),
  z
    .object({
      kind: z.literal("BOOK_CALL"),
      urgent: z.literal(false),
      connectedSince: UtcTimestampSchema,
    })
    .strict(),
  z
    .object({ kind: z.literal("AWAIT_ANSWER"), urgent: z.literal(false) })
    .strict(),
  z
    .object({ kind: z.literal("EXPRESS_INTEREST"), urgent: z.literal(false) })
    .strict(),
  z.object({ kind: z.literal("NONE"), urgent: z.literal(false) }).strict(),
]);
export type RelationshipNextStep = z.infer<typeof RelationshipNextStepSchema>;

/**
 * `GET /v1/network/relationships/needs-you[?companyId=&parts=]`: the
 * Relationships Overview's "Needs you" queue and every relationship's own
 * next step (so Pipeline's filter and the queue are one list), composed
 * from the person's own reads as them.
 */
export const NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH =
  "/v1/network/relationships/needs-you" as const;

export const RelationshipNeedsYouQuerySchema = z
  .object({
    /** A founder's own company; absent: the actor's investor organisation. */
    companyId: UuidSchema.optional(),
    /** "steps": only the steps and counts (Pipeline); the queue is skipped. */
    parts: z.enum(["all", "steps"]).optional(),
  })
  .strict();
export type RelationshipNeedsYouQuery = z.infer<
  typeof RelationshipNeedsYouQuerySchema
>;

/**
 * One "Needs you" card: a notice (folded per relationship and kind), a due
 * reminder, a relationship's own next step, an investment with no amount
 * recorded (investor), or Q's deck reading waiting on the founder's check.
 */
export const NeedsYouCardDtoSchema = z
  .object({
    key: z.string().min(1).max(1000),
    source: z.enum(["NOTICE", "REMINDER", "STEP", "RECORD", "DECK_REVIEW"]),
    /** The relationship it is about, from the person's own list. */
    relationship: RelationshipSummaryDtoSchema.nullable(),
    /** NOTICE (without the counterpart's name) and REMINDER titles. */
    title: z.string().nullable(),
    latestAt: UtcTimestampSchema,
    /** How many notices this card stands for. */
    count: z.number().int().min(1),
    noticeIds: z.array(UuidSchema),
    reminderId: UuidSchema.nullable(),
    /** NOTICE: what kind, and where its own link goes. */
    notice: z
      .object({
        kind: NotificationKindSchema,
        linkPath: z.string().nullable(),
      })
      .strict()
      .nullable(),
    /** REMINDER: the action a "Later" reminder carries in its note. */
    later: z
      .object({ label: z.string(), href: z.string().nullable() })
      .strict()
      .nullable(),
    /** STEP: the relationship's own next step. */
    step: RelationshipNextStepSchema.nullable(),
    /** DECK_REVIEW: deck sections Q read that the founder has not checked. */
    deckPending: z.number().int().min(1).nullable(),
  })
  .strict();
export type NeedsYouCardDto = z.infer<typeof NeedsYouCardDtoSchema>;

export const RelationshipStepEntrySchema = z
  .object({
    relationship: RelationshipSummaryDtoSchema,
    step: RelationshipNextStepSchema,
    /** When it last moved: a message, else the state change. */
    at: UtcTimestampSchema,
  })
  .strict();
export type RelationshipStepEntry = z.infer<typeof RelationshipStepEntrySchema>;

export const RelationshipNeedsYouDtoSchema = z
  .object({
    side: z.enum(["COMPANY", "INVESTOR"]),
    total: z.number().int().min(0),
    counts: z.partialRecord(RelationshipStateV2Schema, z.number().int()),
    /** Every relationship of their own list, in its order. */
    steps: z.array(RelationshipStepEntrySchema),
    /** The queue, newest first (the deck review leads); null: not asked. */
    cards: z.array(NeedsYouCardDtoSchema).nullable(),
    /** The notices could not be read: say so, never "nothing". */
    unavailable: z.boolean(),
  })
  .strict();
export type RelationshipNeedsYouDto = z.infer<
  typeof RelationshipNeedsYouDtoSchema
>;
