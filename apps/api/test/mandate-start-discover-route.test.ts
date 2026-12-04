import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { parseApiConfig } from "@capital-q/config/api";
import { StartDiscoverWithMandateResponseSchema } from "@capital-q/contracts";
import {
  InvestorMandateIdSchema,
  InvestorOrganisationIdSchema,
  InvestorOrganisationNotFoundError,
  type InvestorMandate,
  type InvestorMandateSummary,
  type InvestorService,
} from "@capital-q/investors";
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
 * Mobile (2026-12-04): "Show me companies now" is the app action
 * `investor.mandate.start_discover`, generated at
 * POST /v1/investors/:id/mandates/start-discover. The rule (no active
 * mandate and exactly one draft: activate it) runs in the investors
 * package through the service's own use cases, so the service decides who
 * may read and activate, from the verified actor.
 */

const PRINCIPAL: AuthenticatedPrincipal = {
  authUserId: AuthUserIdSchema.parse("a0000000-0000-4000-8000-000000000001"),
};
const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const USER = UserIdSchema.parse("b0000000-0000-4000-8000-000000000001");
const INVESTOR = InvestorOrganisationIdSchema.parse(
  "f0000000-0000-4000-8000-000000000001",
);
const OTHER_INVESTOR = "f0000000-0000-4000-8000-000000000099";
const MANDATE = InvestorMandateIdSchema.parse(
  "f0000000-0000-4000-8000-000000000010",
);
const KEY = "11111111-2222-4333-8444-555555555555";
const NOW = "2026-12-04T09:00:00.000Z";

const CONTEXT: ActorContext = {
  userId: USER,
  tenantId: TENANT,
  organisationId: OrganisationIdSchema.parse(
    "d0000000-0000-4000-8000-000000000001",
  ),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-000000000001",
  ),
  actorType: "HUMAN",
};

const summary = (
  status: InvestorMandateSummary["status"],
  id: string = MANDATE,
): InvestorMandateSummary => ({
  id: InvestorMandateIdSchema.parse(id),
  tenantId: TENANT,
  investorOrganisationId: INVESTOR,
  name: "Seed mandate",
  status,
  discoveryMode: null,
  effectiveFrom: null,
  effectiveTo: null,
  version: 4,
  createdAt: NOW,
});

const notUnderTest = () => Promise.reject(new Error("not under test"));

function fakeService(state: {
  readonly active: readonly InvestorMandateSummary[];
  readonly drafts: readonly InvestorMandateSummary[];
}) {
  const calls = { list: [] as unknown[], activate: [] as unknown[] };
  const own = (id: string) => {
    // The service's own scope: another organisation is not found.
    if (id !== INVESTOR) throw new InvestorOrganisationNotFoundError();
  };
  const service: InvestorService = {
    createInvestorOrganisation: notUnderTest,
    getInvestorOrganisation: notUnderTest,
    getCurrentInvestorOrganisation: notUnderTest,
    updateInvestorOrganisation: notUnderTest,
    setInvestorVisibility: notUnderTest,
    getMyInvestorRepresentative: notUnderTest,
    upsertMyInvestorRepresentative: notUnderTest,
    createInvestorMandate: notUnderTest,
    getInvestorMandate: notUnderTest,
    listInvestorMandates: (query) => {
      calls.list.push(query);
      own(query.investorOrganisationId);
      const items = query.status === "ACTIVE" ? state.active : state.drafts;
      return Promise.resolve({
        items: items.slice(0, query.limit),
        nextCursor: undefined,
      });
    },
    updateInvestorMandate: notUnderTest,
    activateInvestorMandate: (command) => {
      calls.activate.push(command);
      own(command.investorOrganisationId);
      return Promise.resolve({
        ...summary("ACTIVE"),
        version: 5,
      } as unknown as InvestorMandate);
    },
    closeInvestorMandate: notUnderTest,
    listInvestorPortfolioReferences: notUnderTest,
    addInvestorPortfolioReference: notUnderTest,
    removeInvestorPortfolioReference: notUnderTest,
  };
  return { service, calls };
}

