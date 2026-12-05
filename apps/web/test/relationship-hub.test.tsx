// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

// Server pages stream several blocks; a loaded CI runner needs longer than
// the 10s default to settle them. The assertions stay exactly the same.
vi.setConfig({ testTimeout: 30_000 });

// Loaded up front: the queue's composition (mocked API below) imports them
// lazily, and a cold load would outlast the settle wait.
import "@capital-q/network/needs-you";
import "@capital-q/q-core/arrival";

import {
  HubNavigation,
  HubRelated,
} from "@/features/relationships/hub-navigation";
import {
  hubViewOf,
  pipelineLayoutOf,
  pipelineListHref,
} from "@/features/relationships/hub-view";
import {
  controlOf,
  manifestControls,
  resetControls,
} from "@/features/q/control/registry";
import { performOnControl } from "@/features/q/control/perform";
import { noteRoute, resetRouteState } from "@/features/q/control/route-state";
import { currentManifest } from "@/features/q/manifest";

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  session: vi.fn(),
  results: vi.fn(),
  relationships: vi.fn(),
  digests: vi.fn(),
  notices: vi.fn(),
  reminders: vi.fn(),
  commitments: vi.fn(),
  usage: vi.fn(),
  pipeline: vi.fn(),
  views: vi.fn(),
  deck: vi.fn(),
  /** The commitments waiting on this side, by relationship id. */
  facts: vi.fn(),
  remind: vi.fn(),
  read: vi.fn(),
  dismiss: vi.fn(),
  state: vi.fn(),
}));
vi.mock("@/features/schedule/schedule-actions", () => ({
  createReminderAction: mocks.remind,
  markNoticesReadAction: mocks.read,
  dismissReminderAction: mocks.dismiss,
}));
vi.mock("@/features/relationships/commitment-actions", () => ({
  stateCommitmentAction: mocks.state,
}));
vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/q/context", () => ({
  resolveOwnContext: mocks.context,
  apiSession: mocks.session,
  qApiSession: mocks.session,
}));
vi.mock("@/features/relationships/relationship-data", () => ({
  ownRelationships: mocks.relationships,
  relationshipDigests: mocks.digests,
  unreadByRelationship: vi.fn().mockResolvedValue(new Map()),
  ownCommitmentFacts: vi.fn().mockResolvedValue({}),
}));
vi.mock("@capital-q/api-client", async (load) => ({
  ...(await load<typeof import("@capital-q/api-client")>()),
  getResults: mocks.results,
  listNotifications: mocks.notices,
  listReminders: mocks.reminders,
  getChatUnread: vi.fn().mockResolvedValue({ items: [] }),
  getRelationshipCommitments: mocks.commitments,
  // The investor overview's period block also waits on usage; unmocked it
  // was a real fetch to test.invalid, whose timing decided whether the
  // block had landed before the assertions (CI run 39610577213).
  getMyUsage: mocks.usage,
  // The Pipeline's export scope and saved views, and a founder's deck
  // review: unmocked, each was a real fetch to test.invalid, and a slow one
  // left the list loading at assertion time (CI run 39626760368).
  queryRelationshipPipeline: mocks.pipeline,
  listRelationshipViews: mocks.views,
  getCompanyDeck: mocks.deck,
  // Mobile loaders (5 Dec 2026): the queue is the API's composition. Here
  // it is the real one (@capital-q/network/needs-you) over the reads the
  // test feeds, so the page's words are checked against the shared rules.
  getRelationshipNeedsYou: vi.fn(
    async (
      _session: unknown,
      query: { companyId?: string; parts?: "all" | "steps" },
    ) => {
      const { readNeedsYou } = await import("@capital-q/network/needs-you");
      const { pendingDeckSections } = await import("@capital-q/q-core/arrival");
      const contracts = await import("@capital-q/contracts");
      return readNeedsYou(
        {
          ownRelationships: async () =>
            contracts.RelationshipSummaryDtoSchema.array().parse(
              await mocks.relationships(),
            ),
          notices: async () =>
            contracts.NotificationListSchema.pick({ items: true }).parse(
              await mocks.notices(),
            ).items,
          reminders: async () =>
            contracts.ReminderListSchema.parse(await mocks.reminders()).items,
          briefs: () => Promise.resolve([]),
          unread: () => Promise.resolve(new Map()),
          commitments: async () =>
            z
              .record(
                z.string(),
                z.object({
                  next: contracts.CommitmentNextStepSchema,
                  amount: z.string(),
                  currencyCode: z.string(),
                }),
              )
              .parse(await mocks.facts()),
          relationshipCommitments: async (id: string) =>
            contracts.RelationshipCommitmentsDtoSchema.parse(
              await mocks.commitments(null, id),
            ),
          deckPending: async () =>
            pendingDeckSections(
              contracts.CompanyDeckViewSchema.parse(await mocks.deck()),
            ),
        },
        {
          side: query.companyId === undefined ? "INVESTOR" : "COMPANY",
          // The API's own clock, fixed here: before every fixture's
          // "later" and after every notice.
          now: Date.parse("2026-10-20T10:00:00.000Z"),
          queue: query.parts !== "steps",
        },
      );
    },
  ),
}));
vi.mock("@/features/results/results-dashboard", () => ({
  ResultsDashboard: ({
    results,
  }: {
    readonly results: { readonly organisationName: string };
  }) => <div>{results.organisationName}</div>,
}));
const { default: RelationshipsPage } =
  await import("../app/(app)/relationships/page");

