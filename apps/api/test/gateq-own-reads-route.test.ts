import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import { describe, expect, it } from "vitest";

import {
  COMPANIES_PATH,
  createProblemDetails,
  DOCUMENTS_PATH,
  GATEQ_GATEWAY_PATH,
  GATEQ_MY_APPLICATIONS_PATH,
  GATEQ_OWN_GATEWAY_PATH,
  GATEQ_OWN_GATEWAY_POLICY_PATH,
  GATEQ_PUBLIC_GATEWAY_PATH,
  GatewayApplicantMeDtoSchema,
  INVESTOR_MANDATES_SUFFIX,
  INVESTORS_PATH,
  ME_PROFILE_PATH,
  OwnGatewayDtoSchema,
  OwnGatewayPolicyDtoSchema,
  PROBLEM_CONTENT_TYPE,
  type InvestorMandateDto,
  type QOwnContext,
} from "@capital-q/contracts";
import type { Gateway, GateQService } from "@capital-q/gateq";
import { DUPLICATE_APPLICATION_WINDOW_MS } from "@capital-q/gateq-intake";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { mandateDraftText } from "../src/gateq/mandate-draft.js";
import { createGateqOwnGatewayPort } from "../src/gateq/own-gateway.js";
import { registerGateqOwnReadRoutes } from "../src/http/gateq-own-reads.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";

/**
 * GateQ page reads (mobile page loaders item 15, 5 Dec 2026; were the web's
 * /gateq and /g/[publicId] loaders). Which gateway is theirs comes from the
 * verified actor; every other part is this app's own route, stood in for
 * here with the real one's rule, read in process under the caller's own
 * token. Synthetic ids only.
 */

const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const actorIn = (organisationId: string, user: string): ActorContext => ({
  userId: UserIdSchema.parse(user),
  tenantId: TENANT,
  organisationId: OrganisationIdSchema.parse(organisationId),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-000000000001",
  ),
  actorType: "HUMAN",
});
// "a": an investor admin with gateways; "b": an investor with none;
// "c": a founder (no investor organisation).
const ACTORS: Readonly<Record<string, ActorContext>> = {
  a: actorIn(
    "d0000000-0000-4000-8000-00000000000a",
    "b0000000-0000-4000-8000-00000000000a",
  ),
  b: actorIn(
    "d0000000-0000-4000-8000-00000000000b",
    "b0000000-0000-4000-8000-00000000000b",
  ),
  c: actorIn(
    "d0000000-0000-4000-8000-00000000000c",
    "b0000000-0000-4000-8000-00000000000c",
  ),
};
const AUTH_IDS: Readonly<
  Record<string, ReturnType<typeof AuthUserIdSchema.parse>>
> = {
  a: AuthUserIdSchema.parse("a0000000-0000-4000-8000-00000000000a"),
  b: AuthUserIdSchema.parse("a0000000-0000-4000-8000-00000000000b"),
  c: AuthUserIdSchema.parse("a0000000-0000-4000-8000-00000000000c"),
};
const INVESTOR_A = "11111111-0000-4000-8000-00000000000a";
const INVESTOR_B = "11111111-0000-4000-8000-00000000000b";
const COMPANY_C = "a0000000-0000-4000-8000-00000000000c";
const MANDATE = "22222222-0000-4000-8000-000000000001";
const PUBLIC_ID = "gq_0123456789abcdefghjkmnpqrs";
const OTHER_PUBLIC_ID = "gq_zzzz456789abcdefghjkmnpqrs";
const NOW = new Date("2026-12-05T12:00:00.000Z");

const gateway = (
  n: number,
  status: Gateway["status"],
  publicId = PUBLIC_ID,
): Gateway =>
  ({
    id: `66666666-0000-4000-8000-00000000000${String(n)}` as Gateway["id"],
    tenantId: TENANT,
    investorOrganisationId: INVESTOR_A,
    organisationId: ACTORS["a"]?.organisationId ?? "",
    publicId,
    name: `Gate ${String(n)}`,
    status,
    createdByUserId: ACTORS["a"]?.userId ?? "",
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-01T12:00:00.000Z",
  }) as Gateway;

