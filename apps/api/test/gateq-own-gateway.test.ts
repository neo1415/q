import { describe, expect, it, vi } from "vitest";

import { parseApiConfig } from "@capital-q/config/api";
import {
  GATEQ_OWN_GATEWAY_PATH,
  GATEQ_OWN_GATEWAY_POLICY_PATH,
  GatewayDtoSchema,
  GatewayInterviewOptionsDtoSchema,
  type GatewayInterviewOptions,
} from "@capital-q/contracts";
import {
  GatewayNotFoundError,
  type Gateway,
  type GatewayPolicy,
  type GatewayVersion,
  type GateQService,
} from "@capital-q/gateq";
import {
  AuthorizationDeniedError,
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";
import { createGateqOwnGatewayPort } from "../src/gateq/own-gateway.js";

/**
 * Mobile logic (audit 2026-12-04): opening the gateway, publishing its
 * confirmed rules and changing its live interview options each run whole
 * on the server, as the person the token names. Which gateway is theirs
 * comes from the actor, never from the request.
 */

const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const ORG_A = OrganisationIdSchema.parse(
  "d0000000-0000-4000-8000-00000000000a",
);
const ORG_B = OrganisationIdSchema.parse(
  "d0000000-0000-4000-8000-00000000000b",
);
const INVESTOR_A = "11111111-0000-4000-8000-000000000013";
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
const MEMBER_A = actorIn(ORG_A, "b0000000-0000-4000-8000-00000000000c");
const ADMIN_B = actorIn(ORG_B, "b0000000-0000-4000-8000-00000000000b");

const GATEWAY_ID = "66666666-0000-4000-8000-000000000001";
const PUBLISHED_ID = "77777777-0000-4000-8000-000000000001";
const DRAFT_ID = "77777777-0000-4000-8000-000000000002";

const GATEWAY: Gateway = {
  id: GATEWAY_ID as Gateway["id"],
  tenantId: TENANT,
  investorOrganisationId: INVESTOR_A,
  organisationId: ORG_A,
  publicId: "gq_0123456789abcdefghjkmnpqrs",
  name: "Acme Ventures",
  status: "ACTIVE",
  createdByUserId: ADMIN_A.userId,
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-01T12:00:00.000Z",
};
const version = (
  id: string,
  status: GatewayVersion["status"],
): GatewayVersion => ({
  id: id as GatewayVersion["id"],
  gatewayId: GATEWAY.id,
  tenantId: TENANT,
  versionNumber: status === "DRAFT" ? 2 : 1,
  status,
  inboundMode: "QUALIFIED",
  publicTitle: "Do we fit?",
  publicDescription: null,
  qualificationPolicyVersion: "gateq-qualification.v1",
  createdByUserId: ADMIN_A.userId,
  publishedByUserId: status === "DRAFT" ? null : ADMIN_A.userId,
  publishedAt: status === "DRAFT" ? null : "2026-12-01T12:00:00.000Z",
  supersededAt: null,
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-01T12:00:00.000Z",
});
const CRITERION = {
  position: 1,
  requiredness: "REQUIRED" as const,
  label: "Seed stage",
  config: { type: "STAGE" as const, allowedStageCodes: ["seed"] },
};
const POLICY = {
  gateway: GATEWAY,
  version: version(PUBLISHED_ID, "PUBLISHED"),
  criteria: [
    {
      ...CRITERION,
      id: "88888888-0000-4000-8000-000000000001",
      versionId: PUBLISHED_ID,
    },
  ],
} as unknown as GatewayPolicy;

const notUnderTest = () => Promise.reject(new Error("not under test"));

function build(
  actor: ActorContext,
  state: {
    readonly gateways?: readonly Gateway[];
    readonly investor?: string | null;
    readonly planAllows?: boolean;
  } = {},
) {
  let options: GatewayInterviewOptions = {
    permitted: ["TEXT", "VOICE", "VIDEO"],
    defaultMode: "TEXT",
  };
  // The domain's rule, in miniature: the owning organisation sees it, and
  // only its admin may change it.
  const sees = (who: ActorContext) => {
    if (who.organisationId !== GATEWAY.organisationId)
      throw new GatewayNotFoundError();
  };
  const changes = (who: ActorContext) => {
    sees(who);
    if (who.userId !== ADMIN_A.userId)
      throw new AuthorizationDeniedError("NO_MATCHING_GRANT");
  };
  const gateq = {
    createGateway: vi.fn(
      (command: Parameters<GateQService["createGateway"]>[0]) =>
        Promise.resolve({ ...GATEWAY, name: command.name }),
    ),
    listGateways: vi.fn(() => Promise.resolve(state.gateways ?? [GATEWAY])),
    gatewayAccess: notUnderTest,
    getPolicy: vi.fn((command: Parameters<GateQService["getPolicy"]>[0]) => {
      sees(command.actor);
      return Promise.resolve(POLICY);
    }),
    listVersions: () => Promise.resolve([]),
    createDraft: vi.fn(
      (command: Parameters<GateQService["createDraft"]>[0]) => {
        changes(command.actor);
        return Promise.resolve(version(DRAFT_ID, "DRAFT"));
      },
    ),
    replaceDraft: notUnderTest,
    publishVersion: vi.fn(
      (command: Parameters<GateQService["publishVersion"]>[0]) => {
        changes(command.actor);
        return Promise.resolve(version(DRAFT_ID, "PUBLISHED"));
      },
    ),
    qualifyCompany: notUnderTest,
    authoriseEdit: notUnderTest,
    publicGateway: () => Promise.resolve(null),
    interviewOptions: vi.fn(
      (command: Parameters<GateQService["interviewOptions"]>[0]) => {
        sees(command.actor);
        return Promise.resolve({
          gateway: GATEWAY,
          version: version(command.versionId, "PUBLISHED"),
          options,
          editable: false,
        });
      },
    ),
    setInterviewOptions: vi.fn(
      (command: Parameters<GateQService["setInterviewOptions"]>[0]) => {
        changes(command.actor);
        options = command.options;
        return Promise.resolve(version(DRAFT_ID, "DRAFT"));
      },
    ),
  } satisfies GateQService;
  const check = vi.fn(() =>
    Promise.resolve(
      state.planAllows === false
        ? ({ allowed: false, refusal: {} } as never)
        : { allowed: true as const, remaining: null, replayed: false },
    ),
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
  const { app } = createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
    gateq,
    gateqOwnGateway: createGateqOwnGatewayPort({
      gateq,
      ownInvestorOrganisationId: (who) =>
        Promise.resolve(
          state.investor !== undefined
            ? state.investor
            : who.organisationId === ORG_A
              ? INVESTOR_A
              : null,
        ),
      displayNameFor: () => Promise.resolve("Acme Ventures"),
      entitlements: { check },
    }),
  });
  return { app, gateq, check };
}

