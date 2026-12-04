import { z } from "zod";

import { UtcTimestampSchema } from "../common/time.js";
import { UuidSchema } from "../common/ids.js";
import { CurrencyCodeSchema } from "../common/money.js";
import { StageCodeSchema } from "./companies.js";
import { CompanyRaiseViewSchema } from "./company-raise.js";
import { PitchSummaryDtoSchema } from "./media.js";
import { PublicCardDtoSchema } from "./public-identity.js";
import {
  InvestorFounderViewFields,
  SavedCompanyPreviewDtoSchema,
} from "./discovery-reads.js";
import { MoneySchema } from "../common/money.js";
import {
  EvidenceStatusSchema,
  TruthClassSchema,
} from "../evidence/vocabulary.js";

/**
 * A feed card's few declared facts beyond the name (Discover v2), each read
 * through the rule that already governs it, for THIS reader, server-side:
 *
 *   sectorNodeIds  the company's declared industry classification
 *                  (reference-data node ids; the client names them);
 *   raise          the current raise only where disclosure lets this reader
 *                  view it (founder_private until shared). null means not
 *                  shared with this reader or not stated: unknown, never
 *                  zero. It carries its own truth and evidence axes: a
 *                  raise is the founder's statement.
 *
 * There is no traction figure: no declared, network-visible metric exists
 * yet, and the card says nothing rather than guessing.
 */
export const FeedCompanySummaryDtoSchema = z
  .object({
    sectorNodeIds: z.array(UuidSchema).max(8),
    raise: z
      .object({
        money: MoneySchema,
        truthClass: TruthClassSchema,
        evidenceStatus: EvidenceStatusSchema,
      })
      .strict()
      .nullable(),
    /**
     * The raise as this reader sees it on every surface (the one company
     * read model, `raiseFor`). The card renders this; `raise` above stays
     * the disclosed objective only, which is what the raise filter uses.
     * Absent from older servers.
     */
    raiseView: CompanyRaiseViewSchema.optional(),
  })
  .strict();
export type FeedCompanySummaryDto = z.infer<typeof FeedCompanySummaryDtoSchema>;

/**
 * `GET /v1/discovery/companies` and `/v1/discovery/investors` (doc 19).
 *
 * A slate: who this person could reasonably meet, in a deterministic
 * order, with the declared reasons that produced it. Cursor-paged, never
 * offset. No score reaches the wire — doc 19 forbids presenting an
 * invented number as a verdict, and `rank` exists only so a slate can be
 * reproduced server-side.
 */

export const DISCOVERY_COMPANIES_PATH = "/v1/discovery/companies" as const;
export const DISCOVERY_INVESTORS_PATH = "/v1/discovery/investors" as const;

export const DiscoveryReasonDtoSchema = z
  .object({
    kind: z.enum([
      "STAGE_IN_RANGE",
      "SECTOR_MATCH",
      "GEOGRAPHY_MATCH",
      "BUSINESS_MODEL_MATCH",
      "CUSTOMER_TYPE_MATCH",
      "DECLARED_DEPLOYING",
      "PROFILE_COMPLETE",
    ]),
    detail: z.string().max(200),
  })
  .strict();
export type DiscoveryReasonDto = z.infer<typeof DiscoveryReasonDtoSchema>;

export const DiscoveryNoteDtoSchema = z.enum([
  "NO_ACTIVE_MANDATE",
  "MANDATE_HAS_NO_PREFERENCES",
  "NO_DISCOVERABLE_COUNTERPARTS",
  "RANKED_ON_DECLARED_PROFILE_ONLY",
  /** No servable persisted slate yet; a rebuild has been requested (CQ-REC-006). */
  "RECOMMENDATIONS_REFRESHING",
  /** The cursor's slate is no longer servable; this page starts the current one. */
  "SLATE_RESTARTED",
  /**
   * Companies are discoverable and a declared hard rule removed every one
   * (ADR 0020); `excludingRules` names the rules. Never shown as "nobody
   * is discoverable".
   */
  "NONE_PASS_HARD_RULES",
  /** Companies are discoverable and pass the hard rules; none matched the mandate. */
  "NONE_MATCH_MANDATE",
  /**
   * Companies pass the hard rules, but none has a playable pitch video, so
   * the video feed is empty (discover-feed-eligibility.v1). They remain
   * reachable through Search, Explore and Q.
   */
  "NONE_WITH_PLAYABLE_PITCH",
  /**
   * The reader's own Discover filters left nothing on this first page's
   * scan (lead-owned contract change, ux/discover-filters). Never said when
   * no filter is applied.
   */
  "NONE_MATCH_FILTERS",
  /**
   * The mandate names a geography and no company in this slate is in it:
   * everything shown is outside it. `declaredGeographyWithoutPitch` says
   * how many in it were held out for want of a pitch video.
   */
  "NONE_IN_DECLARED_GEOGRAPHY",
]);
export type DiscoveryNoteDto = z.infer<typeof DiscoveryNoteDtoSchema>;

