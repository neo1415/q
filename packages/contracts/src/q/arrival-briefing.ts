import { z } from "zod";

import { NamedPictureSchema } from "../common/named-picture.js";
import { FitBandSchema } from "../http/fit.js";
import { ArrivalSnapshotSchema } from "./arrival-snapshot.js";
import { QAttentionReportSchema } from "./attention.js";
import { HomeBlockRequestSchema, HomeBlockSchema } from "./home-block.js";
import { ReadinessFollowUpSchema } from "./readiness.js";

/**
 * The arrival briefing as one Q API read (owner decision 4 Dec 2026: q-api
 * assembles the arrival briefing, so a phone and the web are told the same
 * thing). The person's own, by the verified token: nothing in the request
 * names an actor, a tenant or an organisation.
 *
 * A POST because the browser's memory of what it already showed (up to 200
 * company ids and 200 dismissed drafts) does not fit a query string; it
 * reads and changes nothing, so a repeat is harmless.
 */
export const Q_ARRIVAL_BRIEFING_PATH = "/v1/q/arrival/briefing" as const;

const IsoTime = z.string().datetime({ offset: true });

export const ArrivalBriefingRequestSchema = z
  .object({
    /** When this device last saw Q; null: unknown (the last day is read). */
    since: IsoTime.nullable(),
    browser: z
      .object({
        /** Held drafts this device dismissed on Work (audit D-E6). */
        dismissedHeld: z.array(z.string().max(80)).max(200).optional(),
        /** Companies earlier arrivals showed here; null: none remembered. */
        seenMatches: z.array(z.string().uuid()).max(200).nullable().optional(),
      })
      .strict()
      .optional(),
    /**
     * The interface language the person reads in, so Q's stored questions
     * are said in it (the same translation the web applied). Absent: as
     * stored.
     */
    language: z
      .string()
      .min(2)
      .max(35)
      .regex(/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u)
      .optional(),
    /**
     * Home's block (greeting facts, starters, Q's briefing facts); absent:
     * not asked for, and the answer has no `home`.
     */
    home: HomeBlockRequestSchema.optional(),
  })
  .strict();
export type ArrivalBriefingRequest = z.input<
  typeof ArrivalBriefingRequestSchema
>;

/** One kind of thing done or received, with a few of the names it touched. */
export const ArrivalActivityCountSchema = z
  .object({
    n: z.number().int().min(0),
    names: z.array(z.string().max(400)).max(20).readonly(),
  })
  .strict();

/** What was recorded since the last visit; a field not read is absent. */
export const ArrivalActivitySchema = z
  .object({
    sent: ArrivalActivityCountSchema.optional(),
    booked: ArrivalActivityCountSchema.optional(),
    interest: ArrivalActivityCountSchema.optional(),
    held: ArrivalActivityCountSchema.optional(),
    replies: ArrivalActivityCountSchema.optional(),
    matches: ArrivalActivityCountSchema.optional(),
  })
  .strict();

const Text = z.string().max(8_000);
const LongText = z.string().max(40_000);
const Ref = z.string().min(1).max(200);

/** One decision, with the exact content its verbs act on. */
export const ArrivalCardSchema = z
  .object({
    key: Ref,
    kind: z.enum(["APPROVAL", "HELD"]),
    approvalId: Ref.nullable(),
    draftId: Ref.nullable(),
    relationshipId: Ref.nullable(),
    /** The other side's name, when known. */
    counterpart: Text.nullable(),
    named: NamedPictureSchema.nullable(),
    /** What the card is, in a line ("Reply to Halyard Security"). */
    title: Text,
    summary: LongText,
    /** The exact message Q would send; null when the card is not a message. */
    message: LongText.nullable(),
    /** Their latest words, when they wrote last. */
    theySaid: LongText.nullable(),
    /** Held: why Q held it back; otherwise the bound preview. */
    reason: LongText.nullable(),
    canDecide: z.boolean(),
    at: z.string().max(64),
  })
  .strict();
export type ArrivalCard = z.infer<typeof ArrivalCardSchema>;

