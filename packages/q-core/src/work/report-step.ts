import type { QWorkReportDto, QWorkReportStep } from "@capital-q/contracts";

/**
 * A first-stage report's prepared next steps (chosen design 2026-10-21):
 * the rules every client and the `q.work.report.step` action share
 * (moved from the web, mobile 4 Dec 2026). Pure.
 */

/** Why a step cannot be prepared from this report, or null when it can. */
export function stepBlocked(
  step: QWorkReportStep,
  report: Pick<QWorkReportDto, "relationshipId" | "openQuestions">,
): string | null {
  if (report.relationshipId === null) {
    return "There is no conversation with them yet, so nothing can be sent.";
  }
  if (step === "QUESTIONS" && report.openQuestions.length === 0) {
    return "This report has no open questions to send.";
  }
  return null;
}

/**
 * A pass, once its note went out, also stops Q's work on that founder so Q
 * does not contact them again; a lane already finished has nothing to stop.
 */
export function stepStopsLane(
  step: QWorkReportStep,
  report: Pick<QWorkReportDto, "laneOpen">,
): boolean {
  return step === "PASS" && report.laneOpen;
}
