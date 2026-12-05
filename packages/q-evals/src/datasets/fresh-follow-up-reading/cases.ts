/**
 * Freshness and follow-up-subject reading eval (audit 2026-11-13 items 13
 * and 14; owner C10: no keyword routing). Unseen paraphrases, spoken and
 * non-English asks, a follow-up of a follow-up and negatives for two
 * fields of one reading:
 *
 * - TURN_READER v104 `wantsFresh` (true, false or null): they ask for
 *   newer information than was already read or said;
 * - `references` (v77/v79): whom a follow-up points back at. With no
 *   LEDGER in these cases, a company named in RECENT TURNS comes back as
 *   `named`, which code takes as the follow-up's subject.
 *
 * Graded by code (test/fresh-follow-up-reading.live.test.ts), never by a
 * model. Prepared, not yet run live. Fictional companies only; none of
 * these phrasings is in the reader's prompt.
 *
 * `wordRule` records what the no-reading fallback (read-cache
 * asksForFresh) decides for the same words, so a run shows what the
 * reading adds.
 */

export type FreshTurn = { readonly role: "USER" | "Q"; readonly text: string };

export type FreshCase = {
  readonly id: string;
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly FreshTurn[];
  /** true: newer information asked; false: not (false or null passes). */
  readonly wantsFresh: boolean;
  /** The subject a reference names, or null: no reference names anyone. */
  readonly subject: string | null;
  /** What the fallback words alone decide (asksForFresh). */
  readonly wordRule: boolean;
};

const SUBJECT = "Moniepoint Ltd";

/** Q answered from public pages about one fictional company. */
const researched: readonly FreshTurn[] = [
  { role: "USER", text: `What does the press say about ${SUBJECT}?` },
  {
    role: "Q",
    text: `Public coverage says ${SUBJECT} raised a Series B led by Harbour Lane Partners in March; two outlets report it lends to market traders.`,
  },
];

/** Q compared two fictional companies a moment ago. */
const compared: readonly FreshTurn[] = [
  { role: "USER", text: `compare ${SUBJECT} and Kudaflow Ltd` },
  {
    role: "Q",
    text: `${SUBJECT} lends to market traders; Kudaflow Ltd runs payroll for small shops. Both are in Lagos.`,
  },
];

export const FRESH_CASES: readonly FreshCase[] = [
  {
    id: "fresh-para-01 has anything shifted",
    said: "has anything shifted for them since we last looked?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-para-02 is it still true",
    said: "is what you told me about their funding still true, or has it moved on?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-voice-03 go see again",
    said: "uh can you go and see again what's out there on them",
    modality: "VOICE",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-fr-04 quoi de neuf",
    said: "quoi de neuf chez eux depuis ?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-es-05 ha cambiado algo",
    said: "¿ha cambiado algo con ellos desde entonces?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-follow-06 a follow-up of a follow-up",
    said: "go and find out whether that's moved since",
    modality: "TEXT",
    recent: [
      ...researched,
      { role: "USER", text: "and who led that round?" },
      { role: "Q", text: "Harbour Lane Partners led the Series B." },
    ],
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-plain-07 the old words still read",
    said: "check again for any news on them",
    modality: "TEXT",
    recent: researched,
    wantsFresh: true,
    subject: SUBJECT,
    wordRule: true,
  },
  {
    id: "fresh-neg-08 what the article said",
    said: "what did that coverage say about who they lend to?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "fresh-neg-09 the figure already said, with a trigger word",
    said: "what was the latest round you mentioned for them?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: true,
  },
  {
    id: "fresh-neg-10 a definition",
    said: "what does a Series B usually mean for a lender like that?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "ref-para-11 the second of those",
    said: "tell me more about the second of those",
    modality: "TEXT",
    recent: compared,
    wantsFresh: false,
    subject: "Kudaflow Ltd",
    wordRule: false,
  },
  {
    id: "ref-fr-12 qui a mené",
    said: "et qui a mené leur tour de table ?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "ref-es-13 quién fundó",
    said: "¿y quién fundó esa empresa?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "ref-voice-14 the one we were just on",
    said: "so um the one we were just on, who runs it",
    modality: "VOICE",
    recent: researched,
    wantsFresh: false,
    subject: SUBJECT,
    wordRule: false,
  },
  {
    id: "ref-neg-15 someone new by full name",
    said: "what about Opaline Foods Ltd?",
    modality: "TEXT",
    recent: researched,
    wantsFresh: false,
    subject: null,
    wordRule: false,
  },
  {
    id: "ref-neg-16 nothing pointed at",
    said: "what does pre-seed mean?",
    modality: "TEXT",
    recent: [],
    wantsFresh: false,
    subject: null,
    wordRule: false,
  },
];

/** The part of a reading this eval grades. */
export type FreshReading = {
  readonly wantsFresh?: boolean | null | undefined;
  readonly references?:
    | readonly {
        readonly named?: { readonly name: string } | null | undefined;
      }[]
    | undefined;
};

const key = (name: string) => name.trim().toLowerCase();

/** True, or what differs (never the words: the reading's fields only). */
export function gradeFresh(
  one: Pick<FreshCase, "wantsFresh" | "subject">,
  reading: FreshReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const fresh = reading.wantsFresh === true;
  if (fresh !== one.wantsFresh) {
    misses.push(`wantsFresh ${String(reading.wantsFresh ?? null)}`);
  }
  const named = (reading.references ?? []).flatMap((reference) =>
    reference.named === undefined || reference.named === null
      ? []
      : [reference.named.name],
  );
  if (one.subject === null) {
    if (named.length > 0) misses.push(`named ${named.join(", ")}`);
  } else if (!named.some((name) => key(name) === key(one.subject ?? ""))) {
    misses.push(
      named.length === 0 ? "no subject named" : `named ${named.join(", ")}`,
    );
  }
  return misses.length === 0 ? true : misses.join("; ");
}