afterEach(() => {
  cleanup();
  resetControls();
  resetRouteState();
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({
    baseUrl: "https://test.invalid",
    accessToken: "fixture",
  });
  mocks.context.mockResolvedValue({
    kind: "INVESTOR",
    investorOrganisationId: "a0000000-0000-4000-8000-000000000001",
    label: "Fund",
  });
  mocks.relationships.mockResolvedValue([]);
  mocks.notices.mockResolvedValue({ items: [] });
  mocks.reminders.mockResolvedValue({ items: [] });
  mocks.facts.mockResolvedValue({});
  mocks.usage.mockResolvedValue(null);
  mocks.pipeline.mockRejectedValue(new Error("Unavailable"));
  mocks.views.mockRejectedValue(new Error("Unavailable"));
  mocks.deck.mockRejectedValue(new Error("Unavailable"));
  mocks.remind.mockResolvedValue({ ok: true, value: {} });
  mocks.read.mockResolvedValue({ ok: true, value: null });
  mocks.dismiss.mockResolvedValue({ ok: true, value: null });
  mocks.state.mockResolvedValue({ ok: true, value: {} });
  window.localStorage.clear();
});

/**
 * Renders a page and lets its streamed blocks land (instant tabs
 * 2026-10-18: each Overview block and the list stream into their own
 * boundary under the header, which is sent first).
 */
async function show(page: ReactNode) {
  await act(async () => {
    render(page);
    // Streamed blocks resolve over a few turns of the event loop, more on
    // a loaded CI runner than locally: wait until no loading shape is left
    // (bounded, so a block that never resolves still fails its assertion).
    // No loading shape is not enough on its own: a block whose async parent
    // has not rendered yet shows neither its fallback nor its content (CI
    // 2026-10-20, run 39517154517: asserted after ~50 ms on a busy runner).
    // So the page must also stop changing for three turns in a row.
    let last = "";
    let still = 0;
    for (let turn = 0; turn < 600; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve, turn < 5 ? 0 : 10));
      const now = document.body.innerHTML;
      still = now === last ? still + 1 : 0;
      last = now;
      if (
        turn >= 4 &&
        still >= 3 &&
        document.querySelector("[data-loading-rows]") === null
      )
        break;
    }
  });
}

async function overview() {
  await show(
    await RelationshipsPage({
      searchParams: Promise.resolve({ view: "overview" }),
    }),
  );
}

/**
 * Needs you is open from the start now (design 2026-10-20, "Morning
 * brief"); the old fold is gone, so there is nothing to open.
 */