/**
 * A declared mandate rule, by dimension (`stage`, `geography.country`,
 * `taxonomy`, `red_flag`, …). The investor's own rule, never a value from
 * it and never anything about the company.
 */
export const MandateRuleCodeDtoSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_.]*$/)
  .max(64);

// ---------------------------------------------------------------------------
// Discover filters (lead-owned contract change, ux/discover-filters; doc 19
// §15 explicit filters, ADR 0020).
//
// Optional query parameters on GET /v1/discovery/companies. They narrow the
// served slate at read time: ranks stay the slate's, nothing is re-ranked,
// and the cursor carries a fingerprint of the filters so every page of one
// scroll is read under the same ones. A request whose filters differ from
// its cursor's starts again from the first page (SLATE_RESTARTED).
//
// Unknown never excludes silently: a company whose sector, stage or
// country is not stated, or whose raise is not shared with this reader,
// stays and is marked (`filterUnknown`), unless the reader asked for
// disclosed raises only. "Verified only" and "has pitch" ask for a
// positive fact, so only a company that has it passes.
// ---------------------------------------------------------------------------

export const DISCOVER_FILTER_DIMENSIONS = [
  "sector",
  "stage",
  "country",
  "raise",
] as const;
export const DiscoverFilterDimensionSchema = z.enum(DISCOVER_FILTER_DIMENSIONS);
export type DiscoverFilterDimension = z.infer<
  typeof DiscoverFilterDimensionSchema
>;

/** A non-negative exact amount, bounded; never a float. */
export const DiscoverRaiseAmountSchema = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,14})(?:\.\d{1,2})?$/,
    "expected an amount such as 500000",
  );

export const DISCOVER_FILTER_LIST_MAX = 12;

export const DiscoverRaiseFilterSchema = z
  .object({
    min: DiscoverRaiseAmountSchema.optional(),
    max: DiscoverRaiseAmountSchema.optional(),
    currency: CurrencyCodeSchema,
  })
  .strict();
export type DiscoverRaiseFilter = z.infer<typeof DiscoverRaiseFilterSchema>;

export const DiscoverFiltersSchema = z
  .object({
    /** Taxonomy node ids (sector vocabularies); a parent includes its children. */
    sectorNodeIds: z
      .array(UuidSchema)
      .max(DISCOVER_FILTER_LIST_MAX)
      .default([]),
    stageCodes: z
      .array(StageCodeSchema)
      .max(DISCOVER_FILTER_LIST_MAX)
      .default([]),
    /** ISO 3166-1 alpha-2, uppercase, as company records store them. */
    countryCodes: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(DISCOVER_FILTER_LIST_MAX)
      .default([]),
    raise: DiscoverRaiseFilterSchema.nullable().default(null),
    /** Only companies whose raise is shared with this reader (and in range). */
    raiseDisclosedOnly: z.boolean().default(false),
    verifiedOnly: z.boolean().default(false),
    hasPitch: z.boolean().default(false),
    unicornPotentialMin: z.number().int().min(0).max(100).optional(),
    unicornPotentialSort: z.boolean().optional(),
  })
  .strict();
export type DiscoverFilters = z.infer<typeof DiscoverFiltersSchema>;

export const NO_DISCOVER_FILTERS: DiscoverFilters = Object.freeze({
  sectorNodeIds: [],
  stageCodes: [],
  countryCodes: [],
  raise: null,
  raiseDisclosedOnly: false,
  verifiedOnly: false,
  hasPitch: false,
});

/** True when nothing narrows the slate. */
export function isEmptyDiscoverFilters(filters: DiscoverFilters): boolean {
  return (
    filters.sectorNodeIds.length === 0 &&
    filters.stageCodes.length === 0 &&
    filters.countryCodes.length === 0 &&
    (filters.raise === null ||
      (filters.raise.min === undefined && filters.raise.max === undefined)) &&
    !filters.raiseDisclosedOnly &&
    !filters.verifiedOnly &&
    !filters.hasPitch &&
    filters.unicornPotentialMin === undefined &&
    filters.unicornPotentialSort !== true
  );
}

