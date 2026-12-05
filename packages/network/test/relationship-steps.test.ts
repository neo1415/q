import { describe, expect, it, vi } from "vitest";

import {
  RelationshipNeedsYouDtoSchema,
  type NotificationDto,
  type RelationshipSummaryDto,
  type ReminderDto,
} from "@capital-q/contracts";

import { readNeedsYou, type NeedsYouReads } from "../src/needs-you/index.js";
import {
  suitabilityPage,
  unicornPipelinePage,
  type PipelineScores,
} from "../src/ranking/index.js";
import {
  needsYouCards,
  nextStepOf,
  rowFacts,
  type RowFacts,
} from "../src/steps/index.js";

/**
 * A relationship's next step, the "Needs you" queue and the pipeline's
 * ranked orders, moved from the web (mobile page loaders, 5 Dec 2026). The
 * web's own tests (relationships-view, deck-review-queue, pipeline-scores)
 * still run through these rules and word them; these check the codes.
 */

const NOW = Date.parse("2026-10-16T10:00:00.000Z");
const id = (n: number) =>
  `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const company = (n: number) =>
  `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const item = (
  n: number,
  fields: Partial<RelationshipSummaryDto> = {},
): RelationshipSummaryDto => ({
  relationshipId: id(n),
  counterpart: { kind: "COMPANY", id: company(n), name: `Co ${String(n)}` },
  state: "CONNECTED",
  stateSince: `2026-10-1${String(n % 10)}T10:00:00.000Z`,
  nextStep: "SCHEDULE_MEETING",
  ...fields,
});

const facts = (fields: Partial<RowFacts> = {}): RowFacts => ({
  unread: 0,
  followUpDue: false,
  nextCallAt: null,
  callsRead: true,
  lastMessageAt: null,
  diligence: null,
  ...fields,
});

describe("nextStepOf", () => {
  it("puts diligence, then money, then an answer, then unread first", () => {
    const row = item(1, { nextStep: "ANSWER_INTEREST" });
    expect(
      nextStepOf(
        row,
        facts({
          unread: 2,
          diligence: {
            openRequests: 1,
            firstOpenTitle: "Deck",
            unopenedShares: 0,
          },
        }),
        "COMPANY",
        NOW,
      ),
    ).toEqual({
      kind: "UPLOAD_SHARE",
      urgent: true,
      openRequests: 1,
      firstOpenTitle: "Deck",
    });
    expect(
      nextStepOf(
        row,
        facts({
          unread: 2,
          commitment: {
            next: "CONFIRM_AMOUNT",
            amount: "10",
            currencyCode: "USD",
          },
        }),
        "INVESTOR",
        NOW,
      ).kind,
    ).toBe("COMMITMENT");
    expect(nextStepOf(row, facts({ unread: 2 }), "INVESTOR", NOW).kind).toBe(
      "ANSWER",
    );
    expect(nextStepOf(item(1), facts({ unread: 2 }), "INVESTOR", NOW)).toEqual({
      kind: "REPLY",
      urgent: true,
      unread: 2,
    });
  });

  it("never offers a call over calls it could not read; a booked call is not urgent", () => {
    expect(
      nextStepOf(item(1), rowFacts(undefined, 0), "INVESTOR", NOW),
    ).toEqual({
      kind: "BOOK_CALL",
      urgent: false,
      connectedSince: item(1).stateSince,
    });
    expect(
      nextStepOf(item(1), facts({ callsRead: false }), "INVESTOR", NOW).kind,
    ).toBe("CALLS_UNREAD");
    expect(
      nextStepOf(
        item(1),
        facts({ nextCallAt: "2026-10-17T10:00:00.000Z" }),
        "INVESTOR",
        NOW,
      ),
    ).toEqual({
      kind: "CALL_BOOKED",
      urgent: false,
      startsAt: "2026-10-17T10:00:00.000Z",
    });
    expect(
      nextStepOf(item(1, { nextStep: "FOLLOW_UP" }), undefined, "COMPANY", NOW),
    ).toEqual({ kind: "FOLLOW_UP", urgent: true, reminderDue: false });
  });
});

