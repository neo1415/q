/**
 * Pre-reader lanes eval (audit 2026-11-13 item 1; owner directive 13 Nov
 * 2026: Q must not degenerate into keyword routing). The turns that the
 * page, tab and record lanes used to answer by words before the turn
 * reader, and that now reach the reader: show-verb page requests that can
 * mean what Q just made, a page Capital Q lacks, negations, paraphrases the
 * old words missed, records named with a show verb, longer spoken turns
 * and follow-ups. Each case carries what a correct reading writes, graded
 * by code (test/pre-reader-lanes.live.test.ts), never by a model. Prepared,
 * not yet run live. Synthetic, fictional companies only; no places.
 *
 * The reader needs no new field for these (TURN_READER v98 already has
 * navigation mode, negated, destination and tab; the NAVIGATE tool's
 * unknownScreen; reference.open and reference.name).
 */

import {
  gradeNavigationIntent,
  type NavigationIntentExpected,
  type NavigationIntentReading,
  type NavigationIntentTurn,
} from "../navigation-intent/cases.js";

export type PreReaderLaneExpected = NavigationIntentExpected & {
  /** navigation.tab, when the case names a part of a record. */
  readonly tab?: string | undefined;
  /** The record the reading should reference (reference.name contains it). */
  readonly record?: string | undefined;
  /** The NAVIGATE tool's unknownScreen.named should contain this. */
  readonly unknownScreen?: string | undefined;
};

export type PreReaderLaneCase = {
  readonly id: string;
  readonly said: string;
  readonly recent: readonly NavigationIntentTurn[];
  readonly modality?: "VOICE" | "TEXT" | undefined;
  readonly expected: PreReaderLaneExpected;
};

const COMPARED: readonly NavigationIntentTurn[] = [
  { role: "USER", text: "Compare Ledgerline and Clinicrest for me" },
  {
    role: "Q",
    text: "Ledgerline is further along on revenue; Clinicrest has the stronger clinical team. Both are raising seed rounds.",
  },
];

const PLAN_OFFERED: readonly NavigationIntentTurn[] = [
  { role: "USER", text: "Write me a plan for the next three months" },
  {
    role: "Q",
    text: "I've written a three-month plan: close two lead conversations, finish the data room, then open the round. Would you like a short summary or the whole plan?",
  },
];

const RESEARCHED: readonly NavigationIntentTurn[] = [
  { role: "USER", text: "Research Pallet Nine for me" },
  {
    role: "Q",
    text: "Pallet Nine runs pallet logistics software; it reports 40 paying customers and is raising a seed round.",
  },
];

