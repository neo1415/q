import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V105_SCHEMA_VERSION,
  TurnReaderV105ResultSchema,
  type TurnReaderV105Result,
} from "../schemas/turn-reader-v105.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import {
  TURN_READER_V104,
  V104_FRESH_AND_FOLLOW_UP,
} from "./turn-reader.v104.js";

// The package index re-exports this module only (in place of v104's line):
// the index is a baselined long file that may not grow (debt guard), so
// v105's schema and v104's module (with every earlier one it carries)
// travel with it.
export * from "../schemas/turn-reader-v105.js";
export * from "./turn-reader.v104.js";

/**
 * v105 (live 2026-12-05, production 9c747be44, C10: no keyword routing).
 * "Which of them is further along?" about two companies was answered as a
 * mandate-fit ranking: a comparison had no basis, so code ranked it on
 * computed fit. The reading now says what a comparison weighs the
 * companies on (`compare.basis`): PROGRESS (how far along each is as a
 * business), FIT (which suits them or their mandate), or null (no basis
 * named; code's behaviour before v105). A PROGRESS comparison is never a
 * FIT question.
 *
 * One paragraph right after v104's FRESH AND FOLLOW-UP, inside the fixed
 * rules v97 sends first as shared instructions (same boundary, still
 * cacheable). Same single reading, no extra call.
 */
export const V105_COMPARISON_BASIS = `COMPARISON BASIS: whenever compare is set, write compare.basis for what they weigh the companies on, by meaning, in any words and any language, spoken or typed, a follow-up included: PROGRESS when they ask how far along, advanced, mature or established each company is as a business -- its stage, traction, revenue, customers, team or funding so far -- or which one is ahead on that; FIT when they ask which suits them, their mandate or their thesis, or which they should back, pick or take forward; null when they name no basis (side by side, how they compare, which is better). A PROGRESS comparison is about the companies, never about the companies against their mandate: it is not a FIT question, it sets no fitScope and it asks for no ranking, whatever else the turn is. Two or more companies they point at without naming them and ask to weigh against each other is compare as well, its companies written in references like any other pointing words.`;

if (TURN_READER_V104.template.split(V104_FRESH_AND_FOLLOW_UP).length !== 2) {
  throw new Error(
    "TURN_READER v105 follows v104's FRESH AND FOLLOW-UP paragraph, which changed or repeats",
  );
}

export const TURN_READER_V105: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV105Result
> = {
  ...TURN_READER_V104,
  version: 105,
  status: "ACTIVE",
  changeDescription:
    "Live 2026-12-05 (production 9c747be44, C10): v104 plus one COMPARISON BASIS paragraph -- compare.basis (PROGRESS: how far along each company is as a business, its stage, traction, revenue, customers, team or funding; FIT: which suits them or their mandate, or which to back; null: no basis named), by meaning in any language. A PROGRESS comparison is never a FIT question: code reads no fit and shows no fit verdict, row or cards for it. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V105_SCHEMA_VERSION,
    schema: TurnReaderV105ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V104.template.replace(
    V104_FRESH_AND_FOLLOW_UP,
    `${V104_FRESH_AND_FOLLOW_UP}\n${V105_COMPARISON_BASIS}`,
  ),
};