function buildApp(options: {
  readonly principal: AuthenticatedPrincipal | null;
  readonly service: InvestorService;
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
    investors: options.service,
  }).app;
}

const url = (investor: string = INVESTOR) =>
  `/v1/investors/${investor}/mandates/start-discover`;

async function post(
  app: FastifyInstance,
  options: {
    readonly investor?: string;
    readonly key?: string | null;
    readonly payload?: unknown;
  } = {},
) {
  return app.inject({
    method: "POST",
    url: url(options.investor),
    headers:
      options.key === null ? {} : { "idempotency-key": options.key ?? KEY },
    payload: (options.payload ?? {}) as Record<string, unknown>,
  });
}

describe("POST /v1/investors/:id/mandates/start-discover", () => {
  it("activates the one draft at the version it read, under the actor", async () => {
    const { service, calls } = fakeService({
      active: [],
      drafts: [summary("DRAFT")],
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await post(app);
    expect(response.statusCode).toBe(200);
    expect(
      StartDiscoverWithMandateResponseSchema.parse(response.json()),
    ).toEqual({ outcome: "ACTIVATED", mandateId: MANDATE });
    expect(calls.activate).toEqual([
      expect.objectContaining({
        actor: CONTEXT,
        investorOrganisationId: INVESTOR,
        mandateId: MANDATE,
        input: { expectedVersion: 4 },
      }),
    ]);
    await app.close();
  });

  it("an active mandate, several drafts or none: nothing changes, and the outcome says why", async () => {
    for (const [state, outcome, mandateId] of [
      [
        { active: [summary("ACTIVE")], drafts: [summary("DRAFT")] },
        "ALREADY_ACTIVE",
        MANDATE,
      ],
      [
        {
          active: [],
          drafts: [
            summary("DRAFT"),
            summary("DRAFT", "f0000000-0000-4000-8000-000000000011"),
          ],
        },
        "SEVERAL_DRAFTS",
        null,
      ],
      [{ active: [], drafts: [] }, "NO_DRAFT", null],
    ] as const) {
      const { service, calls } = fakeService(state);
      const app = buildApp({ principal: PRINCIPAL, service });
      const response = await post(app);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ outcome, mandateId });
      expect(calls.activate).toEqual([]);
      await app.close();
    }
  });

  it("401 without a session; nothing is read", async () => {
    const { service, calls } = fakeService({
      active: [],
      drafts: [summary("DRAFT")],
    });
    const app = buildApp({ principal: null, service });
    expect((await post(app)).statusCode).toBe(401);
    expect(calls.list).toEqual([]);
    await app.close();
  });

  it("422 on extra input, a missing or malformed key, or a malformed id", async () => {
    const { service, calls } = fakeService({
      active: [],
      drafts: [summary("DRAFT")],
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    for (const options of [
      { payload: { mandateId: MANDATE } },
      { payload: { investorOrganisationId: INVESTOR } },
      { key: null },
      { key: "bad key" },
      { investor: "not-a-uuid" },
    ]) {
      const response = await post(app, options);
      expect(response.statusCode, JSON.stringify(options)).toBe(422);
    }
    expect(calls.list).toEqual([]);
    expect(calls.activate).toEqual([]);
    await app.close();
  });

  it("another organisation's id is not found: no data, nothing activated", async () => {
    const { service, calls } = fakeService({
      active: [],
      drafts: [summary("DRAFT")],
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const response = await post(app, { investor: OTHER_INVESTOR });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain(MANDATE);
    expect(calls.activate).toEqual([]);
    await app.close();
  });

  it("a retry with the same key replays the first outcome without a second activation", async () => {
    const { service, calls } = fakeService({
      active: [],
      drafts: [summary("DRAFT")],
    });
    const app = buildApp({ principal: PRINCIPAL, service });
    const first = await post(app);
    const second = await post(app);
    expect(second.json()).toEqual(first.json());
    expect(second.headers["idempotent-replayed"]).toBe("true");
    expect(calls.activate).toHaveLength(1);
    await app.close();
  });
});
