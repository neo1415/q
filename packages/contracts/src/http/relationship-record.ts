import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { UtcTimestampSchema } from "../common/time.js";
import { CompanyNetworkPreviewSchema } from "./companies.js";
import { RelationshipCommitmentsDtoSchema } from "./commitments.js";
import { ChatThreadDtoSchema } from "./communication.js";
import { PitchSummaryDtoSchema } from "./media.js";
import { RelationshipBriefSchema } from "./relationship-brief.js";
import {
  CompanyInterestStatusDtoSchema,
  DiligenceDtoSchema,
  IncomingInterestDtoSchema,
  RelationshipPassResponseDtoSchema,
  RelationshipStatusDtoSchema,
} from "./relationships.js";
import { MeetingDtoSchema } from "./schedule.js";

/**
 * One relationship's record, as one side sees it (mobile page loaders,
 * audit items 6 and 7, 5 Dec 2026; was the web's relationship-page-data.ts
 * and record-workspace-data.ts). Composed by the Network context
 * (`@capital-q/network/record`) from the reads that already own each fact,
 * every one as the asking person, so each side sees exactly what its own
 * reads show it and nothing of the other side's private notes, mandate or
 * founder-private data.
 *
 *   `GET /v1/network/companies/:companyId/relationship/record` -- an
 *   investor organisation's record with one company.
 *   `GET /v1/network/investors/:investorOrganisationId/relationship/record
 *   ?companyId=` -- a founder's own company's record with one investor.
 *
 * The relationship is the one canonical row for (company, investor),
 * resolved from the verified actor's side. A counterpart the caller may not
 * see, or a side the caller is not, is the same 404 as none.
 *
 * A part that could not be read is null (unknown), never an empty value.
 * Words (stage, country, investor type, the decision's lines) are the
 * client's: the record carries the facts and the declared codes.
 */
export const NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH =
  "/v1/network/companies/:companyId/relationship/record" as const;
export const NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH =
  "/v1/network/investors/:investorOrganisationId/relationship/record" as const;

/** An investor's side: no parameters beyond the path. */
export const InvestorSideRelationshipRecordQuerySchema = z.object({}).strict();

/** A company's side: the founder's own company (input, never proof). */
export const CompanySideRelationshipRecordQuerySchema = z
  .object({ companyId: UuidSchema })
  .strict();
export type CompanySideRelationshipRecordQuery = z.infer<
  typeof CompanySideRelationshipRecordQuerySchema
>;

/** What both sides' records carry about the relationship itself. */
const RecordShape = {
  /** The per-party fold (the projector's); null: nothing this side may see. */
  relationship: RelationshipStatusDtoSchema.nullable(),
  /** False: where they stand could not be read (unknown, not "nothing"). */
  relationshipRead: z.boolean(),
  /** The first page of messages; null when not open (unmatched) or unread. */
  thread: ChatThreadDtoSchema.nullable(),
  /** The calls; [] before a match; null: they could not be read. */
  meetings: z.array(MeetingDtoSchema).max(50).nullable(),
  /** The diligence area once diligence started; null before or unread. */
  diligence: DiligenceDtoSchema.nullable(),
  /** The Relationship Brief (R1); null without a relationship or unread. */
  brief: RelationshipBriefSchema.nullable(),
  /**
   * Read only when the state is PASSED (a founder sees the reason only
   * when the investor shared it); null otherwise, or when PASSED and it
   * could not be read.
   */
  pass: RelationshipPassResponseDtoSchema.nullable(),
  /** Read only when the state is INVESTED; null otherwise or unread. */
  commitments: RelationshipCommitmentsDtoSchema.nullable(),
  /** When this was read, for past against booked calls. */
  readAt: UtcTimestampSchema,
};

/**
 * The company as the network shows it to this investor. Its own pitch
 * fields are left out: the record's `pitch` is the one playback admits.
 */
export const RelationshipRecordCompanySchema = CompanyNetworkPreviewSchema.omit(
  { pitch: true, morePitches: true },
);

export const InvestorSideRelationshipRecordSchema = z
  .object({
    side: z.literal("INVESTOR"),
    company: RelationshipRecordCompanySchema,
    /** The organisation's own interest; null: it could not be read. */
    interest: CompanyInterestStatusDtoSchema.nullable(),
    /** The profile's own card-scoped images (short-lived signed URLs). */
    photoUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable(),
    /** The profile's first playable pitch, under the player's own rule. */
    pitch: PitchSummaryDtoSchema.nullable(),
    ...RecordShape,
  })
  .strict();
export type InvestorSideRelationshipRecord = z.infer<
  typeof InvestorSideRelationshipRecordSchema
>;

/** The investor as Discover shows them to this founder; nothing else. */
export const RelationshipRecordInvestorSchema = z
  .object({
    displayName: z.string(),
    investorType: z.string(),
    websiteUrl: z.string().nullable(),
    hqCountry: z.string().nullable(),
    publicDescription: z.string().nullable(),
    photoUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable(),
  })
  .strict();
export type RelationshipRecordInvestor = z.infer<
  typeof RelationshipRecordInvestorSchema
>;

export const CompanySideRelationshipRecordSchema = z
  .object({
    side: z.literal("COMPANY"),
    investorOrganisationId: UuidSchema,
    /**
     * The name the company may know them by: from their interest, from the
     * company's own relationship list, or as Discover shows them. Never
     * guessed.
     */
    counterpartName: z.string().min(1).max(200),
    /** The newest pending interest from this investor, to answer. */
    pending: IncomingInterestDtoSchema.nullable(),
    /** Null: Discover shows this founder nothing of them, or unread. */
    investor: RelationshipRecordInvestorSchema.nullable(),
    ...RecordShape,
  })
  .strict();
export type CompanySideRelationshipRecord = z.infer<
  typeof CompanySideRelationshipRecordSchema
>;
