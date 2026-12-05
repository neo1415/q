import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V100_SCHEMA_VERSION,
  TurnReaderV100ResultSchema,
  type TurnReaderV100Result,
} from "../schemas/turn-reader-v100.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import { TURN_READER_V99, V99_DOCUMENT_ASK } from "./turn-reader.v99.js";

// The package index re-exports this module only (in place of v99's line):
// the index is a baselined long file that may not grow (debt guard), so
// v100's schema and v99's module travel with it.
export * from "../schemas/turn-reader-v100.js";
export * from "./turn-reader.v99.js";

/**
 * v100 (audit 2026-11-13 items 7 and 8). Whether a turn is about Capital Q
 * the product or Capital Q the company came from a word list, and a single
 * fact about a company from five English patterns. The one reading now says
 * both by meaning: `capitalQ` (PLATFORM, COMPANY or null) and `factAspect`
 * (STAGE, HEADQUARTERS, FOUNDED, WHAT, OTHER or null). Code still finds the
 * company by authorised exact search, reads its declared profile through
 * the plan, and keeps the words only when there is no reading.
 *
 * One paragraph right after v99's DOCUMENT ASK, inside the fixed rules v97
 * sends first as shared instructions (same boundary, still cacheable).
 * Same single reading, no extra call.
 */
export const V100_CAPITAL_Q_AND_ONE_FACT = `CAPITAL Q AND ONE FACT: write capitalQ when the turn is about Capital Q itself, by meaning, in any words and any language, spoken or typed, read with RECENT TURNS: PLATFORM for the product they are using -- how it or you work, what it can do, its pages, features or settings, their account or subscription, getting help, or looking for something within it, even when they do not say its name (as a question, its kind is ABOUT_CAPITAL_Q); COMPANY for Capital Q as a company to assess or invest in, asked about as any company is (its traction, its round, its team, its stage); null when the turn is not about Capital Q. A company they find on Capital Q is that company, never Capital Q. Write factAspect, with answerKind LOOKUP, when the turn asks for just one basic fact about one company -- named (namedOther) or pointed at -- by meaning, in any words and any language, a follow-up included: STAGE for how far along it is or its funding stage, HEADQUARTERS for where it is based, FOUNDED for when it began, WHAT for what it does or makes; OTHER for any other single fact about it. null for more than one fact, a judgement, a comparison, a fact about their own records, or a turn not about one company.`;

if (TURN_READER_V99.template.split(V99_DOCUMENT_ASK).length !== 2) {
  throw new Error(
    "TURN_READER v100 follows v99's DOCUMENT ASK paragraph, which changed or repeats",
  );
}

export const TURN_READER_V100: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV100Result
> = {
  ...TURN_READER_V99,
  version: 100,
  status: "ACTIVE",
  changeDescription:
    "Audit 2026-11-13 items 7 and 8 (platform vs company by words; one company fact by regex): v99 plus one CAPITAL Q AND ONE FACT paragraph -- capitalQ (PLATFORM, COMPANY or null) and factAspect (STAGE, HEADQUARTERS, FOUNDED, WHAT, OTHER or null), by meaning in any language and across follow-ups. Code decides the platform/company read, the on-screen subject and the one-fact answer from the reading; the word rules remain only the no-reading fallback. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V100_SCHEMA_VERSION,
    schema: TurnReaderV100ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V99.template.replace(
    V99_DOCUMENT_ASK,
    `${V99_DOCUMENT_ASK}\n${V100_CAPITAL_Q_AND_ONE_FACT}`,
  ),
};
