import type { ModelMessage, QResultBlock } from "@capital-q/contracts";
import type {
  QAnswerRequest,
  QConversationMessage,
} from "@capital-q/q-runtime";

import { referencesNote } from "./turn-notes.js";

/**
 * C10 (live 6 Dec 2026, production ca3e04e8b, fictional investor Savanna,
 * typed from /home): "tell me about Watchly and Ledgerfold", "which of them
 * is further along?" (Ledgerfold favoured), then "open that one". The turn
 * opened Ledgerfold's page (OPEN_RECORD_PAGE), which was right; the same
 * answer said "I can't open Watchly's website from here because that
 * address isn't available in this conversation" and described Watchly.
 *
 * Root cause: the move and the answer's words had two subjects. The move
 * reached the answer only as a block (QAnswerRequest.leadBlocks, or the
 * page-move decision's blocks joined at persist time), which the answer
 * model never sees; the model picked its own subject from the conversation
 * (the first company named) and its own meaning of "open".
 *
 * Two parts, both by code:
 *   1. At the source: the record a turn opens (`openedRecord`, resolved by
 *      code through open_page) is told to the answer as its subject
 *      (openedRecordNote).
 *   2. Where the answer is assembled (answer-persist.ts): a stored answer
 *      that opens a record and whose text is about another company the
 *      person did not ask about is replaced by the plain "I've opened X."
 *      line (openedRecordMismatch). Names are matched against the records
 *      the conversation holds (its ledger, Q's cards, the opened record):
 *      record data, never a word list. A turn that opens no record page
 *      (a website, a document) is never touched.
 */

/** Record pages that stand for one company or one investor organisation. */
const COUNTERPART_PAGES: ReadonlySet<string> = new Set([
  "COMPANY",
  "COMPANY_PITCH",
  "COMPANY_ELEVATOR",
  "COMPANY_DATA_ROOM",
  "COMPANY_DECK",
  "COMPANY_TEAM",
  "COMPANY_REHEARSAL",
  "RELATIONSHIP_COMPANY",
  "RELATIONSHIP_COMPANY_MESSAGES",
  "INVESTOR",
  "INVESTOR_REHEARSAL",
  "RELATIONSHIP_INVESTOR",
  "RELATIONSHIP_INVESTOR_MESSAGES",
]);

/** A record the conversation holds by id and name. */
export type KnownRecord = { readonly id: string; readonly name: string };

/** What the opened-record check reads; all of it code's own data. */
export type OpenedRecordInput = {
  readonly content: string;
  /** The answer's blocks as stored (the move joined). */
  readonly blocks: readonly QResultBlock[] | undefined;
  /** A move already published as its own message this run, if any. */
  readonly published?: readonly QResultBlock[] | undefined;
  readonly request: Pick<
    QAnswerRequest,
    | "openedRecord"
    | "retrievalFocus"
    | "referencedCompanyIds"
    | "answerKind"
    | "compare"
  >;
  /** The person's own words this turn. */
  readonly said: string;
  readonly earlier: readonly QConversationMessage[];
};

export type OpenedRecordVerdict = {
  readonly opened: { readonly id: string; readonly name: string | null };
  /** The other records the text named that the person did not ask about. */
  readonly others: readonly string[];
  /** The line the text is replaced with. */
  readonly line: string;
};

/** The answer's own note: the record this turn opens is its subject. */
export function openedRecordNote(
  opened: NonNullable<QAnswerRequest["openedRecord"]>,
): ModelMessage {
  const name = (opened.name ?? "the record").slice(0, 120);
  return {
    role: "SYSTEM",
    content: `WHAT THIS TURN OPENED (Capital Q did it, by code, before you answer): ${name}'s page (${opened.page}, id ${opened.id}) is open on their screen now. That record is the subject of this turn: when they point ("that one", "it", "them"), they mean ${name}. Speak about ${name} only, and say in a few words that it is open; never say you could not open something, never talk about opening a website unless they asked for a website, and never describe another company unless they asked about it.`,
  };
}