/** How many filter groups are on: the badge on the filter button. */
export function activeDiscoverFilterCount(filters: DiscoverFilters): number {
  return [
    filters.sectorNodeIds.length > 0,
    filters.stageCodes.length > 0,
    filters.countryCodes.length > 0,
    (filters.raise !== null &&
      (filters.raise.min !== undefined || filters.raise.max !== undefined)) ||
      filters.raiseDisclosedOnly,
    filters.verifiedOnly,
    filters.hasPitch,
    filters.unicornPotentialMin !== undefined ||
      filters.unicornPotentialSort === true,
  ].filter(Boolean).length;
}

/** Sorted, de-duplicated, empty raise dropped: equal filters compare equal. */
export function canonicalDiscoverFilters(
  filters: DiscoverFilters,
): DiscoverFilters {
  const sorted = (values: readonly string[]): string[] =>
    [...new Set(values)].sort();
  const raise =
    filters.raise === null ||
    (filters.raise.min === undefined && filters.raise.max === undefined)
      ? null
      : {
          ...(filters.raise.min === undefined
            ? {}
            : { min: filters.raise.min }),
          ...(filters.raise.max === undefined
            ? {}
            : { max: filters.raise.max }),
          currency: filters.raise.currency,
        };
  return {
    sectorNodeIds: sorted(filters.sectorNodeIds.map((id) => id.toLowerCase())),
    stageCodes: sorted(filters.stageCodes),
    countryCodes: sorted(filters.countryCodes),
    raise,
    raiseDisclosedOnly: filters.raiseDisclosedOnly,
    verifiedOnly: filters.verifiedOnly,
    hasPitch: filters.hasPitch,
    ...(filters.unicornPotentialMin === undefined
      ? {}
      : { unicornPotentialMin: filters.unicornPotentialMin }),
    ...(filters.unicornPotentialSort === true
      ? { unicornPotentialSort: true }
      : {}),
  };
}

/** The query parameters, all optional; lists are comma-separated. */
export const DISCOVER_FILTER_QUERY_KEYS = [
  "sector",
  "stage",
  "country",
  "raiseMin",
  "raiseMax",
  "raiseCurrency",
  "raiseDisclosedOnly",
  "verifiedOnly",
  "hasPitch",
  "unicornPotentialMin",
  "unicornPotentialSort",
] as const;

const list = (value: unknown): string[] =>
  typeof value === "string" && value.length > 0
    ? value
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
    : [];
const flag = z.enum(["true", "false"]).optional();

/**
 * Parses the query string's filter parameters (external input: `unknown`
 * until here). A raise bound without a currency is refused rather than
 * guessed: money is never currency-less.
 */
export const DiscoverFiltersQuerySchema = z
  .object({
    sector: z.string().max(600).optional(),
    stage: z.string().max(400).optional(),
    country: z.string().max(100).optional(),
    raiseMin: DiscoverRaiseAmountSchema.optional(),
    raiseMax: DiscoverRaiseAmountSchema.optional(),
    raiseCurrency: CurrencyCodeSchema.optional(),
    raiseDisclosedOnly: flag,
    verifiedOnly: flag,
    hasPitch: flag,
    unicornPotentialMin: z
      .string()
      .regex(/^(?:100|[1-9]?\d)$/)
      .optional(),
    unicornPotentialSort: flag,
  })
  .refine(
    (q) =>
      (q.raiseMin === undefined && q.raiseMax === undefined) ||
      q.raiseCurrency !== undefined,
    { message: "a raise bound needs raiseCurrency", path: ["raiseCurrency"] },
  )
  .transform((q, ctx): DiscoverFilters => {
    const parsed = DiscoverFiltersSchema.safeParse({
      sectorNodeIds: list(q.sector),
      stageCodes: list(q.stage),
      countryCodes: list(q.country).map((code) => code.toUpperCase()),
      raise:
        q.raiseCurrency === undefined ||
        (q.raiseMin === undefined && q.raiseMax === undefined)
          ? null
          : {
              ...(q.raiseMin === undefined ? {} : { min: q.raiseMin }),
              ...(q.raiseMax === undefined ? {} : { max: q.raiseMax }),
              currency: q.raiseCurrency,
            },
      raiseDisclosedOnly: q.raiseDisclosedOnly === "true",
      verifiedOnly: q.verifiedOnly === "true",
      hasPitch: q.hasPitch === "true",
      ...(q.unicornPotentialMin === undefined
        ? {}
        : { unicornPotentialMin: Number(q.unicornPotentialMin) }),
      ...(q.unicornPotentialSort === "true"
        ? { unicornPotentialSort: true }
        : {}),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: issue.path,
        });
      }
      return z.NEVER;
    }
    return canonicalDiscoverFilters(parsed.data);
  });

