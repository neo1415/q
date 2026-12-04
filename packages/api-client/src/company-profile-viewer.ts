import {
  COMPANIES_PATH,
  COMPANY_FOUNDERS_SEGMENT,
  COMPANY_PROFILE_VIEWER_SEGMENT,
  CompanyFounderListDtoSchema,
  CompanyProfileViewerDtoSchema,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/companies/:companyId/profile/viewer` — the reader's own
 * standing with a company (interest, relationship, questions route,
 * diligence titles, calls, sector labels, arrival facts). Not-found
 * exactly where the profile is.
 */
export function getCompanyProfileViewer(
  session: ApiSession,
  companyId: string,
) {
  return call(
    session,
    "GET",
    `${COMPANIES_PATH}/${encodeURIComponent(companyId)}${COMPANY_PROFILE_VIEWER_SEGMENT}`,
    CompanyProfileViewerDtoSchema,
  );
}

/** `GET /v1/companies/:companyId/founders` — the founders' pages this reader may open, in one read. */
export function listCompanyFounders(session: ApiSession, companyId: string) {
  return call(
    session,
    "GET",
    `${COMPANIES_PATH}/${encodeURIComponent(companyId)}${COMPANY_FOUNDERS_SEGMENT}`,
    CompanyFounderListDtoSchema,
  );
}
