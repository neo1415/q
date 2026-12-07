import {
  COMPANY_FIGURE_PUBLICATIONS_PATH,
  COMPANY_FIGURE_PUBLISH_PATH,
  COMPANY_FIGURE_WITHDRAW_PATH,
  COMPANY_PUBLISHED_FIGURES_PATH,
  FigurePublicationResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  OwnFiguresDtoSchema,
  PublishedFiguresDtoSchema,
  type PublishFigureRequest,
  type WithdrawFigureRequest,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

const companyPath = (path: string, companyId: string) =>
  path.replace(":companyId", encodeURIComponent(companyId));

/**
 * A8 publish route (ADR 0083): the founder's own figures, with who reads
 * each now. Anyone else's company is a 404.
 */
export function listOwnFigures(session: ApiSession, companyId: string) {
  return call(
    session,
    "GET",
    companyPath(COMPANY_FIGURE_PUBLICATIONS_PATH, companyId),
    OwnFiguresDtoSchema,
  );
}

/** Show one figure to the network or one relationship, exactly as bound. */
export function publishFigure(
  session: ApiSession,
  companyId: string,
  request: PublishFigureRequest,
  idempotencyKey: string,
) {
  return call(
    session,
    "POST",
    companyPath(COMPANY_FIGURE_PUBLISH_PATH, companyId),
    FigurePublicationResponseSchema,
    { body: request, headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } },
  );
}

/** Make a published figure private to the company again (a new revision). */
export function withdrawFigure(
  session: ApiSession,
  companyId: string,
  request: WithdrawFigureRequest,
  idempotencyKey: string,
) {
  return call(
    session,
    "POST",
    companyPath(COMPANY_FIGURE_WITHDRAW_PATH, companyId),
    FigurePublicationResponseSchema,
    { body: request, headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } },
  );
}

/** An investor: the company-stated figures this company showed them. */
export function listPublishedFigures(session: ApiSession, companyId: string) {
  return call(
    session,
    "GET",
    companyPath(COMPANY_PUBLISHED_FIGURES_PATH, companyId),
    PublishedFiguresDtoSchema,
  );
}