/** The query parameters for a set of filters; none for an empty set. */
export function discoverFiltersToQuery(
  filters: DiscoverFilters,
): Record<string, string> {
  const f = canonicalDiscoverFilters(filters);
  const out: Record<string, string> = {};
  if (f.sectorNodeIds.length > 0) out.sector = f.sectorNodeIds.join(",");
  if (f.stageCodes.length > 0) out.stage = f.stageCodes.join(",");
  if (f.countryCodes.length > 0) out.country = f.countryCodes.join(",");
  if (f.raise !== null) {
    if (f.raise.min !== undefined) out.raiseMin = f.raise.min;
    if (f.raise.max !== undefined) out.raiseMax = f.raise.max;
    out.raiseCurrency = f.raise.currency;
  }
  if (f.raiseDisclosedOnly) out.raiseDisclosedOnly = "true";
  if (f.verifiedOnly) out.verifiedOnly = "true";
  if (f.hasPitch) out.hasPitch = "true";
  if (f.unicornPotentialMin !== undefined)
    out.unicornPotentialMin = String(f.unicornPotentialMin);
  if (f.unicornPotentialSort === true) out.unicornPotentialSort = "true";
  return out;
}

export const DiscoveredCompanyDtoSchema = z
  .object({
    companyId: UuidSchema,
    canonicalName: z.string(),
    websiteUrl: z.string().nullable(),
    headquartersCountry: z.string().nullable(),
    currentStageCode: z.string().nullable(),
    shortDescription: z.string().nullable(),
    reasons: z.array(DiscoveryReasonDtoSchema).max(8),
    /**
     * Declared-alignment codes from the persisted slate (CQ-REC-006):
     * machine-readable, bounded, never a score. Explanations are REC-007's.
     */
    reasonCodes: z.array(z.string().max(64)).max(8),
    /**
     * The company's current pitch as the feed may show it (doc 20); null
     * when there is none or it is not playable. Only a READY, moderation-
     * ALLOWED, non-PRIVATE pitch is ever placed here, and the item carries
     * no provider id and no URL: the client asks `/playback` for each item
     * it activates. Defaults to null so slates built before pitches
     * existed still parse.
     */
    pitch: PitchSummaryDtoSchema.nullable().default(null),
    /**
     * The company's other publishable videos, newest first, after `pitch`
     * (ADR 0022). The item is still one company, ranked once; these are
     * how it tells its story. Absent from older APIs.
     */
    morePitches: z.array(PitchSummaryDtoSchema).max(29).optional(),
    /**
     * Declared hard exclusions this company's own facts could not answer
     * (its stage, country or sector is not stated). Unknown never excludes
     * (ADR 0020): the company is shown and the investor is told. Optional
     * so a page from an API that predates it still parses; absent is none.
     */
    unverifiedExclusions: z.array(MandateRuleCodeDtoSchema).max(8).optional(),
    /**
     * Passed before, and offered again because something is new (doc 19
     * §67): the card says "since you last saw it". `change` is a bounded
     * code (NEW_PITCH), or null when the reason names no single change.
     * Absent for everything not reintroduced.
     */
    sinceYouLastSaw: z
      .object({ change: z.enum(["NEW_PITCH"]).nullable() })
      .strict()
      .optional(),
    /**
     * Whether this viewer has saved the company (their own interaction
     * state, never a ranking input). Absent when the state could not be
     * read: the client then shows the card as not saved yet.
     */
    viewerSaved: z.boolean().optional(),
    /**
     * The company's photo or logo for signed-in participants (its Q Card
     * `photo` scope), a short-lived signed URL; null when it has none.
     * Absent from older APIs.
     */
    photoUrl: z.string().url().nullable().optional(),
    /** Discover v2: the card's declared facts for this reader. */
    summary: FeedCompanySummaryDtoSchema.optional(),
    /**
     * Filters the reader applied that this company's shared facts could
     * not answer (its sector or stage is not stated, or its raise is not
     * shared with this reader). Unknown never excludes silently: the
     * company stays and the card says which filter it was not checked
     * against. Absent when no filter was applied.
     */
    filterUnknown: z.array(DiscoverFilterDimensionSchema).max(4).optional(),
  })
  .strict();
export type DiscoveredCompanyDto = z.infer<typeof DiscoveredCompanyDtoSchema>;

/**
 * QO-42: how the founder's own declared company compares with what the
 * investor PUBLISHES on their Q Card (as a signed-in participant reads
 * it), per dimension. Never their mandate: only the stages, sectors and
 * geographies the investor chose to put on the card. UNKNOWN is not a no:
 * nothing published there, the founder has not declared it, or a name on
 * the card is not one the taxonomy knows.
 */
