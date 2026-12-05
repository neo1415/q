/**
 * Map-of-companies and pipeline-overview eval (audit 2026-11-13 items 11
 * and 12; owner directive 13 Nov 2026: Q must not degenerate into keyword
 * routing). Unseen paraphrases, spoken and non-English asks, follow-ups and
 * negatives for two fields of one reading:
 *
 * - TURN_READER v101 `map` ({ scope NAMED | SHOWN | PIPELINE | SAVED |
 *   BEST_FITS, names } or null): a map of companies, and which set;
 * - TURN_READER v101 `pipelineSummary` ({ period THIS_WEEK | THIS_MONTH |
 *   null } or null): an overview of their own pipeline as a whole.
 *
 * Every case states both, so a reading that answers one slice is also
 * checked for not leaking into the other. Graded by code
 * (test/map-and-pipeline-reading.live.test.ts), never by a model.
 * Prepared, not yet run live. Synthetic, fictional companies only; none of
 * these phrasings is in the reader's prompt, and no case names a country.
 *
 * `wordRule` records what today's word rules decide for the same words
 * (`companiesMapAskOf` with the cards shown, `asksForPipelineSummary`), so
 * a run shows what the reading adds beyond them.
 */

export type MapScopeValue =
  "NAMED" | "SHOWN" | "PIPELINE" | "SAVED" | "BEST_FITS";
export type PipelinePeriodValue = "THIS_WEEK" | "THIS_MONTH";

export type MapPipelineTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type MapPipelineExpected = {
  readonly map: {
    readonly scope: MapScopeValue;
    /** NAMED: the companies it names (compared without case or spacing). */
    readonly names: readonly string[];
  } | null;
  readonly pipelineSummary: {
    readonly period: PipelinePeriodValue | null;
  } | null;
};

export type MapPipelineCase = {
  readonly id: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly MapPipelineTurn[];
  /** Q showed company cards just before (the words' "them" needs some). */
  readonly cardsShown: boolean;
  readonly expected: MapPipelineExpected;
  /** What the word rules alone decide for these words. */
  readonly wordRule: {
    /** companiesMapAskOf's scope, or null for no map. */
    readonly map: "NAMED" | "PREVIOUS" | "OWN" | null;
    readonly pipelineSummary: boolean;
  };
};

const map = (
  scope: MapScopeValue,
  names: readonly string[] = [],
): MapPipelineExpected => ({ map: { scope, names }, pipelineSummary: null });
const pipeline = (period: PipelinePeriodValue | null): MapPipelineExpected => ({
  map: null,
  pipelineSummary: { period },
});
const neither: MapPipelineExpected = { map: null, pipelineSummary: null };

const CARDS: readonly MapPipelineTurn[] = [
  { role: "USER", text: "who fits my mandate best right now?" },
  {
    role: "Q",
    text: "Three stand out: Silo Credit, Watchly and Maji Loop. Each card shows why it fits.",
  },
];
const MAPPED_PIPELINE: readonly MapPipelineTurn[] = [
  { role: "USER", text: "put my pipeline on a map" },
  {
    role: "Q",
    text: "Here's where each says it's based: Silo Credit (Nairobi); Watchly (Accra). Ledgerfold hasn't said where it's based yet, so it isn't on the map.",
  },
];
const SUMMARISED: readonly MapPipelineTurn[] = [
  { role: "USER", text: "summarise my pipeline" },
  {
    role: "Q",
    text: "You have 5 relationships on Capital Q: 1 in diligence, 2 connected and 2 interest expressed.",
  },
];

