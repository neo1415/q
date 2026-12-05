import {
  NETWORK_INVESTOR_PIPELINE_PATH,
  NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH,
  RelationshipNeedsYouDtoSchema,
  RelationshipPipelineDtoSchema,
  type RelationshipNeedsYouQuery,
  type RelationshipPipelineRankedQuery,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/network/relationships/needs-you` -- the Overview's "Needs you"
 * queue, every relationship's own next step and the state counts (mobile
 * page loaders, 5 Dec 2026). A founder names their own company; an
 * investor's side is their organisation's. `parts: "steps"` skips the
 * queue. Kept in its own module so a browser bundle never carries it.
 */
export function getRelationshipNeedsYou(
  session: ApiSession,
  query: RelationshipNeedsYouQuery = {},
) {
  const params = new URLSearchParams();
  if (query.companyId !== undefined) params.set("companyId", query.companyId);
  if (query.parts !== undefined) params.set("parts", query.parts);
  const search = params.toString();
  return call(
    session,
    "GET",
    `${NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH}${search === "" ? "" : `?${search}`}`,
    RelationshipNeedsYouDtoSchema,
  );
}

/**
 * The investor's pipeline in any order the API knows, ranked ones included
 * (`sort=suitability` or a Unicorn Potential view): the API ranks and
 * pages; its cursor is passed back as given.
 */
export function queryInvestorPipeline(
  session: ApiSession,
  query: RelationshipPipelineRankedQuery,
) {
  const search = new URLSearchParams(
    Object.entries(query)
      .filter((entry) => entry[1] !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
  return call(
    session,
    "GET",
    `${NETWORK_INVESTOR_PIPELINE_PATH}?${search.toString()}`,
    RelationshipPipelineDtoSchema,
  );
}