const headers = (key: string) => ({
  authorization: "Bearer test",
  "idempotency-key": key,
});

describe("opening their own gateway", () => {
  it("finds their open gateway and publishes an open first version as them", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0001"),
      payload: {},
    });
    expect(response.statusCode).toBe(200);
    expect(GatewayDtoSchema.parse(response.json()).id).toBe(GATEWAY_ID);
    expect(gateq.createGateway).not.toHaveBeenCalled();
    expect(gateq.listGateways).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ADMIN_A,
        investorOrganisationId: INVESTOR_A,
      }),
    );
    expect(gateq.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ADMIN_A,
        inboundMode: "OPEN",
        publicTitle: "Apply to Acme Ventures",
        criteria: [],
      }),
    );
    expect(gateq.publishVersion).toHaveBeenCalledWith(
      expect.objectContaining({ actor: ADMIN_A, versionId: DRAFT_ID }),
    );
  });

  it("creates one named for the organisation when none is open, within the plan", async () => {
    const { app, gateq, check } = build(ADMIN_A, { gateways: [] });
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0002"),
      payload: {},
    });
    expect(response.statusCode).toBe(200);
    expect(check).toHaveBeenCalledOnce();
    expect(gateq.createGateway).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ADMIN_A,
        investorOrganisationId: INVESTOR_A,
        organisationId: ORG_A,
        name: "Acme Ventures",
      }),
    );
  });

  it("a plan with no gateway left creates nothing", async () => {
    const { app, gateq } = build(ADMIN_A, { gateways: [], planAllows: false });
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0003"),
      payload: {},
    });
    expect(response.statusCode).toBe(402);
    expect(gateq.createGateway).not.toHaveBeenCalled();
    expect(gateq.createDraft).not.toHaveBeenCalled();
  });

  it("someone who acts for no investor organisation is refused before any gateway is read", async () => {
    const { app, gateq } = build(ADMIN_B);
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0004"),
      payload: {},
    });
    expect(response.statusCode).toBe(404);
    expect(gateq.listGateways).not.toHaveBeenCalled();
  });

  it("a member who is not an admin publishes nothing", async () => {
    const { app, gateq } = build(MEMBER_A);
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0005"),
      payload: {},
    });
    expect(response.statusCode).toBe(403);
    expect(gateq.publishVersion).not.toHaveBeenCalled();
  });

  it("an organisation named in the body is refused, never used", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "POST",
      url: GATEQ_OWN_GATEWAY_PATH,
      headers: headers("open-key-0006"),
      payload: { investorOrganisationId: INVESTOR_A },
    });
    expect(response.statusCode).toBe(422);
    expect(gateq.createDraft).not.toHaveBeenCalled();
  });

  it("a retried press with the same key runs once", async () => {
    const { app, gateq } = build(ADMIN_A);
    for (let i = 0; i < 2; i += 1) {
      const response = await app.inject({
        method: "POST",
        url: GATEQ_OWN_GATEWAY_PATH,
        headers: headers("open-key-0007"),
        payload: {},
      });
      expect(response.statusCode).toBe(200);
    }
    expect(gateq.publishVersion).toHaveBeenCalledOnce();
  });
});

