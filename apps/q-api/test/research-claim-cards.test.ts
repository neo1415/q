import { describe, expect, it } from "vitest";

import type { ResearchReading } from "@capital-q/evidence";
import { ActorContextSchema, type ActorContext } from "@capital-q/security";

import type { DocumentClaimCard } from "../src/composition/document-claim-cards.js";
import {
  adoptionOf,
  createResearchClaimCards,
  WEB_CLAIM_CARDS_MAX,
  type KeptReading,
} from "../src/composition/research-claim-cards.js";

/**
 * A8 slice 1, research -> claims: only a figure read from a page Capital Q
 * fetched and recorded as the founder's company evidence is offered for
 * adoption, on the same company.figure.record card. Filing a card writes
 * no claim: the claim exists only once the founder approves that card.
 */

const founder = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const service = ActorContextSchema.parse({
  ...founder,
  actorType: "SYSTEM",
});
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const SOURCE = "f0000000-0000-4000-8000-000000000001";
const EXCERPT = "f3000000-0000-4000-8000-000000000001";
const URL_ = "https://news.example.com/maji-loop-growth";

function reading(overrides: Partial<ResearchReading> = {}): ResearchReading {
  return {
    metric: "MRR",
    value: { kind: "MONEY", amount: "42000", currency: "USD" },
    valuationBasis: null,
    roundName: null,
    asOf: "2026-10-31",
    quote: "monthly recurring revenue reached $42,000 in October",
    uncertainty: {
      approximate: false,
      bound: null,
      secondhand: false,
      estimate: false,
    },
    source: {
      url: URL_,
      domain: "news.example.com",
      publisher: "news.example.com",
      title: "Maji Loop grows",
      publishedOn: "2026-11-03",
      retrievedAt: "2026-11-14T09:00:00.000Z",
      contentHash: "a".repeat(64),
      companyOwnSite: false,
      evidenceSourceId: SOURCE,
      excerptItemId: EXCERPT,
    },
    truthClass: "UNKNOWN",
    evidenceStatus: "NO_EVIDENCE",
    reliabilityClass: "SECONDARY_EXTERNAL",
    reportedBy: "THIRD_PARTY",
    ...overrides,
  };
}

const kept = (n: number, r: ResearchReading = reading()): KeptReading => ({
  itemId: `f4000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  reading: r,
});

function harness(cardInput: Record<string, unknown> | null = { ok: true }) {
  const filed: { actor: ActorContext; card: DocumentClaimCard }[] = [];
  const cards = createResearchClaimCards({
    cardInput: () => Promise.resolve(cardInput),
    propose: (actor, card) => {
      filed.push({ actor, card });
      return Promise.resolve({ conversationId: "conv-1" });
    },
  });
  return { cards, filed };
}

describe("a public-page figure offered for adoption", () => {
  it("carries the page's URL and retrieval date as its provenance, and the kept reading", () => {
    const adoption = adoptionOf(kept(1));
    expect(adoption?.web).toEqual({
      sourceId: SOURCE,
      itemId: EXCERPT,
      url: URL_,
      title: "Maji Loop grows",
      publishedOn: "2026-11-03",
      retrievedAt: "2026-11-14T09:00:00.000Z",
      readingItemId: kept(1).itemId,
    });
    expect(adoption?.figure).toMatchObject({
      metric: "MRR",
      asOf: "2026-10-31",
      said: "monthly recurring revenue reached $42,000 in October",
    });
  });

  it("is never proposed without a fetched page recorded as the company's evidence", async () => {
    const unrecorded = reading({
      source: {
        ...reading().source,
        evidenceSourceId: null,
        excerptItemId: null,
      },
    });
    expect(adoptionOf(kept(1, unrecorded))).toBeNull();
    const { cards, filed } = harness();
    expect(
      await cards.fromReadings(founder, COMPANY, [kept(1, unrecorded)]),
    ).toEqual({ cards: 0 });
    expect(filed).toEqual([]);
  });

  it("is not proposed for a bounded figure or a fundraising figure", () => {
    expect(
      adoptionOf(
        kept(
          1,
          reading({
            uncertainty: { ...reading().uncertainty, bound: "AT_LEAST" },
          }),
        ),
      ),
    ).toBeNull();
    expect(
      adoptionOf(kept(2, reading({ metric: "FUNDING_COMPLETED" }))),
    ).toBeNull();
  });

  it("files one card per reading, keyed by the reading, at most a few per page", async () => {
    const { cards, filed } = harness();
    const many = Array.from({ length: WEB_CLAIM_CARDS_MAX + 2 }, (_, i) =>
      kept(i + 1),
    );
    expect(await cards.fromReadings(founder, COMPANY, many)).toEqual({
      cards: WEB_CLAIM_CARDS_MAX,
    });
    expect(filed.map((f) => f.card.key)).toEqual(
      many.slice(0, WEB_CLAIM_CARDS_MAX).map((k) => `web-claim:${k.itemId}`),
    );
    expect(filed[0]?.card.words).toContain("From a public page:");
    expect(filed[0]?.card.words).toContain("news.example.com");
    expect(filed.every((f) => f.actor === founder)).toBe(true);
  });

  it("files nothing for a service actor, or when the card does not fit the action", async () => {
    const forService = harness();
    expect(
      await forService.cards.fromReadings(service, COMPANY, [kept(1)]),
    ).toEqual({ cards: 0 });
    expect(forService.filed).toEqual([]);
    const refused = harness(null);
    expect(
      await refused.cards.fromReadings(founder, COMPANY, [kept(1)]),
    ).toEqual({ cards: 0 });
    expect(refused.filed).toEqual([]);
  });
});
