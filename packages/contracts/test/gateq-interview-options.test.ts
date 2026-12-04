import { describe, expect, it } from "vitest";

import {
  DEFAULT_GATEWAY_INTERVIEW_OPTIONS,
  GatewayInterviewOptionsDtoSchema,
  GatewayInterviewOptionsSchema,
  GateqInterviewModesDtoSchema,
  GateqVideoStateDtoSchema,
} from "../src/index.js";

/** B12: interview options and the applicant's modes. */
describe("gateway interview options", () => {
  it("typing is always permitted, each option once, and the default permitted", () => {
    expect(
      GatewayInterviewOptionsSchema.safeParse(DEFAULT_GATEWAY_INTERVIEW_OPTIONS)
        .success,
    ).toBe(true);
    for (const bad of [
      { permitted: ["VOICE", "VIDEO"], defaultMode: "VOICE" },
      { permitted: ["TEXT", "TEXT"], defaultMode: "TEXT" },
      { permitted: ["TEXT", "VOICE"], defaultMode: "VIDEO" },
      { permitted: ["TEXT", "AVATAR"], defaultMode: "TEXT" },
      { permitted: ["TEXT"], defaultMode: "TEXT", extra: true },
    ])
      expect(GatewayInterviewOptionsSchema.safeParse(bad).success).toBe(false);
    expect(
      GatewayInterviewOptionsSchema.safeParse({
        permitted: ["TEXT", "VIDEO"],
        defaultMode: "VIDEO",
      }).success,
    ).toBe(true);
  });

  it("the studio DTO carries the plan standing or null", () => {
    expect(
      GatewayInterviewOptionsDtoSchema.safeParse({
        versionId: "77777777-0000-4000-8000-000000000001",
        options: DEFAULT_GATEWAY_INTERVIEW_OPTIONS,
        editable: false,
        videoPlan: null,
      }).success,
    ).toBe(true);
  });

  it("the applicant's modes name all three, with a reason when unavailable", () => {
    const dto = {
      modes: [
        { mode: "TEXT", permitted: true, available: true, reason: null },
        {
          mode: "VOICE",
          permitted: false,
          available: false,
          reason: "NOT_PERMITTED",
        },
        {
          mode: "VIDEO",
          permitted: true,
          available: false,
          reason: "LIMIT_REACHED",
        },
      ],
      defaultMode: "VIDEO",
      suggestedMode: "TEXT",
    };
    expect(GateqInterviewModesDtoSchema.safeParse(dto).success).toBe(true);
    expect(
      GateqInterviewModesDtoSchema.safeParse({
        ...dto,
        modes: dto.modes.slice(1),
      }).success,
    ).toBe(false);
  });

  it("the existing video state DTO is unchanged (older webs keep parsing it)", () => {
    expect(
      GateqVideoStateDtoSchema.safeParse({
        available: false,
        session: null,
        unavailableReason: "LIMIT_REACHED",
      }).success,
    ).toBe(false);
  });
});
