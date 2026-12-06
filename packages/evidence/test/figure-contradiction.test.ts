import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ActorContextSchema, type ActorContext } from "@capital-q/security";

import {
  ClaimNotFoundError,
  EvidenceItemIdSchema,
  EvidenceSubjectNotFoundError,
  figureContradictionOf,
  listFigureContradictions,
  settleFigureContradiction,
  type Claim,
  type ClaimEvidenceLink,
  type ClaimRevision,
  type EvidenceItem,
  type EvidenceSource,
  type FigureContradictionEvidence,
} from "../src/index.js";

/**
 * A8 remainder: a founder's figures that disagree, listed and settled
 * through the Evidence services only. The in-memory service keeps the
 * real one's fence (a company's claims are read only by the organisation
 * that owns it, in its tenant) and its revision history, so the rules are
 * asserted on it: settling writes revisions, never overwrites a value or
 * deletes a reading, and code never picks a side.
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
/** Another company's founder, in their own tenant. */
const stranger = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000009",
  tenantId: "c0000000-0000-4000-8000-000000000009",
  organisationId: "d0000000-0000-4000-8000-000000000009",
  membershipId: "e0000000-0000-4000-8000-000000000009",
  actorType: "HUMAN",
});
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const correlationId = `cor_${randomUUID()}` as const;
const CHAT_SOURCE = randomUUID();
const DECK_SOURCE = randomUUID();
const DECK_ITEM = EvidenceItemIdSchema.parse(randomUUID());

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
    statement: `The company's MRR of USD ${amount} for October 2026.`,
    structuredValue: { kind: "MONEY", amount, currency: "USD", asOf },
    assertedByType: "USER",
    assertedById: actor.userId,
    assertedAt: "2026-11-14T00:00:00.000Z",
    validFrom: `${asOf}T00:00:00.000Z`,
    validTo: null,
    truthClass: "USER_CLAIM",
    evidenceStatus: "SELF_REPORTED",
    lifecycleStatus: "CURRENT",
    visibilityScope: "organisation_private",
    sensitivityClass: "CONFIDENTIAL",
    currentRevisionId: randomUUID(),
    currentRevisionNumber: 1,
    createdAt: "2026-11-14T00:00:00.000Z",
    ...overrides,
  } as Claim;
}

function revisionOf(
  current: Claim,
  changeReason: string | null,
  sourceId: string | null,
): ClaimRevision {
  return {
    id: current.currentRevisionId,
    tenantId: current.tenantId,
    claimId: current.id,
    revisionNumber: current.currentRevisionNumber,
    statement: current.statement,
    structuredValue: current.structuredValue,
    truthClass: current.truthClass,
    evidenceStatus: current.evidenceStatus,
    lifecycleStatus: current.lifecycleStatus,
    validFrom: current.validFrom,
    validTo: current.validTo,
    changeReason,
    changedByType: "USER",
    changedById: actor.userId,
    sourceId,
    createdAt: current.createdAt,
  } as ClaimRevision;
}

