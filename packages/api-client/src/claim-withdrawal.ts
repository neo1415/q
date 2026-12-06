import {
  CLAIM_WITHDRAW_SEGMENT,
  CLAIMS_PATH,
  COMPANY_FIGURE_CONTRADICTION_SETTLE_PATH,
  COMPANY_FIGURE_CONTRADICTIONS_PATH,
  FigureContradictionsDtoSchema,
  IDEMPOTENCY_KEY_HEADER,
  SettleFigureContradictionResponseSchema,
  WithdrawClaimResponseSchema,
  type SettleFigureContradictionRequest,
  type WithdrawClaimRequest,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * `POST /v1/claims/:id/withdraw` — a founder withdraws one of their own
 * company's claims, with a reason. A new revision, never a delete. One key
 * per intent: the same on a retry, so it runs once.
 */
export function withdrawClaim(
  session: ApiSession,
  claimId: string,
  request: WithdrawClaimRequest,
  idempotencyKey: string,
) {
  return call(
    session,
    "POST",
    `${CLAIMS_PATH}/${encodeURIComponent(claimId)}${CLAIM_WITHDRAW_SEGMENT}`,
    WithdrawClaimResponseSchema,
    { body: request, headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } },
  );
}

const companyPath = (path: string, companyId: string) =>
  path.replace(":companyId", encodeURIComponent(companyId));

/**
 * A8: `GET /v1/companies/:companyId/figure-contradictions` — the founder's
 * own company figures that disagree. Anyone else's company is a 404.
 */
export function listFigureContradictions(
  session: ApiSession,
  companyId: string,
) {
  return call(
    session,
    "GET",
    companyPath(COMPANY_FIGURE_CONTRADICTIONS_PATH, companyId),
    FigureContradictionsDtoSchema,
  );
}

/**
 * A8: settle one disagreement — keep one value (the others stay in the
 * history as superseded) or let both stand. One key per intent.
 */
export function settleFigureContradiction(
  session: ApiSession,
  companyId: string,
  request: SettleFigureContradictionRequest,
  idempotencyKey: string,
) {
  return call(
    session,
    "POST",
    companyPath(COMPANY_FIGURE_CONTRADICTION_SETTLE_PATH, companyId),
    SettleFigureContradictionResponseSchema,
    { body: request, headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } },
  );
}
