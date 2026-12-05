import type { QConversationMessage } from "@capital-q/q-runtime";

import { wantsFreshOf } from "./read-cache.js";

const words = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();

/**
 * English pointing words: the no-reading fallback only (audit 2026-11-13
 * item 14). A turn that was read points back when its `references` say so
 * (FollowUpReading), in any words and any language.
 */
const PRONOUN =
  /\b(?:they|them|their|theirs|those|it|its|that company|that business)\b/iu;

/**
 * What the turn reading said about this turn, for a follow-up (audit
 * 2026-11-13 items 13, 14; QAnswerRequest.referenceReading). Absent: the
 * turn was not read, and the words decide.
 */
export type FollowUpReading = {
  /** The reading read pointing words (TURN_READER v77 `references`). */
  readonly pointsBack: boolean;
  /** The names its references bound, checked against the ledger by code. */
  readonly names: readonly string[];
};

/**
 * The subject the reading's references bound for a follow-up. Several
 * distinct names: no single subject (MANY). One name: that subject, which
 * may be searched only when it really is in this conversation's words
 * (CQ-Q-RESEARCH-001 section 9: a public search carries nothing else).
 */
function readingSubject(
  reading: FollowUpReading,
  history: readonly QConversationMessage[],
): { readonly name: string; readonly said: boolean } | "MANY" | null {
  const names = reading.names.filter(
    (name, index, all) =>
      words(name).length > 0 &&
      all.findIndex((other) => words(other) === words(name)) === index,
  );
  if (names.length > 1) return "MANY";
  const name = names[0];
  if (name === undefined) return null;
  const said = history.map((message) => message.content);
  return { name, said: namedInTheirWords(name, said) };
}

/** The company on screen (the conversation's subject), as the plan admits it. */
export type SelectedCompany = {
  readonly companyId: string;
  /** Its canonical name when read this turn; null when unknown. */
  readonly name: string | null;
  /** The person's own company (a founder on their own record). */
  readonly own: boolean;
};

type Turn = {
  readonly asked: QConversationMessage;
  readonly answer: QConversationMessage;
};

/** The immediately preceding exchange, when it is one run's ask and answer. */
function lastTurn(history: readonly QConversationMessage[]): Turn | null {
  const answer = history.at(-1);
  if (answer?.role !== "Q") return null;
  const asked = history.at(-2);
  if (asked?.role !== "USER" || asked.runId !== answer.runId) return null;
  return { asked, answer };
}

/**
 * The one public target the person named in that turn and its answer
 * actually sourced. A page title supplies no new authority: it must quote
 * the person's exact words; two candidates are ambiguous.
 */
function namedTarget(turn: Turn): string | null {
  const userWords = ` ${words(turn.asked.content)} `;
  const candidates = new Map<string, string>();
  for (const block of turn.answer.blocks ?? []) {
    if (block.kind !== "PUBLIC_SOURCE" || block.title === null) continue;
    // Common source-title suffixes are presentation, never target identity.
    const title = block.title.split(/\s*[|:]\s*/u)[0]?.trim() ?? "";
    const key = words(title);
    if (title.length < 3 || title.length > 120 || key.split(" ").length < 2)
      continue;
    if (userWords.includes(` ${key} `)) candidates.set(key, title);
  }
  if (candidates.size !== 1) return null;
  return candidates.values().next().value ?? null;
}

/** That turn was about this company: Q referenced it, or the person named it. */
function turnIsAbout(turn: Turn | null, company: SelectedCompany): boolean {
  if (turn === null) return false;
  const referenced = (turn.answer.blocks ?? []).some(
    (block) =>
      block.kind === "COMPANY_REFERENCE" &&
      block.companyId === company.companyId,
  );
  if (referenced) return true;
  if (company.name === null) return false;
  const key = words(company.name);
  return (
    key.length > 0 && ` ${words(turn.asked.content)} `.includes(` ${key} `)
  );
}

/**
 * Who "they" is in a public-research follow-up (lead decision 2026-10-15):
 *
 * 1. When the person's last turn named a different public company (sourced
 *    by its answer, see namedTarget), "they" is that company -- even with
 *    another company selected. Research is GENERAL: nothing attaches to
 *    the selected company or its Evidence.
 * 2. Otherwise "they" is the selected company: null, the ordinary path,
 *    which researches the conversation's subject.
 * 3. Never their own company unless it is the subject of the last turn: a
 *    founder on their own record whose last turn was not about it gets
 *    GENERAL research on their words, attributed to no one.
 *
 * A turn the reader read as naming someone else, or a turn that does not
 * point back, is the ordinary path's.
 *
 * Audit 2026-11-13 item 14: with a reading, whether the turn points back
 * and whom it means come from the reading's references (`reading`): the
 * one name they bound that is in the conversation's words, else the
 * public target of the last turn as above. Several names: no follow-up
 * subject is chosen. The pronoun list decides only when the turn was not
 * read.
 */
