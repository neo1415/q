import { afterEach, describe, expect, it, vi } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  COMPANIES_PATH,
  DISCOVERY_SAVED_PATH,
  qRoomCardPath,
  QRoomCardViewSchema,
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
import {
  boundedOwnFetch,
  createRoomCardReader,
} from "../src/composition/room-cards.js";

/**
 * Mobile phase 3: GET /v1/q/room/cards/:object/:id fills a Q room card
 * from the pages' own reads under the caller's token. Another person's
 * record is the owner's 404, passed on as this card's absence with
 * nothing of the owner's answer in it.
 */

const TOKEN_A = "h.alice.s";
const TOKEN_B = "h.bola.s";
const TOKENS = [TOKEN_A, TOKEN_B];

const COMPANY = "c1000000-0000-4000-8000-000000000001";
const SAVED = "c1000000-0000-4000-8000-000000000002";

function context(n: number): ActorContext {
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

const problem = (status: number, code: string, detail: string) =>
  Response.json(
    { type: "about:blank", title: "No", status, code, detail, requestId: "r" },
    { status, headers: { "content-type": "application/problem+json" } },
  );

function build() {
  const seen: string[] = [];
  const apiFetch: typeof fetch = (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const token = (
      new Headers(init?.headers).get("authorization") ?? ""
    ).replace(/^Bearer /u, "");
    seen.push(`${url.pathname} ${token}`);
    if (url.pathname === DISCOVERY_SAVED_PATH && token === TOKEN_A) {
      return Promise.resolve(Response.json({ companyIds: [SAVED] }));
    }
    if (url.pathname.startsWith(`${COMPANIES_PATH}/${COMPANY}`)) {
      // Alice's profile read breaks upstream; Bola may not open it.
      return Promise.resolve(
        token === TOKEN_A
          ? new Response("upstream down", { status: 503 })
          : problem(404, "RESOURCE_NOT_FOUND", "Company Acme is private"),
      );
    }
    return Promise.resolve(
      problem(403, "PERMISSION_DENIED", "Bola has 3 hidden documents"),
    );
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) => {
        const header = request.headers.authorization;
        const index = TOKENS.findIndex((token) => header === `Bearer ${token}`);
        return Promise.resolve(
          index < 0
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  `a0000000-0000-4000-8000-00000000000${index + 1}`,
                ),
              },
        );
      },
    },
    resolver: {
      resolveHumanContext: (input) =>
        Promise.resolve({
          status: "RESOLVED",
          context: context(Number(input.principal.authUserId.slice(-1))),
        }),
    },
  };
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    roomCard: createRoomCardReader("http://api.test", apiFetch),
  });
  return { app, seen };
}

const get = (
  app: ReturnType<typeof build>["app"],
  token: string | null,
  url: string,
) =>
  app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });

describe("GET /v1/q/room/cards/:object/:id", () => {
  it("fills the person's own card from the page's read, under their token only", async () => {
    const { app, seen } = build();
    const response = await get(
      app,
      TOKEN_A,
      qRoomCardPath({
        object: "SAVED_COMPARISON",
        id: COMPANY,
        title: "Saved",
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(QRoomCardViewSchema.parse(response.json())).toEqual({
      heading: "Your saved companies, side by side",
      lead: "Save at least two companies to compare them.",
      facts: [],
      items: [],
      more: 0,
      href: null,
      open: "Open Saved",
    });
    expect(seen).toEqual([`${DISCOVERY_SAVED_PATH} ${TOKEN_A}`]);
    await app.close();
  });

  it("is 401 without a session, and reads nothing", async () => {
    const { app, seen } = build();
    const response = await get(
      app,
      null,
      qRoomCardPath({ object: "COMPANY_PROFILE", id: COMPANY, title: "Acme" }),
    );
    expect(response.statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("refuses a malformed id, an unknown kind, no title and an extra query (422)", async () => {
    const { app, seen } = build();
    for (const url of [
      qRoomCardPath({
        object: "COMPANY_PROFILE",
        id: "not-a-uuid",
        title: "A",
      }),
      `/v1/q/room/cards/EVERYTHING/${COMPANY}?title=A`,
      `/v1/q/room/cards/COMPANY_PROFILE/${COMPANY}`,
      `${qRoomCardPath({ object: "COMPANY_PROFILE", id: COMPANY, title: "A" })}&organisationId=d0000000-0000-4000-8000-000000000002`,
    ]) {
      const response = await get(app, TOKEN_A, url);
      expect(response.statusCode, url).toBe(422);
      expect(response.headers["content-type"]).toContain(
        "application/problem+json",
      );
    }
    expect(seen).toEqual([]);
    await app.close();
  });

  it("another person's record is a 404 with nothing of the owner's answer", async () => {
    const { app, seen } = build();
    for (const object of ["COMPANY_PROFILE", "DATA_ROOM"] as const) {
      const response = await get(
        app,
        TOKEN_B,
        qRoomCardPath({ object, id: COMPANY, title: "Acme" }),
      );
      expect(response.statusCode, object).toBe(404);
      expect(response.headers["content-type"]).toContain(
        "application/problem+json",
      );
      expect(response.body).not.toContain("Acme");
      expect(response.body).not.toContain("hidden documents");
    }
    // Only Bola's own token ever reached the API.
    expect(seen.every((line) => line.endsWith(` ${TOKEN_B}`))).toBe(true);
    await app.close();
  });

  it("an owner that fails is not turned into absence or an empty card", async () => {
    const { app } = build();
    const response = await get(
      app,
      TOKEN_A,
      qRoomCardPath({ object: "COMPANY_PROFILE", id: COMPANY, title: "Acme" }),
    );
    expect(response.statusCode).toBeGreaterThanOrEqual(500);
    await app.close();
  });
});

describe("boundedOwnFetch", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives up on an in-process read that runs past its bound", async () => {
    vi.useFakeTimers();
    const never: typeof fetch = () => new Promise<Response>(() => undefined);
    const read = boundedOwnFetch(never, 6_000)("http://q-api.internal/x");
    const settled = read.then(
      () => "answered",
      (error: unknown) => (error instanceof Error ? error.message : "?"),
    );
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await settled).toBe("room card read timed out");
  });

  it("answers within the bound and leaves no timer behind", async () => {
    vi.useFakeTimers();
    const ok: typeof fetch = () => Promise.resolve(new Response("{}"));
    const response = await boundedOwnFetch(
      ok,
      6_000,
    )("http://q-api.internal/x");
    expect(response.status).toBe(200);
    expect(vi.getTimerCount()).toBe(0);
  });
});
