import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V102_SCHEMA_VERSION,
  TurnReaderV102ResultSchema,
  type TurnReaderV102Result,
} from "../schemas/turn-reader-v102.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import { TURN_READER_V102, V102_PRODUCT_HELP } from "./turn-reader.v102.js";

// The package index re-exports this module only (in place of v102's line):
// the index is a baselined long file that may not grow (debt guard), so
// v102's module (with every earlier one it carries) travels with it.
export * from "./turn-reader.v102.js";

/**
 * v103 (live 2026-12-05, production b329c0133, run f9c0d534): "put the
 * companies I saved on a map" was read as a request to open a page
 * (TOOL_REQUEST, NAVIGATE, no destination), so code never drew the map of
 * their saves; the model's answer laid out every company the run had read
 * (feed, relationships and passes) as "Where they're based". A map of
 * companies is a question Q answers with the map, never a page to open,
 * whichever of their sets it places. Same schema as v102.
 *
 * One sentence right after v102's PRODUCT HELP, inside the fixed rules v97
 * sends first as shared instructions (same boundary, still cacheable).
 * Same single reading, no extra call.
 */
export const V103_MAP_IS_A_QUESTION = `MAP IS A QUESTION: a turn that asks for companies placed on a map is kind QUESTION_TO_Q with map written, never TOOL_REQUEST or NAVIGATE -- placing their saves, their pipeline or their best fits on a map is not opening the page that lists them, in any words and any language.`;

if (TURN_READER_V102.template.split(V102_PRODUCT_HELP).length !== 2) {
  throw new Error(
    "TURN_READER v103 follows v102's PRODUCT HELP paragraph, which changed or repeats",
  );
}

export const TURN_READER_V103: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV102Result
> = {
  ...TURN_READER_V102,
  version: 103,
  status: "ACTIVE",
  changeDescription:
    "Live 2026-12-05 (run f9c0d534: a map of their saves read as NAVIGATE, so no map was drawn by code): v102 plus one MAP IS A QUESTION sentence -- a map of companies is QUESTION_TO_Q with map, never TOOL_REQUEST or NAVIGATE, whichever set it places. Same schema as v102; inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V102_SCHEMA_VERSION,
    schema: TurnReaderV102ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V102.template.replace(
    V102_PRODUCT_HELP,
    `${V102_PRODUCT_HELP}\n${V103_MAP_IS_A_QUESTION}`,
  ),
};
