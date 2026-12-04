import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { parseApiConfig } from "@capital-q/config/api";
import {
  ADMIN_PERMISSIONS,
  createPlatformAdmin,
  roleHolds,
  type SiteContentStore,
  type AdminPermission,
  type AdminRole,
} from "@capital-q/platform-admin";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContextResolver,
} from "@capital-q/security";

import { createApp } from "../src/app.js";
import {
  AccountSuspendedError,
  withSuspension,
} from "../src/security/suspension.js";

/**
 * ADR 0033 RBAC negatives for EVERY admin route: a non-admin gets the 404
 * of a missing path; an admin whose role lacks the permission gets the
 * same 404; a sensitive write without a live step-up gets
 * STEP_UP_REQUIRED; the holder with a step-up gets through. The real
 * platform-admin service decides, over an in-memory table of roles and
 * step-ups.
 */

const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const ORG = OrganisationIdSchema.parse("d0000000-0000-4000-8000-000000000001");
const MEMBERSHIP = MembershipIdSchema.parse(
  "e0000000-0000-4000-8000-000000000001",
);
const SOME_ID = "f0000000-0000-4000-8000-000000000001";
/** The one person record the fake database holds (decision 109 view audit). */
const VIEWED = "f0000000-0000-4000-8000-000000000002";

type Person = { readonly role: AdminRole | null; readonly stepUp: boolean };

/** BILLING: every console audit row the fake database was asked to write. */
const AUDITED: { readonly actionType: string; readonly resourceId: string }[] =
  [];

function fakeSql(people: ReadonlyMap<string, Person>) {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    if (text.includes("insert into platform_ops.admin_actions")) {
      AUDITED.push({
        actionType: String(values[2]),
        resourceId: String(values[4]),
      });
      return Promise.resolve([]);
    }
    // Decision 109: one person's record, for the view-audit test.
    if (text.includes("as admin_role") && String(values[0]) === VIEWED) {
      return Promise.resolve([
        {
          id: VIEWED,
          display_name: "Fixture Person",
          email: "fixture.person@fictional.capitalq.local",
          country_code: null,
          created_at: new Date("2026-11-01T00:00:00Z"),
          q_paused_at: null,
          q_paused_reason: null,
          q_runs: 0,
          documents: 0,
          rehearsals: 0,
          admin_role: null,
        },
      ]);
    }
    if (text.includes("from identity.platform_admins where user_id")) {
      const person = people.get(String(values[0]));
      return Promise.resolve(
        person?.role === null || person === undefined
          ? []
          : [{ role: person.role }],
      );
    }
    if (text.includes("from analytics.platform_settings")) {
      return Promise.resolve([
        {
          default_visibility: "ORGANISATION_ONLY",
          allowed_visibilities: [
            "FULL_IDENTITY",
            "ORGANISATION_ONLY",
            "ANONYMOUS",
          ],
          named_passive_viewers: false,
          paid_identity_reveal: true,
          paid_reveal_overrides_anonymous: false,
          per_person_passive_analytics: false,
          passive_view_notifications: false,
          intent_signal_notifications: true,
          q_uses_passive_signals: true,
          headline_floor: 3,
          slice_floor: 5,
          passive_batch: "WEEKLY",
          version: 1,
          updated_by_name: null,
          reason: null,
          updated_at: new Date("2026-11-06T00:00:00Z"),
        },
      ]);
    }
    if (text.includes("from platform_ops.step_ups")) {
      const person = people.get(String(values[0]));
      return Promise.resolve(
        person?.stepUp === true
          ? [{ id: SOME_ID, expires_at: new Date(Date.now() + 600_000) }]
          : [],
      );
    }
    return Promise.resolve([]);
  };
  return Object.assign(sql, { json: (value: unknown) => value }) as never;
}

