import {
  isTerminalQRunStatus,
  Q_RUN_PREPARED_TEXT_MAX,
  type QPendingApprovalList,
  type QRunPrepared,
  type QRunSummary,
} from "@capital-q/contracts";

/**
 * What a run Q was asked to prepare has come to (mobile phase 3): the Work
 * page's rule, shared with `GET /v1/q/runs/:runId/prepared`. Pure: the
 * caller reads the run and, only when it is needed, the person's own
 * approval queue, both under the person's own token.
 *
 * A run waiting on approval, or finished, whose action sits in the queue is
 * APPROVAL (the person decides it there). A failed or expired run is
 * FAILED. A run waiting for input, or finished, is ANSWER with Q's last
 * words. Anything else is still WORKING.
 */
export async function preparedOf(
  summary: QRunSummary,
  pending: () => Promise<QPendingApprovalList>,
): Promise<QRunPrepared> {
  if (
    summary.status === "AWAITING_APPROVAL" ||
    isTerminalQRunStatus(summary.status)
  ) {
    const queue = await pending();
    const card = queue.items.find((item) => item.runId === summary.runId);
    if (card !== undefined) {
      return { state: "APPROVAL", approvalId: card.approvalId };
    }
  }
  if (summary.status === "FAILED" || summary.status === "EXPIRED") {
    return { state: "FAILED" };
  }
  if (
    summary.status === "AWAITING_INPUT" ||
    isTerminalQRunStatus(summary.status)
  ) {
    const said = [...(summary.messages ?? [])]
      .reverse()
      .find((message) => message.role === "Q" && message.text);
    return {
      state: "ANSWER",
      text:
        said?.role === "Q" && said.text !== undefined
          ? said.text.slice(0, Q_RUN_PREPARED_TEXT_MAX)
          : null,
      conversationId: summary.conversationId ?? null,
    };
  }
  return { state: "WORKING" };
}
