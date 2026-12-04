import { z } from "zod";

import { Q_RUNS_PATH } from "./http.js";

/**
 * What a run Q was asked to prepare has come to, as one read (mobile phase
 * 3, owner 4 Dec 2026): still working, waiting for the person's approval
 * (and which one), answered (Q's last words), or failed. The Work page and
 * a phone ask this instead of folding the run and the approval queue
 * together themselves.
 *
 * The person's own, by the verified token: a run that is not theirs is
 * the same 404 as one that does not exist.
 *
 * `GET /v1/q/runs/:runId/prepared` (reads and changes nothing)
 */
export const Q_RUN_PREPARED_SUFFIX = "/prepared" as const;
export const qRunPreparedPath = (runId: string): string =>
  `${Q_RUNS_PATH}/${encodeURIComponent(runId)}${Q_RUN_PREPARED_SUFFIX}`;

/** Q's last words are cut to this many characters. */
export const Q_RUN_PREPARED_TEXT_MAX = 600;

export const QRunPreparedSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("WORKING") }).strict(),
  z
    .object({ state: z.literal("APPROVAL"), approvalId: z.string().uuid() })
    .strict(),
  z
    .object({
      state: z.literal("ANSWER"),
      /** Q's last words in the run; null when it said nothing in words. */
      text: z.string().max(Q_RUN_PREPARED_TEXT_MAX).nullable(),
      conversationId: z.string().uuid().nullable(),
    })
    .strict(),
  z.object({ state: z.literal("FAILED") }).strict(),
]);
export type QRunPrepared = z.infer<typeof QRunPreparedSchema>;
