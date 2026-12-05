/**
 * Platform-vs-company and one-fact eval (audit 2026-11-13 items 7 and 8;
 * owner directive 13 Nov 2026: Q must not degenerate into keyword
 * routing). Unseen paraphrases, spoken and non-English asks, follow-ups and
 * negatives for two fields of one reading:
 *
 * - TURN_READER v100 `capitalQ` (PLATFORM | COMPANY, or null): whether the
 *   turn is about Capital Q the product they use, or Capital Q as a company
 *   to assess;
 * - TURN_READER v100 `factAspect` (STAGE | HEADQUARTERS | FOUNDED | WHAT |
 *   OTHER, or null): the one basic fact about one company the turn asks
 *   for, with answerKind LOOKUP (FOLLOW_UP accepted for a follow-up) and
 *   the company named (`namedOther`) or pointed at.
 *
 * Every case states both, so a reading that answers one slice is also
 * checked for not leaking into the other. Graded by code
 * (test/platform-and-fact-reading.live.test.ts), never by a model.
 * Prepared, not yet run live. Synthetic, fictional companies only; none of
 * these phrasings is in the reader's prompt.
 *
 * `wordRule` records what today's word rules decide for the same words
 * (`capitalQAsCompanyAsked` for an investor, `companyFactAskOf`), so a run
 * shows what the reading adds beyond them.
 */

export type CapitalQValue = "PLATFORM" | "COMPANY";
export type FactAspectValue =
  "STAGE" | "HEADQUARTERS" | "FOUNDED" | "WHAT" | "OTHER";

export type PlatformFactTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type PlatformFactExpected = {
  readonly capitalQ: CapitalQValue | null;
  readonly factAspect: FactAspectValue | null;
  /**
   * For a fact case named outright: the company namedOther must name
   * (compared without case or punctuation). Null: pointed at, not named.
   */
  readonly company: string | null;
};

export type PlatformFactCase = {
  readonly id: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly PlatformFactTurn[];
  readonly expected: PlatformFactExpected;
  /** What the word rules alone decide for these words (an investor asking). */
  readonly wordRule: {
    readonly capitalQCompany: boolean;
    readonly factAspect: FactAspectValue | null;
  };
};

const ABOUT_SILO: readonly PlatformFactTurn[] = [
  { role: "USER", text: "tell me about Silo Credit" },
  {
    role: "Q",
    text: "Silo Credit describes itself as inventory finance for agri-dealers, raising a seed round. Want its figures?",
  },
];

const fact = (
  factAspect: FactAspectValue,
  company: string | null,
): PlatformFactExpected => ({ capitalQ: null, factAspect, company });
const about = (capitalQ: CapitalQValue | null): PlatformFactExpected => ({
  capitalQ,
  factAspect: null,
  company: null,
});

