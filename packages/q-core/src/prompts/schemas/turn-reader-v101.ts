import { z } from "zod";

import { TurnReaderV100ResultSchema } from "./turn-reader-v100.js";

/**
 * v101 (audit 2026-11-13 items 11 and 12).
 *
 * Item 11 (maps by words): a map of companies was recognised only by the
 * word "map" beside a drawing verb, and which companies by capitalised
 * names, "them" or "my top companies". The reading now says it by meaning
 * (`map`): the set to place -- NAMED (with `names`, the companies as said),
 * SHOWN (the ones Q just showed), PIPELINE (their relationships), SAVED
 * (their saves) or BEST_FITS (their top or best-fitting companies, their
 * feed). Null: no map of companies is asked for. Code still finds each
 * company by authorised exact search and places it only by the country it
 * declares.
 *
 * Item 12 (pipeline lead by words): whether an answer opens with a count
 * of their own relationships was decided by an English regex. The reading
 * now says it (`pipelineSummary`): an overview of their own pipeline as a
 * whole, with the period they limit it to. Null: not that ask.
 *
 * Lenient: optional, and a malformed value reads as not stated, so older
 * readings parse and the words remain only the no-reading fallback.
 */
export const TURN_READER_V101_SCHEMA_VERSION = 101;
export const MAP_SCOPES = [
  "NAMED",
  "SHOWN",
  "PIPELINE",
  "SAVED",
  "BEST_FITS",
] as const;
export type MapScope = (typeof MAP_SCOPES)[number];
export const PIPELINE_PERIODS = ["THIS_WEEK", "THIS_MONTH"] as const;
export type PipelinePeriod = (typeof PIPELINE_PERIODS)[number];
const MapAskSchema = z.object({
  scope: z.enum(MAP_SCOPES),
  names: z
    .array(z.string().trim().min(1).max(120))
    .max(10)
    .default([])
    .catch([]),
});
export type MapAskRead = z.infer<typeof MapAskSchema>;
const PipelineSummarySchema = z.object({
  period: z.enum(PIPELINE_PERIODS).nullable().default(null).catch(null),
});
export type PipelineSummaryRead = z.infer<typeof PipelineSummarySchema>;
// Flat, as v96 and later (TS2589).
export const TurnReaderV101ResultSchema = z
  .object({
    ...TurnReaderV100ResultSchema.shape,
    map: MapAskSchema.nullable().default(null).catch(null),
    pipelineSummary: PipelineSummarySchema.nullable().default(null).catch(null),
  })
  .strict();
export type TurnReaderV101Result = z.infer<typeof TurnReaderV101ResultSchema>;
