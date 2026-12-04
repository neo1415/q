import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { CurrencyCodeSchema } from "../common/money.js";
import { StageCodeSchema } from "./companies.js";

/**
 * Discover's filters (moved out of discovery.ts, 5 Dec 2026): the schema and
 * the pure helpers the browser uses. Kept apart from the response schemas so
 * a page that only filters does not download them (bundle budget).
 */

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
