import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { UtcTimestampSchema } from "../common/time.js";
import { RelationshipNextStepSchema } from "./relationship-needs-you.js";

/**
 * Relationship digests (mobile 2026-12-04; was the web's
 * relationship-data.ts): what a Relationships list card shows beside the
 * state -- who the counterpart is, the last message, the next call, the
 * next reminder, what waits in diligence. Composed by the Network context
 * (`@capital-q/network/digests`) from the reads that already own each fact,
 * all as the asking person; state and "since" stay on the list row, from
 * the projector, and are never recomputed here.
 *
 * A part that could not be read is null (unknown), never an empty value.
 * Display words (stage, country, investor type) are the client's: the
 * digest carries the declared codes.
 */
export const NETWORK_RELATIONSHIP_DIGESTS_PATH =
  "/v1/network/relationship-digests" as const;

/** Cards read in full per call; beyond this the list shows state and dates. */
export const RELATIONSHIP_DIGESTS_MAX = 20;

export const RelationshipDigestQuerySchema = z
  .object({
    /** A founder's own company; absent: the actor's investor organisation. */
    companyId: UuidSchema.optional(),
    /** Comma-separated relationship ids from the person's own list. */
    ids: z
      .string()
      .min(1)
      .max(40 * RELATIONSHIP_DIGESTS_MAX)
      .refine(
        (value) => {
          const ids = value.split(",");
          return (
            ids.length <= RELATIONSHIP_DIGESTS_MAX &&
            ids.every((id) => UuidSchema.safeParse(id).success)
          );
        },
        {
          message: `1 to ${String(RELATIONSHIP_DIGESTS_MAX)} relationship ids`,
        },
      ),
  })
  .strict();
export type RelationshipDigestQuery = z.infer<
  typeof RelationshipDigestQuerySchema
>;

// Passed through as the owning reads answered them (they bound their own).
const Text = z.string().nullable();
const Code = z.string().nullable();

/** The counterpart as the network shows it to this side; nothing private. */
export const RelationshipDigestCounterpartSchema = z.discriminatedUnion(
  "kind",
  [
    z
      .object({
        kind: z.literal("COMPANY"),
        about: Text,
        websiteUrl: Text,
        stageCode: Code,
        countryCode: Code,
      })
      .strict(),
    z
      .object({
        kind: z.literal("INVESTOR"),
        /** A short-lived signed URL, when the investor has a logo. */
        photoUrl: Text,
        about: Text,
        websiteUrl: Text,
        investorType: Code,
        countryCode: Code,
      })
      .strict(),
  ],
);
export type RelationshipDigestCounterpart = z.infer<
  typeof RelationshipDigestCounterpartSchema
>;

export const RelationshipDigestDtoSchema = z
  .object({
    relationshipId: UuidSchema,
    /** Null: not read, or nothing the network shows this side. */
    counterpart: RelationshipDigestCounterpartSchema.nullable(),
    /** Null: the chat could not be read (unknown, never "no messages"). */
    messages: z
      .object({
        count: z.number().int().min(0),
        /** The thread holds more than the one page read. */
        more: z.boolean(),
        last: z
          .object({
            text: z.string(),
            mine: z.boolean(),
            senderName: z.string(),
            sentAt: UtcTimestampSchema,
          })
          .strict()
          .nullable(),
      })
      .strict()
      .nullable(),
    nextCall: z.object({ startsAt: UtcTimestampSchema }).strict().nullable(),
    /** False: nextCall is unknown, so "Book a call" must not be offered. */
    callsRead: z.boolean(),
    nextReminder: z
      .object({ title: z.string(), dueAt: UtcTimestampSchema })
      .strict()
      .nullable(),
    /** A reminder on it has come due and not been dismissed. */
    followUpDue: z.boolean(),
    /** In diligence: what waits on this side; null otherwise or unread. */
    diligence: z
      .object({
        openRequests: z.number().int().min(0),
        firstOpenTitle: z.string().nullable(),
        unopenedShares: z.number().int().min(0),
      })
      .strict()
      .nullable(),
    /**
     * The row's one next step from this side (5 Dec 2026), decided from
     * these facts, the unread chat and a commitment waiting on this side.
     */
    nextStep: RelationshipNextStepSchema,
  })
  .strict();
export type RelationshipDigestDto = z.infer<typeof RelationshipDigestDtoSchema>;

export const RelationshipDigestListSchema = z
  .object({
    /** In the order of their own list; an id not on it is left out. */
    items: z.array(RelationshipDigestDtoSchema).max(RELATIONSHIP_DIGESTS_MAX),
  })
  .strict();
export type RelationshipDigestList = z.infer<
  typeof RelationshipDigestListSchema
>;
