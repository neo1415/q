import {
  ApiProblemError,
  exportCompanyFundraising,
} from "@capital-q/api-client";
import {
  COMPANY_FUNDRAISING_EXPORT_FILE_NAME,
  CSV_CONTENT_TYPE,
} from "@capital-q/contracts";

import { apiSession, resolveOwnContext } from "@/features/q/context";

/**
 * The raise as a CSV (founder direction 2026-09-29: bookkeeping and
 * reports). The file is the API's (`GET /v1/companies/:id/fundraising/
 * export`, mobile 4 Dec 2026): it decides from the person's own token that
 * the company is theirs; the web only names their own company and passes
 * the file on.
 */
export async function GET(): Promise<Response> {
  const context = await resolveOwnContext();
  const session = await apiSession();
  if (context.kind !== "FOUNDER" || session === null) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const body = await exportCompanyFundraising(session, context.companyId);
    return new Response(body, {
      headers: {
        "Content-Type": CSV_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${COMPANY_FUNDRAISING_EXPORT_FILE_NAME}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    if (error instanceof ApiProblemError && error.status === 404) {
      return new Response("Not found", { status: 404 });
    }
    return new Response("Couldn't load your raise", { status: 503 });
  }
}
