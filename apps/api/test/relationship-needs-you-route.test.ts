import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";
import { describe, expect, it } from "vitest";

import {
  CHAT_UNREAD_PATH,
  COMPANY_CAPITAL_LEDGER_PATH,
  createProblemDetails,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_MY_COMMITMENTS_PATH,
  NETWORK_RELATIONSHIP_BRIEFS_PATH,
  NETWORK_RELATIONSHIP_COMMITMENTS_PATH,
  NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH,
  NOTIFICATIONS_PATH,
  PROBLEM_CONTENT_TYPE,
  RelationshipNeedsYouDtoSchema,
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
import { registerRelationshipNeedsYouRoutes } from "../src/http/relationship-needs-you.js";

/**
 * "Needs you" (mobile page loaders, 5 Dec 2026; was the web's
 * Relationships page): the Network context's composition over this app's
 * own routes, read in process under the caller's own token. The own
 * routes are stood in for, each keeping the real one's rule: a company
 * that is not the founder's is its list's 404.
 */

const OWN_COMPANY = "a0000000-0000-4000-8000-000000000001";
const OTHER_COMPANY = "a0000000-0000-4000-8000-000000000002";
const COUNTERPART = "a0000000-0000-4000-8000-0000000000c1";
const REL = "88888888-0000-4000-8000-0000000000b1";
const HELD = "88888888-0000-4000-8000-0000000000b2";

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

const rows = [
  {
    relationshipId: REL,
    counterpart: { kind: "COMPANY", id: COUNTERPART, name: "Kivu" },
    state: "CONNECTED",
    stateSince: "2026-10-10T10:00:00.000Z",
    nextStep: "SCHEDULE_MEETING",
  },
  {
    relationshipId: HELD,
    counterpart: {
      kind: "COMPANY",
      id: "a0000000-0000-4000-8000-0000000000c2",
      name: "Northbeam",
    },
    state: "INVESTED",
    stateSince: "2026-10-13T10:00:00.000Z",
    nextStep: "NONE",
  },
];

function notFound(reply: FastifyReply, requestId: string) {
  const problem = createProblemDetails({
    code: "RESOURCE_NOT_FOUND",
    requestId,
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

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
  app.addHook("onRequest", (request, _reply, done) => {
    if (!request.url.startsWith(NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH)) {
      seen.push(`${String(request.headers["authorization"])} ${request.url}`);
    }
    done();
  });
  // Stand-ins for this app's own routes.
  app.get(NETWORK_INVESTOR_RELATIONSHIPS_PATH, () => ({ items: rows }));
  app.get<{ Params: { companyId: string } }>(
    NETWORK_COMPANY_RELATIONSHIPS_PATH,
    (request, reply) =>
      request.params.companyId !== OWN_COMPANY
        ? notFound(reply, request.id)
        : { items: rows.slice(0, 1) },
  );
  // Unreadable just now: each part is unknown for itself only.
  app.get(NETWORK_RELATIONSHIP_BRIEFS_PATH, (_request, reply) =>
    reply.status(500).send({}),
  );
  app.get(REMINDERS_PATH, () => ({ items: [] }));
  app.get(CHAT_UNREAD_PATH, () => ({
    items: [{ relationshipId: REL, unread: 2 }],
  }));
  app.get(NETWORK_MY_COMMITMENTS_PATH, () => ({ totals: [], commitments: [] }));
  app.get(COMPANY_CAPITAL_LEDGER_PATH, () => ({
    rounds: [],
    currentRoundId: null,
    totals: [],
    commitments: [],
  }));
  app.get(NOTIFICATIONS_PATH, () => ({
    items: [
      {
        id: "e0000000-0000-4000-8000-000000000001",
        kind: "CHAT_MESSAGE",
        title: "Kivu sent a message",
        body: null,
        linkPath: `/relationships/company/${COUNTERPART}/messages`,
        read: false,
        createdAt: "2026-10-12T10:00:00.000Z",
        priority: "NEEDS_YOU",
      },
    ],
    unread: 1,
  }));
  app.get(NETWORK_RELATIONSHIP_COMMITMENTS_PATH, () => ({
    current: null,
    history: [],
    detected: [],
    connected: true,
  }));
  registerRelationshipNeedsYouRoutes(app, {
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

const get = (app: FastifyInstance, query = "") =>
  app.inject({
    method: "GET",
    url: `${NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH}${query}`,
    headers: { authorization: "Bearer own-token" },
  });

describe("GET /v1/network/relationships/needs-you", () => {
  it("an investor's queue, read under their own token: folded notices, steps, an unrecorded investment", async () => {
    const { app, seen } = server();
    const response = await get(app);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const answer = RelationshipNeedsYouDtoSchema.parse(response.json());
    expect(answer.side).toBe("INVESTOR");
    expect(answer.total).toBe(2);
    expect(answer.counts).toEqual({ CONNECTED: 1, INVESTED: 1 });
    expect(answer.steps.map((entry) => entry.step)).toEqual([
      { kind: "REPLY", urgent: true, unread: 2 },
      { kind: "NONE", urgent: false },
    ]);
    // The unread step and its notice are one card; the invested company
    // with no amount recorded is another.
    expect(answer.cards?.map((card) => [card.source, card.title])).toEqual([
      ["RECORD", null],
      ["NOTICE", "Sent a message"],
    ]);
    expect(answer.unavailable).toBe(false);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("only the steps when asked: no notices or commitments are read", async () => {
    const { app, seen } = server();
    const response = await get(app, `?companyId=${OWN_COMPANY}&parts=steps`);
    expect(response.statusCode).toBe(200);
    const answer = RelationshipNeedsYouDtoSchema.parse(response.json());
    expect(answer.side).toBe("COMPANY");
    expect(answer.cards).toBeNull();
    expect(answer.steps).toHaveLength(1);
    expect(seen.some((line) => line.includes(NOTIFICATIONS_PATH))).toBe(false);
    expect(seen.some((line) => line.includes("/commitments"))).toBe(false);
    await app.close();
  });

  it("a company that is not theirs is its list's 404, with no data", async () => {
    const { app } = server();
    const response = await get(app, `?companyId=${OTHER_COMPANY}`);
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain("Kivu");
    expect(response.body).not.toContain(REL);
    await app.close();
  });

  it("401 without a session and 422 on a bad parameter; nothing is read", async () => {
    const signedOut = server({ signedIn: false });
    expect((await get(signedOut.app)).statusCode).toBe(401);
    expect(signedOut.seen).toEqual([]);
    await signedOut.app.close();
    const { app, seen } = server();
    for (const query of ["?companyId=nope", "?parts=everything", "?limit=5"]) {
      expect((await get(app, query)).statusCode, query).toBe(422);
    }
    expect(seen).toEqual([]);
    await app.close();
  });
});
