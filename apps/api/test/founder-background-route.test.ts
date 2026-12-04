import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import {
  CompanyMemberNotFoundError,
  CompanyNotFoundError,
  TeamVersionConflictError,
  type CompanyService,
} from "@capital-q/companies";
import { parseApiConfig } from "@capital-q/config/api";
import { SaveFounderBackgroundResponseSchema } from "@capital-q/contracts";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
  type AuthenticatedPrincipal,
} from "@capital-q/security";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";

/**
 * Mobile (2026-12-04): the profile's background Save is the app action
 * `company.founder_background.me.save`, generated at
 * PUT /v1/companies/:id/founder-background/me. The founder profile and the
 * membership title are written through the companies service's own use
 * cases, so the service decides from the verified actor whether the
 * company is theirs; the title keeps the relationship their membership
 * already holds. Synthetic ids only.
 */

const PRINCIPAL: AuthenticatedPrincipal = {
  authUserId: AuthUserIdSchema.parse("a0000000-0000-4000-8000-000000000001"),
};
const COMPANY = "f0000000-0000-4000-8000-000000000001";
const OTHER_COMPANY = "f0000000-0000-4000-8000-000000000099";
const KEY = "11111111-2222-4333-8444-555555555555";

const CONTEXT: ActorContext = {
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

const notUnderTest = () => Promise.reject(new Error("not under test"));

function fakeCompanies(state: {
  readonly membership: "ADVISOR" | "NONE" | "FAILS";
  readonly profileVersion?: number;
}) {
  const calls = {
    profile: [] as unknown[],
    membershipRead: 0,
    upsert: [] as unknown[],
  };
  const own = (companyId: string) => {
    // The service's own scope: another company is not found.
    if (companyId !== COMPANY) throw new CompanyNotFoundError();
  };
  const service = {
    getCompany: notUnderTest,
    getMyFounderProfile: notUnderTest,
    updateMyFounderProfile: (command: {
      readonly companyId: string;
      readonly input: { readonly expectedVersion?: number };
    }) => {
      calls.profile.push(command);
      own(command.companyId);
      if (
        command.input.expectedVersion !== undefined &&
        command.input.expectedVersion !== (state.profileVersion ?? 1)
      ) {
        throw new TeamVersionConflictError(
          state.profileVersion ?? 1,
          "founder profile",
        );
      }
      return Promise.resolve({ version: (state.profileVersion ?? 1) + 1 });
    },
    getMyCompanyMembership: (query: { readonly companyId: string }) => {
      calls.membershipRead += 1;
      own(query.companyId);
      if (state.membership === "NONE") {
        return Promise.reject(new CompanyMemberNotFoundError());
      }
      if (state.membership === "FAILS") {
        return Promise.reject(new Error("database unavailable"));
      }
      return Promise.resolve({
        relationshipType: "advisor",
        isFounder: false,
        businessTitle: "Advisor",
      });
    },
    upsertMyCompanyMembership: (command: { readonly companyId: string }) => {
      calls.upsert.push(command);
      own(command.companyId);
      return Promise.resolve({});
    },
  } as unknown as CompanyService;
  return { service, calls };
}

function buildApp(options: {
  readonly principal: AuthenticatedPrincipal | null;
  readonly service: CompanyService;
}): FastifyInstance {
  const security: ApiSecurityDependencies = {
    authenticator: { authenticate: () => Promise.resolve(options.principal) },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: CONTEXT }),
    },
    identities: { lookup: () => Promise.resolve(null) },
  };
  return createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
    companies: options.service,
  }).app;
}

async function put(
  app: FastifyInstance,
  options: {
    readonly company?: string;
    readonly key?: string | null;
    readonly payload?: unknown;
  } = {},
) {
  return app.inject({
    method: "PUT",
    url: `/v1/companies/${options.company ?? COMPANY}/founder-background/me`,
    headers:
      options.key === null ? {} : { "idempotency-key": options.key ?? KEY },
    payload: (options.payload ?? {
      businessTitle: "CEO",
      summaries: {
        expectedVersion: 3,
        professionalSummary: "Ten years in freight.",
        backgroundSummary: null,
      },
    }) as Record<string, unknown>,
  });
}

