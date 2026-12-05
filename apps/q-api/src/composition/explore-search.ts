import {
  exploreSearch,
  listTaxonomyNodes,
  type ApiSession,
} from "@capital-q/api-client";
import type { QExploreSearchResult } from "@capital-q/contracts";
import {
  readExploreSearch,
  type CountryWord,
  type ExploreSearchReads,
} from "@capital-q/q-core/search";
import { ISO_COUNTRIES } from "@capital-q/taxonomy/countries";

import { boundedFetch } from "./me-context.js";
import { searchPaletteReadsFor } from "./search-palette.js";

/**
 * Explore's search, read by the Q API (mobile page loaders item 12; was the
 * web's `loadExploreSearch`), so a phone and the web find the same results.
 * The composition is q-core's `readExploreSearch`; every read is the
 * Capital Q API's own route under the person's own bearer token, and the
 * context, relationship and Discover reads are the search palette's own.
 * Nothing here takes an actor, tenant or organisation from the request.
 */

const API_TIMEOUT_MS = 6_000;

const COUNTRIES: readonly CountryWord[] = ISO_COUNTRIES.map((country) => ({
  code: country.iso,
  name: country.name,
}));

export function exploreSearchReadsFor(api: ApiSession): ExploreSearchReads {
  const palette = searchPaletteReadsFor(api);
  return {
    context: palette.context,
    ownRelationships: palette.ownRelationships,
    discoverInvestors: palette.discoverInvestors,
    sectors: () =>
      listTaxonomyNodes(api, "industry", { status: "ACTIVE", limit: 100 }).then(
        (page) =>
          page.items.map((node) => ({
            nodeId: node.id,
            label: node.displayName,
          })),
      ),
    index: (text, sectorNodeIds) => exploreSearch(api, { text, sectorNodeIds }),
  };
}

/** `GET /v1/q/explore/search?q=` for the verified token's person. */
export type ExploreSearchReader = (input: {
  readonly accessToken: string;
  readonly organisationId?: string | undefined;
  readonly text: string;
}) => Promise<QExploreSearchResult>;

export function createExploreSearchReader(
  apiBaseUrl: string,
  fetchImpl?: typeof fetch,
): ExploreSearchReader {
  return (input) => {
    const api: ApiSession = {
      baseUrl: apiBaseUrl,
      accessToken: input.accessToken,
      fetch: boundedFetch(fetchImpl ?? fetch, API_TIMEOUT_MS),
      ...(input.organisationId === undefined
        ? {}
        : { organisationId: input.organisationId }),
    };
    return readExploreSearch(exploreSearchReadsFor(api), input.text, COUNTRIES);
  };
}
