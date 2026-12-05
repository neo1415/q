import { describe, expect, it, vi } from "vitest";

import type {
  DiscoveredInvestorDto,
  ExploreSearchDto,
  ExploreTileDto,
  RelationshipSummaryDto,
} from "@capital-q/contracts";

import type { ArrivalOwnContext } from "../src/arrival/own-context.js";
import {
  parseExploreQuery,
  readExploreSearch,
  relatedExploreSearches,
  type ExploreSearchReads,
} from "../src/search/public.js";

/**
 * Explore's search (mobile page loaders item 12; was the web's
 * `loadExploreSearch` and `explore-search-view` parse): chips from the
 * query, the index's answers, and names only among people the person
 * already sees. Synthetic ids only.
 */

const sector = (n: number) =>
  `5ec70000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SECTORS = [
  { nodeId: sector(1), label: "Health" },
  { nodeId: sector(4), label: "Payments" },
  { nodeId: sector(5), label: "Agri finance" },
];
const COUNTRIES = [
  { code: "NG", name: "Nigeria" },
  { code: "KE", name: "Kenya" },
];

const C1 = "c1000000-0000-4000-8000-000000000001";
const C2 = "c1000000-0000-4000-8000-000000000002";
const I1 = "a1000000-0000-4000-8000-000000000001";
const I2 = "a1000000-0000-4000-8000-000000000002";

const FOUNDER: ArrivalOwnContext = {
  kind: "FOUNDER",
  companyId: C2,
  label: null,
};
const INVESTOR: ArrivalOwnContext = {
  kind: "INVESTOR",
  investorOrganisationId: I1,
  label: null,
};

const relationship = (
  id: string,
  name: string,
  kind: "COMPANY" | "INVESTOR_ORGANISATION",
  photoUrl: string | null = null,
) =>
  ({
    relationshipId: `r${id.slice(1)}`,
    counterpart: { kind, id, name, photoUrl },
  }) as unknown as RelationshipSummaryDto;

const tile = (
  companyId: string,
  sectorNodeIds: string[],
  country: string | null,
) =>
  ({
    companyId,
    canonicalName: "Tally Pay",
    shortDescription: null,
    headquartersCountry: country,
    currentStageCode: "seed",
    sectorNodeIds,
  }) as unknown as ExploreTileDto;

function reads(
  context: ArrivalOwnContext,
  overrides: Partial<ExploreSearchReads> = {},
): ExploreSearchReads & { readonly index: ReturnType<typeof vi.fn> } {
  const index = vi.fn((): Promise<ExploreSearchDto> =>
    Promise.resolve({
      query: "pay",
      companies: [
        {
          companyId: C1,
          canonicalName: "Tally Pay",
          shortDescription: "Payments for farms",
          headquartersCountry: "NG",
          currentStageCode: "seed",
        },
      ],
      pitches: [tile(C1, [sector(4)], "NG")],
    }),
  );
  return {
    context: () => Promise.resolve(context),
    ownRelationships: () =>
      Promise.resolve([
        relationship(C1, "Tally Pay", "COMPANY"),
        relationship(C2, "PayGrid", "COMPANY", "https://cdn.test/c2.jpg"),
        relationship(I1, "Paystone Capital", "INVESTOR_ORGANISATION"),
        relationship(I2, "Savanna Seed", "INVESTOR_ORGANISATION"),
      ]),
    discoverInvestors: () =>
      Promise.resolve([
        {
          investorOrganisationId: I1,
          displayName: "Paystone Capital",
          photoUrl: "https://cdn.test/dup.jpg",
        },
        {
          investorOrganisationId: "a1000000-0000-4000-8000-000000000003",
          displayName: "Payfront Ventures",
          photoUrl: null,
        },
      ] as unknown as DiscoveredInvestorDto[]),
    sectors: () => Promise.resolve(SECTORS),
    index,
    ...overrides,
  } as ExploreSearchReads & { readonly index: ReturnType<typeof vi.fn> };
}

describe("parseExploreQuery", () => {
  it("reads a query into removable chips, deterministically", () => {
    const parsed = parseExploreQuery(
      "seed payments Nigeria",
      SECTORS,
      COUNTRIES,
    );
    expect(parsed.chips.map((c) => [c.kind, c.code, c.label])).toEqual([
      ["STAGE", "seed", null],
      ["SECTOR", sector(4), "Payments"],
      ["COUNTRY", "NG", "Nigeria"],
    ]);
    expect(parsed.sectorNodeIds).toEqual([sector(4)]);
    expect(parsed.chips[1]?.without).toBe("seed Nigeria");
    // Stage words stay in the text; sectors leave it.
    expect(parsed.text).toBe("nigeria seed");
  });

  it("longer sector names win, and very short ones are never read", () => {
    const parsed = parseExploreQuery(
      "agri finance in kenya",
      SECTORS,
      COUNTRIES,
    );
    expect(parsed.chips.map((c) => c.label)).toEqual(["Agri finance", "Kenya"]);
  });
});

describe("relatedExploreSearches", () => {
  it("from the results' own declared facts, at most three, never the query", () => {
    const related = relatedExploreSearches(
      [
        tile(C1, [sector(4)], "NG"),
        tile(C1, [sector(4)], "NG"),
        tile(C2, [sector(1)], null),
        tile(C2, ["5ec70000-0000-4000-8000-999999999999"], "KE"),
        tile(C2, [sector(5)], "KE"),
        tile(C2, [sector(1)], "KE"),
      ],
      SECTORS,
      COUNTRIES,
      "health",
    );
    expect(related).toEqual([
      { sectorNodeId: sector(4), sectorLabel: "Payments", countryCode: "NG" },
      {
        sectorNodeId: sector(5),
        sectorLabel: "Agri finance",
        countryCode: "KE",
      },
      { sectorNodeId: sector(1), sectorLabel: "Health", countryCode: "KE" },
    ]);
  });
});

describe("readExploreSearch", () => {
  it("a founder: index companies, their own relationships and Discover investors by name, once each", async () => {
    const r = reads(FOUNDER);
    const result = await readExploreSearch(r, "  pay ", COUNTRIES);
    expect(r.index).toHaveBeenCalledWith("pay", []);
    expect(result.query).toBe("pay");
    expect(result.companies).toEqual([
      expect.objectContaining({ companyId: C1, source: "INDEX" }),
      expect.objectContaining({
        companyId: C2,
        source: "RELATIONSHIP",
        photoUrl: "https://cdn.test/c2.jpg",
      }),
    ]);
    expect(result.investors.map((i) => [i.name, i.source])).toEqual([
      ["Paystone Capital", "RELATIONSHIP"],
      ["Payfront Ventures", "DISCOVER"],
    ]);
    expect(result.people.map((p) => p.name)).toEqual([
      "Tally Pay",
      "PayGrid",
      "Paystone Capital",
    ]);
    expect(result.related).toEqual([
      { sectorNodeId: sector(4), sectorLabel: "Payments", countryCode: "NG" },
    ]);
  });

  it("an investor is never shown Discover's investors", async () => {
    const discoverInvestors = vi.fn(() => Promise.resolve([]));
    const result = await readExploreSearch(
      reads(INVESTOR, { discoverInvestors }),
      "pay",
      COUNTRIES,
    );
    expect(discoverInvestors).not.toHaveBeenCalled();
    expect(result.investors.every((i) => i.source === "RELATIONSHIP")).toBe(
      true,
    );
  });

  it("no context, or relationships unreadable: the index only, no names", async () => {
    for (const r of [
      reads({ kind: "NONE" }),
      reads(INVESTOR, {
        ownRelationships: () => Promise.reject(new Error("x")),
      }),
    ]) {
      const result = await readExploreSearch(r, "pay", COUNTRIES);
      expect(result.people).toEqual([]);
      expect(result.companies.map((c) => c.source)).toEqual(["INDEX"]);
    }
  });

  it("sector words unreadable: no sector chips; the index failing fails the search", async () => {
    const quiet = await readExploreSearch(
      reads(FOUNDER, { sectors: () => Promise.reject(new Error("x")) }),
      "payments",
      COUNTRIES,
    );
    expect(quiet.chips).toEqual([]);
    await expect(
      readExploreSearch(
        reads(FOUNDER, { index: () => Promise.reject(new Error("down")) }),
        "pay",
        COUNTRIES,
      ),
    ).rejects.toThrow("down");
  });
});
