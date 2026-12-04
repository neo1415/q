import { AdminExportDatasetSchema } from "@capital-q/contracts";
import { downloadAdminExport } from "@capital-q/api-client";

import { apiSession } from "@/features/q/context";

/**
 * Decision 109: a console list as CSV, JSON or an Excel workbook. The API
 * decides everything (exports.read, the dataset's read, the filters) and
 * records the export; this only carries the signed-in session there and the
 * file back. Any refusal is this route's 404.
 */
export async function GET(
  request: Request,
  { params }: { readonly params: Promise<{ readonly dataset: string }> },
): Promise<Response> {
  const notFound = () => new Response("Not found", { status: 404 });
  const dataset = AdminExportDatasetSchema.safeParse((await params).dataset);
  if (!dataset.success) return notFound();
  const session = await apiSession();
  if (session === null) return notFound();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const file = await downloadAdminExport(session, dataset.data, query).catch(
    () => null,
  );
  if (file === null) return notFound();
  return new Response(file.bytes, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName.replace(/[^A-Za-z0-9._-]/gu, "")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
