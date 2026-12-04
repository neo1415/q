import {
  ApiProblemError,
  createReadinessBlueprint,
  discoverInvestors,
  getCapitalLedger,
  getChatThread,
  getCompanyAssumptions,
  getCompanyDataRoom,
  getCompanyDeck,
  getCompanyProfile,
  getDiscoveredInvestor,
  getDocumentAccess,
  getFitCompare,
  getGateqInbox,
  getGateqInboxItem,
  getInvestorGates,
  getQWork,
  getReadiness,
  getRelationshipWithCompany,
  getRelationshipWithInvestor,
  getRequestInbox,
  getThesisReading,
  listGateways,
  listSavedCompanies,
  type ApiSession,
} from "@capital-q/api-client";
import type { QRoomCardView } from "@capital-q/contracts";
import {
  resolveOwnContextFrom,
  type ArrivalOwnContext,
} from "@capital-q/q-core/arrival";
import {
  readRoomCard,
  type RoomCardReads,
  type RoomCardRequest,
} from "@capital-q/q-core/room";

import { boundedFetch, ownContextReadsFor } from "./me-context.js";

/**
 * The Q room cards, filled by the Q API (mobile phase 3, owner 4 Dec 2026),
 * so a phone and the web show the same card.
 *
 * Every read is its owner's public route under the person's own bearer
 * token, exactly as the web's room read them: the Capital Q API's over
 * HTTP, and the Q API's own routes (Q work, the thesis reading, the fit
 * comparison, the plan-gated Blueprint) in process through Fastify
 * `inject`, so the same authentication, Context Firewall, plan and role
 * checks run as for any caller. Nothing here takes an actor, tenant or
 * organisation from the request: the token (and the person's own
 * organisation selection header, which every owner checks again) is the
 * only identity. The composition is q-core's `readRoomCard`. No model.
 */

/** The Capital Q API's own per-request bound. */
const API_TIMEOUT_MS = 6_000;
/** The Q API's own routes, answered in process, get the same bound. */
const OWN_TIMEOUT_MS = 6_000;

/** An in-process fetch that gives up after `ms` (inject takes no signal). */
export function boundedOwnFetch(base: typeof fetch, ms: number): typeof fetch {
  return (url, init) =>
    new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("room card read timed out"));
      }, ms);
      base(url, init).then(
        (response) => {
          clearTimeout(timer);
          resolve(response);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
}

/** The reads a card is made of, each the web's own read for this person. */
export function roomCardReadsFor(input: {
  readonly api: ApiSession;
  readonly q: ApiSession;
}): RoomCardReads {
  const { api, q } = input;
  let context: Promise<ArrivalOwnContext> | null = null;
  return {
    // The one own-context rule the web and `GET /v1/q/me/context` share.
    context: () => (context ??= resolveOwnContextFrom(ownContextReadsFor(api))),
    readiness: () => getReadiness(api),
    assumptions: (companyId) => getCompanyAssumptions(api, companyId),
    thesis: () => getThesisReading(q),
    savedCompanyIds: async () => (await listSavedCompanies(api)).companyIds,
    fitCompare: (companyIds) => getFitCompare(q, [...companyIds]),
    requestInbox: (companyId) => getRequestInbox(api, companyId),
    dataRoom: (companyId) => getCompanyDataRoom(api, companyId),
    documentAccess: (documentId) => getDocumentAccess(api, documentId),
    blueprint: async (companyId, horizonMonths) => {
      try {
        const blueprint = await createReadinessBlueprint(q, {
          companyId,
          horizonMonths,
        });
        return { kind: "READY", blueprint };
      } catch (error) {
        // Not on their plan (or not built here): say so, never a sample.
        if (
          error instanceof ApiProblemError &&
          (error.code === "ENTITLEMENT_REQUIRED" ||
            error.code === "NOT_IMPLEMENTED")
        ) {
          return { kind: "NOT_ON_PLAN" };
        }
        return { kind: "UNAVAILABLE" };
      }
    },
    discoveredInvestor: (id) => getDiscoveredInvestor(api, id),
    investorGates: (ids) => getInvestorGates(api, [...ids]),
    investorSlate: () => discoverInvestors(api),
    companyProfile: (companyId) => getCompanyProfile(api, companyId),
    companyDeck: (companyId) => getCompanyDeck(api, companyId),
    relationshipWithCompany: (companyId) =>
      getRelationshipWithCompany(api, companyId),
    relationshipWithInvestor: (id) => getRelationshipWithInvestor(api, id),
    chatThread: (relationshipId) => getChatThread(api, relationshipId),
    work: (delegationId) => getQWork(q, delegationId),
    capitalLedger: (companyId) => getCapitalLedger(api, companyId),
    gateways: (id) => listGateways(api, id),
    gateqInbox: (gatewayId, box) => getGateqInbox(api, gatewayId, box),
    gateqInboxItem: (gatewayId, applicationId) =>
      getGateqInboxItem(api, gatewayId, applicationId),
  };
}

/** `GET /v1/q/room/cards/:object/:id` for the verified token's person. */
export type RoomCardReader = (input: {
  readonly accessToken: string;
  /** The person's own organisation selection, checked again by owners. */
  readonly organisationId?: string | undefined;
  readonly request: RoomCardRequest;
  /** The Q API's own routes, answered in process under the same token. */
  readonly ownFetch: typeof fetch;
}) => Promise<QRoomCardView | null>;

export function createRoomCardReader(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
): RoomCardReader {
  return (input) => {
    const selection =
      input.organisationId === undefined
        ? {}
        : { organisationId: input.organisationId };
    const api: ApiSession = {
      baseUrl: apiBaseUrl,
      accessToken: input.accessToken,
      fetch: boundedFetch(fetchImpl ?? fetch, API_TIMEOUT_MS),
      ...selection,
    };
    // The base is never used to leave the process: ownFetch serves it.
    const q: ApiSession = {
      baseUrl: "http://q-api.internal",
      accessToken: input.accessToken,
      fetch: boundedOwnFetch(input.ownFetch, OWN_TIMEOUT_MS),
      ...selection,
    };
    return readRoomCard(roomCardReadsFor({ api, q }), input.request);
  };
}
