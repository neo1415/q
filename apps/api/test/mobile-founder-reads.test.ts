import { describe, expect, it } from "vitest";

import { parseApiConfig } from "@capital-q/config/api";
import {
  DiscoveredInvestorProfileDtoSchema,
  DiscoveryInvestorSlateDtoSchema,
  SavedCompaniesDtoSchema,
  type InvestorGateFitDto,
  type PublicCardDto,
} from "@capital-q/contracts";
import type { CompanyProfileFacts } from "@capital-q/companies";
import type {
  DiscoveryService,
  InteractionSignalService,
} from "@capital-q/discovery";
import type { DisclosureAccessService } from "@capital-q/permissions";
import type { PublicIdentityService } from "@capital-q/public-identity";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";
import { savedCompanyPreviews } from "../src/composition/discovery-reads.js";
import {
  incomingInterestInvestorViews,
  investorFounderViews,
} from "../src/http/investor-founder-view.js";

/**
 * Mobile loaders (audit items 3 and 4, 5 Dec 2026): a founder's reads of
 * investors carry what each publishes, composed on the server in batches,
 * and Saved/Passed carry rows. Authorisation stays the owning context's:
 * an investor or company the reader may not see stays absent.
 */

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
const NORTHBOUND = "a1000000-0000-4000-8000-000000000001";
const HIDDEN = "a1000000-0000-4000-8000-000000000002";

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
      Promise.resolve({ status: "RESOLVED", context: CONTEXT }),
  },
  identities: { lookup: () => Promise.resolve(null) },
};

const notUnderTest = () => Promise.reject(new Error("not under test"));

const CARD: PublicCardDto = {
  kind: "CARD",
  handle: "northbound",
  subjectType: "INVESTOR_ORGANISATION",
  name: "Northbound Capital (fictional)",
  fields: [
    { key: "mandateStages", value: "Pre-seed; Seed", scope: "network_visible" },
    { key: "mandateSectors", value: "Fintech", scope: "network_visible" },
    {
      key: "mandateTypicalCheque",
      value: "USD 250,000",
      scope: "network_visible",
    },
  ],
  verified: [],
  demoAttested: [],
  audience: "PARTICIPANT",
  indexable: false,
};

const GATE: InvestorGateFitDto = {
  investorOrganisationId: NORTHBOUND,
  publicId: "gw_northbound",
  title: "Seed gate",
  acceptingApplications: true,
  criteria: [
    {
      label: "Seed",
      requiredness: "REQUIRED",
      dimension: "STAGE",
      standing: "MET",
    },
    {
      label: "Kenya",
      requiredness: "REQUIRED",
      dimension: "GEOGRAPHY",
      standing: "NOT_MET",
    },
  ],
};

const PROFILE = {
  investorOrganisationId: NORTHBOUND,
  displayName: "Northbound Capital (fictional)",
  investorType: "VC",
  websiteUrl: null,
  hqCountry: "NG",
  publicDescription: null,
  deploymentState: "ACTIVELY_DEPLOYING",
  inboundPreference: "OPEN",
};

function build() {
  const cardBatches: string[][] = [];
  const gateAsks: { actor: ActorContext; ids: string[] }[] = [];
  const discovery: DiscoveryService = {
    discoverCompanies: notUnderTest,
    discoverInvestors: () =>
      Promise.resolve({
        rankingVersion: "test",
        items: [
          {
            ...PROFILE,
            rank: 1,
            reasons: [{ kind: "SECTOR_MATCH", detail: "Fintech" }],
          },
        ],
        notes: [],
        nextCursor: null,
      } as unknown as Awaited<
        ReturnType<DiscoveryService["discoverInvestors"]>
      >),
    findInvestor: notUnderTest,
    findInvestors: (_actor, ids) =>
      Promise.resolve(
        new Map(
          ids
            .filter((id) => id === NORTHBOUND)
            .map((id) => [
              id,
              {
                ...PROFILE,
                reasons: [{ kind: "SECTOR_MATCH" as const, detail: "Fintech" }],
              },
            ]),
        ) as unknown as Awaited<
          ReturnType<NonNullable<DiscoveryService["findInvestors"]>>
        >,
      ),
    sideFor: () => Promise.resolve("FOUNDER"),
  };
  const publicIdentity: PublicIdentityService = {
    getCard: notUnderTest,
    claimHandle: notUnderTest,
    updateCard: notUnderTest,
    handleAvailable: notUnderTest,
    resolveHandle: notUnderTest,
    resolveCode: notUnderTest,
    cardPhotoFor: notUnderTest,
    cardImagesFor: notUnderTest,
    cardForSubject: notUnderTest,
    cardsForSubjects: (input) => {
      cardBatches.push([...input.subjectIds]);
      expect(input.audience).toBe("PARTICIPANT");
      return Promise.resolve(new Map([[NORTHBOUND, CARD]]));
    },
  };
  const { app } = createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
    discovery: {
      discovery,
      slates: { pageCompanies: notUnderTest },
    },
    publicIdentity,
    gateqInvestorGates: (actor, ids) => {
      gateAsks.push({ actor, ids: [...ids] });
      return Promise.resolve([GATE]);
    },
  });
  return { app, cardBatches, gateAsks };
}

