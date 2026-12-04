import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { parseApiConfig } from "@capital-q/config/api";
import {
  GATEQ_GATEWAY_POLICY_EXTRACTIONS_PATH,
  GATEQ_GATEWAYS_PATH,
  GATEQ_PUBLIC_GATEWAY_PATH,
  PolicyExtractionDtoSchema,
} from "@capital-q/contracts";
import {
  createPolicyExtractionService,
  GatewayNotFoundError,
  type Gateway,
  type GateQService,
  type PolicyExtractionRecord,
  type PublicGateway,
} from "@capital-q/gateq";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
  type AuthenticatedPrincipal,
} from "@capital-q/security";

import type { GateqGatewayAdminPort } from "@capital-q/app-actions";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";
import { mandateVocabularyFrom } from "../src/gateq/mandate-vocabulary.js";

/**
 * `/v1/gateq` over HTTP (CQ-GATE-001 §24–§25).
 *
 * The two audiences, and what separates them. The configuration routes
 * carry an actor and refuse without one. The public route carries none at
 * all — the only anonymous surface in the product — and what it returns is
 * built from named parts, so the private object cannot leak through a
 * field somebody forgot to remove.
 */

const PRINCIPAL: AuthenticatedPrincipal = {
  authUserId: AuthUserIdSchema.parse("a0000000-0000-4000-8000-000000000001"),
};
const CONTEXT: ActorContext = {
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

const GATEWAY_ID = "66666666-0000-4000-8000-000000000001";
const PUBLIC_ID = "gq_0123456789abcdefghjkmnpqrs";
const INVESTOR = "11111111-0000-4000-8000-000000000013";

const GATEWAY: Gateway = {
  id: GATEWAY_ID as Gateway["id"],
  tenantId: CONTEXT.tenantId,
  investorOrganisationId: INVESTOR,
  organisationId: CONTEXT.organisationId ?? "",
  publicId: PUBLIC_ID,
  name: "Seed programme",
  status: "ACTIVE",
  createdByUserId: CONTEXT.userId,
  createdAt: "2026-09-21T12:00:00.000Z",
  updatedAt: "2026-09-21T12:00:00.000Z",
};

const PUBLIC_PROJECTION: PublicGateway = {
  publicId: PUBLIC_ID,
  organisationDisplayName: "Acme Ventures",
  title: "Seed-stage African fintech",
  description: "We read every application.",
  inboundMode: "QUALIFIED",
  acceptingApplications: true,
  criteria: [
    { label: "Sector", requiredness: "REQUIRED", dimension: "TAXONOMY" },
  ],
  publishedAt: "2026-09-21T12:00:00.000Z",
};

const notUnderTest = () => Promise.reject(new Error("not under test"));

function buildApp(options: {
  readonly principal: AuthenticatedPrincipal | null;
  readonly publicGateway?: PublicGateway | null;
  readonly created?: Gateway | Error;
  readonly images?: { photo: string | null; cover: string | null };
  readonly accent?: string | null;
  readonly embedOrigins?: readonly string[];
  readonly gatewayAdmin?: GateqGatewayAdminPort;
  readonly publicBrand?: {
    readonly displayName: string | null;
    readonly logo: {
      readonly assetId: string;
      readonly kind: "LOGO" | "ICON";
    } | null;
  };
  readonly publicLogo?: Uint8Array;
  readonly publicLogoType?: "image/png" | "image/jpeg" | "image/svg+xml";
  /** The settings preview's logo for the gateway's own people. */
  readonly ownLogo?: Uint8Array | "refused";
  readonly editDenied?: boolean;
  readonly extractions?: PolicyExtractionRecord[];
}): {
  readonly app: FastifyInstance;
  readonly publicLookups: string[];
  readonly imageLookups: string[];
  readonly accentLookups: string[];
} {
  const imageLookups: string[] = [];
  const accentLookups: string[] = [];
  const publicLookups: string[] = [];
  const gateq: GateQService = {
    createGateway: () =>
      options.created instanceof Error
        ? Promise.reject(options.created)
        : Promise.resolve(options.created ?? GATEWAY),
    listGateways: () => Promise.resolve([GATEWAY]),
    gatewayAccess: notUnderTest,
    getPolicy: notUnderTest,
    listVersions: () => Promise.resolve([]),
    createDraft: notUnderTest,
    replaceDraft: notUnderTest,
    publishVersion: notUnderTest,
    qualifyCompany: notUnderTest,
    interviewOptions: notUnderTest,
    setInterviewOptions: notUnderTest,
    authoriseEdit: () =>
      options.editDenied === true
        ? Promise.reject(new GatewayNotFoundError())
        : Promise.resolve(GATEWAY),
    publicGateway: (publicId) => {
      publicLookups.push(publicId);
      return Promise.resolve(options.publicGateway ?? null);
    },
  };
  const security: ApiSecurityDependencies = {
    authenticator: { authenticate: () => Promise.resolve(options.principal) },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: CONTEXT }),
    },
    identities: { lookup: () => Promise.resolve(null) },
  };
  const images = options.images;
  const recorded = options.extractions;
  const policyExtraction =
    recorded === undefined
      ? undefined
      : createPolicyExtractionService({
          gateq,
          vocabulary: mandateVocabularyFrom(),
          // The fake model's reading (PREFERENCE_POLARITY, J7): this
          // mandate wants every stage and place it names.
          polarity: (_who, mentions) =>
            Promise.resolve(
              new Map(mentions.map((one) => [one.id, "WANTED" as const])),
            ),
          repository: {
            record: (input) => {
              const index = recorded.findIndex(
                (row) => row.clientRequestId === input.clientRequestId,
              );
              if (index >= 0) {
                return Promise.resolve({
                  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
                  deduplicated: true,
                });
              }
              recorded.push(input);
              return Promise.resolve({
                id: `00000000-0000-4000-8000-${String(recorded.length).padStart(12, "0")}`,
                deduplicated: false,
              });
            },
          },
        });
  const { app } = createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
    gateq,
    ...(policyExtraction === undefined
      ? {}
      : {
          gateqPolicyExtraction: {
            extract: (command) =>
              policyExtraction
                .extract({
                  ...command,
                  gatewayId: command.gatewayId as Gateway["id"],
                })
                .then((out) => PolicyExtractionDtoSchema.parse(out)),
          },
        }),
    ...(images === undefined
      ? {}
      : {
          gateqPublicImages: (publicId: string) => {
            imageLookups.push(publicId);
            return Promise.resolve(images);
          },
        }),
    ...(options.accent === undefined
      ? {}
      : {
          gateqPublicAccent: (publicId: string) => {
            accentLookups.push(publicId);
            return Promise.resolve(options.accent ?? null);
          },
        }),
    ...(options.embedOrigins === undefined
      ? {}
      : {
          gateqPublicEmbedOrigins: () =>
            Promise.resolve(options.embedOrigins ?? []),
        }),
    ...(options.gatewayAdmin === undefined
      ? {}
      : { gateqGatewayAdmin: options.gatewayAdmin }),
    ...(options.publicBrand === undefined
      ? {}
      : {
          gateqPublicBrand: () => Promise.resolve(options.publicBrand ?? null),
        }),
    ...(options.ownLogo === undefined
      ? {}
      : {
          gateqGatewayAppearanceLogo: () =>
            options.ownLogo === "refused"
              ? Promise.reject(new GatewayNotFoundError())
              : Promise.resolve({
                  contentType: "image/png" as const,
                  bytes: options.ownLogo ?? new Uint8Array(),
                }),
        }),
    ...(options.publicLogo === undefined
      ? {}
      : {
          gateqPublicLogo: () =>
            Promise.resolve({
              contentType: options.publicLogoType ?? "image/png",
              bytes: options.publicLogo ?? new Uint8Array(),
            }),
        }),
  });
  return { app, publicLookups, imageLookups, accentLookups };
}

