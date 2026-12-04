import { describe, expect, it, vi } from "vitest";

import { IntakeRefusedError } from "../src/contracts/index.js";
import { createGateqInterviewModes } from "../src/interview/interview-modes.js";

/**
 * B12: the applicant's choice of interview modes. permitted (the version
 * they applied under) ≠ available (services, limits, the plan) ≠ chosen.
 */
const TOKEN = "gqs_applicant_token_000000000000001";
const application = {
  id: "00000000-0000-4000-8000-0000000000a1",
  tenantId: "00000000-0000-4000-8000-0000000000b1",
  gatewayId: "00000000-0000-4000-8000-0000000000c1",
  gatewayVersionId: "00000000-0000-4000-8000-0000000000d1",
};

function modesFor(input: {
  status?: "IN_PROGRESS" | "SUBMITTED";
  permitted: ("TEXT" | "VOICE" | "VIDEO")[];
  defaultMode: "TEXT" | "VOICE" | "VIDEO";
  video?: { available: boolean; reason: string | null } | "throws";
  voice?: { available: boolean; reason: string | null };
}) {
  const options = vi.fn(() =>
    Promise.resolve({
      permitted: input.permitted,
      defaultMode: input.defaultMode,
    }),
  );
  const service = createGateqInterviewModes({
    intake: {
      authorise: (token: string) =>
        token === TOKEN
          ? Promise.resolve({
              application: {
                ...application,
                status: input.status ?? "IN_PROGRESS",
              },
              sessionId: "s",
            } as never)
          : Promise.reject(new IntakeRefusedError("SESSION_INVALID")),
    },
    options,
    video:
      input.video === undefined
        ? undefined
        : {
            availability: () =>
              input.video === "throws"
                ? Promise.reject(new Error("down"))
                : Promise.resolve(
                    input.video as {
                      available: boolean;
                      reason: string | null;
                    },
                  ),
          },
    voice:
      input.voice === undefined
        ? undefined
        : { availability: () => Promise.resolve(input.voice as never) },
  });
  return { service, options };
}

describe("interview modes", () => {
  it("video default with plan used up: suggests voice, says why video is not available, keeps typing", async () => {
    const { service, options } = modesFor({
      permitted: ["TEXT", "VOICE", "VIDEO"],
      defaultMode: "VIDEO",
      video: { available: false, reason: "LIMIT_REACHED" },
      voice: { available: true, reason: null },
    });
    const dto = await service.modes(TOKEN);
    expect(dto).toEqual({
      modes: [
        { mode: "TEXT", permitted: true, available: true, reason: null },
        { mode: "VOICE", permitted: true, available: true, reason: null },
        {
          mode: "VIDEO",
          permitted: true,
          available: false,
          reason: "LIMIT_REACHED",
        },
      ],
      defaultMode: "VIDEO",
      suggestedMode: "VOICE",
    });
    // Options come from the applicant's own frozen version.
    expect(options).toHaveBeenCalledWith(
      expect.objectContaining({
        gatewayVersionId: application.gatewayVersionId,
      }),
    );
  });

  it("not permitted is named, and the service is not asked", async () => {
    const { service } = modesFor({
      permitted: ["TEXT"],
      defaultMode: "TEXT",
      video: "throws",
      voice: { available: true, reason: null },
    });
    const dto = await service.modes(TOKEN);
    expect(dto.modes.map((m) => [m.mode, m.available, m.reason])).toEqual([
      ["TEXT", true, null],
      ["VOICE", false, "NOT_PERMITTED"],
      ["VIDEO", false, "NOT_PERMITTED"],
    ]);
    expect(dto.suggestedMode).toBe("TEXT");
  });

  it("a failed service read or an unnamed reason is not offered; typing stays", async () => {
    const { service } = modesFor({
      permitted: ["TEXT", "VOICE", "VIDEO"],
      defaultMode: "VIDEO",
      video: "throws",
      voice: { available: false, reason: "BUSY" },
    });
    const dto = await service.modes(TOKEN);
    expect(dto.modes.map((m) => m.reason)).toEqual([
      null,
      "NOT_OFFERED",
      "NOT_OFFERED",
    ]);
    expect(dto.suggestedMode).toBe("TEXT");
  });

  it("submitted: nothing is available", async () => {
    const { service } = modesFor({
      status: "SUBMITTED",
      permitted: ["TEXT", "VOICE"],
      defaultMode: "VOICE",
      voice: { available: true, reason: null },
    });
    const dto = await service.modes(TOKEN);
    expect(dto.modes.every((m) => !m.available)).toBe(true);
  });

  it("another credential is the intake's refusal (a 404 upstream)", async () => {
    const { service } = modesFor({ permitted: ["TEXT"], defaultMode: "TEXT" });
    await expect(service.modes("gqs_forged")).rejects.toBeInstanceOf(
      IntakeRefusedError,
    );
  });
});