describe("GET /v1/discovery/investors (audit item 3)", () => {
  it("carries focus, gate, marks and reach, from one card batch and one gate batch", async () => {
    const { app, cardBatches, gateAsks } = build();
    const response = await app.inject({
      method: "GET",
      url: "/v1/discovery/investors",
    });
    expect(response.statusCode).toBe(200);
    const item = DiscoveryInvestorSlateDtoSchema.parse(response.json())
      .items[0];
    expect(item?.publishedFocus).toEqual({
      stages: ["Pre-seed", "Seed"],
      sectors: ["Fintech"],
      geographies: [],
      businessModels: [],
      customerTypes: [],
      lookFor: [],
      cheque: "USD 250,000",
      handle: "northbound",
    });
    expect(item?.gate).toEqual(GATE);
    // Gate decides stage (met) and geography (failed); sector from reasons.
    expect(item?.matches).toEqual({
      stage: "MET",
      sector: "MET",
      geography: "NOT_MET",
    });
    expect(item?.reach).toBe("GATE");
    expect(cardBatches).toEqual([[NORTHBOUND]]);
    expect(gateAsks).toHaveLength(1);
    expect(gateAsks[0]?.ids).toEqual([NORTHBOUND]);
    // The server-resolved actor, never a client-supplied organisation.
    expect(gateAsks[0]?.actor.organisationId).toBe(CONTEXT.organisationId);
  });
});

describe("GET /v1/discovery/investors/:id (audit item 3)", () => {
  it("carries the slate's reasons and the same facts", async () => {
    const { app } = build();
    const response = await app.inject({
      method: "GET",
      url: `/v1/discovery/investors/${NORTHBOUND}`,
    });
    expect(response.statusCode).toBe(200);
    const profile = DiscoveredInvestorProfileDtoSchema.parse(response.json());
    expect(profile.reasons).toEqual([
      { kind: "SECTOR_MATCH", detail: "Fintech" },
    ]);
    expect(profile.reach).toBe("GATE");
    expect(profile.matches?.geography).toBe("NOT_MET");
  });

  it("an investor this founder may not see is the same 404, with nothing read", async () => {
    const { app, cardBatches, gateAsks } = build();
    const response = await app.inject({
      method: "GET",
      url: `/v1/discovery/investors/${HIDDEN}`,
    });
    expect(response.statusCode).toBe(404);
    expect(cardBatches).toEqual([]);
    expect(gateAsks).toEqual([]);
  });
});

describe("incoming interest's investor view (audit item 3)", () => {
  it("is composed only for investors Discover shows this founder", async () => {
    const cardsAsked: string[][] = [];
    const views = incomingInterestInvestorViews({
      findInvestors: (_actor, ids) =>
        Promise.resolve(
          new Map(
            ids
              .filter((id) => id === NORTHBOUND)
              .map((id) => [id, { ...PROFILE, reasons: [] }]),
          ),
        ),
      investorCards: (ids) => {
        cardsAsked.push([...ids]);
        return Promise.resolve(new Map([[NORTHBOUND, CARD]]));
      },
      investorGates: () => Promise.resolve([]),
    });
    const out = await views(CONTEXT, [NORTHBOUND, HIDDEN]);
    expect([...out.keys()]).toEqual([NORTHBOUND]);
    expect(out.get(NORTHBOUND)).toMatchObject({
      deploymentState: "ACTIVELY_DEPLOYING",
      gate: null,
      reach: "OPEN",
      matches: { stage: "UNKNOWN", sector: "UNKNOWN", geography: "UNKNOWN" },
    });
    // The hidden investor's card is never asked for.
    expect(cardsAsked).toEqual([[NORTHBOUND]]);
  });

  it("unknown stays unknown when the gates read fails: no gate is claimed", async () => {
    const out = await investorFounderViews(
      { investorGates: () => Promise.reject(new Error("down")) },
      CONTEXT,
      [{ investorOrganisationId: NORTHBOUND, reasons: [] }],
    );
    const view = out.get(NORTHBOUND);
    expect(view).not.toHaveProperty("gate");
    expect(view?.publishedFocus.stages).toEqual([]);
    expect(view?.reach).toBe("NOT_STATED");
  });
});

// --- Saved and Passed rows (audit item 4) -----------------------------------

const VISIBLE = "44444444-0000-4000-8000-000000000001";
const PRIVATE = "44444444-0000-4000-8000-000000000002";
const OWN = "44444444-0000-4000-8000-000000000003";

function company(
  id: string,
  name: string,
  owner: { tenantId: string; organisationId: string },
): CompanyProfileFacts {
  return {
    id,
    tenantId: owner.tenantId,
    organisationId: owner.organisationId,
    canonicalName: name,
    legalName: null,
    websiteUrl: null,
    foundedDate: null,
    headquartersCountry: "KE",
    headquartersCity: null,
    currentStageCode: "seed",
    primaryDescription: null,
    shortDescription: `${name} does things.`,
    companyStatus: "active",
    marketplaceVisibility: "network_visible",
  } as unknown as CompanyProfileFacts;
}

