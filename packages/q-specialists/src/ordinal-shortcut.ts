import type { QAnswerCardsBlock } from "@capital-q/contracts";
import type { QConversationMessage } from "@capital-q/q-runtime";

import {
  asksToGo,
  ordinalOf,
  selfCorrected,
  shortcutWords,
} from "./page-request.js";

/**
 * Audit 2026-11-13 item 1 (owner C10, 5 Dec 2026): the two ordinal
 * shortcuts that act before the turn reader -- "what was the second one?"
 * (its name, said by code) and "open the second one" (its page) -- are a
 * closed set, kept for latency only, under the same discipline as
 * `pageShortcutOf` and `tabShortcutOf`:
 *
 *   - one sentence of SHORTCUT_MAX_CHARS (60) or less, not taken back
 *     (`shortcutWords`);
 *   - a bare ordinal: the place, at most the kind of card it is ("one",
 *     "card", "company", "startup", "investor"), and no other words that
 *     name a subject, a list or a page ("the second investor in my
 *     pipeline", "the third one's deck", "tell me about the second one"
 *     are not it);
 *   - over the cards Q itself showed in its previous answer, and only
 *     there: no older answer, no conversation focus.
 *
 * A place in a list on their own page (`pageOrdinalShortcut`) is the
 * screen's, like a tab of the record on screen: one short sentence.
 *
 * Anything else -- longer, a second sentence, a correction, a demonstrative
 * ("open that one") or a place in another list -- is the reading's
 * (`fromShown`, `reference`), which binds by meaning. This file only reads
 * the words and Q's own previous cards; whatever it lands on is opened
 * through the same authorised page read as a click.
 */

const PLACES: Readonly<Record<string, number>> = {
  first: 1,
  "1st": 1,
  second: 2,
  "2nd": 2,
  third: 3,
  "3rd": 3,
  fourth: 4,
  "4th": 4,
  fifth: 5,
  "5th": 5,
  sixth: 6,
  "6th": 6,
  seventh: 7,
  "7th": 7,
  eighth: 8,
  "8th": 8,
  ninth: 9,
  "9th": 9,
  tenth: 10,
  "10th": 10,
  last: -1,
};

const PLACE = `(${Object.keys(PLACES).join("|")})`;
/** The kind of card the place counts in: never a subject of its own. */
const CARD = `(?:\\s+(?:one|card|company|startup|investor))?`;
const POLITE = `(?:(?:please|can\\s+you|could\\s+you)\\s+)?`;

const RECALL = new RegExp(
  [
    `^(?:what|which|who)(?:'s|\\s+(?:was|is))\\s+the\\s+${PLACE}${CARD}(?:\\s+again)?$`,
    `^${POLITE}remind\\s+me\\s+(?:what|which|who)\\s+the\\s+${PLACE}${CARD}\\s+(?:was|is)(?:\\s+again)?$`,
  ].join("|"),
  "iu",
);

const OPEN = new RegExp(
  `^${POLITE}(?:open(?:\\s+up)?|show\\s+me|take\\s+me\\s+to|go\\s+to|pull\\s+up|bring\\s+up)\\s+the\\s+${PLACE}${CARD}(?:\\s+please)?$`,
  "iu",
);

export type OrdinalShortcut = {
  /** RECALL: its name, asked back. OPEN: its page. */
  readonly act: "RECALL" | "OPEN";
  /** 1-based; -1 is the last. */
  readonly position: number;
};

/** The closed-set ordinal the words make; null: the turn is read. */
export function ordinalShortcutOf(text: string): OrdinalShortcut | null {
  const plain = text.replace(/[’]/gu, "'").trim();
  // A correction ("not that one, the second one") is more than a place.
  if (selfCorrected(plain) !== plain) return null;
  const said = shortcutWords(plain);
  if (said === null) return null;
  const words = said.replace(/[\s,]+$/u, "");
  const recalled = RECALL.exec(words);
  const opened = recalled === null ? OPEN.exec(words) : null;
  const match = recalled ?? opened;
  if (match === null) return null;
  const place = (match[1] ?? match[2] ?? "").toLowerCase();
  const position = PLACES[place];
  if (position === undefined) return null;
  return { act: recalled === null ? "OPEN" : "RECALL", position };
}

