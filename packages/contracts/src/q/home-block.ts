import { z } from "zod";

import { RelationshipStateV2Schema } from "../http/relationships.js";
import { QOwnContextSchema, QOwnJourneySchema } from "./me-context.js";

/**
 * Home's block on the arrival briefing (mobile, 5 Dec 2026: page loaders
 * item 1): who is arriving, the facts Home's greeting is chosen from, the
 * starters it offers and the facts of Q's briefing (R35), read by the Q
 * API under the person's own token so a phone and the web are told the
 * same thing.
 *
 * Facts and codes only. No sentence is composed here: each client says it
 * in its own words, in the person's language (the web through its message
 * catalogue). The only text is what a read returned verbatim: a name, a
 * counterpart's name, Q's own stored question, a requirement's stored
 * description. A read that failed or ran past its budget is absent or
 * UNKNOWN, never "none".
 */

/** Which parts of Home's block the caller wants. */
export const HomeBlockPartSchema = z.enum(["GREETING", "BRIEFING"]);
export type HomeBlockPart = z.infer<typeof HomeBlockPartSchema>;

export const HomeBlockRequestSchema = z
  .object({
    /** None: only who is arriving (context, arrival, unfinished setup). */
    parts: z.array(HomeBlockPartSchema).max(2),
    /**
     * Home's block alone: the arrival briefing's own reads are skipped
     * (the answer's `scope` is HOME_ONLY), so Home's greeting does not
     * wait on them.
     */
    only: z.boolean().optional(),
  })
  .strict();
export type HomeBlockRequest = z.infer<typeof HomeBlockRequestSchema>;

export const HomeKnownSchema = z.enum(["YES", "NO", "UNKNOWN"]);
export type HomeKnown = z.infer<typeof HomeKnownSchema>;

/**
 * First time or back: anyone with a company, an investor organisation or
 * a setup left part-way is back; UNKNOWN when Capital Q could not be asked.
 */
export const HomeArrivalSchema = z.enum(["FIRST_TIME", "RETURNING", "UNKNOWN"]);
export type HomeArrival = z.infer<typeof HomeArrivalSchema>;

const Id = z.string().min(1).max(200);
const Name = z.string().max(1_000);
const Text = z.string().max(8_000);
const Iso = z.string().max(64);

/** The founder's deck, from whichever place Capital Q holds one. */
export const HomeDeckFactSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("PREPARED"), artifactId: Id }).strict(),
  z.object({ kind: z.literal("UPLOADED") }).strict(),
  z.object({ kind: z.literal("NONE") }).strict(),
  z.object({ kind: z.literal("UNKNOWN") }).strict(),
]);
export type HomeDeckFact = z.infer<typeof HomeDeckFactSchema>;

/** One step of an unfinished setup, as the session holds it. */
export const HomeSetupStepSchema = z
  .object({ stepKey: z.string().min(1).max(200), status: z.string().max(40) })
  .strict();

/** Where an unfinished setup stands. */
export const HomeSetupFactsSchema = z
  .object({
    /** The session's eligible steps and their states (codes). */
    steps: z.array(HomeSetupStepSchema).max(200).readonly(),
    /** Q's last question, verbatim, still waiting; null: none waiting. */
    pending: Text.nullable(),
  })
  .strict();
export type HomeSetupFacts = z.infer<typeof HomeSetupFactsSchema>;

/** The facts a returning person's greeting is chosen from. */
export const HomeGreetingFactsSchema = z
  .object({
    /** Their profile's name, else the one they signed up with. */
    name: Name.nullable(),
    /** Whether their Discover slate has anything in it right now. */
    feed: HomeKnownSchema,
    /** Founders: whether a pitch video is on record. */
    pitch: HomeKnownSchema,
    /** Founders. */
    deck: HomeDeckFactSchema,
    /** The unfinished setup; absent: none, or not read. */
    setup: HomeSetupFactsSchema.optional(),
    /** Today's setup reminder is due (read, never claimed). */
    setupReminder: z.boolean(),
  })
  .strict();
export type HomeGreetingFacts = z.infer<typeof HomeGreetingFactsSchema>;

/** Where verification stands, when something is still asked of them. */
export const HomeVerifyStateSchema = z.enum([
  "NOT_STARTED",
  "WITH_CAPITAL_Q",
  "NEEDS_YOU",
  "DECLINED",
]);
export type HomeVerifyState = z.infer<typeof HomeVerifyStateSchema>;

/** What Home offers beside the composer, in order; each client words it. */
export const HomeStarterSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("RESUME_SETUP"), journey: QOwnJourneySchema })
    .strict(),
  z
    .object({
      kind: z.literal("VERIFY"),
      state: HomeVerifyStateSchema,
      /** The organisation's name as Capital Q holds it; null: none. */
      organisationName: Name.nullable(),
    })
    .strict(),
  z.object({ kind: z.literal("PERSONA"), journey: QOwnJourneySchema }).strict(),
]);
export type HomeStarter = z.infer<typeof HomeStarterSchema>;

