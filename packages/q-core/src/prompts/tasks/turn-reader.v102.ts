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
import { TURN_READER_V101, V101_MAP_AND_PIPELINE } from "./turn-reader.v101.js";

// The package index re-exports this module only (in place of v101's line):
// the index is a baselined long file that may not grow (debt guard), so
// v102's schema and v101's module (with v100's and v99's) travel with it.
export * from "../schemas/turn-reader-v102.js";
export * from "./turn-reader.v101.js";

/**
 * v102 (live 2026-12-05, production 094fd8878): a question about inviting
 * a colleague was answered "I can't". The reading now says, by meaning,
 * when the turn is about inviting someone to their own team
 * (`productHelp`), and code answers from the product's own fact: the
 * steps on Settings → Team with the page offered, or, for an owner or
 * admin who gave an address, an invitation prepared for their approval.
 *
 * One paragraph right after v101's MAP AND PIPELINE, inside the fixed rules
 * v97 sends first as shared instructions (same boundary, still cacheable).
 * Same single reading, no extra call.
 */
export const V102_PRODUCT_HELP = `PRODUCT HELP: write productHelp with topic TEAM_INVITE when the turn is about bringing a person onto their own company or firm on Capital Q -- how to do it, where it is done, whether they can, or asking you to do it -- by meaning, in any words and any language, spoken or typed, read with RECENT TURNS, a follow-up included, even when they never use a word for inviting (adding a co-founder, getting a colleague access, having a partner join their workspace). invitee is null when they gave no email address; otherwise emails are the address(es) exactly as they said them, never guessed or completed, and role is MEMBER or ADMIN when they named one of those, OTHER when they named any other role or title, and null when they named none. productHelp is null for inviting someone to a meeting or call, to apply through a gate, to a data room or document, to a round or a chat, for inviting companies or investors, for what a team or a role means in general, for another company's team, and for every other turn.`;

if (TURN_READER_V101.template.split(V101_MAP_AND_PIPELINE).length !== 2) {
  throw new Error(
    "TURN_READER v102 follows v101's MAP AND PIPELINE paragraph, which changed or repeats",
  );
}

export const TURN_READER_V102: PromptDefinition<
  TurnReaderV76Variables,
  TurnReaderV102Result
> = {
  ...TURN_READER_V101,
  version: 102,
  status: "ACTIVE",
  changeDescription:
    "Live 2026-12-05 (inviting a colleague answered \"I can't\"): v101 plus one PRODUCT HELP paragraph -- productHelp { topic TEAM_INVITE, invitee { emails as said, role MEMBER, ADMIN, OTHER or null } or null } or null, by meaning in any language and across follow-ups; null for meeting, gate, data-room, round or chat invitations and definitions. Code answers from the product's own team-invitation fact; the word check remains only the no-reading fallback. Inside the same cached fixed rules; no extra model call.",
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
  template: TURN_READER_V101.template.replace(
    V101_MAP_AND_PIPELINE,
    `${V101_MAP_AND_PIPELINE}\n${V102_PRODUCT_HELP}`,
  ),
};
