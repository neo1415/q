import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V101_SCHEMA_VERSION,
  TurnReaderV101ResultSchema,
  type TurnReaderV101Result,
} from "../schemas/turn-reader-v101.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import {
  TURN_READER_V100,
  V100_CAPITAL_Q_AND_ONE_FACT,
} from "./turn-reader.v100.js";

// The package index re-exports this module only (in place of v100's line):
// the index is a baselined long file that may not grow (debt guard), so
// v101's schema and v100's module (with v99's) travel with it.
export * from "../schemas/turn-reader-v101.js";
export * from "./turn-reader.v100.js";

/**
 * v101 (audit 2026-11-13 items 11 and 12). A map of companies was drawn
 * only when the words said "map" with a drawing verb, and an answer opened
 * with a count of their relationships only when an English pattern matched.
 * The one reading now says both by meaning: `map` (the set to place) and
 * `pipelineSummary` (an overview of their own pipeline, with its period).
 * Code still reads every company and relationship through the plan, and
 * keeps the words only when there is no reading.
 *
 * One paragraph right after v100's CAPITAL Q AND ONE FACT, inside the fixed
 * rules v97 sends first as shared instructions (same boundary, still
 * cacheable). Same single reading, no extra call.
 */
export const V101_MAP_AND_PIPELINE = `MAP AND PIPELINE: write map when the turn asks to see companies placed on a map -- drawn, plotted or shown by where they are -- by meaning, in any words and any language, spoken or typed, read with RECENT TURNS, a follow-up included: scope NAMED, with names the companies as they said them, when it names them; SHOWN for the ones you just showed or pointed at; PIPELINE for the companies they are in contact with; SAVED for their saves or shortlist; BEST_FITS for their top or best-fitting companies or their feed. map is null when no map is asked for, for a map of investors, people or anything but companies, and for where one company is based asked in words (that is factAspect HEADQUARTERS). Write pipelineSummary when the turn asks for an overview of their own pipeline or relationships as a whole -- how it stands, is going or looks, a recap or status -- by meaning, in any words and any language, a follow-up included (as a question, its kind is THEIR_OWN_RECORDS): period THIS_WEEK or THIS_MONTH when they limit it to the current week or month, else null. pipelineSummary is null for whether a company is in their pipeline, for one relationship, for capital or commitments, for what a pipeline is, and for every other turn.`;

if (TURN_READER_V100.template.split(V100_CAPITAL_Q_AND_ONE_FACT).length !== 2) {
  throw new Error(
    "TURN_READER v101 follows v100's CAPITAL Q AND ONE FACT paragraph, which changed or repeats",
  );
}

export const TURN_READER_V101: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV101Result
> = {
  ...TURN_READER_V100,
  version: 101,
  status: "ACTIVE",
  changeDescription:
    "Audit 2026-11-13 items 11 and 12 (maps by words; pipeline-summary lead by words): v100 plus one MAP AND PIPELINE paragraph -- map (scope NAMED with names, SHOWN, PIPELINE, SAVED or BEST_FITS; null for no map of companies) and pipelineSummary (an overview of their own pipeline, period THIS_WEEK, THIS_MONTH or null), by meaning in any language and across follow-ups. Code decides the map and the pipeline lead from the reading; the word rules remain only the no-reading fallback. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V101_SCHEMA_VERSION,
    schema: TurnReaderV101ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V100.template.replace(
    V100_CAPITAL_Q_AND_ONE_FACT,
    `${V100_CAPITAL_Q_AND_ONE_FACT}\n${V101_MAP_AND_PIPELINE}`,
  ),
};
