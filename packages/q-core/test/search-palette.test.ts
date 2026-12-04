import { describe, expect, it, vi } from "vitest";

import type {
  DiscoveredInvestorDto,
  NetworkPitchPageDto,
  PublicCardDto,
  RelationshipSummaryDto,
} from "@capital-q/contracts";

import type { ArrivalOwnContext } from "../src/arrival/own-context.js";
import {
  matchesName,
  readSearchPalette,
  type SearchPaletteReads,
} from "../src/search/public.js";

/**
 * The search palette (mobile, 4 Dec 2026; was the web's search-actions and
 * name-matches): names only among people the person already sees, a
 * stranger only by their whole @handle, videos only as disclosure shows
 * them. Synthetic ids only.
 */

const COMPANY = "c1000000-0000-4000-8000-000000000001";
const I1 = "a1000000-0000-4000-8000-000000000001";
const I2 = "a1000000-0000-4000-8000-000000000002";

const FOUNDER: ArrivalOwnContext = {
  kind: "FOUNDER",
  companyId: COMPANY,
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
  kind: "COMPANY" | "INVESTOR_ORGANISATION" = "INVESTOR_ORGANISATION",
) =>
  ({
    relationshipId: `r${id.slice(1)}`,
    counterpart: { kind, id, name },
  }) as unknown as RelationshipSummaryDto;

const investor = (id: string, name: string, photoUrl: string | null = null) =>
  ({
    investorOrganisationId: id,
    displayName: name,
    photoUrl,
  }) as unknown as DiscoveredInvestorDto;

const card = (overrides: Partial<PublicCardDto> = {}): PublicCardDto => ({
  kind: "CARD",
  handle: "savanna",
  subjectType: "INVESTOR_ORGANISATION",
  name: "Savanna Seed",
  fields: [
    { key: "hqCountry", value: "KE", scope: "public_external" },
    { key: "publicDescription", value: "Seed fund", scope: "network_visible" },
  ],
  verified: ["ORGANISATION_VERIFIED", "FOUNDER_IDENTITY_VERIFIED"],
  demoAttested: ["FOUNDER_IDENTITY_VERIFIED"],
  audience: "PUBLIC",
  indexable: true,
  ...overrides,
});

function reads(
  overrides: Partial<SearchPaletteReads> = {},
): SearchPaletteReads & {
  readonly discover: ReturnType<typeof vi.fn>;
  readonly pitches: ReturnType<typeof vi.fn>;
} {
  const discover = vi.fn(() =>
    Promise.resolve([
      investor(I1, "Savanna Seed", "https://cdn.test/i1.jpg"),
      investor(I2, "Savanna Angels"),
    ]),
  );
  const pitches = vi.fn(() =>
    Promise.resolve({ items: [], nextCursor: null } as NetworkPitchPageDto),
  );
  return {
    context: () => Promise.resolve(FOUNDER),
    ownRelationships: () => Promise.resolve([relationship(I1, "Savanna Seed")]),
    discoverInvestors: discover,
    networkPitches: pitches,
    publicCard: () => Promise.resolve(card()),
    ...overrides,
    discover,
    pitches,
  };
}

