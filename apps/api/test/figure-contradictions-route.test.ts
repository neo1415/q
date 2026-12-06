import { randomUUID } from "node:crypto";

import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import { SETTLE_FIGURE_CONTRADICTION } from "@capital-q/app-actions";
import {
  FigureContradictionsDtoSchema,
  SettleFigureContradictionResponseSchema,
} from "@capital-q/contracts";
import {
  ClaimNotFoundError,
  EvidenceSubjectNotFoundError,
  type Claim,
  type FigureContradictionEvidence,
} from "@capital-q/evidence";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createActionReplayGuard } from "../src/http/app-action-replay.js";
import { registerAppActionRoutes } from "../src/http/app-actions.js";
import { registerFigureContradictionRoutes } from "../src/http/figure-contradictions.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";

/**
 * A8 remainder: `GET /v1/companies/:companyId/figure-contradictions` and
 * `POST .../settle` (the real declaration), against an in-memory Evidence
 * service that keeps the real one's fence -- a company's claims are read
 * and revised only in the owner's tenant, by the organisation that owns
 * the company. Each test reads the service's state back.
 */

const TENANT = "c0000000-0000-4000-8000-000000000001";
const ORG = "d0000000-0000-4000-8000-000000000001";
const COMPANY = "a0000000-0000-4000-8000-000000000001";

const actor = (overrides: {
  readonly tenantId?: string;
  readonly organisationId?: string | null;
  readonly userId?: string;
}): ActorContext => ({
  userId: UserIdSchema.parse(
    overrides.userId ?? "b0000000-0000-4000-8000-000000000001",
  ),
  tenantId: TenantIdSchema.parse(overrides.tenantId ?? TENANT),
  ...(overrides.organisationId === null
    ? {}
    : {
        organisationId: OrganisationIdSchema.parse(
          overrides.organisationId ?? ORG,
        ),
        membershipId: MembershipIdSchema.parse(
          "e0000000-0000-4000-8000-000000000001",
        ),
      }),
  actorType: "HUMAN",
});

const FOUNDER = actor({});
/** Another company's founder, in their own tenant. */
const OTHER_FOUNDER = actor({
  tenantId: "c0000000-0000-4000-8000-000000000002",
  organisationId: "d0000000-0000-4000-8000-000000000002",
});
/** Signed in, in this tenant, but no member of the owning organisation. */
const NON_MEMBER = actor({ organisationId: null });
/** An investor firm's member, in the investor's own tenant. */
const INVESTOR = actor({
  tenantId: "c0000000-0000-4000-8000-000000000003",
  organisationId: "d0000000-0000-4000-8000-000000000003",
  userId: "b0000000-0000-4000-8000-000000000003",
});

function reading(amount: string, createdAt: string): Claim {
  return {
    id: randomUUID(),
    tenantId: TENANT,
    subjectType: "COMPANY",
    subjectId: COMPANY,
    claimType: "financial",
    claimKey: "financial.mrr",
    statement: `The company's MRR of USD ${amount} for October 2026.`,
    structuredValue: {
      kind: "MONEY",
      amount,
      currency: "USD",
      asOf: "2026-10-31",
    },
    truthClass: "USER_CLAIM",
    evidenceStatus: "SELF_REPORTED",
    lifecycleStatus: "CURRENT",
    validFrom: "2026-10-31T00:00:00.000Z",
    currentRevisionNumber: 1,
    createdAt,
  } as unknown as Claim;
}

type Revision = {
  readonly claimId: string;
  readonly number: number;
  readonly lifecycle: string;
  readonly amount: unknown;
  readonly reason: string;
};

function evidence() {
  const first = reading("120000", "2026-11-14T10:00:00.000Z");
  const second = reading("110000", "2026-11-15T10:00:00.000Z");
  const claims = new Map<string, Claim>([
    [first.id, first],
    [second.id, second],
  ]);
  const revisions: Revision[] = [];
  const owns = (who: ActorContext) =>
    who.tenantId === TENANT && who.organisationId === ORG;
  const visible = (who: ActorContext, claimId: string) => {
    const found = claims.get(claimId);
    if (found === undefined || !owns(who)) throw new ClaimNotFoundError();
    return found;
  };
  const port: FigureContradictionEvidence = {
    listClaims: (query) =>
      Promise.resolve().then(() => {
        if (!owns(query.actor) || query.subject.subjectId !== COMPANY) {
          throw new EvidenceSubjectNotFoundError();
        }
        return [...claims.values()];
      }),
    getClaim: (query) =>
      Promise.resolve().then(() => ({
        claim: visible(query.actor, query.claimId),
        revisions: [],
        evidence: [],
      })),
    reviseClaim: (command) =>
      Promise.resolve().then(() => {
        const claim = visible(command.actor, command.input.claimId);
        const next = {
          ...claim,
          lifecycleStatus:
            command.input.lifecycleStatus ?? claim.lifecycleStatus,
          currentRevisionNumber: claim.currentRevisionNumber + 1,
        };
        claims.set(next.id, next);
        revisions.push({
          claimId: next.id,
          number: next.currentRevisionNumber,
          lifecycle: next.lifecycleStatus,
          amount: next.structuredValue?.["amount"],
          reason: command.input.changeReason,
        });
        return next;
      }),
    getEvidenceSource: () => Promise.reject(new EvidenceSubjectNotFoundError()),
    getEvidenceItem: () => Promise.reject(new EvidenceSubjectNotFoundError()),
  };
  return { first, second, claims, revisions, port };
}

