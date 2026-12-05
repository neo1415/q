import { z } from "zod";

import { TurnCompareSchema } from "./turn-reader.js";
import { TurnReaderV104ResultSchema } from "./turn-reader-v104.js";

/**
 * v105 (live 2026-12-05, production 9c747be44, fictional Savanna, C10):
 * "tell me about Watchly and Ledgerfold", then "which of them is further
 * along?" was answered with a mandate-fit ranking (Ledgerfold 9.2/10 first,
 * fit cards). The reading had no way to say what a comparison weighs the
 * companies on, so every comparison was decided by code on Capital Q's
 * computed mandate fit. Progress (how far along each company is as a
 * business) is not fit (CLAUDE.md: Readiness != Business Quality != Fit).
 *
 * `compare.basis`: PROGRESS when they ask how far along, mature or ahead
 * each company is as a business (stage, traction, revenue, customers,
 * team, funding so far); FIT when they ask which suits them or their
 * mandate, or which to back or take forward; null when they name no basis.
 * Code reads no fit, shows no fit row, verdict or fit cards for PROGRESS.
 *
 * Lenient: optional, and a malformed value reads as not stated, so older
 * readings parse and keep their behaviour (null).
 */
export const TURN_READER_V105_SCHEMA_VERSION = 105;
export const COMPARE_BASES = ["FIT", "PROGRESS"] as const;
export type CompareBasis = (typeof COMPARE_BASES)[number];
export const TurnCompareV105Schema = TurnCompareSchema.extend({
  basis: z.enum(COMPARE_BASES).nullable().default(null).catch(null),
}).strict();
export type TurnCompareV105 = z.infer<typeof TurnCompareV105Schema>;
// Flat, as v96 and later (TS2589).
export const TurnReaderV105ResultSchema = z
  .object({
    ...TurnReaderV104ResultSchema.shape,
    compare: TurnCompareV105Schema.nullable().default(null).catch(null),
  })
  .strict();
export type TurnReaderV105Result = z.infer<typeof TurnReaderV105ResultSchema>;