const notice = (
  n: number,
  fields: Partial<NotificationDto> = {},
): NotificationDto => ({
  id: `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  kind: "CHAT_MESSAGE",
  title: `Co 1 sent message ${String(n)}`,
  body: null,
  linkPath: `/relationships/company/${company(1)}/messages`,
  read: false,
  createdAt: `2026-10-1${String(n)}T10:00:00.000Z`,
  priority: "NEEDS_YOU",
  ...fields,
});

const later = (relationshipId: string, dueAt: string): ReminderDto => ({
  id: "f0000000-0000-4000-8000-000000000001",
  relationshipId,
  meetingId: null,
  title: "Co 1: Reply",
  note: "Later from Needs you",
  dueAt,
  channel: "IN_APP",
  status: "PENDING",
});

describe("needsYouCards (codes)", () => {
  it("folds notices per relationship and kind, and a step of the same family into them", () => {
    const cards = needsYouCards({
      notices: [notice(1), notice(2)],
      reminders: [],
      items: [item(1)],
      side: "INVESTOR",
      now: NOW,
      steps: [
        {
          item: item(1),
          step: { kind: "REPLY", urgent: true, unread: 2 },
          at: item(1).stateSince,
        },
      ],
    });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      key: `${id(1)}|CHAT_MESSAGE`,
      source: "NOTICE",
      title: "Sent message 2",
      count: 2,
      notice: { kind: "CHAT_MESSAGE" },
    });
  });

  it("keeps a step put off with Later out until it is due, and leads with the deck review", () => {
    const decide = item(1, { nextStep: "DECIDE_NEXT_STEP" });
    const step = {
      item: decide,
      step: nextStepOf(decide, undefined, "COMPANY", NOW),
      at: decide.stateSince,
    };
    expect(
      needsYouCards({
        notices: [],
        reminders: [later(decide.relationshipId, "2026-10-17T09:00:00.000Z")],
        items: [decide],
        side: "COMPANY",
        now: NOW,
        steps: [step],
      }),
    ).toEqual([]);
    const due = needsYouCards({
      notices: [],
      reminders: [later(decide.relationshipId, "2026-10-15T09:00:00.000Z")],
      items: [decide],
      side: "COMPANY",
      now: NOW,
      steps: [step],
      deckReview: { pending: 3, at: new Date(NOW).toISOString() },
    });
    expect(due.map((card) => card.source)).toEqual(["DECK_REVIEW", "STEP"]);
    // The due "Later" folds into the step that is back.
    expect(due[1]?.reminderId).toBe("f0000000-0000-4000-8000-000000000001");
  });
});

function reads(overrides: Partial<NeedsYouReads> = {}): NeedsYouReads {
  return {
    ownRelationships: () =>
      Promise.resolve([
        item(1, { nextStep: "DECIDE_NEXT_STEP" }),
        item(2, { state: "INVESTED", nextStep: "NONE" }),
      ]),
    briefs: () => Promise.resolve([]),
    reminders: () => Promise.resolve([]),
    notices: () => Promise.resolve([]),
    unread: () => Promise.resolve(new Map()),
    commitments: () => Promise.resolve({}),
    relationshipCommitments: () =>
      Promise.resolve({
        current: null,
        history: [],
        detected: [],
        connected: true,
      }),
    deckPending: () => Promise.resolve(0),
    ...overrides,
  };
}

describe("readNeedsYou", () => {
  it("an investor's queue: their steps and an invested amount not recorded", async () => {
    const answer = await readNeedsYou(reads(), {
      side: "INVESTOR",
      now: NOW,
      queue: true,
    });
    expect(RelationshipNeedsYouDtoSchema.parse(answer)).toEqual(answer);
    expect(answer.total).toBe(2);
    expect(answer.counts).toEqual({ CONNECTED: 1, INVESTED: 1 });
    expect(answer.steps.map((entry) => entry.step.kind)).toEqual([
      "DECIDE",
      "NONE",
    ]);
    expect(answer.cards?.map((card) => card.key)).toEqual([
      `${id(2)}|record`,
      `${id(1)}|step`,
    ]);
    expect(answer.unavailable).toBe(false);
  });

  it("only the steps when asked: no notices, commitments or deck read", async () => {
    const notices = vi.fn(() => Promise.resolve([]));
    const relationshipCommitments = vi.fn();
    const deckPending = vi.fn(() => Promise.resolve(2));
    const answer = await readNeedsYou(
      reads({ notices, relationshipCommitments, deckPending }),
      { side: "COMPANY", now: NOW, queue: false },
    );
    expect(answer.cards).toBeNull();
    expect(answer.steps).toHaveLength(2);
    expect(notices).not.toHaveBeenCalled();
    expect(relationshipCommitments).not.toHaveBeenCalled();
    expect(deckPending).not.toHaveBeenCalled();
  });

  it("notices unreadable is said; a commitments read that failed is not 'none recorded'", async () => {
    const answer = await readNeedsYou(
      reads({
        notices: () => Promise.reject(new Error("down")),
        relationshipCommitments: () => Promise.reject(new Error("down")),
        deckPending: () => Promise.resolve(4),
      }),
      { side: "INVESTOR", now: NOW, queue: true },
    );
    expect(answer.unavailable).toBe(true);
    expect(answer.cards?.map((card) => card.source)).toEqual(["STEP"]);
  });

  it("the own list failing is the caller's failure", async () => {
    await expect(
      readNeedsYou(
        reads({ ownRelationships: () => Promise.reject(new Error("404")) }),
        { side: "COMPANY", now: NOW, queue: true },
      ),
    ).rejects.toThrow("404");
  });
});

describe("ranked pipeline pages", () => {
  const rows = [1, 2, 3].map((n) => item(n));
  const page = { items: rows, total: 3, scope: "s", nextCursor: "next" };
  const scores = (
    values: Record<number, Partial<PipelineScores>>,
  ): Record<string, PipelineScores> =>
    Object.fromEntries(
      Object.entries(values).map(([n, value]) => [
        company(Number(n)),
        { suitability: null, investability: null, ...value },
      ]),
    );

  it("Suitability ranks one page and keeps its count and cursor", () => {
    const ranked = suitabilityPage(
      page,
      scores({ 2: { suitability: 80 }, 3: { suitability: 80 } }),
    );
    expect(ranked.items.map((row) => row.relationshipId)).toEqual([
      id(2),
      id(3),
      id(1),
    ]);
    expect(ranked.nextCursor).toBe("next");
    expect(ranked.total).toBe(3);
  });

  it("a Unicorn view pages the ranked whole; not entitled is the first page", () => {
    const cell = (score: number | null) => ({
      unicorn: {
        status:
          score === null
            ? ("INSUFFICIENT_EVIDENCE" as const)
            : ("SCORED" as const),
        score,
      },
    });
    const whole = { ...page, nextCursor: null };
    const first = unicornPipelinePage(
      whole,
      scores({ 1: cell(10), 2: cell(null), 3: cell(70) }),
      "unicorn",
      0,
      2,
    );
    expect(first.items.map((row) => row.relationshipId)).toEqual([
      id(3),
      id(1),
    ]);
    expect(first.next).toBe(2);
    expect(first.totalExact).toBe(true);
    const plain = unicornPipelinePage(
      page,
      scores({ 1: { suitability: 5 } }),
      "unicorn-40",
      0,
      2,
    );
    expect(plain.items).toHaveLength(2);
    expect(plain.next).toBeNull();
    expect(plain.nextCursor).toBeNull();
  });
});
