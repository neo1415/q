import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V102,
  TURN_READER_V103,
  TurnReaderV102ResultSchema,
  V102_PRODUCT_HELP,
  V103_MAP_IS_A_QUESTION,
} from "../src/index.js";

/**
 * Live 2026-12-05 (production b329c0133, run f9c0d534): "put the companies
 * I saved on a map" was read TOOL_REQUEST NAVIGATE with no destination, so
 * no map was drawn by code. TURN_READER v103 says a map of companies is a
 * question answered with the map, never a page to open. Same schema.
 */

/** v102's budget, raised by this sentence only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 2_000 + 1_300 * 3 + 400;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300 * 3 + 400;

describe("TURN_READER v103 (live 2026-12-05: a map of their saves)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v104 now), v102 deprecated and kept, v102's words plus one sentence, v102's schema", () => {
    expect(registry.getActive("TURN_READER").definition.version).toBe(104);
    const active = registry.get("TURN_READER", 103)?.definition;
    if (active === undefined) throw new Error("TURN_READER v103 is kept");
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 102)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V103.template).toBe(
      TURN_READER_V102.template.replace(
        V102_PRODUCT_HELP,
        `${V102_PRODUCT_HELP}\n${V103_MAP_IS_A_QUESTION}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV102ResultSchema,
    );
    expect(TURN_READER_V103.sharedInstructions).toBe(true);
    expect(TURN_READER_V103.rulesEndBefore).toBe(
      TURN_READER_V102.rulesEndBefore,
    );
  });

  it("keeps the sentence inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V103.template;
    const end = template.indexOf(TURN_READER_V103.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V103_MAP_IS_A_QUESTION);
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
        utterance: "and the ones I kept?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v104$/u);
    const said = rendered.messages
      .filter((m) => m.role === "SYSTEM" && "shared" in m && m.shared === true)
      .map((m) => m.content)
      .join("\n");
    expect(said).toContain("MAP IS A QUESTION");
    expect(said).not.toContain("Zxqv");
  });

  it("states the kind by meaning, with no quoted trigger phrasing", () => {
    expect(V103_MAP_IS_A_QUESTION).toContain("QUESTION_TO_Q");
    expect(V103_MAP_IS_A_QUESTION).toContain("NAVIGATE");
    expect(V103_MAP_IS_A_QUESTION).toContain("any language");
    expect(V103_MAP_IS_A_QUESTION).not.toMatch(/"[^"]+"/u);
  });
});
