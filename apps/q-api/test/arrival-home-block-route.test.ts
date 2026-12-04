import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  ArrivalBriefingSchema,
  DISCOVERY_COMPANIES_PATH,
  INVESTORS_CURRENT_PATH,
  ME_PATH,
  MY_ORGANISATIONS_PATH,
  Q_ARRIVAL_BRIEFING_PATH,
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
import { createArrivalBriefingAssembler } from "../src/composition/arrival-briefing.js";

/**
 * Page loaders item 1: Home's block on POST /v1/q/arrival/briefing, read by
 * the Q API from its owners' public reads under the caller's own token.
 * The Capital Q API is faked at its HTTP boundary, per bearer token.
 */

const API = "http://api.test";

function tokenFor(who: string, name: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: who, user_metadata: { display_name: name } }),
  ).toString("base64url");
  return `h.${payload}.s`;
}
/** An investor with an organisation. */
const TOKEN_INVESTOR = tokenFor("I", "Ines Okafor");
/** A brand-new person: no organisation, no setup. */
const TOKEN_NEW = tokenFor("N", "Nia Bello");

const FIRM_ID = "11111111-1111-4111-8111-111111111111";
const COMPANY_ID = "22222222-2222-4222-8222-222222222222";

function investorContext(): ActorContext {
  return {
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
}

const notFound = () =>
  Response.json(
    {
      type: "about:blank",
      title: "Not found",
      status: 404,
      code: "RESOURCE_NOT_FOUND",
      requestId: "r",
    },
    { status: 404, headers: { "content-type": "application/problem+json" } },
  );

const firm = {
  id: FIRM_ID,
  investorType: "VC",
  displayName: "Harbour Ventures",
  websiteUrl: null,
  hqCountry: null,
  publicDescription: null,
  deploymentState: null,
  inboundPreference: null,
  verificationState: "unverified",
  visibility: "organisation_private",
  version: 1,
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-01T09:00:00.000Z",
};

const slate = {
  slateId: null,
  rankingVersion: "v1",
  items: [
    {
      companyId: COMPANY_ID,
      canonicalName: "Beacon Health",
      websiteUrl: null,
      headquartersCountry: null,
      currentStageCode: null,
      shortDescription: null,
      reasons: [],
      reasonCodes: [],
      pitch: null,
    },
  ],
  notes: [],
  nextCursor: null,
};

function build() {
  const seen: string[] = [];
  const apiFetch: typeof fetch = (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const token = (
      new Headers(init?.headers).get("authorization") ?? ""
    ).replace(/^Bearer /u, "");
    const who =
      token === TOKEN_INVESTOR ? "I" : token === TOKEN_NEW ? "N" : "?";
    seen.push(`${url.pathname} ${who}`);
    if (who === "I" && url.pathname === INVESTORS_CURRENT_PATH) {
      return Promise.resolve(Response.json(firm));
    }
    if (who === "I" && url.pathname === DISCOVERY_COMPANIES_PATH) {
      return Promise.resolve(Response.json(slate));
    }
    if (url.pathname === ME_PATH) {
      return Promise.resolve(
        Response.json({
          user: {
            id: "b0000000-0000-4000-8000-000000000009",
            displayName: null,
          },
          context: { status: "CONTEXT_REQUIRED" },
        }),
      );
    }
    if (url.pathname === MY_ORGANISATIONS_PATH) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(notFound());
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) => {
        const header = request.headers.authorization;
        const user =
          header === `Bearer ${TOKEN_INVESTOR}`
            ? "1"
            : header === `Bearer ${TOKEN_NEW}`
              ? "2"
              : null;
        return Promise.resolve(
          user === null
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  `a0000000-0000-4000-8000-00000000000${user}`,
                ),
              },
        );
      },
    },
    resolver: {
      // The new person has no organisation: a personal context only.
      resolveHumanContext: (input) =>
        Promise.resolve(
          input.principal.authUserId.endsWith("2")
            ? { status: "CONTEXT_REQUIRED" }
            : { status: "RESOLVED", context: investorContext() },
        ),
    },
    identity: {
      lookup: () =>
        Promise.resolve({
          userId: UserIdSchema.parse("b0000000-0000-4000-8000-000000000002"),
        }) as never,
    },
  };
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    arrivalBriefing: createArrivalBriefingAssembler(API, apiFetch),
  });
  return { app, seen };
}