export const ArrivalMatchSchema = z
  .object({
    companyId: Ref,
    name: Text,
    line: LongText.nullable(),
    stage: Text.nullable(),
    /** ISO alpha-2 head-office country, as the company states it. */
    country: Text.nullable(),
    band: FitBandSchema.nullable(),
    /** The canonical mandate fit out of 10; null or absent: none shown. */
    score: z.number().min(0).max(10).nullable().optional(),
    /** Q's take, in words, from the fit profile (or the slate's reasons). */
    take: LongText,
  })
  .strict();
export type ArrivalMatch = z.infer<typeof ArrivalMatchSchema>;

export const ArrivalMatchesSchema = z
  .object({
    /**
     * SINCE_LAST_VISIT: the device knows what it showed before.
     * NOT_LOOKED_AT: it does not, so nothing is claimed about "new".
     */
    label: z.enum(["SINCE_LAST_VISIT", "NOT_LOOKED_AT"]),
    items: z.array(ArrivalMatchSchema).max(50).readonly(),
    /** How many there are in all (items are the first few). */
    total: z.number().int().min(0),
  })
  .strict();
export type ArrivalMatches = z.infer<typeof ArrivalMatchesSchema>;

/** A founder's first answer after onboarding (founder-start). */
export const FounderStartSchema = z
  .object({
    areas: z
      .object({
        total: z.number().int().min(0),
        strong: z.number().int().min(0),
        developing: z.number().int().min(0),
        gap: z.number().int().min(0),
        unknown: z.number().int().min(0),
      })
      .strict(),
    gaps: z.array(Text).max(3).readonly(),
    next: z.object({ title: Text, href: Text.nullable() }).strict().nullable(),
    working: z.array(Text).max(2).readonly(),
  })
  .strict();
export type FounderStart = z.infer<typeof FounderStartSchema>;

/**
 * Everything the arrival briefing says and shows. A read that failed is
 * absent or null (and, where it matters, named in `attention.unread`);
 * never an empty list standing in for a failure.
 */
export const ArrivalBriefingSchema = z
  .object({
    firstName: z.string().max(80).nullable(),
    /** Their own zone from Capital Q; null: the device's is used. */
    timeZone: z.string().max(64).nullable(),
    /** Null: what happened could not be read. */
    activity: ArrivalActivitySchema.nullable(),
    /** Hours since the last visit this device knows; null: unknown. */
    hoursAway: z.number().min(0).nullable(),
    cards: z.array(ArrivalCardSchema).max(20).readonly(),
    /** Titles of notices still waiting on them. */
    waiting: z.array(Text).max(200).readonly().optional(),
    /** One report of what needs them, unread sources named; null: none. */
    attention: QAttentionReportSchema.nullable().optional(),
    /** The Arrival Snapshot this briefing was said from, when read. */
    snapshot: ArrivalSnapshotSchema.optional(),
    /** Where each attention line is acted on, by item key (in-app paths). */
    attentionLinks: z
      .record(z.string().max(200), z.string().max(2_000))
      .optional(),
    /** What their agents finished in the window; null: not read. */
    jobsDone: ArrivalActivityCountSchema.nullable().optional(),
    /** Investors: new companies matching their mandate; null: not read. */
    matches: ArrivalMatchesSchema.nullable().optional(),
    /** Founders: Q's open questions; null: not read; absent: not a founder. */
    questions: z
      .array(ReadinessFollowUpSchema)
      .max(20)
      .readonly()
      .nullable()
      .optional(),
    /** Today's setup reminder count (0 or 1); absent: none. */
    setupReminders: z.number().int().min(0).optional(),
    /** Founders: deck sections Q read, waiting on their check. */
    deckReview: z
      .object({ pending: z.number().int().min(0), href: Text })
      .strict()
      .nullable()
      .optional(),
    /** Founders: Q's first answer after onboarding. */
    start: FounderStartSchema.optional(),
    /**
     * HOME_ONLY: the request asked for Home's block alone, so the arrival's
     * own reads were not made: `activity` null and `cards` empty then say
     * nothing either way. Absent: the full briefing.
     */
    scope: z.literal("HOME_ONLY").optional(),
    /** Home's block, when the request asked for it. */
    home: HomeBlockSchema.optional(),
  })
  .strict();
export type ArrivalBriefing = z.infer<typeof ArrivalBriefingSchema>;
