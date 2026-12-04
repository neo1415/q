/**
 * Spreadsheet downloads a client asks the API for (mobile, 4 Dec 2026;
 * were the web's own CSV routes). The response is the file itself, not a
 * JSON envelope: UTF-8 CSV, every cell quoted and spreadsheet formulas
 * neutralised. The API decides access from the verified token; an id in
 * the path is input, never proof.
 */

export const CSV_CONTENT_TYPE = "text/csv; charset=utf-8" as const;

/**
 * The founder's raise (investors, amounts, level, confirmed or soft) for
 * their own company. Another company's id is the same 404 as none.
 */
export const COMPANY_FUNDRAISING_EXPORT_PATH =
  "/v1/companies/:companyId/fundraising/export" as const;
export const COMPANY_FUNDRAISING_EXPORT_FILE_NAME = "capital-q-raise.csv";

export const companyFundraisingExportPath = (companyId: string): string =>
  COMPANY_FUNDRAISING_EXPORT_PATH.replace(
    ":companyId",
    encodeURIComponent(companyId),
  );

/**
 * Capital Q's attribution ledger for its operators (the console's
 * ledger.read); for anyone else the same 404 as every admin path.
 */
export const ADMIN_ATTRIBUTION_EXPORT_PATH =
  "/v1/admin/attribution/export" as const;
export const ADMIN_ATTRIBUTION_EXPORT_FILE_NAME = "capital-q-attribution.csv";
