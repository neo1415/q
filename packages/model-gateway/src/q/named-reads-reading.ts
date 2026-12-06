import type { AuthorisedFact } from "@capital-q/q-core";
import type {
  QAnswerRequest,
  QConversationMessage,
} from "@capital-q/q-runtime";

import { heardNames } from "./answer-lines.js";
import { boundCompaniesOf } from "./bound-companies.js";
import {
  companyNameCandidates,
  followsReplyAboutACompany,
  lowercaseNameCandidates,
  nameKey,
} from "./named-company-fact.js";
import {
  asksReasonForPlace,
  companyCardNamesInConversation,
} from "./shown-list-explanation.js";
import { capitalQSubjectOf, sameCompanyName } from "./subject-reading.js";
import { companyCardNamesOfLastQ } from "./turn-notes.js";

/**
 * Audit 2026-11-13 item 9: which companies a turn is about comes from its
 * reading -- `namedOther`, `compare.names`, the names its references bound
 * (`referenceReading`), the records bound in `retrievalFocus`, and Capital
 * Q as the company (v100) -- never from capital letters and stop words.
 *
 * `companyNameCandidates` and `lowercaseNameCandidates` stay ONLY as search
 * terms for prewarming: a company they find is read through the same
 * authorised, memoised reads (search_companies, get_company, its figures
 * and deck; read-cache.ts), so the model's own call for it is instant. That
 * is latency, never a decision: what those reads found reaches the answer
 * only when the turn was not read at all (`turnKind` absent: FAKE mode, an
 * unread turn), or when the reading means the same company. The prepare is
 * warmed before the turn is read, so its reads are kept apart
 * (`WordNamedRead`) and the answer, which holds the reading, keeps or drops
 * them (`withNamedByReading`). A speculative answer carries a default
 * reading that names nothing; `speculationMisfit` rejects it whenever the
 * final reading means companies it did not.
 */
export type NamesReading = Pick<
  QAnswerRequest,
  | "turnKind"
  | "namedOther"
  | "compare"
  | "referenceReading"
  | "retrievalFocus"
  | "capitalQAsked"
  | "questionKind"
>;

/** The names the reading heard the turn mean; null when it was not read. */
export function namesOfReading(
  reading: NamesReading,
): readonly string[] | null {
  if (reading.turnKind === undefined) return null;
  const names = [
    ...(reading.namedOther == null ? [] : [reading.namedOther.name]),
    ...(reading.compare?.names ?? []),
    ...(reading.referenceReading?.names ?? []),
    ...(capitalQSubjectOf(reading) === "COMPANY" ? ["Capital Q"] : []),
  ];
  return names.filter(
    (name, index) =>
      names.findIndex((other) => nameKey(other) === nameKey(name)) === index,
  );
}

/** Whether the turn names a company: the reading's; words only unread. */
export function turnNamesACompany(
  reading: NamesReading,
  text: string,
): boolean {
  const names = namesOfReading(reading);
  if (names !== null) {
    return (
      names.length > 0 || boundCompaniesOf(reading.retrievalFocus).length > 0
    );
  }
  return companyNameCandidates(text, 2, heardNames(reading)).length > 0;
}

/**
 * The words' company-name candidates: search terms to prewarm, nothing
 * more (see the module note). Capitalised names first; lowercase phrases
 * after "with", "about"... only when the turn does not follow Q's reply
 * about a company.
 */
export function prewarmNameCandidates(
  text: string,
  earlier: readonly QConversationMessage[],
  max: number,
  heard: readonly string[],
): string[] {
  return [
    ...companyNameCandidates(text, max, heard),
    ...(followsReplyAboutACompany(earlier)
      ? []
      : lowercaseNameCandidates(text)),
  ];
}

/** A company read only because the words' candidates named it. */
export type WordNamedRead = {
  /** The candidate searched, as the words had it. */
  readonly said: string;
  /** The record's canonical name, when it was read. */
  readonly name: string | null;
  readonly companyId: string;
  /** Every fact read for it this turn (profile, figures, deck, fit...). */
  readonly facts: AuthorisedFact[];
};

/** Whether the reading means the company a word candidate found. */
export function namedReadMeant(
  reading: NamesReading,
  read: Pick<WordNamedRead, "said" | "name" | "companyId">,
): boolean {
  const names = namesOfReading(reading);
  // Not read: the words decide, as before.
  if (names === null) return true;
  const id = read.companyId.toLowerCase();
  if (
    boundCompaniesOf(reading.retrievalFocus).some(
      (bound) => bound.toLowerCase() === id,
    )
  ) {
    return true;
  }
  return names.some(
    (name) =>
      sameCompanyName(name, read.said) ||
      (read.name !== null && sameCompanyName(name, read.name)),
  );
}

/**
 * The wide reads as this turn's reading keeps them: the facts of a company
 * read for a word candidate join the named companies only when the reading
 * means it (or the turn was not read). Others were a prewarm and nothing
 * else: their reads stay in the read cache, never in the answer.
 */
export function withNamedByReading<
  W extends {
    readonly namedCompanies: readonly AuthorisedFact[];
    readonly namedByWords?: readonly WordNamedRead[] | undefined;
  },
>(wide: W, reading: NamesReading): W {
  const groups = wide.namedByWords ?? [];
  if (groups.length === 0) return wide;
  return {
    ...wide,
    namedCompanies: [
      ...wide.namedCompanies,
      ...groups
        .filter((group) => namedReadMeant(reading, group))
        .flatMap((group) => group.facts),
    ],
    namedByWords: [],
  };
}

/**
 * S3 warm-up (latency only): whether a turn's wide reads start while the
 * turn is still being read. The candidates are search terms; the reads are
 * authorised and memoised, and what they find is kept or dropped by the
 * reading (withNamedByReading). Right after Q showed company cards, a turn
 * naming nothing beyond them waits for the reading (a card follow-up may
 * need no wide reads).
 */
export function warmsWideReads(
  prepared: {
    readonly latest: { readonly content: string };
    readonly earlier: readonly QConversationMessage[];
  },
  reading: NamesReading,
  screenFocused: boolean,
): boolean {
  // Live re-check of cb28c00e5 (turn D): a why about a card of an earlier
  // list is a card follow-up too: every card Q showed here.
  const cardNames = asksReasonForPlace(prepared.latest.content)
    ? new Set(companyCardNamesInConversation(prepared.earlier).map(nameKey))
    : companyCardNamesOfLastQ(prepared.earlier);
  const candidates = prewarmNameCandidates(
    prepared.latest.content,
    prepared.earlier,
    2,
    heardNames(reading),
  ).filter((name) => !cardNames.has(nameKey(name)));
  if (cardNames.size > 0 && candidates.length === 0) return false;
  return candidates.length > 0 || screenFocused;
}
