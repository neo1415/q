import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  INVESTORS_CURRENT_PATH,
  MY_ORGANISATIONS_PATH,
  Q_ME_CONTEXT_PATH,
  QMeContextSchema,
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
import { createMeContextReader } from "../src/composition/me-context.js";

/**
 * Mobile phase 2: GET /v1/q/me/context answers who the signed-in person
 * acts as, from the Capital Q API's public reads under their own token.
 * The Capital Q API is faked at its HTTP boundary, per bearer token.
 */

const API = "http://api.test";
const TOKEN_INVESTOR = "h.investor.s";
const TOKEN_FOUNDER = "h.founder.s";
const TOKEN_NEW = "h.new.s";
const TOKEN_DOWN = "h.down.s";
const TOKEN_MULTI = "h.multi.s";
/** A JWT-shaped token whose sign-up metadata chose the founder journey. */
const TOKEN_SIGNUP = `h.${Buffer.from(
  JSON.stringify({ user_metadata: { intended_journey: "founder" } }),
).toString("base64url")}.s`;

const FIRM_ID = "11111111-1111-4111-8111-111111111111";
const COMPANY_ID = "22222222-2222-4222-8222-222222222222";

const investorOrganisation = {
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

const membership = {
  organisationId: "33333333-3333-4333-8333-333333333333",
  name: "Zino Health",
  kind: "COMPANY",
  organisationType: "company",
  role: "OWNER",
  memberCount: 2,
  active: true,
  companyId: COMPANY_ID,
};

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

function context(n: number): ActorContext {
  return {
    userId: UserIdSchema.parse(`b0000000-0000-4000-8000-00000000000${n}`),
    tenantId: TenantIdSchema.parse(`c0000000-0000-4000-8000-00000000000${n}`),
    organisationId: OrganisationIdSchema.parse(
      `d0000000-0000-4000-8000-00000000000${n}`,
    ),
    membershipId: MembershipIdSchema.parse(
      `e0000000-0000-4000-8000-00000000000${n}`,
    ),
    actorType: "HUMAN",
  };
}

const TOKENS = [
  TOKEN_INVESTOR,
  TOKEN_FOUNDER,
  TOKEN_NEW,
  TOKEN_DOWN,
  TOKEN_MULTI,
  TOKEN_SIGNUP,
];

/** A firm they also work in, beside the company (two workspaces). */
const firmMembership = {
  ...membership,
  organisationId: "44444444-4444-4444-8444-444444444444",
  name: "Harbour Ventures",
  kind: "FIRM",
  organisationType: "investment_firm",
  active: false,
  companyId: null,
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
    seen.push(`${url.pathname} ${token}`);
    if (token === TOKEN_DOWN) {
      return Promise.resolve(new Response("upstream down", { status: 503 }));
    }
    if (url.pathname === INVESTORS_CURRENT_PATH && token === TOKEN_INVESTOR) {
      return Promise.resolve(Response.json(investorOrganisation));
    }
    if (url.pathname === MY_ORGANISATIONS_PATH) {
      return Promise.resolve(
        Response.json({
          items:
            token === TOKEN_FOUNDER
              ? [membership]
              : token === TOKEN_MULTI
                ? [membership, firmMembership]
                : [],
        }),
      );
    }
    // Every other read: the API's own answer that there is none.
    return Promise.resolve(notFound());
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) => {
        const header = request.headers.authorization;
        const index = TOKENS.findIndex((token) => header === `Bearer ${token}`);
        return Promise.resolve(
          index < 0
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  `a0000000-0000-4000-8000-00000000000${index + 1}`,
                ),
              },
        );
      },
    },
    resolver: {
      resolveHumanContext: (input) =>
        Promise.resolve({
          status: "RESOLVED",
          context: context(Number(input.principal.authUserId.slice(-1))),
        }),
    },
  };
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    // The retry's pause is skipped: no test waits on the clock.
    meContext: createMeContextReader(API, apiFetch, () => Promise.resolve()),
  });
  return { app, seen };
}

const get = (
  app: ReturnType<typeof build>["app"],
  token: string | null,
  url: string = Q_ME_CONTEXT_PATH,
) =>
  app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });

