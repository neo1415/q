// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const { GrowthChart } = await import("../src/features/admin/growth-chart");

afterEach(cleanup);

const days = [
  { day: "2026-12-01", people: 3, organisations: 1 },
  { day: "2026-12-02", people: 0, organisations: 0 },
  { day: "2026-12-03", people: 5, organisations: 2 },
];

describe("GrowthChart (decision 109)", () => {
  it("shows people by default, switches to organisations, and says the totals", () => {
    render(<GrowthChart days={days} />);
    expect(screen.getByText("New people per day, last 14 days")).toBeTruthy();
    expect(screen.getByText("8 in all")).toBeTruthy();
    const people = screen.getByRole("radio", { name: "People" });
    expect(people.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Organisations" }));
    expect(
      screen.getByText("New organisations per day, last 14 days"),
    ).toBeTruthy();
    expect(screen.getByText("3 in all")).toBeTruthy();
  });

  it("names every day for keyboard and screen readers, and shows both counts on focus", () => {
    render(<GrowthChart days={days} />);
    const columns = screen.getAllByRole("button", { name: /new people/ });
    expect(columns).toHaveLength(3);
    fireEvent.focus(columns[2] as Element);
    expect(screen.getByRole("status").textContent).toContain(
      "5 people · 2 organisations",
    );
  });

  it("draws no bar for a day with nobody, never a zero-height mark", () => {
    const { container } = render(<GrowthChart days={days} />);
    expect(container.querySelectorAll("svg path")).toHaveLength(2);
    // The same figures as a table.
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });
});
