import { describe, expect, it } from "vitest";

import type {
  CapitalLedgerDto,
  GateqInboxDetailDto,
  GateqInboxDto,
  ReadinessDto,
  RelationshipStatusResponseDto,
} from "@capital-q/contracts";

import {
  readRoomCard,
  type RoomCardReads,
  type RoomCardRequest,
} from "../src/room/public.js";

/**
 * Q room R4, moved from the web's room-actions (mobile phase 3): the card
 * is the page's own read, in the same words and order, and a card the
 * person may not see is absent (null), never an empty card.
 */

const COMPANY = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const FIRM = "33333333-3333-4333-8333-333333333333";
const GATEWAY = "44444444-4444-4444-8444-444444444444";
const APPLICATION = "55555555-5555-4555-8555-555555555555";
const ROUND = "66666666-6666-4666-8666-666666666666";

/**
 * A fixture with only the fields the card reads; the rest of the DTO is
 * not looked at, so it is not built.
 */
function fixture<T>(value: object): T {
  return value as T;
}

const refused = (): Promise<never> =>
  Promise.reject(new Error("this read was not expected"));

/** Every read refuses unless the test gives it. */
function readsWith(given: Partial<RoomCardReads>): RoomCardReads {
  return {
    context: refused,
    readiness: refused,
    assumptions: refused,
    thesis: refused,
    savedCompanyIds: refused,
    fitCompare: refused,
    requestInbox: refused,
    dataRoom: refused,
    documentAccess: refused,
    blueprint: refused,
    discoveredInvestor: refused,
    investorGates: refused,
    investorSlate: refused,
    companyProfile: refused,
    companyDeck: refused,
    relationshipWithCompany: refused,
    relationshipWithInvestor: refused,
    chatThread: refused,
    work: refused,
    capitalLedger: refused,
    gateways: refused,
    gateqInbox: refused,
    gateqInboxItem: refused,
    ...given,
  };
}

const card = (
  object: RoomCardRequest["object"],
  id: string,
  title = "Acme",
): RoomCardRequest => ({ object, id, title });

const founder = () =>
  Promise.resolve({
    kind: "FOUNDER" as const,
    companyId: COMPANY,
    label: "Acme",
  });
const investor = () =>
  Promise.resolve({
    kind: "INVESTOR" as const,
    investorOrganisationId: FIRM,
    label: "Firm",
  });

const readiness = fixture<ReadinessDto>({
  companyId: COMPANY,
  blockers: [{ id: "b1", title: "No deck", why: "Investors ask first" }],
  pillars: [
    { label: "Team", status: "STRONG" },
    { label: "Market", status: "UNKNOWN" },
  ],
  actions: [
    {
      key: "a1",
      title: "Upload",
      state: "OPEN",
      ownerLabel: "You",
      why: "First ask",
    },
    {
      key: "a2",
      title: "Done one",
      state: "DONE",
      ownerLabel: "You",
      why: "x",
    },
  ],
  followUps: [
    {
      questionId: "q1",
      question: "Revenue?",
      answerable: true,
      quickAnswers: ["None", "Some"],
    },
    {
      questionId: "q2",
      question: "Hidden",
      answerable: false,
      quickAnswers: [],
    },
  ],
});

