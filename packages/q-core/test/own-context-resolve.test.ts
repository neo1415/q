import { describe, expect, it } from "vitest";

import type { MyOrganisationDto } from "@capital-q/contracts";

import {
  onboardingStateOf,
  ownJourneyOf,
  resolveOwnContextFrom,
  type JourneyView,
  type OwnContextReads,
} from "../src/arrival/public.js";

/**
 * Mobile phase 2: who the person acts as is one rule for the web's pages,
 * the arrival briefing and `GET /v1/q/me/context`.
 */

const COMPANY = "22222222-2222-4222-8222-222222222222";
const FIRM = "11111111-1111-4111-8111-111111111111";

class Absent extends Error {}

const member = (over: Partial<MyOrganisationDto> = {}): MyOrganisationDto => ({
  organisationId: "33333333-3333-4333-8333-333333333333",
  name: "Zino Health",
  kind: "COMPANY",
  organisationType: "company",
  role: "OWNER",
  memberCount: 1,
  active: true,
  companyId: COMPANY,
  ...over,
});

function reads(over: Partial<OwnContextReads> = {}): OwnContextReads {
  return {
    founderJourney: () => Promise.reject(new Absent()),
    myOrganisations: () => Promise.resolve([]),
    companyName: () => Promise.resolve("Zino Health"),
    currentInvestor: () => Promise.reject(new Absent()),
    isAbsence: (error) => error instanceof Absent,
    wait: () => Promise.resolve(),
    ...over,
  };
}

const view = (
  journey: "founder" | "investor",
  status: string,
  startedAt = "2026-11-01T09:00:00.000Z",
): JourneyView => ({
  journey,
  view: { status: "fulfilled", value: { session: { status, startedAt } } },
});
const none = (journey: "founder" | "investor"): JourneyView => ({
  journey,
  view: { status: "rejected", reason: "404" },
});

describe("resolveOwnContextFrom", () => {
  it("a membership names the founder's company first", async () => {
    await expect(
      resolveOwnContextFrom(
        reads({ myOrganisations: () => Promise.resolve([member()]) }),
      ),
    ).resolves.toEqual({
      kind: "FOUNDER",
      companyId: COMPANY,
      label: "Zino Health",
    });
  });

  it("the founder journey's bound company, when no membership names one", async () => {
    await expect(
      resolveOwnContextFrom(
        reads({
          founderJourney: () =>
            Promise.resolve({
              session: { subject: { type: "COMPANY", id: COMPANY } },
            }),
          companyName: () => Promise.reject(new Error("down")),
        }),
      ),
    ).resolves.toEqual({ kind: "FOUNDER", companyId: COMPANY, label: null });
  });

  it("an investor's organisation, when they are no founder", async () => {
    await expect(
      resolveOwnContextFrom(
        reads({
          currentInvestor: () =>
            Promise.resolve({ id: FIRM, displayName: "Harbour" }),
        }),
      ),
    ).resolves.toEqual({
      kind: "INVESTOR",
      investorOrganisationId: FIRM,
      label: "Harbour",
    });
  });

  it("a firm they act for means no company context", async () => {
    await expect(
      resolveOwnContextFrom(
        reads({
          myOrganisations: () =>
            Promise.resolve([
              member({
                kind: "FIRM",
                organisationType: "investment_firm",
                companyId: null,
              }),
            ]),
          founderJourney: () =>
            Promise.resolve({
              session: { subject: { type: "COMPANY", id: COMPANY } },
            }),
        }),
      ),
    ).resolves.toEqual({ kind: "NONE" });
  });

  it("an unreachable API is asked twice, then never read as 'nobody'", async () => {
    let asked = 0;
    const down = () => {
      asked += 1;
      return Promise.reject(new Error("ECONNREFUSED"));
    };
    await expect(
      resolveOwnContextFrom(
        reads({ founderJourney: down, currentInvestor: down }),
      ),
    ).resolves.toEqual({ kind: "NONE", unavailable: true });
    expect(asked).toBe(4);
  });
});

describe("ownJourneyOf and onboardingStateOf", () => {
  const isNone = (reason: unknown) => reason === "404";
  const nobody = () => Promise.resolve({ kind: "NONE" } as const);

  it("their journey is the setup they started first", () => {
    expect(
      ownJourneyOf([
        view("founder", "ACTIVE", "2026-11-02T09:00:00.000Z"),
        view("investor", "ACTIVE", "2026-11-01T09:00:00.000Z"),
      ]),
    ).toBe("investor");
    expect(ownJourneyOf([none("founder"), view("investor", "CANCELLED")])).toBe(
      null,
    );
  });

  it("a completed setup is DONE; an own active one is UNFINISHED", async () => {
    const organisations = () => Promise.resolve([member()]);
    await expect(
      onboardingStateOf({
        views: [view("founder", "COMPLETED"), none("investor")],
        isNone,
        organisations,
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "DONE" });
    await expect(
      onboardingStateOf({
        views: [view("founder", "ACTIVE"), none("investor")],
        isNone,
        organisations,
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "UNFINISHED", journey: "founder" });
  });

  it("an invited member is set up, whatever setup they once started", async () => {
    await expect(
      onboardingStateOf({
        views: [view("founder", "ACTIVE"), none("investor")],
        isNone,
        organisations: () => Promise.resolve([member({ role: "MEMBER" })]),
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "DONE" });
  });

  it("NEW only when nothing failed and there is no context; UNKNOWN when unasked", async () => {
    const organisations = () => Promise.resolve([]);
    await expect(
      onboardingStateOf({
        views: [none("founder"), none("investor")],
        isNone,
        organisations,
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "NEW" });
    await expect(
      onboardingStateOf({
        views: [
          none("founder"),
          { journey: "investor", view: { status: "rejected", reason: "503" } },
        ],
        isNone,
        organisations,
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "UNKNOWN" });
    await expect(
      onboardingStateOf({
        views: null,
        isNone,
        organisations,
        context: nobody,
      }),
    ).resolves.toEqual({ kind: "UNKNOWN" });
  });
});
