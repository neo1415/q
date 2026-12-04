import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  ArrivalBriefingSchema,
  NOTIFICATIONS_PATH,
  Q_ARRIVAL_BRIEFING_PATH,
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
import { createArrivalBriefingAssembler } from "../src/composition/arrival-briefing.js";
import { createArrivalSnapshots } from "../src/composition/arrival-snapshot.js";
import {
  tensorGateBrief,
  tensorGateReport,
} from "./arrival-snapshot.fixtures.js";

/**
 * Mobile phase 2: POST /v1/q/arrival/briefing assembles the arrival
 * briefing in the Q API from its owners' public reads, under the caller's
 * own token. The Capital Q API is faked at its HTTP boundary; the Q API's
 * own reads run in process through the registered routes.
 */

const API = "http://api.test";

/** A token the fake authenticator knows, carrying its sign-up name. */
function tokenFor(who: "A" | "B", name: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: who, user_metadata: { display_name: name } }),
  ).toString("base64url");
  return `h.${payload}.s`;
}
const TOKEN_A = tokenFor("A", "Abena Mensah");
const TOKEN_B = tokenFor("B", "Bola Ade");

function context(n: 1 | 2): ActorContext {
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

const notice = (id: string, title: string) => ({
  id,
  kind: "CHAT_MESSAGE",
  title,
  body: null,
  linkPath: "/relationships/x",
  read: false,
  createdAt: "2026-12-04T08:00:00.000Z",
  priority: "NEEDS_YOU",
});

/** Each person's own notices, by the bearer token the API was called with. */
const NOTICES: Readonly<Record<string, readonly unknown[]>> = {
  [TOKEN_A]: [
    notice("10000000-0000-4000-8000-000000000001", "Halyard is waiting"),
  ],
  [TOKEN_B]: [
    notice("20000000-0000-4000-8000-000000000002", "Zino is waiting"),
  ],
};

function build(options: { readonly noticesDown?: boolean } = {}) {
  const seen: string[] = [];
  const apiFetch: typeof fetch = (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const auth = new Headers(init?.headers).get("authorization") ?? "";
    const token = auth.replace(/^Bearer /u, "");
    seen.push(
      `${url.pathname} ${token === TOKEN_A ? "A" : token === TOKEN_B ? "B" : "?"}`,
    );
    if (url.pathname === NOTIFICATIONS_PATH) {
      if (options.noticesDown === true) {
        return Promise.resolve(new Response("upstream down", { status: 503 }));
      }
      return Promise.resolve(
        Response.json({ items: NOTICES[token] ?? [], unread: 1 }),
      );
    }
    // Everything else: the API's own answer that there is none.
    return Promise.resolve(
      Response.json(
        {
          type: "about:blank",
          title: "Not found",
          status: 404,
          code: "RESOURCE_NOT_FOUND",
          requestId: "r",
        },
        {
          status: 404,
          headers: { "content-type": "application/problem+json" },
        },
      ),
    );
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) => {
        const header = request.headers.authorization;
        const user =
          header === `Bearer ${TOKEN_A}`
            ? "1"
            : header === `Bearer ${TOKEN_B}`
              ? "2"
              : null;
        return Promise.resolve(
          user === null
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  `a0000000-0000-4000-8000-00000000000${user}`,
                ),
              },
        );
      },
    },
    resolver: {
      resolveHumanContext: (input) =>
        Promise.resolve({
          status: "RESOLVED",
          context: context(input.principal.authUserId.endsWith("2") ? 2 : 1),
        }),
    },
  };
  // Only person 1 has something in their snapshot.
  const snapshots = createArrivalSnapshots({
    attention: (actor) =>
      Promise.resolve(
        actor.userId === context(1).userId
          ? tensorGateReport()
          : { ...tensorGateReport(), items: [] },
      ),
    briefs: (actor) =>
      Promise.resolve(
        actor.userId === context(1).userId ? [tensorGateBrief()] : [],
      ),
    probe: () => Promise.resolve({ epoch: "a".repeat(32), stamp: "s" }),
  });
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    arrivalSnapshots: snapshots,
    arrivalBriefing: createArrivalBriefingAssembler(API, apiFetch),
  });
  return { app, seen };
}

const post = (
  app: ReturnType<typeof build>["app"],
  token: string | null,
  body: unknown = { since: "2026-12-03T09:00:00.000Z" },
) =>
  app.inject({
    method: "POST",
    url: Q_ARRIVAL_BRIEFING_PATH,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
    payload: body as Record<string, unknown>,
  });

describe("POST /v1/q/arrival/briefing", () => {
  it("is the signed-in person's own briefing, in the contract's shape", async () => {
    const { app, seen } = build();
    const response = await post(app, TOKEN_A);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = ArrivalBriefingSchema.parse(response.json());
    expect(body.firstName).toBe("Abena");
    expect(body.waiting).toEqual(["Halyard is waiting"]);
    // The snapshot was read in process, through its own route.
    expect(body.snapshot?.items.length).toBeGreaterThan(0);
    expect(body.attention?.items.length).toBeGreaterThan(0);
    // Every Capital Q API read carried this person's own token.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((line) => line.endsWith(" A"))).toBe(true);
    await app.close();
  });

  it("is 401 without a session, and asks no source", async () => {
    const { app, seen } = build();
    const response = await post(app, null);
    expect(response.statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("refuses a body that names more than the device remembers", async () => {
    const { app } = build();
    const response = await post(app, TOKEN_A, {
      since: null,
      tenantId: "c0000000-0000-4000-8000-000000000002",
    });
    expect(response.statusCode).toBe(422);
    expect(response.headers["content-type"]).toContain(
      "application/problem+json",
    );
    await app.close();
  });

  it("leaves a failed source out, never failing the briefing", async () => {
    const { app } = build({ noticesDown: true });
    const response = await post(app, TOKEN_A);
    expect(response.statusCode).toBe(200);
    const body = ArrivalBriefingSchema.parse(response.json());
    expect(body.waiting).toEqual([]);
    // The approvals and work reads are not composed in this app: absent.
    expect(body.activity).toBeNull();
    expect(body.cards).toEqual([]);
    await app.close();
  });

  it("never shows another person's data", async () => {
    const { app, seen } = build();
    const response = await post(app, TOKEN_B);
    expect(response.statusCode).toBe(200);
    const text = response.body;
    expect(text).not.toContain("Halyard");
    expect(text).not.toContain("Abena");
    expect(text).not.toContain("TensorGate");
    const body = ArrivalBriefingSchema.parse(response.json());
    expect(body.firstName).toBe("Bola");
    expect(body.waiting).toEqual(["Zino is waiting"]);
    expect(seen.every((line) => line.endsWith(" B"))).toBe(true);
    await app.close();
  });
});