export function publicResearchFollowUp(input: {
  readonly history: readonly QConversationMessage[];
  readonly question: string;
  readonly aboutNamedOther: boolean;
  readonly selected: SelectedCompany | null;
  readonly reading?: FollowUpReading | undefined;
}): {
  readonly query: string;
  readonly entityName?: string;
  readonly target: "GENERAL";
} | null {
  const reading = input.reading;
  const pointsBack =
    reading === undefined ? PRONOUN.test(input.question) : reading.pointsBack;
  if (input.aboutNamedOther || !pointsBack) return null;
  const question = input.question.trim();
  const turn = lastTurn(input.history);
  const bound =
    reading === undefined ? null : readingSubject(reading, input.history);
  if (bound === "MANY") return null;
  const selected = input.selected;
  const isSelected = (name: string | null) =>
    name !== null &&
    selected !== null &&
    selected.name !== null &&
    words(selected.name) === words(name);
  // The record on screen, bound by the reading: the ordinary path.
  if (bound !== null && isSelected(bound.name)) return null;
  const named =
    bound !== null && bound.said
      ? bound.name
      : turn === null
        ? null
        : namedTarget(turn);
  const sameAsSelected = isSelected(named);
  if (named !== null && !sameAsSelected) {
    // Keep the comparative purpose only when the person actually asked it.
    const competitors =
      turn !== null && /\bcompetitors\b/iu.test(turn.asked.content)
        ? "competitors "
        : "";
    return {
      target: "GENERAL",
      entityName: named,
      query: `${named} ${competitors}${question}`.slice(0, 200),
    };
  }
  if (selected !== null && selected.own && !turnIsAbout(turn, selected)) {
    return { target: "GENERAL", query: question.slice(0, 200) };
  }
  return null;
}

/**
 * A follow-up straight after an answer drawn from public sources, answered
 * from what this person already read rather than by a fresh search started
 * ahead of the model (owner 2026-10-23). Investigation milestone (12 Nov):
 * not only a pronoun question ("what did those sources say about their
 * funding?") -- "what are the biggest risks?" and "how does that compare
 * with what the founder told us?" lost the earlier research the same way.
 * A question that names no one new, or names only whom that research was
 * about, follows up; one that asks for newer information searches again.
 * The model keeps the research tool either way.
 *
 * Audit 2026-11-13 item 14: with a reading, "newer information" is the
 * reading's `wantsFresh` and whom the turn means includes the names its
 * references bound; the words decide only when the turn was not read.
 */
export function followsUpPublicSources(input: {
  readonly history: readonly QConversationMessage[];
  readonly question: string;
  readonly aboutNamedOther: boolean;
  /** Whom the conversation's recent research was about (entityName). */
  readonly researchedNames?: readonly string[] | undefined;
  /**
   * Whom the turn reader read this turn as about, when someone not theirs
   * (live 12 Nov: "what are the biggest risks for an investor here?" was
   * read as about Paystack, so the words alone never matched).
   */
  readonly namedEntity?: string | null | undefined;
  /** v104 `wantsFresh` when the turn was read; absent: the words decide. */
  readonly wantsFresh?: boolean | undefined;
  readonly reading?: FollowUpReading | undefined;
}): boolean {
  const turn = lastTurn(input.history);
  if (
    turn === null ||
    !(turn.answer.blocks ?? []).some((block) => block.kind === "PUBLIC_SOURCE")
  ) {
    return false;
  }
  if (wantsFreshOf(input.wantsFresh, input.question)) return false;
  if (!input.aboutNamedOther) return true;
  const said = ` ${words(input.question)} `;
  const entity = words(input.namedEntity ?? "");
  const pointed = (input.reading?.names ?? []).map(words);
  return (input.researchedNames ?? []).some((name) => {
    const named = words(name);
    return (
      named.length > 0 &&
      (said.includes(` ${named} `) ||
        entity === named ||
        pointed.includes(named))
    );
  });
}

/**
 * Whether every word of a name was said in this conversation, by the person
 * or by Q to them. A public search may carry only those words or an
 * authorised public identity (CQ-Q-RESEARCH-001 §9), so a name the reader
 * gave that nobody said is never looked up; one they pointed at ("the top
 * one", after Q's list) is.
 */
export function namedInTheirWords(
  name: string,
  theirWords: readonly string[],
): boolean {
  const tokens = (text: string) =>
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length > 0);
  const said = new Set(theirWords.flatMap(tokens));
  const wanted = tokens(name);
  return wanted.length > 0 && wanted.every((token) => said.has(token));
}
