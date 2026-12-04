import { z } from "zod";

import { ChatMessageBodySchema } from "../http/communication.js";

/**
 * One of a first-stage report's prepared next steps, sent on the person's
 * own yes (mobile, owner 4 Dec 2026; ADR 0040 app action
 * `q.work.report.step`): the words go to the founder in the person's own
 * conversation with them, and a pass also stops Q's work on that founder.
 *
 * The relationship is never input: it is read again from the person's own
 * report (their delegation and lane, by the verified token). Another
 * person's report is the same 404 as one that does not exist.
 *
 * `POST /v1/q/work/:delegationId/lanes/:laneId/report/steps`
 * (Idempotency-Key required: the same key is the same message)
 */
export const Q_WORK_LANE_REPORT_STEPS_PATH =
  "/v1/q/work/:delegationId/lanes/:laneId/report/steps" as const;
export const qWorkLaneReportStepsPath = (
  delegationId: string,
  laneId: string,
): string =>
  Q_WORK_LANE_REPORT_STEPS_PATH.replace(
    ":delegationId",
    encodeURIComponent(delegationId),
  ).replace(":laneId", encodeURIComponent(laneId));

/** Ask for a call, send the open questions, or pass politely. */
export const QWorkReportStepSchema = z.enum(["CALL", "QUESTIONS", "PASS"]);
export type QWorkReportStep = z.infer<typeof QWorkReportStepSchema>;

export const QWorkReportStepRequestSchema = z
  .object({
    step: QWorkReportStepSchema,
    /** The words exactly as the person approved them (an edit is what goes). */
    body: ChatMessageBodySchema,
  })
  .strict();
export type QWorkReportStepRequest = z.infer<
  typeof QWorkReportStepRequestSchema
>;

export const QWorkReportStepResultSchema = z
  .object({
    sent: z.literal(true),
    /** A pass: whether Q's work on that founder was stopped (best effort). */
    stopped: z.boolean(),
  })
  .strict();
export type QWorkReportStepResult = z.infer<typeof QWorkReportStepResultSchema>;
