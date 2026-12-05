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

type Reading = Pick<QTurnReading, "kind" | "question" | "compare"> | null;

/**
 * v62: a comparison as the reader understood it, so the answer builds the
 * comparison table whatever words asked for it; v105 adds what it weighs
 * the companies on (`basis`; null when no basis was named).
 */
export function compareOfReading(
  read: Reading,
): Pick<QAnswerRequest, "compare"> {
  return read?.compare === undefined || read.compare === null
    ? {}
    : {
        compare: {
          count: read.compare.count,
          names: [...read.compare.names],
          basis: read.compare.basis,
        },
      };
}

/**
 * A FIT reading's question, unless the same reading compares how far along
 * the companies are (v105 PROGRESS, live 2026-12-05: "which of them is
 * further along?" was ranked on mandate fit). Progress is not fit: such a
 * turn is answered from the comparison, never from a fit ranking.
 */
export function fitQuestionOfReading(
  read: Reading,
): Pick<QAnswerRequest, "fitQuestion"> {
  return read?.kind === "QUESTION_TO_Q" &&
    read.question?.kind === "FIT" &&
    read.compare?.basis !== "PROGRESS"
    ? { fitQuestion: fitQuestionOf(read.question) }
    : {};
}