describe("GET /v1/q/me/context", () => {
  it("names an investor's own organisation, read under their own token", async () => {
    const { app, seen } = build();
    const response = await get(app, TOKEN_INVESTOR);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(QMeContextSchema.parse(response.json())).toEqual({
      context: {
        kind: "INVESTOR",
        investorOrganisationId: FIRM_ID,
        label: "Harbour Ventures",
      },
      journey: "investor",
      onboarding: { kind: "DONE" },
      arrival: { kind: "HOME" },
    });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((line) => line.endsWith(` ${TOKEN_INVESTOR}`))).toBe(
      true,
    );
    await app.close();
  });

  it("names a member's company from their membership", async () => {
    const { app } = build();
    const response = await get(app, TOKEN_FOUNDER);
    expect(response.statusCode).toBe(200);
    expect(QMeContextSchema.parse(response.json())).toEqual({
      context: { kind: "FOUNDER", companyId: COMPANY_ID, label: "Zino Health" },
      journey: "founder",
      onboarding: { kind: "DONE" },
      arrival: { kind: "HOME" },
    });
    await app.close();
  });

  it("is NEW for a person Capital Q knows nothing about yet", async () => {
    const { app } = build();
    const body = QMeContextSchema.parse((await get(app, TOKEN_NEW)).json());
    expect(body).toEqual({
      context: { kind: "NONE" },
      journey: null,
      onboarding: { kind: "NEW" },
      arrival: { kind: "WELCOME", journey: null },
    });
    await app.close();
  });

  it("never turns an unreachable API into 'nobody'", async () => {
    const { app } = build();
    const body = QMeContextSchema.parse((await get(app, TOKEN_DOWN)).json());
    expect(body.context).toEqual({ kind: "NONE", unavailable: true });
    expect(body.onboarding).toEqual({ kind: "UNKNOWN" });
    await app.close();
  });

  it("is 401 without a session, and asks no source", async () => {
    const { app, seen } = build();
    const response = await get(app, null);
    expect(response.statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("refuses a query naming anyone (422), and asks no source", async () => {
    const { app, seen } = build();
    const response = await get(
      app,
      TOKEN_INVESTOR,
      `${Q_ME_CONTEXT_PATH}?companyId=${COMPANY_ID}`,
    );
    expect(response.statusCode).toBe(422);
    expect(response.headers["content-type"]).toContain(
      "application/problem+json",
    );
    expect(seen).toEqual([]);
    await app.close();
  });

  it("arrival: two workspaces and none chosen here is the chooser; chosen is Home", async () => {
    const { app } = build();
    const first = QMeContextSchema.parse((await get(app, TOKEN_MULTI)).json());
    expect(first.arrival).toEqual({ kind: "CHOOSE_WORKSPACE" });
    const chosen = QMeContextSchema.parse(
      (
        await get(app, TOKEN_MULTI, `${Q_ME_CONTEXT_PATH}?workspaceChosen=1`)
      ).json(),
    );
    expect(chosen.arrival).toEqual({ kind: "HOME" });
    await app.close();
  });

  it("arrival: coming back on purpose is the welcome, offering both journeys", async () => {
    const { app } = build();
    const body = QMeContextSchema.parse(
      (await get(app, TOKEN_INVESTOR, `${Q_ME_CONTEXT_PATH}?again=1`)).json(),
    );
    expect(body.arrival).toEqual({ kind: "WELCOME", journey: null });
    await app.close();
  });

  it("arrival: a new person's welcome is set for the journey they chose, the account's choice first", async () => {
    const { app } = build();
    const path = `${Q_ME_CONTEXT_PATH}?journey=investor`;
    const fromPath = QMeContextSchema.parse(
      (await get(app, TOKEN_NEW, path)).json(),
    );
    expect(fromPath.arrival).toEqual({ kind: "WELCOME", journey: "investor" });
    const fromAccount = QMeContextSchema.parse(
      (await get(app, TOKEN_SIGNUP, path)).json(),
    );
    expect(fromAccount.arrival).toEqual({
      kind: "WELCOME",
      journey: "founder",
    });
    await app.close();
  });

  it("refuses an unknown device value (422)", async () => {
    const { app, seen } = build();
    const response = await get(
      app,
      TOKEN_NEW,
      `${Q_ME_CONTEXT_PATH}?workspaceChosen=yes`,
    );
    expect(response.statusCode).toBe(422);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("never answers with another person's context", async () => {
    const { app, seen } = build();
    const response = await get(app, TOKEN_NEW);
    expect(response.body).not.toContain(FIRM_ID);
    expect(response.body).not.toContain(COMPANY_ID);
    expect(response.body).not.toContain("Harbour");
    expect(seen.every((line) => line.endsWith(` ${TOKEN_NEW}`))).toBe(true);
    await app.close();
  });
});
