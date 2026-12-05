import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  MAP_SCOPES,
  PIPELINE_PERIODS,
  renderPrompt,
  TURN_READER_V100,
  TURN_READER_V101,
  TurnReaderV100ResultSchema,
  TurnReaderV101ResultSchema,
  V100_CAPITAL_Q_AND_ONE_FACT,
  V101_MAP_AND_PIPELINE,
} from "../src/index.js";

/**
 * Audit 2026-11-13 items 11 and 12: TURN_READER v101 reads a map of
 * companies (`map`, the set to place) and an overview of their own pipeline
 * (`pipelineSummary`, with its period), inside the same cached fixed rules
 * as v100.
 */

/** v100's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 2_000 + 1_300 + 1_300;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300 + 1_300;

const reading = (extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  aboutNamedOther: false,
  question: null,
  ...extra,
});

describe("TURN_READER v101 (audit items 11 and 12)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v102 now), v100 deprecated and kept, v100's words plus one paragraph", () => {
    expect(registry.getActive("TURN_READER").definition.version).toBe(104);
    const active = registry.get("TURN_READER", 101)?.definition;
    if (active === undefined) throw new Error("TURN_READER v101 is kept");
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 100)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V101.template).toBe(
      TURN_READER_V100.template.replace(
        V100_CAPITAL_Q_AND_ONE_FACT,
        `${V100_CAPITAL_Q_AND_ONE_FACT}\n${V101_MAP_AND_PIPELINE}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV101ResultSchema,
    );
    expect(TURN_READER_V101.sharedInstructions).toBe(true);
    expect(TURN_READER_V101.rulesEndBefore).toBe(
      TURN_READER_V100.rulesEndBefore,
    );
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V101.template;
    const end = template.indexOf(TURN_READER_V101.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V101_MAP_AND_PIPELINE);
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
        recentTurns: [{ role: "USER", text: "and those on a map?" }],
        utterance: "and those on a map?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v104$/u);
    const shared = rendered.messages.filter(
      (m) => m.role === "SYSTEM" && "shared" in m && m.shared === true,
    );
    const said = shared.map((m) => m.content).join("\n");
    expect(said).toContain("MAP AND PIPELINE");
    expect(said).not.toContain("Zxqv");
  });

  it("names every closed value it may write, by meaning, and no word list", () => {
    for (const value of [...MAP_SCOPES, ...PIPELINE_PERIODS]) {
      expect(V101_MAP_AND_PIPELINE).toContain(value);
    }
    expect(V101_MAP_AND_PIPELINE).toContain("any language");
    expect(V101_MAP_AND_PIPELINE).toContain("follow-up");
    expect(V101_MAP_AND_PIPELINE).toContain("THEIR_OWN_RECORDS");
    // No quoted trigger phrasings: the reader reads meaning, not words.
    expect(V101_MAP_AND_PIPELINE).not.toMatch(/"[^"]+"/u);
  });

  it("reads each map scope with its names, and each period", () => {
    for (const scope of MAP_SCOPES) {
      expect(
        TurnReaderV101ResultSchema.parse(
          reading({ map: { scope, names: scope === "NAMED" ? ["Zxqv"] : [] } }),
        ).map?.scope,
      ).toBe(scope);
    }
    expect(
      TurnReaderV101ResultSchema.parse(
        reading({ map: { scope: "NAMED", names: ["Zxqv Robotics", "Qwop"] } }),
      ).map?.names,
    ).toEqual(["Zxqv Robotics", "Qwop"]);
    for (const period of PIPELINE_PERIODS) {
      expect(
        TurnReaderV101ResultSchema.parse(
          reading({ pipelineSummary: { period } }),
        ).pipelineSummary?.period,
      ).toBe(period);
    }
    expect(
      TurnReaderV101ResultSchema.parse(reading({ pipelineSummary: {} }))
        .pipelineSummary,
    ).toEqual({ period: null });
  });

  it("parses an older reading without the fields as not stated", () => {
    const parsed = TurnReaderV101ResultSchema.parse(reading({}));
    expect(parsed.map).toBeNull();
    expect(parsed.pipelineSummary).toBeNull();
    expect(TurnReaderV100ResultSchema.safeParse(reading({})).success).toBe(
      true,
    );
  });

  it("a malformed value costs only itself, never the reading", () => {
    const parsed = TurnReaderV101ResultSchema.parse(
      reading({
        map: { scope: "WORLD" },
        pipelineSummary: { period: "THIS_YEAR" },
      }),
    );
    expect(parsed.kind).toBe("QUESTION_TO_Q");
    expect(parsed.map).toBeNull();
    expect(parsed.pipelineSummary).toEqual({ period: null });
    const odd = TurnReaderV101ResultSchema.parse(
      reading({ map: { scope: "SHOWN", names: "Zxqv" }, pipelineSummary: 1 }),
    );
    expect(odd.map).toEqual({ scope: "SHOWN", names: [] });
    expect(odd.pipelineSummary).toBeNull();
  });
});