export const PublishedFitStandingSchema = z.enum(["MET", "NOT_MET", "UNKNOWN"]);
export const PublishedFitDtoSchema = z
  .object({
    stage: PublishedFitStandingSchema,
    sector: PublishedFitStandingSchema,
    geography: PublishedFitStandingSchema,
  })
  .strict();
export type PublishedFitDto = z.infer<typeof PublishedFitDtoSchema>;

export const DiscoveredInvestorDtoSchema = z
  .object({
    investorOrganisationId: UuidSchema,
    displayName: z.string(),
    investorType: z.string(),
    websiteUrl: z.string().nullable(),
    hqCountry: z.string().nullable(),
    publicDescription: z.string().nullable(),
    deploymentState: z.string().nullable(),
    /**
     * How founders may reach them (ADR 0023): the investor's own declared
     * choice. Null is not stated; absent on a page from an older API.
     */
    inboundPreference: z
      .enum(["CLOSED", "QUALIFIED", "OPEN"])
      .nullable()
      .optional(),
    /**
     * The organisation's own photo and cover, as short-lived signed URLs,
     * minted only after the investor was found visible to this reader.
     * Absent or null: none uploaded, or not readable right now.
     */
    photoUrl: z.string().url().nullable().optional(),
    coverUrl: z.string().url().nullable().optional(),
    reasons: z.array(DiscoveryReasonDtoSchema).max(8),
    /** QO-42; absent for a reader with no company of their own, or an older API. */
    publishedFit: PublishedFitDtoSchema.optional(),
    /**
     * Mobile loaders (audit item 3): their published focus, gate, the
     * three dimension standings and how to reach them, composed on the
     * server (discovery-reads.ts). Absent from an older API.
     */
    ...InvestorFounderViewFields,
  })
  .strict();
export type DiscoveredInvestorDto = z.infer<typeof DiscoveredInvestorDtoSchema>;

/**
 * `GET /v1/discovery/investors/:investorOrganisationId` — one investor as
 * a founder may see them (network-visible and admitted by disclosure; not
 * the caller's own). Anything else is the same 404 (ADR 0023).
 */
export const DISCOVERY_INVESTOR_PATH =
  "/v1/discovery/investors/:investorOrganisationId" as const;
/**
 * `GET` — an investor organisation's logo alone, for a Q investor
 * reference: answered only where this reader may see the investor's name
 * (the same read as the profile above, or their own organisation);
 * every other case is the same 404.
 */
export const DISCOVERY_INVESTOR_PHOTO_PATH =
  "/v1/discovery/investors/:investorOrganisationId/photo" as const;
export const DiscoveredInvestorPhotoDtoSchema = z
  .object({ photoUrl: z.string().url().nullable() })
  .strict();
export type DiscoveredInvestorPhotoDto = z.infer<
  typeof DiscoveredInvestorPhotoDtoSchema
>;
/**
 * `GET /v1/discovery/investors/:investorOrganisationId/card` — the
 * investor's own Q Card as a signed-in participant would read it at their
 * `/@handle` (network_visible and public_external fields only: what the
 * investor chose to publish, including any declared mandate fields they put
 * on the card). Asked by id so a founder's investor page can show it; the
 * investor must first be one this founder may see (same 404 otherwise).
 * `card` is null when they have no live card.
 */
export const DISCOVERY_INVESTOR_CARD_PATH =
  "/v1/discovery/investors/:investorOrganisationId/card" as const;
export const DiscoveredInvestorCardDtoSchema = z
  .object({ card: PublicCardDtoSchema.nullable() })
  .strict();
export type DiscoveredInvestorCardDto = z.infer<
  typeof DiscoveredInvestorCardDtoSchema
>;

export const DiscoveredInvestorProfileDtoSchema =
  DiscoveredInvestorDtoSchema.omit({ reasons: true }).extend({
    /**
     * Discover's declared-profile reasons for this one investor (the same
     * as its slate item's), so a client need not re-read the slate.
     * Absent from an older API.
     */
    reasons: z.array(DiscoveryReasonDtoSchema).max(8).optional(),
  });
export type DiscoveredInvestorProfileDto = z.infer<
  typeof DiscoveredInvestorProfileDtoSchema
>;