export const HomeApprovalFactSchema = z
  .object({
    approvalId: Id,
    summary: Text,
    conversationId: Id.nullable(),
  })
  .strict();

export const HomeRelationshipFactSchema = z
  .object({
    relationshipId: Id,
    counterpart: z
      .object({
        kind: z.enum(["COMPANY", "INVESTOR_ORGANISATION"]),
        id: Id,
        name: Name,
      })
      .strict(),
    state: RelationshipStateV2Schema,
    stateSince: Iso,
    /** The next booked call (R1); absent: not read, nothing is claimed. */
    calls: z
      .discriminatedUnion("status", [
        z.object({ status: z.literal("OK"), nextAt: Iso.nullable() }).strict(),
        z.object({ status: z.literal("UNAVAILABLE") }).strict(),
      ])
      .optional(),
  })
  .strict();
export type HomeRelationshipFact = z.infer<typeof HomeRelationshipFactSchema>;

export const HomeSetupNudgeFactSchema = z
  .object({
    journeyType: QOwnJourneySchema,
    doneCount: z.number().int().min(0),
    requiredCount: z.number().int().min(0),
    minutesLeft: z.number().int().min(0),
    day: z.string().max(16),
  })
  .strict();

export const HomeUpcomingCallSchema = z
  .object({ meetingId: Id, counterpartName: Name, startsAt: Iso })
  .strict();

const Approvals = z.array(HomeApprovalFactSchema).max(200).readonly();
const Relationships = z.array(HomeRelationshipFactSchema).max(500).readonly();
const Calls = z.array(HomeUpcomingCallSchema).max(100).readonly();

/**
 * Q's briefing facts (R35), per side. Each role's facts come only from
 * reads that role is authorised for: an investor's never read a company's
 * inbox or readiness. An absent field was not read.
 */
export const HomeBriefingFactsSchema = z.discriminatedUnion("role", [
  z
    .object({
      role: z.literal("FOUNDER"),
      /** Changes since this instant are news. */
      since: Iso,
      approvals: Approvals.optional(),
      relationships: Relationships.optional(),
      interest: z
        .array(z.object({ interestId: Id, investorName: Name }).strict())
        .max(200)
        .readonly()
        .optional(),
      /** Outstanding readiness requirements (codes, stored descriptions). */
      readinessGaps: z
        .array(
          z
            .object({ requirement: z.string().max(200), description: Text })
            .strict(),
        )
        .max(50)
        .readonly()
        .optional(),
      setupNudge: HomeSetupNudgeFactSchema.optional(),
      /** Their founder setup is started and not finished. */
      setupOpen: z.boolean().optional(),
      upcomingCalls: Calls.optional(),
    })
    .strict(),
  z
    .object({
      role: z.literal("INVESTOR"),
      since: Iso,
      approvals: Approvals.optional(),
      relationships: Relationships.optional(),
      /** Companies on their slate with a pitch. */
      pitches: z
        .array(
          z
            .object({
              companyId: Id,
              name: Name,
              /** The slate's reason: outside their declared regions. */
              outsideRegions: z.boolean(),
            })
            .strict(),
        )
        .max(100)
        .readonly()
        .optional(),
      pitchesOutsideRegions: z.boolean().optional(),
      mandate: z.enum(["ACTIVE", "NOT_ACTIVE", "NO_PREFERENCES"]).optional(),
      setupNudge: HomeSetupNudgeFactSchema.optional(),
      upcomingCalls: Calls.optional(),
    })
    .strict(),
]);
export type HomeBriefingFacts = z.infer<typeof HomeBriefingFactsSchema>;

export const HomeBlockSchema = z
  .object({
    /** Who they act as (the rule `GET /v1/q/me/context` applies). */
    context: QOwnContextSchema,
    arrival: HomeArrivalSchema,
    /** A setup journey they started and have not finished. */
    unfinished: QOwnJourneySchema.nullable(),
    /** First time: the name they signed up with; null: not known. */
    signupName: Name.nullable(),
    /** Asked for and RETURNING: the greeting's facts. */
    greeting: HomeGreetingFactsSchema.optional(),
    starters: z.array(HomeStarterSchema).max(10).readonly(),
    /**
     * Asked for: Q's briefing facts; null when there is none to give (no
     * side yet, or it could not be read).
     */
    briefing: HomeBriefingFactsSchema.nullable().optional(),
  })
  .strict();
export type HomeBlock = z.infer<typeof HomeBlockSchema>;
