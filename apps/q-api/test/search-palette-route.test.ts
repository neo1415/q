import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  PUBLIC_HANDLES_PATH,
  qSearchPalettePath,
  QSearchPaletteResultSchema,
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
import { createSearchPaletteReader } from "../src/composition/search-palette.js";

/**
 * Mobile (2026-12-04): GET /v1/q/search/palette answers the search palette
 * from the Capital Q API's own routes under the caller's own token (q-core
 * `readSearchPalette`). Every upstream read carries that token and nothing
 * else; the text is input only. Synthetic data only.
 */

const TOKEN = "h.alice.s";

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
  const seen: { path: string; token: string; org: string | null }[] = [];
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
      token: (headers.get("authorization") ?? "").replace(/^Bearer /u, ""),
      org: headers.get("x-organisation-id"),
    });
    if (url.pathname === `${PUBLIC_HANDLES_PATH}/savanna`) {
      return Promise.resolve(
        Response.json({
          kind: "CARD",
          handle: "savanna",
          subjectType: "INVESTOR_ORGANISATION",
          name: "Savanna Seed",
          fields: [
            { key: "hqCountry", value: "KE", scope: "public_external" },
            {
              key: "publicDescription",
              value: "Members only",
              scope: "network_visible",
            },
          ],
          verified: [],
          demoAttested: [],
          audience: "PUBLIC",
          indexable: true,
        }),
      );
    }
    // Everything else: this person has no such thing.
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
    searchPalette: createSearchPaletteReader("http://api.test", apiFetch),
  });
  return { app, seen };
}

describe("GET /v1/q/search/palette", () => {
  it("finds a card by its whole handle under the caller's token only, in their audience", async () => {
    const { app, seen } = build();
    const response = await app.inject({
      method: "GET",
      url: qSearchPalettePath("@savanna"),
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "x-organisation-id": ACTOR.organisationId ?? "",
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(QSearchPaletteResultSchema.parse(response.json())).toEqual({
      kind: "CARD",
      card: {
        handle: "savanna",
        name: "Savanna Seed",
        subjectType: "INVESTOR_ORGANISATION",
        fields: [{ key: "hqCountry", value: "KE", scope: "public_external" }],
        verified: [],
        connect: null,
      },
    });
    expect(seen.length).toBeGreaterThan(0);
    for (const read of seen) {
      expect(read.token).toBe(TOKEN);
      expect(read.org).toBe(ACTOR.organisationId);
    }
    await app.close();
  });

  it("a person with no side finds no names, and nothing upstream decides otherwise", async () => {
    const { app } = build();
    const response = await app.inject({
      method: "GET",
      url: qSearchPalettePath("savanna"),
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      kind: "NAMES",
      query: "savanna",
      people: [],
      videos: [],
    });
    await app.close();
  });

  it("401 without a session; 422 without the text or with extra input; nothing read", async () => {
    const { app, seen } = build();
    expect(
      (
        await app.inject({
          method: "GET",
          url: qSearchPalettePath("@savanna"),
        })
      ).statusCode,
    ).toBe(401);
    for (const url of [
      "/v1/q/search/palette",
      `${qSearchPalettePath("x")}&userId=${ACTOR.userId}`,
      qSearchPalettePath("x".repeat(201)),
    ]) {
      const response = await app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${TOKEN}` },
      });
      expect(response.statusCode, url).toBe(422);
    }
    expect(seen).toEqual([]);
    await app.close();
  });
});
