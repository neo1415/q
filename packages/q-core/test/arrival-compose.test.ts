import { describe, expect, it, vi } from "vitest";

import {
  ArrivalBriefingSchema,
  type ArrivalSnapshot,
  type QAttentionReport,
} from "@capital-q/contracts";

import { readArrival, type ArrivalReads } from "../src/arrival/public.js";

/**
 * Mobile phase 2: the arrival briefing's composition in q-core, as the Q
 * API runs it. A read that fails or runs past its budget is absent (never
 * an error, never a value standing in for it), and the result is the
 * contract's shape.
 */

const NOW = Date.parse("2026-12-04T09:00:00Z");
const SINCE = "2026-12-03T09:00:00.000Z";

function reads(over: Partial<ArrivalReads> = {}): ArrivalReads {
  return {
    account: () => Promise.resolve({ displayName: "Abena Mensah" }),
    workSince: () => Promise.reject(new Error("down")),
    approvals: () => Promise.resolve([]),
    approval: () => Promise.resolve(null),
    workforce: () => Promise.resolve({ jobs: [] }),
    done: () => Promise.resolve([]),
    notices: () => Promise.reject(new Error("down")),
    context: () => Promise.resolve({ kind: "NONE" }),
    matches: () => Promise.resolve(null),
    questions: () => Promise.resolve(null),
    deckReview: () => Promise.resolve(null),
    thread: () => Promise.resolve(null),
    snapshot: (): Promise<ArrivalSnapshot | null> => Promise.resolve(null),
    attention: (): Promise<QAttentionReport | null> => Promise.resolve(null),
    ...over,
  };
}

describe("the arrival briefing's composition", () => {
  it("leaves a failed read out and names what could not be checked", async () => {
    const data = await readArrival(reads(), {
      now: NOW,
      since: SINCE,
      hoursAway: null,
      seenMatches: null,
      dismissedHeld: [],
    });
    expect(data.firstName).toBe("Abena");
    // workSince failed: activity is unknown, not zero.
    expect(data.activity).toBeNull();
    // Notices failed: their sources are unread, not "nothing waiting".
    expect(data.attention?.unread).toEqual(
      expect.arrayContaining(["UNANSWERED_MESSAGE", "NOTICE"]),
    );
    expect(data.waiting).toEqual([]);
    expect(ArrivalBriefingSchema.safeParse(data).success).toBe(true);
  });

  it("does not wait past a source's budget: the slow read is absent", async () => {
    vi.useFakeTimers();
    const pending = readArrival(
      reads({
        account: () => new Promise(() => undefined),
        workSince: () =>
          Promise.resolve({
            since: SINCE,
            sent: { n: 1, names: ["Halyard"] },
            booked: { n: 0, names: [] },
            interest: { n: 0, names: [] },
            held: { n: 0, names: [] },
            replies: { n: 0, names: [] },
            matches: { n: 0, names: [] },
            timeZone: "Africa/Accra",
          }),
      }),
      {
        now: NOW,
        since: SINCE,
        hoursAway: 3,
        seenMatches: null,
        dismissedHeld: [],
        readTimeoutMs: 50,
      },
    );
    // The read resolves once the budget passes, not after the never-ending source.
    await vi.advanceTimersByTimeAsync(50);
    const data = await pending;
    vi.useRealTimers();
    expect(data.firstName).toBeNull();
    expect(data.timeZone).toBe("Africa/Accra");
    expect(data.activity?.sent).toEqual({ n: 1, names: ["Halyard"] });
  });
});
