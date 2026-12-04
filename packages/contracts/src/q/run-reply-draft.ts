import { z } from "zod";

import { Q_RUNS_PATH } from "./http.js";
import { Q_MESSAGE_TEXT_MAX_LENGTH } from "./request.js";

/**
 * A reply Q was asked to draft in a conversation (mobile, owner 4 Dec
 * 2026): still being written, written, or not to be had. One read for the
 * web's "Draft a reply" and a phone.
 *
 * The draft is only the message body. When Q prepared the message for
 * approval instead of answering with the text, `approvalId` names that
 * waiting approval: the client declines it explicitly through the approval
 * rejection route (the person sends the edited words themselves, so no
 * card should wait to send the old ones). This read never approves or
 * rejects anything.
 *
 * The person's own, by the verified token: a run that is not theirs is the
 * same 404 as one that does not exist.
 *
 * `GET /v1/q/runs/:runId/reply-draft` (reads and changes nothing)
 */
export const Q_RUN_REPLY_DRAFT_SUFFIX = "/reply-draft" as const;
export const qRunReplyDraftPath = (runId: string): string =>
  `${Q_RUNS_PATH}/${encodeURIComponent(runId)}${Q_RUN_REPLY_DRAFT_SUFFIX}`;

export const QRunReplyDraftStateSchema = z.enum(["WORKING", "READY", "FAILED"]);

export const QRunReplyDraftSchema = z
  .object({
    state: QRunReplyDraftStateSchema,
    /** The message body; null while working, on failure, or when Q wrote none. */
    text: z.string().max(Q_MESSAGE_TEXT_MAX_LENGTH).nullable(),
    /** The waiting approval that holds Q's prepared copy of the message. */
    approvalId: z.string().uuid().nullable(),
    conversationId: z.string().uuid().nullable(),
  })
  .strict();
export type QRunReplyDraft = z.infer<typeof QRunReplyDraftSchema>;