const post = (
  app: ReturnType<typeof build>["app"],
  token: string,
  body: unknown,
) =>
  app.inject({
    method: "POST",
    url: Q_ARRIVAL_BRIEFING_PATH,
    headers: { authorization: `Bearer ${token}` },
    payload: body as Record<string, unknown>,
  });

describe("POST /v1/q/arrival/briefing with Home's block", () => {
  it("answers Home's block alone for a returning investor, from their own reads", async () => {
    const { app, seen } = build();
    const response = await post(app, TOKEN_INVESTOR, {
      since: null,
      home: { parts: ["GREETING", "BRIEFING"], only: true },
    });
    expect(response.statusCode).toBe(200);
    const body = ArrivalBriefingSchema.parse(response.json());
    // The arrival's own reads were skipped, and the answer says so.
    expect(body.scope).toBe("HOME_ONLY");
    expect(body.cards).toEqual([]);
    expect(body.activity).toBeNull();
    const home = body.home;
    expect(home?.context).toEqual({
      kind: "INVESTOR",
      investorOrganisationId: FIRM_ID,
      label: "Harbour Ventures",
    });
    expect(home?.arrival).toBe("RETURNING");
    expect(home?.greeting).toMatchObject({
      // The profile has none yet: the sign-up name, from the token.
      name: "Ines Okafor",
      feed: "YES",
      pitch: "UNKNOWN",
      deck: { kind: "UNKNOWN" },
      setupReminder: false,
    });
    // KYB could not be read: no verify starter is claimed.
    expect(home?.starters).toEqual([]);
    expect(home?.briefing).toMatchObject({ role: "INVESTOR" });
    // Codes and facts only: no sentence is composed for the client.
    expect(JSON.stringify(home)).not.toMatch(/Welcome back|What would you/u);
    // Every Capital Q API read carried this person's own token, and no
    // founder-only source was asked for an investor.
    expect(seen.every((line) => line.endsWith(" I"))).toBe(true);
    expect(seen.some((line) => line.includes("incoming-interest"))).toBe(false);
    expect(seen.some((line) => line.includes("readiness"))).toBe(false);
    await app.close();
  });

  it("is FIRST_TIME with both ways in for a person with no organisation yet", async () => {
    const { app } = build();
    const response = await post(app, TOKEN_NEW, {
      since: null,
      home: { parts: ["GREETING"], only: true },
    });
    expect(response.statusCode).toBe(200);
    const home = ArrivalBriefingSchema.parse(response.json()).home;
    expect(home).toMatchObject({
      context: { kind: "NONE" },
      arrival: "FIRST_TIME",
      unfinished: null,
      signupName: "Nia Bello",
      starters: [
        { kind: "PERSONA", journey: "founder" },
        { kind: "PERSONA", journey: "investor" },
      ],
    });
    expect(home?.greeting).toBeUndefined();
    await app.close();
  });

  it("still refuses the full briefing to a person with no organisation", async () => {
    const { app, seen } = build();
    const response = await post(app, TOKEN_NEW, { since: null });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("adds Home's block to the full briefing when asked, and leaves it out otherwise", async () => {
    const { app } = build();
    const full = ArrivalBriefingSchema.parse(
      (
        await post(app, TOKEN_INVESTOR, {
          since: null,
          home: { parts: [] },
        })
      ).json(),
    );
    expect(full.scope).toBeUndefined();
    expect(full.home).toMatchObject({ arrival: "RETURNING", starters: [] });
    expect(full.home?.greeting).toBeUndefined();
    expect(full.home?.briefing).toBeUndefined();
    const plain = ArrivalBriefingSchema.parse(
      (await post(app, TOKEN_INVESTOR, { since: null })).json(),
    );
    expect(plain.home).toBeUndefined();
    await app.close();
  });
});
