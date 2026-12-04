import { describe, expect, it } from "vitest";

import { stepBlocked, stepStopsLane } from "../src/work/public.js";

/**
 * A first-stage report's next steps (moved from the web, mobile 4 Dec
 * 2026): the web's assertions, unchanged, plus the pass's lane rule.
 */

const report = {
  relationshipId: "f0000000-0000-4000-8000-000000000003",
  openQuestions: ["How long did each NHS contract take?"],
  laneOpen: true,
};

describe("a report's next steps", () => {
  it("blocks a step that cannot be sent, and says why", () => {
    expect(stepBlocked("CALL", report)).toBeNull();
    expect(stepBlocked("CALL", { ...report, relationshipId: null })).toMatch(
      /no conversation/u,
    );
    expect(stepBlocked("QUESTIONS", { ...report, openQuestions: [] })).toMatch(
      /no open questions/u,
    );
  });

  it("only a pass stops Q's work, and only on a lane still open", () => {
    expect(stepStopsLane("PASS", report)).toBe(true);
    expect(stepStopsLane("PASS", { laneOpen: false })).toBe(false);
    expect(stepStopsLane("CALL", report)).toBe(false);
    expect(stepStopsLane("QUESTIONS", report)).toBe(false);
  });
});
