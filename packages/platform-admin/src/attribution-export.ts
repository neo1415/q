import type { AttributionRowDto } from "@capital-q/contracts";

/**
 * The attribution ledger as spreadsheet rows for Capital Q's operators
 * (moved from the web on 4 Dec 2026, so the file is the API's). Only the
 * rows the console's ledger read returned under the operator's grant;
 * confirmed money stays an exact decimal string with its currency. Pure:
 * the caller renders the cells safely (formulas neutralised).
 */
export function attributionExportRows(
  rows: readonly AttributionRowDto[],
): readonly (readonly string[])[] {
  return [
    [
      "Relationship",
      "Company",
      "Investor",
      "Origin",
      "Began",
      "Connected",
      "Calls held",
      "Recording declined",
      "Q heard",
      "Disputed",
      "Confirmed",
      "Last activity",
    ],
    ...rows.map((row) => [
      row.relationshipId,
      row.companyName,
      row.investorName,
      row.origin,
      row.startedAt,
      row.connectedAt ?? "",
      String(row.meetingsHeld),
      String(row.recordingsDeclined),
      String(row.detected),
      String(row.disputed),
      row.confirmed
        .map((money) => `${money.currencyCode} ${money.amount}`)
        .join("; "),
      row.lastActivityAt,
    ]),
  ];
}
