import { describe, expect, it } from "vitest";

import { QPageManifestSchema } from "@capital-q/contracts";

import { manifestFacts } from "../src/q/manifest-fact.js";

/**
 * Live 2026-12-05: a failed Discover slate reached Q as total 0. The web
 * now leaves `total` out when it could not read the slate; Q says how many
 * is unknown, never zero, and an empty slate is still read as before.
 */
function said(section: Record<string, unknown>): string {
  const manifest = QPageManifestSchema.parse({
    v: 2,
    seq: 1,
    inView: ["feed"],
    sections: [{ id: "feed", kind: "COMPANY_FEED", refs: [], ...section }],
    dialogs: [],
  });
  return manifestFacts(manifest, new Map())
    .map((fact) => fact.statement)
    .join("\n");
}

describe("a section whose total was not read", () => {
  it("is unknown, not zero", () => {
    const text = said({});
    expect(text).toContain("unknown, not zero");
    expect(text).not.toMatch(/\b0 items?\b/u);
  });

  it("a read total of 0 keeps its existing wording", () => {
    const text = said({ total: 0 });
    expect(text).not.toContain("unknown, not zero");
    expect(text).toContain("unknown, not empty");
  });
});
