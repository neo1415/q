import { afterEach, describe, expect, it, vi } from "vitest";

import type { KybDto } from "@capital-q/contracts";

import {
  decideArrival,
  readHome,
  type HomeReads,
  type JourneyView,
} from "../src/arrival/public.js";

/**
 * Home's block (page loaders item 1): who is arriving, the greeting's
 * facts, the starters and the briefing facts, from injected reads. Facts
 * and codes only; a read that fails or runs past its budget is UNKNOWN or
 * absent, never "none".
 */

const NOW = new Date("2026-12-05T09:00:00.000Z");
const COMPANY = "11111111-1111-4111-8111-111111111111";
const SESSION = "33333333-3333-4333-8333-333333333333";

const founder = { kind: "FOUNDER", companyId: COMPANY, label: "Acme" } as const;

const activeFounderJourney: JourneyView[] = [
  {
    journey: "founder",
    view: {
      status: "fulfilled",
      value: {
        session: { status: "ACTIVE", startedAt: "2026-12-01T09:00:00.000Z" },
      },
    },
  },
  { journey: "investor", view: { status: "rejected", reason: new Error() } },
];

const kyb = (standing: string) =>
  ({
    standing,
    submission: null,
    organisationName: "Acme",
    person: { standing, affiliation: null, submission: null },
  }) as unknown as KybDto;

function reads(overrides: Partial<HomeReads> = {}): {
  reads: HomeReads;
  calls: string[];
} {
  const calls: string[] = [];
  const track =
    <A extends unknown[], T>(name: string, read: (...args: A) => Promise<T>) =>
    (...args: A) => {
      calls.push(name);
      return read(...args);
    };
  const fail = () => Promise.reject(new Error("down"));
  const all: HomeReads = {
    context: () => Promise.resolve(founder),
    journeys: () => Promise.resolve([]),
    signupName: () => "Ada Lovelace",
    profileName: () => Promise.resolve(null),
    companySlatePeek: track("companySlatePeek", fail),
    investorSlatePeek: track("investorSlatePeek", () =>
      Promise.resolve({ items: [{}], notes: [], nextCursor: null }),
    ),
    pitch: track("pitch", () => Promise.resolve({ pitch: null })),
    artifacts: track("artifacts", () => Promise.resolve({ items: [] })),
    documents: track("documents", () =>
      Promise.resolve({
        documents: [{ documentType: "PITCH_DECK", status: "ACTIVE" }],
      }),
    ),
    setupSession: track("setupSession", () =>
      Promise.resolve({
        session: {
          id: SESSION,
          status: "ACTIVE",
          lastActivityAt: "2026-12-04T09:00:00.000Z",
        },
        progress: {
          eligibleSteps: [
            { stepKey: "company_name", status: "COMPLETED" },
            { stepKey: "stage", status: "PENDING" },
          ],
        },
      }),
    ),
    interviewTurns: track("interviewTurns", () =>
      Promise.resolve({
        items: [
          {
            role: "Q" as const,
            text: "What stage is the company at?",
            createdAt: "2026-12-04T09:00:01.000Z",
          },
        ],
      }),
    ),
    kyb: track("kyb", () => Promise.resolve(kyb("UNVERIFIED"))),
    pendingApprovals: track("pendingApprovals", fail),
    investorRelationships: track("investorRelationships", fail),
    companyRelationships: track("companyRelationships", fail),
    incomingInterest: track("incomingInterest", fail),
    readiness: track("readiness", fail),
    companySlate: track("companySlate", fail),
    setupNudge: track("setupNudge", () => Promise.resolve(null)),
    ...overrides,
  };
  return { reads: all, calls };
}