/** The turn's subject notes for the answer: references, then the opened record. */
export function turnSubjectNotes(
  request: Pick<QAnswerRequest, "references" | "openedRecord">,
): ModelMessage[] {
  return [
    ...(request.references === undefined
      ? []
      : [referencesNote(request.references)]),
    ...(request.openedRecord === undefined
      ? []
      : [openedRecordNote(request.openedRecord)]),
  ];
}

/** Every record the conversation holds by id and name (ledger, cards). */
export function knownRecords(
  input: Pick<OpenedRecordInput, "request" | "earlier">,
): KnownRecord[] {
  const known: KnownRecord[] = [];
  const opened = input.request.openedRecord;
  if (opened?.name != null) known.push({ id: opened.id, name: opened.name });
  for (const entity of input.request.retrievalFocus?.ledger.entities ?? []) {
    if (
      (entity.kind === "COMPANY" || entity.kind === "INVESTOR_ORGANISATION") &&
      entity.id !== null &&
      entity.name !== null
    ) {
      known.push({ id: entity.id, name: entity.name });
    }
  }
  for (const message of input.earlier) {
    for (const block of message.blocks ?? []) {
      if (block.kind !== "ANSWER_CARDS") continue;
      for (const card of block.cards) {
        const subject = card.subject;
        const id =
          subject?.kind === "COMPANY"
            ? subject.companyId
            : subject?.kind === "INVESTOR_ORGANISATION"
              ? subject.investorOrganisationId
              : null;
        if (id !== null) known.push({ id, name: card.name });
      }
    }
  }
  return known;
}

/** The one counterpart record the blocks open; null for none or several. */
export function openedCounterpart(
  blocks: readonly QResultBlock[],
): string | null {
  const ids = new Set(
    blocks.flatMap((block) =>
      block.kind === "UI_INTENT" &&
      block.intent.kind === "OPEN_RECORD_PAGE" &&
      COUNTERPART_PAGES.has(block.intent.page)
        ? [block.intent.id.toLowerCase()]
        : [],
    ),
  );
  if (ids.size !== 1) return null;
  const [only] = ids;
  return only ?? null;
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/** The name as a whole name in the text (any case, any script's letters). */
function nameIn(name: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escaped(name.trim())}(?![\\p{L}\\p{N}])`,
    "giu",
  );
}

/**
 * A stored answer that opens one record and whose text names other records
 * the person did not ask about (not in their words, not bound by the
 * reading, not a comparison): the plain opening line replaces the text.
 * Null: nothing to correct (no record opened, its name unknown, or the
 * text keeps to it).
 */
export function openedRecordMismatch(
  input: OpenedRecordInput,
): OpenedRecordVerdict | null {
  const openedId = openedCounterpart([
    ...(input.blocks ?? []),
    ...(input.published ?? []),
  ]);
  if (openedId === null) return null;
  const known = knownRecords(input);
  const openedName =
    (input.request.openedRecord?.id.toLowerCase() === openedId
      ? input.request.openedRecord.name
      : null) ??
    known.find((record) => record.id.toLowerCase() === openedId)?.name ??
    null;
  // A comparison asks about several at once: every one named is asked.
  if (
    input.request.answerKind === "COMPARISON" ||
    (input.request.compare !== undefined && input.request.compare !== null)
  ) {
    return null;
  }
  const asked = new Set(
    (input.request.referencedCompanyIds ?? []).map((id) => id.toLowerCase()),
  );
  // The opened record's own name is taken out first, so a name inside it
  // ("Ledgerfold" in "Ledgerfold Pay") is never read as another record.
  const text =
    openedName === null
      ? input.content
      : input.content.replace(nameIn(openedName), " ");
  const others = new Map<string, string>();
  for (const record of known) {
    const id = record.id.toLowerCase();
    if (id === openedId || asked.has(id)) continue;
    if (
      openedName !== null &&
      record.name.trim().toLowerCase() === openedName.trim().toLowerCase()
    ) {
      continue;
    }
    if (record.name.trim().length < 2) continue;
    if (nameIn(record.name).test(input.said)) continue;
    if (nameIn(record.name).test(text)) others.set(id, record.name);
  }
  if (others.size === 0) return null;
  return {
    opened: { id: openedId, name: openedName },
    others: [...others.values()],
    line:
      openedName === null
        ? "I've opened it for you."
        : `I've opened ${openedName}.`,
  };
}