const OTHER = {
  tenantId: "c0000000-0000-4000-8000-000000000099",
  organisationId: "d0000000-0000-4000-8000-000000000099",
};

describe("savedCompanyPreviews (audit item 4)", () => {
  it("answers one batch, under disclosure, and leaves out what the reader may not see", async () => {
    const profileReads: string[][] = [];
    const disclosureAsks: string[][] = [];
    const disclosure: Pick<DisclosureAccessService, "evaluateMany"> = {
      evaluateMany: (requests) => {
        disclosureAsks.push(requests.map((r) => r.resource.id));
        return Promise.resolve(
          requests.map((r) =>
            r.resource.id === VISIBLE
              ? { outcome: "ALLOW", reasonCode: "NETWORK_VISIBLE" }
              : { outcome: "DENY", reasonCode: "NOT_SHARED" },
          ) as unknown as Awaited<
            ReturnType<DisclosureAccessService["evaluateMany"]>
          >,
        );
      },
    };
    const previews = savedCompanyPreviews({
      findCanonicalCompanyProfiles: (ids) => {
        profileReads.push([...ids]);
        return Promise.resolve([
          company(VISIBLE, "Kora (fictional)", OTHER),
          company(PRIVATE, "Hidden (fictional)", OTHER),
          company(OWN, "Ours (fictional)", {
            tenantId: CONTEXT.tenantId,
            organisationId: CONTEXT.organisationId ?? "",
          }),
        ]);
      },
      disclosure,
    });
    const out = await previews(CONTEXT, [VISIBLE, PRIVATE, OWN, "not-a-uuid"]);
    expect([...out.keys()].sort()).toEqual([VISIBLE, OWN].sort());
    expect(out.get(VISIBLE)).toEqual({
      companyId: VISIBLE,
      canonicalName: "Kora (fictional)",
      shortDescription: "Kora (fictional) does things.",
      currentStageCode: "seed",
      headquartersCountry: "KE",
    });
    expect(profileReads).toEqual([[VISIBLE, PRIVATE, OWN]]);
    // The own company needs no disclosure decision; the others, one batch.
    expect(disclosureAsks).toEqual([[VISIBLE, PRIVATE]]);
  });
});

describe("GET /v1/discovery/saved and /passed (audit item 4)", () => {
  function buildSaved(
    previews?: (
      actor: ActorContext,
      ids: readonly string[],
    ) => Promise<
      ReadonlyMap<string, { companyId: string; canonicalName: string }>
    >,
  ) {
    const interactions = {
      savedCompanyIds: () => Promise.resolve([VISIBLE, PRIVATE]),
      passedCompanyIds: () => Promise.resolve([PRIVATE]),
    } as unknown as InteractionSignalService;
    const { app } = createApp(parseApiConfig({ NODE_ENV: "test" }), security, {
      discovery: {
        discovery: {
          discoverCompanies: notUnderTest,
          discoverInvestors: notUnderTest,
          findInvestor: notUnderTest,
          sideFor: () => Promise.resolve("INVESTOR"),
        },
        slates: { pageCompanies: notUnderTest },
        interactions,
        ...(previews === undefined
          ? {}
          : {
              savedPreviews: (actor, ids) =>
                previews(actor, ids).then(
                  (rows) =>
                    new Map(
                      [...rows].map(([id, row]) => [
                        id,
                        {
                          ...row,
                          shortDescription: null,
                          currentStageCode: null,
                          headquartersCountry: null,
                        },
                      ]),
                    ),
                ),
            }),
      },
    });
    return app;
  }

  it("returns rows in the list's order, the hidden one absent, never zeroed", async () => {
    const asked: ActorContext[] = [];
    const app = buildSaved((actor) => {
      asked.push(actor);
      return Promise.resolve(
        new Map([
          [VISIBLE, { companyId: VISIBLE, canonicalName: "Kora (fictional)" }],
        ]),
      );
    });
    const saved = SavedCompaniesDtoSchema.parse(
      (await app.inject({ method: "GET", url: "/v1/discovery/saved" })).json(),
    );
    expect(saved.companyIds).toEqual([VISIBLE, PRIVATE]);
    expect(saved.items?.map((row) => row.companyId)).toEqual([VISIBLE]);
    const passed = SavedCompaniesDtoSchema.parse(
      (await app.inject({ method: "GET", url: "/v1/discovery/passed" })).json(),
    );
    expect(passed.items).toEqual([]);
    expect(asked[0]?.userId).toBe(CONTEXT.userId);
  });

  it("a failed preview read answers identities only, as before", async () => {
    const app = buildSaved(() => Promise.reject(new Error("down")));
    const saved = SavedCompaniesDtoSchema.parse(
      (await app.inject({ method: "GET", url: "/v1/discovery/saved" })).json(),
    );
    expect(saved).toEqual({ companyIds: [VISIBLE, PRIVATE] });
  });
});
