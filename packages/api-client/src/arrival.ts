import {
  ArrivalBriefingSchema,
  Q_ARRIVAL_BRIEFING_PATH,
  type ArrivalBriefingRequest,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * The arrival briefing, assembled by the Q API under the session's own
 * token (mobile phase 2). The session is a Q API session.
 */
export function getArrivalBriefing(
  session: ApiSession,
  request: ArrivalBriefingRequest,
) {
  return call(session, "POST", Q_ARRIVAL_BRIEFING_PATH, ArrivalBriefingSchema, {
    body: request,
  });
}
