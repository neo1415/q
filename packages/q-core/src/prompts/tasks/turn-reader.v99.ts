import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V99_SCHEMA_VERSION,
  TurnReaderV99ResultSchema,
  type TurnReaderV99Result,
} from "../schemas/turn-reader-v99.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import { TURN_READER_V98, V98_FIT_SET_AND_PLACE } from "./turn-reader.v98.js";

// The package index re-exports this module only: it is a baselined long
// file that may not grow (debt guard), so the schema travels with it.
export * from "../schemas/turn-reader-v99.js";

/**
 * v99 (audit 2026-11-13 item 5: attached document, summary vs critique by
 * words). What a turn asks of a document they attached -- what it says, a
 * judgement of it, or one thing in it -- came from a word list, so a
 * judgement asked for without its words got a summary, and a summary asked
 * for in other words could be read as a question. The one reading now says
 * it by meaning (`documentAsk`); code still decides whether a document was
 * attached and which, and keeps the words only when there is no reading.
 *
 * One paragraph right after v98's FIT SET AND PLACE, inside the fixed rules
 * v97 sends first as shared instructions (same boundary, still cacheable).
 * Same single reading, no extra call.
 */
export const V99_DOCUMENT_ASK = `DOCUMENT ASK: when the turn is about a document, file, deck or model they attached or shared -- "this", "it" or "the file" can mean one they have just attached -- write documentAsk for what they want from it, by meaning, in any words and any language, spoken or typed, read with RECENT TURNS: SUMMARY for what it is and what it says (its gist, its main points, a walk through it, or a bare hand-over with no ask of its own); CRITIQUE for a judgement of it (how good, strong, convincing or ready it is, what is weak, risky or missing, what a reader would push back on, how to improve it); QUESTION for one particular thing in it (a figure, a name, a date, what it says on one topic). A follow-up about the same document is read for what this turn asks ("and where is it weakest?" is CRITIQUE). null when the turn asks nothing of a document.`;

if (TURN_READER_V98.template.split(V98_FIT_SET_AND_PLACE).length !== 2) {
  throw new Error(
    "TURN_READER v99 follows v98's FIT SET AND PLACE paragraph, which changed or repeats",
  );
}

export const TURN_READER_V99: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV99Result
> = {
  ...TURN_READER_V98,
  version: 99,
  status: "ACTIVE",
  changeDescription:
    "Audit 2026-11-13 item 5 (attached document, summary vs critique by words): v98 plus one DOCUMENT ASK paragraph -- documentAsk (SUMMARY, CRITIQUE, QUESTION, or null) on a turn about a document they attached, by meaning in any language and across follow-ups. Code picks the attached-document note from the reading; the word list remains only the no-reading fallback. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V99_SCHEMA_VERSION,
    schema: TurnReaderV99ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V98.template.replace(
    V98_FIT_SET_AND_PLACE,
    `${V98_FIT_SET_AND_PLACE}\n${V99_DOCUMENT_ASK}`,
  ),
};
