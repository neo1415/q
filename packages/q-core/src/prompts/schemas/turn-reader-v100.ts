import { z } from "zod";

import { TurnReaderV99ResultSchema } from "./turn-reader-v99.js";

/**
 * v100 (audit 2026-11-13 items 7 and 8).
 *
 * Item 7 (platform vs company): whether "Capital Q" in a turn meant the
 * product they are using or Capital Q the company on its own platform was
 * decided by a word list (PLATFORM_USE), and no field said that a turn was
 * about the platform at all. The reading now says it by meaning
 * (`capitalQ`): PLATFORM for the product (how it or Q works, its features,
 * their account, finding something within it), COMPANY for Capital Q as a
 * company to assess or invest in; null when the turn is not about Capital
 * Q. Whether that company may be read stays get_company's, through the plan.
 *
 * Item 8 (one fact by regex): a single basic fact about one company was
 * recognised by five English patterns. The reading now says which fact by
 * meaning (`factAspect`), with answerKind LOOKUP and the company as
 * namedOther or a bound reference. The closed set is what code can answer
 * from a declared profile (STAGE, HEADQUARTERS, FOUNDED, WHAT); OTHER is
 * any other single fact, which the full path answers. Null: not one fact.
 *
 * Lenient: optional, and a malformed value reads as not stated, so older
 * readings parse and the words remain only the no-reading fallback.
 */
export const TURN_READER_V100_SCHEMA_VERSION = 100;
export const CAPITAL_Q_SUBJECTS = ["PLATFORM", "COMPANY"] as const;
export type CapitalQSubject = (typeof CAPITAL_Q_SUBJECTS)[number];
export const COMPANY_FACT_ASPECTS = [
  "STAGE",
  "HEADQUARTERS",
  "FOUNDED",
  "WHAT",
  "OTHER",
] as const;
export type CompanyFactAspectRead = (typeof COMPANY_FACT_ASPECTS)[number];
// Flat, as v96, v98 and v99 (TS2589).
export const TurnReaderV100ResultSchema = z
  .object({
    ...TurnReaderV99ResultSchema.shape,
    capitalQ: z.enum(CAPITAL_Q_SUBJECTS).nullable().default(null).catch(null),
    factAspect: z
      .enum(COMPANY_FACT_ASPECTS)
      .nullable()
      .default(null)
      .catch(null),
  })
  .strict();
export type TurnReaderV100Result = z.infer<typeof TurnReaderV100ResultSchema>;
