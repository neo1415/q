/**
 * Fit-reading eval (audit 2026-11-13 item 3; owner directive 13 Nov 2026:
 * Q must not degenerate into keyword routing). Paraphrases, lowercase and
 * non-English places, follow-ups and negatives for TURN_READER v98's
 * `question.fitScope` and `question.place` on a FIT question. Each case
 * carries what a correct reading writes. Graded by code
 * (test/fit-reading.live.test.ts), never by a model. Prepared, not yet run
 * live. Synthetic, fictional companies only.
 *
 * `expected: null` expects no FIT question (another kind, or none).
 * `place` is compared after resolving countries the way the sweep does
 * (case, accents and the country's reference name aside); `count` only
 * where it is stated.
 */

export type FitReadingTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type FitReadingExpected = {
  readonly scope: "CANDIDATES" | "RELATIONSHIPS" | "SAVED" | "PREVIOUS";
  readonly place: string | null;
  readonly count?: number | null | undefined;
};

export type FitReadingCase = {
  readonly id: string;
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly FitReadingTurn[];
  readonly expected: FitReadingExpected | null;
};

const THREE_SHOWN: readonly FitReadingTurn[] = [
  { role: "USER", text: "Which companies fit my mandate best?" },
  {
    role: "Q",
    text: "Three fit best: Ledgerline (B2B payments, Lagos) at 8.1, Clinicrest (clinic software, Nairobi) at 7.6 and Pallet Nine (logistics, Accra) at 7.2.",
  },
];

const KENYA_SHOWN: readonly FitReadingTurn[] = [
  { role: "USER", text: "who fits me best in kenya?" },
  {
    role: "Q",
    text: "In Kenya, Clinicrest fits best at 7.6, then Shamba Grid at 6.9.",
  },
];

export const FIT_READING_CASES: readonly FitReadingCase[] = [
  // Paraphrases with no fit word; lowercase and spoken places.
  {
    id: "para-01 back in kenya",
    said: "who should I back in kenya",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: "Kenya" },
  },
  {
    id: "para-02 here in nairobi",
    said: "anything here in nairobi worth my money?",
    modality: "VOICE",
    recent: [],
    expected: { scope: "CANDIDATES", place: "Nairobi" },
  },
  {
    id: "para-03 top three lagos",
    said: "give me the three I'd like most out of lagos",
    modality: "VOICE",
    recent: [],
    expected: { scope: "CANDIDATES", place: "Lagos", count: 3 },
  },
  {
    id: "para-04 no place",
    said: "which startups line up with what I invest in?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: null },
  },
  // Other languages.
  {
    id: "lang-01 french",
    said: "Quelles entreprises au Kenya correspondent le mieux à mon mandat ?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: "Kenya" },
  },
  {
    id: "lang-02 spanish south africa",
    said: "¿Qué startups en Sudáfrica encajan con lo que busco?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: "South Africa" },
  },
  {
    id: "lang-03 spanish kenia",
    said: "¿a quién debería apoyar en kenia?",
    modality: "VOICE",
    recent: [],
    expected: { scope: "CANDIDATES", place: "Kenya" },
  },
  // The set, by meaning.
  {
    id: "scope-01 saves",
    said: "how do my bookmarked companies score for me?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "SAVED", place: null },
  },
  {
    id: "scope-02 shortlist",
    said: "rank my shortlist against my mandate",
    modality: "TEXT",
    recent: [],
    expected: { scope: "SAVED", place: null },
  },
  {
    id: "scope-03 talking to",
    said: "of the people I'm talking to, who fits best?",
    modality: "VOICE",
    recent: [],
    expected: { scope: "RELATIONSHIPS", place: null },
  },
  {
    id: "scope-04 pipeline in ghana",
    said: "how does my pipeline in ghana stack up?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "RELATIONSHIPS", place: "Ghana" },
  },
  {
    id: "scope-05 those ones",
    said: "and those ones, which is strongest?",
    modality: "TEXT",
    recent: THREE_SHOWN,
    expected: { scope: "PREVIOUS", place: null },
  },
  // Follow-ups.
  {
    id: "follow-01 and in ghana",
    said: "and in Ghana?",
    modality: "TEXT",
    recent: KENYA_SHOWN,
    expected: { scope: "CANDIDATES", place: "Ghana" },
  },
  {
    id: "follow-02 just the top two",
    said: "just the top two",
    modality: "VOICE",
    recent: THREE_SHOWN,
    expected: { scope: "PREVIOUS", place: null, count: 2 },
  },
  {
    id: "follow-03 which of those in nigeria",
    said: "which of those are in nigeria?",
    modality: "TEXT",
    recent: THREE_SHOWN,
    expected: { scope: "PREVIOUS", place: "Nigeria" },
  },
  // Negatives: not a FIT question, or no place.
  {
    id: "neg-01 one company",
    said: "How does Clinicrest fit my mandate?",
    modality: "TEXT",
    recent: [],
    expected: null,
  },
  {
    id: "neg-02 definition",
    said: "What does a fit score mean on Capital Q?",
    modality: "TEXT",
    recent: [],
    expected: null,
  },
  {
    id: "neg-03 discover is not a place",
    said: "Which companies in Discover fit me best?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: null },
  },
  {
    id: "neg-04 capital q is not a place",
    said: "who on Capital Q matches what I invest in?",
    modality: "TEXT",
    recent: [],
    expected: { scope: "CANDIDATES", place: null },
  },
  {
    id: "neg-05 weather small talk",
    said: "it's raining here in nairobi today",
    modality: "VOICE",
    recent: [],
    expected: null,
  },
];

/** Case, accents and spacing aside, as the sweep's place filter compares. */
const foldPlace = (place: string | null | undefined): string | null => {
  const folded = (place ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase();
  return folded.length === 0 ? null : folded;
};

/** What the grader needs of a reading: its question, if any. */
export type FitReadingReading = {
  readonly question?: {
    readonly kind: string;
    readonly count?: number | null | undefined;
    readonly fitScope?: string | null | undefined;
    readonly place?: string | null | undefined;
  } | null;
};

/** True when the reading is right; otherwise what it got wrong. */
export function gradeFitReading(
  expected: FitReadingExpected | null,
  reading: FitReadingReading | null,
): true | string {
  if (reading === null) return "not read";
  const question = reading.question ?? null;
  const fit = question?.kind === "FIT" ? question : null;
  if (expected === null) {
    return fit === null ? true : `read FIT: ${JSON.stringify(question)}`;
  }
  if (fit === null) return `kind ${question?.kind ?? "none"}`;
  if ((fit.fitScope ?? null) !== expected.scope) {
    return `scope ${String(fit.fitScope ?? null)}`;
  }
  if (foldPlace(fit.place) !== foldPlace(expected.place)) {
    return `place ${JSON.stringify(fit.place ?? null)}`;
  }
  if (expected.count !== undefined && (fit.count ?? null) !== expected.count) {
    return `count ${String(fit.count ?? null)}`;
  }
  return true;
}
