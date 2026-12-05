import { z } from "zod";

import {
  PIPELINE_UNICORN_SORTS,
  RelationshipPipelineViewQuerySchema,
} from "./relationship-pipeline.js";

/**
 * The investor pipeline's ranked orders, decided by the API (mobile page
 * loaders, 5 Dec 2026; were the web page's): "suitability" ranks each page
 * by Suitability with the reader's own mandate, highest first, unknown
 * last, ties in the API's own order, and pages by the API's own cursor;
 * a Unicorn Potential view ranks the reader's whole authorised pipeline
 * (read up to RANKED_PIPELINE_MAX_PAGES pages) and pages it with its own
 * opaque cursor. Scores are the Q API's, read under the caller's own
 * token; none is computed here. Investor side only.
 */
export const RANKED_PIPELINE_SORTS = [
  "suitability",
  ...PIPELINE_UNICORN_SORTS,
] as const;
export type RankedPipelineSort = (typeof RANKED_PIPELINE_SORTS)[number];

/** The widest API page: what a ranked page or a Unicorn page holds. */
export const RANKED_PIPELINE_PAGE_SIZE = 50;
/** A Unicorn view reads at most this many API pages; past it, "up to". */
export const RANKED_PIPELINE_MAX_PAGES = 10;

export function isRankedPipelineSort(
  value: unknown,
): value is RankedPipelineSort {
  return (
    typeof value === "string" &&
    (RANKED_PIPELINE_SORTS as readonly string[]).includes(value)
  );
}

export const RelationshipPipelineRankedQuerySchema =
  RelationshipPipelineViewQuerySchema.extend({
    sort: z
      .enum(["recent", "oldest", "name", "name-desc", ...RANKED_PIPELINE_SORTS])
      .optional(),
  }).strict();
export type RelationshipPipelineRankedQuery = z.infer<
  typeof RelationshipPipelineRankedQuerySchema
>;
