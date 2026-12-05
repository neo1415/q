import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V104_SCHEMA_VERSION,
  TurnReaderV104ResultSchema,
  type TurnReaderV104Result,
} from "../schemas/turn-reader-v104.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import {
  TURN_READER_V103,
  V103_MAP_IS_A_QUESTION,
} from "./turn-reader.v103.js";

// The package index re-exports this module only (in place of v103's line):
// the index is a baselined long file that may not grow (debt guard), so
// v104's schema and v103's module (with every earlier one it carries)
// travel with it.
export * from "../schemas/turn-reader-v104.js";
export * from "./turn-reader.v103.js";

/**
 * v104 (audit 2026-11-13 items 13 and 14, owner C10: no keyword routing).
 * Whether a turn asks for newer information was decided by an English word
 * list (read-cache FRESH_ASK), and whom a research follow-up is about by a
 * pronoun list. The reading now says, by meaning, when they want fresh
 * information (`wantsFresh`), and a follow-up about whom earlier research
 * was about carries that subject in `references` (named when no LEDGER
 * entry is that one), which code takes as the follow-up's subject.
 *
 * One paragraph right after v103's MAP IS A QUESTION, inside the fixed
 * rules v97 sends first as shared instructions (same boundary, still
 * cacheable). Same single reading, no extra call.
 */
export const V104_FRESH_AND_FOLLOW_UP = `FRESH AND FOLLOW-UP: wantsFresh is true when the turn asks for newer information than what was already read or said here -- the latest, an update, what has changed, a current figure, or to look, search or check again -- by meaning, in any words and any language, spoken or typed, a follow-up included; false when they ask about something without wanting it newer (what was found, what a source said, an explanation, an opinion); null only when the turn asks for no information at all. A follow-up that points back at whom or what earlier research or an earlier answer was about writes that reference in references like any other pointing words, named exactly as written in RECENT TURNS when no LEDGER entry is that one.`;

if (TURN_READER_V103.template.split(V103_MAP_IS_A_QUESTION).length !== 2) {
  throw new Error(
    "TURN_READER v104 follows v103's MAP IS A QUESTION sentence, which changed or repeats",
  );
}

export const TURN_READER_V104: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV104Result
> = {
  ...TURN_READER_V103,
  version: 104,
  status: "ACTIVE",
  changeDescription:
    "Audit 2026-11-13 items 13 and 14 (owner C10): v103 plus one FRESH AND FOLLOW-UP paragraph -- wantsFresh (true: newer information, an update, or to check again, by meaning in any language; false: no newer information wanted; null: no information asked) bypasses the read cache and a research follow-up's reuse of what was read; a follow-up's subject is written in references (named when no LEDGER entry fits), which code takes as the follow-up's subject. The word lists remain only the no-reading fallback. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V104_SCHEMA_VERSION,
    schema: TurnReaderV104ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V103.template.replace(
    V103_MAP_IS_A_QUESTION,
    `${V103_MAP_IS_A_QUESTION}\n${V104_FRESH_AND_FOLLOW_UP}`,
  ),
};