const MANDATE_DTO: InvestorMandateDto = {
  id: MANDATE,
  investorOrganisationId: INVESTOR_A,
  name: "Savanna Seed Fund I",
  status: "ACTIVE",
  effectiveFrom: null,
  effectiveTo: null,
  discoveryMode: null,
  chequeRange: { currency: "USD", min: "250000", max: "1000000" },
  minStageCode: "pre_seed",
  maxStageCode: "seed",
  rawMandateText: "We back B2B software and fintech founders in Africa.",
  constraints: [],
  taxonomyPreferences: [
    {
      nodeId: "33333333-3333-4333-8333-333333333333",
      vocabularyCode: "industry",
      canonicalCode: "fintech",
      preferenceStrength: "STRONG",
      isExclusion: false,
    },
    {
      nodeId: "44444444-4444-4444-8444-444444444444",
      vocabularyCode: "geography",
      canonicalCode: "NG",
      preferenceStrength: "STRONG",
      isExclusion: false,
    },
    {
      nodeId: "55555555-5555-4555-8555-555555555555",
      vocabularyCode: "industry",
      canonicalCode: "online_betting",
      preferenceStrength: "HARD_EXCLUSION",
      isExclusion: true,
    },
  ],
  version: 3,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const tokenOf = (request: FastifyRequest) =>
  String(request.headers["authorization"]).replace("Bearer ", "");

function notFound(reply: FastifyReply, requestId: string) {
  const problem = createProblemDetails({
    code: "RESOURCE_NOT_FOUND",
    requestId,
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

function server(
  options: {
    readonly gatewaysOfA?: readonly Gateway[];
    readonly policyFails?: boolean;
    readonly contexts?: Readonly<Record<string, QOwnContext | null>>;
    readonly applications?: readonly {
      readonly gatewayPublicId: string;
      readonly sentAt: string;
    }[];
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
    if (
      !request.url.startsWith(GATEQ_OWN_GATEWAY_PATH) &&
      !request.url.endsWith("/me")
    ) {
      seen.push(`${tokenOf(request)} ${request.url}`);
    }
    done();
  });

  // Stand-ins for this app's own routes, each with the real one's rule.
  app.get<{ Params: { gatewayId: string } }>(
    GATEQ_GATEWAY_PATH,
    (request, reply) => {
      const own = (options.gatewaysOfA ?? []).find(
        (item) => item.id === request.params.gatewayId,
      );
      if (options.policyFails === true) return reply.status(500).send({});
      if (tokenOf(request) !== "a" || own === undefined)
        return notFound(reply, request.id);
      return {
        gateway: {
          id: own.id,
          publicId: own.publicId,
          name: own.name,
          status: own.status,
          createdAt: own.createdAt,
        },
        version: {
          id: "77777777-0000-4000-8000-000000000001",
          versionNumber: 1,
          status: "PUBLISHED",
          inboundMode: "OPEN",
          publicTitle: "Apply",
          publicDescription: null,
          publishedAt: "2026-12-01T12:00:00.000Z",
        },
        criteria: [],
      };
    },
  );
  const mandates = `${INVESTORS_PATH}/:investorOrganisationId${INVESTOR_MANDATES_SUFFIX}`;
  app.get<{ Params: { investorOrganisationId: string } }>(
    mandates,
    (request, reply) =>
      request.params.investorOrganisationId !== INVESTOR_A ||
      tokenOf(request) !== "a"
        ? notFound(reply, request.id)
        : {
            items: [
              {
                id: MANDATE,
                investorOrganisationId: INVESTOR_A,
                name: MANDATE_DTO.name,
                status: "ACTIVE",
                discoveryMode: null,
                effectiveFrom: null,
                effectiveTo: null,
                version: 3,
                createdAt: MANDATE_DTO.createdAt,
              },
            ],
          },
  );
  app.get(`${mandates}/:mandateId`, () => MANDATE_DTO);
  app.get<{ Params: { publicId: string } }>(
    GATEQ_PUBLIC_GATEWAY_PATH,
    (request, reply) =>
      request.params.publicId !== PUBLIC_ID
        ? notFound(reply, request.id)
        : {
            publicId: PUBLIC_ID,
            organisationDisplayName: "Acme Ventures",
            title: "Apply to Acme Ventures",
            description: null,
            inboundMode: "OPEN",
            acceptingApplications: true,
            criteria: [],
            publishedAt: "2026-12-01T12:00:00.000Z",
          },
  );
  app.get(GATEQ_MY_APPLICATIONS_PATH, (request) => ({
    applications:
      tokenOf(request) !== "c"
        ? []
        : (options.applications ?? []).map((item, index) => ({
            applicationId: `88888888-0000-4000-8000-00000000000${String(index)}`,
            fund: "Acme Ventures",
            sentAt: item.sentAt,
            status: "SENT",
            reasonCode: null,
            message: null,
            rules: [],
            replyBy: null,
            investorOrganisationId: INVESTOR_A,
            gatewayPublicId: item.gatewayPublicId,
          })),
  }));
  app.get<{ Params: { id: string } }>(
    `${COMPANIES_PATH}/:id`,
    (request, reply) =>
      request.params.id !== COMPANY_C || tokenOf(request) !== "c"
        ? notFound(reply, request.id)
        : {
            id: COMPANY_C,
            canonicalName: "Kivu Labs",
            legalName: null,
            slug: "kivu-labs",
            websiteUrl: null,
            foundedDate: null,
            headquartersCountry: "KE",
            headquartersCity: null,
            currentStageCode: "seed",
            primaryDescription: null,
            shortDescription: "Payments for clinics",
            companyStatus: "active",
            marketplaceVisibility: "network_visible",
            marketplaceReadinessState: "not_assessed",
            pitch: null,
            version: 1,
            createdAt: "2026-11-01T00:00:00.000Z",
            updatedAt: "2026-11-01T00:00:00.000Z",
          },
  );
  app.get(DOCUMENTS_PATH, () => ({
    documents: Array.from({ length: 13 }, (_, index) => ({
      id: `99999999-0000-4000-8000-0000000000${String(index + 10)}`,
      companyId: COMPANY_C,
      documentType: index === 0 ? "PITCH_DECK" : "UNCLASSIFIED",
      title: `Doc ${String(index)}`,
      status: index === 1 ? "ARCHIVED" : "ACTIVE",
      visibilityScope: "organisation_private",
      sensitivityClass: "internal",
      downloadAudience: "ORGANISATION",
      currentVersion: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
      version: 1,
    })),
  }));
  app.get(ME_PROFILE_PATH, () => ({
    userId: "b0000000-0000-4000-8000-00000000000c",
    displayName: "Amina Founder",
    headline: null,
    version: 1,
    updatedAt: "2026-11-01T00:00:00.000Z",
  }));

  const gateq = {
    listGateways: ({
      investorOrganisationId,
    }: {
      investorOrganisationId: string;
    }) =>
      Promise.resolve(
        investorOrganisationId === INVESTOR_A
          ? (options.gatewaysOfA ?? [])
          : [],
      ),
  } as unknown as GateQService;
  const contexts: Readonly<Record<string, QOwnContext | null>> =
    options.contexts ?? {
      c: { kind: "FOUNDER", companyId: COMPANY_C, label: "Kivu" },
    };
  const contextHeaders: string[] = [];
  registerGateqOwnReadRoutes(app, {
    // Each token is its own person (the real hook verifies the token and
    // resolves the actor on the server).
    authenticator: {
      authenticate: (request) => {
        const authUserId = AUTH_IDS[tokenOf(request)];
        return Promise.resolve(
          authUserId === undefined ? null : { authUserId },
        );
      },
    },
    resolver: {
      resolveHumanContext: ({ principal }) => {
        const token = Object.keys(AUTH_IDS).find(
          (key) => AUTH_IDS[key] === principal.authUserId,
        );
        const context = token === undefined ? undefined : ACTORS[token];
        return Promise.resolve(
          context === undefined
            ? { status: "CONTEXT_REQUIRED" as const }
            : { status: "RESOLVED" as const, context },
        );
      },
    },
    ownGateway: createGateqOwnGatewayPort({
      gateq,
      ownInvestorOrganisationId: (actor) =>
        Promise.resolve(
          actor.organisationId === ACTORS["a"]?.organisationId
            ? INVESTOR_A
            : actor.organisationId === ACTORS["b"]?.organisationId
              ? INVESTOR_B
              : null,
        ),
      displayNameFor: () => Promise.resolve("Acme Ventures"),
    }),
    meContext: (headers) => {
      contextHeaders.push(String(headers["authorization"]));
      const token = String(headers["authorization"]).replace("Bearer ", "");
      return Promise.resolve(
        token in contexts ? (contexts[token] ?? null) : { kind: "NONE" },
      );
    },
    now: () => NOW,
  });
  return { app, seen, contextHeaders };
}

const get = (app: FastifyInstance, url: string, token: string | null) =>
  app.inject({
    method: "GET",
    url,
    ...(token === null
      ? {}
      : { headers: { authorization: `Bearer ${token}` } }),
  });

describe("mandateDraftText (moved from the web, item 15)", () => {
  it("says only what the mandate states, exclusions as exclusions", () => {
    const text = mandateDraftText(MANDATE_DTO);
    expect(text).toContain("We invest from pre-seed to seed stage.");
    expect(text).toContain("USD 250,000 to USD 1,000,000");
    expect(text).toContain("industry: fintech.");
    expect(text).toContain("geography: Nigeria.");
    expect(text).toContain("We do not invest in online betting.");
    expect(text).toContain("We back B2B software and fintech founders");
  });

  it("is empty for a mandate that states nothing", () => {
    expect(
      mandateDraftText({
        ...MANDATE_DTO,
        chequeRange: null,
        minStageCode: null,
        maxStageCode: null,
        rawMandateText: null,
        taxonomyPreferences: [],
      }),
    ).toBe("");
  });
});

describe("GET /v1/gateq/own-gateway (item 15)", () => {
  it("picks an open gateway first, from the actor's own organisation", async () => {
    const { app } = server({
      gatewaysOfA: [gateway(1, "DISABLED"), gateway(2, "ACTIVE")],
    });
    const response = await get(app, GATEQ_OWN_GATEWAY_PATH, "a");
    expect(response.statusCode).toBe(200);
    const body = OwnGatewayDtoSchema.parse(response.json());
    expect(body.investorOrganisationId).toBe(INVESTOR_A);
    expect(body.gateway?.name).toBe("Gate 2");
  });

  it("keeps a paused gateway theirs to reopen, and says none when there is none", async () => {
    const paused = server({ gatewaysOfA: [gateway(1, "DISABLED")] });
    expect(
      OwnGatewayDtoSchema.parse(
        (await get(paused.app, GATEQ_OWN_GATEWAY_PATH, "a")).json(),
      ).gateway?.status,
    ).toBe("DISABLED");
    const none = server({ gatewaysOfA: [gateway(1, "ACTIVE")] });
    // Another organisation's investor sees only their own (none).
    expect(
      OwnGatewayDtoSchema.parse(
        (await get(none.app, GATEQ_OWN_GATEWAY_PATH, "b")).json(),
      ),
    ).toEqual({ investorOrganisationId: INVESTOR_B, gateway: null });
  });

  it("is a 404 for a person with no investor organisation, 401 signed out, 422 with a query", async () => {
    const { app } = server({ gatewaysOfA: [gateway(1, "ACTIVE")] });
    expect((await get(app, GATEQ_OWN_GATEWAY_PATH, "c")).statusCode).toBe(404);
    expect((await get(app, GATEQ_OWN_GATEWAY_PATH, null)).statusCode).toBe(401);
    expect(
      (
        await get(
          app,
          `${GATEQ_OWN_GATEWAY_PATH}?investorOrganisationId=x`,
          "a",
        )
      ).statusCode,
    ).toBe(422);
  });
});

describe("GET /v1/gateq/own-gateway/policy (item 15)", () => {
  it("carries the gateway's policy and their active mandate in words, read as them", async () => {
    const { app, seen } = server({ gatewaysOfA: [gateway(1, "ACTIVE")] });
    const response = await get(app, GATEQ_OWN_GATEWAY_POLICY_PATH, "a");
    expect(response.statusCode).toBe(200);
    const body = OwnGatewayPolicyDtoSchema.parse(response.json());
    expect(body.policy?.gateway.id).toBe(gateway(1, "ACTIVE").id);
    expect(body.mandateDraft).toBe(mandateDraftText(MANDATE_DTO));
    expect(seen.every((line) => line.startsWith("a "))).toBe(true);
  });

  it("says unknown (null) for a part it could not read, and reads nothing without a gateway", async () => {
    const failing = server({
      gatewaysOfA: [gateway(1, "ACTIVE")],
      policyFails: true,
    });
    const body = OwnGatewayPolicyDtoSchema.parse(
      (await get(failing.app, GATEQ_OWN_GATEWAY_POLICY_PATH, "a")).json(),
    );
    expect(body.policy).toBeNull();
    expect(body.mandateDraft).not.toBeNull();
    const empty = server({ gatewaysOfA: [gateway(1, "ACTIVE")] });
    expect(
      OwnGatewayPolicyDtoSchema.parse(
        (await get(empty.app, GATEQ_OWN_GATEWAY_POLICY_PATH, "b")).json(),
      ),
    ).toEqual({
      investorOrganisationId: INVESTOR_B,
      gateway: null,
      policy: null,
      mandateDraft: null,
    });
    expect(empty.seen).toEqual([]);
  });

  it("refuses a founder (404), a stranger (401) and a query (422)", async () => {
    const { app } = server({ gatewaysOfA: [gateway(1, "ACTIVE")] });
    expect(
      (await get(app, GATEQ_OWN_GATEWAY_POLICY_PATH, "c")).statusCode,
    ).toBe(404);
    expect(
      (await get(app, GATEQ_OWN_GATEWAY_POLICY_PATH, null)).statusCode,
    ).toBe(401);
    expect(
      (await get(app, `${GATEQ_OWN_GATEWAY_POLICY_PATH}?gatewayId=x`, "a"))
        .statusCode,
    ).toBe(422);
  });
});

const meUrl = (publicId: string, query = "") =>
  `/v1/gateq/public/${publicId}/me${query}`;
const DAY = 24 * 60 * 60 * 1000;

describe("GET /v1/gateq/public/:publicId/me (item 15)", () => {
  it("starts a founder's form from their own company, profile and documents", async () => {
    const { app, seen, contextHeaders } = server();
    const response = await get(app, meUrl(PUBLIC_ID), "c");
    expect(response.statusCode).toBe(200);
    const body = GatewayApplicantMeDtoSchema.parse(response.json());
    expect(body.prefill).toEqual({
      companyName: "Kivu Labs",
      oneLiner: "Payments for clinics",
      stageCode: "seed",
      country: "KE",
      contactName: "Amina Founder",
    });
    expect(body.needsCompany).toBe(false);
    // Archived ones are not offered; at most ten.
    expect(body.materials).toHaveLength(10);
    expect(body.materials.map((item) => item.title)).not.toContain("Doc 1");
    expect(body.materials[0]).toMatchObject({ documentType: "PITCH_DECK" });
    expect(body.applied).toBeNull();
    expect(body.unavailable).toEqual([]);
    // Every part was read as them, and nothing about another person.
    expect(contextHeaders).toEqual(["Bearer c"]);
    expect(seen.every((line) => line.startsWith("c "))).toBe(true);
  });

  it("finds their own application here within the server's window only", async () => {
    const inside = new Date(
      NOW.getTime() - DUPLICATE_APPLICATION_WINDOW_MS + DAY,
    ).toISOString();
    const outside = new Date(
      NOW.getTime() - DUPLICATE_APPLICATION_WINDOW_MS - DAY,
    ).toISOString();
    const within = server({
      applications: [
        { gatewayPublicId: OTHER_PUBLIC_ID, sentAt: NOW.toISOString() },
        { gatewayPublicId: PUBLIC_ID, sentAt: inside },
      ],
    });
    expect(
      GatewayApplicantMeDtoSchema.parse(
        (await get(within.app, meUrl(PUBLIC_ID), "c")).json(),
      ).applied,
    ).toEqual({ fund: "Acme Ventures", sentAt: inside });
    const old = server({
      applications: [{ gatewayPublicId: PUBLIC_ID, sentAt: outside }],
    });
    expect(
      GatewayApplicantMeDtoSchema.parse(
        (await get(old.app, meUrl(PUBLIC_ID), "c")).json(),
      ).applied,
    ).toBeNull();
  });

  it("prefills nothing for an investor; asks a person with no company for one", async () => {
    const { app } = server({
      contexts: {
        a: {
          kind: "INVESTOR",
          investorOrganisationId: INVESTOR_A,
          label: "Acme",
        },
        b: { kind: "NONE" },
      },
    });
    const investor = GatewayApplicantMeDtoSchema.parse(
      (await get(app, meUrl(PUBLIC_ID), "a")).json(),
    );
    expect(investor).toMatchObject({
      prefill: null,
      needsCompany: false,
      materials: [],
    });
    const nobody = GatewayApplicantMeDtoSchema.parse(
      (await get(app, meUrl(PUBLIC_ID), "b")).json(),
    );
    expect(nobody).toMatchObject({ prefill: null, needsCompany: true });
  });

  it("says CONTEXT unavailable, never a guess, when who they act as cannot be read", async () => {
    const { app } = server({ contexts: { c: null } });
    const body = GatewayApplicantMeDtoSchema.parse(
      (await get(app, meUrl(PUBLIC_ID), "c")).json(),
    );
    expect(body).toMatchObject({
      prefill: null,
      needsCompany: false,
      unavailable: ["CONTEXT"],
    });
  });

  it("is the public read's one 404 for an unknown gateway, and reads nothing of theirs", async () => {
    const { app, seen, contextHeaders } = server();
    const unknown = await get(app, meUrl(OTHER_PUBLIC_ID), "c");
    expect(unknown.statusCode).toBe(404);
    expect(contextHeaders).toEqual([]);
    expect(seen).toEqual([`c /v1/gateq/public/${OTHER_PUBLIC_ID}`]);
    expect((await get(app, meUrl("not-a-gateway"), "c")).statusCode).toBe(404);
  });

  it("refuses a stranger (401) and any query (422)", async () => {
    const { app, contextHeaders } = server();
    expect((await get(app, meUrl(PUBLIC_ID), null)).statusCode).toBe(401);
    expect(
      (await get(app, meUrl(PUBLIC_ID, "?companyId=x"), "c")).statusCode,
    ).toBe(422);
    expect(contextHeaders).toEqual([]);
  });
});
