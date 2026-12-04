import { describe, expect, it } from "vitest";

import { FACT_SOURCE_MAX, factSourceLabel } from "../src/company/assembly.js";

/**
 * Live gate 4 Dec 2026: a stale, disputed document fact's source line
 * passed the prompt's 200-character limit as its age grew, and the company
 * analysis failed to render. The line always fits, and its warnings stay.
 */
const PROVENANCE =
  "established from a document the company supplied (say: your document says)";
const STALE =
  "past its useful life for this metric (last established 99999 days ago)";
const DISPUTED = "another authorised reading disagrees";
const CONTEXT = [
  "Capital Q's current understanding",
  "LOW confidence",
  "12 supporting evidence item(s)",
];

describe("a fact's source line", () => {
  it("fits the prompt limit and keeps provenance and both warnings", () => {
    const label = factSourceLabel(PROVENANCE, [STALE, DISPUTED], CONTEXT);
    expect(label.length).toBeLessThanOrEqual(FACT_SOURCE_MAX);
    expect(label).toContain("your document says");
    expect(label).toContain("past its useful life for this metric");
    expect(label).toContain(DISPUTED);
  });

  it("keeps every part when they fit", () => {
    expect(factSourceLabel("recorded in Capital Q", [], CONTEXT)).toBe(
      "Capital Q's current understanding · recorded in Capital Q · LOW confidence · 12 supporting evidence item(s)",
    );
  });
});