describe("readHome", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a returning founder: greeting facts, then the starters in order", async () => {
    const { reads: r } = reads({
      journeys: () => Promise.resolve(activeFounderJourney),
    });
    const home = await readHome(r, { parts: ["GREETING"], now: NOW });
    expect(home.arrival).toBe("RETURNING");
    expect(home.unfinished).toBe("founder");
    expect(home.greeting).toEqual({
      name: "Ada Lovelace",
      feed: "YES",
      pitch: "NO",
      deck: { kind: "UPLOADED" },
      setup: {
        steps: [
          { stepKey: "company_name", status: "COMPLETED" },
          { stepKey: "stage", status: "PENDING" },
        ],
        pending: "What stage is the company at?",
      },
      setupReminder: false,
    });
    expect(home.starters).toEqual([
      { kind: "RESUME_SETUP", journey: "founder" },
      { kind: "VERIFY", state: "NOT_STARTED", organisationName: "Acme" },
    ]);
    expect(home.briefing).toBeUndefined();
  });

  it("the profile's own name wins over the sign-up name", async () => {
    const { reads: r } = reads({
      profileName: () => Promise.resolve("Ada King"),
    });
    const home = await readHome(r, { parts: ["GREETING"], now: NOW });
    expect(home.greeting?.name).toBe("Ada King");
  });

  it("first time: no greeting facts, both ways in, nothing of theirs read", async () => {
    const { reads: r, calls } = reads({
      context: () => Promise.resolve({ kind: "NONE" }),
    });
    const home = await readHome(r, {
      parts: ["GREETING", "BRIEFING"],
      now: NOW,
    });
    expect(home).toEqual({
      context: { kind: "NONE" },
      arrival: "FIRST_TIME",
      unfinished: null,
      signupName: "Ada Lovelace",
      starters: [
        { kind: "PERSONA", journey: "founder" },
        { kind: "PERSONA", journey: "investor" },
      ],
      briefing: null,
    });
    expect(calls).toEqual([]);
  });

  it("a context that could not be read is UNKNOWN, never first time", async () => {
    const { reads: r } = reads({
      context: () => Promise.reject(new Error("down")),
    });
    const home = await readHome(r, { parts: ["GREETING"], now: NOW });
    expect(home.context).toEqual({ kind: "NONE", unavailable: true });
    expect(home.arrival).toBe("UNKNOWN");
    expect(home.starters).toEqual([]);
  });

  it("a slow read is UNKNOWN past its budget, never a claim", async () => {
    vi.useFakeTimers();
    const never = () => new Promise<never>(() => undefined);
    const { reads: r } = reads({
      investorSlatePeek: never,
      pitch: never,
      documents: never,
    });
    const reading = readHome(r, { parts: ["GREETING"], now: NOW });
    await vi.advanceTimersByTimeAsync(2_000);
    const home = await reading;
    expect(home.greeting).toMatchObject({
      feed: "UNKNOWN",
      pitch: "UNKNOWN",
      deck: { kind: "UNKNOWN" },
    });
  });

  it("today's setup reminder is read once and shared by the greeting and the briefing", async () => {
    const nudge = {
      policyVersion: "p",
      journeyType: "founder" as const,
      emphasis: "STRONG" as const,
      requiredCount: 9,
      doneCount: 4,
      minutesLeft: 3,
      remainingTopics: [],
      day: "2026-12-05",
    };
    const setupNudge = vi.fn(() => Promise.resolve(nudge));
    const { reads: r } = reads({
      journeys: () => Promise.resolve(activeFounderJourney),
      setupNudge,
    });
    const home = await readHome(r, {
      parts: ["GREETING", "BRIEFING"],
      now: NOW,
    });
    expect(setupNudge).toHaveBeenCalledTimes(1);
    expect(home.greeting?.setupReminder).toBe(true);
    expect(home.briefing).toMatchObject({
      role: "FOUNDER",
      setupOpen: true,
      setupNudge: { doneCount: 4, requiredCount: 9, day: "2026-12-05" },
    });
  });

  it("NEGATIVE: an investor's briefing never asks a founder-private source", async () => {
    const { reads: r, calls } = reads({
      context: () =>
        Promise.resolve({
          kind: "INVESTOR",
          investorOrganisationId: COMPANY,
          label: null,
        }),
    });
    await readHome(r, { parts: ["GREETING", "BRIEFING"], now: NOW });
    expect(calls).not.toContain("incomingInterest");
    expect(calls).not.toContain("readiness");
    expect(calls).not.toContain("companyRelationships");
    expect(calls).not.toContain("pitch");
    expect(calls).not.toContain("documents");
  });
});

describe("decideArrival", () => {
  const base = {
    again: false,
    workspaces: [],
    workspaceChosen: false,
    intendedJourney: null,
  } as const;

  it("set up or part-way: Home, or the chooser with two workspaces unchosen", () => {
    expect(decideArrival({ ...base, state: { kind: "DONE" } })).toEqual({
      kind: "HOME",
    });
    expect(
      decideArrival({
        ...base,
        state: { kind: "UNFINISHED", journey: "founder" },
        workspaces: [{}, {}],
      }),
    ).toEqual({ kind: "CHOOSE_WORKSPACE" });
    expect(
      decideArrival({
        ...base,
        state: { kind: "DONE" },
        workspaces: [{}, {}],
        workspaceChosen: true,
      }),
    ).toEqual({ kind: "HOME" });
  });

  it("new: the welcome set for the journey chosen at registration", () => {
    expect(
      decideArrival({
        ...base,
        state: { kind: "NEW" },
        intendedJourney: "investor",
      }),
    ).toEqual({ kind: "WELCOME", journey: "investor" });
    // Unknown never traps anybody: the welcome, asking which.
    expect(
      decideArrival({
        ...base,
        state: { kind: "UNKNOWN" },
        intendedJourney: "investor",
      }),
    ).toEqual({ kind: "WELCOME", journey: null });
  });
});