describe("search by name, among people already in view", () => {
  it("matches every word, in any case", () => {
    expect(matchesName("Savanna Seed Partners", "seed savanna")).toBe(true);
    expect(matchesName("Savanna Seed Partners", "lagoon")).toBe(false);
  });

  it("for a founder: their relationships first, then Discover's investors, once each", async () => {
    const result = await readSearchPalette(reads(), "  savanna ");
    expect(result).toEqual({
      kind: "NAMES",
      query: "savanna",
      people: [
        {
          name: "Savanna Seed",
          source: "RELATIONSHIP",
          kind: "INVESTOR",
          id: I1,
          photoUrl: "https://cdn.test/i1.jpg",
        },
        {
          name: "Savanna Angels",
          source: "DISCOVER",
          kind: "INVESTOR",
          id: I2,
          photoUrl: null,
        },
      ],
      videos: [],
    });
  });

  it("for an investor: their relationships only; the feed is not read", async () => {
    const r = reads({
      context: () => Promise.resolve(INVESTOR),
      ownRelationships: () =>
        Promise.resolve([relationship(COMPANY, "Ledgerfold", "COMPANY")]),
    });
    const result = await readSearchPalette(r, "ledgerfold");
    expect(result.kind === "NAMES" ? result.people : null).toEqual([
      {
        name: "Ledgerfold",
        source: "RELATIONSHIP",
        kind: "COMPANY",
        id: COMPANY,
        photoUrl: null,
      },
    ]);
    expect(r.discover).not.toHaveBeenCalled();
  });

  it("finds nobody for someone with no side yet, and a failed read finds nothing rather than failing", async () => {
    expect(
      await readSearchPalette(
        reads({ context: () => Promise.resolve({ kind: "NONE" }) }),
        "anyone",
      ),
    ).toEqual({ kind: "NAMES", query: "anyone", people: [], videos: [] });
    const failing = reads({
      ownRelationships: () => Promise.reject(new Error("down")),
      discoverInvestors: () => Promise.reject(new Error("down")),
      networkPitches: () => Promise.reject(new Error("down")),
    });
    expect(await readSearchPalette(failing, "savanna")).toEqual({
      kind: "NAMES",
      query: "savanna",
      people: [],
      videos: [],
    });
  });

  it("asks the network for at most three videos, as disclosure shows them", async () => {
    const r = reads({
      networkPitches: () =>
        Promise.resolve({
          items: [1, 2, 3, 4].map((n) => ({
            companyId: COMPANY,
            canonicalName: `Co ${String(n)}`,
            pitch: {
              mediaAssetId: `d1000000-0000-4000-8000-00000000000${String(n)}`,
              title: null,
              durationSeconds: 60,
            },
          })),
          nextCursor: null,
        } as unknown as NetworkPitchPageDto),
    });
    const result = await readSearchPalette(r, "co");
    expect(result.kind === "NAMES" ? result.videos.length : -1).toBe(3);
  });

  it("is EMPTY for blank text or a single character", async () => {
    const r = reads();
    expect(await readSearchPalette(r, "   ")).toEqual({ kind: "EMPTY" });
    expect(await readSearchPalette(r, "s")).toEqual({ kind: "EMPTY" });
    expect(r.pitches).not.toHaveBeenCalled();
  });
});

describe("a stranger only by their whole @handle", () => {
  it("a public viewer gets public fields only; demo attestations are not Capital Q's verification", async () => {
    const result = await readSearchPalette(
      reads({ discoverInvestors: () => Promise.resolve([]) }),
      "@Savanna",
    );
    expect(result).toEqual({
      kind: "CARD",
      card: {
        handle: "savanna",
        name: "Savanna Seed",
        subjectType: "INVESTOR_ORGANISATION",
        fields: [{ key: "hqCountry", value: "KE", scope: "public_external" }],
        verified: ["ORGANISATION_VERIFIED"],
        connect: null,
      },
    });
  });

  it("connects a founder to the one Discover investor carrying the card's name", async () => {
    const result = await readSearchPalette(
      reads({
        publicCard: () => Promise.resolve(card({ audience: "PARTICIPANT" })),
      }),
      "@savanna",
    );
    expect(result.kind === "CARD" ? result.card : null).toMatchObject({
      fields: card().fields,
      connect: { kind: "INVESTOR", id: I1 },
    });
  });

  it("connects an investor to the one relationship company carrying the card's name", async () => {
    const result = await readSearchPalette(
      reads({
        context: () => Promise.resolve(INVESTOR),
        ownRelationships: () =>
          Promise.resolve([relationship(COMPANY, "Ledgerfold", "COMPANY")]),
        publicCard: () =>
          Promise.resolve(
            card({ subjectType: "COMPANY", name: "ledgerfold ", fields: [] }),
          ),
      }),
      "@ledgerfold",
    );
    expect(result.kind === "CARD" ? result.card.connect : null).toEqual({
      kind: "COMPANY",
      id: COMPANY,
    });
  });

  it("no card, an old handle or a malformed one is NO_CARD", async () => {
    expect(
      await readSearchPalette(
        reads({ publicCard: () => Promise.resolve(null) }),
        "@nobody",
      ),
    ).toEqual({ kind: "NO_CARD", handle: "nobody" });
    expect(
      await readSearchPalette(
        reads({
          publicCard: () =>
            Promise.resolve({ kind: "REDIRECT", handle: "savanna" }),
        }),
        "@old-name",
      ),
    ).toEqual({ kind: "NO_CARD", handle: "old-name" });
    const r = reads();
    const publicCard = vi.spyOn(r, "publicCard");
    expect(await readSearchPalette(r, "@a!")).toEqual({
      kind: "NO_CARD",
      handle: "a!",
    });
    expect(publicCard).not.toHaveBeenCalled();
  });
});