function appFor(
  userId: string,
  people: ReadonlyMap<string, Person>,
  options: { readonly noOrganisation?: boolean } = {},
): FastifyInstance {
  const sql = fakeSql(people);
  const resolver: ActorContextResolver = {
    resolveHumanContext: () =>
      options.noOrganisation === true
        ? Promise.resolve({ status: "CONTEXT_REQUIRED" })
        : Promise.resolve({
            status: "RESOLVED",
            context: {
              userId: UserIdSchema.parse(userId),
              tenantId: TENANT,
              organisationId: ORG,
              membershipId: MEMBERSHIP,
              actorType: "HUMAN",
            },
          }),
  };
  return createApp(
    parseApiConfig({ NODE_ENV: "test" }),
    {
      authenticator: {
        authenticate: () =>
          Promise.resolve({
            authUserId: AuthUserIdSchema.parse(
              "a0000000-0000-4000-8000-000000000001",
            ),
          }),
      },
      resolver,
      identities: {
        lookup: () =>
          Promise.resolve({
            userId: UserIdSchema.parse(userId),
            displayName: null,
          }),
      },
    },
    {
      admin: createPlatformAdmin({
        sql,
        transactions: { run: (work) => work({ sql }) },
      }),
      adminVerificationDecider: () =>
        Promise.resolve({ kind: "NOTHING_TO_DECIDE" }),
      // BILLING block (ADR 0034): fakes behind the console's billing routes.
      adminBilling: {
        accounts: fakeBillingAccounts(),
        fees: fakeFeeLedger(),
        usage: () =>
          Promise.resolve({
            month: "2026-10",
            totalUsd: "1.173000",
            tenants: [],
            users: [],
            drivers: [],
          }),
      },
      // end BILLING block
      // Decision 107: the site content editor's routes over a fake store.
      siteContent: { content: fakeSiteContent() },
    },
  ).app;
}

function fakeSiteContent(): SiteContentStore {
  const settings = {
    settings: {
      companyName: "Capital Q",
      legalEntity: null,
      registeredAddress: null,
      contactEmail: null,
      governingLawCity: null,
    },
    revision: 1,
    updatedAt: "2026-11-18T09:00:00.000Z",
  };
  return {
    publicPage: () => Promise.resolve(null),
    publicLanding: () => Promise.resolve({ sections: [] }),
    publicImage: () => Promise.resolve(null),
    listPages: () => Promise.resolve({ pages: [], settings }),
    pageDetail: () => Promise.resolve(null),
    version: () => Promise.resolve(null),
    saveDraft: () =>
      Promise.resolve({
        kind: "SAVED" as const,
        revision: 2,
        updatedAt: "2026-11-18T09:01:00.000Z",
      }),
    publish: () =>
      Promise.resolve({
        kind: "PUBLISHED" as const,
        versionNumber: 2,
        publishedAt: "2026-11-18T09:01:00.000Z",
      }),
    unpublish: () => Promise.resolve("UNPUBLISHED" as const),
    restore: () => Promise.resolve({ kind: "RESTORED" as const, revision: 2 }),
    readSettings: () => Promise.resolve(settings),
    updateSettings: () => Promise.resolve("CHANGED" as const),
  };
}

// BILLING block (ADR 0034)
const BILLING_ACCOUNT = {
  organisationId: SOME_ID,
  organisationName: "Fixture Co",
  current: {
    account: "ORGANISATION" as const,
    plan: {
      key: "launch",
      version: 1,
      name: "Launch",
      description: "Launch plan.",
      audience: "ANY" as const,
    },
    source: "LAUNCH_DEFAULT" as const,
    endsAt: null,
    features: [],
    hasBillingCustomer: false,
  },
  history: [],
  plans: [{ key: "launch", name: "Launch" }],
};

function fakeBillingAccounts() {
  return {
    catalogue: () => Promise.resolve({ plans: [] }),
    accountDetail: () => Promise.resolve(BILLING_ACCOUNT),
    assignPlan: () => Promise.resolve({ previousPlanKey: null }),
    setOverride: () => Promise.resolve({ previousLimit: null, had: false }),
    customerOf: () => Promise.resolve(null),
    lookupKeyOf: () => Promise.resolve(null),
  };
}

function fakeFeeLedger() {
  const ledger = {
    schedule: {
      version: 1,
      rateBps: null,
      accrueLevels: ["INVESTED" as const],
      payerSide: "COMPANY" as const,
      effectiveFrom: "2026-10-01T00:00:00.000Z",
    },
    entries: [],
  };
  return {
    accrue: () => Promise.resolve({ added: 0, priced: 0, voided: 0 }),
    list: () => Promise.resolve(ledger),
    setRate: () => Promise.resolve({ version: 2, previousRateBps: null }),
  };
}
// end BILLING block

type Route = {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly url: string;
  readonly permission: AdminPermission;
  readonly body?: Record<string, unknown>;
  /** A list read the holder gets as 200 even over an empty table. */
  readonly listOk?: boolean;
};

