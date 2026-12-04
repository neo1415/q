import { exportAdminAttribution } from "@capital-q/api-client";
import {
  ADMIN_ATTRIBUTION_EXPORT_FILE_NAME,
  CSV_CONTENT_TYPE,
} from "@capital-q/contracts";

import { apiSession } from "@/features/q/context";

/**
 * The attribution ledger as a CSV for Capital Q's operators. The file is
 * the API's (`GET /v1/admin/attribution/export`, mobile 4 Dec 2026): it
 * decides who is a platform admin; anyone else gets a 404.
 */
export async function GET(): Promise<Response> {
  const session = await apiSession();
  if (session === null) return new Response("Not found", { status: 404 });
  const body = await exportAdminAttribution(session).catch(() => null);
  if (body === null) return new Response("Not found", { status: 404 });
  return new Response(body, {
    headers: {
      "Content-Type": CSV_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${ADMIN_ATTRIBUTION_EXPORT_FILE_NAME}"`,
      "Cache-Control": "no-store",
    },
  });
}
