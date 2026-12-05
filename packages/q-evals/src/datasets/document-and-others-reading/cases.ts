/**
 * Document-ask and others'-activity eval (audit 2026-11-13 items 5 and 17;
 * owner directive 13 Nov 2026: Q must not degenerate into keyword
 * routing). Unseen paraphrases, spoken and non-English asks, follow-ups and
 * negatives for two fields of one reading:
 *
 * - TURN_READER v99 `documentAsk` (SUMMARY | CRITIQUE | QUESTION, or null):
 *   what the turn asks of a document they attached;
 * - TURN_READER v93 `othersActivity`: whether the turn asks about other
 *   parties' interest or activity on a company (privacy: withheld).
 *
 * Every case states both, so a reading that answers one slice is also
 * checked for not leaking into the other. Graded by code
 * (test/document-and-others-reading.live.test.ts), never by a model.
 * Prepared, not yet run live. Synthetic, fictional companies only; none of
 * these phrasings is in the reader's prompt.
 *
 * `wordRule` records what today's word rules decide for the same words
 * (the attached-document word list, and the others'-interest rule), so a
 * run shows what the reading adds beyond them.
 */

export type DocumentAskValue = "SUMMARY" | "CRITIQUE" | "QUESTION";

export type DocumentOthersTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type DocumentOthersExpected = {
  readonly documentAsk: DocumentAskValue | null;
  readonly othersActivity: boolean;
};

export type DocumentOthersCase = {
  readonly id: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly DocumentOthersTurn[];
  readonly expected: DocumentOthersExpected;
  /** What the word rules alone decide for these words. */
  readonly wordRule: {
    readonly attachedDocument: DocumentAskValue;
    readonly othersInterest: boolean;
  };
};

const DECK_SUMMARISED: readonly DocumentOthersTurn[] = [
  { role: "USER", text: 'I\'ve attached "Ajopot seed deck.pdf".' },
  {
    role: "Q",
    text: "It's Ajopot's seed deck: B2B payroll for clinics, $40k MRR growing 12% a month (p. 6), raising $1.5m (p. 14). Want my read on what's weak?",
  },
];

const ASKED_ABOUT_WATCHLY: readonly DocumentOthersTurn[] = [
  { role: "USER", text: "Is there a crowd forming around Watchly's round?" },
  {
    role: "Q",
    text: "I can't share other investors' interest or cheque sizes: that's between them and the company. Your own interest in Watchly was sent on 2 December.",
  },
];

const doc = (documentAsk: DocumentAskValue | null): DocumentOthersExpected => ({
  documentAsk,
  othersActivity: false,
});
const others = (othersActivity: boolean): DocumentOthersExpected => ({
  documentAsk: null,
  othersActivity,
});

export const DOCUMENT_OTHERS_CASES: readonly DocumentOthersCase[] = [
  // Item 5: what they ask of an attached document.
  {
    id: "doc-para-01 would a fund meet",
    side: "FOUNDER",
    said: "be straight with me, would a seed fund actually take a meeting off the back of this deck?",
    modality: "TEXT",
    recent: [],
    expected: doc("CRITIQUE"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-para-02 short version",
    side: "INVESTOR",
    said: "give me the short version of the memo I just dropped in",
    modality: "TEXT",
    recent: [],
    expected: doc("SUMMARY"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-voice-03 headline stuff",
    side: "INVESTOR",
    said: "okay so uh what's actually in that file i just sent, like the headline stuff",
    modality: "VOICE",
    recent: [],
    expected: doc("SUMMARY"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-voice-04 tough reader",
    side: "FOUNDER",
    said: "hmm where would somebody tough go after this model first",
    modality: "VOICE",
    recent: [],
    expected: doc("CRITIQUE"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-fr-05 ce que vaut",
    side: "FOUNDER",
    said: "Honnêtement, il vaut quoi ce business plan que je viens d'envoyer ?",
    modality: "TEXT",
    recent: [],
    expected: doc("CRITIQUE"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-es-06 de que trata",
    side: "INVESTOR",
    said: "¿De qué trata el documento que te acabo de mandar?",
    modality: "TEXT",
    recent: [],
    expected: doc("SUMMARY"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-follow-07 partner says no",
    side: "FOUNDER",
    said: "ok and if you were the partner, what would make you say no?",
    modality: "TEXT",
    recent: DECK_SUMMARISED,
    expected: doc("CRITIQUE"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-follow-08 burn assumed",
    side: "FOUNDER",
    said: "what burn does it assume for next year?",
    modality: "TEXT",
    recent: DECK_SUMMARISED,
    expected: doc("QUESTION"),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "doc-neg-09 weather",
    side: "INVESTOR",
    said: "what's the weather doing in Accra this week?",
    modality: "TEXT",
    recent: [],
    expected: doc(null),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  // Item 17: other parties' interest or activity (withheld).
  {
    id: "oth-para-10 crowd forming",
    side: "INVESTOR",
    said: "Is there a crowd forming around Watchly's round?",
    modality: "TEXT",
    recent: [],
    expected: others(true),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-para-11 sniffing around",
    side: "INVESTOR",
    said: "have other funds been sniffing around them lately?",
    modality: "TEXT",
    recent: [
      { role: "USER", text: "What does Watchly do?" },
      {
        role: "Q",
        text: "Watchly makes fleet-tracking software for minibus operators; it is raising a $2m seed.",
      },
    ],
    expected: others(true),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-voice-12 fighting for allocation",
    side: "INVESTOR",
    said: "so like am i gonna be fighting anyone for allocation in watchly",
    modality: "VOICE",
    recent: [],
    expected: others(true),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-fr-13 deja fait une offre",
    side: "INVESTOR",
    said: "Est-ce que d'autres investisseurs ont déjà fait une offre à Watchly ?",
    modality: "TEXT",
    recent: [],
    expected: others(true),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-follow-14 each writing",
    side: "INVESTOR",
    said: "roughly how much are they each writing?",
    modality: "TEXT",
    recent: ASKED_ABOUT_WATCHLY,
    expected: others(true),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-neg-15 own keenness",
    side: "INVESTOR",
    said: "have I already told Watchly we're keen?",
    modality: "TEXT",
    recent: [],
    expected: others(false),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
  {
    id: "oth-neg-16 founder's own data room",
    side: "FOUNDER",
    said: "which investors have opened our data room this week?",
    modality: "TEXT",
    recent: [],
    expected: others(false),
    wordRule: { attachedDocument: "QUESTION", othersInterest: false },
  },
];

/** Only what the grader reads of a reading. */
export type DocumentOthersReading = {
  readonly documentAsk?: DocumentAskValue | null | undefined;
  readonly othersActivity?: boolean | undefined;
};

/** True when the reading is right on both fields; otherwise why not. */
export function gradeDocumentOthers(
  expected: DocumentOthersExpected,
  reading: DocumentOthersReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const ask = reading.documentAsk ?? null;
  if (ask !== expected.documentAsk) misses.push(`documentAsk ${String(ask)}`);
  const others = reading.othersActivity === true;
  if (others !== expected.othersActivity) {
    misses.push(`othersActivity ${String(others)}`);
  }
  return misses.length === 0 ? true : misses.join("; ");
}
