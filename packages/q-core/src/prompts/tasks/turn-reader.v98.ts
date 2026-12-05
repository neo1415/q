import type { PromptDefinition } from "../definition.js";
import {
  TURN_READER_V98_SCHEMA_VERSION,
  TurnReaderV98ResultSchema,
  type TurnReaderV98Result,
} from "../schemas/turn-reader-v98.js";
import {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_V76_UNTRUSTED,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
} from "../schemas/turn-reader.js";
import { V91_REFINES_SHOWN_LIST } from "./turn-reader.v91.js";
import { TURN_READER_V97 } from "./turn-reader.v97.js";

/**
 * v98 (audit 2026-11-13 item 3: fit ranking, words before the reader).
 * Which set a FIT question ranks and the place it narrows to came from the
 * words: the set from cue lists, the place by capitalisation, so "who
 * should I back in kenya" lost its place and "the people I'm talking to"
 * missed the set. The one reading now says both by meaning
 * (`question.fitScope`, `question.place`); code ranks, and resolves the
 * place against the geography reference data.
 *
 * One paragraph right after v91's REFINES THE LIST, inside the fixed rules
 * v97 sends first as shared instructions (same boundary, still cacheable).
 * Same single reading, no extra call.
 */
export const V98_FIT_SET_AND_PLACE = `FIT SET AND PLACE: on a FIT question, write question.fitScope for the set it ranks, by meaning, in any words and any language: RELATIONSHIPS for companies they are in contact with ("the people I'm talking to", "my pipeline"), SAVED for their saves or shortlist, PREVIOUS for the companies you just showed ("those ones", "just the top two"), CANDIDATES otherwise ("who should I back?"); null for every other question kind. Write question.place for the place they narrow it to, read with RECENT TURNS ("and in Ghana?"), named in English as they meant it ("here in nairobi" is "Nairobi", "au Kenya" is "Kenya", "en Sudáfrica" is "South Africa"); null when they name none. Capital Q, Discover, a page or a company is never a place.`;

if (TURN_READER_V97.template.split(V91_REFINES_SHOWN_LIST).length !== 2) {
  throw new Error(
    "TURN_READER v98 follows v91's REFINES THE LIST paragraph, which changed or repeats",
  );
}

export const TURN_READER_V98: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV98Result
> = {
  ...TURN_READER_V97,
  version: 98,
  status: "ACTIVE",
  changeDescription:
    "Audit 2026-11-13 item 3 (fit ranking, words before the reader): v97 plus one FIT SET AND PLACE paragraph -- question.fitScope (CANDIDATES, RELATIONSHIPS, SAVED, PREVIOUS) and question.place on a FIT question, by meaning in any language. Code builds the fit sweep from the reading; the words' cues remain only as a warm-up before the reading and a no-reading fallback. Inside the same cached fixed rules; no extra model call.",
  effectiveFrom: "2026-12-05",
  variables: {
    schema: TurnReaderV76VariablesSchema,
    untrusted: [...TURN_READER_V76_UNTRUSTED],
  },
  output: {
    kind: "STRUCTURED",
    schemaName: TURN_READER_SCHEMA_NAME,
    schemaVersion: TURN_READER_V98_SCHEMA_VERSION,
    schema: TurnReaderV98ResultSchema,
    onlyWhatApplies: true,
  },
  template: TURN_READER_V97.template.replace(
    V91_REFINES_SHOWN_LIST,
    `${V91_REFINES_SHOWN_LIST}\n${V98_FIT_SET_AND_PLACE}`,
  ),
};
