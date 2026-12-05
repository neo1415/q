import { describe, expect, it, vi } from "vitest";

import {
  RelationshipBriefSchema,
  RelationshipDigestListSchema,
  type RelationshipBrief,
  type RelationshipSummaryDto,
  type ReminderDto,
} from "@capital-q/contracts";

import {
  digestFacts,
  readRelationshipDigests,
  stepDigest,
  type RelationshipDigestReads,
} from "../src/digests/index.js";

/**
 * Relationship digests, moved from the web's relationship-data.ts
 * (2026-12-04). The digestFacts cases are the web's
 * relationship-brief-lines tests, assertions unchanged.
 */

const REL_A = "88888888-0000-4000-8000-0000000000b1";
const REL_B = "88888888-0000-4000-8000-0000000000b2";
const NOT_THEIRS = "88888888-0000-4000-8000-0000000000b9";
const COMPANY = "88888888-0000-4000-8000-0000000000c1";
const INVESTOR = "88888888-0000-4000-8000-0000000000c2";
const NOW = Date.parse("2026-10-09T23:30:00.000Z");

/** R1: the TensorGate shape (hosted 2026-10-09). */
function brief(overrides: Partial<RelationshipBrief> = {}): RelationshipBrief {
  return RelationshipBriefSchema.parse({
    relationshipId: REL_A,
    yourSide: "INVESTOR",
    counterparty: { kind: "COMPANY", id: COMPANY, name: "Tensorgate" },
    generatedAt: "2026-10-09T23:30:00.000Z",
    state: null,
    messages: {
      count: 12,
      latest: {
        status: "OK",
        message: {
          from: "YOU",
          senderName: "Marcus",
          kind: "TEXT",
          delivery: "SENT",
          viaQ: true,
          sentAt: "2026-10-09T15:33:39.798Z",
        },
        fromThem: null,
      },
    },
    meetings: {
      status: "OK",
      items: [
        {
          id: "88888888-0000-4000-8000-0000000000d1",
          status: "SCHEDULED",
          startsAt: "2026-10-08T15:00:00.000Z",
          endsAt: "2026-10-08T15:30:00.000Z",
          timing: "PAST",
          organisedByYou: true,
        },
      ],
      nextScheduled: null,
    },
    pendingDecisions: { items: [], complete: true },
    obligations: { status: "OK", openRequests: [], answeredCount: 0 },
    documents: { status: "OK", items: [] },
    sourceVersions: {
      projector: "relationship-state.v2",
      historySequence: 21,
      brief: "relationship-brief.v1",
    },
    ...overrides,
  });
}

describe("list cards from the brief (R1 batching)", () => {
  it("TensorGate's card: the whole count and the latest preview", () => {
    const facts = digestFacts(brief(), false);
    expect(facts.messages).toMatchObject({ count: 12, last: { mine: true } });
    expect(facts.callsRead).toBe(true);
  });

  it("an unread chat or schedule is unknown on the card", () => {
    const facts = digestFacts(
      brief({
        messages: {
          count: 12,
          latest: { status: "UNAVAILABLE", reason: "READ_FAILED" },
        },
        meetings: { status: "UNAVAILABLE", reason: "READ_FAILED" },
      }),
      false,
    );
    expect(facts.messages).toBeNull();
    expect(facts.callsRead).toBe(false);
  });

  it("a missing brief is unknown, never empty", () => {
    expect(digestFacts(undefined, true)).toEqual({
      messages: null,
      nextCall: null,
      callsRead: false,
      diligence: null,
    });
  });
});

const reminder = (
  relationshipId: string,
  status: ReminderDto["status"],
  dueAt: string,
  title = "Follow up",
): ReminderDto => ({
  id: "88888888-0000-4000-8000-0000000000e1",
  relationshipId,
  meetingId: null,
  title,
  note: null,
  dueAt,
  channel: "IN_APP",
  status,
});

describe("stepDigest: reminders", () => {
  it("the next pending reminder is the earliest; one past due is a follow-up", () => {
    const step = stepDigest(
      { relationshipId: REL_A, state: "CONNECTED" },
      brief(),
      [
        reminder(REL_A, "PENDING", "2026-10-20T09:00:00.000Z", "Later"),
        reminder(REL_A, "PENDING", "2026-10-09T09:00:00.000Z", "Due"),
        reminder(REL_B, "DELIVERED", "2026-10-01T09:00:00.000Z"),
      ],
      NOW,
    );
    expect(step.nextReminder).toEqual({
      title: "Due",
      dueAt: "2026-10-09T09:00:00.000Z",
    });
    expect(step.followUpDue).toBe(true);
  });

  it("another relationship's reminders are not this card's", () => {
    const step = stepDigest(
      { relationshipId: REL_A, state: "CONNECTED" },
      undefined,
      [reminder(REL_B, "DELIVERED", "2026-10-01T09:00:00.000Z")],
      NOW,
    );
    expect(step.nextReminder).toBeNull();
    expect(step.followUpDue).toBe(false);
  });
});