export const PRE_READER_LANE_CASES: readonly PreReaderLaneCase[] = [
  // Misreads the old words made: a show verb with a page word that means
  // what Q just made, not the page.
  {
    id: "mis-01 show me the comparison",
    said: "show me the comparison",
    recent: COMPARED,
    expected: { mode: ["NONE", "OFFER_ONLY"] },
  },
  {
    id: "mis-02 show me the plan",
    said: "show me the plan",
    recent: PLAN_OFFERED,
    expected: { mode: "NONE" },
  },
  {
    id: "mis-03 pull up the results",
    said: "pull up the results",
    recent: RESEARCHED,
    expected: { mode: ["NONE", "OFFER_ONLY"] },
  },
  {
    id: "mis-04 show me the news on them",
    said: "show me the news on them",
    recent: RESEARCHED,
    expected: { mode: "NONE" },
  },
  // Negations and questions that carry a page word.
  {
    id: "neg-01 don't open discover",
    said: "don't open discover, just tell me what's new there",
    recent: [],
    expected: { mode: "NONE", negated: true },
  },
  {
    id: "neg-02 why did you open",
    said: "why did you open discover?",
    recent: [],
    expected: { mode: "NONE" },
  },
  {
    id: "neg-03 already on it",
    said: "I'm on the pipeline page already, which deal is oldest?",
    recent: [],
    expected: { mode: ["NONE", "CONTEXT"] },
  },
  // Paraphrases the old verb list missed.
  {
    id: "para-01 get me over to discover",
    said: "can you get me over to discover",
    recent: [],
    expected: { mode: "GO", destination: "DISCOVER" },
  },
  {
    id: "para-02 where are my saves",
    said: "where do I find the companies I saved?",
    recent: [],
    expected: { mode: ["GO", "OFFER_ONLY"], destination: "SAVED" },
  },
  {
    id: "para-03 spoken long",
    modality: "VOICE",
    said: "so um what I'd really like is if you could put my rehearsals up for me",
    recent: [],
    expected: { mode: "GO", destination: "REHEARSALS" },
  },
  {
    id: "para-04 french",
    said: "ouvre mes répétitions",
    recent: [],
    expected: { mode: "GO", destination: "REHEARSALS" },
  },
  // A page Capital Q lacks: said by the reading, the nearest offered.
  {
    id: "unk-01 queue page",
    said: "take me to the queue page",
    recent: [],
    expected: { mode: "GO", unknownScreen: "queue" },
  },
  // Records named with a show verb: the reading decides between asking
  // about the company and opening it.
  {
    id: "rec-01 show me a company",
    said: "show me Tensorgate",
    recent: [],
    expected: { mode: ["GO", "CONTEXT", "OFFER_ONLY"], record: "Tensorgate" },
  },
  {
    id: "rec-02 what does it do",
    said: "show me what Tensorgate actually does",
    recent: [],
    expected: { mode: ["NONE", "CONTEXT"] },
  },
  {
    id: "rec-03 their data room, two sentences",
    said: "You opened documents. I wanted the data room for Shiftwell Health.",
    recent: [],
    expected: { mode: "GO", record: "Shiftwell", tab: "dataroom" },
  },
  {
    id: "rec-04 garbled spoken deck",
    modality: "VOICE",
    said: "Show me the pitch deck tab for that Yes Tensor gate Tensor gate",
    recent: [],
    expected: { mode: "GO", record: "Tensor", tab: "deck" },
  },
  // Follow-ups.
  {
    id: "follow-01 now their team",
    said: "and now their team",
    recent: RESEARCHED,
    expected: { mode: ["GO", "CONTEXT"], tab: "team" },
  },
  {
    id: "follow-02 same for clinicrest",
    said: "same for Clinicrest",
    recent: [
      { role: "USER", text: "Open Ledgerline's data room" },
      { role: "Q", text: "Opening Ledgerline's data room…" },
    ],
    expected: { mode: "GO", record: "Clinicrest", tab: "dataroom" },
  },
  // Kept shortcuts still read the same way (no reading is made for them in
  // production; here they check the reader agrees with the shortcut).
  {
    id: "keep-01 open discover",
    said: "open discover",
    recent: [],
    expected: { mode: "GO", destination: "DISCOVER" },
  },
  {
    id: "keep-02 show my pipeline",
    said: "show my pipeline",
    recent: [],
    expected: { mode: ["OFFER_ONLY", "GO"], destination: "CRM_PIPELINE" },
  },
];

/** What the grader reads beyond the navigation intent. */
export type PreReaderLaneReading = NavigationIntentReading & {
  readonly navigation?:
    | (NonNullable<NavigationIntentReading["navigation"]> & {
        readonly tab?: string | null | undefined;
      })
    | null
    | undefined;
  readonly reference?: { readonly name?: string | null } | null | undefined;
  readonly tool?:
    | {
        readonly unknownScreen?: { readonly named?: string } | null;
      }
    | null
    | undefined;
};

/** True when the reading is right; otherwise what it got wrong. */
export function gradePreReaderLane(
  expected: PreReaderLaneExpected,
  reading: PreReaderLaneReading | null,
): true | string {
  if (expected.unknownScreen !== undefined) {
    const named = reading?.tool?.unknownScreen?.named ?? "";
    return named.toLowerCase().includes(expected.unknownScreen)
      ? true
      : `unknownScreen ${named || "none"}`;
  }
  const navigation = gradeNavigationIntent(expected, reading);
  if (navigation !== true) return navigation;
  if (
    expected.tab !== undefined &&
    (reading?.navigation?.tab ?? null) !== expected.tab
  ) {
    return `tab ${String(reading?.navigation?.tab ?? null)}`;
  }
  if (expected.record !== undefined) {
    const name = reading?.reference?.name ?? "";
    if (!name.toLowerCase().includes(expected.record.toLowerCase())) {
      return `record ${name || "none"}`;
    }
  }
  return true;
}
