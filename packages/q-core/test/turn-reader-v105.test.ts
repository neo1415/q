import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V104,
  TURN_READER_V105,
  TurnReaderV105ResultSchema,
  V104_FRESH_AND_FOLLOW_UP,
  V105_COMPARISON_BASIS,
} from "../src/index.js";

/**
 * Live 2026-12-05 (production 9c747be44, C10): "which of them is further
 * along?" about two companies came back as a mandate-fit ranking. The
 * reading now says what a comparison weighs the companies on
 * (`compare.basis`), by meaning; a PROGRESS comparison is never FIT.
 */

/** v104's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES =
  75_900 + 2_000 + 1_300 * 3 + 400 + 1_000 + 1_100;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300 * 3 + 400 + 1_000 + 1_100;

describe("TURN_READER v105 (live 2026-12-05: progress is not fit)", () => {
  const registry = createDefaultPromptRegistry();

  it("is active, v104 deprecated and kept, v104's words plus one paragraph", () => {
    const active = registry.getActive("TURN_READER").definition;
    expect(active.version).toBe(105);
    expect(registry.get("TURN_READER", 104)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V105.template).toBe(
      TURN_READER_V104.template.replace(
        V104_FRESH_AND_FOLLOW_UP,
        `${V104_FRESH_AND_FOLLOW_UP}\n${V105_COMPARISON_BASIS}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV105ResultSchema,
    );
    expect(TURN_READER_V105.sharedInstructions).toBe(true);
    expect(TURN_READER_V105.rulesEndBefore).toBe(
      TURN_READER_V104.rulesEndBefore,
    );
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V105.template;
    const end = template.indexOf(TURN_READER_V105.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V105_COMPARISON_BASIS);
    expect(Buffer.byteLength(template)).toBeLessThanOrEqual(
      READER_TEMPLATE_MAX_BYTES,
    );
    expect(Buffer.byteLength(rules)).toBeLessThanOrEqual(
      READER_RULES_MAX_BYTES,
    );
    const rendered = renderPrompt(registry, {
      task: "TURN_READER",
      charter: "Q_SYSTEM",
      operatingMode: "ASSESSMENT",
      communicationProfile: DEFAULT_COMMUNICATION_PROFILE,
      environmentNotes: "Asker: Zxqv Personone, an investor.",
      variables: {
        recentTurns: [],
        utterance: "which of them is further along?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v105$/u);
    const said = rendered.messages
      .filter((m) => m.role === "SYSTEM" && "shared" in m && m.shared === true)
      .map((m) => m.content)
      .join("\n");
    expect(said).toContain("COMPARISON BASIS");
    expect(said).not.toContain("Zxqv");
  });

  it("states the basis by meaning, with no quoted trigger phrasing", () => {
    expect(V105_COMPARISON_BASIS).toContain("compare.basis");
    expect(V105_COMPARISON_BASIS).toContain("any language");
    expect(V105_COMPARISON_BASIS).toContain("not a FIT question");
    expect(V105_COMPARISON_BASIS).not.toMatch(/"[^"]+"/u);
    // The live phrasing is never written into the prompt.
    expect(V105_COMPARISON_BASIS).not.toMatch(/further along/iu);
  });

  it("parses compare.basis leniently: absent and malformed read as not stated", () => {
    const base = {
      kind: "QUESTION_TO_Q",
      confidence: "HIGH",
      transcript: "CLEAR",
      aboutNamedOther: false,
      question: null,
    };
    const parse = (compare: Record<string, unknown>) =>
      TurnReaderV105ResultSchema.safeParse({ ...base, compare });
    const names = { count: null, names: ["Watchly", "Ledgerfold"] };
    const absent = parse(names);
    expect(absent.success && absent.data.compare?.basis).toBe(null);
    const progress = parse({ ...names, basis: "PROGRESS" });
    expect(progress.success && progress.data.compare?.basis).toBe("PROGRESS");
    const fit = parse({ ...names, basis: "FIT" });
    expect(fit.success && fit.data.compare?.basis).toBe("FIT");
    const bad = parse({ ...names, basis: "MATURITY" });
    expect(bad.success && bad.data.compare).toEqual({ ...names, basis: null });
    const none = TurnReaderV105ResultSchema.safeParse(base);
    expect(none.success && none.data.compare).toBe(null);
  });
});
