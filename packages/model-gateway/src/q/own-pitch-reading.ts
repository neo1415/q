import type { QAnswerRequest } from "@capital-q/q-runtime";

import { asksOnlyToReviewOwnPitch } from "./own-pitch-review.js";

/**
 * Audit 2026-11-13 item 16 (QA F-107, run bad4b716): a turn that reviews a
 * founder's own pitch video with no change asked never revises a document,
 * whatever the model calls. Whether a change was asked is the reading's
 * (TURN_READER `kind`, v78 `answerKind`, `askedAction`, `writingDocument`):
 * a question to Q or a look-up, with no action, no document being written
 * and no DOCUMENT answer, asks for none, in any words and any language. No
 * reader field was added: these already carry it.
 *
 * `asksAboutOwnPitch` only gates the transcript prefetch (read_company_pitches
 * through the same tools and plan the model has): latency, never a
 * decision; the model can still read it. The words of
 * `asksOnlyToReviewOwnPitch` are the no-reading fallback only (`turnKind`
 * absent: FAKE mode, an unread turn).
 */
export type ReviewReading = Pick<
  QAnswerRequest,
  "turnKind" | "answerKind" | "askedAction" | "writingDocument"
>;

const ASKS_NOTHING_DONE: ReadonlySet<string> = new Set([
  "QUESTION_TO_Q",
  "RESEARCH_REQUEST",
]);

export function reviewOnlyOfReading(
  reading: ReviewReading,
  text: string,
): boolean {
  if (reading.turnKind === undefined) return asksOnlyToReviewOwnPitch(text);
  return (
    ASKS_NOTHING_DONE.has(reading.turnKind) &&
    reading.askedAction === undefined &&
    reading.writingDocument !== true &&
    reading.answerKind !== "DOCUMENT"
  );
}

const RUNS_MAX = 256;

/**
 * The runs whose own pitch transcript was read (the prefetch), and of
 * those the ones the answer's reading settled as review-only. Bounded.
 */
export function createReviewOnlyRuns(): {
  readonly pitchRead: (runId: string) => void;
  readonly settle: (
    request: ReviewReading & { readonly runId: string },
    text: string | undefined,
  ) => void;
  readonly has: (runId: string) => boolean;
} {
  const read = new Set<string>();
  const reviewOnly = new Set<string>();
  const bounded = (set: Set<string>): void => {
    if (set.size <= RUNS_MAX) return;
    const [oldest] = set;
    if (oldest !== undefined) set.delete(oldest);
  };
  return {
    pitchRead: (runId) => {
      read.add(runId);
      bounded(read);
    },
    settle: (request, text) => {
      if (!read.has(request.runId) || text === undefined) return;
      if (reviewOnlyOfReading(request, text)) reviewOnly.add(request.runId);
      else reviewOnly.delete(request.runId);
      bounded(reviewOnly);
    },
    has: (runId) => reviewOnly.has(runId),
  };
}
