import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CorrelationIdSchema } from "@capital-q/contracts";
import type { Claim, FigurePublicationEvidence } from "@capital-q/evidence";
import { ActorContextSchema } from "@capital-q/security";

import {
  APP_ACTIONS,
  delegableOnItsOwn,
  PUBLISH_COMPANY_FIGURE,
  WITHDRAW_COMPANY_FIGURE,
  type AppActionPorts,
} from "../src/index.js";

/**
 * A8 founder publish route (owner decision 116, ADR 0083): Q prepares the
 * same publication the screen makes, bound to the exact figure on record
 * and the audience; a disclosure is never Q's alone and never approved by
 * words. A relationship that is not theirs, or another company, is refused.
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const context = {
  actor,
  idempotencyKey: "q:run-1:step",
  correlationId: CorrelationIdSchema.parse(
    "cor_00000000-0000-4000-8000-000000000001",
  ),
  surface: "Q" as const,
};
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const RELATIONSHIP = "f0000000-0000-4000-8000-000000000001";

const figure = (amount: string, overrides: Partial<Claim> = {}): Claim =>
  ({
    id: randomUUID(),
    tenantId: actor.tenantId,
    subjectType: "COMPANY",
    subjectId: COMPANY,
    claimKey: "financial.mrr",
    statement: `MRR of USD ${amount}`,
    structuredValue: {
      kind: "MONEY",
      amount,
      currency: "USD",
      asOf: "2026-10-31",
    },
    truthClass: "USER_CLAIM",
    evidenceStatus: "SELF_REPORTED",
    lifecycleStatus: "CURRENT",
    visibilityScope: "founder_private",
    companyPublished: false,
    sharedRelationshipId: null,
    currentRevisionId: randomUUID(),
    currentRevisionNumber: 1,
    validFrom: "2026-10-31T00:00:00.000Z",
    createdAt: "2026-11-14T00:00:00.000Z",
    ...overrides,
  }) as unknown as Claim;

function ports(
  claims: readonly Claim[],
  own: string | null = COMPANY,
): AppActionPorts {
  const evidence = {
    listClaims: () => Promise.resolve(claims),
    getClaim: (query: { claimId: string }) => {
      const found = claims.find((c) => c.id === query.claimId);
      return found === undefined
        ? Promise.reject(new Error("not found"))
        : Promise.resolve({ claim: found, revisions: [], evidence: [] });
    },
    reviseClaimAudience: () => Promise.reject(new Error("not in this test")),
  } as unknown as FigurePublicationEvidence;
  return {
    ownCompanyId: () => Promise.resolve(own),
    figurePublications: evidence,
    visibility: {
      state: () =>
        Promise.resolve({
          relationships: [
            {
              relationshipId: RELATIONSHIP,
              investorOrganisationId: randomUUID(),
              name: "Savanna Seed Partners",
            },
          ],
        }),
    } as unknown as AppActionPorts["visibility"],
  };
}

const publish = PUBLISH_COMPANY_FIGURE.tool;

describe("Q prepares showing a figure to investors", () => {
  it("binds the card to the figure on record: claim, revision, value, date, audience", async () => {
    const mrr = figure("120000");
    expect(
      await publish?.toCanonical(
        { metric: "MRR", period: "2026-10", investor: null },
        context,
        ports([mrr]),
      ),
    ).toEqual({
      companyId: COMPANY,
      claimId: mrr.id,
      revisionId: mrr.currentRevisionId,
      value: { kind: "MONEY", amount: "120000", currency: "USD" },
      asOf: "2026-10-31",
      audience: { scope: "network_visible" },
    });
  });

  it("to one relationship of theirs, named on the card", async () => {
    const mrr = figure("120000");
    expect(
      await publish?.toCanonical(
        { metric: "MRR", period: "2026-10", investor: RELATIONSHIP },
        context,
        ports([mrr]),
      ),
    ).toMatchObject({
      audience: { scope: "relationship_shared", relationshipId: RELATIONSHIP },
      recipientName: "Savanna Seed Partners",
    });
  });

  it("asks back when two values are open for that month, or none is recorded", async () => {
    const both = [figure("120000"), figure("110000")];
    expect(
      await publish?.toCanonical(
        { metric: "MRR", period: "2026-10", investor: null },
        context,
        ports(both),
      ),
    ).toHaveProperty("refused");
    expect(
      await publish?.toCanonical(
        { metric: "ARR", period: "2026-10", investor: null },
        context,
        ports(both),
      ),
    ).toHaveProperty("refused");
  });

  it("says why before asking, when cash and burn would show together", async () => {
    const cash = figure("900000", {
      claimKey: "financial.cash_balance",
      companyPublished: true,
      visibilityScope: "network_visible",
    });
    const burn = figure("60000", { claimKey: "financial.burn_rate" });
    const input = {
      companyId: COMPANY,
      claimId: burn.id,
      revisionId: burn.currentRevisionId,
      value: { kind: "MONEY" as const, amount: "60000", currency: "USD" },
      asOf: "2026-10-31",
      audience: { scope: "network_visible" as const },
    };
    expect(
      await publish?.refuse?.(input, ports([cash, burn]), context),
    ).toMatch(/any two of them reveal the third/);
  });

  it("refuses another company, and a relationship that is not theirs, on authorize", async () => {
    const mrr = figure("120000");
    const input = {
      companyId: COMPANY,
      claimId: mrr.id,
      revisionId: mrr.currentRevisionId,
      value: { kind: "MONEY" as const, amount: "120000", currency: "USD" },
      asOf: "2026-10-31",
      audience: { scope: "network_visible" as const },
    };
    expect(
      (await PUBLISH_COMPANY_FIGURE.authorize(ports([mrr]), context, input)).ok,
    ).toBe(true);
    expect(
      (
        await PUBLISH_COMPANY_FIGURE.authorize(
          ports([mrr], "a0000000-0000-4000-8000-00000000000f"),
          context,
          input,
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await PUBLISH_COMPANY_FIGURE.authorize(ports([mrr]), context, {
          ...input,
          audience: {
            scope: "relationship_shared",
            relationshipId: "f0000000-0000-4000-8000-00000000000f",
          },
        })
      ).ok,
    ).toBe(false);
  });

  it("is a disclosure: card-only, never Q's alone", () => {
    expect(PUBLISH_COMPANY_FIGURE.consequence).toBe("DISCLOSURE");
    expect(PUBLISH_COMPANY_FIGURE.classification).toBe("CONSEQUENTIAL");
    expect(delegableOnItsOwn(PUBLISH_COMPANY_FIGURE)).toBe(false);
    expect(
      APP_ACTIONS.filter((a) => a.name.startsWith("company.figure.")).map(
        (a) => a.name,
      ),
    ).toEqual(
      expect.arrayContaining([
        "company.figure.publish",
        "company.figure.withdraw",
      ]),
    );
  });

  it("withdrawing names only a figure that is shown", async () => {
    const shown = figure("120000", {
      companyPublished: true,
      visibilityScope: "network_visible",
    });
    expect(
      await WITHDRAW_COMPANY_FIGURE.tool?.toCanonical(
        { metric: "MRR", period: "2026-10" },
        context,
        ports([shown]),
      ),
    ).toEqual({ companyId: COMPANY, claimId: shown.id });
    expect(
      await WITHDRAW_COMPANY_FIGURE.tool?.toCanonical(
        { metric: "MRR", period: "2026-10" },
        context,
        ports([figure("120000")]),
      ),
    ).toHaveProperty("refused");
  });
});
