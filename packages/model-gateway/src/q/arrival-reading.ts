import type { QAnswerRequest } from "@capital-q/q-runtime";

import type { ArrivalReply } from "./arrival-answer.js";
import { sameCompanyName } from "./subject-reading.js";

/**
 * Audit 2026-11-13 item 15: a follow-up on what Q said on arrival ("what's
 * the request?", "did they accept the time?") or on a Q Daily story ("give
 * me the gist") is answered by code from the Arrival Snapshot only when
 * the turn's READING is that follow-up. The prepare that finds code's
 * reply is warmed before the turn is read, so the reply is found from the
 * words (arrival-answer.ts, daily-follow-up.ts) and the answer, which holds
 * the reading, keeps it only where the reading agrees:
 *
 * - a question to Q (TURN_READER `kind`), in one part (`askParts`), that is
 *   not a comparison or a fit question, of no question kind other than
 *   their own records or progress (`question.kind`);
 * - not bound to cards Q showed (`fromShown`, the places and follow-up
 *   company the reading bound): those are the card's;
 * - not taking up an offer code recorded with Q's last turn
 *   (`acceptsOffer` with `offerTaken`): that offer is done exactly (C3). A
 *   yes to Q's own arrival or Daily words (no recorded offer) may stand;
 * - whom: when the reading names someone (`namedOther`) or bound its
 *   references to records (`reference` names), the arrival item must be
 *   theirs; a Daily story is never a named record.
 *
 * Otherwise the reply is dropped and the full path answers. The words
 * still choose which aspect is answered (request, their message, the
 * meeting, open the chat): a closed set the reading may only veto. With no
 * reading at all (`turnKind` absent: FAKE mode, an unread turn) the words
 * decide, unchanged. `dailyLaneOf` (q-specialists fast-lane.ts) stays the
 * one pre-reader lane: an exact Daily form, one sentence of 60 characters
 * or less, right after Q's own Daily line; it reaches here as the question
 * kind DAILY_FOLLOW_UP, and only a Daily reply stands for it.
 *
 * Tradeoff: a reply found before the reading skipped the prefetch reads
 * and memory recall; when the reading vetoes it, the full path answers
 * without them (the model reads what it needs through its own tools).
 */
export type ArrivalReading = Pick<
  QAnswerRequest,
  | "turnKind"
  | "questionKind"
  | "acceptsOffer"
  | "offerTaken"
  | "answersFromShown"
  | "followUpCompanyId"
  | "referencedCompanyIds"
  | "namedOther"
  | "referenceReading"
  | "askParts"
  | "compare"
  | "fitQuestion"
>;

/** Question kinds an arrival or Daily follow-up may be read as. */
const FOLLOW_UP_KINDS: ReadonlySet<string> = new Set([
  "THEIR_OWN_RECORDS",
  "PROGRESS",
]);

const DAILY_LANE = "DAILY_FOLLOW_UP";

function isDaily(reply: ArrivalReply): boolean {
  return reply.itemKey.startsWith("daily:");
}

/** Whether code's reply is the follow-up this reading reads. */
export function arrivalReplyStands(
  reading: ArrivalReading,
  reply: ArrivalReply,
): boolean {
  if (reading.turnKind === undefined) return true;
  // The closed-set Daily lane chose this before any reading.
  if (reading.questionKind === DAILY_LANE) return isDaily(reply);
  if (reading.turnKind !== "QUESTION_TO_Q") return false;
  if (reading.acceptsOffer === true && reading.offerTaken !== undefined) {
    return false;
  }
  if (
    reading.answersFromShown === true ||
    reading.followUpCompanyId !== undefined ||
    (reading.referencedCompanyIds?.length ?? 0) > 0
  ) {
    return false;
  }
  if (
    reading.questionKind !== undefined &&
    !FOLLOW_UP_KINDS.has(reading.questionKind)
  ) {
    return false;
  }
  if ((reading.askParts?.length ?? 0) > 1) return false;
  if (reading.compare !== undefined || reading.fitQuestion !== undefined) {
    return false;
  }
  const named = [
    ...(reading.namedOther == null ? [] : [reading.namedOther.name]),
    ...(reading.referenceReading?.names ?? []),
  ];
  if (named.length === 0) return true;
  if (isDaily(reply)) return false;
  const about = reply.about;
  return (
    about !== undefined &&
    about !== null &&
    named.some((name) => sameCompanyName(name, about))
  );
}

/** Code's reply as this turn's reading keeps it; null: the full path. */
export function arrivalReplyOfReading(
  reading: ArrivalReading,
  reply: ArrivalReply | null,
): ArrivalReply | null {
  return reply !== null && arrivalReplyStands(reading, reply) ? reply : null;
}
