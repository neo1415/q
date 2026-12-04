import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Search by name, among people already in view. The matching is the Q
 * API's (q-core `readSearchPalette`; mobile 4 Dec 2026), tested there; the
 * web keeps the word rule Explore shares, and its own words and links for
 * each match. The palette action is a thin caller of
 * `GET /v1/q/search/palette` under the person's own Q API session.
 */

const COMPANY = "c1000000-0000-4000-8000-000000000001";
const INVESTOR = "a1000000-0000-4000-8000-000000000001";
const calls: { url: string; auth: string | null }[] = [];
let answer: () => Response = () => Response.json({ kind: "EMPTY" });
let signedIn = true;

vi.mock("@/features/q/context", () => ({
  qApiSession: vi.fn(() =>
    Promise.resolve(
      signedIn
        ? {
            baseUrl: "https://q-api.example.test",
            accessToken: "tok",
            fetch: (input: RequestInfo | URL, init?: RequestInit) => {
              calls.push({
                url:
                  typeof input === "string"
                    ? input
                    : input instanceof URL
                      ? input.href
                      : input.url,
                auth: new Headers(init?.headers).get("authorization"),
              });
              return Promise.resolve(answer());
            },
          }
        : null,
    ),
  ),
}));

const { matchesName, nameMatchOf } =
  await import("@/features/search/name-matches");
const { searchPaletteAction } =
  await import("@/features/search/search-actions");

beforeEach(() => {
  calls.length = 0;
  signedIn = true;
});

describe("search by name, among people already in view", () => {
  it("matches every word, in any case", () => {
    expect(matchesName("Savanna Seed Partners", "seed savanna")).toBe(true);
    expect(matchesName("Savanna Seed Partners", "lagoon")).toBe(false);
  });

  it("words each match and links it where the person already sees it", () => {
    expect(
      nameMatchOf({
        name: "Savanna Seed",
        source: "RELATIONSHIP",
        kind: "INVESTOR",
        id: INVESTOR,
        photoUrl: "https://cdn.test/i.jpg",
      }),
    ).toEqual({
      name: "Savanna Seed",
      detail: "Your relationship",
      href: `/relationships/investor/${INVESTOR}`,
      kind: "investor",
      photoUrl: "https://cdn.test/i.jpg",
    });
    expect(
      nameMatchOf({
        name: "Ledgerfold",
        source: "RELATIONSHIP",
        kind: "COMPANY",
        id: COMPANY,
        photoUrl: null,
      }),
    ).toEqual({
      name: "Ledgerfold",
      detail: "Your relationship",
      href: `/relationships/company/${COMPANY}`,
      kind: "company",
      companyId: COMPANY,
    });
    expect(
      nameMatchOf({
        name: "Savanna Angels",
        source: "DISCOVER",
        kind: "INVESTOR",
        id: INVESTOR,
        photoUrl: null,
      }),
    ).toMatchObject({
      detail: "In your Discover",
      href: `/investors/${INVESTOR}`,
    });
  });
});

describe("searchPaletteAction calls the Q API's palette", () => {
  it("asks once under the person's own token and words the card from its fields", async () => {
    answer = () =>
      Response.json({
        kind: "CARD",
        card: {
          handle: "ledgerfold",
          name: "Ledgerfold",
          subjectType: "COMPANY",
          fields: [
            {
              key: "headquartersCity",
              value: "Nairobi",
              scope: "public_external",
            },
            {
              key: "websiteUrl",
              value: "https://www.ledgerfold.example/",
              scope: "public_external",
            },
          ],
          verified: ["ORGANISATION_VERIFIED"],
          connect: { kind: "COMPANY", id: COMPANY },
        },
      });
    const result = await searchPaletteAction("@Ledgerfold");
    expect(calls).toEqual([
      {
        url: "https://q-api.example.test/v1/q/search/palette?q=%40Ledgerfold",
        auth: "Bearer tok",
      },
    ]);
    expect(result).toMatchObject({
      kind: "CARD",
      card: {
        handle: "ledgerfold",
        place: "Nairobi",
        website: {
          url: "https://www.ledgerfold.example/",
          label: "ledgerfold.example",
        },
        verified: ["Organisation verified by Capital Q"],
        connectHref: `/company/${COMPANY}`,
      },
    });
  });

  it("maps names to the web's links, and passes videos on", async () => {
    answer = () =>
      Response.json({
        kind: "NAMES",
        query: "savanna",
        people: [
          {
            name: "Savanna Angels",
            source: "DISCOVER",
            kind: "INVESTOR",
            id: INVESTOR,
            photoUrl: null,
          },
        ],
        videos: [],
      });
    const result = await searchPaletteAction("savanna");
    expect(result).toEqual({
      kind: "NAMES",
      query: "savanna",
      people: [
        {
          name: "Savanna Angels",
          detail: "In your Discover",
          href: `/investors/${INVESTOR}`,
          kind: "investor",
          photoUrl: null,
        },
      ],
      videos: [],
    });
  });

  it("asks nothing for blank text; a failure or no session is ERROR", async () => {
    expect(await searchPaletteAction("   ")).toEqual({ kind: "EMPTY" });
    expect(calls).toEqual([]);
    answer = () => new Response("down", { status: 503 });
    expect(await searchPaletteAction("savanna")).toEqual({ kind: "ERROR" });
    signedIn = false;
    expect(await searchPaletteAction("savanna")).toEqual({ kind: "ERROR" });
  });
});
