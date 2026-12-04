"use server";

import { z } from "zod";

import { ApiProblemError, sendQWorkReportStep } from "@capital-q/api-client";
import { QWorkReportStepRequestSchema } from "@capital-q/contracts";

import { apiSession } from "@/features/q/context";

/**
 * Sends one of the first-stage report's prepared next steps on the
 * person's yes (Prepare, Recommend, your yes, Execute). The browser sends
 * the words exactly as shown and a key made once for those words. The API
 * action `q.work.report.step` (mobile, 4 Dec 2026) reads the relationship
 * again from the person's own report, never from the browser, applies the
 * step's rules, sends through the chat service (which decides whether they
 * are a party) and, on a pass, stops Q's work on that founder.
 */

export type ReportStepResult =
  | { readonly ok: true; readonly stopped: boolean }
  | { readonly ok: false; readonly message: string };

const Input = z
  .object({
    delegationId: z.string().uuid(),
    laneId: z.string().uuid(),
    key: z
      .string()
      .min(8)
      .max(120)
      .regex(/^[A-Za-z0-9:_-]+$/),
  })
  .extend(QWorkReportStepRequestSchema.shape);

export async function sendReportStepAction(
  raw: unknown,
): Promise<ReportStepResult> {
  const parsed = Input.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Write the message before sending it." };
  }
  const input = parsed.data;
  const api = await apiSession();
  if (api === null) {
    return { ok: false, message: "Your session ended. Sign in again." };
  }
  try {
    const result = await sendQWorkReportStep(
      api,
      input.delegationId,
      input.laneId,
      { step: input.step, body: input.body },
      `web:report:${input.key}`,
    );
    return { ok: true, stopped: result.stopped };
  } catch (error: unknown) {
    if (error instanceof ApiProblemError && error.status === 404) {
      return { ok: false, message: "This report isn't available any more." };
    }
    return {
      ok: false,
      message:
        error instanceof ApiProblemError &&
        error.status < 500 &&
        error.problem?.detail !== undefined
          ? error.problem.detail
          : "That didn't send. Nothing went out; try again.",
    };
  }
}