export const DiscoveryCompanySlateDtoSchema = z
  .object({
    /** The persisted slate this page came from; null while none is servable. */
    slateId: UuidSchema.nullable(),
    /** Which ranking produced this slate, so a result can be reproduced. */
    rankingVersion: z.string().max(64),
    items: z.array(DiscoveredCompanyDtoSchema),
    notes: z.array(DiscoveryNoteDtoSchema).max(4),
    nextCursor: z.string().max(200).nullable(),
    /**
     * Declared hard exclusions V1 cannot evaluate for any company, said
     * once per page. They withhold nothing (ADR 0020).
     */
    unverifiableExclusions: z
      .array(MandateRuleCodeDtoSchema)
      .max(16)
      .optional(),
    /** With NONE_PASS_HARD_RULES: the declared rules that removed every company. */
    excludingRules: z.array(MandateRuleCodeDtoSchema).max(16).optional(),
    /** How many companies are discoverable to this investor, when an empty page counted them. */
    discoverableCount: z.number().int().min(0).nullable().optional(),
    /**
     * With NONE_IN_DECLARED_GEOGRAPHY: companies in the mandate's declared
     * geography that are on Capital Q but have no pitch video, so the feed
     * could not show them. A count only, never who.
     */
    declaredGeographyWithoutPitch: z.number().int().min(0).optional(),
    /**
     * Owner 2026-10-23 (Discover must not hard-cap): this page opens the
     * slate built after the named one, from the candidate rotation's next
     * window. The scroll goes on: the page is appended, not a restart.
     */
    continuesFrom: UuidSchema.optional(),
  })
  .strict();
export type DiscoveryCompanySlateDto = z.infer<
  typeof DiscoveryCompanySlateDtoSchema
>;

