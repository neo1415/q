import {
  ApiProblemError,
  discoverInvestors,
  getPublicHandle,
  listCompanyRelationships,
  listInvestorRelationships,
  listNetworkPitches,
  type ApiSession,
} from "@capital-q/api-client";
import type { QSearchPaletteResult } from "@capital-q/contracts";
import {
  resolveOwnContextFrom,
  type ArrivalOwnContext,
} from "@capital-q/q-core/arrival";
import {
  readSearchPalette,
  type SearchPaletteReads,
} from "@capital-q/q-core/search";

import { boundedFetch, ownContextReadsFor } from "./me-context.js";

/**
 * The search palette, read by the Q API (mobile, 4 Dec 2026; was the web's
 * search-actions.ts), so a phone and the web find the same people.
 *
 * Every read is the Capital Q API's own public route under the person's
 * own bearer token (and their organisation selection, which every owner
 * checks again), exactly as the web read them: their own relationships,
 * their Discover's investors, the network pitches disclosure shows them,
 * and a card by its whole handle in their audience. Nothing here takes an
 * actor, tenant or organisation from the request. The composition is
 * q-core's `readSearchPalette`. No model.
 */

/** The Capital Q API's own per-request bound. */
const API_TIMEOUT_MS = 6_000;

/** The reads a palette answer is made of, each the web's own for this person. */
export function searchPaletteReadsFor(api: ApiSession): SearchPaletteReads {
  let context: Promise<ArrivalOwnContext> | null = null;
  let slate: ReturnType<SearchPaletteReads["discoverInvestors"]> | null = null;
  let relationships: ReturnType<SearchPaletteReads["ownRelationships"]> | null =
    null;
  return {
    // The one own-context rule the web and `GET /v1/q/me/context` share.
    context: () => (context ??= resolveOwnContextFrom(ownContextReadsFor(api))),
    ownRelationships: (own) =>
      (relationships ??= (
        own.kind === "FOUNDER"
          ? listCompanyRelationships(api, own.companyId)
          : own.kind === "INVESTOR"
            ? listInvestorRelationships(api)
            : Promise.resolve({ items: [] })
      ).then(
        (list) => list.items,
        () => null,
      )),
    discoverInvestors: () =>
      (slate ??= discoverInvestors(api).then((page) => page.items)),
    networkPitches: (text, limit) => listNetworkPitches(api, { text, limit }),
    publicCard: async (handle) => {
      try {
        return await getPublicHandle(api, handle);
      } catch (error: unknown) {
        // Unknown, malformed and without a live card are one answer.
        if (error instanceof ApiProblemError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
  };
}

/** `GET /v1/q/search/palette?q=` for the verified token's person. */
export type SearchPaletteReader = (input: {
  readonly accessToken: string;
  /** The person's own organisation selection, checked again by owners. */
  readonly organisationId?: string | undefined;
  readonly text: string;
}) => Promise<QSearchPaletteResult>;

export function createSearchPaletteReader(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
): SearchPaletteReader {
  return (input) => {
    const api: ApiSession = {
      baseUrl: apiBaseUrl,
      accessToken: input.accessToken,
      fetch: boundedFetch(fetchImpl ?? fetch, API_TIMEOUT_MS),
      ...(input.organisationId === undefined
        ? {}
        : { organisationId: input.organisationId }),
    };
    return readSearchPalette(searchPaletteReadsFor(api), input.text);
  };
}
