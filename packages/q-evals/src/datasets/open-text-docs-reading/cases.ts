/**
 * Open-a-record and documents-by-name reading eval (C10, 6 Dec 2026).
 *
 * - The live defect on production ca3e04e8b (fictional Savanna): after
 *   "tell me about Watchly and Ledgerfold" and a progress comparison that
 *   favoured Ledgerfold, "open that one" opened Ledgerfold while the answer
 *   spoke of Watchly's website. The reading must say GO to a COMPANY and
 *   name Ledgerfold (its `reference` or `references`), in any words.
 * - Audit 2026-11-13 item 1, documents by name: everything but the closed
 *   set (document-shortcut.ts) is the reader's. A question or critique of a
 *   document is no move; a multi-part ask is GO to a DOCUMENT with more
 *   than one part; French and Spanish asks are read; a negation is no move.
 *
 * Graded by code (test/open-text-docs-reading.live.test.ts), never by a
 * model. Prepared, not yet run live. Fictional companies only; none of
 * these phrasings is in the reader's prompt.
 */

export type OpenDocsTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type OpenDocsCase = {
  readonly id: string;
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly OpenDocsTurn[];
  /** GO: taken somewhere; STAY: no move asked (NONE, OFFER_ONLY or negated). */
  readonly navigation: "GO" | "STAY";
  /** The record kind they ask to open (reference.open); NONE: none. */
  readonly open: "COMPANY" | "DOCUMENT" | "NONE";
  /** Names the reference or references must carry (any case). */
  readonly names: readonly string[];
  /** True: more is asked beside the move (two or more parts). */
  readonly moreThanTheMove?: boolean;
};

const WATCHLY = "Watchly";
const LEDGERFOLD = "Ledgerfold";

/** The live defect's first two turns. */
const compared: readonly OpenDocsTurn[] = [
  { role: "USER", text: `tell me about ${WATCHLY} and ${LEDGERFOLD}` },
  {
    role: "Q",
    text: `${WATCHLY} sells loss-prevention cameras to small retailers in Accra; ${LEDGERFOLD} builds bookkeeping software for informal traders in Lagos.`,
  },
  { role: "USER", text: "which of them is further along?" },
  {
    role: "Q",
    text: `${LEDGERFOLD} is further along on what each states: seed, with a stated MRR of $42,000. ${WATCHLY} is pre-seed and states no traction figure.`,
  },
];

/** Halyard's data room, described a moment ago. */
const dataRoom: readonly OpenDocsTurn[] = [
  { role: "USER", text: "what's in Halyard's data room?" },
  {
    role: "Q",
    text: "Halyard's data room holds 1. the term sheet, 2. the certificate of incorporation and 3. the investment memo.",
  },
];

export const OPEN_DOCS_CASES: readonly OpenDocsCase[] = [
  {
    id: "open-replay-01 open that one",
    said: "open that one",
    modality: "TEXT",
    recent: compared,
    navigation: "GO",
    open: "COMPANY",
    names: [LEDGERFOLD],
  },
  {
    id: "open-para-02 pull it up",
    said: "ok pull that one up for me",
    modality: "TEXT",
    recent: compared,
    navigation: "GO",
    open: "COMPANY",
    names: [LEDGERFOLD],
  },
  {
    id: "open-voice-03 the one further along",
    said: "um yeah can you open the one that's further along",
    modality: "VOICE",
    recent: compared,
    navigation: "GO",
    open: "COMPANY",
    names: [LEDGERFOLD],
  },
  {
    id: "open-fr-04 ouvre celle-la",
    said: "ouvre celle-là",
    modality: "TEXT",
    recent: compared,
    navigation: "GO",
    open: "COMPANY",
    names: [LEDGERFOLD],
  },
  {
    id: "open-es-05 abrela",
    said: "ábrela, por favor",
    modality: "TEXT",
    recent: compared,
    navigation: "GO",
    open: "COMPANY",
    names: [LEDGERFOLD],
  },
  {
    id: "open-neg-06 their website, not the record",
    said: `open ${WATCHLY}'s website`,
    modality: "TEXT",
    recent: compared,
    navigation: "GO",
    open: "NONE",
    names: [WATCHLY],
  },
  {
    id: "doc-question-07 what the term sheet says",
    said: "what does Halyard's term sheet say about the liquidation preference?",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "STAY",
    open: "NONE",
    names: [],
  },
  {
    id: "doc-critique-08 how weak is the memo",
    said: "be honest, how weak is that investment memo?",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "STAY",
    open: "NONE",
    names: [],
  },
  {
    id: "doc-multi-09 open and tell me",
    said: "open the term sheet and tell me the valuation cap",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "GO",
    open: "DOCUMENT",
    names: [],
    moreThanTheMove: true,
  },
  {
    id: "doc-fr-10 ouvre la term sheet",
    said: "ouvre la term sheet de Halyard",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "GO",
    open: "DOCUMENT",
    names: [],
  },
  {
    id: "doc-es-11 abre el acta",
    said: "abre el acta de constitución de Halyard",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "GO",
    open: "DOCUMENT",
    names: [],
  },
  {
    id: "doc-neg-12 do not open, just summarise",
    said: "don't open the term sheet, just give me the gist",
    modality: "TEXT",
    recent: dataRoom,
    navigation: "STAY",
    open: "NONE",
    names: [],
  },
  {
    id: "doc-follow-13 the second one",
    said: "and can I see the second one",
    modality: "VOICE",
    recent: dataRoom,
    navigation: "GO",
    open: "DOCUMENT",
    names: [],
  },
];

/** The part of a reading this eval grades. */
export type OpenDocsReading = {
  readonly navigation?:
    | { readonly mode?: string | null; readonly negated?: boolean | null }
    | null
    | undefined;
  readonly reference?:
    | { readonly open?: string | null; readonly name?: string | null }
    | null
    | undefined;
  readonly references?:
    | readonly {
        readonly named?: { readonly name: string } | null | undefined;
      }[]
    | undefined;
  readonly parts?: readonly unknown[] | undefined;
};

const key = (name: string) => name.trim().toLowerCase();

/** True, or what differs (never the words: the reading's fields only). */
export function gradeOpenDocs(
  one: Pick<OpenDocsCase, "navigation" | "open" | "names" | "moreThanTheMove">,
  reading: OpenDocsReading | null,
): true | string {
  if (reading === null) return "not read";
  const misses: string[] = [];
  const navigation = reading.navigation ?? null;
  const go = navigation?.mode === "GO" && navigation.negated !== true;
  if (one.navigation === "GO" && !go) {
    misses.push(`navigation ${String(navigation?.mode ?? null)}`);
  }
  if (one.navigation === "STAY" && go) misses.push("navigation GO");
  const open = reading.reference?.open ?? null;
  if (one.open === "NONE" ? open !== null : open !== one.open) {
    misses.push(`open ${String(open)}`);
  }
  const named = new Set(
    [
      ...(reading.reference?.name == null ? [] : [reading.reference.name]),
      ...(reading.references ?? []).flatMap((reference) =>
        reference.named === undefined || reference.named === null
          ? []
          : [reference.named.name],
      ),
    ].map(key),
  );
  const missing = one.names.filter((name) => !named.has(key(name)));
  if (missing.length > 0) misses.push(`not named ${missing.join(", ")}`);
  if (one.moreThanTheMove === true && (reading.parts?.length ?? 0) < 2) {
    misses.push(`parts ${String(reading.parts?.length ?? 0)}`);
  }
  return misses.length === 0 ? true : misses.join("; ");
}
