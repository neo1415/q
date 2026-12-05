import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import { KYB_PATH, KybViewDtoSchema } from "@capital-q/contracts";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";
import type { KybService, KybView } from "@capital-q/verification";

import { registerProblemHandling } from "../src/http/problem-handler.js";
import { registerReviewsKybRoutes } from "../src/http/reviews-kyb.js";

/**
 * Mobile page loaders item 11: GET /v1/kyb carries the server's `nudge`,
 * `optional` and `parts`, for the caller's own resolved organisation only
 * (nothing in the request names one).
 */

const USER = UserIdSchema.parse("b0000000-0000-4000-8000-000000000001");
const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const ORG = OrganisationIdSchema.parse("d0000000-0000-4000-8000-000000000001");
const OTHER_ORG = "d0000000-0000-4000-8000-000000000002";

const view = (
  standing: KybView["standing"],
  person: KybView["person"]["standing"],
  affiliation: "CONFIRMED_BY_ORGANISATION" | "NOT_CONFIRMED" = "NOT_CONFIRMED",
): KybView => ({
  standing,
  submission: null,
  organisationName: "Nixo",
  organisationKind: "COMPANY",
  person: {
    standing: person,
    declineReason: null,
    affiliation,
    submission: null,
  },
});

function build(options: {
  readonly signedIn?: boolean;
  readonly current?: KybView | null;
}) {
  const asked: ActorContext[] = [];
  const kyb: KybService = {
    current: (actor) => {
      asked.push(actor);
      return Promise.resolve(
        options.current === undefined
          ? view("PENDING", "NOT_REQUESTED")
          : options.current,
      );
    },
    submit: () => Promise.reject(new Error("unused")),
  };
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  registerReviewsKybRoutes(app, {
    reviews: {
      requestReview: () => Promise.reject(new Error("unused")),
      ownReviews: () => Promise.reject(new Error("unused")),
    },
    kyb,
    authenticator: {
      authenticate: () =>
        Promise.resolve(
          options.signedIn === false
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  "a0000000-0000-4000-8000-000000000001",
                ),
              },
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({
          status: "RESOLVED" as const,
          context: {
            userId: USER,
            tenantId: TENANT,
            organisationId: ORG,
            membershipId: MembershipIdSchema.parse(
              "e0000000-0000-4000-8000-000000000001",
            ),
            actorType: "HUMAN" as const,
          },
        }),
    },
  });
  return { app, asked };
}

describe("GET /v1/kyb: nudge, optional and parts (item 11)", () => {
  it("decides the three on the server", async () => {
    const { app, asked } = build({});
    const response = await app.inject({
      method: "GET",
      url: KYB_PATH,
      // A smuggled organisation in the query is not how one is chosen.
      query: { organisationId: OTHER_ORG },
    });
    expect(response.statusCode).toBe(200);
    const body = KybViewDtoSchema.parse(response.json());
    expect(body).toMatchObject({
      standing: "PENDING",
      nudge: "NEEDS_YOU",
      optional: false,
      parts: { organisation: true, person: true },
    });
    expect(asked.map((actor) => actor.organisationId)).toEqual([ORG]);
    await app.close();
  });

  it("asks nothing of a member the verified organisation confirmed", async () => {
    const { app } = build({
      current: view("VERIFIED", "NOT_REQUESTED", "CONFIRMED_BY_ORGANISATION"),
    });
    const body = KybViewDtoSchema.parse(
      (await app.inject({ method: "GET", url: KYB_PATH })).json(),
    );
    expect(body).toMatchObject({
      nudge: null,
      optional: true,
      parts: { organisation: false, person: true },
    });
    await app.close();
  });

  it("no nudge once both are verified", async () => {
    const { app } = build({ current: view("VERIFIED", "VERIFIED") });
    const body = KybViewDtoSchema.parse(
      (await app.inject({ method: "GET", url: KYB_PATH })).json(),
    );
    expect(body.nudge).toBeNull();
    expect(body.parts).toEqual({ organisation: false, person: false });
    await app.close();
  });

  it("signed out is 401; no organisation chosen is refused", async () => {
    const out = build({ signedIn: false });
    const signedOut = await out.app.inject({ method: "GET", url: KYB_PATH });
    expect(signedOut.statusCode).toBe(401);
    expect(out.asked).toEqual([]);
    await out.app.close();
    const none = build({ current: null });
    const refused = await none.app.inject({ method: "GET", url: KYB_PATH });
    expect(refused.statusCode).toBe(403);
    await none.app.close();
  });
});