describe("PUT /v1/companies/:id/founder-background/me", () => {
  it("saves the summaries at the version read, then only the title, keeping their relationship", async () => {
    const { service, calls } = fakeCompanies({
      membership: "ADVISOR",
      profileVersion: 3,
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await put(app);
    expect(response.statusCode).toBe(200);
    expect(SaveFounderBackgroundResponseSchema.parse(response.json())).toEqual({
      profileVersion: 4,
      titleSaved: true,
    });
    expect(calls.profile).toEqual([
      expect.objectContaining({
        actor: CONTEXT,
        companyId: COMPANY,
        input: {
          expectedVersion: 3,
          professionalSummary: "Ten years in freight.",
          backgroundSummary: null,
        },
      }),
    ]);
    expect(calls.upsert).toEqual([
      expect.objectContaining({
        actor: CONTEXT,
        companyId: COMPANY,
        input: {
          relationshipType: "advisor",
          isFounder: false,
          businessTitle: "CEO",
        },
      }),
    ]);
    await app.close();
  });

  it("with no membership yet, the title makes them a founding team member; absent parts are left alone", async () => {
    const { service, calls } = fakeCompanies({ membership: "NONE" });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await put(app, { payload: { businessTitle: null } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ profileVersion: null, titleSaved: true });
    expect(calls.profile).toEqual([]);
    expect(calls.upsert).toEqual([
      expect.objectContaining({
        input: {
          relationshipType: "team_member",
          isFounder: true,
          businessTitle: null,
        },
      }),
    ]);
    await app.close();
  });

  it("a membership that cannot be read writes no guessed relationship", async () => {
    const { service, calls } = fakeCompanies({ membership: "FAILS" });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await put(app, { payload: { businessTitle: "CEO" } });
    expect(response.statusCode).toBe(500);
    expect(calls.upsert).toEqual([]);
    await app.close();
  });

  it("a stale profile version is a 409 and the title is not written", async () => {
    const { service, calls } = fakeCompanies({
      membership: "ADVISOR",
      profileVersion: 5,
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await put(app);
    expect(response.statusCode).toBe(409);
    expect(calls.upsert).toEqual([]);
    await app.close();
  });

  it("another company's id is not found: nothing written", async () => {
    const { service, calls } = fakeCompanies({ membership: "ADVISOR" });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await put(app, {
      company: OTHER_COMPANY,
      payload: { businessTitle: "CEO" },
    });
    expect(response.statusCode).toBe(404);
    expect(calls.upsert).toEqual([]);
    await app.close();
  });

  it("401 without a session; 422 on extra input, a missing key or a malformed id", async () => {
    const { service, calls } = fakeCompanies({ membership: "ADVISOR" });
    const signedOut = buildApp({ principal: null, service });
    expect((await put(signedOut)).statusCode).toBe(401);
    await signedOut.close();
    const app = buildApp({ principal: PRINCIPAL, service });
    for (const options of [
      { payload: { businessTitle: "CEO", userId: CONTEXT.userId } },
      { payload: { relationshipType: "advisor" } },
      { key: null },
      { key: "bad key" },
      { company: "not-a-uuid" },
    ]) {
      const response = await put(app, options);
      expect(response.statusCode, JSON.stringify(options)).toBe(422);
    }
    expect(calls.profile).toEqual([]);
    expect(calls.upsert).toEqual([]);
    await app.close();
  });

  it("a retry with the same key replays the first outcome without a second write", async () => {
    const { service, calls } = fakeCompanies({
      membership: "ADVISOR",
      profileVersion: 3,
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const first = await put(app);
    const second = await put(app);
    expect(second.json()).toEqual(first.json());
    expect(second.headers["idempotent-replayed"]).toBe("true");
    expect(calls.profile).toHaveLength(1);
    expect(calls.upsert).toHaveLength(1);
    await app.close();
  });
});
