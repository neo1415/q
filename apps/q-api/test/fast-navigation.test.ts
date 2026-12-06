import { randomUUID } from "node:crypto";

import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
  Q_FAST_NAVIGATION_PATH,
  type PermittedContextPlan,
} from "@capital-q/contracts";
import { createLogger } from "@capital-q/observability";
import type {
  ContextFirewallPort,
  QToolCallOutcome,
  QToolPort,
} from "@capital-q/q-runtime";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import {
  createFastNavigation,
  type FastNavigationResolver,
} from "../src/composition/fast-navigation.js";
import { registerFastNavigationRoutes } from "../src/http/fast-navigation.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";

/**
 * RECOVERY-2026-10 (C, founder 2026-10-09: "stupid fast"): the code-only
 * navigation reader. A page by name needs no plan and no tool; a record by
 * name goes through the firewall's plan and open_page's own authorize step,
 * and nothing the firewall or open_page refuses ever moves the screen.
 */

const ACTOR: ActorContext = {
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
const SHIFTWELL = "5f1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f70";
const BEARER = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2lnbmF0dXJl";

function planFor(runId: string): PermittedContextPlan {
  return PermittedContextPlanSchema.parse({
    contractVersion: 1,
    policyVersion: Q_CONTEXT_FIREWALL_POLICY_VERSION,
    planId: randomUUID(),
    fingerprint: "0".repeat(64),
    runId,
    tenantId: ACTOR.tenantId,
    actor: { userId: ACTOR.userId, organisationId: ACTOR.organisationId },
    purpose: { capability: "ANSWER", taskClass: "GENERAL_QUESTION" },
    subjects: [],
    scopes: [],
    denied: [],
    maxSensitivity: "PUBLIC",
    allowedLayers: [],
    combinationConstraints: [],
    evaluatedAt: new Date().toISOString(),
    revalidateAfter: new Date(Date.now() + 60_000).toISOString(),
    revalidateOnResume: true,
  });
}

function outcome(data: unknown, ok: boolean): QToolCallOutcome {
  return {
    callId: "c",
    toolName: null,
    toolVersion: null,
    classification: null,
    status: ok ? "SUCCEEDED" : "DENIED",
    failureCode: ok ? null : "NOT_AVAILABLE",
    sensitivity: null,
    result: ok
      ? { ok: true, data }
      : {
          ok: false,
          error: { code: "NOT_AVAILABLE", safeMessage: "Not available." },
        },
    latencyMs: 1,
  };
}

function reader(options: {
  denied?: boolean;
  names?: readonly string[];
  clock?: () => number;
  askerSide?: "FOUNDER" | "INVESTOR";
}) {
  const calls = { plans: 0, opens: [] as unknown[], lists: 0 };
  const firewall: ContextFirewallPort = {
    plan: (request) => {
      calls.plans += 1;
      return Promise.resolve(
        options.denied === true
          ? {
              outcome: "DENIED",
              reason: "NO_AUTHORISED_CONTEXT",
              denied: [],
            }
          : { outcome: "AUTHORISED", plan: planFor(request.runId) },
      );
    },
  };
  const tools: QToolPort = {
    offer: () => Promise.resolve([]),
    execute: (proposal) => {
      calls.opens.push(proposal.arguments);
      const { page, name } = proposal.arguments as {
        page: string;
        name: string;
      };
      return Promise.resolve(
        name === "Shiftwell"
          ? outcome(
              {
                status: "SCREEN_WILL_DO_IT",
                clientAction: { kind: "OPEN_RECORD_PAGE", page, id: SHIFTWELL },
              },
              true,
            )
          : outcome(null, false),
      );
    },
  };
  const resolve = createFastNavigation({
    firewall,
    tools,
    ownRelationships: () => {
      calls.lists += 1;
      return Promise.resolve({
        items: (options.names ?? ["Shiftwell"]).map((name) => ({
          counterpart: { name },
        })),
      });
    },
    clock: options.clock,
    ...(options.askerSide === undefined
      ? {}
      : { askerSide: () => Promise.resolve(options.askerSide ?? null) }),
  });
  return { resolve, calls };
}

describe("R3: the prepared reading context (one preparation per person, not per read)", () => {
  it("partials, the final words and the delegation share one plan, one list and one open", async () => {
    let at = 1_000_000;
    const { resolve, calls } = reader({ clock: () => at });
    const said = "Take me to Shiftwell relationship";
    // Two partials in flight together, then the final, then the delegation.
    const [one, two] = await Promise.all([
      resolve(ACTOR, said),
      resolve(ACTOR, said),
    ]);
    const three = await resolve(ACTOR, said);
    const four = await resolve(ACTOR, said);
    for (const decided of [one, two, three, four]) {
      expect(decided).toMatchObject({
        kind: "NAVIGATE",
        intent: { kind: "OPEN_RECORD_PAGE", id: SHIFTWELL },
      });
    }
    // Before R3: 4 plans, 4 lists, 4+ opens.
    expect(calls.plans).toBe(1);
    expect(calls.lists).toBe(1);
    expect(calls.opens).toHaveLength(1);
    // Past its bound it is prepared again (a revoked grant is honoured).
    at += 20_001;
    await resolve(ACTOR, said);
    expect(calls.plans).toBe(2);
  });

  it("is per person: another member never reuses this one's plan", async () => {
    const { resolve, calls } = reader({ clock: () => 5 });
    await resolve(ACTOR, "Take me to Shiftwell relationship");
    await resolve(
      {
        ...ACTOR,
        userId: UserIdSchema.parse("b0000000-0000-4000-8000-000000000002"),
      },
      "Take me to Shiftwell relationship",
    );
    expect(calls.plans).toBe(2);
  });
});

describe("fast navigation reader (RECOVERY C, stupid fast)", () => {
  it("moves on a page by name with no plan and no tool", async () => {
    const { resolve, calls } = reader({});
    const decided = await resolve(ACTOR, "open discover");
    expect(decided).toMatchObject({
      kind: "NAVIGATE",
      intent: { kind: "NAVIGATE", destination: "DISCOVER" },
    });
    expect(calls).toEqual({ plans: 0, opens: [], lists: 0 });
  });

  it("opens their own record by name through open_page", async () => {
    const { resolve, calls } = reader({});
    const decided = await resolve(ACTOR, "Take me to Shiftwell relationship");
    expect(decided).toMatchObject({
      kind: "NAVIGATE",
      intent: { kind: "OPEN_RECORD_PAGE", id: SHIFTWELL },
    });
    expect(calls.plans).toBe(1);
    expect(calls.opens.length).toBeGreaterThan(0);
  });

  it("never moves when the firewall refuses the plan", async () => {
    const { resolve, calls } = reader({ denied: true });
    const decided = await resolve(ACTOR, "Take me to Shiftwell relationship");
    expect(decided.kind).toBe("LEAVE_TO_Q");
    expect(calls.opens).toEqual([]);
  });

  it("never moves when open_page refuses, and leaves ambiguity to Q", async () => {
    const unknown = reader({ names: ["Shiftwell"] });
    expect(
      (await unknown.resolve(ACTOR, "Take me to Nowhereco relationship")).kind,
    ).toBe("LEAVE_TO_Q");
    const several = reader({ names: ["Shiftwell Labs", "Shiftwell Health"] });
    expect((await several.resolve(ACTOR, "Open Shiftwell")).kind).toBe(
      "LEAVE_TO_Q",
    );
    expect(several.calls.opens).toEqual([]);
  });

  it("answers in well under the page-name budget", async () => {
    const { resolve } = reader({});
    const started = performance.now();
    await resolve(ACTOR, "open relationships");
    expect(performance.now() - started).toBeLessThan(150);
  });
});

async function server(resolve: FastNavigationResolver) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "q-api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  registerFastNavigationRoutes(app, {
    authenticator: {
      authenticate: (request) =>
        Promise.resolve(
          request.headers.authorization === `Bearer ${BEARER}`
            ? {
                authUserId: AuthUserIdSchema.parse(
                  "a0000000-0000-4000-8000-000000000001",
                ),
              }
            : null,
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED" as const, context: ACTOR }),
    },
    resolve,
  });
  await app.ready();
  return app;
}