function server(as: ActorContext, port: FigureContradictionEvidence) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const security = {
    authenticator: {
      authenticate: () =>
        Promise.resolve({
          authUserId: AuthUserIdSchema.parse(
            "a0000000-0000-4000-8000-000000000009",
          ),
        }),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED" as const, context: as }),
    },
  };
  registerFigureContradictionRoutes(app, { ...security, evidence: port });
  registerAppActionRoutes(app, {
    ...security,
    ports: { figureContradictions: port },
    actions: [SETTLE_FIGURE_CONTRADICTION],
    replay: createActionReplayGuard(),
  });
  return app;
}

const list = (app: ReturnType<typeof server>) =>
  app.inject({
    method: "GET",
    url: `/v1/companies/${COMPANY}/figure-contradictions`,
    headers: { authorization: "Bearer token" },
  });

const settle = (
  app: ReturnType<typeof server>,
  payload: unknown,
  key: string,
) =>
  app.inject({
    method: "POST",
    url: `/v1/companies/${COMPANY}/figure-contradictions/settle`,
    headers: { authorization: "Bearer token", "idempotency-key": key },
    payload: payload as Record<string, unknown>,
  });

describe("a founder's figures that disagree", () => {
  it("lists the pair side by side for their own company", async () => {
    const store = evidence();
    const response = await list(server(FOUNDER, store.port));
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = FigureContradictionsDtoSchema.parse(response.json());
    expect(body.contradictions).toHaveLength(1);
    expect(body.contradictions[0]).toMatchObject({
      label: "MRR",
      dateWords: "for October 2026",
      status: "OPEN",
      readings: [
        {
          claimId: store.first.id,
          valueWords: "USD 120,000",
          source: { kind: null, title: null, page: null },
        },
        { claimId: store.second.id, valueWords: "USD 110,000" },
      ],
    });
  });

  it("keeping one writes a SUPERSEDED revision of the other, history kept, no value changed", async () => {
    const store = evidence();
    const app = server(FOUNDER, store.port);
    const response = await settle(
      app,
      { claimIds: [store.first.id, store.second.id], keep: store.first.id },
      "intent-settle-0001",
    );
    expect(response.statusCode).toBe(200);
    expect(
      SettleFigureContradictionResponseSchema.parse(response.json()),
    ).toEqual({ outcome: "SETTLED", keptClaimId: store.first.id, revised: 1 });
    expect(store.revisions).toEqual([
      {
        claimId: store.second.id,
        number: 2,
        lifecycle: "SUPERSEDED",
        amount: "110000",
        reason:
          "Settled by the company: MRR for October 2026 is USD 120,000; this reading is kept in the history.",
      },
    ]);
    expect(store.claims.get(store.first.id)).toEqual(store.first);
    const after = FigureContradictionsDtoSchema.parse((await list(app)).json());
    expect(after.contradictions).toEqual([]);
  });

  it("both stand marks each CONTRADICTORY; a retry with the same key replays and writes nothing more", async () => {
    const store = evidence();
    const app = server(FOUNDER, store.port);
    const payload = {
      claimIds: [store.first.id, store.second.id],
      keep: null,
    };
    const first = await settle(app, payload, "intent-settle-0002");
    const retry = await settle(app, payload, "intent-settle-0002");
    expect(first.json()).toMatchObject({ outcome: "BOTH_STAND", revised: 2 });
    expect(retry.headers["idempotent-replayed"]).toBe("true");
    expect(store.revisions.map((r) => r.lifecycle)).toEqual([
      "CONTRADICTORY",
      "CONTRADICTORY",
    ]);
    const listed = FigureContradictionsDtoSchema.parse(
      (await list(app)).json(),
    );
    expect(listed.contradictions[0]?.status).toBe("BOTH_STAND");
  });

  it("refuses readings that are not the ones on record: 404, nothing written", async () => {
    const store = evidence();
    const response = await settle(
      server(FOUNDER, store.port),
      { claimIds: [store.first.id, randomUUID()], keep: store.first.id },
      "intent-settle-0003",
    );
    expect(response.statusCode).toBe(404);
    expect(store.revisions).toEqual([]);
  });

  it.each([
    ["another company's founder", OTHER_FOUNDER],
    ["a signed-in person with no membership of the company", NON_MEMBER],
    ["an investor", INVESTOR],
  ])(
    "%s can neither read nor settle them: 404, nothing written",
    async (_who, as) => {
      const store = evidence();
      const app = server(as, store.port);
      const read = await list(app);
      expect(read.statusCode).toBe(404);
      expect(read.body).not.toContain("120000");
      const write = await settle(
        app,
        { claimIds: [store.first.id, store.second.id], keep: store.second.id },
        "intent-settle-0004",
      );
      expect(write.statusCode).toBe(404);
      expect(store.revisions).toEqual([]);
      expect(store.claims.get(store.first.id)?.lifecycleStatus).toBe("CURRENT");
    },
  );

  it("refuses a keep that is not one of the readings, as a problem, writing nothing", async () => {
    const store = evidence();
    const response = await settle(
      server(FOUNDER, store.port),
      { claimIds: [store.first.id, store.second.id], keep: randomUUID() },
      "intent-settle-0005",
    );
    expect(response.statusCode).toBe(422);
    expect(store.revisions).toEqual([]);
  });
});
