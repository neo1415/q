// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { GatewayInterviewOptionsDto } from "@capital-q/contracts";

const saveInterviewOptionsAction = vi.fn();

vi.mock("../src/features/gateq/page/gateq-actions", () => ({
  saveInterviewOptionsAction: (...args: unknown[]) =>
    saveInterviewOptionsAction(...args) as unknown,
}));

const { GatewayInterviewOptionsPanel } =
  await import("@/features/gateq/page/gateway-interview-options");

afterEach(() => {
  cleanup();
  saveInterviewOptionsAction.mockReset();
});

const GATEWAY = "0b9f8a62-3d1e-4c55-9a43-6f2a1c7d5e10";
const dto = (
  over: Partial<GatewayInterviewOptionsDto> = {},
): GatewayInterviewOptionsDto => ({
  versionId: "1b9f8a62-3d1e-4c55-9a43-6f2a1c7d5e10",
  options: { permitted: ["TEXT", "VOICE", "VIDEO"], defaultMode: "VIDEO" },
  editable: false,
  videoPlan: {
    key: "gateq.video_interviews",
    name: "GateQ video interviews",
    description: "Video interviews.",
    kind: "MONTHLY",
    unitSingular: "video interview",
    unitPlural: "video interviews",
    included: true,
    limit: 60,
    used: 4,
    resetsAt: "2027-01-01T00:00:00.000Z",
    overridden: false,
  },
  ...over,
});

describe("B12: the gateway's interview options", () => {
  it("shows the plan's use and keeps typing always on", () => {
    render(
      <GatewayInterviewOptionsPanel
        gatewayId={GATEWAY}
        canChange
        initial={dto()}
      />,
    );
    expect(
      screen.getByText(/Video interviews this month: 4 of 60/),
    ).toBeTruthy();
    const typing = screen.getByRole("checkbox", { name: /Typing/ });
    expect((typing as HTMLInputElement).checked).toBe(true);
    expect((typing as HTMLInputElement).disabled).toBe(true);
  });

  it("a member sees them read-only, with no save", () => {
    render(
      <GatewayInterviewOptionsPanel
        gatewayId={GATEWAY}
        canChange={false}
        initial={dto()}
      />,
    );
    expect(
      (
        screen.getByRole("checkbox", {
          name: /Face to face/,
        }) as HTMLInputElement
      ).matches(":disabled"),
    ).toBe(true);
    expect(
      screen.queryByRole("button", { name: /Save interview options/ }),
    ).toBeNull();
    expect(screen.getByText(/Only an admin of your firm/)).toBeTruthy();
  });

  it("switching video off makes typing first and saves what is shown", async () => {
    saveInterviewOptionsAction.mockResolvedValue({
      ok: true,
      value: dto({
        options: { permitted: ["TEXT", "VOICE"], defaultMode: "TEXT" },
      }),
    });
    render(
      <GatewayInterviewOptionsPanel
        gatewayId={GATEWAY}
        canChange
        initial={dto()}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /Face to face/ }));
    fireEvent.click(
      screen.getByRole("button", { name: /Save interview options/ }),
    );
    await waitFor(() =>
      expect(saveInterviewOptionsAction).toHaveBeenCalledWith(GATEWAY, {
        permitted: ["TEXT", "VOICE"],
        defaultMode: "TEXT",
      }),
    );
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("is not shown when the API has no such setting", () => {
    const { container } = render(
      <GatewayInterviewOptionsPanel
        gatewayId={GATEWAY}
        canChange
        initial={null}
      />,
    );
    expect(container.innerHTML).toBe("");
  });
});
