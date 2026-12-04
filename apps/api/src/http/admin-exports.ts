import {
  AdminAuditExportQuerySchema,
  AdminExportDatasetSchema,
  AdminListExportQuerySchema,
  type AdminExportDataset,
  type AdminExportFormat,
} from "@capital-q/contracts";
import {
  ADMIN_EXPORT_MAX_ROWS,
  renderExport,
  type AdminGrant,
  type AdminPermission,
  type ExportTable,
  type PlatformAdmin,
} from "@capital-q/platform-admin";

/**
 * Bulk exports from the operations console (decision 109): the Accounts,
 * Organisations and Audit lists as CSV, JSON or an Excel workbook. Two
 * grants are needed: `exports.read` (a bulk download is more than a page
 * view) and the dataset's own read. Rows come from the same permissioned
 * list queries the pages use, followed by cursor, capped at
 * ADMIN_EXPORT_MAX_ROWS. The export is recorded in the console's audit with
 * its filter, format and row count before the file is sent; if recording
 * fails, nothing is sent.
 */

export const EXPORT_DATASET_PERMISSION: Readonly<
  Record<AdminExportDataset, AdminPermission>
> = {
  accounts: "accounts.read",
  organisations: "accounts.read",
  audit: "audit.read",
};

type ExportAdmin = Pick<
  PlatformAdmin,
  "listAccounts" | "listOrganisations" | "searchAudit" | "recordAction"
>;

export type ParsedExport =
  | {
      readonly dataset: "accounts" | "organisations";
      readonly format: AdminExportFormat;
      readonly filter: {
        readonly q?: string | undefined;
        readonly sort?:
          "newest" | "oldest" | "name_asc" | "name_desc" | undefined;
      };
    }
  | {
      readonly dataset: "audit";
      readonly format: AdminExportFormat;
      readonly filter: Omit<
        Parameters<PlatformAdmin["searchAudit"]>[1],
        "cursor" | "limit"
      >;
    };

/** The request's dataset and filters, or null when they are not valid. */
export function parseExport(
  datasetParam: unknown,
  query: unknown,
): ParsedExport | null {
  const dataset = AdminExportDatasetSchema.safeParse(datasetParam);
  if (!dataset.success) return null;
  if (dataset.data === "audit") {
    const parsed = AdminAuditExportQuerySchema.safeParse(query ?? {});
    if (!parsed.success) return null;
    const { format, action, ...filter } = parsed.data;
    return {
      dataset: "audit",
      format,
      filter: { ...filter, actionPrefix: action },
    };
  }
  const parsed = AdminListExportQuerySchema.safeParse(query ?? {});
  if (!parsed.success) return null;
  const { format, ...filter } = parsed.data;
  return { dataset: dataset.data, format, filter };
}

async function collect<Row>(
  read: (cursor: string | undefined) => Promise<{
    readonly rows: readonly Row[];
    readonly nextCursor: string | null;
  }>,
): Promise<{ readonly rows: readonly Row[]; readonly truncated: boolean }> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await read(cursor);
    rows.push(...page.rows);
    if (page.nextCursor === null) return { rows, truncated: false };
    if (rows.length >= ADMIN_EXPORT_MAX_ROWS) {
      return { rows: rows.slice(0, ADMIN_EXPORT_MAX_ROWS), truncated: true };
    }
    cursor = page.nextCursor;
    // A page that returns nothing but promises more would loop forever.
    if (page.rows.length === 0) {
      return { rows, truncated: true };
    }
  }
}

async function tableFor(
  admin: ExportAdmin,
  grant: AdminGrant,
  request: ParsedExport,
): Promise<{ readonly table: ExportTable; readonly truncated: boolean }> {
  switch (request.dataset) {
    case "accounts": {
      const { rows, truncated } = await collect((cursor) =>
        admin.listAccounts(grant, { ...request.filter, cursor, limit: 50 }),
      );
      return {
        truncated,
        table: {
          columns: [
            "Name",
            "Email",
            "Organisations",
            "Suspended",
            "Joined (UTC)",
            "Id",
          ],
          rows: rows.map((row) => [
            row.name ?? "",
            row.email ?? "",
            row.organisations.join("; "),
            row.suspended ? "yes" : "no",
            row.createdAt,
            row.userId,
          ]),
        },
      };
    }
    case "organisations": {
      const { rows, truncated } = await collect((cursor) =>
        admin.listOrganisations(grant, {
          ...request.filter,
          cursor,
          limit: 50,
        }),
      );
      return {
        truncated,
        table: {
          columns: [
            "Name",
            "Type",
            "Country",
            "Active members",
            "Created (UTC)",
            "Id",
          ],
          rows: rows.map((row) => [
            row.name,
            row.type,
            row.country ?? "",
            String(row.members),
            row.createdAt,
            row.organisationId,
          ]),
        },
      };
    }
    case "audit": {
      const { rows, truncated } = await collect((cursor) =>
        admin.searchAudit(grant, { ...request.filter, cursor, limit: 200 }),
      );
      return {
        truncated,
        table: {
          columns: [
            "When (UTC)",
            "Source",
            "Actor type",
            "Actor",
            "Role",
            "Authority",
            "Action",
            "Resource type",
            "Resource id",
            "Outcome",
            "Reason",
            "Break-glass",
          ],
          rows: rows.map((row) => [
            row.at,
            row.source,
            row.actorType,
            row.actorName ?? "",
            row.actorRole ?? "",
            row.authorityName ?? "",
            row.actionType,
            row.resourceType,
            row.resourceId,
            row.outcome,
            row.reason ?? "",
            row.breakGlass ? "yes" : "no",
          ]),
        },
      };
    }
  }
}

/**
 * Reads, renders and records one export. `exportGrant` proves exports.read;
 * `datasetGrant` proves the dataset's own read and is the one the rows are
 * read under.
 */
export async function runExport(
  admin: ExportAdmin,
  grants: {
    readonly exportGrant: AdminGrant;
    readonly datasetGrant: AdminGrant;
  },
  request: ParsedExport,
  now: Date = new Date(),
) {
  const { table, truncated } = await tableFor(
    admin,
    grants.datasetGrant,
    request,
  );
  const rendered = renderExport(request.format, table, {
    dataset: request.dataset,
    exportedAt: now.toISOString(),
    truncated,
  });
  // Recorded before the file leaves: an export nobody can account for is
  // the leak this audit exists to prevent.
  await admin.recordAction(grants.exportGrant, {
    actionType: "export.created",
    resourceType: "admin_export",
    resourceId: request.dataset,
    metadata: {
      format: request.format,
      rows: table.rows.length,
      truncated,
      filter: Object.fromEntries(
        Object.entries(request.filter).filter(
          ([, value]) => value !== undefined,
        ),
      ),
    },
  });
  return { rendered, rows: table.rows.length, truncated };
}
