import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ActorContextSchema, type ActorContext } from "@capital-q/security";

import {
  ClaimNotFoundError,
  ClaimRevisionConflictError,
  EvidenceSubjectNotFoundError,
  figurePublicationRefusal,
  figureSeriesKey,
  listOwnFigures,
  publishFigure,
  withdrawFigurePublication,
  type Claim,
  type FigurePublicationEvidence,
  type ReviseClaimAudienceInput,
} from "../src/index.js";

/**
 * A8 founder publish route (owner decision 116, ADR 0083), through an
 * in-memory Evidence service that keeps the real one's owner fence and
 * revision numbers. Publishing binds to the exact figure; it changes only
 * the audience; contradictions and cash + burn + runway are refused.
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const stranger = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000009",
  tenantId: "c0000000-0000-4000-8000-000000000009",
  organisationId: "d0000000-0000-4000-8000-000000000009",
  membershipId: "e0000000-0000-4000-8000-000000000009",
  actorType: "HUMAN",
});
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const RELATIONSHIP = "f0000000-0000-4000-8000-000000000001";
const OTHER_RELATIONSHIP = "f0000000-0000-4000-8000-000000000002";
const correlationId = `cor_${randomUUID()}` as const;

function claim(
  amount: string,
  overrides: Partial<Claim> & { readonly asOf?: string } = {},
): Claim {
  const asOf = overrides.asOf ?? "2026-10-31";
  return {
    id: randomUUID(),
    tenantId: actor.tenantId,
    subjectType: "COMPANY",
    subjectId: COMPANY,
    claimType: "financial",
    claimKey: "financial.mrr",
    statement: `The company's MRR of USD ${amount}.`,
    structuredValue: { kind: "MONEY", amount, currency: "USD", asOf },
    assertedByType: "USER",
    assertedById: actor.userId,
    assertedAt: "2026-11-14T00:00:00.000Z",
    validFrom: `${asOf}T00:00:00.000Z`,
    validTo: null,
    truthClass: "USER_CLAIM",
    evidenceStatus: "SELF_REPORTED",
    lifecycleStatus: "CURRENT",
    visibilityScope: "founder_private",
    sensitivityClass: "CONFIDENTIAL",
    currentRevisionId: randomUUID(),
    currentRevisionNumber: 1,
    createdAt: "2026-11-14T00:00:00.000Z",
    companyPublished: false,
    sharedRelationshipId: null,
    ...overrides,
  } as Claim;
}

function service(seed: readonly Claim[]) {
  const claims = new Map(seed.map((c) => [c.id as string, c]));
  const writes: { claimId: string; scope: string; key: string }[] = [];
  const owns = (who: ActorContext) =>
    who.tenantId === actor.tenantId &&
    who.organisationId === actor.organisationId;
  const evidence: FigurePublicationEvidence = {
    listClaims: (query) =>
      Promise.resolve().then(() => {
        if (!owns(query.actor)) throw new EvidenceSubjectNotFoundError();
        return [...claims.values()];
      }),
    getClaim: (query) =>
      Promise.resolve().then(() => {
        const found = claims.get(query.claimId);
        if (found === undefined || !owns(query.actor)) {
          throw new ClaimNotFoundError();
        }
        return { claim: found, revisions: [], evidence: [] };
      }) as ReturnType<FigurePublicationEvidence["getClaim"]>,
    reviseClaimAudience: (command: {
      readonly actor: ActorContext;
      readonly input: ReviseClaimAudienceInput;
      readonly idempotencyKey?: string;
    }) =>
      Promise.resolve().then(() => {
        const found = claims.get(command.input.claimId);
        if (found === undefined || !owns(command.actor)) {
          throw new ClaimNotFoundError();
        }
        if (
          found.currentRevisionNumber !== command.input.expectedRevisionNumber
        ) {
          throw new ClaimRevisionConflictError();
        }
        const audience = command.input.audience;
        const next = {
          ...found,
          visibilityScope: audience.scope,
          companyPublished: audience.scope !== "founder_private",
          sharedRelationshipId:
            audience.scope === "relationship_shared"
              ? audience.relationshipId
              : null,
          currentRevisionId: randomUUID(),
          currentRevisionNumber: found.currentRevisionNumber + 1,
        } as Claim;
        claims.set(found.id, next);
        writes.push({
          claimId: found.id,
          scope: audience.scope,
          key: command.idempotencyKey ?? "",
        });
        return next;
      }),
  } as FigurePublicationEvidence;
  return { evidence, claims, writes };
}

const binding = (c: Claim) => ({
  claimId: c.id,
  revisionId: c.currentRevisionId,
  value: { kind: "MONEY" as const, amount: "120000", currency: "USD" },
  asOf: "2026-10-31",
});

describe("publishing a company figure (ADR 0083)", () => {
  it("publishes to the network: a new revision changing only the audience", async () => {
    const mrr = claim("120000");
    const { evidence, claims, writes } = service([mrr]);
    const out = await publishFigure(evidence, {
      actor,
      companyId: COMPANY,
      binding: binding(mrr),
      audience: { scope: "network_visible" },
      correlationId,
      idempotencyKey: "publish:mrr:1",
    });
    expect(out.outcome).toBe("PUBLISHED");
    const after = claims.get(mrr.id);
    expect(after).toMatchObject({
      visibilityScope: "network_visible",
      companyPublished: true,
      structuredValue: mrr.structuredValue,
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      currentRevisionNumber: 2,
    });
    expect(writes).toEqual([
      { claimId: mrr.id, scope: "network_visible", key: "publish:mrr:1" },
    ]);
  });

  it("repeating the same approval writes nothing more", async () => {
    const mrr = claim("120000");
    const { evidence, writes } = service([mrr]);
    const command = {
      actor,
      companyId: COMPANY,
      binding: binding(mrr),
      audience: { scope: "network_visible" } as const,
      correlationId,
      idempotencyKey: "publish:mrr:1",
    };
    await publishFigure(evidence, command);
    const again = await publishFigure(evidence, command);
    expect(again.outcome).toBe("ALREADY_PUBLISHED");
    expect(writes).toHaveLength(1);
  });

  it("binds to the exact figure: a changed value or revision writes nothing", async () => {
    const mrr = claim("120000");
    const { evidence, writes } = service([mrr]);
    const changedValue = await publishFigure(evidence, {
      actor,
      companyId: COMPANY,
      binding: {
        ...binding(mrr),
        value: { kind: "MONEY", amount: "125000", currency: "USD" },
      },
      audience: { scope: "network_visible" },
      correlationId,
      idempotencyKey: "k-value",
    });
    const changedRevision = await publishFigure(evidence, {
      actor,
      companyId: COMPANY,
      binding: { ...binding(mrr), revisionId: randomUUID() },
      audience: { scope: "network_visible" },
      correlationId,
      idempotencyKey: "k-revision",
    });
    expect(changedValue.outcome).toBe("CHANGED");
    expect(changedRevision.outcome).toBe("CHANGED");
    expect(writes).toEqual([]);
  });

  it("another company's founder cannot publish it", async () => {
    const mrr = claim("120000");
    const { evidence, writes } = service([mrr]);
    const out = await publishFigure(evidence, {
      actor: stranger,
      companyId: COMPANY,
      binding: binding(mrr),
      audience: { scope: "network_visible" },
      correlationId,
      idempotencyKey: "k-stranger",
    });
    expect(out.outcome).toBe("CHANGED");
    expect(writes).toEqual([]);
  });

  it("refuses a CONTRADICTORY figure, and one with another value open for the date", async () => {
    const marked = claim("120000", { lifecycleStatus: "CONTRADICTORY" });
    expect(
      figurePublicationRefusal([marked], marked, { scope: "network_visible" }),
    ).toMatch(/Settle which is right first/);
    const mine = claim("120000");
    const deck = claim("110000");
    const { evidence, writes } = service([mine, deck]);
    const out = await publishFigure(evidence, {
      actor,
      companyId: COMPANY,
      binding: binding(mine),
      audience: { scope: "network_visible" },
      correlationId,
      idempotencyKey: "k-open",
    });
    expect(out.outcome).toBe("REFUSED");
    expect(out.reason).toMatch(/Settle which is right first/);
    expect(writes).toEqual([]);
  });

  it("refuses showing two of cash, burn and runway to one audience, in plain words", async () => {
    const cash = claim("900000", {
      claimKey: "financial.cash_balance",
      companyPublished: true,
      visibilityScope: "network_visible",
    });
    const burn = claim("60000", { claimKey: "financial.burn_rate" });
    const refusal = figurePublicationRefusal([cash, burn], burn, {
      scope: "relationship_shared",
      relationshipId: RELATIONSHIP,
    });
    expect(refusal).toMatch(/cash in the bank/);
    expect(refusal).toMatch(/runway/);
    // Cash shown to one relationship does not block burn for another.
    const cashToOne = {
      ...cash,
      visibilityScope: "relationship_shared",
      sharedRelationshipId: RELATIONSHIP,
    } as Claim;
    expect(
      figurePublicationRefusal([cashToOne, burn], burn, {
        scope: "relationship_shared",
        relationshipId: OTHER_RELATIONSHIP,
      }),
    ).toBeNull();
    // ...but a network publication reaches that relationship too.
    expect(
      figurePublicationRefusal([cashToOne, burn], burn, {
        scope: "network_visible",
      }),
    ).not.toBeNull();
  });

  it("publishes to one relationship only, bound to it", async () => {
    const mrr = claim("120000");
    const { evidence, claims } = service([mrr]);
    await publishFigure(evidence, {
      actor,
      companyId: COMPANY,
      binding: binding(mrr),
      audience: { scope: "relationship_shared", relationshipId: RELATIONSHIP },
      correlationId,
      idempotencyKey: "k-rel",
    });
    expect(claims.get(mrr.id)).toMatchObject({
      visibilityScope: "relationship_shared",
      sharedRelationshipId: RELATIONSHIP,
      companyPublished: true,
    });
  });

  it("withdraws as a new revision back to founder_private; twice is a no-op", async () => {
    const mrr = claim("120000", {
      companyPublished: true,
      visibilityScope: "network_visible",
      currentRevisionNumber: 2,
    });
    const { evidence, claims, writes } = service([mrr]);
    const command = {
      actor,
      companyId: COMPANY,
      claimId: mrr.id,
      correlationId,
      idempotencyKey: "k-withdraw",
    };
    expect((await withdrawFigurePublication(evidence, command)).outcome).toBe(
      "WITHDRAWN",
    );
    expect(claims.get(mrr.id)).toMatchObject({
      visibilityScope: "founder_private",
      companyPublished: false,
      currentRevisionNumber: 3,
      structuredValue: mrr.structuredValue,
    });
    expect((await withdrawFigurePublication(evidence, command)).outcome).toBe(
      "ALREADY_WITHDRAWN",
    );
    expect(writes).toHaveLength(1);
  });

  it("lists the founder's own figures with who reads each and why one cannot be shown", async () => {
    const mrr = claim("120000");
    const seeded = claim("5", {
      claimKey: "traction.customers",
      visibilityScope: "network_visible",
    });
    const conflicting = claim("80000", {
      claimKey: "financial.arr",
      lifecycleStatus: "CONTRADICTORY",
    });
    const { evidence } = service([mrr, seeded, conflicting]);
    const figures = await listOwnFigures(evidence, actor, COMPANY);
    expect(figures.map((figure) => figure.claimId).sort()).toEqual(
      [mrr.id, conflicting.id].sort(),
    );
    expect(figures.find((f) => f.claimId === mrr.id)).toMatchObject({
      publishedTo: null,
      refusal: null,
      valueWords: "USD 120,000",
    });
    expect(
      figures.find((f) => f.claimId === conflicting.id)?.refusal,
    ).not.toBeNull();
  });
});

describe("one revenue series (owner decision 116)", () => {
  it("reads the spreadsheet's legacy monthly revenue key as the deck's Revenue", () => {
    expect(figureSeriesKey("financial.monthly_revenue")).toBe(
      "financial.revenue",
    );
    expect(figureSeriesKey("financial.revenue")).toBe("financial.revenue");
    expect(figureSeriesKey("financial.mrr")).toBe("financial.mrr");
  });

  it("a legacy spreadsheet revenue row blocks publishing a different deck Revenue for the month", () => {
    const deck = claim("50000", { claimKey: "financial.revenue" });
    const sheet = claim("48000", { claimKey: "financial.monthly_revenue" });
    expect(
      figurePublicationRefusal([deck, sheet], deck, {
        scope: "network_visible",
      }),
    ).toMatch(/Settle which is right first/);
  });
});
