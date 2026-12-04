import type { FundraisingDto } from "@capital-q/contracts";

/**
 * The raise as spreadsheet rows (founder direction 2026-09-29: bookkeeping
 * and reports; moved from the web on 4 Dec 2026 so a phone downloads the
 * same file). Only what the fundraising view already gave this founder:
 * one row per counted commitment, amounts as their exact decimal strings.
 * Pure; the caller renders the cells safely (formulas neutralised).
 */
export function fundraisingExportRows(
  view: Pick<FundraisingDto, "investors">,
): readonly (readonly string[])[] {
  return [
    ["Investor", "Amount", "Currency", "Level", "Status"],
    ...view.investors.map((investor) => [
      investor.investorName,
      investor.amount,
      investor.currencyCode,
      investor.level,
      investor.bucket === "CONFIRMED" ? "Confirmed" : "Soft",
    ]),
  ];
}