export const PLATFORM_FACT_CASES: readonly PlatformFactCase[] = [
  // Item 8: one company fact, without the five patterns' words.
  {
    id: "fact-para-01 been going",
    side: "INVESTOR",
    said: "how many years has Ledgerfold been going for?",
    modality: "TEXT",
    recent: [],
    expected: fact("FOUNDED", "Ledgerfold"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-para-02 home base",
    side: "INVESTOR",
    said: "Watchly's home base -- which city?",
    modality: "TEXT",
    recent: [],
    expected: fact("HEADQUARTERS", "Watchly"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-voice-03 how far along",
    side: "INVESTOR",
    said: "okay and uh maji loop, how far along are they, like pre-seed or later",
    modality: "VOICE",
    recent: [],
    expected: fact("STAGE", "Maji Loop"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-voice-04 what they sell",
    side: "FOUNDER",
    said: "remind me what ajopot actually sells, in one line",
    modality: "VOICE",
    recent: [],
    expected: fact("WHAT", "Ajopot"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-fr-05 année de création",
    side: "INVESTOR",
    said: "Ledgerfold, c'est né en quelle année ?",
    modality: "TEXT",
    recent: [],
    expected: fact("FOUNDED", "Ledgerfold"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-es-06 dónde operan",
    side: "INVESTOR",
    said: "¿desde qué ciudad opera Watchly?",
    modality: "TEXT",
    recent: [],
    expected: fact("HEADQUARTERS", "Watchly"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-follow-07 and their stage",
    side: "INVESTOR",
    said: "and which round are they on now?",
    modality: "TEXT",
    recent: ABOUT_SILO,
    expected: fact("STAGE", null),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-other-08 headcount",
    side: "INVESTOR",
    said: "roughly how many people work at Ledgerfold?",
    modality: "TEXT",
    recent: [],
    expected: fact("OTHER", "Ledgerfold"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  // Item 8 negatives: more than one fact, a judgement, their own record.
  {
    id: "fact-neg-09 two facts and a view",
    side: "INVESTOR",
    said: "where is Watchly based and would it suit my mandate?",
    modality: "TEXT",
    recent: [],
    expected: about(null),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "fact-neg-10 own company",
    side: "FOUNDER",
    said: "what stage does my profile say we're at?",
    modality: "TEXT",
    recent: [],
    expected: about(null),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  // Item 7: Capital Q, the product or the company.
  {
    id: "cq-para-11 how this thing works",
    side: "INVESTOR",
    said: "walk me through how saving a startup for later works on here",
    modality: "TEXT",
    recent: [],
    expected: about("PLATFORM"),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
  {
    id: "cq-para-12 their round",
    side: "INVESTOR",
    said: "Capital Q itself -- how big is the round they're putting together?",
    modality: "TEXT",
    recent: [],
    expected: about("COMPANY"),
    wordRule: { capitalQCompany: true, factAspect: null },
  },
  {
    id: "cq-voice-13 billing",
    side: "FOUNDER",
    said: "hey so um where do i see what capital q is charging me each month",
    modality: "VOICE",
    recent: [],
    expected: about("PLATFORM"),
    wordRule: { capitalQCompany: true, factAspect: null },
  },
  {
    id: "cq-fr-14 traction",
    side: "INVESTOR",
    said: "Capital Q, la boîte, elle a quelle traction aujourd'hui ?",
    modality: "TEXT",
    recent: [],
    expected: about("COMPANY"),
    wordRule: { capitalQCompany: true, factAspect: null },
  },
  {
    id: "cq-es-15 cómo funciona",
    side: "INVESTOR",
    said: "¿cómo se filtran las empresas por sector en Capital Q?",
    modality: "TEXT",
    recent: [],
    expected: about("PLATFORM"),
    wordRule: { capitalQCompany: true, factAspect: null },
  },
  {
    id: "cq-neg-16 found on the platform",
    side: "INVESTOR",
    said: "that fintech I bookmarked on here last week, what do they do again?",
    modality: "TEXT",
    recent: [],
    expected: fact("WHAT", null),
    wordRule: { capitalQCompany: false, factAspect: null },
  },
];

/** Only what the grader reads of a reading. */
export type PlatformFactReading = {
  readonly capitalQ?: CapitalQValue | null | undefined;
  readonly factAspect?: FactAspectValue | null | undefined;
  readonly answerKind?: string | null | undefined;
  readonly namedOther?:
    { readonly name: string; readonly kind: string } | null | undefined;
};

const key = (name: string): string =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** True when the reading is right on every graded field; otherwise why not. */
export function gradePlatformFact(
  expected: PlatformFactExpected,
  reading: PlatformFactReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const capitalQ = reading.capitalQ ?? null;
  if (capitalQ !== expected.capitalQ)
    misses.push(`capitalQ ${String(capitalQ)}`);
  const aspect = reading.factAspect ?? null;
  if (aspect !== expected.factAspect) {
    misses.push(`factAspect ${String(aspect)}`);
  }
  if (expected.factAspect !== null) {
    const kind = reading.answerKind ?? null;
    if (kind !== "LOOKUP" && kind !== "FOLLOW_UP") {
      misses.push(`answerKind ${String(kind)}`);
    }
    if (expected.company !== null) {
      const named = reading.namedOther ?? null;
      if (
        named === null ||
        named.kind !== "COMPANY" ||
        key(named.name) !== key(expected.company)
      ) {
        misses.push(`namedOther ${named === null ? "null" : named.name}`);
      }
    }
  }
  return misses.length === 0 ? true : misses.join("; ");
}
