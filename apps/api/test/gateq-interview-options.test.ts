import { describe, expect, it, vi } from "vitest";

import { parseApiConfig } from "@capital-q/config/api";
import {
  GatewayInterviewOptionsDtoSchema,
  GatewayInterviewOptionsSchema,
  GateqInterviewModesDtoSchema,
  type GatewayInterviewOptions,
} from "@capital-q/contracts";
import {
  GatewayNotFoundError,
  GatewayVersionNotDraftError,
  type Gateway,
  type GatewayVersion,
  type GateQService,
} from "@capital-q/gateq";
import {
  ApplicationIdSchema,
  IntakeRefusedError,
} from "@capital-q/gateq-intake";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";
import { createGateqInterviewPorts } from "../src/gateq/interview-plan.js";

/**
 * B12 over HTTP: the studio's interview options for a draft, the plan
 * standing for paid video interviews, and the applicant's modes.
 */

const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const ORG_A = OrganisationIdSchema.parse(
  "d0000000-0000-4000-8000-00000000000a",
);
const ORG_B = OrganisationIdSchema.parse(
  "d0000000-0000-4000-8000-00000000000b",
);
const actorIn = (organisationId: string, user: string): ActorContext => ({
  userId: UserIdSchema.parse(user),
  tenantId: TENANT,
  organisationId: OrganisationIdSchema.parse(organisationId),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-000000000001",
  ),
  actorType: "HUMAN",
});
const ADMIN_A = actorIn(ORG_A, "b0000000-0000-4000-8000-00000000000a");
const ADMIN_B = actorIn(ORG_B, "b0000000-0000-4000-8000-00000000000b");

const GATEWAY_ID = "66666666-0000-4000-8000-000000000001";
const VERSION_ID = "77777777-0000-4000-8000-000000000001";
const PATH = `/v1/gateq/gateways/${GATEWAY_ID}/versions/${VERSION_ID}/interview-options`;

const GATEWAY: Gateway = {
  id: GATEWAY_ID as Gateway["id"],
  tenantId: TENANT,
  investorOrganisationId: "11111111-0000-4000-8000-000000000013",
  organisationId: ORG_A,
  publicId: "gq_0123456789abcdefghjkmnpqrs",
  name: "Seed programme",
  status: "ACTIVE",
  createdByUserId: ADMIN_A.userId,
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-01T12:00:00.000Z",
};
const VERSION: GatewayVersion = {
  id: VERSION_ID as GatewayVersion["id"],
  gatewayId: GATEWAY.id,
  tenantId: TENANT,
  versionNumber: 1,
  status: "DRAFT",
  inboundMode: "QUALIFIED",
  publicTitle: "Seed",
  publicDescription: null,
  qualificationPolicyVersion: "gateq-qualification.v1",
  createdByUserId: ADMIN_A.userId,
  publishedByUserId: null,
  publishedAt: null,
  supersededAt: null,
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-01T12:00:00.000Z",
};

const VIDEO_STANDING = {
  key: "gateq.video_interviews",
  name: "GateQ video interviews",
  description:
    "Face-to-face video interviews applicants start at your gateways.",
  kind: "MONTHLY" as const,
  unitSingular: "video interview",
  unitPlural: "video interviews",
  included: true,
  limit: 60,
  used: 4,
  resetsAt: "2027-01-01T00:00:00.000Z",
  overridden: false,
};

const notUnderTest = () => Promise.reject(new Error("not under test"));

