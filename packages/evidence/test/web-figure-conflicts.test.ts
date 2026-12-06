import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ActorContextSchema } from "@capital-q/security";

import {
  recordWebFigure,
  StatedFigureSchema,
  type Claim,
  type EvidenceItem,
  type EvidenceSource,
  type WebFigureEvidence,
  type WebFigureSource,
} from "../src/index.js";

/**
 * A8, research -> claims (slice 1): an adopted public-page figure never
 * overwrites what the company already holds. A different figure for the
 * same metric and date stays CURRENT and is linked CONTRADICTS; approving
 * the same card again records nothing new.
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const SOURCE = "f0000000-0000-4000-8000-000000000001";
const ITEM = "f3000000-0000-4000-8000-000000000001";
const EXISTING = "c1000000-0000-4000-8000-000000000001";
const URL_ = "https://news.example.com/maji-loop-growth";
const SAID = "monthly recurring revenue reached $42,000 in October";

const figure = StatedFigureSchema.parse({
  metric: "MRR",
  value: { kind: "MONEY", amount: "42000", currency: "USD" },
  asOf: "2026-10-31",
  said: SAID,
});
const web: WebFigureSource = {
  sourceId: SOURCE,
  itemId: ITEM,
  url: URL_,
  title: "Maji Loop grows",
  publishedOn: "2026-11-03",
  retrievedAt: "2026-11-14T09:00:00.000Z",
};

function claim(amount: string): Claim {
  return {
    id: EXISTING,
    claimKey: "financial.mrr",
    lifecycleStatus: "CURRENT",
    validFrom: "2026-10-31T00:00:00.000Z",
    structuredValue: {
      kind: "MONEY",
      amount,
      currency: "USD",
      asOf: "2026-10-31",
    },
  } as unknown as Claim;
}

function fake(existing: readonly Claim[]) {
  const calls: { readonly method: string; readonly input: unknown }[] = [];
  const evidence: WebFigureEvidence = {
    getEvidenceSource: () =>
      Promise.resolve({
        id: SOURCE,
        sourceType: "PUBLIC_WEB",
        subjectType: "COMPANY",
        subjectId: COMPANY,
        sourceUrl: URL_,
        title: "Maji Loop grows",
        retrievedAt: "2026-11-14T09:00:00.000Z",
        publishedAt: "2026-11-03T00:00:00.000Z",
        metadata: {},
      } as unknown as EvidenceSource),
    getEvidenceItem: () =>
      Promise.resolve({
        id: ITEM,
        sourceId: SOURCE,
        summary: `Lagos startup Maji Loop says its ${SAID}.`,
        structuredValue: { extracted: true },
      } as unknown as EvidenceItem),
    listClaims: () => Promise.resolve([...existing]),
    registerEvidenceSource: (command) => {
      calls.push({ method: "source", input: command.input });
      return Promise.resolve({ id: randomUUID() } as never);
    },
    createClaim: (command) => {
      calls.push({ method: "claim", input: command.input });
      return Promise.resolve({ id: randomUUID() } as never);
    },
    createEvidenceItem: (command) => {
      calls.push({ method: "item", input: command.input });
      return Promise.resolve({
        id: "e2000000-0000-4000-8000-000000000001",
      } as never);
    },
    linkClaimEvidence: (command) => {
      calls.push({ method: "link", input: command.input });
      return Promise.resolve({} as never);
    },
  };
  return { evidence, calls };
}

const confirm = (evidence: WebFigureEvidence) =>
  recordWebFigure(evidence, {
    actor,
    companyId: COMPANY,
    figure,
    web,
    correlationId: "cor_test",
  });

describe("an adopted public-page figure beside what is already recorded", () => {
  it("keeps a different figure for the same date and links them CONTRADICTS, never overwriting", async () => {
    const { evidence, calls } = fake([claim("40000")]);
    const out = await confirm(evidence);
    expect(out).toMatchObject({ outcome: "RECORDED", conflicts: 1 });
    // A new claim beside the old one; the old one is not revised.
    expect(calls.filter((c) => c.method === "claim")).toHaveLength(1);
    expect(calls.find((c) => c.method === "claim")?.input).toMatchObject({
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      lifecycleStatus: "CURRENT",
    });
    expect(
      calls
        .filter((c) => c.method === "link")
        .map((c) => c.input)
        .find(
          (input) =>
            (input as { relationship: string }).relationship === "CONTRADICTS",
        ),
    ).toMatchObject({
      claimId: EXISTING,
      evidenceItemId: "e2000000-0000-4000-8000-000000000001",
      relationship: "CONTRADICTS",
    });
    expect(JSON.stringify(calls)).not.toMatch(/SUPERSEDED|VERIFIED/u);
  });

  it("re-approving the same figure records nothing new", async () => {
    const { evidence, calls } = fake([claim("42000")]);
    const out = await confirm(evidence);
    expect(out).toEqual({
      outcome: "ALREADY_RECORDED",
      claimId: EXISTING,
      conflicts: 0,
    });
    expect(calls).toEqual([]);
  });
});
