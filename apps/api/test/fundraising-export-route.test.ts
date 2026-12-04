import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import {
  companyFundraisingExportPath,
  type FundraisingDto,
} from "@capital-q/contracts";
import {
  InterestCompanyNotFoundError,
  type CommitmentService,
} from "@capital-q/network";
import { createLogger } from "@capital-q/observability";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { registerCommitmentRoutes } from "../src/http/commitments.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";

/**
 * `GET /v1/companies/:companyId/fundraising/export` (mobile, 4 Dec 2026;
 * was the web's capital/export): the raise as a CSV, from the same
 * fundraising view, so Network's own check decides whose company it is.
 * The fake service keeps the real one's rule: only the caller's own
 * company; any other is InterestCompanyNotFoundError (one 404). Synthetic
 * ids only.
 */

const OWN = "f0000000-0000-4000-8000-00000000000a";
const OTHER = "f0000000-0000-4000-8000-00000000000b";

const actor: ActorContext = {
  userId: UserIdSchema.parse("b0000000-0000-4000-8000-00000000000a"),
  tenantId: TenantIdSchema.parse("c0000000-0000-4000-8000-00000000000a"),
  organisationId: OrganisationIdSchema.parse(
    "d0000000-0000-4000-8000-00000000000a",
  ),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-00000000000a",
  ),
  actorType: "HUMAN",
};

const VIEW: FundraisingDto = {
  target: null,
  totals: [],
  remaining: null,
  pipeline: 0,
  investors: [
    {
      relationshipId: "88888888-0000-4000-8000-000000000001",
      investorOrganisationId: "77777777-0000-4000-8000-000000000001",
      investorName: "Fictional Ventures",
      amount: "250000",
      currencyCode: "USD",
      level: "FIRM",
      bucket: "CONFIRMED",
    },
    {
      relationshipId: "88888888-0000-4000-8000-000000000002",
      investorOrganisationId: "77777777-0000-4000-8000-000000000002",
      investorName: '=HYPERLINK("x") "Angels"',
      amount: "50000.50",
      currencyCode: "KES",
      level: "SOFT",
      bucket: "SOFT",
    },
  ],
} as unknown as FundraisingDto;

function server() {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const asked: { companyId: string; userId: string }[] = [];
  registerCommitmentRoutes(app, {
    authenticator: {
      authenticate: () =>
        Promise.resolve({
          authUserId: AuthUserIdSchema.parse(
            "a0000000-0000-4000-8000-00000000000a",
          ),
        }),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: actor }),
    },
    commitments: {
      fundraising: (input: {
        readonly actor: ActorContext;
        readonly companyId: string;
      }) => {
        asked.push({ companyId: input.companyId, userId: input.actor.userId });
        return input.companyId === OWN
          ? Promise.resolve(VIEW)
          : Promise.reject(new InterestCompanyNotFoundError());
      },
    } as unknown as CommitmentService,
  });
  return { app, asked };
}

describe("the raise as a CSV", () => {
  it("is the founder's own fundraising view, every cell quoted and formulas neutralised", async () => {
    const { app, asked } = server();
    const response = await app.inject({
      method: "GET",
      url: companyFundraisingExportPath(OWN),
      headers: { authorization: "Bearer test" },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="capital-q-raise.csv"',
    );
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toBe(
      [
        '"Investor","Amount","Currency","Level","Status"',
        '"Fictional Ventures","250000","USD","FIRM","Confirmed"',
        '"\'=HYPERLINK(""x"") ""Angels""","50000.50","KES","SOFT","Soft"',
        "",
      ].join("\r\n"),
    );
    // The token's own actor asked, for the path's company: input, not proof.
    expect(asked).toEqual([{ companyId: OWN, userId: actor.userId }]);
  });

  it("is a 404 for a company that is not theirs, with nothing of it", async () => {
    const { app } = server();
    const response = await app.inject({
      method: "GET",
      url: companyFundraisingExportPath(OTHER),
      headers: { authorization: "Bearer test" },
    });
    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toMatch(/problem\+json/u);
    expect(response.body).not.toContain("Fictional");
  });

  it("is a 404 for an id that is not one", async () => {
    const { app, asked } = server();
    const response = await app.inject({
      method: "GET",
      url: "/v1/companies/not-an-id/fundraising/export",
      headers: { authorization: "Bearer test" },
    });
    expect(response.statusCode).toBe(404);
    expect(asked).toEqual([]);
  });
});
