// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const { PolicyEditor } = await import("../src/features/gateq/policy-editor");

/**
 * GateQ B2 (owner, 13 Nov): "Draft my GateQ rules with Q" from the
 * investor's authorised mandate. Their active mandate, in words, fills the
 * rules editor; they see and change it, Q drafts, they publish. The words
 * are the API's (`mandateDraft` on GET /v1/gateq/own-gateway/policy, item
 * 15; its rule is tested in apps/api/test/gateq-own-reads-route.test.ts).
 */
const text = [
  "We invest from pre-seed to seed stage.",
  "Our cheque is USD 250,000 to USD 1,000,000.",
  "industry: fintech.",
  "geography: Nigeria.",
  "We do not invest in online betting.",
  "We back B2B software and fintech founders in Africa.",
].join("\n");

afterEach(cleanup);

describe("their mandate, in words, for the rules editor", () => {
  it("with no rules yet, the editor starts from it, and says so", () => {
    render(<PolicyEditor hasRules={false} fromMandate={text} />);
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(text);
    expect(
      document.querySelector("[data-gateq-mandate-filled]")?.textContent,
    ).toMatch(/nothing is published until you do it/u);
  });

  it("with rules already, one button fills it in; without a mandate, none", async () => {
    render(<PolicyEditor hasRules fromMandate={text} />);
    const box = screen.getByRole<HTMLTextAreaElement>("textbox");
    expect(box.value).toBe("");
    await userEvent.click(
      screen.getByRole("button", { name: "Use my Capital Q mandate" }),
    );
    expect(box.value).toBe(text);
    cleanup();
    render(<PolicyEditor hasRules fromMandate={null} />);
    expect(
      screen.queryByRole("button", { name: "Use my Capital Q mandate" }),
    ).toBeNull();
  });
});