function openNeedsYou() {
  expect(screen.queryByRole("button", { name: /^Needs you/u })).toBeNull();
}

describe("Hub foundation", () => {
  it("opens the Overview by default and keeps old record-list links on the Pipeline", () => {
    // Owner 2026-10-16: a bare /relationships (the sidebar's CRM) opens the
    // Overview, as /crm does; unknown views fail to it too.
    expect(hubViewOf(undefined)).toBe("overview");
    expect(hubViewOf("invalid")).toBe("overview");
    expect(hubViewOf("relationships")).toBe("pipeline");
    expect(hubViewOf("pipeline")).toBe("pipeline");
    expect(hubViewOf("overview")).toBe("overview");
    expect(hubViewOf("capital")).toBe("capital");
    expect(pipelineLayoutOf(undefined)).toBe("list");
    expect(pipelineLayoutOf("table")).toBe("table");
    expect(pipelineLayoutOf("board")).toBe("board");
    expect(pipelineLayoutOf("x")).toBe("list");
    expect(
      pipelineListHref({ view: "relationships", q: "kivu", cursor: "drop" }),
    ).toBe("/relationships?view=pipeline&layout=list&q=kivu");
    expect(pipelineListHref({ view: "pipeline" })).toBeNull();
  });
  it("offers investor inbox without founder-only application links", () => {
    render(
      <>
        <HubRelated side="INVESTOR" />
        <HubNavigation view="overview" />
      </>,
    );
    expect(
      screen
        .getByRole("link", { name: "Investment inbox" })
        .getAttribute("href"),
    ).toBe("/gateq?tab=inbox");
    // Capital is the CRM's own tab now (owner 2026-10-16), not a link out.
    expect(
      screen.getByRole("link", { name: "Capital" }).getAttribute("href"),
    ).toBe("/relationships?view=capital");
    expect(screen.queryByRole("link", { name: "My applications" })).toBeNull();
    expect(
      manifestControls().find((entry) => entry.id === "tab.overview")?.state,
    ).toBe("SELECTED");
    expect(currentManifest()?.filters).toMatchObject({ view: "overview" });
  });
  it("offers founder applications without investor inbox or sidebar repeats", () => {
    render(
      <>
        <HubRelated side="COMPANY" />
        <HubNavigation view="pipeline" />
      </>,
    );
    expect(
      screen
        .getByRole("link", { name: "My applications" })
        .getAttribute("href"),
    ).toBe("/gateq?tab=applications");
    // Q Work and Discover are sidebar entries: not repeated here. Capital
    // is one of the CRM's own tabs (owner 2026-10-16), exactly once.
    for (const name of ["Q Work", "Discover"])
      expect(screen.queryByRole("link", { name })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Capital" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Investment inbox" })).toBeNull();
    // Q's old id stays stable: it names the Pipeline tab now.
    for (const id of ["tab.pipeline", "tab.relationships"])
      expect(manifestControls().find((entry) => entry.id === id)?.state).toBe(
        "SELECTED",
      );
  });
  it("registers only rendered role destinations and confirms already selected tab", async () => {
    render(<HubNavigation view="overview" side="COMPANY" />);
    expect(
      manifestControls().some((entry) => entry.id === "button.hub-gateq"),
    ).toBe(true);
    noteRoute("/relationships?view=overview");
    const entry = controlOf("tab.overview");
    expect(entry).toBeDefined();
    if (entry === undefined) throw new Error("Missing overview control");
    expect(
      await performOnControl(entry, {
        kind: "UI_ACT",
        actId: "uia_huboverview01",
        act: "SELECT_TAB",
        target: "tab.overview",
      }),
    ).toBe("DONE");
  });
  it("confirms a tab switch only after the actual route and selected state settle", async () => {
    const page = render(
      <>
        <HubRelated side="INVESTOR" />
        <HubNavigation view="overview" />
      </>,
    );
    noteRoute("/relationships?view=overview");
    const link = screen.getByRole("link", { name: "Pipeline" });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      page.rerender(
        <>
          <HubRelated side="INVESTOR" />
          <HubNavigation view="pipeline" />
        </>,
      );
      noteRoute("/relationships?view=pipeline");
    });
    const entry = controlOf("tab.relationships");
    if (entry === undefined) throw new Error("Missing relationships control");
    let receipt: string | undefined;
    await act(async () => {
      receipt = await performOnControl(entry, {
        kind: "UI_ACT",
        actId: "uia_hubrecords01",
        act: "SELECT_TAB",
        target: "tab.relationships",
      });
    });
    expect(receipt).toBe("DONE");
    expect(
      screen
        .getByRole("link", { name: "Pipeline" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });
  it("renders authorized investor overview and never loads hidden board data", async () => {
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Authorized fund",
      pipelineFit: [],
    });
    await overview();
    expect(
      screen.getByRole("heading", { name: "Investment Hub" }),
    ).toBeDefined();
    expect(screen.getByText("Authorized fund")).toBeDefined();
    // The queue reads the person's own list to name its rows; the list's
    // per-row reads (digests) stay the Relationships tab's.
    expect(mocks.digests).not.toHaveBeenCalled();
    expect(mocks.results).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "fixture" }),
      { range: "30d" },
    );
  });
  it("exposes only authorized loaded counterpart IDs to Q", async () => {
    const companyId = "c0000000-0000-4000-8000-000000000001";
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [{ companyId, companyName: "Company", state: "CONNECTED" }],
    });
    await overview();
    await waitFor(
      () =>
        expect(
          currentManifest()?.sections.find(
            (section) => section.id === "hub-overview",
          )?.refs,
        ).toEqual([{ kind: "COMPANY", id: companyId }]),
      { timeout: 15_000 },
    );
    expect(
      manifestControls().some((entry) => entry.id === "list.relationships"),
    ).toBe(false);
  });
  it("renders the founder perspective from its own authorized read", async () => {
    mocks.context.mockResolvedValue({
      kind: "FOUNDER",
      companyId: "c0000000-0000-4000-8000-000000000001",
      label: "Company",
    });
    mocks.results.mockResolvedValue({
      side: "FOUNDER",
      organisationName: "Founder company",
      pipeline: { rows: [], byState: [] },
    });
    await overview();
    expect(
      screen.getByRole("heading", { name: "Fundraising Hub" }),
    ).toBeDefined();
    expect(screen.getByText("Founder company")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Investment inbox" })).toBeNull();
  });
  it("does not expose a conflicting role projection", async () => {
    mocks.results.mockResolvedValue({
      side: "FOUNDER",
      organisationName: "Private company",
      pipeline: { rows: [], byState: [] },
    });
    await overview();
    expect(screen.getByText("The period report couldn't load")).toBeDefined();
    expect(screen.queryByText("Private company")).toBeNull();
  });
  it("shows recoverable failure rather than fabricated zero counts", async () => {
    mocks.results.mockRejectedValue(new Error("Unavailable"));
    await overview();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe("/relationships?view=overview");
  });
  it("shows setup for confirmed absent context without querying scoped data", async () => {
    mocks.context.mockResolvedValue({ kind: "NONE" });
    await overview();
    expect(
      screen.getByRole("link", { name: "Set up" }).getAttribute("href"),
    ).toBe("/welcome");
    expect(mocks.results).not.toHaveBeenCalled();
  });
  it("keeps unavailable context distinct from absent organisation", async () => {
    mocks.context.mockResolvedValue({ kind: "NONE", unavailable: true });
    await overview();
    expect(screen.getByText("The period report couldn't load")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Set up" })).toBeNull();
  });
});

