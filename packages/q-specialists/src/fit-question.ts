import type { QTurnReading } from "@capital-q/model-gateway/q";
import type { QAnswerRequest } from "@capital-q/q-runtime";

/**
 * A FIT reading's question as the answer receives it (`fitQuestion`).
 * Moved out of answer.ts with v98 (audit 2026-11-13 item 3), which adds
 * the set and the place the reading read; absent when not read.
 */
export function fitQuestionOf(
  question: NonNullable<QTurnReading["question"]>,
): NonNullable<QAnswerRequest["fitQuestion"]> {
  return {
    text: question.text,
    count: question.count ?? null,
    previous: question.discover?.previous ?? false,
    // v56: past the companies already shown ("three new ones").
    excludeShown: question.excludeShown === true,
    // Ranked against their mandate, as the reader understood it.
    mandateRelevant: question.discover?.mandateRelevant === true,
    // v90: they asked why these fit, not for the list again.
    ...(question.fitReasons === true ? { reasons: true } : {}),
    // v98: the set and the place, as read.
    ...(question.fitScope === null || question.fitScope === undefined
      ? {}
      : { scope: question.fitScope }),
    ...(question.place === null || question.place === undefined
      ? {}
      : { place: question.place }),
  };
}