/** The real service's rules, in memory: owner-scoped, revisioned. */
function service(seed: readonly { claim: Claim; source: string | null }[]) {
  const claims = new Map(seed.map(({ claim: c }) => [c.id as string, c]));
  const history = new Map(
    seed.map(({ claim: c, source }) => [
      c.id as string,
      [revisionOf(c, null, source)],
    ]),
  );
  const writes: string[] = [];
  const owns = (who: ActorContext) =>
    who.tenantId === actor.tenantId &&
    who.organisationId === actor.organisationId;
  const visible = (who: ActorContext, id: string) => {
    const found = claims.get(id);
    if (found === undefined || !owns(who)) throw new ClaimNotFoundError();
    return found;
  };
  const sources: Record<string, Partial<EvidenceSource>> = {
    [CHAT_SOURCE]: {
      sourceType: "CONVERSATION",
      title: "Told to Q in conversation",
    },
    [DECK_SOURCE]: { sourceType: "DOCUMENT", title: "Seed deck v3" },
  };
  const evidence: FigureContradictionEvidence = {
    listClaims: (query) =>
      Promise.resolve().then(() => {
        if (!owns(query.actor) || query.subject.subjectId !== COMPANY) {
          throw new EvidenceSubjectNotFoundError();
        }
        return [...claims.values()];
      }),
    getClaim: (query) =>
      Promise.resolve().then(() => {
        const found = visible(query.actor, query.claimId);
        const deck = history.get(found.id)?.[0]?.sourceId === DECK_SOURCE;
        const support: ClaimEvidenceLink = {
          tenantId: found.tenantId,
          claimId: found.id,
          evidenceItemId: DECK_ITEM,
          relationship: "SUPPORTS",
          weight: null,
          createdByUserId: null,
          createdAt: found.createdAt,
        };
        return {
          claim: found,
          revisions: history.get(query.claimId) ?? [],
          evidence: deck ? [support] : [],
        };
      }),
    reviseClaim: (command) =>
      Promise.resolve().then(() => {
        const current = visible(command.actor, command.input.claimId);
        const next: Claim = {
          ...current,
          lifecycleStatus:
            command.input.lifecycleStatus ?? current.lifecycleStatus,
          currentRevisionId: randomUUID() as Claim["currentRevisionId"],
          currentRevisionNumber: current.currentRevisionNumber + 1,
        };
        claims.set(next.id, next);
        history
          .get(next.id)
          ?.push(revisionOf(next, command.input.changeReason, null));
        writes.push(next.id);
        return next;
      }),
    getEvidenceSource: (query) =>
      Promise.resolve().then(() => {
        const found = sources[query.sourceId];
        if (found === undefined || !owns(query.actor)) {
          throw new EvidenceSubjectNotFoundError();
        }
        return found as EvidenceSource;
      }),
    getEvidenceItem: () =>
      Promise.resolve({
        locator: {
          kind: "document",
          documentVersionId: randomUUID(),
          page: 4,
        },
      } as EvidenceItem),
  };
  return { evidence, claims, history, writes };
}

function pair() {
  const chat = claim("120000", { createdAt: "2026-11-14T10:00:00.000Z" });
  const deck = claim("110000", {
    evidenceStatus: "DOCUMENT_SUPPORTED",
    createdAt: "2026-11-15T10:00:00.000Z",
  });
  const store = service([
    { claim: chat, source: CHAT_SOURCE },
    { claim: deck, source: DECK_SOURCE },
  ]);
  return { chat, deck, ...store };
}

describe("listing a founder's figures that disagree", () => {
  it("pairs readings of one metric and date with different values, each with its source", async () => {
    const { chat, deck, evidence } = pair();
    const [found, ...more] = await listFigureContradictions(
      evidence,
      actor,
      COMPANY,
    );
    expect(more).toHaveLength(0);
    expect(found).toMatchObject({
      claimKey: "financial.mrr",
      label: "MRR",
      asOf: "2026-10-31",
      dateWords: "for October 2026",
      status: "OPEN",
    });
    expect(found?.readings).toEqual([
      expect.objectContaining({
        claimId: chat.id,
        valueWords: "USD 120,000",
        value: { kind: "MONEY", amount: "120000", currency: "USD" },
        evidenceStatus: "SELF_REPORTED",
        source: {
          kind: "CONVERSATION",
          title: "Told to Q in conversation",
          page: null,
        },
      }),
      expect.objectContaining({
        claimId: deck.id,
        valueWords: "USD 110,000",
        evidenceStatus: "DOCUMENT_SUPPORTED",
        source: { kind: "DOCUMENT", title: "Seed deck v3", page: 4 },
      }),
    ]);
  });

  it("does not list figures on different dates, the same value twice, or a withdrawn reading", async () => {
    const { evidence } = service([
      { claim: claim("120000"), source: null },
      { claim: claim("120000"), source: null },
      { claim: claim("90000", { asOf: "2026-09-30" }), source: null },
      {
        claim: claim("70000", { lifecycleStatus: "SUPERSEDED" }),
        source: null,
      },
    ]);
    expect(await listFigureContradictions(evidence, actor, COMPANY)).toEqual(
      [],
    );
  });

  it("another company's founder gets the service's not found", async () => {
    const { evidence } = pair();
    await expect(
      listFigureContradictions(evidence, stranger, COMPANY),
    ).rejects.toBeInstanceOf(EvidenceSubjectNotFoundError);
  });
});