const REASON = { reason: "Checked against the report" };
const ROUTES: readonly Route[] = [
  {
    method: "GET",
    url: "/v1/admin/overview",
    permission: "overview.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/console-overview",
    permission: "overview.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/accounts",
    permission: "accounts.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/organisations?sort=name_asc&limit=10",
    permission: "accounts.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/attribution",
    permission: "ledger.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/disputes",
    permission: "ledger.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/paused",
    permission: "accounts.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/paused/${SOME_ID}/reinstate`,
    permission: "accounts.reinstate_q",
  },
  {
    method: "GET",
    url: "/v1/admin/accounts?q=ada",
    permission: "accounts.read",
    listOk: true,
  },
  {
    method: "GET",
    url: `/v1/admin/accounts/${SOME_ID}`,
    permission: "accounts.read",
  },
  {
    method: "POST",
    url: `/v1/admin/accounts/${SOME_ID}/suspension`,
    permission: "accounts.suspend",
    body: { suspend: true, ...REASON },
  },
  {
    method: "GET",
    url: "/v1/admin/organisations?q=ada",
    permission: "accounts.read",
    listOk: true,
  },
  {
    method: "GET",
    url: `/v1/admin/organisations/${SOME_ID}`,
    permission: "accounts.read",
  },
  {
    method: "POST",
    url: `/v1/admin/organisations/${SOME_ID}/suspension`,
    permission: "accounts.suspend",
    body: { suspend: true, ...REASON },
  },
  {
    method: "GET",
    url: "/v1/admin/verification/claims",
    permission: "verification.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/verification/claims/${SOME_ID}/decision`,
    permission: "verification.decide",
    body: { status: "VERIFIED", decisionBasis: "Registry entry matches" },
  },
  {
    method: "GET",
    url: "/v1/admin/safety",
    permission: "safety.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/safety/reports/${SOME_ID}/review`,
    permission: "safety.decide",
    body: { outcome: "NO_ACTION", note: "Not a breach" },
  },
  {
    method: "GET",
    url: "/v1/admin/break-glass",
    permission: "safety.read",
    listOk: true,
  },
  {
    method: "POST",
    url: "/v1/admin/break-glass",
    permission: "breakglass.request",
    body: {
      targetType: "RELATIONSHIP_CHAT",
      targetId: SOME_ID,
      reason: "A harassment report names this chat",
    },
  },
  {
    method: "POST",
    url: `/v1/admin/break-glass/${SOME_ID}/decision`,
    permission: "breakglass.approve",
    body: { approve: true, note: "Report checked" },
  },
  {
    method: "GET",
    url: `/v1/admin/break-glass/${SOME_ID}/chat`,
    permission: "breakglass.request",
  },
  {
    method: "GET",
    url: "/v1/admin/q/monitor?window=7d",
    permission: "q.monitor.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/q/errors",
    permission: "q.monitor.read",
    listOk: true,
  },
  {
    method: "GET",
    url: `/v1/admin/q/runs/${SOME_ID}`,
    permission: "q.trace.read",
  },
  {
    method: "GET",
    url: "/v1/admin/audit",
    permission: "audit.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/flags",
    permission: "flags.read",
    listOk: true,
  },
  {
    method: "POST",
    url: "/v1/admin/flags/q.daily",
    permission: "flags.write",
    body: { enabled: false, ...REASON },
  },
  {
    method: "GET",
    url: "/v1/admin/analytics-settings",
    permission: "analytics_settings.read",
    listOk: true,
  },
  // Decision 107: the site content editor.
  {
    method: "GET",
    url: "/v1/admin/site/pages",
    permission: "content.read",
    listOk: true,
  },
  {
    method: "PUT",
    url: "/v1/admin/site/pages/faq/draft",
    permission: "content.write",
    body: { title: "FAQ", summary: "", blocks: [], expectedRevision: 1 },
  },
  {
    method: "PUT",
    url: "/v1/admin/analytics-settings",
    permission: "analytics_settings.write",
    body: {
      settings: {
        defaultVisibility: "ORGANISATION_ONLY",
        allowedVisibilities: [
          "FULL_IDENTITY",
          "ORGANISATION_ONLY",
          "ANONYMOUS",
        ],
        namedPassiveViewers: true,
        paidIdentityReveal: true,
        paidRevealOverridesAnonymous: false,
        perPersonPassiveAnalytics: false,
        passiveViewNotifications: false,
        intentSignalNotifications: true,
        qUsesPassiveSignals: true,
        headlineFloor: 4,
        sliceFloor: 5,
        passiveBatch: "WEEKLY",
      },
      expectedVersion: 1,
      ...REASON,
    },
  },
  {
    method: "GET",
    url: "/v1/admin/email",
    permission: "email.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/team",
    permission: "overview.read",
    listOk: true,
  },
  {
    method: "POST",
    url: "/v1/admin/team",
    permission: "roles.manage",
    body: { email: "new@example.com", role: "support", ...REASON },
  },
  {
    method: "DELETE",
    url: `/v1/admin/team/${SOME_ID}`,
    permission: "roles.manage",
    body: REASON,
  },
  // BILLING block (ADR 0034)
  {
    method: "GET",
    url: `/v1/admin/billing/accounts/${SOME_ID}`,
    permission: "billing.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/billing/accounts/${SOME_ID}/plan`,
    permission: "billing.write",
    body: { planKey: "fund", endsAt: null, ...REASON },
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/billing/accounts/${SOME_ID}/overrides`,
    permission: "billing.write",
    body: { featureKey: "q.rehearsals", limit: 5, ...REASON },
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/billing/fees",
    permission: "billing.fees.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/billing/usage",
    permission: "billing.fees.read",
    listOk: true,
  },
  {
    method: "GET",
    url: "/v1/admin/billing/fees/export",
    permission: "billing.fees.read",
    listOk: true,
  },
  {
    method: "POST",
    url: "/v1/admin/billing/fees/accrue",
    permission: "billing.fees.accrue",
    listOk: true,
  },
  {
    method: "POST",
    url: "/v1/admin/billing/fee-rate",
    permission: "billing.fees.rate",
    body: { rateBps: 150, ...REASON },
    listOk: true,
  },
  // end BILLING block
  // ADMIN-3 block
  {
    method: "GET",
    url: "/v1/admin/reviews",
    permission: "reviews.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/reviews/${SOME_ID}/decision`,
    permission: "reviews.decide",
    body: { outcome: "UPHELD", reason: "The reading stands on the evidence" },
  },
  {
    method: "GET",
    url: `/v1/admin/kyb/${SOME_ID}/document`,
    permission: "verification.read",
  },
  // end ADMIN-3 block
  // P14: claims on unclaimed companies, and publishing their profiles.
  {
    method: "GET",
    url: "/v1/admin/company-claims",
    permission: "claims.read",
    listOk: true,
  },
  {
    method: "POST",
    url: `/v1/admin/company-claims/${SOME_ID}/decision`,
    permission: "claims.decide",
    body: { approve: true, reason: "Registry document matches the name" },
  },
  {
    method: "POST",
    url: `/v1/admin/companies/${SOME_ID}/public-external`,
    permission: "companies.publish",
    body: { publicExternal: true, reason: "Public real-company profile" },
  },
  // Decision 109: names only, for labelling audit rows (not audited).
  {
    method: "GET",
    url: `/v1/admin/names?people=${SOME_ID}`,
    permission: "accounts.read",
    listOk: true,
  },
  // Decision 109: bulk exports (JSON here, so the holder test can read it).
  {
    method: "GET",
    url: "/v1/admin/exports/audit?format=json",
    permission: "exports.read",
    listOk: true,
  },
];