describe("B6/B7: the gateway's own appearance and status (declared actions)", () => {
  const calls: unknown[] = [];
  const admin = (refuse: boolean): GateqGatewayAdminPort => ({
    ownGateway: () => Promise.resolve({ id: GATEWAY.id, status: "ACTIVE" }),
    appearance: () => Promise.resolve({ ok: false }),
    setAppearance: (_actor, gatewayId, input) => {
      calls.push({ gatewayId, input });
      return Promise.resolve(
        refuse
          ? { ok: false }
          : {
              ok: true,
              value: {
                gatewayId,
                revision: 3,
                accentHex: input.accentHex,
                embedOrigins: input.embedOrigins,
                updatedAt: "2026-11-14T12:00:00.000Z",
                displayName: input.displayName ?? null,
                logo: null,
              },
            },
      );
    },
    suggestBrand: (_actor, gatewayId) => {
      calls.push({ suggest: gatewayId });
      return Promise.resolve(
        refuse
          ? { ok: false }
          : {
              ok: true,
              value: {
                gatewayId,
                websiteUrl: "https://kilima.example",
                canonicalName: "Kilima Angels",
                sourceUrl: "https://kilima.example/",
                investorOrganisationId: "6a0c1f5e-0000-4000-8000-0000000000aa",
                profileVersion: 2,
                name: { status: "NOT_FOUND", reason: "NO_NAME" },
                logo: { status: "NOT_FOUND", reason: "NO_LOGO" },
                colours: { status: "FOUND", primary: "#0f766e" },
              },
            },
      );
    },
    setStatus: (_actor, _gatewayId, status) =>
      Promise.resolve(
        refuse
          ? { ok: false }
          : {
              ok: true,
              value: {
                id: GATEWAY.id,
                publicId: GATEWAY.publicId,
                name: GATEWAY.name,
                status,
                createdAt: GATEWAY.createdAt,
              },
            },
      ),
  });
  const appearanceUrl = `/v1/gateq/gateways/${GATEWAY.id}/appearance`;

  it("an admin's new colour and embed sites come back as the saved revision", async () => {
    const { app } = buildApp({
      principal: PRINCIPAL,
      gatewayAdmin: admin(false),
    });
    const response = await app.inject({
      method: "PUT",
      url: appearanceUrl,
      payload: {
        accentHex: "#0f766e",
        embedOrigins: ["https://kilima.example"],
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      gatewayId: GATEWAY.id,
      revision: 3,
      accentHex: "#0f766e",
      embedOrigins: ["https://kilima.example"],
    });
  });

  it("another tenant's gateway or a non-admin is one 404; a bad colour or origin never reaches the service", async () => {
    const refused = buildApp({
      principal: PRINCIPAL,
      gatewayAdmin: admin(true),
    });
    const response = await refused.app.inject({
      method: "PUT",
      url: appearanceUrl,
      payload: { accentHex: "#0f766e", embedOrigins: [] },
    });
    expect(response.statusCode).toBe(404);
    const status = await refused.app.inject({
      method: "PUT",
      url: `/v1/gateq/gateways/${GATEWAY.id}/status`,
      payload: { status: "DISABLED" },
    });
    expect(status.statusCode).toBe(404);

    calls.length = 0;
    const { app } = buildApp({
      principal: PRINCIPAL,
      gatewayAdmin: admin(false),
    });
    for (const payload of [
      { accentHex: "red", embedOrigins: [] },
      { accentHex: "#0F766E", embedOrigins: [] },
      { accentHex: null, embedOrigins: ["https://a.example/path"] },
      { accentHex: null, embedOrigins: ["https://a.example 'unsafe-eval'"] },
    ]) {
      const bad = await app.inject({
        method: "PUT",
        url: appearanceUrl,
        payload,
      });
      expect(bad.statusCode).toBe(422);
    }
    expect(calls).toHaveLength(0);
  });

  it("brand from website: an admin's suggestion; a refusal is one 404; a URL in the request is refused before the service", async () => {
    const suggestUrl = `/v1/gateq/gateways/${GATEWAY.id}/brand-suggestion`;
    calls.length = 0;
    const { app } = buildApp({
      principal: PRINCIPAL,
      gatewayAdmin: admin(false),
    });
    const ok = await app.inject({
      method: "POST",
      url: suggestUrl,
      payload: {},
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({
      websiteUrl: "https://kilima.example",
      colours: { status: "FOUND", primary: "#0f766e" },
      logo: { status: "NOT_FOUND", reason: "NO_LOGO" },
    });
    // The website is the record's: a URL from the request never reaches it.
    const withUrl = await app.inject({
      method: "POST",
      url: suggestUrl,
      payload: { websiteUrl: "http://169.254.169.254/" },
    });
    expect(withUrl.statusCode).toBe(422);
    expect(calls).toEqual([{ suggest: GATEWAY.id }]);

    const refused = buildApp({
      principal: PRINCIPAL,
      gatewayAdmin: admin(true),
    });
    const response = await refused.app.inject({
      method: "POST",
      url: suggestUrl,
      payload: {},
    });
    expect(response.statusCode).toBe(404);
  });

  it("requires a signed-in actor", async () => {
    const { app } = buildApp({ principal: null, gatewayAdmin: admin(false) });
    const response = await app.inject({
      method: "PUT",
      url: appearanceUrl,
      payload: { accentHex: "#0f766e", embedOrigins: [] },
    });
    expect(response.statusCode).toBe(401);
  });
});

describe("the configuration routes", () => {
  it("require an authenticated actor", async () => {
    const { app } = buildApp({ principal: null });
    const response = await app.inject({
      method: "GET",
      url: `${GATEQ_GATEWAYS_PATH}?investorOrganisationId=${INVESTOR}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("create a gateway and answer with its public handle, never its internals", async () => {
    const { app } = buildApp({ principal: PRINCIPAL });
    const response = await app.inject({
      method: "POST",
      url: GATEQ_GATEWAYS_PATH,
      payload: { investorOrganisationId: INVESTOR, name: "Seed programme" },
    });
    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<Record<string, unknown>>();
    expect(Object.keys(body).sort()).toEqual([
      "createdAt",
      "id",
      "name",
      "publicId",
      "status",
    ]);
    // The owning organisation and the creator are not part of the answer:
    // a caller already knows their own organisation, and telling them what
    // the server resolved hands them the vocabulary to forge it.
    const text = JSON.stringify(body);
    expect(text).not.toContain(INVESTOR);
    expect(text).not.toContain(CONTEXT.userId);
  });

  it("refuse a request whose body is not a gateway", async () => {
    const { app } = buildApp({ principal: PRINCIPAL });
    const response = await app.inject({
      method: "POST",
      url: GATEQ_GATEWAYS_PATH,
      payload: { investorOrganisationId: "not-a-uuid", name: "" },
    });
    expect(response.statusCode).toBe(422);
  });
});

describe("the public route", () => {
  const url = (publicId: string) =>
    GATEQ_PUBLIC_GATEWAY_PATH.replace(":publicId", publicId);

  it("5: serves the published projection with no authentication at all", async () => {
    const { app, publicLookups } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
    });
    const response = await app.inject({ method: "GET", url: url(PUBLIC_ID) });
    expect(response.statusCode).toBe(200);
    expect(publicLookups).toEqual([PUBLIC_ID]);
    // Published information, so a CDN may absorb an embed's traffic --
    // which is the point of having an opaque id at all.
    expect(response.headers["cache-control"]).toBe("public, max-age=60");
    expect(
      Object.keys(response.json<Record<string, unknown>>()).sort(),
    ).toEqual(
      [
        "acceptingApplications",
        "criteria",
        "description",
        "inboundMode",
        "organisationDisplayName",
        "publicId",
        "publishedAt",
        "title",
      ].sort(),
    );
  });

  it("6 and 7: a draft, a disabled gateway and an unknown id are one answer", async () => {
    // The service returns null for all three, and the route cannot tell
    // them apart either: a public identifier must not become an oracle for
    // which organisations have configured a gateway.
    const { app } = buildApp({ principal: null, publicGateway: null });
    const response = await app.inject({ method: "GET", url: url(PUBLIC_ID) });
    expect(response.statusCode).toBe(404);
  });

  it("7: a malformed identifier is the same 404, and never reaches the service", async () => {
    const { app, publicLookups } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
    });
    const response = await app.inject({ method: "GET", url: url("gateway-1") });
    expect(response.statusCode).toBe(404);
    expect(publicLookups).toEqual([]);
  });

  it("carries the organisation's card-scoped photo and cover (founder ask 2026-10-04)", async () => {
    const { app } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      images: {
        photo: "https://storage.example/photo.webp?sig=1",
        cover: null,
      },
    });
    const body = (
      await app.inject({ method: "GET", url: url(PUBLIC_ID) })
    ).json<Record<string, unknown>>();
    expect(body["organisationPhotoUrl"]).toBe(
      "https://storage.example/photo.webp?sig=1",
    );
    // A cover the card keeps from the public is null, not a URL.
    expect(body["organisationCoverUrl"]).toBeNull();
  });

  it("B6: carries only the organisation's own accent colour, nothing else of its theme", async () => {
    const { app } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      accent: "#0f766e",
    });
    const body = (
      await app.inject({ method: "GET", url: url(PUBLIC_ID) })
    ).json<Record<string, unknown>>();
    expect(body["organisationAccentHex"]).toBe("#0f766e");
    // The whitelist plus the one colour: no preset, tenant or timestamp.
    expect(Object.keys(body).sort()).toEqual(
      [
        "acceptingApplications",
        "criteria",
        "description",
        "inboundMode",
        "organisationAccentHex",
        "organisationDisplayName",
        "publicId",
        "publishedAt",
        "title",
      ].sort(),
    );
  });

  it("brand from website: the gateway's own people get its saved logo whatever its status; others the one 404", async () => {
    const PNG = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2,
    ]);
    const own = `/v1/gateq/gateways/${GATEWAY.id}/appearance/logo`;
    const { app } = buildApp({ principal: PRINCIPAL, ownLogo: PNG });
    const logo = await app.inject({ method: "GET", url: own });
    expect(logo.statusCode).toBe(200);
    expect(logo.headers["content-type"]).toBe("image/png");
    expect(logo.headers["x-content-type-options"]).toBe("nosniff");
    expect(logo.headers["cache-control"]).toBe("private, no-store");
    expect(new Uint8Array(logo.rawPayload)).toEqual(PNG);

    const refused = buildApp({ principal: PRINCIPAL, ownLogo: "refused" });
    expect(
      (await refused.app.inject({ method: "GET", url: own })).statusCode,
    ).toBe(404);

    const anonymous = buildApp({ principal: null, ownLogo: PNG });
    expect(
      (await anonymous.app.inject({ method: "GET", url: own })).statusCode,
    ).toBe(401);
  });

  it("brand from website: carries the chosen name and logo reference, and serves only PNG or JPEG logo bytes", async () => {
    const PNG = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1,
    ]);
    const { app } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      publicBrand: {
        displayName: "Kilima Angel Network",
        logo: { assetId: "3c1d2e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", kind: "LOGO" },
      },
      publicLogo: PNG,
    });
    const body = (
      await app.inject({ method: "GET", url: url(PUBLIC_ID) })
    ).json<Record<string, unknown>>();
    expect(body["gatewayDisplayName"]).toBe("Kilima Angel Network");
    expect(body["gatewayLogo"]).toEqual({
      assetId: "3c1d2e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
      kind: "LOGO",
    });
    const logo = await app.inject({
      method: "GET",
      url: `${url(PUBLIC_ID)}/logo`,
    });
    expect(logo.statusCode).toBe(200);
    expect(logo.headers["content-type"]).toBe("image/png");
    expect(logo.headers["x-content-type-options"]).toBe("nosniff");
    expect(new Uint8Array(logo.rawPayload)).toEqual(PNG);
    // A malformed id is the one 404.
    expect(
      (await app.inject({ method: "GET", url: `${url("x")}/logo` })).statusCode,
    ).toBe(404);

    // Bytes that are not PNG or JPEG are never served, whatever is stored.
    const svg = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      publicLogo: new TextEncoder().encode("<svg onload=alert(1)>"),
    });
    expect(
      (await svg.app.inject({ method: "GET", url: `${url(PUBLIC_ID)}/logo` }))
        .statusCode,
    ).toBe(404);
  });

  it("brand from website: serves a sanitised SVG logo as image/svg+xml under a sandboxing policy, and nothing else as SVG", async () => {
    const SANITISED = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#0F766E"/></svg>',
    );
    const { app } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      publicLogo: SANITISED,
      publicLogoType: "image/svg+xml",
    });
    const logo = await app.inject({
      method: "GET",
      url: `${url(PUBLIC_ID)}/logo`,
    });
    expect(logo.statusCode).toBe(200);
    expect(logo.headers["content-type"]).toBe("image/svg+xml");
    expect(logo.headers["x-content-type-options"]).toBe("nosniff");
    expect(logo.headers["content-security-policy"]).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    expect(new Uint8Array(logo.rawPayload)).toEqual(SANITISED);

    // Stored bytes that are not exactly the sanitiser's output (here: a
    // handler and a script slipped in) are never served.
    for (const tampered of [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><path d="M0 0z"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script><path d="M0 0z"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/><path d="M0 0z"/></svg>',
    ]) {
      const bad = buildApp({
        principal: null,
        publicGateway: PUBLIC_PROJECTION,
        publicLogo: new TextEncoder().encode(tampered),
        publicLogoType: "image/svg+xml",
      });
      expect(
        (await bad.app.inject({ method: "GET", url: `${url(PUBLIC_ID)}/logo` }))
          .statusCode,
      ).toBe(404);
    }
  });

  it("B7: carries the organisation's own embed sites when it listed any", async () => {
    const { app } = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      embedOrigins: ["https://kilima.example"],
    });
    const body = (
      await app.inject({ method: "GET", url: url(PUBLIC_ID) })
    ).json<Record<string, unknown>>();
    expect(body["embedOrigins"]).toEqual(["https://kilima.example"]);
    const none = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
      embedOrigins: [],
    });
    expect(
      (await none.app.inject({ method: "GET", url: url(PUBLIC_ID) })).json<
        Record<string, unknown>
      >(),
    ).not.toHaveProperty("embedOrigins");
  });

  it("B6: no theme of its own, or a value that is not a colour, is no accent", async () => {
    for (const accent of [null, "red;}body{display:none", "#ABCDEF"]) {
      const { app } = buildApp({
        principal: null,
        publicGateway: PUBLIC_PROJECTION,
        accent,
      });
      const response = await app.inject({
        method: "GET",
        url: url(PUBLIC_ID),
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<Record<string, unknown>>()).not.toHaveProperty(
        "organisationAccentHex",
      );
    }
  });

  it("B6: never asks for an accent for an unpublished or unknown gateway", async () => {
    const { app, accentLookups } = buildApp({
      principal: null,
      publicGateway: null,
      accent: "#0f766e",
    });
    const response = await app.inject({ method: "GET", url: url(PUBLIC_ID) });
    expect(response.statusCode).toBe(404);
    expect(accentLookups).toEqual([]);
    expect(response.body).not.toContain("#0f766e");
  });

  it("never asks for images for an unpublished or unknown gateway", async () => {
    const { app, imageLookups } = buildApp({
      principal: null,
      publicGateway: null,
      images: { photo: "https://storage.example/p?sig=1", cover: null },
    });
    const response = await app.inject({ method: "GET", url: url(PUBLIC_ID) });
    expect(response.statusCode).toBe(404);
    expect(imageLookups).toEqual([]);
    expect(response.body).not.toContain("storage.example");
  });

  it("10: an authenticated caller sees exactly the same public answer", async () => {
    // Privilege does not widen a public projection. Whoever asks, the
    // route returns the whitelist and nothing else.
    const anonymous = buildApp({
      principal: null,
      publicGateway: PUBLIC_PROJECTION,
    });
    const authenticated = buildApp({
      principal: PRINCIPAL,
      publicGateway: PUBLIC_PROJECTION,
    });
    const [a, b] = await Promise.all([
      anonymous.app.inject({ method: "GET", url: url(PUBLIC_ID) }),
      authenticated.app.inject({ method: "GET", url: url(PUBLIC_ID) }),
    ]);
    expect(a.json()).toEqual(b.json());
  });
});

describe("reading a mandate into a draft policy (P7)", () => {
  const url = GATEQ_GATEWAY_POLICY_EXTRACTIONS_PATH.replace(
    ":gatewayId",
    GATEWAY.id,
  );
  const MANDATE =
    "Demo Ridge Capital (fictional) backs pre-seed and seed fintech in Nigeria and Kenya. Cheques of $100k-$500k.";

  it("proposes canonical draft criteria and records provenance without the text", async () => {
    const extractions: PolicyExtractionRecord[] = [];
    const { app } = buildApp({ principal: PRINCIPAL, extractions });
    const response = await app.inject({
      method: "POST",
      url,
      payload: {
        text: MANDATE,
        sourceKind: "PASTED_TEXT",
        clientRequestId: "extract-test-0001",
      },
    });
    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = PolicyExtractionDtoSchema.parse(response.json());
    const configs = body.proposals.map((p) => p.config);
    expect(configs).toContainEqual({
      type: "STAGE",
      allowedStageCodes: ["pre_seed", "seed"],
    });
    expect(configs).toContainEqual({
      type: "GEOGRAPHY",
      allowedCountries: ["NG", "KE"],
    });
    expect(configs).toContainEqual({
      type: "CHEQUE_COMPATIBILITY",
      currency: "USD",
      minCheque: "100000",
      maxCheque: "500000",
    });
    expect(extractions).toHaveLength(1);
    expect(extractions[0]?.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    // A digest and the proposals (with their short quotes), never the text.
    expect(Object.keys(extractions[0] ?? {})).not.toContain("text");
    expect(extractions[0]?.sourceChars).toBe(MANDATE.length);
  });

  it("is idempotent on the client request id", async () => {
    const extractions: PolicyExtractionRecord[] = [];
    const { app } = buildApp({ principal: PRINCIPAL, extractions });
    const payload = {
      text: MANDATE,
      sourceKind: "PASTED_TEXT",
      clientRequestId: "extract-test-0002",
    };
    const first = await app.inject({ method: "POST", url, payload });
    const second = await app.inject({ method: "POST", url, payload });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json<{ deduplicated: boolean }>().deduplicated).toBe(true);
    expect(extractions).toHaveLength(1);
  });

  it("refuses an empty mandate or an unknown field as a validation problem", async () => {
    const { app } = buildApp({ principal: PRINCIPAL, extractions: [] });
    for (const payload of [
      {
        text: "   ",
        sourceKind: "PASTED_TEXT",
        clientRequestId: "extract-test-0003",
      },
      {
        text: MANDATE,
        sourceKind: "PASTED_TEXT",
        clientRequestId: "extract-test-0004",
        tenantId: "x",
      },
    ]) {
      const response = await app.inject({ method: "POST", url, payload });
      expect(response.statusCode).toBe(422);
      expect(response.headers["content-type"]).toContain(
        "application/problem+json",
      );
    }
  });

  it("records nothing for someone who may not edit the gateway", async () => {
    const extractions: PolicyExtractionRecord[] = [];
    const { app } = buildApp({
      principal: PRINCIPAL,
      extractions,
      editDenied: true,
    });
    const response = await app.inject({
      method: "POST",
      url,
      payload: {
        text: MANDATE,
        sourceKind: "PASTED_TEXT",
        clientRequestId: "extract-test-0005",
      },
    });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect(extractions).toHaveLength(0);
  });

  it("requires an authenticated actor", async () => {
    const { app } = buildApp({ principal: null, extractions: [] });
    const response = await app.inject({
      method: "POST",
      url,
      payload: {
        text: MANDATE,
        sourceKind: "PASTED_TEXT",
        clientRequestId: "extract-test-0006",
      },
    });
    expect(response.statusCode).toBe(401);
  });
});
