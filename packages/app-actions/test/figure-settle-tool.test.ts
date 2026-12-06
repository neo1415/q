import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CorrelationIdSchema } from "@capital-q/contracts";
import type { Claim, FigureContradictionEvidence } from "@capital-q/evidence";
import { ActorContextSchema } from "@capital-q/security";

import {
  SETTLE_FIGURE_CONTRADICTION,
  type AppActionPorts,
} from "../src/index.js";

/**
 * A8: Q prepares the same settlement the screen makes. From the founder's
 * words (metric, month, the value they say is right) code finds the
 * readings on their own company's record and binds the card to them; a
 * value that is not one of them, or nothing to settle, is a question
 * back, never a guess. Without a company of their own there is nothing.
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

const reading = (amount: string): Claim =>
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
    lifecycleStatus: "CURRENT",
    validFrom: "2026-10-31T00:00:00.000Z",
    createdAt: "2026-11-14T00:00:00.000Z",
  }) as unknown as Claim;

function ports(
  claims: readonly Claim[],
  own: string | null = COMPANY,
): AppActionPorts {
  const evidence = {
    listClaims: () => Promise.resolve(claims),
  } as unknown as FigureContradictionEvidence;
  return {
    ownCompanyId: () => Promise.resolve(own),
    figureContradictions: evidence,
  };
}

const tool = SETTLE_FIGURE_CONTRADICTION.tool;

describe("Q prepares a settlement of figures that disagree", () => {
  it("binds the card to the readings on record and the value they named", async () => {
    const high = reading("120000");
    const low = reading("110000");
    expect(
      await tool?.toCanonical(
        { metric: "MRR", period: "2026-10", keepAmount: 120000 },
        context,
        ports([high, low]),
      ),
    ).toEqual({
      companyId: COMPANY,
      claimIds: [high.id, low.id],
      keep: high.id,
    });
  });

  it("both stand when they say so", async () => {
    const high = reading("120000");
    const low = reading("110000");
    expect(
      await tool?.toCanonical(
        { metric: "MRR", period: "2026-10", keepAmount: null },
        context,
        ports([high, low]),
      ),
    ).toMatchObject({ keep: null });
  });

  it("asks back when the value is not one recorded, or there is nothing to settle", async () => {
    const pair = [reading("120000"), reading("110000")];
    expect(
      await tool?.toCanonical(
        { metric: "MRR", period: "2026-10", keepAmount: 100000 },
        context,
        ports(pair),
      ),
    ).toHaveProperty("refused");
    expect(
      await tool?.toCanonical(
        { metric: "ARR", period: "2026-10", keepAmount: 1 },
        context,
        ports(pair),
      ),
    ).toHaveProperty("refused");
  });

  it("without a company of their own (an investor) there is nothing to prepare", async () => {
    expect(
      await tool?.toCanonical(
        { metric: "MRR", period: "2026-10", keepAmount: 120000 },
        context,
        ports([reading("120000"), reading("110000")], null),
      ),
    ).toBeNull();
  });

  it("refuses a company that is not theirs on the route's authorize step", async () => {
    const pair = [reading("120000"), reading("110000")];
    const verdict = await SETTLE_FIGURE_CONTRADICTION.authorize(
      ports(pair, "a0000000-0000-4000-8000-00000000000f"),
      context,
      {
        companyId: COMPANY,
        claimIds: pair.map((c) => c.id),
        keep: null,
      },
    );
    expect(verdict.ok).toBe(false);
  });
});
