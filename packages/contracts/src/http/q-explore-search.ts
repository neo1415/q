import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import { ExploreTileDtoSchema } from "./explore.js";

/**
 * `GET /v1/q/explore/search?q=` (q-api; mobile page loaders item 12; was
 * the web's `loadExploreSearch`): Explore's search box, composed by q-core
 * the way the search palette is. The query is read into removable chips
 * (declared stages, industry sectors and countries by name: no model), the
 * index (`GET /v1/discovery/explore/search`) answers companies and pitches
 * after disclosure, and names are matched only among people the person
 * already sees: their own relationships and, for a founder, the investors
 * Discover lists. Every read is the API's own route under the caller's
 * token. Codes and data only: each client words them.
 */
export const Q_EXPLORE_SEARCH_PATH = "/v1/q/explore/search" as const;

export const QExploreSearchQuerySchema = z
  .object({ q: z.string().max(200) })
  .strict();
export type QExploreSearchQuery = z.infer<typeof QExploreSearchQuerySchema>;

export const ExploreSearchChipSchema = z
  .object({
    kind: z.enum(["STAGE", "SECTOR", "COUNTRY"]),
    /** A stage code, an industry node id, or an ISO country code. */
    code: z.string().min(1).max(64),
    /** The sector's or country's name; null for a stage (the client words its code). */
    label: z.string().max(200).nullable(),
    /** The words in the query that made it. */
    phrase: z.string().max(80),
    /** The query without those words (the chip's remove link). */
    without: z.string().max(80),
  })
  .strict();
export type ExploreSearchChip = z.infer<typeof ExploreSearchChipSchema>;

export const ExploreSearchCompanySchema = z
  .object({
    companyId: UuidSchema,
    name: z.string().min(1).max(300),
    /** INDEX: the search index answered it; RELATIONSHIP: their own, by name. */
    source: z.enum(["INDEX", "RELATIONSHIP"]),
    shortDescription: z.string().nullable(),
    currentStageCode: z.string().nullable(),
    headquartersCountry: z.string().nullable(),
    photoUrl: z.string().nullable(),
  })
  .strict();
export type ExploreSearchCompany = z.infer<typeof ExploreSearchCompanySchema>;

export const ExploreSearchInvestorSchema = z
  .object({
    investorOrganisationId: UuidSchema,
    name: z.string().min(1).max(300),
    source: z.enum(["RELATIONSHIP", "DISCOVER"]),
    photoUrl: z.string().nullable(),
  })
  .strict();
export type ExploreSearchInvestor = z.infer<typeof ExploreSearchInvestorSchema>;

/** Their own relationships whose counterpart's name matched. */
export const ExploreSearchPersonSchema = z
  .object({
    kind: z.enum(["COMPANY", "INVESTOR"]),
    id: UuidSchema,
    name: z.string().min(1).max(300),
    photoUrl: z.string().nullable(),
  })
  .strict();
export type ExploreSearchPerson = z.infer<typeof ExploreSearchPersonSchema>;

/** A related search from the results' own declared facts, never others' searches. */
export const ExploreRelatedSearchSchema = z
  .object({
    sectorNodeId: UuidSchema,
    sectorLabel: z.string().max(200),
    countryCode: z.string().max(8).nullable(),
  })
  .strict();
export type ExploreRelatedSearch = z.infer<typeof ExploreRelatedSearchSchema>;

export const QExploreSearchResultSchema = z
  .object({
    /** The query as asked (trimmed). */
    query: z.string().max(80),
    chips: z.array(ExploreSearchChipSchema).max(20),
    companies: z.array(ExploreSearchCompanySchema).max(500),
    investors: z.array(ExploreSearchInvestorSchema).max(500),
    people: z.array(ExploreSearchPersonSchema).max(500),
    pitches: z.array(ExploreTileDtoSchema).max(30),
    related: z.array(ExploreRelatedSearchSchema).max(3),
  })
  .strict();
export type QExploreSearchResult = z.infer<typeof QExploreSearchResultSchema>;
