import type { QAnswerRequest } from "@capital-q/q-runtime";

import type { MoveWithQuestion } from "./answer-turn-asks.js";

/**
 * C10 (live 6 Dec 2026, production ca3e04e8b, fictional Savanna): after
 * "tell me about Watchly and Ledgerfold" and "which of them is further
 * along?", "open that one" opened Ledgerfold's page, but the same answer
 * said "I can't open Watchly's website from here" and described Watchly.
 * The move went to the answer only as a block (`leadBlocks`); the answer
 * model was never told which record the turn opens, so it chose its own
 * subject from the conversation (the first company named) and its own
 * meaning of "open".
 *
 * Here the move that goes with the answer also names its record
 * (`openedRecord`): the answer is told that record is the subject, and the
 * stored text is held to it by code (model-gateway opened-record.ts).
 * Only the record code itself resolved and opened through open_page; never
 * a name from the words. Grants nothing.
 */
export function withMoveWithAnswer(
  request: QAnswerRequest,
  moves: MoveWithQuestion,
): QAnswerRequest {
  const leadBlocks = [...(request.leadBlocks ?? []), ...moves.blocks];
  const opened = openedRecordOf(moves);
  return opened === null || request.openedRecord !== undefined
    ? { ...request, leadBlocks }
    : { ...request, leadBlocks, openedRecord: opened };
}

/** The one record a move opens (its page, id and spoken name), or null. */
export function openedRecordOf(
  moves: MoveWithQuestion,
): NonNullable<QAnswerRequest["openedRecord"]> | null {
  const opens = moves.blocks.flatMap((block) =>
    block.kind === "UI_INTENT" && block.intent.kind === "OPEN_RECORD_PAGE"
      ? [block.intent]
      : [],
  );
  // Two records opened at once name no one subject.
  const [only] = opens;
  if (only === undefined || opens.length > 1) return null;
  return {
    page: only.page,
    id: only.id,
    name: moves.opened ?? only.title ?? null,
  };
}
