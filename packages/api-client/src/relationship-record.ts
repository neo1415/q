import {
  CompanySideRelationshipRecordSchema,
  InvestorSideRelationshipRecordSchema,
  NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH,
  NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/network/companies/:companyId/relationship/record` -- the
 * caller's investor organisation's record with one company (mobile page
 * loaders, 5 Dec 2026). A 404 is "not yours to see" and "none" alike.
 * Kept in its own module so a browser bundle never carries its schemas.
 */
export function getInvestorSideRelationshipRecord(
  session: ApiSession,
  companyId: string,
) {
  return call(
    session,
    "GET",
    NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH.replace(
      ":companyId",
      encodeURIComponent(companyId),
    ),
    InvestorSideRelationshipRecordSchema,
  );
}

/**
 * `GET /v1/network/investors/:investorOrganisationId/relationship/record
 * ?companyId=` -- a founder's own company's record with one investor.
 */
export function getCompanySideRelationshipRecord(
  session: ApiSession,
  query: {
    readonly investorOrganisationId: string;
    readonly companyId: string;
  },
) {
  const params = new URLSearchParams({ companyId: query.companyId });
  return call(
    session,
    "GET",
    `${NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH.replace(
      ":investorOrganisationId",
      encodeURIComponent(query.investorOrganisationId),
    )}?${params.toString()}`,
    CompanySideRelationshipRecordSchema,
  );
}