describe("the Overview's Needs you queue (research 2026-10-15 §3.3)", () => {
  const companyId = "c0000000-0000-4000-8000-000000000009";
  const relationship = {
    relationshipId: "d0000000-0000-4000-8000-000000000009",
    counterpart: { kind: "COMPANY" as const, id: companyId, name: "Kivu" },
    state: "CONNECTED" as const,
    stateSince: "2026-10-10T10:00:00.000Z",
    nextStep: "SCHEDULE_MEETING" as const,
  };
  const notice = (n: number) => ({
    id: `e0000000-0000-4000-8000-00000000000${String(n)}`,
    kind: "CHAT_MESSAGE" as const,
    title: `Kivu sent message ${String(n)}`,
    body: null,
    linkPath: `/relationships/company/${companyId}/messages`,
    read: false,
    createdAt: `2026-10-1${String(n)}T10:00:00.000Z`,
    priority: "NEEDS_YOU" as const,
  });
  beforeEach(() => {
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [],
    });
  });

  it("leads with what needs the person, folded per relationship, before the period", async () => {
    mocks.relationships.mockResolvedValue([relationship]);
    mocks.notices.mockResolvedValue({ items: [notice(1), notice(2)] });
    await overview();
    openNeedsYou();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    const rows = within(queue).getAllByRole("listitem");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("Kivu");
    expect(rows[0]?.textContent).toContain("2 updates");
    expect(
      within(queue).getByRole("link", { name: "Reply" }).getAttribute("href"),
    ).toBe(`/relationships/company/${companyId}/messages`);
    // The queue comes before the period's figures in reading order.
    const period = await screen.findByText("Fund");
    expect(
      queue.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("lists the Pipeline's own steps and Capital's money steps too (live check 2026-10-16)", async () => {
    const decide = {
      ...relationship,
      relationshipId: "d0000000-0000-4000-8000-000000000010",
      counterpart: { ...relationship.counterpart, name: "Ajopot" },
      nextStep: "DECIDE_NEXT_STEP" as const,
    };
    const money = {
      ...relationship,
      relationshipId: "d0000000-0000-4000-8000-000000000011",
      counterpart: { ...relationship.counterpart, name: "Ledgerfold" },
    };
    mocks.relationships.mockResolvedValue([decide, money]);
    mocks.facts.mockResolvedValue({
      [money.relationshipId]: {
        next: "MARK_SENT",
        amount: "250000",
        currencyCode: "USD",
      },
    });
    await overview();
    openNeedsYou();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    expect(within(queue).getAllByRole("listitem")).toHaveLength(2);
    expect(within(queue).getByText("Ajopot")).toBeDefined();
    expect(
      within(queue)
        .getByRole("link", { name: "Mark as sent" })
        .getAttribute("href"),
    ).toBe("/relationships?view=capital#commitments");
    expect(within(queue).getByText("Commitment USD 250,000")).toBeDefined();
    // A step leaves when it is done: no dismiss on it.
    expect(
      within(queue).queryByRole("button", { name: /Dismiss/u }),
    ).toBeNull();
    expect(screen.queryByText(/Nothing needs you right now\./u)).toBeNull();
  });

  it("says nothing needs them, not a blank area", async () => {
    await overview();
    openNeedsYou();
    expect(screen.getByText(/Nothing needs you right now\./u)).toBeDefined();
  });

  it("is partial, never 'nothing', when the notices cannot be read", async () => {
    mocks.notices.mockRejectedValue(new Error("down"));
    await overview();
    openNeedsYou();
    expect(
      screen.getByText(/What needs you couldn't be read just now/u),
    ).toBeDefined();
    expect(screen.queryByText(/Nothing needs you right now\./u)).toBeNull();
  });

  it("keeps the queue when only the period report fails", async () => {
    mocks.relationships.mockResolvedValue([relationship]);
    mocks.notices.mockResolvedValue({ items: [notice(1)] });
    mocks.results.mockRejectedValue(new Error("down"));
    await overview();
    openNeedsYou();
    expect(screen.getByRole("region", { name: /Needs you/u })).toBeDefined();
    expect(screen.getByText("The period report couldn't load")).toBeDefined();
  });

  it("caps the queue at five rows and opens the rest on request", async () => {
    const many = Array.from({ length: 7 }, (_, n) => ({
      ...notice(n),
      id: `e0000000-0000-4000-8000-0000000000${String(10 + n)}`,
      kind: "Q_WORK" as const,
      title: `Review plan ${String(n)}`,
      linkPath: null,
    }));
    mocks.notices.mockResolvedValue({ items: many });
    await overview();
    openNeedsYou();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    expect(within(queue).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(within(queue).getByRole("button", { name: "See all 7" }));
    expect(within(queue).getAllByRole("listitem")).toHaveLength(7);
  });

  it("gives the first card the accent edge and the one primary action, and counts down", async () => {
    mocks.relationships.mockResolvedValue([relationship]);
    mocks.notices.mockResolvedValue({ items: [notice(1)] });
    await overview();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    expect(within(queue).getByRole("heading").textContent).toBe(
      "1 thing needs you",
    );
    const first = queue.querySelector(
      '[data-needs-you-card][data-first="true"]',
    );
    expect(first).not.toBeNull();
    expect(
      within(first as HTMLElement)
        .getByRole("link", { name: "Reply" })
        .getAttribute("class"),
    ).toContain("bg-[var(--cq-primary-action,var(--cq-accent))]");
    expect(
      within(queue).getByRole("img", { name: "0 of 1 done" }),
    ).toBeDefined();
  });

  it("moves a card to tomorrow morning as a marked reminder with Later", async () => {
    mocks.relationships.mockResolvedValue([relationship]);
    mocks.notices.mockResolvedValue({ items: [notice(1)] });
    await overview();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    await act(async () => {
      fireEvent.click(within(queue).getByRole("button", { name: "Later" }));
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    const input = mocks.remind.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(input["relationshipId"]).toBe(relationship.relationshipId);
    expect(String(input["note"])).toBe(
      `Later from Needs you · Reply · /relationships/company/${companyId}/messages`,
    );
    const due = new Date(String(input["dueAt"]));
    expect(due.getTime()).toBeGreaterThan(Date.now());
    expect(due.getHours()).toBe(9);
    // The notices it stood for are read; the card has left.
    expect(mocks.read).toHaveBeenCalledWith([notice(1).id]);
    expect(within(queue).getByRole("heading").textContent).toBe(
      "Nothing needs you right now",
    );
    expect(
      within(queue).getByRole("img", { name: "1 of 1 done" }),
    ).toBeDefined();
  });

  it("asks to record an invested amount that is not recorded, in place", async () => {
    const held = {
      relationshipId: "d0000000-0000-4000-8000-000000000201",
      counterpart: {
        kind: "COMPANY" as const,
        id: "c0000000-0000-4000-8000-000000000201",
        name: "Northbeam",
      },
      state: "INVESTED" as const,
      stateSince: "2026-10-13T10:00:00.000Z",
      nextStep: "NONE" as const,
    };
    mocks.relationships.mockResolvedValue([held]);
    mocks.commitments.mockResolvedValue({
      current: null,
      history: [],
      detected: [],
      connected: true,
    });
    await overview();
    const queue = screen.getByRole("region", { name: /Needs you/u });
    expect(queue.textContent).toContain(
      "Record what you invested in Northbeam",
    );
    // The portfolio says the amount is not recorded, never zero.
    const section = screen.getByRole("region", { name: /Portfolio/u });
    expect(section.textContent).toContain("Amount not recorded");
    expect(section.textContent).toContain(
      "One amount is not recorded, so the total is incomplete.",
    );
    fireEvent.click(
      within(queue).getByRole("button", { name: "Record amount" }),
    );
    const sheet = screen.getByRole("dialog", {
      name: "Record what you invested",
    });
    fireEvent.change(within(sheet).getByRole("textbox", { name: "Amount" }), {
      target: { value: "150000" },
    });
    // The approval names the exact amount it records.
    await act(async () => {
      fireEvent.click(
        within(sheet).getByRole("button", { name: "Record USD 150,000" }),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.state).toHaveBeenCalledWith(
      held.relationshipId,
      { amount: "150000", currencyCode: "USD", level: "INVESTED" },
      expect.stringMatching(/^web-commit-/u),
    );
  });

  it("keeps a step that was put off out of the queue until it is due", async () => {
    const decide = { ...relationship, nextStep: "DECIDE_NEXT_STEP" as const };
    const now = Date.now();
    mocks.relationships.mockResolvedValue([decide]);
    mocks.reminders.mockResolvedValue({
      items: [
        {
          id: "f0000000-0000-4000-8000-000000000001",
          relationshipId: decide.relationshipId,
          meetingId: null,
          title: "Kivu: After your call",
          note: "Later from Needs you",
          dueAt: new Date(now + 86_400_000).toISOString(),
          channel: "IN_APP",
          status: "PENDING",
        },
      ],
    });
    await overview();
    expect(screen.getByText(/Nothing needs you right now\./u)).toBeDefined();
  });
});

describe("the period report (design 2026-10-20)", () => {
  beforeEach(() => {
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [],
    });
  });

  it("switches between 30 days, 90 days and this year by address", async () => {
    await overview();
    const period = screen.getByRole("region", { name: "Last 30 days" });
    const group = within(period).getByRole("group", { name: "Period" });
    expect(
      within(group)
        .getByRole("link", { name: "30 days" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(group).getByRole("link", { name: "90 days" }).getAttribute("href"),
    ).toBe("/relationships?view=overview&range=90d");
    expect(
      within(group)
        .getByRole("link", { name: "This year" })
        .getAttribute("href"),
    ).toBe(
      `/relationships?view=overview&from=${String(new Date().getUTCFullYear())}-01-01`,
    );
    cleanup();
    await show(
      await RelationshipsPage({
        searchParams: Promise.resolve({
          view: "overview",
          from: `${String(new Date().getUTCFullYear())}-01-01`,
        }),
      }),
    );
    expect(screen.getByRole("region", { name: "This year" })).toBeDefined();
    expect(mocks.results).toHaveBeenLastCalledWith(expect.anything(), {
      from: `${String(new Date().getUTCFullYear())}-01-01`,
    });
  });
});

describe("S2: the Pipeline is the one record list", () => {
  it("redirects an old Relationships link to the Pipeline's List layout", async () => {
    const thrown: unknown = await RelationshipsPage({
      searchParams: Promise.resolve({ view: "relationships", q: "kivu" }),
    }).catch((error: unknown) => error);
    const digest =
      thrown instanceof Error && "digest" in thrown
        ? String(thrown.digest)
        : "";
    expect(digest).toContain("/relationships?view=pipeline&layout=list&q=kivu");
  });

  it("opens the list under the Pipeline tab, with List current and Table and Board beside it", async () => {
    mocks.digests.mockResolvedValue({});
    await show(
      await RelationshipsPage({
        searchParams: Promise.resolve({ view: "pipeline", layout: "list" }),
      }),
    );
    expect(
      screen
        .getByRole("link", { name: "Pipeline" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.queryByRole("link", { name: "Relationships" })).toBeNull();
    // The list streams in after the header; on a loaded runner it can take
    // longer than show()'s bounded wait, so wait for the switch itself.
    const layouts = await screen.findByRole(
      "group",
      { name: "Layout" },
      { timeout: 15_000 },
    );
    expect(
      within(layouts)
        .getByRole("link", { name: "List" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(layouts).getByRole("link", { name: "Table" }).getAttribute("href"),
    ).toContain("view=pipeline&layout=table");
    expect(
      manifestControls().some((entry) => entry.id === "tab.pipeline-list"),
    ).toBe(true);
  }, 30_000);

  it("opens a bare /relationships on the Overview, never a redirect loop", async () => {
    // Owner 2026-10-16: the CRM's front page is the Overview.
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [],
    });
    await show(await RelationshipsPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen
        .getByRole("link", { name: "Overview" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.queryByRole("group", { name: "Layout" })).toBeNull();
  });
});

describe("S4: the investor's portfolio on the Overview", () => {
  const invested = (n: number, since: string) => ({
    relationshipId: `d0000000-0000-4000-8000-00000000010${String(n)}`,
    counterpart: {
      kind: "COMPANY" as const,
      id: `c0000000-0000-4000-8000-00000000010${String(n)}`,
      name: `Portfolio ${String(n)}`,
    },
    state: "INVESTED" as const,
    stateSince: since,
    nextStep: "NONE" as const,
  });
  const current = (status: string) => ({
    current: {
      id: "e0000000-0000-4000-8000-000000000101",
      amount: "250000.00",
      currencyCode: "USD",
      level: "FIRM",
      status,
      source: "PERSON",
      quote: null,
      statedByYourSide: true,
      statedAt: "2026-10-01T10:00:00.000Z",
      confirmedAt: null,
      note: null,
      meetingId: null,
      canConfirm: false,
    },
    history: [],
    detected: [],
    connected: true,
  });
  beforeEach(() => {
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [],
    });
  });

  it("lists invested companies only, newest first, each with its money in words", async () => {
    mocks.relationships.mockResolvedValue([
      invested(1, "2026-09-01T10:00:00.000Z"),
      invested(2, "2026-10-01T10:00:00.000Z"),
      {
        ...invested(3, "2026-10-02T10:00:00.000Z"),
        state: "CONNECTED" as const,
      },
    ]);
    mocks.commitments.mockImplementation((_session: unknown, id: string) =>
      id.endsWith("101")
        ? Promise.resolve(current("RECEIVED"))
        : Promise.reject(new Error("down")),
    );
    await overview();
    const section = screen.getByRole("region", { name: /Portfolio/u });
    const rows = within(section).getAllByRole("link");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Portfolio 2"),
      expect.stringContaining("Portfolio 1"),
    ]);
    expect(rows[1]?.textContent).toContain("USD 250,000");
    // Received money needs no status words beside it.
    expect(rows[1]?.textContent).not.toContain("received");
    // Unknown stays unknown: a failed read is said, never zero.
    expect(rows[0]?.textContent).toContain("Amount couldn't be read");
    expect(section.textContent).toContain(
      "Known total: USD 250,000. Some amounts aren't read here, so the total is incomplete.",
    );
    expect(rows[0]?.getAttribute("href")).toBe(
      "/relationships/company/c0000000-0000-4000-8000-000000000102",
    );
  });

  it("says none yet when nothing is invested, and unavailable when the list fails", async () => {
    await overview();
    expect(screen.getByText(/No investments recorded yet/u)).toBeDefined();
    cleanup();
    mocks.relationships.mockResolvedValue(undefined);
    await overview();
    expect(
      screen.getByText(/Your portfolio couldn't be read just now/u),
    ).toBeDefined();
  });

  it("says confirmed money is not yet an investment, beside the empty portfolio (live check 2026-10-16)", async () => {
    mocks.results.mockResolvedValue({
      side: "INVESTOR",
      organisationName: "Fund",
      pipelineFit: [],
      commitments: [
        {
          status: "CONFIRMED",
          currencyCode: "USD",
          count: 1,
          amount: "250000",
        },
      ],
    });
    await overview();
    const section = screen.getByRole("region", { name: /Portfolio/u });
    expect(section.textContent).toContain("No investments recorded yet");
    expect(section.textContent).toContain(
      "1 commitment is confirmed and not yet received (USD 250,000).",
    );
    expect(
      within(section)
        .getByRole("link", { name: "Open Capital" })
        .getAttribute("href"),
    ).toBe("/relationships?view=capital#commitments");
  });

  it("is the investor's alone: a founder's Overview has no portfolio", async () => {
    mocks.context.mockResolvedValue({
      kind: "FOUNDER",
      companyId: "c0000000-0000-4000-8000-000000000001",
      label: "Company",
    });
    mocks.results.mockResolvedValue({
      side: "FOUNDER",
      organisationName: "Founder company",
      pipeline: { rows: [], byState: [] },
    });
    await overview();
    expect(screen.queryByRole("region", { name: /Portfolio/u })).toBeNull();
    expect(mocks.commitments).not.toHaveBeenCalled();
  });
});
