import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";
import { describe, expect, it } from "vitest";

import {
  COMPANIES_PATH,
  COMPANY_NETWORK_PREVIEW_SEGMENT,
  COMPANY_PROFILE_SEGMENT,
  CompanySideRelationshipRecordSchema,
  createProblemDetails,
  DISCOVERY_INVESTOR_PATH,
  InvestorSideRelationshipRecordSchema,
  NETWORK_COMPANY_INCOMING_INTEREST_PATH,
  NETWORK_COMPANY_INTEREST_PATH,
  NETWORK_COMPANY_RELATIONSHIP_PATH,
  NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIP_PATH,
  NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH,
  NETWORK_RELATIONSHIP_BRIEF_PATH,
  NETWORK_RELATIONSHIP_COMMITMENTS_PATH,
  NETWORK_RELATIONSHIP_DILIGENCE_PATH,
  NETWORK_RELATIONSHIP_PASS_PATH,
  PROBLEM_CONTENT_TYPE,
  RELATIONSHIP_MEETINGS_PATH,
  RELATIONSHIP_MESSAGES_PATH,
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

import { registerProblemHandling } from "../src/http/problem-handler.js";
import { registerRelationshipRecordRoutes } from "../src/http/relationship-record.js";

/**
 * A relationship's record from one side (mobile page loaders, 5 Dec 2026):
 * the Network context's composition over this app's own routes, read in
 * process under the caller's own token. The own routes are stood in for
 * here, each keeping the real one's rule: a company the investor may not
 * see is a 404, a company that is not the founder's is its inbox's 404.
 */

const COMPANY = "a0000000-0000-4000-8000-0000000000c1";
const OWN_COMPANY = "a0000000-0000-4000-8000-000000000001";
const OTHER_COMPANY = "a0000000-0000-4000-8000-000000000002";
const HIDDEN_COMPANY = "a0000000-0000-4000-8000-000000000003";
const INVESTOR_ORG = "88888888-0000-4000-8000-0000000000c2";
const STRANGER_ORG = "88888888-0000-4000-8000-0000000000c3";
const REL = "88888888-0000-4000-8000-0000000000b1";
const MEDIA = "77777777-0000-4000-8000-000000000001";
const AT = "2026-10-06T17:21:54.076Z";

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

const pitch = {
  mediaAssetId: MEDIA,
  aspectRatio: "16:9",
  durationSeconds: 60,
  captionState: "AVAILABLE",
};

const relationship = (companyId: string) => ({
  relationshipId: REL,
  companyId,
  investorOrganisationId: INVESTOR_ORG,
  state: "PASSED",
  stateSince: AT,
  milestones: [
    { state: "CONNECTED", at: "2026-10-01T09:00:00.000Z" },
    { state: "IN_DILIGENCE", at: "2026-10-03T09:00:00.000Z" },
    { state: "PASSED", at: AT },
  ],
  nextStep: "NONE",
  projectorVersion: "relationship-state.v2",
});

function notFound(reply: FastifyReply, requestId: string) {
  const problem = createProblemDetails({
    code: "RESOURCE_NOT_FOUND",
    requestId,
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

function server(
  options: {
    readonly signedIn?: boolean;
    readonly statusFails?: boolean;
    readonly interestFrom?: string;
  } = {},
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
  app.addHook("onRequest", (request, _reply, done) => {
    if (!request.url.includes("/relationship/record")) {
      seen.push(`${String(request.headers["authorization"])} ${request.url}`);
    }
    done();
  });
  // Stand-ins for this app's own routes.
  app.get<{ Params: { id: string } }>(
    `${COMPANIES_PATH}/:id${COMPANY_NETWORK_PREVIEW_SEGMENT}`,
    (request, reply) =>
      request.params.id === HIDDEN_COMPANY
        ? notFound(reply, request.id)
        : {
            companyId: request.params.id,
            canonicalName: "Tensorgate",
            legalName: null,
            websiteUrl: "https://tensorgate.example",
            foundedDate: null,
            headquartersCountry: "GB",
            headquartersCity: "London",
            currentStageCode: "seed",
            shortDescription: "Inference chips",
            primaryDescription: null,
            companyStatus: "active",
            networkVisible: true,
            pitch,
          },
  );
  app.get<{ Params: { id: string } }>(
    `${COMPANIES_PATH}/:id${COMPANY_PROFILE_SEGMENT}`,
    (request) => ({
      viewer: "INVESTOR",
      companyId: request.params.id,
      canonicalName: "Tensorgate",
      shortDescription: null,
      currentStageCode: null,
      headquartersCountry: null,
      headquartersCity: null,
      photoUrl: "https://storage.test/photo",
      overview: null,
      videos: [pitch],
    }),
  );
  app.get<{ Params: { companyId: string } }>(
    NETWORK_COMPANY_RELATIONSHIP_PATH,
    (request, reply) =>
      options.statusFails === true
        ? reply.status(500).send({})
        : { relationship: relationship(request.params.companyId) },
  );
  app.get(NETWORK_COMPANY_INTEREST_PATH, () => ({ interest: null }));
  app.get(RELATIONSHIP_MESSAGES_PATH, () => ({
    relationshipId: REL,
    status: "OPEN",
    messages: [],
    cursor: null,
    counterpartLastReadMessageId: null,
    unread: 0,
    blockedByYourSide: false,
  }));
  app.get(RELATIONSHIP_MEETINGS_PATH, () => ({ items: [] }));
  // Unreadable just now: the record says unknown, never empty.
  app.get(NETWORK_RELATIONSHIP_DILIGENCE_PATH, (_request, reply) =>
    reply.status(500).send({}),
  );
  app.get(NETWORK_RELATIONSHIP_BRIEF_PATH, (_request, reply) =>
    reply.status(500).send({}),
  );
  app.get(NETWORK_RELATIONSHIP_PASS_PATH, () => ({ pass: null }));
  app.get(NETWORK_RELATIONSHIP_COMMITMENTS_PATH, (_request, reply) =>
    reply.status(500).send({}),
  );
  // The company side.
  app.get<{ Params: { companyId: string } }>(
    NETWORK_COMPANY_INCOMING_INTEREST_PATH,
    (request, reply) =>
      request.params.companyId !== OWN_COMPANY
        ? notFound(reply, request.id)
        : {
            items:
              options.interestFrom === undefined
                ? []
                : [
                    {
                      interestId: "99999999-0000-4000-8000-000000000001",
                      investorOrganisationId: options.interestFrom,
                      investorName: "Seed Fund",
                      investorType: "VC",
                      expressedAt: AT,
                      response: "PENDING",
                      respondedAt: null,
                      connection: null,
                    },
                  ],
          },
  );
  app.get<{ Params: { investorOrganisationId: string } }>(
    NETWORK_INVESTOR_RELATIONSHIP_PATH,
    (request) => ({
      relationship:
        request.params.investorOrganisationId === INVESTOR_ORG
          ? relationship(OWN_COMPANY)
          : null,
    }),
  );
  app.get<{ Params: { companyId: string } }>(
    NETWORK_COMPANY_RELATIONSHIPS_PATH,
    (request, reply) =>
      request.params.companyId !== OWN_COMPANY
        ? notFound(reply, request.id)
        : { items: [] },
  );
  app.get(DISCOVERY_INVESTOR_PATH, (request, reply) =>
    notFound(reply, request.id),
  );
  registerRelationshipRecordRoutes(app, {
    authenticator: {
      authenticate: () =>
        Promise.resolve(
          options.signedIn === false
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  "a0000000-0000-4000-8000-000000000009",
                ),
              },
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: actor }),
    },
  });
  return { app, seen };
}

const get = (app: FastifyInstance, url: string) =>
  app.inject({
    method: "GET",
    url,
    headers: { authorization: "Bearer own-token" },
  });

const investorSide = (companyId: string, query = "") =>
  `${NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH.replace(":companyId", companyId)}${query}`;
const companySide = (investorOrganisationId: string, companyId: string) =>
  `${NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH.replace(
    ":investorOrganisationId",
    investorOrganisationId,
  )}?companyId=${companyId}`;

describe("GET /v1/network/companies/:companyId/relationship/record", () => {
  it("the investor's record, read under their own token, in two rounds", async () => {
    const { app, seen } = server();
    const response = await get(app, investorSide(COMPANY));
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const record = InvestorSideRelationshipRecordSchema.parse(response.json());
    expect(record.company.canonicalName).toBe("Tensorgate");
    // The preview's own pitch is not carried: the profile's is the one
    // playback admits.
    expect(record.company).not.toHaveProperty("pitch");
    expect(record.pitch?.mediaAssetId).toBe(MEDIA);
    expect(record.photoUrl).toBe("https://storage.test/photo");
    expect(record.relationship?.relationshipId).toBe(REL);
    expect(record.relationshipRead).toBe(true);
    expect(record.interest).toEqual({ interest: null });
    expect(record.thread?.status).toBe("OPEN");
    expect(record.meetings).toEqual([]);
    // Unreadable is unknown (null), never empty.
    expect(record.diligence).toBeNull();
    expect(record.brief).toBeNull();
    expect(record.pass).toEqual({ pass: null });
    // Only what the state calls for: a pass, so no commitments read.
    expect(record.commitments).toBeNull();
    expect(seen.some((line) => line.includes("/commitments"))).toBe(false);
    expect(seen).toHaveLength(9);
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("where they stand unread is said as unknown, and nothing of it is read", async () => {
    const { app, seen } = server({ statusFails: true });
    const response = await get(app, investorSide(COMPANY));
    expect(response.statusCode).toBe(200);
    const record = InvestorSideRelationshipRecordSchema.parse(response.json());
    expect(record.relationship).toBeNull();
    expect(record.relationshipRead).toBe(false);
    expect(record.thread).toBeNull();
    expect(seen).toHaveLength(4);
    await app.close();
  });

  it("a company they may not see is a 404 with no data, as one that does not exist", async () => {
    const { app } = server();
    const hidden = await get(app, investorSide(HIDDEN_COMPANY));
    const malformed = await get(app, investorSide("not-a-uuid"));
    for (const response of [hidden, malformed]) {
      expect(response.statusCode).toBe(404);
      expect(response.body).not.toContain("Tensorgate");
      expect(response.body).not.toContain(REL);
    }
    await app.close();
  });

  it("401 without a session and 422 on a parameter; nothing is read", async () => {
    const signedOut = server({ signedIn: false });
    expect((await get(signedOut.app, investorSide(COMPANY))).statusCode).toBe(
      401,
    );
    expect(signedOut.seen).toEqual([]);
    await signedOut.app.close();
    const { app, seen } = server();
    expect(
      (await get(app, investorSide(COMPANY, "?companyId=x"))).statusCode,
    ).toBe(422);
    expect(seen).toEqual([]);
    await app.close();
  });
});

describe("GET /v1/network/investors/:id/relationship/record", () => {
  it("the founder's own company's record: the pending interest names them", async () => {
    const { app, seen } = server({ interestFrom: INVESTOR_ORG });
    const response = await get(app, companySide(INVESTOR_ORG, OWN_COMPANY));
    expect(response.statusCode).toBe(200);
    const record = CompanySideRelationshipRecordSchema.parse(response.json());
    expect(record.counterpartName).toBe("Seed Fund");
    expect(record.pending?.response).toBe("PENDING");
    // Discover shows them nothing: no profile, not a refusal.
    expect(record.investor).toBeNull();
    expect(record.relationship?.companyId).toBe(OWN_COMPANY);
    expect(record.pass).toEqual({ pass: null });
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("a company not theirs is its inbox's 404, with no data", async () => {
    const { app } = server({ interestFrom: INVESTOR_ORG });
    const response = await get(app, companySide(INVESTOR_ORG, OTHER_COMPANY));
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain("Seed Fund");
    expect(response.body).not.toContain(REL);
    await app.close();
  });

  it("an investor nothing names to them is the same 404 as none", async () => {
    const { app } = server();
    const response = await get(app, companySide(STRANGER_ORG, OWN_COMPANY));
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it("422 without its own company or with an extra parameter", async () => {
    const { app, seen } = server();
    const base = NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH.replace(
      ":investorOrganisationId",
      INVESTOR_ORG,
    );
    for (const url of [
      base,
      `${base}?companyId=nope`,
      `${companySide(INVESTOR_ORG, OWN_COMPANY)}&limit=5`,
    ]) {
      expect((await get(app, url)).statusCode, url).toBe(422);
    }
    expect(seen).toEqual([]);
    await app.close();
  });
});
