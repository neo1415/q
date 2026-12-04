import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";

import {
  COMPANIES_PATH,
  COMPANY_DATA_ROOM_SEGMENT,
  COMPANY_DECK_SEGMENT,
  COMPANY_FOUNDERS_LIMIT,
  COMPANY_FOUNDERS_SEGMENT,
  COMPANY_PROFILE_VIEWER_SEGMENT,
  CompanyFounderListDtoSchema,
  CompanyProfileViewerDtoSchema,
  NETWORK_COMPANY_INTEREST_PATH,
  NETWORK_COMPANY_RELATIONSHIP_PATH,
  RELATIONSHIP_MEETINGS_PATH,
  TAXONOMY_NODES_SEGMENT,
  TAXONOMY_PATH,
  TAXONOMY_VOCABULARIES_SEGMENT,
  type CompanyProfileViewer,
  type FounderPersonDto,
} from "@capital-q/contracts";
import { DocumentNotFoundError } from "@capital-q/evidence";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { registerCompanyMaterialRoutes } from "../src/http/company-material.js";
import { registerCompanyProfileViewerRoute } from "../src/http/company-profile-viewer.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";
import { requireActorContextHook } from "../src/security/actor-context.js";

/**
 * `GET /v1/companies/:companyId/profile/viewer` and `GET .../founders`
 * (mobile page loaders, 5 Dec 2026; was the web's company page loader).
 * The company and role are the profile's own decision (handed in); every
 * other fact is this app's own route, stood in for here and read under
 * the caller's own token.
 */

const COMPANY = "a0000000-0000-4000-8000-000000000001";
const HIDDEN = "a0000000-0000-4000-8000-000000000002";
const REL = "88888888-0000-4000-8000-0000000000b1";
const INVESTOR_ORG = "88888888-0000-4000-8000-0000000000c2";
const AT = "2026-10-06T17:21:54.076Z";
const LEAF = "99999999-0000-4000-8000-000000000002";
const ROOT = "99999999-0000-4000-8000-000000000001";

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

const security = (signedIn = true) => ({
  authenticator: {
    authenticate: () =>
      Promise.resolve(
        signedIn
          ? {
              authUserId: AuthUserIdSchema.parse(
                "a0000000-0000-4000-8000-000000000009",
              ),
            }
          : null,
      ),
  },
  resolver: {
    resolveHumanContext: () =>
      Promise.resolve({ status: "RESOLVED" as const, context: actor }),
  },
});

type Standing = "NONE" | "INTERESTED" | "CONNECTED" | "IN_DILIGENCE";

function relationshipOf(standing: Standing) {
  if (standing === "NONE") return null;
  const state =
    standing === "INTERESTED"
      ? "INTEREST_EXPRESSED"
      : standing === "CONNECTED"
        ? "MEETING_HELD"
        : "IN_DILIGENCE";
  const milestones =
    standing === "INTERESTED"
      ? [{ state: "INTEREST_EXPRESSED", at: AT }]
      : [
          { state: "CONNECTED", at: AT },
          { state: "MEETING_HELD", at: AT },
          ...(standing === "IN_DILIGENCE"
            ? [{ state: "IN_DILIGENCE", at: AT }]
            : []),
        ];
  return {
    relationshipId: REL,
    companyId: COMPANY,
    investorOrganisationId: INVESTOR_ORG,
    state,
    stateSince: AT,
    milestones,
    nextStep: "NONE",
    projectorVersion: "relationship-state.v2",
  };
}