export const DiscoveryInvestorSlateDtoSchema = z
  .object({
    rankingVersion: z.string().max(64),
    items: z.array(DiscoveredInvestorDtoSchema),
    notes: z.array(DiscoveryNoteDtoSchema).max(4),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type DiscoveryInvestorSlateDto = z.infer<
  typeof DiscoveryInvestorSlateDtoSchema
>;

// ---------------------------------------------------------------------------
// Why an investor is seeing a company (CQ-REC-007; doc 19 §57, §65).
// ---------------------------------------------------------------------------

/**
 * `GET /v1/discovery/slates/:slateId/companies/:companyId/explanation`.
 *
 * One recommendation, explained by the factors that produced it. The path
 * names a slate and a company because an explanation belongs to the
 * ordering it came from, not to a company in general — and because an old
 * recommendation must be explained by the ranking that produced it.
 * Neither id is authority: the server resolves the actor's own investor
 * organisation and answers NOT_FOUND for anybody else's slate.
 */
export const DISCOVERY_EXPLANATION_PATH =
  "/v1/discovery/slates/:slateId/companies/:companyId/explanation" as const;

export const ExplanationFactorDtoSchema = z
  .object({
    /** STAGE, GEOGRAPHY, TAXONOMY, SEMANTIC, CHEQUE. */
    dimension: z.string().max(32),
    /** MATCH, PARTIAL, MISMATCH, UNKNOWN, NOT_APPLICABLE. */
    outcome: z.string().max(32),
    /** Plain English, bounded, safe to show. */
    label: z.string().max(160),
    /** The ranker's own bounded code. Machine-readable, never a score. */
    reasonCode: z.string().max(64),
  })
  .strict();
export type ExplanationFactorDto = z.infer<typeof ExplanationFactorDtoSchema>;

export const RecommendationExplanationDtoSchema = z
  .object({
    slateId: UuidSchema,
    companyId: UuidSchema,
    /** Position in the reader's own slate. A place in a list, not a verdict. */
    rank: z.number().int().min(1),
    /** Q's phrasing when it was available, the deterministic wording otherwise. */
    summary: z.string().max(1200),
    matchedFactors: z.array(ExplanationFactorDtoSchema).max(8),
    mismatchedFactors: z.array(ExplanationFactorDtoSchema).max(8),
    uncertainties: z.array(ExplanationFactorDtoSchema).max(8),
    /** The ranking that produced this item, so an explanation is reproducible. */
    generatedFromRankingVersion: z.string().max(128),
    /**
     * DETERMINISTIC or Q_SYNTHESIZED. The factors are the same either way;
     * this says only who chose the words, so a reader is never told a model
     * decided something it did not.
     */
    source: z.enum(["DETERMINISTIC", "Q_SYNTHESIZED"]),
  })
  .strict();
export type RecommendationExplanationDto = z.infer<
  typeof RecommendationExplanationDtoSchema
>;

/**
 * Recommendation interactions (CQ-REC-008; doc 19 §66–§69).
 *
 * Two shapes, because two things are happening. A decision — save, unsave,
 * pass — is an explicit command on a named company, and the URL says which
 * one so that no request can change its own meaning. An observation is
 * bounded telemetry: the client reports what it saw, and the `type` enum
 * here admits only the four kinds it is allowed to report.
 *
 * There is deliberately no `POST /interactions { type, tenantId,
 * investorOrganisationId, rank }`. A single endpoint taking an open type
 * and the caller's own context is how an analytics dump becomes an
 * authorisation hole: the server resolves who this is, which organisation
 * it belongs to, what rank the item held and which ranking version
 * produced it, and a client that could name any of those could name better
 * ones.
 */

export const DISCOVERY_INTERACTIONS_PATH =
  "/v1/discovery/interactions" as const;
export const DISCOVERY_SAVED_PATH = "/v1/discovery/saved" as const;
/** `POST /v1/discovery/companies/:companyId/{save|unsave|pass}`. */
export const DISCOVERY_COMPANY_SAVE_PATH =
  "/v1/discovery/companies/:companyId/save" as const;
export const DISCOVERY_COMPANY_UNSAVE_PATH =
  "/v1/discovery/companies/:companyId/unsave" as const;
export const DISCOVERY_COMPANY_PASS_PATH =
  "/v1/discovery/companies/:companyId/pass" as const;
/** Undo a pass (doc 19 §68): the company may be offered again. */
export const DISCOVERY_COMPANY_UNPASS_PATH =
  "/v1/discovery/companies/:companyId/unpass" as const;
/** The investor's passed companies, for Undo pass. Identities only. */
export const DISCOVERY_PASSED_PATH = "/v1/discovery/passed" as const;

/** Bounded, opaque, never a device fingerprint. */
const InteractionOpaqueIdSchema = z.string().regex(/^[A-Za-z0-9_:-]{8,64}$/);

/**
 * What every interaction request may carry.
 *
 * `slateId` is the slate the person was looking at — the server checks it
 * is theirs and reads the rank from it. There is no `position`, no
 * `rankingConfigVersion`, no `investorOrganisationId` and no `tenantId`,
 * because those are the server's answers and a field for them would be a
 * field to forge.
 */
const InteractionContextDtoSchema = {
  clientEventId: InteractionOpaqueIdSchema,
  sessionId: InteractionOpaqueIdSchema.optional(),
  slateId: UuidSchema.optional(),
  surface: z.enum([
    "RECOMMENDATION_FEED",
    "COMPANY_PROFILE",
    "SAVED_LIST",
    "SEARCH",
    "Q_CONVERSATION",
  ]),
} as const;

/**
 * The only interaction types a client may report.
 *
 * SAVE, UNSAVE and PASS are absent because they are commands with their
 * own paths. INTEREST_OBSERVED is absent because Express Interest creates
 * relationship state and CQ-NET-010 owns it — a recommendation route that
 * could write it would be a second, quieter way to start a relationship.
 */
export const ObservedInteractionTypeDtoSchema = z.enum([
  "IMPRESSION",
  "WATCH_MILESTONE",
  "PROFILE_OPEN",
  "ASK_Q",
]);
export type ObservedInteractionTypeDto = z.infer<
  typeof ObservedInteractionTypeDtoSchema
>;

export const RecordInteractionRequestSchema = z
  .object({
    ...InteractionContextDtoSchema,
    type: ObservedInteractionTypeDtoSchema,
    companyId: UuidSchema,
    mediaAssetId: UuidSchema.optional(),
    watchMilestone: z
      .enum(["STARTED", "P25", "P50", "P75", "COMPLETED"])
      .optional(),
  })
  .strict();
export type RecordInteractionRequest = z.infer<
  typeof RecordInteractionRequestSchema
>;

export const SaveCompanyRequestSchema = z
  .object({ ...InteractionContextDtoSchema })
  .strict();
export type SaveCompanyRequest = z.infer<typeof SaveCompanyRequestSchema>;

export const PassCompanyRequestSchema = z
  .object({
    ...InteractionContextDtoSchema,
    /** Optional, always. Doc 17: no feedback modal after every pass. */
    reason: z
      .enum([
        "NOT_NOW",
        "STAGE",
        "SECTOR",
        "GEOGRAPHY",
        "TRACTION",
        "RAISE",
        "TIMING",
        "OTHER",
      ])
      .optional(),
  })
  .strict();
export type PassCompanyRequest = z.infer<typeof PassCompanyRequestSchema>;

/**
 * What an interaction returns.
 *
 * `deduplicated` tells a client its retry was recognised, so it need not
 * guess. No internal score, no rank and no ranking version: the caller
 * told us where they were, and telling them back what the server resolved
 * would hand them the vocabulary to forge it next time.
 */
export const InteractionRecordedDtoSchema = z
  .object({
    recorded: z.literal(true),
    deduplicated: z.boolean(),
    state: z
      .object({
        saved: z.boolean(),
        passed: z.boolean(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type InteractionRecordedDto = z.infer<
  typeof InteractionRecordedDtoSchema
>;

/** The Saved section: identities, then the rows the reader may still see. */
export const SavedCompaniesDtoSchema = z
  .object({
    companyIds: z.array(UuidSchema).max(200),
    /** In `companyIds` order, visible ones only. Absent from an older API. */
    items: z.array(SavedCompanyPreviewDtoSchema).max(200).optional(),
  })
  .strict();
export type SavedCompaniesDto = z.infer<typeof SavedCompaniesDtoSchema>;

// ---------------------------------------------------------------------------
// Founders' network videos (ADR 0021)
// ---------------------------------------------------------------------------

/**
 * `GET /v1/discovery/network-pitches` — videos their owners opened to
 * everyone on Capital Q, newest first, for any signed-in participant.
 * Each company is shown only when disclosure says this viewer may see it;
 * the viewer's own organisation's videos are not included. No ranking,
 * no counters: newest first, cursor pagination.
 */
export const DISCOVERY_NETWORK_PITCHES_PATH =
  "/v1/discovery/network-pitches" as const;

export const NetworkPitchItemDtoSchema = z
  .object({
    companyId: UuidSchema,
    canonicalName: z.string(),
    shortDescription: z.string().nullable(),
    headquartersCountry: z.string().nullable(),
    currentStageCode: z.string().nullable(),
    pitch: PitchSummaryDtoSchema,
    postedAt: UtcTimestampSchema,
  })
  .strict();
export type NetworkPitchItemDto = z.infer<typeof NetworkPitchItemDtoSchema>;

export const NetworkPitchPageDtoSchema = z
  .object({
    items: z.array(NetworkPitchItemDtoSchema).max(50),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type NetworkPitchPageDto = z.infer<typeof NetworkPitchPageDtoSchema>;

/**
 * "Your companies" (founder decisions 2026-10-02 and 2026-10-04): every
 * company the investor's organisation is connected with (and later
 * states), has expressed interest in, or saved -- Discover's second tab,
 * beside "For you", which never lists them. It never touches ranking and
 * is never paid for. Most recent activity first, keyset cursor. A pitch
 * is carried only when the company makes it available to this investor;
 * the label says why the company is there; nothing else.
 */
export const DISCOVERY_YOUR_COMPANIES_PATH =
  "/v1/discovery/your-companies" as const;
export const YOUR_COMPANY_LABELS = [
  "CONNECTED",
  "INTERESTED",
  "SAVED",
] as const;
export const YourCompanyLabelSchema = z.enum(YOUR_COMPANY_LABELS);
export type YourCompanyLabel = z.infer<typeof YourCompanyLabelSchema>;

export const YourCompanyPitchItemDtoSchema = z
  .object({
    companyId: UuidSchema,
    canonicalName: z.string(),
    shortDescription: z.string().nullable(),
    headquartersCountry: z.string().nullable(),
    currentStageCode: z.string().nullable(),
    label: YourCompanyLabelSchema,
    /**
     * The company's logo (the name's scope) and cover (its Q Card's
     * `cover` scope for a participant), signed for this reader in one
     * batch. Null or absent: none to show.
     */
    photoUrl: z.string().url().nullable().optional(),
    coverUrl: z.string().url().nullable().optional(),
    /**
     * Their pitch, only when the company makes it available to this
     * investor (the media service's own playback rule). Null: "Pitch not
     * shared" -- the company is still theirs to open (follow-55).
     */
    pitch: PitchSummaryDtoSchema.nullable(),
    /** When the pitch became playable; null without a playable pitch. */
    readyAt: UtcTimestampSchema.nullable(),
    /**
     * The most recent activity between them (the relationship's latest
     * state, a save, an interaction): the feed's order, newest first.
     */
    activityAt: UtcTimestampSchema,
  })
  .strict();
export type YourCompanyPitchItemDto = z.infer<
  typeof YourCompanyPitchItemDtoSchema
>;

export const YourCompaniesPageDtoSchema = z
  .object({
    items: z.array(YourCompanyPitchItemDtoSchema).max(20),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type YourCompaniesPageDto = z.infer<typeof YourCompaniesPageDtoSchema>;

/** The network feed's keyset cursor, decoded: the last video's time and id. */
export const NetworkPitchCursorSchema = z
  .object({ createdAt: UtcTimestampSchema, mediaAssetId: UuidSchema })
  .strict();
