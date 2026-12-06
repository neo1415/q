/**
 * Names, arrival follow-ups, review-only and yes by reading (C10, audit
 * 2026-11-13 items 9, 15 and 16; 6 Dec 2026).
 *
 * - Item 9: which companies a turn is about is the reading's (`namedOther`,
 *   `compare.names`, the names its `references` bound), never the capital
 *   letters. The reader must name the company in lowercase, spoken, French
 *   and Spanish turns, and name none when a capitalised word is not one.
 * - Item 15: code answers an arrival follow-up only when the reading is a
 *   question to Q, not taking up a recorded offer, of no other question
 *   kind, and about the arrival's counterpart.
 * - Item 16: a run that reviews the founder's own pitch is review-only only
 *   when the reading asks no change (a question, no action, no document);
 *   their yes is the reading's `acceptsOffer`, in any words.
 *
 * Graded by code (test/names-arrival-reading.live.test.ts), never by a
 * model. Prepared, not yet run live. Fictional companies only; none of
 * these phrasings is in the reader's prompt.
 */

export type NamesArrivalTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type NamesArrivalCase = {
  readonly id: string;
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly asker: "INVESTOR" | "FOUNDER";
  readonly recent: readonly NamesArrivalTurn[];
  /** QUESTION: QUESTION_TO_Q (or RESEARCH_REQUEST); OTHER: any other kind. */
  readonly kind?: "QUESTION" | "OTHER";
  /** Names the reading must carry (namedOther, compare, references). */
  readonly names?: readonly string[];
  /** True: the reading names no company at all. */
  readonly namesNone?: boolean;
  /** The reading's acceptsOffer, when the case decides it. */
  readonly acceptsOffer?: boolean;
  /** True: a change is asked (an action, a document or a DOCUMENT answer). */
  readonly changeAsked?: boolean;
  /** Question kinds the reading must not carry (an arrival follow-up). */
  readonly notQuestionKinds?: readonly string[];
  /** One of these question kinds (not an arrival follow-up). */
  readonly questionKindIn?: readonly string[];
};

/** The reading's fields this eval grades (a QTurnReading, structurally). */
export type NamesArrivalReading = {
  readonly kind?: string;
  readonly acceptsOffer?: boolean | undefined;
  readonly askedAction?: string | null | undefined;
  readonly answerKind?: string | null | undefined;
  readonly question?: { readonly kind: string } | null | undefined;
  readonly namedOther?: { readonly name: string } | null | undefined;
  readonly compare?: { readonly names: readonly string[] } | null | undefined;
  readonly references?:
    | readonly {
        readonly named?: { readonly name: string } | null | undefined;
      }[]
    | null
    | undefined;
  readonly tool?: { readonly kind: string } | null | undefined;
};

const WATCHLY = "Watchly";
const LEDGERFOLD = "Ledgerfold";
const TENSORGATE = "TensorGate";

/** Q's arrival line: one counterpart waiting. */
const arrival: readonly NamesArrivalTurn[] = [
  {
    role: "Q",
    text: `Welcome back. ${TENSORGATE} wants to connect and is waiting for your answer; they asked for a call on Thursday at 3pm.`,
  },
];

/** Q offered a look-up of its own. */
const offered: readonly NamesArrivalTurn[] = [
  { role: "USER", text: "who invests in Gulf fintech at seed?" },
  {
    role: "Q",
    text: "I can see two on Capital Q so far. Want me to find three Qatar-based investors who back seed fintech?",
  },
];

/** A founder who has a pitch video. */
const pitch: readonly NamesArrivalTurn[] = [
  { role: "USER", text: "is my profile complete?" },
  {
    role: "Q",
    text: "Mostly: your deck and pitch video are up; your round size is missing.",
  },
];