/**
 * The cards Q itself showed in its previous answer (the newest Q turn);
 * null when that answer showed none. An older answer's cards never count.
 */
export function previousAnswerCards(
  history: readonly QConversationMessage[],
): QAnswerCardsBlock["cards"] | null {
  const previous = [...history].reverse().find((one) => one.role === "Q");
  const block = (previous?.blocks ?? []).find(
    (one): one is QAnswerCardsBlock => one.kind === "ANSWER_CARDS",
  );
  return block === undefined || block.cards.length === 0 ? null : block.cards;
}

/** The closed-set ordinal and the card of Q's previous answer it means. */
export function ordinalShortcutCard(
  text: string,
  history: readonly QConversationMessage[],
):
  | (OrdinalShortcut & {
      readonly card: QAnswerCardsBlock["cards"][number];
    })
  | null {
  const ask = ordinalShortcutOf(text);
  if (ask === null) return null;
  const cards = previousAnswerCards(history);
  if (cards === null) return null;
  const card = ask.position === -1 ? cards.at(-1) : cards[ask.position - 1];
  return card === undefined ? null : { ...ask, card };
}

const SAID_PLACE: Readonly<Record<string, string>> = {
  "1": "first",
  "2": "second",
  "3": "third",
  "4": "fourth",
  "5": "fifth",
  "6": "sixth",
  "7": "seventh",
  "8": "eighth",
  "9": "ninth",
  "10": "tenth",
  "-1": "last",
};

/**
 * Owner live 2026-10-17 ("what was the second one?" took 3.3 s behind two
 * classification calls): the name of the card at that place in Q's
 * previous answer, said by code with no model call. Null outside the
 * closed set: the reading answers it (`fromShown`).
 */
export function ordinalRecallShortcut(
  text: string,
  history: readonly QConversationMessage[],
): string | null {
  const hit = ordinalShortcutCard(text, history);
  if (hit?.act !== "RECALL") return null;
  const name = hit.card.name.trim();
  if (name.length === 0) return null;
  return `The ${SAID_PLACE[String(hit.position)] ?? "named"} one was ${name}.`;
}

/**
 * "Open the second one": the closed-set OPEN over Q's previous answer,
 * landing on exactly this record (the binding code already made). False
 * for anything else: the reading opens it (`reference`).
 */
export function opensPreviousCard(
  text: string,
  history: readonly QConversationMessage[],
  id: string,
): boolean {
  const hit = ordinalShortcutCard(text, history);
  const subject = hit?.act === "OPEN" ? hit.card.subject : undefined;
  const cardId =
    subject?.kind === "COMPANY"
      ? subject.companyId
      : subject?.kind === "INVESTOR_ORGANISATION"
        ? subject.investorOrganisationId
        : null;
  return cardId !== null && cardId.toLowerCase() === id.toLowerCase();
}

/**
 * A place in a list on their own page (the manifest the firewall kept:
 * the investors list, the pipeline), opened before the reading as a click
 * would: one short sentence (`shortcutWords`) that asks to go to a place
 * there ("open the second one", "open the first relationship in this
 * pipeline", lane S), or corrects the one just opened ("not that investor,
 * the second one"). Not Q's cards: those are `opensPreviousCard`. Longer
 * turns and questions ("explain the second one") are read.
 */
export function pageOrdinalShortcut(
  text: string,
  correction: boolean,
): boolean {
  if (shortcutWords(text) === null) return false;
  return correction || (ordinalOf(text) !== null && asksToGo(text));
}
