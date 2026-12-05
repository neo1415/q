import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";

import type { CommitmentService, LedgerCommitment } from "@capital-q/network";
import { investedWithoutCommitment } from "@capital-q/network/steps";
import {
  InvestorMandateIdSchema,
  InvestorOrganisationIdSchema,
  type InvestorMandate,
  type InvestorService,
} from "@capital-q/investors";
import {
  MyCommitmentsDtoSchema,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_MY_COMMITMENTS_PATH,
  type RelationshipSummaryDto,
} from "@capital-q/contracts";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";
import { TaxonomyNodeIdSchema } from "@capital-q/taxonomy";

import { registerCommitmentRoutes } from "../src/http/commitments.js";
import { registerInvestorMandateRoutes } from "../src/http/investor-mandates.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";

/**
 * Mobile page loaders item 14 (5 Dec 2026; was the web's CapitalScreen and
 * MandateSummary): the investor's book names the invested companies with
 * no commitment at all, over their own relationship list read in process
 * under their own token; the mandate carries its taxonomy names from one
 * batched read. Synthetic ids only.
 */

const NORTHBEAM = "a0000000-0000-4000-8000-0000000000c1";
const KIVU = "a0000000-0000-4000-8000-0000000000c2";
const LUMEN = "a0000000-0000-4000-8000-0000000000c3";
const FUND = "a0000000-0000-4000-8000-0000000000c4";

const actor: ActorContext = {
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

const row = (
  n: number,
  counterpart: RelationshipSummaryDto["counterpart"],
  state: RelationshipSummaryDto["state"],
): RelationshipSummaryDto => ({
  relationshipId: `88888888-0000-4000-8000-00000000000${String(n)}`,
  counterpart,
  state,
  stateSince: `2026-10-1${String(n)}T10:00:00.000Z`,
  nextStep: "NONE",
});

const ROWS: readonly RelationshipSummaryDto[] = [
  // Invested, money recorded: not listed.
  row(1, { kind: "COMPANY", id: NORTHBEAM, name: "Northbeam" }, "INVESTED"),
  // Invested, nothing recorded: listed.
  row(2, { kind: "COMPANY", id: KIVU, name: "Kivu" }, "INVESTED"),
  // Not invested: not listed.
  row(3, { kind: "COMPANY", id: LUMEN, name: "Lumen" }, "CONNECTED"),
  // Not a company: not listed.
  row(
    4,
    { kind: "INVESTOR_ORGANISATION", id: FUND, name: "Other fund" },
    "INVESTED",
  ),
];

const commitment = (counterpartId: string): LedgerCommitment => ({
  id: "99999999-0000-4000-8000-000000000001",
  relationshipId: "88888888-0000-4000-8000-000000000001",
  counterpartId,
  counterpartName: "Northbeam",
  amount: "200000",
  currencyCode: "USD",
  level: "FIRM",
  // Any status counts as recorded, a detected one included.
  status: "DETECTED",
  source: "PERSON",
  quote: null,
  roundId: null,
  statedByYourSide: true,
  transferReference: null,
  at: "2026-10-01T10:00:00.000Z",
  next: null,
});

const signedInAuth = {
  authenticate: () =>
    Promise.resolve({
      authUserId: AuthUserIdSchema.parse(
        "a0000000-0000-4000-8000-00000000000a",
      ),
    }),
};
const resolver = {
  resolveHumanContext: () =>
    Promise.resolve({ status: "RESOLVED" as const, context: actor }),
};

function server(
  options: { readonly signedIn?: boolean; readonly listFails?: boolean } = {},
) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const seen: string[] = [];
  // Stand-in for the investor's own relationship list (its own route
  // decides whose rows they are, from the token it is given).
  app.get(NETWORK_INVESTOR_RELATIONSHIPS_PATH, (request, reply) => {
    seen.push(String(request.headers["authorization"]));
    return options.listFails === true
      ? reply.status(500).send({})
      : { items: ROWS };
  });
  registerCommitmentRoutes(app, {
    authenticator:
      options.signedIn === false
        ? { authenticate: () => Promise.resolve(null) }
        : signedInAuth,
    resolver,
    commitments: {
      ledger: () =>
        Promise.resolve({
          side: "INVESTOR",
          commitments: [commitment(NORTHBEAM)],
          sums: [],
        }),
    } as unknown as CommitmentService,
  });
  return { app, seen };
}

const get = (app: FastifyInstance, query = "") =>
  app.inject({
    method: "GET",
    url: `${NETWORK_MY_COMMITMENTS_PATH}${query}`,
    headers: { authorization: "Bearer investor-token" },
  });

