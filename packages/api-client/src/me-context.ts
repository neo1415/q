import {
  Q_ME_CONTEXT_PATH,
  QMeContextSchema,
  qRunPreparedPath,
  QRunPreparedSchema,
  qRunReplyDraftPath,
  QRunReplyDraftSchema,
  qRoomCardPath,
  QRoomCardViewSchema,
  type QRoomObject,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * Who the person acts as, read by the Q API under the session's own token
 * (mobile phase 2). The session is a Q API session.
 */
export function getMeContext(session: ApiSession) {
  return call(session, "GET", Q_ME_CONTEXT_PATH, QMeContextSchema);
}

/**
 * What a run Q was asked to prepare has come to (mobile phase 3): working,
 * an approval to decide, Q's answer, or failed. A Q API session.
 */
export function getQRunPrepared(session: ApiSession, runId: string) {
  return call(session, "GET", qRunPreparedPath(runId), QRunPreparedSchema);
}

/**
 * A Q room card's content (mobile phase 3), filled by the Q API from the
 * pages' own reads as the person. A card they may not see is a 404. A Q
 * API session.
 */
export function getRoomCard(
  session: ApiSession,
  card: {
    readonly object: QRoomObject;
    readonly id: string;
    readonly title: string;
  },
) {
  return call(session, "GET", qRoomCardPath(card), QRoomCardViewSchema);
}

/**
 * A reply Q was asked to draft (mobile): working, ready (the body, and the
 * waiting approval holding Q's prepared copy, if any), or failed. Reads
 * only; the client declines that approval itself. A Q API session.
 */
export function getQRunReplyDraft(session: ApiSession, runId: string) {
  return call(session, "GET", qRunReplyDraftPath(runId), QRunReplyDraftSchema);
}
