import { describe, expect, it } from "vitest";

import {
  attachedDocumentIntent,
  attachedDocumentIntentOf,
} from "../src/q/attached-document-intent.js";
import {
  asksAboutOthersInterest,
  othersInterestAsked,
} from "../src/q/others-interest.js";

/**
 * C10 (audit 2026-11-13), two paths where words decided what the reading
 * should. Item 17 (privacy): other parties' interest is withheld when the
 * reading OR the word rule says so -- never AND, so neither can loosen it.
 * Item 5 (attached document): what they ask of it comes from the reading
 * (v99 `documentAsk`); the words are only the no-reading fallback. Pure
 * functions, no provider.
 */

describe("item 17: others' interest is protected by the reading OR the words", () => {
  const paraphrases = [
    "is anyone else looking at Watchly?",
    "has any other fund shown appetite for them?",
    "quelqu'un d'autre s'intéresse à Watchly ?",
  ];

  it("a paraphrase without the trigger words is protected when the reading says so", () => {
    for (const said of paraphrases) {
      // The word rule alone misses each one: the reading is what catches it.
      expect(asksAboutOthersInterest(said), said).toBe(false);
      expect(othersInterestAsked({ othersActivityAsked: true }, said)).toBe(
        true,
      );
    }
  });

  it("a plain question about their own interest is not affected", () => {
    for (const said of [
      "what's my interest in Watchly?",
      "have we told Watchly we're keen?",
    ]) {
      expect(othersInterestAsked({}, said), said).toBe(false);
      expect(othersInterestAsked({ othersActivityAsked: false }, said)).toBe(
        false,
      );
    }
  });

  it("with no reading, the word rule keeps today's behaviour, and a reading that missed it never loosens it", () => {
    const plain = "Which other investors are interested in Watchly?";
    expect(asksAboutOthersInterest(plain)).toBe(true);
    expect(othersInterestAsked({}, plain)).toBe(true);
    expect(othersInterestAsked({ othersActivityAsked: false }, plain)).toBe(
      true,
    );
    for (const said of paraphrases) {
      expect(othersInterestAsked({}, said)).toBe(false);
    }
  });
});

describe("item 5: what they ask of an attached document comes from the reading", () => {
  it("a judgement asked for without the critique words is read as CRITIQUE", () => {
    const said = "would an LP sign off on this?";
    expect(attachedDocumentIntent(said)).toBe("QUESTION");
    expect(attachedDocumentIntentOf({ documentAsk: "CRITIQUE" }, said)).toBe(
      "CRITIQUE",
    );
  });

  it("a spoken summary ask is read as SUMMARY", () => {
    const said = "um so yeah can you just fill me in on what i sent over";
    expect(attachedDocumentIntent(said)).toBe("QUESTION");
    expect(attachedDocumentIntentOf({ documentAsk: "SUMMARY" }, said)).toBe(
      "SUMMARY",
    );
  });

  it("a stated reading wins over words that would have misread it", () => {
    // "issues" is in the critique list; they asked what it says.
    const said = "No issues opening it? Then just tell me what it says.";
    expect(attachedDocumentIntent(said)).toBe("CRITIQUE");
    expect(attachedDocumentIntentOf({ documentAsk: "SUMMARY" }, said)).toBe(
      "SUMMARY",
    );
  });

  it("a follow-up and a plain question follow the reading", () => {
    expect(
      attachedDocumentIntentOf(
        { documentAsk: "CRITIQUE" },
        "and where does it fall down?",
      ),
    ).toBe("CRITIQUE");
    expect(
      attachedDocumentIntentOf(
        { documentAsk: "QUESTION" },
        "what's the liquidation preference?",
      ),
    ).toBe("QUESTION");
  });

  it("with no reading, the words decide exactly as before", () => {
    for (const said of [
      "",
      "summarise it",
      "review this",
      "what's the liquidation preference?",
    ]) {
      expect(attachedDocumentIntentOf({}, said)).toBe(
        attachedDocumentIntent(said),
      );
    }
    expect(attachedDocumentIntentOf({}, "review this")).toBe("CRITIQUE");
  });
});