const USERS = {
  nobody: "b0000000-0000-4000-8000-000000000000",
} as const;

function idFor(role: AdminRole, stepUp: boolean): string {
  const index = [
    "platform_owner",
    "operator",
    "trust_and_safety",
    "support",
    "analyst",
  ].indexOf(role);
  return `b0000000-0000-4000-8000-0000000000${String(index + 1)}${stepUp ? "1" : "0"}`;
}

const PEOPLE = new Map<string, Person>([
  [USERS.nobody, { role: null, stepUp: false }],
]);
for (const role of [
  "platform_owner",
  "operator",
  "trust_and_safety",
  "support",
  "analyst",
] as const) {
  PEOPLE.set(idFor(role, true), { role, stepUp: true });
  PEOPLE.set(idFor(role, false), { role, stepUp: false });
}

async function call(userId: string, route: Route) {
  const app = appFor(userId, PEOPLE);
  const response = await app.inject({
    method: route.method,
    url: route.url,
    ...(route.body === undefined ? {} : { payload: route.body }),
  });
  await app.close();
  return response;
}

describe("admin console RBAC (every route)", () => {
  it("covers every permission in the table", () => {
    const covered = new Set(ROUTES.map((route) => route.permission));
    for (const permission of Object.keys(ADMIN_PERMISSIONS)) {
      expect(covered.has(permission as AdminPermission), permission).toBe(true);
    }
  });

  for (const route of ROUTES) {
    describe(`${route.method} ${route.url}`, () => {
      it("is a 404 for a person who is not an admin", async () => {
        const response = await call(USERS.nobody, route);
        expect(response.statusCode).toBe(404);
        expect(response.json<{ code: string }>().code).toBe(
          "RESOURCE_NOT_FOUND",
        );
      });

      it("is a 404 for every admin role without the permission", async () => {
        for (const role of [
          "platform_owner",
          "operator",
          "trust_and_safety",
          "support",
          "analyst",
        ] as const) {
          if (roleHolds(role, route.permission)) continue;
          const response = await call(idFor(role, true), route);
          expect(response.statusCode, role).toBe(404);
        }
      });

      const stepUp = ADMIN_PERMISSIONS[route.permission].stepUp;
      if (stepUp) {
        it("asks a holder without a live step-up to confirm it's them", async () => {
          const holder = ADMIN_PERMISSIONS[route.permission].roles[0];
          if (holder === undefined) throw new Error("no holder");
          const response = await call(idFor(holder, false), route);
          expect(response.statusCode).toBe(403);
          expect(response.json<{ code: string }>().code).toBe(
            "STEP_UP_REQUIRED",
          );
        });
      }

      it("lets a holder through", async () => {
        const holder = ADMIN_PERMISSIONS[route.permission].roles[0];
        if (holder === undefined) throw new Error("no holder");
        const response = await call(idFor(holder, true), route);
        expect(response.statusCode).not.toBe(500);
        expect(response.json<{ code?: string }>().code).not.toBe(
          "STEP_UP_REQUIRED",
        );
        if (route.listOk === true) expect(response.statusCode).toBe(200);
      });
    });
  }

  it("tells an admin their role and permissions, and a non-admin nothing", async () => {
    const owner = await call(idFor("analyst", false), {
      method: "GET",
      url: "/v1/admin/me",
      permission: "overview.read",
    });
    expect(owner.statusCode).toBe(200);
    expect(owner.json<{ role: string; permissions: string[] }>().role).toBe(
      "analyst",
    );
    expect(owner.json<{ permissions: string[] }>().permissions).not.toContain(
      "accounts.read",
    );
    const nobody = await call(USERS.nobody, {
      method: "GET",
      url: "/v1/admin/me",
      permission: "overview.read",
    });
    expect(nobody.statusCode).toBe(404);
  });

  it("answers an admin who has no organisation context (2026-10-08), and still no one else", async () => {
    const owner = await appFor(idFor("platform_owner", false), PEOPLE, {
      noOrganisation: true,
    }).inject({ method: "GET", url: "/v1/admin/me" });
    expect(owner.statusCode).toBe(200);
    expect(owner.json<{ role: string }>().role).toBe("platform_owner");
    const nobody = await appFor(USERS.nobody, PEOPLE, {
      noOrganisation: true,
    }).inject({ method: "GET", url: "/v1/admin/me" });
    expect(nobody.statusCode).toBe(404);
  });

  it("refuses a step-up for a non-admin and a stale or unverifiable token", async () => {
    const nobody = await call(USERS.nobody, {
      method: "POST",
      url: "/v1/admin/step-up",
      permission: "overview.read",
      body: { accessToken: "x".repeat(40) },
    });
    expect(nobody.statusCode).toBe(404);
    const unverified = await call(idFor("operator", false), {
      method: "POST",
      url: "/v1/admin/step-up",
      permission: "overview.read",
      body: { accessToken: "x".repeat(40) },
    });
    expect(unverified.statusCode).toBe(401);
  });
});

