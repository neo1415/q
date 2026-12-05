import { describe, expect, it } from "vitest";

import {
  CAPITAL_Q_SUBJECTS,
  COMPANY_FACT_ASPECTS,
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V99,
  TURN_READER_V100,
  TurnReaderV99ResultSchema,
  TurnReaderV100ResultSchema,
  V99_DOCUMENT_ASK,
  V100_CAPITAL_Q_AND_ONE_FACT,
} from "../src/index.js";

/**
 * Audit 2026-11-13 items 7 and 8: TURN_READER v100 reads whether a turn is
 * about Capital Q the product or the company (`capitalQ`), and which one
 * basic fact about a company it asks for (`factAspect`), inside the same
 * cached fixed rules as v99.
 */

/** v99's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 2_000 + 1_300;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300;

const reading = (extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  aboutNamedOther: true,
  answerKind: "LOOKUP",
  namedOther: { name: "Zxqv Robotics", kind: "COMPANY" },
  question: null,
  ...extra,
});

describe("TURN_READER v100 (audit items 7 and 8)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v102 now), v99 deprecated and kept, v99's words plus one paragraph", () => {
    expect(registry.getActive("TURN_READER").definition.version).toBe(102);
    const active = registry.get("TURN_READER", 100)?.definition;
    if (active === undefined) throw new Error("TURN_READER v100 is kept");
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 99)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V100.template).toBe(
      TURN_READER_V99.template.replace(
        V99_DOCUMENT_ASK,
        `${V99_DOCUMENT_ASK}\n${V100_CAPITAL_Q_AND_ONE_FACT}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV100ResultSchema,
    );
    expect(TURN_READER_V100.sharedInstructions).toBe(true);
    expect(TURN_READER_V100.rulesEndBefore).toBe(
      TURN_READER_V99.rulesEndBefore,
    );
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V100.template;
    const end = template.indexOf(TURN_READER_V100.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V100_CAPITAL_Q_AND_ONE_FACT);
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
        recentTurns: [{ role: "USER", text: "and since when?" }],
        utterance: "and since when?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v102$/u);
    const shared = rendered.messages.filter(
      (m) => m.role === "SYSTEM" && "shared" in m && m.shared === true,
    );
    const said = shared.map((m) => m.content).join("\n");
    expect(said).toContain("CAPITAL Q AND ONE FACT");
    expect(said).not.toContain("Zxqv");
  });

  it("names every closed value it may write, and no word list", () => {
    for (const value of [...CAPITAL_Q_SUBJECTS, ...COMPANY_FACT_ASPECTS]) {
      expect(V100_CAPITAL_Q_AND_ONE_FACT).toContain(value);
    }
    expect(V100_CAPITAL_Q_AND_ONE_FACT).toContain("any language");
    expect(V100_CAPITAL_Q_AND_ONE_FACT).toContain("follow-up");
  });

  it("reads each subject and each aspect", () => {
    for (const subject of CAPITAL_Q_SUBJECTS) {
      expect(
        TurnReaderV100ResultSchema.parse(reading({ capitalQ: subject }))
          .capitalQ,
      ).toBe(subject);
    }
    for (const aspect of COMPANY_FACT_ASPECTS) {
      expect(
        TurnReaderV100ResultSchema.parse(reading({ factAspect: aspect }))
          .factAspect,
      ).toBe(aspect);
    }
  });

  it("parses an older reading without the fields as not stated", () => {
    const parsed = TurnReaderV100ResultSchema.parse(reading({}));
    expect(parsed.capitalQ).toBeNull();
    expect(parsed.factAspect).toBeNull();
    expect(TurnReaderV99ResultSchema.safeParse(reading({})).success).toBe(true);
  });

  it("a malformed value costs only itself, never the reading", () => {
    const parsed = TurnReaderV100ResultSchema.parse(
      reading({ capitalQ: "PRODUCT", factAspect: "REVENUE" }),
    );
    expect(parsed.kind).toBe("QUESTION_TO_Q");
    expect(parsed.namedOther?.name).toBe("Zxqv Robotics");
    expect(parsed.capitalQ).toBeNull();
    expect(parsed.factAspect).toBeNull();
    expect(
      TurnReaderV100ResultSchema.parse(reading({ capitalQ: 1, factAspect: {} }))
        .factAspect,
    ).toBeNull();
  });
});
