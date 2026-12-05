import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  DISCOVERY_EXPLORE_SEARCH_PATH,
  Q_EXPLORE_SEARCH_PATH,
  QExploreSearchResultSchema,
} from "@capital-q/contracts";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createApp, type QApiSecurityDependencies } from "../src/app.js";
import { createExploreSearchReader } from "../src/composition/explore-search.js";

/**
 * Mobile page loaders item 12: GET /v1/q/explore/search answers Explore's
 * search from the Capital Q API's own routes under the caller's own token
 * (q-core `readExploreSearch`). Every upstream read carries that token and
 * the caller's own organisation selection, nothing else. Synthetic data.
 */

const TOKEN = "h.alice.s";
const PAYMENTS = "5ec70000-0000-4000-8000-000000000004";
const C1 = "c1000000-0000-4000-8000-000000000001";

const ACTOR: ActorContext = {
  userId: UserIdSchema.parse("b0000000-0000-4000-8000-000000000001"),
  tenantId: TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001"),
  organisationId: OrganisationIdSchema.parse(
    "d0000000-0000-4000-8000-000000000001",
  ),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-000000000001",
  ),
  actorType: "HUMAN",
};

const notFound = () =>
  Response.json(
    {
      type: "about:blank",
      title: "Not found",
      status: 404,
      code: "RESOURCE_NOT_FOUND",
      detail: "Not found.",
      requestId: "r",
    },
    { status: 404, headers: { "content-type": "application/problem+json" } },
  );

function build() {
  const seen: {
    path: string;
    search: string;
    token: string;
    org: string | null;
  }[] = [];
  const apiFetch: typeof fetch = (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const headers = new Headers(init?.headers);
    seen.push({
      path: url.pathname,
      search: url.search,
      token: (headers.get("authorization") ?? "").replace(/^Bearer /u, ""),
      org: headers.get("x-organisation-id"),
    });
    if (url.pathname.endsWith("/industry/nodes")) {
      return Promise.resolve(
        Response.json({
          items: [
            {
              id: PAYMENTS,
              vocabularyCode: "industry",
              canonicalCode: "payments",
              displayName: "Payments",
              description: null,
              parentNodeId: null,
              depth: 0,
              status: "ACTIVE",
            },
          ],
        }),
      );
    }
    if (url.pathname === DISCOVERY_EXPLORE_SEARCH_PATH) {
      return Promise.resolve(
        Response.json({
          query: url.searchParams.get("q") ?? "",
          companies: [
            {
              companyId: C1,
              canonicalName: "Tally Pay",
              shortDescription: null,
              headquartersCountry: "NG",
              currentStageCode: "seed",
            },
          ],
          pitches: [],
        }),
      );
    }
    // Everything else (context, relationships): this person has none.
    return Promise.resolve(notFound());
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) =>
        Promise.resolve(
          request.headers.authorization === `Bearer ${TOKEN}`
            ? {
                authUserId: AuthUserIdSchema.parse(
                  "a0000000-0000-4000-8000-000000000001",
                ),
              }
            : null,
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: ACTOR }),
    },
  };
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    exploreSearch: createExploreSearchReader("http://api.test", apiFetch),
  });
  return { app, seen };
}

const url = (q: string) =>
  `${Q_EXPLORE_SEARCH_PATH}?${new URLSearchParams({ q }).toString()}`;

describe("GET /v1/q/explore/search (mobile loaders item 12)", () => {
  it("chips, the index and names, every read under the caller's token only", async () => {
    const { app, seen } = build();
    const response = await app.inject({
      method: "GET",
      url: url("seed payments Nigeria"),
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "x-organisation-id": ACTOR.organisationId ?? "",
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = QExploreSearchResultSchema.parse(response.json());
    expect(body.chips.map((chip) => [chip.kind, chip.code])).toEqual([
      ["STAGE", "seed"],
      ["SECTOR", PAYMENTS],
      ["COUNTRY", "NG"],
    ]);
    expect(body.companies).toEqual([
      expect.objectContaining({ companyId: C1, source: "INDEX" }),
    ]);
    // No context could be found: no names, never someone else's.
    expect(body.people).toEqual([]);
    const index = seen.find(
      (read) => read.path === DISCOVERY_EXPLORE_SEARCH_PATH,
    );
    expect(index?.search).toContain(`sector=${PAYMENTS}`);
    expect(seen.length).toBeGreaterThan(0);
    for (const read of seen) {
      expect(read.token).toBe(TOKEN);
      expect(read.org).toBe(ACTOR.organisationId);
    }
    await app.close();
  });

  it("another token is 401 and reads nothing; a query too long is refused", async () => {
    const { app, seen } = build();
    const denied = await app.inject({
      method: "GET",
      url: url("pay"),
      headers: { authorization: "Bearer someone-else" },
    });
    expect(denied.statusCode).toBe(401);
    expect(seen).toEqual([]);
    const tooLong = await app.inject({
      method: "GET",
      url: url("x".repeat(201)),
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(tooLong.statusCode).toBe(422);
    expect(seen).toEqual([]);
    await app.close();
  });
});