describe("console exports (decision 109)", () => {
  const exportOf = (userId: string, url: string) =>
    call(userId, { method: "GET", url, permission: "exports.read" });

  it("needs the dataset's own read as well as exports.read", async () => {
    // The analyst may export but may not read accounts: no account export.
    const analystAccounts = await exportOf(
      idFor("analyst", false),
      "/v1/admin/exports/accounts?format=csv",
    );
    expect(analystAccounts.statusCode).toBe(404);
    const analystAudit = await exportOf(
      idFor("analyst", false),
      "/v1/admin/exports/audit?format=csv",
    );
    expect(analystAudit.statusCode).toBe(200);
    // Support reads accounts one at a time but takes no bulk download.
    const support = await exportOf(
      idFor("support", false),
      "/v1/admin/exports/accounts?format=csv",
    );
    expect(support.statusCode).toBe(404);
    const nobody = await exportOf(
      USERS.nobody,
      "/v1/admin/exports/organisations?format=csv",
    );
    expect(nobody.statusCode).toBe(404);
  });

  it("sends the file in the format asked for and audits it first", async () => {
    const before = AUDITED.length;
    const response = await exportOf(
      idFor("operator", false),
      "/v1/admin/exports/organisations?format=xlsx&q=fixture&sort=name_asc",
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(response.headers["content-disposition"]).toMatch(
      /^attachment; filename="capital-q-organisations-\d{4}-\d{2}-\d{2}\.xlsx"$/u,
    );
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.rawPayload.readUInt32LE(0)).toBe(0x04034b50);
    expect(AUDITED.slice(before)).toEqual([
      { actionType: "export.created", resourceId: "organisations" },
    ]);
  });

  it("refuses an unknown dataset or format without auditing", async () => {
    const before = AUDITED.length;
    for (const url of [
      "/v1/admin/exports/accounts?format=pdf",
      "/v1/admin/exports/relationships?format=csv",
      "/v1/admin/exports/accounts",
      "/v1/admin/exports/accounts?format=csv&cursor=abc",
    ]) {
      const response = await exportOf(idFor("platform_owner", false), url);
      expect(response.statusCode, url).toBe(422);
    }
    expect(AUDITED.length).toBe(before);
  });
});