describe("settling a founder's figures that disagree", () => {
  it("keeping one value supersedes the other with a revision; neither value changes", async () => {
    const { chat, deck, evidence, claims, history } = pair();
    const out = await settleFigureContradiction(evidence, {
      actor,
      companyId: COMPANY,
      claimIds: [chat.id, deck.id],
      keep: chat.id,
      correlationId,
    });
    expect(out).toEqual({
      outcome: "SETTLED",
      keptClaimId: chat.id,
      revised: 1,
    });
    expect(claims.get(chat.id)).toEqual(chat);
    const other = claims.get(deck.id);
    expect(other?.lifecycleStatus).toBe("SUPERSEDED");
    expect(other?.structuredValue).toEqual(deck.structuredValue);
    expect(other?.statement).toBe(deck.statement);
    const revisions = history.get(deck.id) ?? [];
    expect(revisions.map((r) => [r.revisionNumber, r.lifecycleStatus])).toEqual(
      [
        [1, "CURRENT"],
        [2, "SUPERSEDED"],
      ],
    );
    expect(revisions[1]?.changeReason).toBe(
      "Settled by the company: MRR for October 2026 is USD 120,000; this reading is kept in the history.",
    );
    expect(revisions[1]?.structuredValue).toEqual(deck.structuredValue);
    expect(await listFigureContradictions(evidence, actor, COMPANY)).toEqual(
      [],
    );
  });

  it("is safe to repeat: the same settlement answers ALREADY_SETTLED and writes nothing", async () => {
    const { chat, deck, evidence, writes } = pair();
    const command = {
      actor,
      companyId: COMPANY,
      claimIds: [chat.id, deck.id],
      keep: deck.id,
      correlationId,
    };
    await settleFigureContradiction(evidence, command);
    const again = await settleFigureContradiction(evidence, command);
    expect(again).toEqual({
      outcome: "ALREADY_SETTLED",
      keptClaimId: deck.id,
      revised: 0,
    });
    expect(writes).toEqual([chat.id]);
  });

  it("both stand: each reading becomes CONTRADICTORY, listed as such, and can still be settled later", async () => {
    const { chat, deck, evidence, claims, history } = pair();
    const out = await settleFigureContradiction(evidence, {
      actor,
      companyId: COMPANY,
      claimIds: [chat.id, deck.id],
      keep: null,
      correlationId,
    });
    expect(out).toEqual({
      outcome: "BOTH_STAND",
      keptClaimId: null,
      revised: 2,
    });
    expect(claims.get(chat.id)?.lifecycleStatus).toBe("CONTRADICTORY");
    expect(claims.get(deck.id)?.lifecycleStatus).toBe("CONTRADICTORY");
    expect(history.get(chat.id)?.[1]?.changeReason).toBe(
      "The company let both figures stand: MRR for October 2026 of USD 120,000, beside USD 110,000.",
    );
    const [listed] = await listFigureContradictions(evidence, actor, COMPANY);
    expect(listed?.status).toBe("BOTH_STAND");

    const later = await settleFigureContradiction(evidence, {
      actor,
      companyId: COMPANY,
      claimIds: [chat.id, deck.id],
      keep: deck.id,
      correlationId,
    });
    expect(later.outcome).toBe("SETTLED");
    expect(claims.get(deck.id)?.lifecycleStatus).toBe("CURRENT");
    expect(claims.get(chat.id)?.lifecycleStatus).toBe("SUPERSEDED");
    expect(history.get(chat.id)).toHaveLength(3);
  });

  it("writes nothing when the readings changed since they were shown", async () => {
    const { chat, deck, evidence, claims, writes } = pair();
    const third = claim("100000");
    claims.set(third.id, third);
    const out = await settleFigureContradiction(evidence, {
      actor,
      companyId: COMPANY,
      claimIds: [chat.id, deck.id],
      keep: chat.id,
      correlationId,
    });
    expect(out.outcome).toBe("CHANGED");
    expect(writes).toEqual([]);
    expect(
      await figureContradictionOf(evidence, actor, COMPANY, [
        chat.id,
        deck.id,
        third.id,
      ]),
    ).not.toBeNull();
  });

  it("another company's founder cannot settle them: not found, nothing written", async () => {
    const { chat, deck, evidence, writes } = pair();
    await expect(
      settleFigureContradiction(evidence, {
        actor: stranger,
        companyId: COMPANY,
        claimIds: [chat.id, deck.id],
        keep: chat.id,
        correlationId,
      }),
    ).rejects.toBeInstanceOf(EvidenceSubjectNotFoundError);
    expect(writes).toEqual([]);
  });
});