function build(actor: ActorContext, state: { published?: boolean } = {}) {
  let options: GatewayInterviewOptions = {
    permitted: ["TEXT", "VOICE", "VIDEO"],
    defaultMode: "TEXT",
  };
  // The domain's rule, in miniature: the owning organisation only; members
  // and other organisations are refused by the service, never the route.
  const own = (who: ActorContext) => {
    if (who.organisationId !== GATEWAY.organisationId)
      throw new GatewayNotFoundError();
  };
  const setInterviewOptions = vi.fn(
    (command: Parameters<GateQService["setInterviewOptions"]>[0]) => {
      own(command.actor);
      if (state.published === true) throw new GatewayVersionNotDraftError();
      options = command.options;
      return Promise.resolve({ ...VERSION, interviewOptions: options });
    },
  );
  const gateq = {
    createGateway: notUnderTest,
    listGateways: () => Promise.resolve([GATEWAY]),
    gatewayAccess: notUnderTest,
    getPolicy: notUnderTest,
    listVersions: () => Promise.resolve([]),
    createDraft: notUnderTest,
    replaceDraft: notUnderTest,
    publishVersion: notUnderTest,
    qualifyCompany: notUnderTest,
    authoriseEdit: notUnderTest,
    publicGateway: () => Promise.resolve(null),
    interviewOptions: vi.fn(
      (command: Parameters<GateQService["interviewOptions"]>[0]) => {
        own(command.actor);
        return Promise.resolve({
          gateway: GATEWAY,
          version: VERSION,
          options,
          editable: state.published !== true,
        });
      },
    ),
    setInterviewOptions,
  } satisfies GateQService;
  const summary = vi.fn(() =>
    Promise.resolve({
      accountKey: `o:${ORG_A}`,
      plan: {
        id: "p",
        key: "launch",
        version: 1,
        name: "Launch",
        description: "Launch",
        audience: "ANY" as const,
      },
      source: "LAUNCH_DEFAULT" as const,
      endsAt: null,
      features: [VIDEO_STANDING],
    }),
  );
  const security: ApiSecurityDependencies = {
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
        Promise.resolve({ status: "RESOLVED", context: actor }),
    },
    identities: { lookup: () => Promise.resolve(null) },
  };
  const modes = {
    modes: vi.fn((token: string) =>
      token === "gqs_applicant_token_000000000000001"
        ? Promise.resolve({
            modes: [
              {
                mode: "TEXT" as const,
                permitted: true,
                available: true,
                reason: null,
              },
              {
                mode: "VOICE" as const,
                permitted: true,
                available: true,
                reason: null,
              },
              {
                mode: "VIDEO" as const,
                permitted: true,
                available: false,
                reason: "LIMIT_REACHED" as const,
              },
            ],
            defaultMode: "VIDEO" as const,
            suggestedMode: "VOICE" as const,
          })
        : Promise.reject(new IntakeRefusedError("SESSION_INVALID")),
    ),
  };
  const { app } = createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
    gateq,
    billing: { entitlements: { summary } } as never,
    gateqInterviewModes: { modes },
  });
  return { app, gateq, summary, modes };
}

const auth = { authorization: "Bearer test" };

describe("the studio's interview options", () => {
  it("an admin reads them with the organisation's video plan standing", async () => {
    const { app, summary } = build(ADMIN_A);
    const response = await app.inject({
      method: "GET",
      url: PATH,
      headers: auth,
    });
    expect(response.statusCode).toBe(200);
    const dto = GatewayInterviewOptionsDtoSchema.parse(response.json());
    expect(dto.options.defaultMode).toBe("TEXT");
    expect(dto.editable).toBe(true);
    expect(dto.videoPlan).toMatchObject({ used: 4, limit: 60 });
    // The plan read is the gateway's owning organisation's, from its row.
    expect(summary).toHaveBeenCalledWith({
      organisationId: GATEWAY.organisationId,
      userId: ADMIN_A.userId,
    });
  });

  it("an admin sets them on a draft; the actor is the server's, not the body's", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "PUT",
      url: PATH,
      headers: auth,
      payload: { permitted: ["TEXT", "VOICE"], defaultMode: "VOICE" },
    });
    expect(response.statusCode).toBe(200);
    expect(
      GatewayInterviewOptionsDtoSchema.parse(response.json()).options,
    ).toEqual({ permitted: ["TEXT", "VOICE"], defaultMode: "VOICE" });
    expect(gateq.setInterviewOptions).toHaveBeenCalledWith(
      expect.objectContaining({ actor: ADMIN_A, versionId: VERSION_ID }),
    );
  });

  it("refuses options without typing, a default that is not permitted, and unknown fields", async () => {
    const { app, gateq } = build(ADMIN_A);
    for (const payload of [
      { permitted: ["VOICE"], defaultMode: "VOICE" },
      { permitted: ["TEXT"], defaultMode: "VIDEO" },
      {
        permitted: ["TEXT"],
        defaultMode: "TEXT",
        organisationId: ORG_B,
      },
    ]) {
      const response = await app.inject({
        method: "PUT",
        url: PATH,
        headers: auth,
        payload,
      });
      expect(response.statusCode).toBeGreaterThanOrEqual(400);
      expect(response.statusCode).toBeLessThan(500);
    }
    expect(gateq.setInterviewOptions).not.toHaveBeenCalled();
  });

  it("another organisation gets the same 404 for reading and changing, and no plan is read", async () => {
    const { app, summary } = build(ADMIN_B);
    const read = await app.inject({ method: "GET", url: PATH, headers: auth });
    const write = await app.inject({
      method: "PUT",
      url: PATH,
      headers: auth,
      payload: { permitted: ["TEXT"], defaultMode: "TEXT" },
    });
    expect(read.statusCode).toBe(404);
    expect(write.statusCode).toBe(404);
    expect(summary).not.toHaveBeenCalled();
  });

  it("a published version's options are a 409", async () => {
    const { app } = build(ADMIN_A, { published: true });
    const response = await app.inject({
      method: "PUT",
      url: PATH,
      headers: auth,
      payload: { permitted: ["TEXT"], defaultMode: "TEXT" },
    });
    expect(response.statusCode).toBe(409);
  });
});