describe("record views are audited, names are not (decision 109)", () => {
  it("records an operator opening a person's record, under their role", async () => {
    const before = AUDITED.length;
    const response = await call(idFor("support", false), {
      method: "GET",
      url: `/v1/admin/accounts/${VIEWED}`,
      permission: "accounts.read",
    });
    expect(response.statusCode).toBe(200);
    expect(AUDITED.slice(before)).toEqual([
      { actionType: "account.viewed", resourceId: VIEWED },
    ]);
  });

  it("records nothing for a record that is not there, or a refused read", async () => {
    const before = AUDITED.length;
    const missing = await call(idFor("support", false), {
      method: "GET",
      url: `/v1/admin/organisations/${SOME_ID}`,
      permission: "accounts.read",
    });
    expect(missing.statusCode).toBe(404);
    const refused = await call(idFor("analyst", false), {
      method: "GET",
      url: `/v1/admin/accounts/${VIEWED}`,
      permission: "accounts.read",
    });
    expect(refused.statusCode).toBe(404);
    expect(AUDITED.length).toBe(before);
  });

  it("labels audit rows through a names-only read that is not itself audited", async () => {
    const before = AUDITED.length;
    const response = await call(idFor("support", false), {
      method: "GET",
      url: `/v1/admin/names?people=${VIEWED},${SOME_ID}&organisations=${SOME_ID}`,
      permission: "accounts.read",
    });
    expect(response.statusCode).toBe(200);
    expect(AUDITED.length).toBe(before);
    const bad = await call(idFor("support", false), {
      method: "GET",
      url: "/v1/admin/names?people=not-an-id",
      permission: "accounts.read",
    });
    expect(bad.statusCode).toBe(422);
  });
});

describe("account suspension", () => {
  it("turns a suspended person's resolved context into ACCOUNT_SUSPENDED", async () => {
    const resolver = withSuspension(
      {
        resolveHumanContext: () =>
          Promise.resolve({
            status: "RESOLVED",
            context: {
              userId: UserIdSchema.parse(USERS.nobody),
              tenantId: TENANT,
              organisationId: ORG,
              membershipId: MEMBERSHIP,
              actorType: "HUMAN",
            },
          }),
      },
      (userId) => Promise.resolve(userId === USERS.nobody),
    );
    const app = createApp(
      parseApiConfig({ NODE_ENV: "test" }),
      {
        authenticator: {
          authenticate: () =>
            Promise.resolve({
              authUserId: AuthUserIdSchema.parse(
                "a0000000-0000-4000-8000-000000000001",
              ),
            }),
        },
        resolver,
        identities: {
          lookup: () =>
            Promise.resolve({
              userId: UserIdSchema.parse(USERS.nobody),
              displayName: null,
            }),
        },
      },
      {
        admin: createPlatformAdmin({
          sql: fakeSql(PEOPLE),
          transactions: { run: (w) => w({ sql: fakeSql(PEOPLE) }) },
        }),
      },
    ).app;
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/overview",
    });
    await app.close();
    expect(response.statusCode).toBe(403);
    expect(response.json<{ code: string }>().code).toBe("ACCOUNT_SUSPENDED");
    await expect(
      resolver.resolveHumanContext({
        principal: {
          authUserId: AuthUserIdSchema.parse(
            "a0000000-0000-4000-8000-000000000001",
          ),
        },
      }),
    ).rejects.toBeInstanceOf(AccountSuspendedError);
  });
});

