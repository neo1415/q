import { describe, expect, it } from "vitest";

import { QPageManifestSchema, type QResultBlock } from "@capital-q/contracts";

import {
  SCREEN_CONTENTS_LINE,
  screenLines,
} from "../src/q/conversation-receipts.js";
import { manifestFacts } from "../src/q/manifest-fact.js";
import {
  analystResultBlocks,
  suppliedStandingsOf,
} from "../src/q/result-blocks.js";

/**
 * Live, production 32a829646 (fictional investor, typed Q dock). Turn 1
 * "show me the companies I saved" was answered with a navigation only.
 * Turn 2 "the companies I passed on" came back with the navigation, a
 * cited FACT naming the companies passed on, and an uncited FACT standing
 * as Q's inference with no evidence: "The current Discover feed has no
 * companies showing." -- false, the feed held about twenty.
 */
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const supplied = suppliedStandingsOf([
  {
    ref: "F1",
    truthClass: "VERIFIED",
    evidenceStatus: "PLATFORM_VERIFIED",
    source: "Your relationship history",
  },
]);

const passedOn = {
  statement: "You passed on Rankpay, Shambasense and Tilapia Works.",
  type: "FACT",
  confidence: "HIGH",
  truthClass: "VERIFIED",
  evidenceStatus: "PLATFORM_VERIFIED",
  basis: ["F1"],
};
const emptyFeed = {
  statement: "The current Discover feed has no companies showing.",
  type: "FACT",
  confidence: "MODERATE",
  truthClass: "Q_INFERENCE",
  evidenceStatus: "NO_EVIDENCE",
  basis: [],
};

const findingsOf = (findings: readonly Record<string, unknown>[]) =>
  (
    analystResultBlocks({
      result: { findings: findings as never },
      subjects: [],
      supplied,
      findingId: (index) => id(100 + index),
    }) ?? []
  ).flatMap((block: QResultBlock) =>
    block.kind === "FINDING" ? [block.finding] : [],
  );

describe("an uncited inference is never shown as a fact", () => {
  it("replays turn 2: the cited passed list stays, the empty-feed claim goes", () => {
    const findings = findingsOf([passedOn, emptyFeed]);
    expect(findings.map((f) => f.statement)).toEqual([passedOn.statement]);
    expect(findings[0]?.type).toBe("FACT");
    expect(findings[0]?.citations).toEqual([
      expect.objectContaining({ source: "Your relationship history" }),
    ]);
  });

  it("keeps a real cited finding untouched (negative)", () => {
    const [only] = findingsOf([passedOn]);
    expect(only).toMatchObject({
      type: "FACT",
      truthClass: "VERIFIED",
      evidenceStatus: "PLATFORM_VERIFIED",
    });
  });

  it("with nothing cited beside it, keeps the claim but as an inference, never a fact", () => {
    const [only] = findingsOf([emptyFeed]);
    expect(only).toMatchObject({
      statement: emptyFeed.statement,
      type: "INFERENCE",
      truthClass: "Q_INFERENCE",
      evidenceStatus: "NO_EVIDENCE",
    });
  });

  it("leaves an unrelated answer unchanged", () => {
    const strength = {
      statement: "The team has shipped two products before.",
      type: "STRENGTH",
      confidence: "MODERATE",
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      basis: [],
    };
    const inference = {
      statement: "Their pricing suggests an enterprise focus.",
      type: "INFERENCE",
      confidence: "LOW",
      truthClass: "Q_INFERENCE",
      evidenceStatus: "NO_EVIDENCE",
      basis: [],
    };
    expect(
      findingsOf([passedOn, strength, inference]).map((f) => [
        f.statement,
        f.type,
        f.truthClass,
        f.evidenceStatus,
      ]),
    ).toEqual([
      [passedOn.statement, "FACT", "VERIFIED", "PLATFORM_VERIFIED"],
      [strength.statement, "STRENGTH", "USER_CLAIM", "SELF_REPORTED"],
      [inference.statement, "INFERENCE", "Q_INFERENCE", "NO_EVIDENCE"],
    ]);
  });
});

describe("the screen is named, never read as empty", () => {
  it("tells the model that naming the page is not reading what it holds", () => {
    const lines = screenLines({ route: "DISCOVER" });
    expect(lines).toContain(SCREEN_CONTENTS_LINE);
    expect(SCREEN_CONTENTS_LINE).toMatch(/not what it holds/u);
    expect(SCREEN_CONTENTS_LINE).toMatch(/Never say a page, feed or list/u);
  });

  it("a section with no count and nothing read is unknown, not empty", () => {
    const manifest = QPageManifestSchema.parse({
      v: 2,
      seq: 1,
      inView: ["feed"],
      sections: [{ id: "feed", kind: "COMPANY_FEED", refs: [], total: 0 }],
      dialogs: [],
    });
    const text = manifestFacts(manifest, new Map())
      .map((f) => f.statement)
      .join("\n");
    expect(text).toContain("the Discover feed, in view now");
    expect(text).toContain("unknown, not empty");
    expect(text).toContain("never means the page, feed or list is empty");
  });

  it("the page's own empty state is still said as such", () => {
    const manifest = QPageManifestSchema.parse({
      v: 2,
      seq: 1,
      inView: ["saved"],
      sections: [{ id: "saved", kind: "COMPANY_LIST", refs: [], total: 0 }],
      dialogs: [],
      notices: [{ kind: "EMPTY", section: "saved" }],
    });
    const text = manifestFacts(manifest, new Map())
      .map((f) => f.statement)
      .join("\n");
    expect(text).toContain("an empty state (nothing to show yet)");
    expect(text).not.toContain("unknown, not empty");
  });
});
