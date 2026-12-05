import { describe, expect, it } from "vitest";

import {
  createDefaultPromptRegistry,
  DEFAULT_COMMUNICATION_PROFILE,
  INVITEE_ROLES,
  PRODUCT_HELP_TOPICS,
  renderPrompt,
  TURN_READER_V101,
  TURN_READER_V102,
  TurnReaderV101ResultSchema,
  TurnReaderV102ResultSchema,
  V101_MAP_AND_PIPELINE,
  V102_PRODUCT_HELP,
} from "../src/index.js";

/**
 * Live 2026-12-05 (production 094fd8878): TURN_READER v102 reads, by
 * meaning, a turn about inviting someone to their own team
 * (`productHelp`, topic TEAM_INVITE, with the invitee's address and role
 * as said), inside the same cached fixed rules as v101.
 */

/** v101's budget, raised by this paragraph only. */
const READER_TEMPLATE_MAX_BYTES = 75_900 + 2_000 + 1_300 + 1_300 + 1_300;
const READER_RULES_MAX_BYTES = 74_400 + 2_000 + 1_300 + 1_300 + 1_300;

const reading = (extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  aboutNamedOther: false,
  question: null,
  ...extra,
});

describe("TURN_READER v102 (live 2026-12-05: inviting a colleague)", () => {
  const registry = createDefaultPromptRegistry();

  it("was active (v104 now), v101 deprecated and kept, v101's words plus one paragraph", () => {
    expect(registry.getActive("TURN_READER").definition.version).toBe(105);
    const active = registry.get("TURN_READER", 102)?.definition;
    if (active === undefined) throw new Error("TURN_READER v102 is kept");
    expect(active.status).toBe("DEPRECATED");
    expect(registry.get("TURN_READER", 101)?.definition.status).toBe(
      "DEPRECATED",
    );
    expect(TURN_READER_V102.template).toBe(
      TURN_READER_V101.template.replace(
        V101_MAP_AND_PIPELINE,
        `${V101_MAP_AND_PIPELINE}\n${V102_PRODUCT_HELP}`,
      ),
    );
    expect(active.output.kind === "STRUCTURED" && active.output.schema).toBe(
      TurnReaderV102ResultSchema,
    );
    expect(TURN_READER_V102.sharedInstructions).toBe(true);
    expect(TURN_READER_V102.rulesEndBefore).toBe(
      TURN_READER_V101.rulesEndBefore,
    );
  });

  it("keeps the paragraph inside the cached fixed rules, within budget", () => {
    const template = TURN_READER_V102.template;
    const end = template.indexOf(TURN_READER_V102.rulesEndBefore ?? "");
    expect(end).toBeGreaterThan(0);
    const rules = template.slice(0, end);
    expect(rules).toContain(V102_PRODUCT_HELP);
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
        recentTurns: [{ role: "USER", text: "how do I add my co-founder?" }],
        utterance: "how do I add my co-founder?",
        modality: "TEXT",
        actions: [],
        actionGroups: "Records: open_page (open a page)",
      },
    });
    expect(rendered.bundle.task).toMatch(/\/v105$/u);
    const shared = rendered.messages.filter(
      (m) => m.role === "SYSTEM" && "shared" in m && m.shared === true,
    );
    const said = shared.map((m) => m.content).join("\n");
    expect(said).toContain("PRODUCT HELP");
    expect(said).not.toContain("Zxqv");
  });

  it("names every closed value it may write, by meaning, and no word list", () => {
    for (const value of [...PRODUCT_HELP_TOPICS, ...INVITEE_ROLES]) {
      expect(V102_PRODUCT_HELP).toContain(value);
    }
    expect(V102_PRODUCT_HELP).toContain("any language");
    expect(V102_PRODUCT_HELP).toContain("follow-up");
    expect(V102_PRODUCT_HELP).toContain("never guessed");
    // No quoted trigger phrasings: the reader reads meaning, not words.
    expect(V102_PRODUCT_HELP).not.toMatch(/"[^"]+"/u);
  });

  it("reads a how-to, and an invitee with each role", () => {
    expect(
      TurnReaderV102ResultSchema.parse(
        reading({ productHelp: { topic: "TEAM_INVITE" } }),
      ).productHelp,
    ).toEqual({ topic: "TEAM_INVITE", invitee: null });
    for (const role of INVITEE_ROLES) {
      expect(
        TurnReaderV102ResultSchema.parse(
          reading({
            productHelp: {
              topic: "TEAM_INVITE",
              invitee: { emails: ["ada@fictional.capitalq.local"], role },
            },
          }),
        ).productHelp?.invitee,
      ).toEqual({ emails: ["ada@fictional.capitalq.local"], role });
    }
  });

  it("parses an older reading without the field as not stated", () => {
    expect(TurnReaderV102ResultSchema.parse(reading({})).productHelp).toBe(
      null,
    );
    expect(TurnReaderV101ResultSchema.safeParse(reading({})).success).toBe(
      true,
    );
  });

  it("a malformed value costs only itself, never the reading", () => {
    const topic = TurnReaderV102ResultSchema.parse(
      reading({ productHelp: { topic: "BILLING" } }),
    );
    expect(topic.kind).toBe("QUESTION_TO_Q");
    expect(topic.productHelp).toBeNull();
    const invitee = TurnReaderV102ResultSchema.parse(
      reading({
        productHelp: { topic: "TEAM_INVITE", invitee: { emails: [] } },
      }),
    );
    expect(invitee.productHelp).toEqual({
      topic: "TEAM_INVITE",
      invitee: null,
    });
    const role = TurnReaderV102ResultSchema.parse(
      reading({
        productHelp: {
          topic: "TEAM_INVITE",
          invitee: { emails: ["a@b.example"], role: "CEO" },
        },
      }),
    );
    expect(role.productHelp?.invitee).toEqual({
      emails: ["a@b.example"],
      role: null,
    });
  });
});
