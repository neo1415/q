import {
  ME_PROFILE_ANSWERS_PATH,
  ProfileAnswersDtoSchema,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/me/profile/answers` — the person's onboarding answers for the
 * side they act for, with taxonomy labels, an investor's active mandate
 * and a founder's capital objective (mobile loaders item 10).
 */
export function getProfileAnswers(session: ApiSession) {
  return call(session, "GET", ME_PROFILE_ANSWERS_PATH, ProfileAnswersDtoSchema);
}