describe("the investor's book: invested with nothing recorded (item 14)", () => {
  it("is the shared rule: INVESTED companies missing from every commitment", () => {
    expect(investedWithoutCommitment(ROWS, [commitment(NORTHBEAM)])).toEqual([
      {
        relationshipId: "88888888-0000-4000-8000-000000000002",
        companyId: KIVU,
        name: "Kivu",
        since: "2026-10-12T10:00:00.000Z",
      },
    ]);
    expect(investedWithoutCommitment([], [])).toEqual([]);
  });

  it("answers ?include=unrecorded from their own list, read with their own token", async () => {
    const { app, seen } = server();
    const response = await get(app, "?include=unrecorded");
    expect(response.statusCode).toBe(200);
    const body = MyCommitmentsDtoSchema.parse(response.json());
    expect(body.unrecorded?.map((item) => item.companyId)).toEqual([KIVU]);
    expect(seen).toEqual(["Bearer investor-token"]);
  });

  it("leaves the plain read as it was: no unrecorded key, no list read", async () => {
    const { app, seen } = server();
    const response = await get(app);
    expect(response.statusCode).toBe(200);
    expect(response.json()).not.toHaveProperty("unrecorded");
    expect(seen).toEqual([]);
  });

  it("says unknown (null), never none, when their list cannot be read", async () => {
    const { app } = server({ listFails: true });
    const response = await get(app, "?include=unrecorded");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty("unrecorded", null);
  });

  it("refuses an unknown query key or value (422) and a stranger (401)", async () => {
    const { app } = server();
    expect((await get(app, "?include=everything")).statusCode).toBe(422);
    expect((await get(app, "?investorId=x")).statusCode).toBe(422);
    const anonymous = server({ signedIn: false });
    expect((await get(anonymous.app, "?include=unrecorded")).statusCode).toBe(
      401,
    );
    expect(anonymous.seen).toEqual([]);
  });
});

const INVESTOR = InvestorOrganisationIdSchema.parse(
  "f0000000-0000-4000-8000-000000000001",
);
const MANDATE = InvestorMandateIdSchema.parse(
  "f0000000-0000-4000-8000-000000000010",
);
const FINTECH = "70000000-0000-4000-8000-000000000001";
const KENYA = "70000000-0000-4000-8000-000000000002";
const NOW = "2026-09-03T09:00:00.000Z";

const MANDATE_ROW: InvestorMandate = {
  id: MANDATE,
  tenantId: actor.tenantId,
  investorOrganisationId: INVESTOR,
  name: "Seed",
  status: "ACTIVE",
  effectiveFrom: NOW,
  effectiveTo: null,
  discoveryMode: "STRICT",
  minCheque: null,
  maxCheque: null,
  currencyCode: null,
  minStageCode: null,
  maxStageCode: null,
  rawMandateText: null,
  createdByUserId: actor.userId,
  version: 1,
  createdAt: NOW,
  updatedAt: NOW,
  constraints: [],
  taxonomyPreferences: [
    {
      nodeId: TaxonomyNodeIdSchema.parse(FINTECH),
      vocabularyCode: "industry",
      canonicalCode: "fintech",
      preferenceStrength: "MUST",
      isExclusion: false,
      source: "user_selected",
      confidence: null,
    },
    {
      nodeId: TaxonomyNodeIdSchema.parse(KENYA),
      vocabularyCode: "geography",
      canonicalCode: "ke",
      preferenceStrength: "NICE",
      isExclusion: false,
      source: "user_selected",
      confidence: null,
    },
  ],
};

function mandateServer(options: {
  readonly signedIn?: boolean;
  readonly labels?: "ok" | "fails";
}) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const asked: string[][] = [];
  registerInvestorMandateRoutes(app, {
    authenticator:
      options.signedIn === false
        ? { authenticate: () => Promise.resolve(null) }
        : signedInAuth,
    resolver,
    investors: {
      getInvestorMandate: () => Promise.resolve(MANDATE_ROW),
    } as unknown as InvestorService,
    taxonomyNodes: (ids) => {
      asked.push([...ids]);
      return options.labels === "fails"
        ? Promise.reject(new Error("down"))
        : Promise.resolve([
            { id: FINTECH, displayName: "Financial technology" },
          ]);
    },
  });
  return { app, asked };
}

const mandateUrl = `/v1/investors/${INVESTOR}/mandates/${MANDATE}`;

describe("the mandate's taxonomy names (item 14)", () => {
  it("names every node from one batched read; an unknown name is absent", async () => {
    const { app, asked } = mandateServer({ labels: "ok" });
    const response = await app.inject({
      method: "GET",
      url: mandateUrl,
      headers: { authorization: "Bearer t" },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json<{
      taxonomyPreferences: { nodeId: string; displayName?: string }[];
    }>();
    expect(asked).toEqual([[FINTECH, KENYA]]);
    expect(body.taxonomyPreferences).toMatchObject([
      { nodeId: FINTECH, displayName: "Financial technology" },
      { nodeId: KENYA },
    ]);
    expect(body.taxonomyPreferences[1]).not.toHaveProperty("displayName");
  });

  it("still answers the mandate when the names cannot be read", async () => {
    const { app } = mandateServer({ labels: "fails" });
    const response = await app.inject({
      method: "GET",
      url: mandateUrl,
      headers: { authorization: "Bearer t" },
    });
    expect(response.statusCode).toBe(200);
    expect(JSON.stringify(response.json())).not.toContain("displayName");
  });

  it("refuses a stranger before any read (401)", async () => {
    const { app, asked } = mandateServer({ signedIn: false });
    const response = await app.inject({ method: "GET", url: mandateUrl });
    expect(response.statusCode).toBe(401);
    expect(asked).toEqual([]);
  });
});
