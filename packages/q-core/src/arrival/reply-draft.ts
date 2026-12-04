import {
  isTerminalQRunStatus,
  Q_MESSAGE_TEXT_MAX_LENGTH,
  type QApprovalView,
  type QPendingApprovalList,
  type QRunReplyDraft,
  type QRunSummary,
} from "@capital-q/contracts";

/**
 * Where a reply Q was asked to draft stands (mobile, owner 4 Dec 2026):
 * the web's "Draft a reply" rule, shared with
 * `GET /v1/q/runs/:runId/reply-draft`. Pure apart from the reads its
 * caller hands in, made under the person's own token: the approval queue
 * and one approval's bound content, read only when needed.
 *
 * It reads and decides nothing: when Q prepared the message for approval,
 * the draft is that approval's exact body and `approvalId` names it, so the
 * client can decline it explicitly (the person sends the edited words
 * themselves).
 */

/** The action Q prepares when it drafts a message for approval. */
const CHAT_MESSAGE_SEND = "chat.message.send";
/** What the approval preview adds when the message also shares a file. */
const SHARES_SUFFIX = /\n\n\(shares one of your documents\)$/u;
/**
 * Q's turn when it prepared the message for approval instead of answering
 * with the text (app-actions readyToSendLine):
 * `Message Zino Aviation: "Hi …". Ready to send: approve on the card, …`.
 */
const READY_TO_SEND = /^[^:\n]{1,240}: "([\s\S]+)"\. Ready to send: [^\n]*$/u;

export interface ReplyDraftReads {
  readonly pending: () => Promise<QPendingApprovalList>;
  /** One approval as its approver may read it; null when unreadable. */
  readonly approval: (approvalId: string) => Promise<QApprovalView | null>;
}

/** Only the message body, never Q's sentence around it. */
export function replyDraftBodyOf(answer: string): string {
  const text = answer.trim();
  return READY_TO_SEND.exec(text)?.[1]?.trim() ?? text;
}

const cut = (text: string): string => text.slice(0, Q_MESSAGE_TEXT_MAX_LENGTH);

/**
 * The body of a message Q prepared for approval in this run, read from the
 * approval's exact content (the preview the approval binds to is the
 * message body), with that approval's id. Null when the run prepared none.
 */
async function preparedMessage(
  runId: string,
  reads: ReplyDraftReads,
): Promise<{ readonly text: string; readonly approvalId: string } | null> {
  const queue = await reads.pending();
  for (const item of queue.items) {
    if (item.runId !== runId) continue;
    const view = await reads.approval(item.approvalId);
    if (view === null || view.action.actionType !== CHAT_MESSAGE_SEND) {
      continue;
    }
    const preview = view.action.preview?.replace(SHARES_SUFFIX, "");
    if (preview === undefined || preview.trim() === "") continue;
    return { text: cut(preview.trim()), approvalId: item.approvalId };
  }
  return null;
}

export async function replyDraftOf(
  summary: QRunSummary,
  reads: ReplyDraftReads,
): Promise<QRunReplyDraft> {
  const conversationId = summary.conversationId ?? null;
  const ready = (
    text: string | null,
    approvalId: string | null,
  ): QRunReplyDraft => ({ state: "READY", text, approvalId, conversationId });
  // Q prepared the message for approval: the draft is its exact body
  // (waiting on any other approval, there is no draft to wait for).
  if (summary.status === "AWAITING_APPROVAL") {
    const prepared = await preparedMessage(summary.runId, reads);
    return prepared === null
      ? ready(null, null)
      : ready(prepared.text, prepared.approvalId);
  }
  if (!isTerminalQRunStatus(summary.status)) {
    return { state: "WORKING", text: null, approvalId: null, conversationId };
  }
  if (summary.status !== "COMPLETED") {
    return { state: "FAILED", text: null, approvalId: null, conversationId };
  }
  const prepared = await preparedMessage(summary.runId, reads);
  if (prepared !== null) return ready(prepared.text, prepared.approvalId);
  const answer = (summary.messages ?? [])
    .filter((message) => message.role === "Q")
    .map((message) => message.text ?? "")
    .filter((text) => text.trim() !== "")
    .at(-1);
  return ready(
    answer === undefined ? null : cut(replyDraftBodyOf(answer)),
    null,
  );
}