const row = (
  relationshipId: string,
  counterpart: { kind: "COMPANY" | "INVESTOR_ORGANISATION"; id: string },
): RelationshipSummaryDto =>
  ({
    relationshipId,
    state: "CONNECTED",
    counterpart,
  }) as unknown as RelationshipSummaryDto;

function reads(
  overrides: Partial<RelationshipDigestReads> = {},
): RelationshipDigestReads & {
  readonly briefs: ReturnType<typeof vi.fn>;
} {
  return {
    ownRelationships: () =>
      Promise.resolve([
        row(REL_B, { kind: "INVESTOR_ORGANISATION", id: INVESTOR }),
        row(REL_A, { kind: "COMPANY", id: COMPANY }),
      ]),
    briefs: vi.fn(() => Promise.resolve([brief()])),
    reminders: () => Promise.resolve([]),
    unread: () => Promise.resolve(new Map()),
    commitments: () => Promise.resolve({}),
    companyPreview: () =>
      Promise.resolve({
        shortDescription: "Inference chips",
        websiteUrl: "https://tensorgate.example",
        currentStageCode: "seed",
        headquartersCountry: "GB",
      }),
    discoveredInvestor: () =>
      Promise.resolve({
        photoUrl: "https://cdn.example/logo.png",
        publicDescription: "Seed fund",
        websiteUrl: null,
        investorType: "VC_FUND",
        hqCountry: "NG",
      }),
    ...overrides,
  } as RelationshipDigestReads & { readonly briefs: ReturnType<typeof vi.fn> };
}

describe("readRelationshipDigests", () => {
  it("reads only rows of their own list, in its order, briefs in one call", async () => {
    const source = reads();
    const items = await readRelationshipDigests(source, {
      side: "COMPANY",
      relationshipIds: [REL_A, NOT_THEIRS, REL_B],
      now: NOW,
    });
    expect(items.map((item) => item.relationshipId)).toEqual([REL_B, REL_A]);
    expect(source.briefs).toHaveBeenCalledTimes(1);
    expect(source.briefs).toHaveBeenCalledWith([REL_B, REL_A]);
    expect(RelationshipDigestListSchema.parse({ items }).items).toHaveLength(2);
    expect(items[1]?.counterpart).toEqual({
      kind: "COMPANY",
      about: "Inference chips",
      websiteUrl: "https://tensorgate.example",
      stageCode: "seed",
      countryCode: "GB",
    });
    expect(items[0]?.counterpart).toMatchObject({
      kind: "INVESTOR",
      photoUrl: "https://cdn.example/logo.png",
      investorType: "VC_FUND",
    });
  });

  it("an investor's side reads no investor through Discover", async () => {
    const discoveredInvestor = vi.fn();
    const items = await readRelationshipDigests(reads({ discoveredInvestor }), {
      side: "INVESTOR",
      relationshipIds: [REL_B],
      now: NOW,
    });
    expect(items[0]?.counterpart).toBeNull();
    expect(discoveredInvestor).not.toHaveBeenCalled();
  });

  it("a part that fails is unknown for that part only", async () => {
    const items = await readRelationshipDigests(
      reads({
        briefs: () => Promise.reject(new Error("down")),
        reminders: () => Promise.reject(new Error("down")),
        companyPreview: () => Promise.reject(new Error("not visible")),
        unread: () => Promise.reject(new Error("down")),
        commitments: () => Promise.reject(new Error("down")),
      }),
      { side: "INVESTOR", relationshipIds: [REL_A], now: NOW },
    );
    expect(items).toEqual([
      {
        relationshipId: REL_A,
        counterpart: null,
        messages: null,
        nextCall: null,
        callsRead: false,
        diligence: null,
        nextReminder: null,
        followUpDue: false,
        nextStep: { kind: "NONE", urgent: false },
      },
    ]);
  });

  it("decides each row's next step as the list does: money, then unread", async () => {
    const items = await readRelationshipDigests(
      reads({
        unread: () => Promise.resolve(new Map([[REL_A, 2]])),
        commitments: () =>
          Promise.resolve({
            [REL_B]: { next: "MARK_SENT", amount: "1000", currencyCode: "USD" },
          }),
      }),
      { side: "INVESTOR", relationshipIds: [REL_A, REL_B], now: NOW },
    );
    expect(items.map((item) => item.nextStep)).toEqual([
      {
        kind: "COMMITMENT",
        urgent: true,
        next: "MARK_SENT",
        amount: "1000",
        currencyCode: "USD",
      },
      { kind: "REPLY", urgent: true, unread: 2 },
    ]);
  });

  it("ids none of which are theirs read nothing else", async () => {
    const source = reads();
    expect(
      await readRelationshipDigests(source, {
        side: "INVESTOR",
        relationshipIds: [NOT_THEIRS],
        now: NOW,
      }),
    ).toEqual([]);
    expect(source.briefs).not.toHaveBeenCalled();
  });

  it("their own list failing is the caller's failure", async () => {
    await expect(
      readRelationshipDigests(
        reads({ ownRelationships: () => Promise.reject(new Error("401")) }),
        { side: "INVESTOR", relationshipIds: [REL_A], now: NOW },
      ),
    ).rejects.toThrow("401");
  });
});
