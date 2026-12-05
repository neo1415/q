import { describe, expect, it } from "vitest";

import { ownStandingFact } from "../src/q/own-standing.js";

/**
 * Live 2026-12-05 (fictional investor Savanna, Watchly): asked "is anyone
 * else looking at Watchly?", Q withheld others' interest but said her own
 * record showed Watchly "saved in Discover, with no interest expressed or
 * relationship yet" while the relationship was IN_DILIGENCE. The own-record
 * line comes from the relationship projection; a state it did not word, or
 * a relationship list that was not read, is never "no relationship".
 */
const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const SAVED = [{ companyId: WATCHLY, name: "Watchly" }];

function relationship(state: string) {
  return {
    counterpart: { kind: "COMPANY", id: WATCHLY, name: "Watchly" },
    state,
  };
}

const NO_RELATIONSHIP =
  /no relationship|no interest expressed|not expressed interest in any/iu;

describe("own standing reads the relationship projection, not the save alone", () => {
  it("saved and in diligence: says diligence and never 'no relationship'", () => {
    const fact = ownStandingFact(
      {
        yourSide: "INVESTOR",
        relationshipsRead: "OK",
        relationships: [relationship("IN_DILIGENCE")],
        saved: SAVED,
        passed: [],
      },
      WATCHLY,
    );
    expect(fact?.statement).toContain("About Watchly: you are in diligence");
    expect(fact?.statement).toContain(
      "in diligence (your relationship): Watchly",
    );
    expect(fact?.statement).toContain(
      "saved in Discover (a save is not interest)",
    );
    expect(fact?.statement).not.toMatch(NO_RELATIONSHIP);
  });

  it.each(["MEETING_HELD", "PAUSED", "PASSED", "INVESTED"])(
    "every v2 state (%s) is a relationship, never 'no relationship'",
    (state) => {
      const fact = ownStandingFact(
        {
          yourSide: "INVESTOR",
          relationships: [relationship(state)],
          saved: SAVED,
          passed: [],
        },
        WATCHLY,
      );
      expect(fact?.statement).toMatch(
        /About Watchly: your|About Watchly: you are/u,
      );
      expect(fact?.statement).not.toMatch(NO_RELATIONSHIP);
    },
  );

  it("a state it has no words for still says a relationship is on record", () => {
    const fact = ownStandingFact(
      {
        yourSide: "INVESTOR",
        relationships: [relationship("SOME_FUTURE_STATE")],
        saved: [],
        passed: [],
      },
      WATCHLY,
    );
    expect(fact?.statement).toContain(
      "About Watchly: a relationship is on record (some future state)",
    );
    expect(fact?.statement).not.toMatch(/no relationship yet/iu);
  });

  it("saved only, relationships read: saved, and no relationship yet", () => {
    const fact = ownStandingFact(
      {
        yourSide: "INVESTOR",
        relationshipsRead: "OK",
        relationships: [],
        saved: SAVED,
        passed: [],
      },
      WATCHLY,
    );
    expect(fact?.statement).toContain(
      "About Watchly: no interest expressed and no relationship yet; saved in Discover (a save is not interest).",
    );
  });

  it("relationships not read: unknown, never 'none' or 'no relationship'", () => {
    const fact = ownStandingFact(
      {
        yourSide: "INVESTOR",
        relationshipsRead: "UNAVAILABLE",
        relationships: [],
        saved: SAVED,
        passed: [],
      },
      WATCHLY,
    );
    const said = fact?.statement ?? "";
    expect(said).toContain("could not be read this turn (unknown, not none)");
    expect(said).toContain("unknown, not none");
    expect(said).toContain("Requests waiting for them to answer: unknown");
    expect(said).not.toMatch(
      /no relationship yet|not expressed interest in any|answer: none/iu,
    );
    expect(said).toContain("saved in Discover (a save is not interest)");
  });
});
