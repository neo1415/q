import {
  Q_EXPLORE_SEARCH_PATH,
  QExploreSearchResultSchema,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/q/explore/search?q=` — Explore's search, composed by the Q API
 * as the person (mobile loaders item 12). A Q API session.
 */
export function getExploreSearch(session: ApiSession, text: string) {
  const params = new URLSearchParams({ q: text.slice(0, 200) });
  return call(
    session,
    "GET",
    `${Q_EXPLORE_SEARCH_PATH}?${params.toString()}`,
    QExploreSearchResultSchema,
  );
}