// BILLING block (ADR 0034)
describe("console billing changes are audited with their reason", () => {
  it("records a plan assignment, a trial, a limit override and a fee rate", async () => {
    AUDITED.length = 0;
    const owner = idFor("platform_owner", true);
    const trialEnds = new Date(Date.now() + 14 * 86_400_000).toISOString();
    for (const route of [
      {
        method: "POST" as const,
        url: `/v1/admin/billing/accounts/${SOME_ID}/plan`,
        permission: "billing.write" as const,
        body: { planKey: "fund", endsAt: null, ...REASON },
      },
      {
        method: "POST" as const,
        url: `/v1/admin/billing/accounts/${SOME_ID}/plan`,
        permission: "billing.write" as const,
        body: { planKey: "fund", endsAt: trialEnds, ...REASON },
      },
      {
        method: "POST" as const,
        url: `/v1/admin/billing/accounts/${SOME_ID}/overrides`,
        permission: "billing.write" as const,
        body: { featureKey: "q.rehearsals", limit: 5, ...REASON },
      },
      {
        method: "POST" as const,
        url: "/v1/admin/billing/fee-rate",
        permission: "billing.fees.rate" as const,
        body: { rateBps: 150, ...REASON },
      },
    ]) {
      expect((await call(owner, route)).statusCode).toBe(200);
    }
    expect(AUDITED.map((row) => row.actionType)).toEqual([
      "billing.plan.assign",
      "billing.plan.trial",
      "billing.limit.override",
      "billing.fees.rate",
    ]);
    expect(AUDITED[0]?.resourceId).toBe(SOME_ID);
  });

  it("refuses a change without a reason, and a trial that has already ended", async () => {
    const owner = idFor("platform_owner", true);
    const noReason = await call(owner, {
      method: "POST",
      url: `/v1/admin/billing/accounts/${SOME_ID}/plan`,
      permission: "billing.write",
      body: { planKey: "fund", endsAt: null },
    });
    expect(noReason.statusCode).toBe(422);
    const past = await call(owner, {
      method: "POST",
      url: `/v1/admin/billing/accounts/${SOME_ID}/plan`,
      permission: "billing.write",
      body: { planKey: "fund", endsAt: "2020-01-01T00:00:00.000Z", ...REASON },
    });
    expect(past.statusCode).toBe(422);
  });
});
// end BILLING block

describe("the attribution ledger as a CSV (mobile, 4 Dec 2026)", () => {
  const url = "/v1/admin/attribution/export";
  const exportOf = (userId: string) =>
    call(userId, { method: "GET", url, permission: "ledger.read" });

  it("is the same 404 for a non-admin and for a role without ledger.read", async () => {
    const nobody = await exportOf(USERS.nobody);
    expect(nobody.statusCode).toBe(404);
    expect(nobody.json<{ code: string }>().code).toBe("RESOURCE_NOT_FOUND");
    for (const role of [
      "platform_owner",
      "operator",
      "trust_and_safety",
      "support",
      "analyst",
    ] as const) {
      if (roleHolds(role, "ledger.read")) continue;
      expect((await exportOf(idFor(role, true))).statusCode, role).toBe(404);
    }
  });

  it("sends a holder the ledger's columns as a CSV file", async () => {
    const holder = ADMIN_PERMISSIONS["ledger.read"].roles[0];
    if (holder === undefined) throw new Error("no holder");
    const response = await exportOf(idFor(holder, true));
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="capital-q-attribution.csv"',
    );
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.split("\r\n")[0]).toBe(
      '"Relationship","Company","Investor","Origin","Began","Connected","Calls held","Recording declined","Q heard","Disputed","Confirmed","Last activity"',
    );
  });
});
