import { describe, expect, it } from "vitest";

import { arrivalReplyStands } from "../src/q/arrival-reading.js";
import { defersAskedWork, deferredWork } from "../src/q/deferred-work.js";
import {
  createReviewOnlyRuns,
  reviewOnlyOfReading,
} from "../src/q/own-pitch-reading.js";
import { asksOnlyToReviewOwnPitch } from "../src/q/own-pitch-review.js";
import { askedOf } from "../src/q/turn-notes.js";

/**
 * Audit 2026-11-13 item 16 (owner C10: no keyword routing). Whether a run
 * that read the founder's own pitch transcript is review-only, and whether
 * a turn said yes to Q, are the reading's; the word rules decide only when
 * the turn was not read. None of the phrasings below carries today's
 * trigger words unless a case says so to show the reading outranks them.
 */

const QUESTION = { turnKind: "QUESTION_TO_Q" } as const;

describe("review-only own pitch: the reading decides (item 16)", () => {
  it("paraphrases, spoken, French and Spanish questions are review-only by reading", () => {
    for (const said of [
      "how do I come across on camera in that thing I recorded?",
      "um so like is my uh video any good or",
      "que penses-tu de ma vidéo de présentation ?",
      "¿qué te parece mi vídeo para inversores?",
    ]) {
      expect(reviewOnlyOfReading(QUESTION, said)).toBe(true);
    }
  });

  it("a change asked, by reading, is never review-only (negatives), whatever the words", () => {
    const said = "Critique my pitch video";
    expect(asksOnlyToReviewOwnPitch(said)).toBe(true);
    for (const reading of [
      { turnKind: "TOOL_REQUEST" },
      { ...QUESTION, askedAction: "revise_my_document" },
      { ...QUESTION, answerKind: "DOCUMENT" },
      { ...QUESTION, writingDocument: true },
    ]) {
      expect(reviewOnlyOfReading(reading, said)).toBe(false);
    }
  });

  it("not read: the words decide, unchanged", () => {
    expect(reviewOnlyOfReading({}, "Critique my pitch video")).toBe(true);
    expect(
      reviewOnlyOfReading({}, "Rewrite my pitch deck from my pitch video"),
    ).toBe(false);
  });

  it("runs: only a run whose transcript was read is settled, and a follow-up reading re-settles it", () => {
    const runs = createReviewOnlyRuns();
    runs.settle({ runId: "r0", ...QUESTION }, "is it any good?");
    expect(runs.has("r0")).toBe(false);
    runs.pitchRead("r1");
    runs.settle({ runId: "r1", ...QUESTION }, "is it any good?");
    expect(runs.has("r1")).toBe(true);
    runs.settle(
      { runId: "r1", turnKind: "TOOL_REQUEST" },
      "then fix the script for me",
    );
    expect(runs.has("r1")).toBe(false);
  });

  it("runs stay bounded", () => {
    const runs = createReviewOnlyRuns();
    for (let at = 0; at < 300; at += 1) {
      runs.pitchRead(`r${String(at)}`);
      runs.settle({ runId: `r${String(at)}`, ...QUESTION }, "any good?");
    }
    expect(runs.has("r0")).toBe(false);
    expect(runs.has("r299")).toBe(true);
  });
});

describe("deferred work: their yes is the reading's acceptsOffer (item 16)", () => {
  const lastQ = "Want me to find three Qatari investors for Capital Q?";
  const offerAgain =
    "Would you like me to find three Qatari investors for Capital Q?";

  it("a yes by reading in any words binds Q's repeated offer to what they took up", () => {
    for (const said of [
      "vas-y",
      "dale, adelante",
      "mm go on then",
      "sounds good",
    ]) {
      const asked = askedOf(said, [], { ...QUESTION, acceptsOffer: true });
      expect(deferredWork(offerAgain, asked, lastQ).offersAsked).toBe(true);
    }
  });

  it("negative: a reading with no yes outranks the word 'yes'", () => {
    const asked = askedOf("yes, but what is a family office?", [], {
      ...QUESTION,
      acceptsOffer: false,
    });
    expect(defersAskedWork(offerAgain, asked, lastQ)).toBe(false);
  });

  it("follow-up: their earlier ask still binds without any yes", () => {
    const asked = askedOf(
      "and keep it to the Gulf",
      [{ role: "USER", content: "find three Qatari investors for Capital Q" }],
      { ...QUESTION, acceptsOffer: false },
    );
    expect(deferredWork(offerAgain, asked, lastQ).offersAsked).toBe(true);
  });

  it("not read: the YES words decide, unchanged", () => {
    expect(askedOf("yes", [])).not.toHaveProperty("acceptsOffer");
    expect(
      deferredWork(offerAgain, askedOf("yes", []), lastQ).offersAsked,
    ).toBe(true);
    expect(
      deferredWork(offerAgain, askedOf("vas-y", []), lastQ).offersAsked,
    ).toBe(false);
  });
});

describe("arrival replies by reading (item 15), the decision itself", () => {
  const reply = { itemKey: "interest:1", text: "…", about: "TensorGate" };
  const daily = { itemKey: "daily:s1", text: "…" };

  it("the Daily lane's closed set keeps only a Daily reply", () => {
    const lane = { questionKind: "DAILY_FOLLOW_UP", ...QUESTION };
    expect(arrivalReplyStands(lane, daily)).toBe(true);
    expect(arrivalReplyStands(lane, reply)).toBe(false);
  });

  it("a Daily story is never a named record", () => {
    expect(
      arrivalReplyStands(
        { ...QUESTION, namedOther: { name: "Ledgerfold", kind: "COMPANY" } },
        daily,
      ),
    ).toBe(false);
    expect(arrivalReplyStands(QUESTION, daily)).toBe(true);
  });

  it("a question kind other than their own records or progress is not the arrival's", () => {
    for (const questionKind of [
      "ADVICE",
      "PUBLIC_FACTS",
      "DISCOVER_COMPANIES",
    ]) {
      expect(arrivalReplyStands({ ...QUESTION, questionKind }, reply)).toBe(
        false,
      );
    }
    for (const questionKind of ["THEIR_OWN_RECORDS", "PROGRESS"]) {
      expect(arrivalReplyStands({ ...QUESTION, questionKind }, reply)).toBe(
        true,
      );
    }
  });

  it("not read: the words' reply stands, unchanged", () => {
    expect(arrivalReplyStands({}, reply)).toBe(true);
  });
});