describe("the applicant's interview modes", () => {
  it("answers by the guest credential; another is a 404", async () => {
    const { app } = build(ADMIN_A);
    const ok = await app.inject({
      method: "GET",
      url: "/v1/gateq/apply/interview-modes",
      headers: { authorization: "Bearer gqs_applicant_token_000000000000001" },
    });
    expect(ok.statusCode).toBe(200);
    expect(GateqInterviewModesDtoSchema.parse(ok.json()).suggestedMode).toBe(
      "VOICE",
    );
    const forged = await app.inject({
      method: "GET",
      url: "/v1/gateq/apply/interview-modes",
      headers: { authorization: "Bearer gqs_forged" },
    });
    expect(forged.statusCode).toBe(404);
  });
});

describe("the interview ports (rows, never the applicant)", () => {
  const application = {
    id: ApplicationIdSchema.parse("00000000-0000-4000-8000-0000000000a1"),
    tenantId: TENANT,
    gatewayId: GATEWAY_ID,
    gatewayVersionId: VERSION_ID,
  };
  const publishedBare: GatewayVersion = {
    ...VERSION,
    status: "PUBLISHED",
    publishedAt: "2026-12-02T12:00:00.000Z",
    publishedByUserId: UserIdSchema.parse(
      "b0000000-0000-4000-8000-0000000000ff",
    ),
  };
  const published: GatewayVersion = {
    ...publishedBare,
    interviewOptions: { permitted: ["TEXT", "VIDEO"], defaultMode: "VIDEO" },
  };
  const entitlements = {
    check: vi.fn(() =>
      Promise.resolve({
        allowed: true,
        remaining: 3,
        replayed: false,
      } as const),
    ),
    consume: vi.fn(() =>
      Promise.resolve({
        allowed: true,
        remaining: 2,
        replayed: false,
      } as const),
    ),
    release: vi.fn(() => Promise.resolve(true)),
  };
  const ports = (version: GatewayVersion | null, gateway: Gateway | null) =>
    createGateqInterviewPorts({
      gateways: { findById: () => Promise.resolve(gateway) },
      versions: { findById: () => Promise.resolve(version) },
      entitlements,
    });

  it("reads the application's own version, and bills the gateway's organisation under its publisher", async () => {
    const p = ports(published, GATEWAY);
    expect(await p.options(application)).toEqual(published.interviewOptions);
    await p.videoPlan?.consume({
      application,
      idempotencyKey: "gateq-video-session:x",
    });
    expect(entitlements.consume).toHaveBeenCalledWith({
      account: { organisationId: ORG_A, userId: GATEWAY.createdByUserId },
      feature: "gateq.video_interviews",
      idempotencyKey: "gateq-video-session:x",
      actorUserId: published.publishedByUserId,
      surface: "API",
    });
  });

  it("a version of another gateway or tenant fails closed: typing only, no plan", async () => {
    entitlements.check.mockClear();
    const foreign = ports(
      {
        ...published,
        gatewayId:
          "66666666-0000-4000-8000-0000000000ff" as GatewayVersion["gatewayId"],
      },
      GATEWAY,
    );
    expect(await foreign.options(application)).toEqual({
      permitted: ["TEXT"],
      defaultMode: "TEXT",
    });
    expect(await foreign.videoPlan?.check(application)).toEqual({
      allowed: false,
    });
    const otherTenant = ports(published, {
      ...GATEWAY,
      tenantId: TenantIdSchema.parse("c0000000-0000-4000-8000-0000000000ff"),
    });
    expect(await otherTenant.videoPlan?.check(application)).toEqual({
      allowed: false,
    });
    expect(entitlements.check).not.toHaveBeenCalled();
  });

  it("a version without options keeps today's behaviour", async () => {
    const p = ports(publishedBare, GATEWAY);
    expect(
      GatewayInterviewOptionsSchema.parse(await p.options(application)),
    ).toEqual({
      permitted: ["TEXT", "VOICE", "VIDEO"],
      defaultMode: "TEXT",
    });
  });
});