function server(
  options: {
    readonly viewer?: CompanyProfileViewer;
    readonly standing?: Standing;
    readonly dataRoomFails?: boolean;
    readonly signedIn?: boolean;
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
    if (!request.url.endsWith(COMPANY_PROFILE_VIEWER_SEGMENT)) {
      seen.push(
        `${String(request.headers["authorization"])} ${request.url.split("?")[0] ?? ""}`,
      );
    }
    done();
  });
  // Stand-ins for this app's own routes.
  app.get(NETWORK_COMPANY_INTEREST_PATH, () => ({
    interest: {
      interestId: "77777777-0000-4000-8000-000000000001",
      relationshipId: REL,
      companyId: COMPANY,
      status: "EXPRESSED",
      expressedAt: AT,
    },
  }));
  app.get(NETWORK_COMPANY_RELATIONSHIP_PATH, () => ({
    relationship: relationshipOf(options.standing ?? "NONE"),
  }));
  app.get("/v1/network/relationships/:relationshipId/diligence", () => ({
    relationshipId: REL,
    side: "INVESTOR",
    open: true,
    shares: [
      {
        policyId: "66666666-0000-4000-8000-000000000001",
        documentId: "66666666-0000-4000-8000-000000000002",
        title: "Cap table",
        documentType: "CAP_TABLE",
        sharedAt: AT,
      },
    ],
    requests: [],
  }));
  app.get(RELATIONSHIP_MEETINGS_PATH, () => ({ items: [] }));
  app.get(
    `${TAXONOMY_PATH}${TAXONOMY_VOCABULARIES_SEGMENT}/:code${TAXONOMY_NODES_SEGMENT}`,
    () => ({
      items: [
        {
          id: ROOT,
          vocabularyCode: "industry",
          canonicalCode: "software",
          displayName: "Software",
          description: null,
          parentNodeId: null,
          depth: 0,
          status: "ACTIVE",
        },
        {
          id: LEAF,
          vocabularyCode: "industry",
          canonicalCode: "software.devtools",
          displayName: "Developer tools",
          description: null,
          parentNodeId: ROOT,
          depth: 1,
          status: "ACTIVE",
        },
      ],
    }),
  );
  app.get(`${COMPANIES_PATH}/:companyId${COMPANY_DECK_SEGMENT}`, () => ({
    viewer: "INVESTOR",
    companyId: COMPANY,
    deck: {
      documentId: "55555555-0000-4000-8000-000000000001",
      title: "Deck",
      versionNumber: 3,
      pageCount: 12,
      uploadedAt: AT,
      downloadable: false,
      scanned: true,
    },
    extraction: null,
    coaching: null,
  }));
  app.get(
    `${COMPANIES_PATH}/:companyId${COMPANY_DATA_ROOM_SEGMENT}`,
    (_request, reply) =>
      options.dataRoomFails === true
        ? reply.status(500).send({})
        : {
            viewer: "INVESTOR",
            companyId: COMPANY,
            folders: [],
            documents: [],
          },
  );

  const asked: string[] = [];
  registerCompanyProfileViewerRoute(app, {
    withContext: requireActorContextHook(security(options.signedIn)),
    companyIdOf: (request) =>
      String((request.params as { companyId?: unknown }).companyId),
    companyFor: (_actor, companyId) => {
      asked.push(companyId);
      if (companyId !== COMPANY) throw new DocumentNotFoundError();
      return Promise.resolve({ id: COMPANY });
    },
    viewerOf: () => Promise.resolve(options.viewer ?? "INVESTOR"),
    idOf: (company) => company.id,
    sectorNodeIds: () => Promise.resolve([ROOT, LEAF]),
  });
  return { app, seen, asked };
}

const get = (app: FastifyInstance, companyId = COMPANY) =>
  app.inject({
    method: "GET",
    url: `${COMPANIES_PATH}/${companyId}${COMPANY_PROFILE_VIEWER_SEGMENT}`,
    headers: { authorization: "Bearer own-token" },
  });

