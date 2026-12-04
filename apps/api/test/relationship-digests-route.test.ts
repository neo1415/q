import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";

import {
  COMPANIES_PATH,
  COMPANY_NETWORK_PREVIEW_SEGMENT,
  createProblemDetails,
  DISCOVERY_INVESTOR_PATH,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_RELATIONSHIP_BRIEFS_PATH,
  NETWORK_RELATIONSHIP_DIGESTS_PATH,
  PROBLEM_CONTENT_TYPE,
  RelationshipDigestListSchema,
  REMINDERS_PATH,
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
import { registerRelationshipDigestRoutes } from "../src/http/relationship-digests.js";

/**
 * `GET /v1/network/relationship-digests` (mobile 2026-12-04): the Network
 * context's composition over this app's own routes, read in process under
 * the caller's own token. The own routes are stood in for here, each
 * keeping the real one's rule: a list is the token holder's own, a company
 * that is not theirs is a 404.
 */

const OWN_COMPANY = "a0000000-0000-4000-8000-000000000001";
const OTHER_COMPANY = "a0000000-0000-4000-8000-000000000002";
const REL_A = "88888888-0000-4000-8000-0000000000b1";
const REL_B = "88888888-0000-4000-8000-0000000000b2";
const OTHERS_REL = "88888888-0000-4000-8000-0000000000b9";
const INVESTOR_ORG = "88888888-0000-4000-8000-0000000000c2";
const COUNTERPART_COMPANY = "88888888-0000-4000-8000-0000000000c1";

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

const summary = (
  relationshipId: string,
  kind: "COMPANY" | "INVESTOR_ORGANISATION",
) => ({
  relationshipId,
  counterpart: {
    kind,
    id: kind === "COMPANY" ? COUNTERPART_COMPANY : INVESTOR_ORG,
    name: kind === "COMPANY" ? "Tensorgate" : "Seed Fund",
  },
  state: "CONNECTED",
  stateSince: "2026-10-06T17:21:54.076Z",
  nextStep: "AWAIT_ANSWER",
});

function server(options: { readonly signedIn?: boolean } = {}) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const seen: string[] = [];
  const own = (app: FastifyInstance) => {
    const tokenOf = (headers: Record<string, unknown>) =>
      headers["authorization"];
    // Stand-ins for this app's own routes, checked by the caller's token.
    app.addHook("onRequest", (request, _reply, done) => {
      if (!request.url.startsWith(NETWORK_RELATIONSHIP_DIGESTS_PATH)) {
        seen.push(`${String(tokenOf(request.headers))} ${request.url}`);
      }
      done();
    });
    const list = (items: unknown[]) => ({ items });
    app.get(NETWORK_INVESTOR_RELATIONSHIPS_PATH, () =>
      list([summary(REL_A, "COMPANY")]),
    );
    app.get<{ Params: { companyId: string } }>(
      NETWORK_COMPANY_RELATIONSHIPS_PATH,
      (request, reply) => {
        if (request.params.companyId !== OWN_COMPANY) {
          const problem = createProblemDetails({
            code: "RESOURCE_NOT_FOUND",
            requestId: request.id,
          });
          return reply
            .status(problem.status)
            .type(PROBLEM_CONTENT_TYPE)
            .send(problem);
        }
        return list([
          summary(REL_A, "INVESTOR_ORGANISATION"),
          summary(REL_B, "INVESTOR_ORGANISATION"),
        ]);
      },
    );
    app.get(NETWORK_RELATIONSHIP_BRIEFS_PATH, () => ({ items: [] }));
    app.get(REMINDERS_PATH, () => ({ items: [] }));
    app.get(`${COMPANIES_PATH}/:id${COMPANY_NETWORK_PREVIEW_SEGMENT}`, () => ({
      companyId: COUNTERPART_COMPANY,
      canonicalName: "Tensorgate",
      legalName: null,
      websiteUrl: null,
      foundedDate: null,
      headquartersCountry: "GB",
      headquartersCity: null,
      currentStageCode: "seed",
      shortDescription: "Inference chips",
      primaryDescription: null,
      companyStatus: "active",
      networkVisible: true,
    }));
    app.get(DISCOVERY_INVESTOR_PATH, (_request, reply) =>
      reply.status(404).send({}),
    );
  };
  own(app);
  registerRelationshipDigestRoutes(app, {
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

const get = (app: FastifyInstance, query: string) =>
  app.inject({
    method: "GET",
    url: `${NETWORK_RELATIONSHIP_DIGESTS_PATH}?${query}`,
    headers: { authorization: "Bearer own-token" },
  });

describe("GET /v1/network/relationship-digests", () => {
  it("an investor's own rows, read under their own token", async () => {
    const { app, seen } = server();
    const response = await get(app, `ids=${REL_A},${OTHERS_REL}`);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const { items } = RelationshipDigestListSchema.parse(response.json());
    expect(items.map((item) => item.relationshipId)).toEqual([REL_A]);
    expect(items[0]?.counterpart).toEqual({
      kind: "COMPANY",
      about: "Inference chips",
      websiteUrl: null,
      stageCode: "seed",
      countryCode: "GB",
    });
    // Unknown, never empty: the brief read held nothing for it.
    expect(items[0]?.messages).toBeNull();
    expect(items[0]?.callsRead).toBe(false);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("a founder's own company; an investor Discover hides is shown as nothing", async () => {
    const { app } = server();
    const response = await get(
      app,
      `companyId=${OWN_COMPANY}&ids=${REL_B},${REL_A}`,
    );
    expect(response.statusCode).toBe(200);
    const { items } = RelationshipDigestListSchema.parse(response.json());
    expect(items.map((item) => item.relationshipId)).toEqual([REL_A, REL_B]);
    expect(items.every((item) => item.counterpart === null)).toBe(true);
    await app.close();
  });

  it("another organisation's company is its list's 404, with no data", async () => {
    const { app } = server();
    const response = await get(app, `companyId=${OTHER_COMPANY}&ids=${REL_A}`);
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain(REL_A);
    await app.close();
  });

  it("401 without a session; nothing is read", async () => {
    const { app, seen } = server({ signedIn: false });
    const response = await get(app, `ids=${REL_A}`);
    expect(response.statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("422 on a missing, malformed or extra parameter; nothing is read", async () => {
    const { app, seen } = server();
    const many = Array.from(
      { length: 21 },
      (_, at) => `88888888-0000-4000-8000-${String(at).padStart(12, "0")}`,
    ).join(",");
    for (const query of [
      "",
      "ids=not-a-uuid",
      `ids=${many}`,
      `ids=${REL_A}&companyId=nope`,
      `ids=${REL_A}&limit=5`,
    ]) {
      const response = await get(app, query);
      expect(response.statusCode, query).toBe(422);
    }
    expect(seen).toEqual([]);
    await app.close();
  });
});
