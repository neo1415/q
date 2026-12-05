import { beforeEach, describe, expect, it, vi } from "vitest";

import { NETWORK_RELATIONSHIP_DIGESTS_PATH } from "@capital-q/contracts";

const COMPANY = "a0000000-0000-4000-8000-000000000001";
const REL_A = "88888888-0000-4000-8000-0000000000b1";
const REL_B = "88888888-0000-4000-8000-0000000000b2";
const calls: { url: string; auth: string | null }[] = [];
let answer: () => Response = () => Response.json({ items: [] });
let kind: "FOUNDER" | "INVESTOR" = "FOUNDER";

vi.mock("server-only", () => ({}));
vi.mock("@/features/q/context", () => ({
  resolveOwnContext: vi.fn(() =>
    Promise.resolve(
      kind === "FOUNDER"
        ? { kind: "FOUNDER", companyId: COMPANY }
        : { kind: "INVESTOR", investorOrganisationId: COMPANY },
    ),
  ),
  apiSession: vi.fn(() =>
    Promise.resolve({
      baseUrl: "https://api.example.test",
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
    }),
  ),
}));

const { moreRelationshipDigestsAction } =
  await import("@/features/relationships/relationships-actions");

const digest = (relationshipId: string, counterpart: unknown) => ({
  relationshipId,
  counterpart,
  messages: null,
  nextCall: null,
  callsRead: false,
  nextReminder: null,
  followUpDue: false,
  diligence: null,
  nextStep: { kind: "NONE", urgent: false },
});

/**
 * Mobile (2026-12-04): the Relationships list's next cards are a thin
 * caller of api's `GET /v1/network/relationship-digests` (the Network
 * context's composition). One read, under the person's token; the page
 * keeps only its own words for the counterpart's stage, country and type.
 */
describe("moreRelationshipDigestsAction calls the relationship digests read", () => {
  beforeEach(() => {
    calls.length = 0;
    kind = "FOUNDER";
  });

  it("asks once for the founder's own company, and words the chips", async () => {
    answer = () =>
      Response.json({
        items: [
          digest(REL_B, {
            kind: "INVESTOR",
            photoUrl: null,
            about: "Seed fund",
            websiteUrl: null,
            investorType: "VC_FUND",
            countryCode: "NG",
          }),
          digest(REL_A, null),
        ],
      });
    const result = await moreRelationshipDigestsAction([REL_A, REL_B]);
    expect(calls).toEqual([
      {
        url: `https://api.example.test${NETWORK_RELATIONSHIP_DIGESTS_PATH}?ids=${REL_A}%2C${REL_B}&companyId=${COMPANY}`,
        auth: "Bearer tok",
      },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.ids).toEqual([REL_B, REL_A]);
    expect(result.digests[REL_A]).toMatchObject({
      photoUrl: null,
      about: null,
      chips: [],
      websiteUrl: null,
      messages: null,
      callsRead: false,
    });
    expect(result.digests[REL_B]?.about).toBe("Seed fund");
    expect(result.digests[REL_B]?.chips).toHaveLength(2);
  });

  it("an investor names no company", async () => {
    kind = "INVESTOR";
    answer = () => Response.json({ items: [] });
    expect(await moreRelationshipDigestsAction([REL_A])).toEqual({
      ok: true,
      digests: {},
      ids: [],
    });
    expect(calls[0]?.url).not.toContain("companyId");
  });

  it("malformed ids ask nothing", async () => {
    expect(await moreRelationshipDigestsAction(["nope"])).toEqual({
      ok: false,
    });
    expect(calls).toEqual([]);
  });

  it("a failed read is the list's failure", async () => {
    answer = () =>
      Response.json(
        { type: "about:blank", title: "Not found", status: 404 },
        { status: 404 },
      );
    expect(await moreRelationshipDigestsAction([REL_A])).toEqual({
      ok: false,
    });
  });
});