describe("publishing their confirmed rules", () => {
  it("drafts exactly those rules, renumbered, and publishes them as them", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "PUT",
      url: GATEQ_OWN_GATEWAY_POLICY_PATH,
      headers: headers("policy-key-0001"),
      payload: { criteria: [{ ...CRITERION, position: 9 }] },
    });
    expect(response.statusCode).toBe(200);
    expect(gateq.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ADMIN_A,
        gatewayId: GATEWAY_ID,
        inboundMode: "QUALIFIED",
        criteria: [{ ...CRITERION, position: 1 }],
      }),
    );
    expect(gateq.publishVersion).toHaveBeenCalledOnce();
  });

  it("no open gateway: open it first", async () => {
    const { app, gateq } = build(ADMIN_A, { gateways: [] });
    const response = await app.inject({
      method: "PUT",
      url: GATEQ_OWN_GATEWAY_POLICY_PATH,
      headers: headers("policy-key-0002"),
      payload: { criteria: [] },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      detail: "Open your gateway first.",
    });
    expect(gateq.createDraft).not.toHaveBeenCalled();
  });

  it("a gateway id in the body is refused, never used", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "PUT",
      url: GATEQ_OWN_GATEWAY_POLICY_PATH,
      headers: headers("policy-key-0003"),
      payload: { criteria: [], gatewayId: GATEWAY_ID },
    });
    expect(response.statusCode).toBe(422);
    expect(gateq.createDraft).not.toHaveBeenCalled();
  });
});

describe("changing the live interview options", () => {
  const PATH = `/v1/gateq/gateways/${GATEWAY_ID}/interview-options`;

  it("copies the published version with the new options and publishes it, as them", async () => {
    const { app, gateq } = build(ADMIN_A);
    const response = await app.inject({
      method: "PUT",
      url: PATH,
      headers: headers("options-key-0001"),
      payload: { permitted: ["TEXT", "VOICE"], defaultMode: "VOICE" },
    });
    expect(response.statusCode).toBe(200);
    const dto = GatewayInterviewOptionsDtoSchema.parse(response.json());
    expect(dto.versionId).toBe(DRAFT_ID);
    expect(dto.options).toEqual({
      permitted: ["TEXT", "VOICE"],
      defaultMode: "VOICE",
    });
    expect(gateq.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ADMIN_A,
        inboundMode: "QUALIFIED",
        publicTitle: "Do we fit?",
        criteria: [CRITERION],
      }),
    );
    expect(gateq.setInterviewOptions).toHaveBeenCalledWith(
      expect.objectContaining({ actor: ADMIN_A, versionId: DRAFT_ID }),
    );
    expect(gateq.publishVersion).toHaveBeenCalledWith(
      expect.objectContaining({ actor: ADMIN_A, versionId: DRAFT_ID }),
    );
  });

  it("a member who is not an admin changes nothing", async () => {
    const { app, gateq } = build(MEMBER_A);
    const response = await app.inject({
      method: "PUT",
      url: PATH,
      headers: headers("options-key-0002"),
      payload: { permitted: ["TEXT"], defaultMode: "TEXT" },
    });
    expect(response.statusCode).toBe(403);
    expect(gateq.setInterviewOptions).not.toHaveBeenCalled();
    expect(gateq.publishVersion).not.toHaveBeenCalled();
  });

  it("another organisation's gateway is a 404 and nothing is drafted", async () => {
    const { app, gateq } = build(ADMIN_B);
    const response = await app.inject({
      method: "PUT",
      url: PATH,
      headers: headers("options-key-0003"),
      payload: { permitted: ["TEXT"], defaultMode: "TEXT" },
    });
    expect(response.statusCode).toBe(404);
    expect(gateq.createDraft).not.toHaveBeenCalled();
  });
});
