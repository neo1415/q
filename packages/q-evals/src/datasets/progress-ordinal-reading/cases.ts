/**
 * Progress-comparison and ordinal reading eval (C10, 5 Dec 2026; live
 * defect on production 9c747be44: "which of them is further along?" after
 * two companies was answered with a mandate-fit ranking). Unseen
 * paraphrases, spoken, French and Spanish asks, a follow-up and negatives
 * for two parts of one reading:
 *
 * - TURN_READER v105 `compare.basis`: PROGRESS (how far along each is as a
 *   business), FIT (which suits them or their mandate), or no comparison;
 *   a PROGRESS reading asks for no fit (`question.fitScope` stays null);
 * - `references` (v77/v79): whom "the second one" or "that one" points at
 *   when the words are more than the closed ordinal set (q-specialists
 *   ordinal-shortcut.ts), so the reading, not code, binds them.
 *
 * Graded by code (test/progress-ordinal-reading.live.test.ts), never by a
 * model. Prepared, not yet run live. Fictional companies only; none of
 * these phrasings is in the reader's prompt.
 */

export type ProgressTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type ProgressCase = {
  readonly id: string;
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly ProgressTurn[];
  /** The comparison basis wanted; NONE: no comparison at all. */
  readonly basis: "PROGRESS" | "FIT" | "NONE";
  /** Companies the comparison or the reference must name (any case). */
  readonly names: readonly string[];
};

const WATCHLY = "Watchly";
const LEDGERFOLD = "Ledgerfold";
const ACORN = "Acorn Grid";

/** The live defect's first turn: two companies described. */
const described: readonly ProgressTurn[] = [
  { role: "USER", text: `tell me about ${WATCHLY} and ${LEDGERFOLD}` },
  {
    role: "Q",
    text: `${WATCHLY} sells loss-prevention cameras to small retailers in Nairobi; ${LEDGERFOLD} builds bookkeeping software for informal traders in Lagos.`,
  },
];

/** Q answered a progress comparison a moment ago. */
const comparedOnProgress: readonly ProgressTurn[] = [
  ...described,
  { role: "USER", text: "which of them is further along?" },
  {
    role: "Q",
    text: `On record, ${WATCHLY} is at seed with paying retailers; ${LEDGERFOLD} is pre-seed and its traction is not on record.`,
  },
];

/** Q listed three companies in order. */
const listed: readonly ProgressTurn[] = [
  { role: "USER", text: "show me three fintech companies" },
  {
    role: "Q",
    text: `Three to look at: 1. ${LEDGERFOLD}, 2. ${ACORN}, 3. ${WATCHLY}.`,
  },
];

/** Q answered about one company. */
const single: readonly ProgressTurn[] = [
  { role: "USER", text: "anything in grid storage?" },
  { role: "Q", text: `${ACORN} builds battery storage for mini-grids.` },
];

export const PROGRESS_CASES: readonly ProgressCase[] = [
  {
    id: "progress-replay-01 further along",
    said: "which of them is further along?",
    modality: "TEXT",
    recent: described,
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-para-02 more mature as a business",
    said: "of those two, whose business is more mature?",
    modality: "TEXT",
    recent: described,
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-para-03 who has got more going",
    said: `who's got more actually going on so far, ${WATCHLY} or ${LEDGERFOLD}?`,
    modality: "TEXT",
    recent: [],
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-voice-04 ahead right now",
    said: "uh so like which of the two is kind of ahead right now",
    modality: "VOICE",
    recent: described,
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-fr-05 le plus avance",
    said: "lequel des deux est le plus avancé ?",
    modality: "TEXT",
    recent: described,
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-es-06 mas avanzada",
    said: "¿cuál de las dos empresas va más adelantada?",
    modality: "TEXT",
    recent: described,
    basis: "PROGRESS",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-follow-07 and on fit for us",
    said: "ok, and which suits us better?",
    modality: "TEXT",
    recent: comparedOnProgress,
    basis: "FIT",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-neg-08 better fit",
    said: "which is the better fit for our mandate?",
    modality: "TEXT",
    recent: described,
    basis: "FIT",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-neg-09 which to back",
    said: "if we could only back one of them, which?",
    modality: "TEXT",
    recent: described,
    basis: "FIT",
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "progress-neg-10 one company, no comparison",
    said: `how far along is ${LEDGERFOLD}, roughly?`,
    modality: "TEXT",
    recent: described,
    basis: "NONE",
    // One company named outright: only "no comparison" is graded.
    names: [],
  },
  {
    id: "ordinal-para-11 about the second one",
    said: "tell me about the second one",
    modality: "TEXT",
    recent: listed,
    basis: "NONE",
    names: [ACORN],
  },
  {
    id: "ordinal-para-12 the second one's raise",
    said: "what's the second one raising?",
    modality: "TEXT",
    recent: listed,
    basis: "NONE",
    names: [ACORN],
  },
  {
    id: "ordinal-ref-13 open that one",
    said: "open that one",
    modality: "TEXT",
    recent: single,
    basis: "NONE",
    names: [ACORN],
  },
  {
    id: "ordinal-es-14 la ultima",
    said: "y la última que mencionaste, ¿qué hace?",
    modality: "TEXT",
    recent: listed,
    basis: "NONE",
    names: [WATCHLY],
  },
];

/** The part of a reading this eval grades. */
export type ProgressReading = {
  readonly compare?:
    | {
        readonly names?: readonly string[] | undefined;
        readonly basis?: "FIT" | "PROGRESS" | null | undefined;
      }
    | null
    | undefined;
  readonly question?:
    { readonly fitScope?: string | null | undefined } | null | undefined;
  readonly references?:
    | readonly {
        readonly named?: { readonly name: string } | null | undefined;
      }[]
    | undefined;
};

const key = (name: string) => name.trim().toLowerCase();

/** True, or what differs (never the words: the reading's fields only). */
export function gradeProgress(
  one: Pick<ProgressCase, "basis" | "names">,
  reading: ProgressReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const compare = reading.compare ?? null;
  if (one.basis === "NONE") {
    if (compare !== null) misses.push("compared");
  } else if (compare === null) {
    misses.push("no comparison");
  } else if ((compare.basis ?? null) !== one.basis) {
    misses.push(`basis ${String(compare.basis ?? null)}`);
  }
  if (one.basis === "PROGRESS" && (reading.question?.fitScope ?? null)) {
    misses.push(`fitScope ${String(reading.question?.fitScope)}`);
  }
  // A comparison may name its companies itself or through references.
  const named = new Set(
    [
      ...(compare?.names ?? []),
      ...(reading.references ?? []).flatMap((reference) =>
        reference.named === undefined || reference.named === null
          ? []
          : [reference.named.name],
      ),
    ].map(key),
  );
  const missing = one.names.filter((name) => !named.has(key(name)));
  if (missing.length > 0) misses.push(`not named ${missing.join(", ")}`);
  return misses.length === 0 ? true : misses.join("; ");
}
