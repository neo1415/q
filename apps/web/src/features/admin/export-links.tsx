import type { AdminExportDataset } from "@capital-q/contracts";
import { buttonClassName } from "@capital-q/ui/button";
import { Download, ICON_SIZE, ICON_STROKE } from "@capital-q/ui/icons";

import { serverTNow } from "@/features/i18n/server-now";

/**
 * Decision 109: a console list downloads as CSV, JSON or an Excel workbook,
 * with the filters on screen. Each link goes through `/admin/export/…`,
 * where the API checks exports.read and the dataset's own read and records
 * the export; showing the links only to a role that may is a courtesy.
 */

export const EXPORT_FORMAT_WORDS = [
  { format: "csv", label: "CSV", name: "Download CSV" },
  { format: "xlsx", label: "Excel", name: "Download Excel" },
  { format: "json", label: "JSON", name: "Download JSON" },
] as const;

export function exportHref(
  dataset: AdminExportDataset,
  format: (typeof EXPORT_FORMAT_WORDS)[number]["format"],
  filters: Readonly<Record<string, string | undefined>>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value.length > 0) params.set(key, value);
  }
  params.set("format", format);
  return `/admin/export/${dataset}?${params.toString()}`;
}

export function ExportLinks({
  dataset,
  filters,
}: {
  readonly dataset: AdminExportDataset;
  readonly filters: Readonly<Record<string, string | undefined>>;
}) {
  const t = serverTNow();
  return (
    <div
      role="group"
      aria-label={t("Download this list")}
      className="flex flex-wrap items-center gap-1"
      data-admin-export
    >
      <Download
        aria-hidden="true"
        size={ICON_SIZE.compact}
        strokeWidth={ICON_STROKE}
        className="text-(--cq-text-secondary)"
      />
      {EXPORT_FORMAT_WORDS.map((entry) => (
        <a
          key={entry.format}
          href={exportHref(dataset, entry.format, filters)}
          className={buttonClassName("quiet", "compact")}
          aria-label={t(entry.name)}
          download
          data-admin-export-format={entry.format}
        >
          {t(entry.label)}
        </a>
      ))}
    </div>
  );
}
