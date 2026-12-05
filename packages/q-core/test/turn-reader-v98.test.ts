import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  renderPrompt,
  TURN_READER_V97,
  TURN_READER_V98,
  TurnReaderV96ResultSchema,
  TurnReaderV98ResultSchema,
  V91_REFINES_SHOWN_LIST,
  V98_FIT_SET_AND_PLACE,
} from "../src/index.js";

/**
 * Audit 2026-11-13 item 3: TURN_READER v98 reads the set a FIT question
 * ranks and the place it narrows to (`question.fitScope`, `question.place`),
 * inside the same cached fixed rules as v97.
 */

/** v97's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_000 + 900;
const READER_RULES_MAX_BYTES = 73_500 + 900;

const fit = (extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  aboutNamedOther: false,
  question: { kind: "FIT", text: "who should I back in kenya", ...extra },
});

describe("TURN_READER v98 (audit item 3)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v99 now), v97 deprecated and kept, v97's words plus one paragraph", () => {
    const active = registry.get("TURN_READER", 98)?.definition;
    if (active === undefined) throw new Error("TURN_READER v98 is kept");
    expect(active.version).toBe(98);
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 97)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V98.template).toBe(
      TURN_READER_V97.template.replace(
        V91_REFINES_SHOWN_LIST,
        `${V91_REFINES_SHOWN_LIST}\n${V98_FIT_SET_AND_PLACE}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV98ResultSchema,
    );
    expect(TURN_READER_V98.sharedInstructions).toBe(true);
    expect(TURN_READER_V98.rulesEndBefore).toBe(TURN_READER_V97.rulesEndBefore);
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V98.template;
    const end = template.indexOf(TURN_READER_V98.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V98_FIT_SET_AND_PLACE);
    expect(Buffer.byteLength(template)).toBeLessThanOrEqual(
      READER_TEMPLATE_MAX_BYTES,
    );
    expect(Buffer.byteLength(rules)).toBeLessThanOrEqual(
      READER_RULES_MAX_BYTES,
    );
    // Rendered: the paragraph travels in the shared prefix, never after
    // anything of the person.
    const rendered = renderPrompt(registry, {
      task: "TURN_READER",
      // v99 is active; this pins v98's own layout.
      taskVersion: 98,
      charter: "Q_SYSTEM",
      operatingMode: "ASSESSMENT",
      communicationProfile: DEFAULT_COMMUNICATION_PROFILE,
      environmentNotes: "Asker: Zxqv Personone, an investor.",
      variables: {
        recentTurns: [{ role: "USER", text: "who should I back in kenya" }],
        utterance: "who should I back in kenya",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    const shared = rendered.messages.filter(
      (m) => m.role === "SYSTEM" && "shared" in m && m.shared === true,
    );
    expect(shared.map((m) => m.content).join("\n")).toContain(
      "FIT SET AND PLACE",
    );
    expect(shared.map((m) => m.content).join("\n")).not.toContain("Zxqv");
  });

  it("reads the set and the place on a FIT question", () => {
    const parsed = TurnReaderV98ResultSchema.parse(
      fit({ fitScope: "RELATIONSHIPS", place: "Kenya" }),
    );
    expect(parsed.question?.fitScope).toBe("RELATIONSHIPS");
    expect(parsed.question?.place).toBe("Kenya");
  });

  it("parses an older reading without the fields as not stated", () => {
    const parsed = TurnReaderV98ResultSchema.parse(fit({}));
    expect(parsed.question?.fitScope).toBeNull();
    expect(parsed.question?.place).toBeNull();
    // And a v96 reading still parses under its own schema.
    expect(TurnReaderV96ResultSchema.safeParse(fit({})).success).toBe(true);
  });

  it("a malformed set or place costs only itself, never the reading", () => {
    const parsed = TurnReaderV98ResultSchema.parse(
      fit({ fitScope: "EVERYONE", place: 42 }),
    );
    expect(parsed.question?.kind).toBe("FIT");
    expect(parsed.question?.fitScope).toBeNull();
    expect(parsed.question?.place).toBeNull();
    const blank = TurnReaderV98ResultSchema.parse(fit({ place: "   " }));
    expect(blank.question?.place).toBeNull();
  });
});