describe("GET /v1/companies/:companyId/profile/viewer", () => {
  it("an investor in diligence: the facts, each read under their own token", async () => {
    const { app, seen } = server({ standing: "IN_DILIGENCE" });
    const response = await get(app);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const facts = CompanyProfileViewerDtoSchema.parse(response.json());
    expect(facts.viewer).toBe("INVESTOR");
    expect(facts.interest?.status).toBe("EXPRESSED");
    expect(facts.relationship?.state).toBe("IN_DILIGENCE");
    expect(facts.connected).toBe(true);
    expect(facts.met).toBe(true);
    expect(facts.questionsRoute).toEqual({
      kind: "DILIGENCE",
      relationshipId: REL,
    });
    expect(facts.diligence).toEqual({ titles: ["Cap table"] });
    expect(facts.meetings).toEqual([]);
    // Only the deepest of the lineage is named.
    expect(facts.sectorLabels).toEqual(["Developer tools"]);
    expect(facts.arrival).toEqual({ deckVersion: 3, openDocuments: 0 });
    expect(facts.unavailable).toEqual([]);
    expect(seen.length).toBe(7);
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("connected, not in diligence: a chat message; the diligence area is not read", async () => {
    const { app, seen } = server({ standing: "CONNECTED" });
    const facts = CompanyProfileViewerDtoSchema.parse((await get(app)).json());
    expect(facts.questionsRoute).toEqual({ kind: "CHAT", relationshipId: REL });
    expect(facts.diligence).toBeNull();
    expect(seen.some((line) => line.endsWith("/diligence"))).toBe(false);
    await app.close();
  });

  it("not connected: nothing to send to, no calls read", async () => {
    const { app, seen } = server({ standing: "INTERESTED" });
    const facts = CompanyProfileViewerDtoSchema.parse((await get(app)).json());
    expect(facts.connected).toBe(false);
    expect(facts.met).toBe(false);
    expect(facts.questionsRoute).toEqual({ kind: "NOT_CONNECTED" });
    expect(facts.meetings).toBeNull();
    expect(seen.some((line) => line.endsWith("/meetings"))).toBe(false);
    await app.close();
  });

  it("the owner: no interest, relationship, deck or room read; no arrival news", async () => {
    const { app, seen } = server({ viewer: "OWNER" });
    const facts = CompanyProfileViewerDtoSchema.parse((await get(app)).json());
    expect(facts.interest).toBeNull();
    expect(facts.relationship).toBeNull();
    expect(facts.arrival).toBeNull();
    expect(facts.sectorLabels).toEqual(["Developer tools"]);
    expect(seen.map((line) => line.split(" ").pop())).toEqual([
      `${TAXONOMY_PATH}${TAXONOMY_VOCABULARIES_SEGMENT}/industry${TAXONOMY_NODES_SEGMENT}`,
    ]);
    await app.close();
  });

  it("a founder viewing another company: nothing of the overview is read; arrival unknown", async () => {
    const { app, seen } = server({ viewer: "FOUNDER" });
    const facts = CompanyProfileViewerDtoSchema.parse((await get(app)).json());
    expect(facts.sectorLabels).toEqual([]);
    expect(facts.arrival).toEqual({ deckVersion: null, openDocuments: null });
    expect(facts.questionsRoute).toEqual({ kind: "NOT_CONNECTED" });
    expect(seen).toEqual([]);
    await app.close();
  });

  it("a part that cannot be read is unknown and named, never none", async () => {
    const { app } = server({ dataRoomFails: true });
    const facts = CompanyProfileViewerDtoSchema.parse((await get(app)).json());
    expect(facts.arrival).toEqual({ deckVersion: 3, openDocuments: null });
    expect(facts.unavailable).toEqual(["DATA_ROOM"]);
    await app.close();
  });

  it("a company the reader may not see is the profile's 404, and nothing else is read", async () => {
    const { app, seen } = server();
    const response = await get(app, HIDDEN);
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain(REL);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("401 without a session; nothing is read", async () => {
    const { app, seen, asked } = server({ signedIn: false });
    const response = await get(app);
    expect(response.statusCode).toBe(401);
    expect(seen).toEqual([]);
    expect(asked).toEqual([]);
    await app.close();
  });
});

describe("GET /v1/companies/:companyId/founders", () => {
  const founder = (position: number): FounderPersonDto => ({
    companyId: COMPANY,
    companyName: "Brightwell",
    position,
    name: `Founder ${String(position)}`,
    roleLine: "CEO",
    location: null,
    identityVerified: false,
    age: null,
    buildingSince: null,
    companiesFounded: null,
    exits: null,
    inTheirWords: null,
    lookingFor: null,
    background: [],
  });

  function material() {
    const app = Fastify();
    registerProblemHandling(
      app,
      createLogger(
        { serviceName: "api-test", environment: "test" },
        { level: "silent" },
      ),
    );
    const calls: { companyId: string; limit: number }[] = [];
    registerCompanyMaterialRoutes(app, {
      ...security(),
      dataRoom: {
        view: () => Promise.resolve(null),
        open: () => Promise.reject(new Error("unused")),
      },
      companyDeck: {
        view: () => Promise.resolve(null),
        open: () => Promise.reject(new Error("unused")),
      },
      founderPeople: (_actor, companyId, limit) => {
        calls.push({ companyId, limit });
        return Promise.resolve(
          companyId === COMPANY ? [founder(1), founder(3)] : null,
        );
      },
    });
    return { app, calls };
  }

  it("the founders the reader may open, in one call, by position", async () => {
    const { app, calls } = material();
    const response = await app.inject({
      method: "GET",
      url: `${COMPANIES_PATH}/${COMPANY}${COMPANY_FOUNDERS_SEGMENT}`,
    });
    expect(response.statusCode).toBe(200);
    const { items } = CompanyFounderListDtoSchema.parse(response.json());
    expect(items.map((item) => item.position)).toEqual([1, 3]);
    expect(calls).toEqual([
      { companyId: COMPANY, limit: COMPANY_FOUNDERS_LIMIT },
    ]);
    await app.close();
  });

  it("a company whose team the reader may not see is a 404", async () => {
    const { app } = material();
    const response = await app.inject({
      method: "GET",
      url: `${COMPANIES_PATH}/${HIDDEN}${COMPANY_FOUNDERS_SEGMENT}`,
    });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
