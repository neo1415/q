import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import { CompanyProfileViewerSchema } from "./company-profile.js";
import { FounderPersonDtoSchema } from "./founder-person.js";
import {
  InterestDtoSchema,
  isMatchedRelationshipState,
  RelationshipStatusDtoSchema,
  type RelationshipStatusDto,
} from "./relationships.js";
import { MeetingDtoSchema } from "./schedule.js";

/**
 * A company profile's viewer facts (mobile page loaders, 5 Dec 2026; was
 * the web's `/company/[companyId]` page): what THIS reader's own standing
 * with the company is, composed by the API from its own reads under the
 * reader's verified token, so a phone and the web show the same thing.
 *
 *   GET /v1/companies/:companyId/profile/viewer   the facts below
 *   GET /v1/companies/:companyId/founders         the founders' own pages, in one read
 *
 * Nothing here is a new disclosure rule: each fact is the answer of the
 * route that already owns it (interest, relationship, diligence, meetings,
 * taxonomy, deck, data room), asked as the reader. A company the reader may
 * not see is the profile's own not-found. Codes and data only: the client
 * words them. A part that could not be read is named in `unavailable` and
 * left empty or null; it is never turned into "none".
 *
 * Kept apart from company-profile.ts so a browser component that only
 * needs the profile's shapes does not download these (bundle budget).
 */

export const COMPANY_PROFILE_VIEWER_SEGMENT = "/profile/viewer" as const;
export const COMPANY_FOUNDERS_SEGMENT = "/founders" as const;
/** The profile's Team tab opens at most this many founders' pages. */
export const COMPANY_FOUNDERS_LIMIT = 6;

/** Where the reader's questions for the company go (Q.07). */
export const CompanyQuestionsRouteSchema = z.discriminatedUnion("kind", [
  /** Not connected: questions can be picked and copied, not sent. */
  z.object({ kind: z.literal("NOT_CONNECTED") }).strict(),
  /** Connected, not in diligence: one chat message. */
  z.object({ kind: z.literal("CHAT"), relationshipId: UuidSchema }).strict(),
  /** In diligence: a diligence request on their checklist. */
  z
    .object({ kind: z.literal("DILIGENCE"), relationshipId: UuidSchema })
    .strict(),
]);
export type CompanyQuestionsRoute = z.infer<typeof CompanyQuestionsRouteSchema>;

export const COMPANY_PROFILE_VIEWER_PARTS = [
  "INTEREST",
  "RELATIONSHIP",
  "DILIGENCE",
  "MEETINGS",
  "SECTORS",
  "DECK",
  "DATA_ROOM",
] as const;
export const CompanyProfileViewerPartSchema = z.enum(
  COMPANY_PROFILE_VIEWER_PARTS,
);
export type CompanyProfileViewerPart = z.infer<
  typeof CompanyProfileViewerPartSchema
>;

export const CompanyProfileViewerDtoSchema = z
  .object({
    companyId: UuidSchema,
    /** The same answer as the profile's `viewer`: the server's, never the client's. */
    viewer: CompanyProfileViewerSchema,
    /** INVESTOR only: the reader's organisation's own interest; null otherwise or none. */
    interest: InterestDtoSchema.nullable(),
    /**
     * INVESTOR only: the relationship as the reader's side may see it (the
     * projector's state and milestones, never recomputed); null: nothing
     * they may see, or not an investor.
     */
    relationship: RelationshipStatusDtoSchema.nullable(),
    /** The match is open (CONNECTED or after). */
    connected: z.boolean(),
    /** A meeting was held (a milestone). */
    met: z.boolean(),
    questionsRoute: CompanyQuestionsRouteSchema,
    /**
     * In diligence (an IN_DILIGENCE milestone on an open match): the titles
     * the company shared with this relationship, through the diligence
     * area's own read. Null: not in diligence.
     */
    diligence: z
      .object({ titles: z.array(z.string().max(300)).max(200) })
      .strict()
      .nullable(),
    /** INVESTOR on an open match: the relationship's calls; null otherwise. */
    meetings: z.array(MeetingDtoSchema).max(50).nullable(),
    /** The company's industries: of those named, only the deepest level. */
    sectorLabels: z.array(z.string().max(200)).max(32),
    /**
     * W5.2: what the page compares since the reader last looked. Null for
     * the owner (their own uploads are not news to them). Each value null:
     * not read, never "nothing".
     */
    arrival: z
      .object({
        /** The deck's version this reader may see; 0: no deck shown to them. */
        deckVersion: z.number().int().min(0).nullable(),
        /** Data-room documents open to this reader. */
        openDocuments: z.number().int().min(0).nullable(),
      })
      .strict()
      .nullable(),
    /** Parts that could not be read (left empty or null above). */
    unavailable: z.array(CompanyProfileViewerPartSchema).max(7),
  })
  .strict();
export type CompanyProfileViewerDto = z.infer<
  typeof CompanyProfileViewerDtoSchema
>;

/** The founders' own pages the reader may open, by position (1-based). */
export const CompanyFounderListDtoSchema = z
  .object({
    items: z.array(FounderPersonDtoSchema).max(COMPANY_FOUNDERS_LIMIT),
  })
  .strict();
export type CompanyFounderListDto = z.infer<typeof CompanyFounderListDtoSchema>;

// --- the rules (pure; the API applies them, a test pins them) ---------------

/** In diligence: an IN_DILIGENCE milestone on an open match. */
export function relationshipInDiligence(
  relationship: RelationshipStatusDto | null,
): boolean {
  return (
    relationship !== null &&
    isMatchedRelationshipState(relationship.state) &&
    relationship.milestones.some((m) => m.state === "IN_DILIGENCE")
  );
}

/** Not connected; in diligence, a request; connected, a chat message. */
export function companyQuestionsRouteOf(
  relationship: RelationshipStatusDto | null,
): CompanyQuestionsRoute {
  if (relationship === null || !isMatchedRelationshipState(relationship.state))
    return { kind: "NOT_CONNECTED" };
  return relationshipInDiligence(relationship)
    ? { kind: "DILIGENCE", relationshipId: relationship.relationshipId }
    : { kind: "CHAT", relationshipId: relationship.relationshipId };
}

/** Of the company's nodes, only those at the deepest level are named. */
export function deepestSectorLabels(
  nodes: readonly {
    readonly id: string;
    readonly depth: number;
    readonly displayName: string;
  }[],
  wanted: readonly string[],
): string[] {
  const ids = new Set(wanted);
  const named = nodes.filter((node) => ids.has(node.id));
  if (named.length === 0) return [];
  const deepest = Math.max(...named.map((node) => node.depth));
  return named
    .filter((node) => node.depth === deepest)
    .map((node) => node.displayName);
}
