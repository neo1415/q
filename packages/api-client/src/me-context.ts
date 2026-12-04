import {
  Q_ME_CONTEXT_PATH,
  QMeContextSchema,
  qRunPreparedPath,
  QRunPreparedSchema,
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