describe("readRoomCard (moved from the web's room-actions)", () => {
  it("READINESS: the founder's own pillars and blockers, in words", async () => {
    const view = await readRoomCard(
      readsWith({ readiness: () => Promise.resolve(readiness) }),
      card("READINESS", COMPANY.toUpperCase()),
    );
    expect(view).toEqual({
      heading: "What could stop your raise",
      lead: null,
      facts: [
        { label: "Team", value: "Strong" },
        { label: "Market", value: "Not shared yet" },
      ],
      items: [{ id: "b1", title: "No deck", meta: "Investors ask first" }],
      more: 0,
      href: null,
      open: "Open readiness",
    });
  });

  it("ACTION_PLAN and FOLLOW_UPS: open steps, answerable questions", async () => {
    const reads = readsWith({ readiness: () => Promise.resolve(readiness) });
    const plan = await readRoomCard(reads, card("ACTION_PLAN", COMPANY));
    expect(plan?.facts).toEqual([
      { label: "To do", value: "1" },
      { label: "Done", value: "1" },
    ]);
    expect(plan?.items).toEqual([
      { id: "a1", title: "Upload", meta: "You · First ask" },
    ]);
    const asks = await readRoomCard(reads, card("FOLLOW_UPS", COMPANY));
    expect(asks?.items).toEqual([
      { id: "q1", title: "Revenue?", meta: "None · Some" },
    ]);
    expect(asks?.open).toBe("Answer on Home");
  });

  it("READINESS for another company is absent, not someone else's card", async () => {
    const view = await readRoomCard(
      readsWith({ readiness: () => Promise.resolve(readiness) }),
      card("READINESS", OTHER),
    );
    expect(view).toBeNull();
  });

  it("founder-only cards are absent for an investor or another company, before any read", async () => {
    for (const object of [
      "INVESTOR_REQUESTS",
      "DOCUMENT_ACCESS",
      "READINESS_BLUEPRINT",
    ] as const) {
      expect(
        await readRoomCard(
          readsWith({ context: founder }),
          card(object, OTHER),
        ),
      ).toBeNull();
      expect(
        await readRoomCard(
          readsWith({ context: investor }),
          card(object, COMPANY),
        ),
      ).toBeNull();
    }
    expect(
      await readRoomCard(
        readsWith({ context: investor }),
        card("CAPITAL_ROUND", ROUND),
      ),
    ).toBeNull();
    expect(
      await readRoomCard(
        readsWith({ context: investor }),
        card("INVESTOR_LOOKS_FOR", FIRM),
      ),
    ).toBeNull();
    expect(
      await readRoomCard(
        readsWith({ context: founder }),
        card("GATEQ_APPLICATION", APPLICATION),
      ),
    ).toBeNull();
  });

  it("READINESS_BLUEPRINT: not on their plan says so; unavailable is absent", async () => {
    const notOnPlan = await readRoomCard(
      readsWith({
        context: founder,
        blueprint: () => Promise.resolve({ kind: "NOT_ON_PLAN" }),
      }),
      card("READINESS_BLUEPRINT", COMPANY),
    );
    expect(notOnPlan?.heading).toBe("Your 3/6/12-month plan");
    expect(notOnPlan?.open).toBe("Open Capital");
    const unavailable = await readRoomCard(
      readsWith({
        context: founder,
        blueprint: () => Promise.resolve({ kind: "UNAVAILABLE" }),
      }),
      card("READINESS_BLUEPRINT", COMPANY),
    );
    expect(unavailable).toBeNull();
  });

  it("GATEQ_APPLICATION: only one listed in the investor's own inbox", async () => {
    const detail = fixture<GateqInboxDetailDto>({
      item: {
        companyName: "Acme",
        oneLiner: "Payments",
        stage: "Seed",
        sector: null,
        country: "KE",
        fit: "STRONG",
        rules: { met: 3, total: 4 },
        daysLeft: -2,
      },
    });
    const listed = fixture<GateqInboxDto>({
      items: [{ applicationId: APPLICATION }],
    });
    const reads = (inbox: GateqInboxDto) =>
      readsWith({
        context: investor,
        gateways: (id) =>
          Promise.resolve(
            fixture<Awaited<ReturnType<RoomCardReads["gateways"]>>>({
              gateways: id === FIRM ? [{ id: GATEWAY, status: "ACTIVE" }] : [],
            }),
          ),
        gateqInbox: () => Promise.resolve(inbox),
        gateqInboxItem: () => Promise.resolve(detail),
      });
    const view = await readRoomCard(
      reads(listed),
      card("GATEQ_APPLICATION", APPLICATION),
    );
    expect(view?.facts).toEqual([
      { label: "Stage", value: "Seed" },
      { label: "Country", value: "KE" },
      { label: "Fit", value: "strong" },
      { label: "Rules met", value: "3 of 4" },
      { label: "Reply", value: "2 days overdue" },
    ]);
    expect(
      await readRoomCard(
        reads(fixture<GateqInboxDto>({ items: [] })),
        card("GATEQ_APPLICATION", APPLICATION),
      ),
    ).toBeNull();
  });

  it("CAPITAL_ROUND: the founder's own round, money as currency and amount", async () => {
    const ledger = fixture<CapitalLedgerDto>({
      rounds: [
        {
          id: ROUND,
          name: "Seed",
          isCurrent: true,
          status: "FIRST_CLOSED",
          target: { amount: "500000", currency: "USD" },
          sums: { raised: "100", confirmed: "50", pledged: "25" },
        },
      ],
    });
    const view = await readRoomCard(
      readsWith({
        context: founder,
        capitalLedger: () => Promise.resolve(ledger),
      }),
      card("CAPITAL_ROUND", ROUND),
    );
    expect(view?.heading).toBe("Seed round");
    expect(view?.facts[0]).toEqual({ label: "Target", value: "USD 500000" });
    expect(view?.facts[4]).toEqual({
      label: "Status",
      value: "first closed",
    });
    expect(
      await readRoomCard(
        readsWith({
          context: founder,
          capitalLedger: () => Promise.resolve(ledger),
        }),
        card("CAPITAL_ROUND", OTHER),
      ),
    ).toBeNull();
  });

  it("CHAT: no relationship is absent; unsent messages are left out", async () => {
    const none = fixture<RelationshipStatusResponseDto>({ relationship: null });
    expect(
      await readRoomCard(
        readsWith({ relationshipWithCompany: () => Promise.resolve(none) }),
        card("CHAT_WITH_COMPANY", COMPANY),
      ),
    ).toBeNull();
  });

  it("a failed read throws (the caller says not available), never an empty card", async () => {
    await expect(
      readRoomCard(readsWith({}), card("COMPANY_PROFILE", COMPANY)),
    ).rejects.toThrow();
  });

  it("Q_DOCUMENT and SOURCES are not cards read here", async () => {
    expect(
      await readRoomCard(readsWith({}), card("Q_DOCUMENT", COMPANY)),
    ).toBeNull();
    expect(
      await readRoomCard(readsWith({}), card("SOURCES", COMPANY)),
    ).toBeNull();
  });

  it("SAVED_COMPARISON with fewer than two saved asks for two, without comparing", async () => {
    const view = await readRoomCard(
      readsWith({ savedCompanyIds: () => Promise.resolve([COMPANY]) }),
      card("SAVED_COMPARISON", FIRM),
    );
    expect(view?.lead).toBe("Save at least two companies to compare them.");
  });

  it("INVESTOR_FIT tolerates the gate read failing (no gates, still the slate)", async () => {
    const view = await readRoomCard(
      readsWith({
        investorSlate: () =>
          Promise.resolve(
            fixture<Awaited<ReturnType<RoomCardReads["investorSlate"]>>>({
              items: [{ investorOrganisationId: FIRM, displayName: "Firm" }],
            }),
          ),
      }),
      card("INVESTOR_FIT", COMPANY),
    );
    expect(view?.items).toEqual([
      { id: FIRM, title: "Firm", meta: "No gate published" },
    ]);
    expect(view?.facts).toEqual([
      { label: "Investors", value: "1" },
      { label: "With a gate", value: "0" },
    ]);
  });
});
