import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import { FitComparisonDtoSchema, FIT_PARAMETERS } from "@capital-q/contracts";
import type { FitService, FitTopResult } from "@capital-q/discovery";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { registerFitRoutes } from "../src/http/fit.js";

/**
 * Mobile loaders (audit item 4): `GET /v1/fit/top` says NO_MANDATE itself
 * (was the web's rule: nothing considered and no active mandate), asked
 * for the verified actor, never a client-supplied organisation.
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

function comparison(considered: number) {
  return {
    configVersion: "ranking-config.test",
    configLabel: "t",
    parameters: [...FIT_PARAMETERS],
    entries: [],
    considered,
    leftOut: { outsideMandate: 0, notEnoughInformation: 0 },
    computedAt: "2026-12-05T10:00:00.000Z",
  };
}

async function top(
  result: FitTopResult,
  hasActiveMandate?: (actor: ActorContext) => Promise<boolean | null>,
) {
  const asked: ActorContext[] = [];
  const server = Fastify();
  registerFitRoutes(server, {
    fit: { top: () => Promise.resolve(result) } as unknown as FitService,
    qViews: {} as never,
    ...(hasActiveMandate === undefined
      ? {}
      : {
          hasActiveMandate: (actor: ActorContext) => {
            asked.push(actor);
            return hasActiveMandate(actor);
          },
        }),
    authenticator: {
      authenticate: () =>
        Promise.resolve({
          authUserId: AuthUserIdSchema.parse(
            "a0000000-0000-4000-8000-000000000001",
          ),
        }),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: ACTOR }),
    },
  });
  const response = await server.inject({
    method: "GET",
    url: "/v1/fit/top?limit=3",
    headers: { authorization: "Bearer synthetic" },
  });
  await server.close();
  return {
    status: response.statusCode,
    body: FitComparisonDtoSchema.parse(response.json()),
    asked,
  };
}

describe("GET /v1/fit/top state (audit item 4)", () => {
  it("nothing considered and no active mandate is NO_MANDATE", async () => {
    const answer = await top({ kind: "OK", comparison: comparison(0) }, () =>
      Promise.resolve(false),
    );
    expect(answer.status).toBe(200);
    expect(answer.body.state).toBe("NO_MANDATE");
    expect(answer.asked[0]?.organisationId).toBe(ACTOR.organisationId);
  });

  it("nothing considered with an active mandate is READY", async () => {
    const answer = await top({ kind: "OK", comparison: comparison(0) }, () =>
      Promise.resolve(true),
    );
    expect(answer.body.state).toBe("READY");
  });

  it("candidates considered is READY without asking for the mandate", async () => {
    const answer = await top({ kind: "OK", comparison: comparison(4) }, () =>
      Promise.resolve(false),
    );
    expect(answer.body.state).toBe("READY");
    expect(answer.asked).toEqual([]);
  });

  it("the fit service's own NO_MANDATE is NO_MANDATE", async () => {
    const answer = await top({ kind: "NO_MANDATE" }, () =>
      Promise.resolve(true),
    );
    expect(answer.body.state).toBe("NO_MANDATE");
    expect(answer.body.entries).toEqual([]);
  });

  it("a failed mandate read, or none composed, claims nothing", async () => {
    const failed = await top({ kind: "OK", comparison: comparison(0) }, () =>
      Promise.reject(new Error("down")),
    );
    expect(failed.body).not.toHaveProperty("state");
    const absent = await top({ kind: "OK", comparison: comparison(0) });
    expect(absent.body).not.toHaveProperty("state");
  });
});
