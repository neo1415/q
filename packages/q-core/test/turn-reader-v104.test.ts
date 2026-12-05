import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V103,
  TURN_READER_V104,
  TurnReaderV104ResultSchema,
  V103_MAP_IS_A_QUESTION,
  V104_FRESH_AND_FOLLOW_UP,
} from "../src/index.js";

/**
 * Audit 2026-11-13 items 13 and 14 (owner C10): whether a turn asks for
 * newer information is read by meaning (`wantsFresh`), and a follow-up's
 * subject travels in `references`. Code's word lists are only the
 * no-reading fallback.
 */

/** v103's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 2_000 + 1_300 * 3 + 400 + 1_000;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300 * 3 + 400 + 1_000;

describe("TURN_READER v104 (audit items 13, 14: references and freshness)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v105 now), v103 deprecated and kept, v103's words plus one paragraph", () => {
    expect(registry.getActive("TURN_READER").definition.version).toBe(105);
    const active = registry.get("TURN_READER", 104)?.definition;
    if (active === undefined) throw new Error("TURN_READER v104 is kept");
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 103)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V104.template).toBe(
      TURN_READER_V103.template.replace(
        V103_MAP_IS_A_QUESTION,
        `${V103_MAP_IS_A_QUESTION}\n${V104_FRESH_AND_FOLLOW_UP}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV104ResultSchema,
    );
    expect(TURN_READER_V104.sharedInstructions).toBe(true);
    expect(TURN_READER_V104.rulesEndBefore).toBe(
      TURN_READER_V103.rulesEndBefore,
    );
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V104.template;
    const end = template.indexOf(TURN_READER_V104.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V104_FRESH_AND_FOLLOW_UP);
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
        utterance: "anything new on them since?",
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
    expect(said).toContain("FRESH AND FOLLOW-UP");
    expect(said).not.toContain("Zxqv");
  });

  it("states freshness by meaning, with no quoted trigger phrasing", () => {
    expect(V104_FRESH_AND_FOLLOW_UP).toContain("wantsFresh");
    expect(V104_FRESH_AND_FOLLOW_UP).toContain("any language");
    expect(V104_FRESH_AND_FOLLOW_UP).toContain("references");
    expect(V104_FRESH_AND_FOLLOW_UP).not.toMatch(/"[^"]+"/u);
  });

  it("parses wantsFresh leniently: absent and malformed read as not stated", () => {
    const base = {
      kind: "QUESTION_TO_Q",
      confidence: "HIGH",
      transcript: "CLEAR",
      aboutNamedOther: false,
      question: null,
    };
    const parse = (extra: Record<string, unknown>) =>
      TurnReaderV104ResultSchema.safeParse({ ...base, ...extra });
    const absent = parse({});
    expect(absent.success && absent.data.wantsFresh).toBe(null);
    const yes = parse({ wantsFresh: true });
    expect(yes.success && yes.data.wantsFresh).toBe(true);
    const no = parse({ wantsFresh: false });
    expect(no.success && no.data.wantsFresh).toBe(false);
    const bad = parse({ wantsFresh: "latest" });
    expect(bad.success).toBe(true);
    expect(bad.success && bad.data.wantsFresh).toBe(null);
  });
});
