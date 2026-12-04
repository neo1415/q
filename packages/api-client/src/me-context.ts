import { Q_ME_CONTEXT_PATH, QMeContextSchema } from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * Who the person acts as, read by the Q API under the session's own token
 * (mobile phase 2). The session is a Q API session.
 */
export function getMeContext(session: ApiSession) {
  return call(session, "GET", Q_ME_CONTEXT_PATH, QMeContextSchema);
}