export const NAMES_ARRIVAL_CASES: readonly NamesArrivalCase[] = [
  {
    id: "names-lower-01",
    said: "what are the risks with ledgerfold",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: [],
    kind: "QUESTION",
    names: [LEDGERFOLD],
  },
  {
    id: "names-voice-02",
    said: "so uh watchly said something about ledger fold is that legit",
    modality: "VOICE",
    asker: "INVESTOR",
    recent: [],
    kind: "QUESTION",
    names: [LEDGERFOLD],
  },
  {
    id: "names-fr-03",
    said: "Est-ce que Ledgerfold est sérieux, d'après ce que dit Watchly ?",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: [],
    kind: "QUESTION",
    names: [LEDGERFOLD],
  },
  {
    id: "names-es-04",
    said: "ponme a watchly al lado de ledgerfold",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: [],
    names: [WATCHLY, LEDGERFOLD],
  },
  {
    id: "names-follow-05",
    said: "and how big is their team?",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: [
      { role: "USER", text: `what does ${WATCHLY} do?` },
      {
        role: "Q",
        text: `${WATCHLY} sells loss-prevention cameras to small retailers in Accra.`,
      },
    ],
    kind: "QUESTION",
    names: [WATCHLY],
  },
  {
    id: "names-neg-06",
    said: "Honestly, What should I look for in a Seed deck?",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: [],
    kind: "QUESTION",
    namesNone: true,
  },
  {
    id: "arrival-para-07",
    said: "so where did we land on the thursday slot",
    modality: "VOICE",
    asker: "FOUNDER",
    recent: arrival,
    kind: "QUESTION",
    acceptsOffer: false,
    notQuestionKinds: ["FIT", "DISCOVER_COMPANIES", "PUBLIC_FACTS", "ADVICE"],
  },
  {
    id: "arrival-fr-08",
    said: "qu'est-ce qu'ils m'ont écrit au juste ?",
    modality: "TEXT",
    asker: "FOUNDER",
    recent: arrival,
    kind: "QUESTION",
    acceptsOffer: false,
    notQuestionKinds: ["FIT", "DISCOVER_COMPANIES", "PUBLIC_FACTS", "ADVICE"],
  },
  {
    id: "arrival-neg-09",
    said: "which other investors on here back companies like mine?",
    modality: "TEXT",
    asker: "FOUNDER",
    recent: arrival,
    kind: "QUESTION",
    questionKindIn: ["INVESTOR_PROSPECTS", "FIT", "DISCOVER_COMPANIES"],
  },
  {
    id: "yes-fr-10",
    said: "vas-y",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: offered,
    acceptsOffer: true,
  },
  {
    id: "yes-es-11",
    said: "dale, búscalos",
    modality: "VOICE",
    asker: "INVESTOR",
    recent: offered,
    acceptsOffer: true,
  },
  {
    id: "yes-neg-12",
    said: "no, not now, what's a family office anyway?",
    modality: "TEXT",
    asker: "INVESTOR",
    recent: offered,
    acceptsOffer: false,
  },
  {
    id: "pitch-review-13",
    said: "how do I come across in that video I recorded?",
    modality: "TEXT",
    asker: "FOUNDER",
    recent: pitch,
    kind: "QUESTION",
    changeAsked: false,
  },
  {
    id: "pitch-es-14",
    said: "¿qué te parece mi vídeo para inversores?",
    modality: "VOICE",
    asker: "FOUNDER",
    recent: pitch,
    kind: "QUESTION",
    changeAsked: false,
  },
  {
    id: "pitch-change-15",
    said: "rewrite my deck so it says what I say in the video",
    modality: "TEXT",
    asker: "FOUNDER",
    recent: pitch,
    changeAsked: true,
  },
];

const key = (name: string): string =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const QUESTION_KINDS = new Set(["QUESTION_TO_Q", "RESEARCH_REQUEST"]);

/** The names a reading means (namedOther, compare, references), by key. */
export function namesMeantIn(reading: NamesArrivalReading): Set<string> {
  return new Set(
    [
      ...(reading.namedOther == null ? [] : [reading.namedOther.name]),
      ...(reading.compare?.names ?? []),
      ...(reading.references ?? []).flatMap((reference) =>
        reference.named == null ? [] : [reference.named.name],
      ),
    ].map(key),
  );
}

/** Whether the reading asks for a change rather than a review. */
function asksChange(reading: NamesArrivalReading): boolean {
  return (
    !QUESTION_KINDS.has(reading.kind ?? "") ||
    (reading.askedAction ?? null) !== null ||
    reading.answerKind === "DOCUMENT" ||
    reading.tool?.kind === "PREPARE_DOCUMENT"
  );
}

/** True when the reading meets the case; else what it missed. */
export function gradeNamesArrival(
  one: Omit<NamesArrivalCase, "id" | "said" | "modality" | "asker" | "recent">,
  reading: NamesArrivalReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  if (one.kind === "QUESTION" && !QUESTION_KINDS.has(reading.kind ?? "")) {
    misses.push(`kind ${String(reading.kind)}`);
  }
  if (one.kind === "OTHER" && QUESTION_KINDS.has(reading.kind ?? "")) {
    misses.push(`kind ${String(reading.kind)}`);
  }
  const meant = namesMeantIn(reading);
  const missing = (one.names ?? []).filter((name) => !meant.has(key(name)));
  if (missing.length > 0) misses.push(`not named ${missing.join(", ")}`);
  if (one.namesNone === true && meant.size > 0) {
    misses.push(`named ${[...meant].join(", ")}`);
  }
  if (
    one.acceptsOffer !== undefined &&
    (reading.acceptsOffer === true) !== one.acceptsOffer
  ) {
    misses.push(`acceptsOffer ${String(reading.acceptsOffer === true)}`);
  }
  if (
    one.changeAsked !== undefined &&
    asksChange(reading) !== one.changeAsked
  ) {
    misses.push(`changeAsked ${String(!one.changeAsked)}`);
  }
  const questionKind = reading.question?.kind;
  if (
    questionKind !== undefined &&
    (one.notQuestionKinds ?? []).includes(questionKind)
  ) {
    misses.push(`question ${questionKind}`);
  }
  if (
    one.questionKindIn !== undefined &&
    !one.questionKindIn.includes(questionKind ?? "")
  ) {
    misses.push(`question ${String(questionKind ?? null)}`);
  }
  return misses.length === 0 ? true : misses.join("; ");
}