describe(`POST ${Q_FAST_NAVIGATION_PATH}`, () => {
  it("resolves as the person the server resolved", async () => {
    const seen: ActorContext[] = [];
    const app = await server((actor, text) => {
      seen.push(actor);
      return reader({}).resolve(actor, text);
    });
    const response = await app.inject({
      method: "POST",
      url: Q_FAST_NAVIGATION_PATH,
      headers: { authorization: `Bearer ${BEARER}` },
      payload: { text: "open discover", final: true },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({ kind: "NAVIGATE" });
    expect(seen).toEqual([ACTOR]);
    await app.close();
  });

  it("refuses without a session and refuses a body off the contract", async () => {
    const app = await server(() => Promise.reject(new Error("not reached")));
    const anonymous = await app.inject({
      method: "POST",
      url: Q_FAST_NAVIGATION_PATH,
      payload: { text: "open discover", final: true },
    });
    expect(anonymous.statusCode).toBe(401);
    const invalid = await app.inject({
      method: "POST",
      url: Q_FAST_NAVIGATION_PATH,
      headers: { authorization: `Bearer ${BEARER}` },
      payload: { text: "x".repeat(301), final: true },
    });
    expect(invalid.statusCode).toBe(422);
    await app.close();
  });
});

describe("Lane 7: a document by its name, opened only through the document tools", () => {
  const CERT = "6a1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f71";
  const COMPANY = "7b1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f72";
  const BRIEF = "8c1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f73";

  function documents(answers: {
    readonly dataRoom?: unknown;
    readonly made?: unknown;
    readonly listed?: unknown;
    readonly denied?: boolean;
  }) {
    const calls: { name: string; arguments: unknown }[] = [];
    const firewall: ContextFirewallPort = {
      plan: (request) =>
        Promise.resolve(
          answers.denied === true
            ? { outcome: "DENIED", reason: "NO_AUTHORISED_CONTEXT", denied: [] }
            : { outcome: "AUTHORISED", plan: planFor(request.runId) },
        ),
    };
    const tools: QToolPort = {
      offer: () => Promise.resolve([]),
      execute: (proposal) => {
        calls.push({ name: proposal.name, arguments: proposal.arguments });
        const data =
          proposal.name === "open_company_document"
            ? answers.dataRoom
            : proposal.name === "list_my_documents"
              ? answers.listed
              : answers.made;
        return Promise.resolve(
          data === undefined ? outcome(null, false) : outcome(data, true),
        );
      },
    };
    const resolve = createFastNavigation({
      firewall,
      tools,
      ownRelationships: () => Promise.resolve({ items: [] }),
    });
    return { resolve, calls };
  }

  const certificate = {
    status: "SCREEN_WILL_DO_IT",
    clientAction: {
      kind: "OPEN_RECORD_PAGE",
      page: "DATA_ROOM_DOCUMENT",
      id: CERT,
      companyId: COMPANY,
      title: "Certificate of incorporation",
    },
  };

  const termSheet = {
    status: "SCREEN_WILL_DO_IT",
    clientAction: {
      kind: "OPEN_RECORD_PAGE",
      page: "DATA_ROOM_DOCUMENT",
      id: CERT,
      companyId: COMPANY,
      title: "Halyard term sheet v3.pdf",
    },
  };

  it("opens the one data-room document that matches, with the screen's company as input", async () => {
    const { resolve, calls } = documents({ dataRoom: certificate });
    const decided = await resolve(
      ACTOR,
      "open the certificate of incorporation",
      { companyId: COMPANY },
    );
    expect(decided).toMatchObject({
      kind: "NAVIGATE",
      intent: { page: "DATA_ROOM_DOCUMENT", id: CERT, companyId: COMPANY },
    });
    expect(calls).toContainEqual({
      name: "open_company_document",
      arguments: {
        document: "certificate of incorporation",
        companyId: COMPANY,
      },
    });
  });

  const ownBrief = {
    items: [
      {
        artifactId: BRIEF,
        type: "INVESTOR_BRIEF",
        status: "READY",
        title: "Investor brief for Halyard",
        currentVersion: 1,
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
  };

  it("opens a document Q made by its title (open_page DOCUMENT)", async () => {
    const { resolve } = documents({
      made: {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "OPEN_RECORD_PAGE", page: "DOCUMENT", id: BRIEF },
      },
      listed: ownBrief,
    });
    expect(await resolve(ACTOR, "open the investor brief")).toMatchObject({
      kind: "NAVIGATE",
      intent: { page: "DOCUMENT", id: BRIEF },
    });
  });

  it("a company named in the words goes to the tool as said, never its page", async () => {
    const { resolve, calls } = documents({ dataRoom: termSheet });
    const decided = await resolve(ACTOR, "show me Halyard's term sheet");
    expect(decided).toMatchObject({ intent: { page: "DATA_ROOM_DOCUMENT" } });
    expect(calls.map((call) => call.name)).toEqual(["open_company_document"]);
    expect(calls[0]?.arguments).toEqual({
      document: "term sheet",
      company: "Halyard",
    });
  });

  it("a document they may not open never opens and its name never leaves", async () => {
    // The tool's own answers for "on request" and "several": data for Q's
    // answer, never a screen action.
    for (const answer of [
      {
        status: "ON_REQUEST",
        candidates: [{ documentId: CERT, title: "Secret cap table" }],
        say: "listed on request",
      },
      { status: "WHICH_ONE", candidates: [], say: "several" },
      undefined,
    ]) {
      const { resolve } = documents({ dataRoom: answer });
      const decided = await resolve(ACTOR, "open the cap table");
      // Only the outcome and its time: nothing about the document.
      expect(decided.kind).toBe("LEAVE_TO_Q");
      expect(Object.keys(decided).sort()).toEqual(["kind", "ms"]);
      expect(JSON.stringify(decided)).not.toMatch(/Secret|cap table/iu);
    }
  });

  // Audit 2026-11-13 item 1 (document-shortcut.ts): before the reading,
  // only the document whose own title or type is the one asked opens.
  it("a near name the tools matched by meaning is the reader's, never opened early", async () => {
    const { resolve } = documents({ dataRoom: certificate });
    expect(
      await resolve(ACTOR, "open the incorporation document"),
    ).toMatchObject({ kind: "LEAVE_TO_Q" });
  });

  it("a document Q made opens by its type as well as its title", async () => {
    const { resolve } = documents({
      made: {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "OPEN_RECORD_PAGE", page: "DOCUMENT", id: BRIEF },
      },
      listed: ownBrief,
    });
    expect(await resolve(ACTOR, "open the investor brief")).toMatchObject({
      kind: "NAVIGATE",
    });
    // A title the list does not hold (or no list) never opens early.
    const { resolve: unlisted } = documents({
      made: {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "OPEN_RECORD_PAGE", page: "DOCUMENT", id: BRIEF },
      },
    });
    expect(await unlisted(ACTOR, "open the investor brief")).toMatchObject({
      kind: "LEAVE_TO_Q",
    });
  });

  it("questions, critiques, comparisons, longer turns and negations reach no tool", async () => {
    for (const said of [
      "what does the term sheet say about the valuation?",
      "critique Halyard's investment memo for me",
      "compare the term sheet with the cap table",
      "open the term sheet and tell me what the liquidation preference is",
      "open the certificate of incorporation. then the cap table",
      "don't open the term sheet",
      "ouvre le term sheet de Halyard",
      "abre el term sheet de Halyard",
    ]) {
      const { resolve, calls } = documents({ dataRoom: termSheet });
      expect(await resolve(ACTOR, said)).toMatchObject({
        kind: "LEAVE_TO_Q",
      });
      expect(calls.map((call) => call.name)).not.toContain(
        "open_company_document",
      );
    }
  });

  it("nothing opens when the firewall refuses the person", async () => {
    const { resolve, calls } = documents({
      dataRoom: certificate,
      denied: true,
    });
    expect(
      await resolve(ACTOR, "open the certificate of incorporation"),
    ).toMatchObject({ kind: "LEAVE_TO_Q" });
    expect(calls).toHaveLength(0);
  });

  it("one match in each place is Q's to ask about, never a guess", async () => {
    const { resolve } = documents({
      dataRoom: certificate,
      made: {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "OPEN_RECORD_PAGE", page: "DOCUMENT", id: BRIEF },
      },
    });
    expect(await resolve(ACTOR, "open the financial model")).toMatchObject({
      kind: "LEAVE_TO_Q",
    });
  });
});

describe("batch 13 (owner live 8 Nov): the side is the membership's, not the plan's scopes", () => {
  it("an investor whose plan holds no mandate scope opens the company's chat first", async () => {
    const { resolve, calls } = reader({ askerSide: "INVESTOR" });
    await resolve(ACTOR, "take me to Shiftwell chat");
    expect(calls.opens[0]).toMatchObject({
      page: "RELATIONSHIP_COMPANY_MESSAGES",
    });
  });

  it("without a resolved side, the plan decides as before (no mandate scope: founder)", async () => {
    const { resolve, calls } = reader({});
    await resolve(ACTOR, "take me to Shiftwell chat");
    expect(calls.opens[0]).toMatchObject({
      page: "RELATIONSHIP_INVESTOR_MESSAGES",
    });
  });
});
