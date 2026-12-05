import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V98,
  TURN_READER_V99,
  TurnReaderV98ResultSchema,
  TurnReaderV99ResultSchema,
  V98_FIT_SET_AND_PLACE,
  V99_DOCUMENT_ASK,
} from "../src/index.js";

/**
 * Audit 2026-11-13 item 5: TURN_READER v99 reads what a turn asks of an
 * attached document (`documentAsk`), inside the same cached fixed rules as
 * v98.
 */

/** v98's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 1_000;
const READER_RULES_MAX_BYTES = 74_400 + 1_000;

const reading = (extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  aboutNamedOther: false,
  question: { kind: "ADVICE", text: "would an LP sign off on this?" },
  ...extra,
});

describe("TURN_READER v99 (audit item 5)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v100 now), v98 deprecated and kept, v98's words plus one paragraph", () => {
    const active = registry.get("TURN_READER", 99)?.definition;
    if (active === undefined) throw new Error("TURN_READER v99 is kept");
    expect(active.version).toBe(99);
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 98)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V99.template).toBe(
      TURN_READER_V98.template.replace(
        V98_FIT_SET_AND_PLACE,
        `${V98_FIT_SET_AND_PLACE}\n${V99_DOCUMENT_ASK}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV99ResultSchema,
    );
    expect(TURN_READER_V99.sharedInstructions).toBe(true);
    expect(TURN_READER_V99.rulesEndBefore).toBe(TURN_READER_V98.rulesEndBefore);
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V99.template;
    const end = template.indexOf(TURN_READER_V99.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V99_DOCUMENT_ASK);
    expect(Buffer.byteLength(template)).toBeLessThanOrEqual(
      READER_TEMPLATE_MAX_BYTES,
    );
    expect(Buffer.byteLength(rules)).toBeLessThanOrEqual(
      READER_RULES_MAX_BYTES,
    );
    const rendered = renderPrompt(registry, {
      task: "TURN_READER",
      // v100 is active; this pins v99's own layout.
      taskVersion: 99,
      charter: "Q_SYSTEM",
      operatingMode: "ASSESSMENT",
      communicationProfile: DEFAULT_COMMUNICATION_PROFILE,
      environmentNotes: "Asker: Zxqv Personone, a founder.",
      variables: {
        recentTurns: [{ role: "USER", text: "would an LP sign off on this?" }],
        utterance: "would an LP sign off on this?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v99$/u);
    const shared = rendered.messages.filter(
      (m) => m.role === "SYSTEM" && "shared" in m && m.shared === true,
    );
    const said = shared.map((m) => m.content).join("\n");
    expect(said).toContain("DOCUMENT ASK");
    expect(said).not.toContain("Zxqv");
  });

  it("reads each document ask", () => {
    for (const ask of ["SUMMARY", "CRITIQUE", "QUESTION"] as const) {
      expect(
        TurnReaderV99ResultSchema.parse(reading({ documentAsk: ask }))
          .documentAsk,
      ).toBe(ask);
    }
  });

  it("parses an older reading without the field as not stated", () => {
    expect(TurnReaderV99ResultSchema.parse(reading({})).documentAsk).toBeNull();
    expect(TurnReaderV98ResultSchema.safeParse(reading({})).success).toBe(true);
  });

  it("a malformed ask costs only itself, never the reading", () => {
    const parsed = TurnReaderV99ResultSchema.parse(
      reading({ documentAsk: "ROAST" }),
    );
    expect(parsed.kind).toBe("QUESTION_TO_Q");
    expect(parsed.documentAsk).toBeNull();
    expect(
      TurnReaderV99ResultSchema.parse(reading({ documentAsk: 3 })).documentAsk,
    ).toBeNull();
  });
});