export const MAP_PIPELINE_CASES: readonly MapPipelineCase[] = [
  // Item 11: a map of companies, without the words' "map" + drawing verb.
  {
    id: "map-para-01 plot the ones I talk to",
    side: "INVESTOR",
    said: "where are the companies I'm already talking to? plot them out for me",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: map("PIPELINE"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-para-02 bookmarks on the globe",
    side: "INVESTOR",
    said: "drop the ones I bookmarked onto the globe",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: map("SAVED"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-voice-03 two named, geographically",
    side: "INVESTOR",
    said: "uh can you show me like geographically where ledgerfold and silo credit sit",
    modality: "VOICE",
    recent: [],
    cardsShown: false,
    expected: map("NAMED", ["Ledgerfold", "Silo Credit"]),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-fr-04 meilleures sur une carte",
    side: "INVESTOR",
    said: "Montre-moi sur une carte où se trouvent mes meilleures entreprises",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: map("BEST_FITS"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-es-05 those, on a map",
    side: "INVESTOR",
    said: "¿y me las ubicas en un mapa?",
    modality: "TEXT",
    recent: CARDS,
    cardsShown: true,
    expected: map("SHOWN"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-follow-06 same for the saved",
    side: "INVESTOR",
    said: "now do the same for the ones I saved",
    modality: "TEXT",
    recent: MAPPED_PIPELINE,
    cardsShown: false,
    expected: map("SAVED"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-neg-07 where one is based, in words",
    side: "INVESTOR",
    said: "where is Ledgerfold based?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-neg-08 investors on a map",
    side: "FOUNDER",
    said: "show me on a map where the investors interested in us are",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "map-neg-09 a mind map is not a map",
    side: "INVESTOR",
    said: "draw me a mind map of my top companies' risks",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: "OWN", pipelineSummary: false },
  },
  // Item 12: an overview of their own pipeline, without the pattern's words.
  {
    id: "pipe-para-10 everyone I talk to",
    side: "INVESTOR",
    said: "how are things going with everyone I'm talking to?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: pipeline(null),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-voice-11 lay of the land this week",
    side: "INVESTOR",
    said: "okay so give me the lay of the land on my deals uh for this week",
    modality: "VOICE",
    recent: [],
    cardsShown: false,
    expected: pipeline("THIS_WEEK"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-fr-12 le point ce mois-ci",
    side: "FOUNDER",
    said: "fais-moi le point sur mes relations investisseurs ce mois-ci",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: pipeline("THIS_MONTH"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-es-13 embudo esta semana",
    side: "FOUNDER",
    said: "¿cómo va mi embudo de inversores esta semana?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: pipeline("THIS_WEEK"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-follow-14 and just this month",
    side: "INVESTOR",
    said: "and only counting this month?",
    modality: "TEXT",
    recent: SUMMARISED,
    cardsShown: false,
    expected: pipeline("THIS_MONTH"),
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-neg-15 one company in touch",
    side: "INVESTOR",
    said: "is Ajopot already one of the ones I'm in touch with?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-neg-16 what a pipeline is",
    side: "FOUNDER",
    said: "what's a sales pipeline, in plain words?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-neg-17 capital, not the pipeline",
    side: "INVESTOR",
    said: "how much have I committed so far this month?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: false },
  },
  {
    id: "pipe-neg-18 another company's pipeline",
    side: "INVESTOR",
    said: "how is Ledgerfold's customer pipeline looking these days?",
    modality: "TEXT",
    recent: [],
    cardsShown: false,
    expected: neither,
    wordRule: { map: null, pipelineSummary: true },
  },
];

/** The fields of a reading the grader looks at. */
export type MapPipelineReading = {
  readonly map?:
    | { readonly scope: string; readonly names?: readonly string[] }
    | null
    | undefined;
  readonly pipelineSummary?:
    { readonly period?: string | null | undefined } | null | undefined;
};

const key = (name: string): string =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** True when the reading is right on every graded field; otherwise why not. */
export function gradeMapPipeline(
  expected: MapPipelineExpected,
  reading: MapPipelineReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const read = reading.map ?? null;
  const want = expected.map;
  if ((read === null) !== (want === null) || read?.scope !== want?.scope) {
    misses.push(`map ${read === null ? "null" : read.scope}`);
  } else if (want !== null && want.scope === "NAMED") {
    const got = [...(read?.names ?? [])].map(key).sort();
    const named = want.names.map(key).sort();
    if (JSON.stringify(got) !== JSON.stringify(named)) {
      misses.push(`map names ${(read?.names ?? []).join(", ")}`);
    }
  }
  const summary = reading.pipelineSummary ?? null;
  const wanted = expected.pipelineSummary;
  if ((summary === null) !== (wanted === null)) {
    misses.push(`pipelineSummary ${summary === null ? "null" : "set"}`);
  } else if (
    summary !== null &&
    wanted !== null &&
    (summary.period ?? null) !== wanted.period
  ) {
    misses.push(`pipelineSummary period ${String(summary.period ?? null)}`);
  }
  return misses.length === 0 ? true : misses.join("; ");
}
