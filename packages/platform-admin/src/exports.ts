import { crc32 } from "node:zlib";

import type {
  AdminExportDataset,
  AdminExportFormat,
} from "@capital-q/contracts";

/**
 * Console exports in several formats (decision 109; admin design §B1):
 * one table of plain text cells rendered as CSV, JSON or an Excel workbook.
 * The API reads the rows through the same permissioned queries the console
 * pages use, renders them here and records the export in the console's
 * audit before a byte leaves. Nothing here reads data or decides access.
 */

/** The most rows one export carries; the audit records when it stopped short. */
export const ADMIN_EXPORT_MAX_ROWS = 2000;

export type ExportTable = {
  /** Column headings, in order. */
  readonly columns: readonly string[];
  /** One array of cells per row, the same length as `columns`. */
  readonly rows: readonly (readonly string[])[];
};

export type RenderedExport = {
  readonly contentType: string;
  readonly fileName: string;
  readonly body: Buffer;
};

/**
 * A spreadsheet runs a cell that starts with =, +, -, @, a tab or a return
 * as a formula (CSV injection). Prefixing an apostrophe shows it as text.
 * Applied to CSV and the workbook; JSON is data, so it keeps the value.
 */
function inert(value: string): string {
  return /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
}

function csv(table: ExportTable): string {
  const cell = (value: string) => `"${inert(value).replaceAll('"', '""')}"`;
  const lines = [table.columns, ...table.rows].map((line) =>
    line.map(cell).join(","),
  );
  // A byte-order mark so Excel opens UTF-8 names correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function json(table: ExportTable, meta: ExportMeta): string {
  return `${JSON.stringify(
    {
      dataset: meta.dataset,
      exportedAt: meta.exportedAt,
      truncated: meta.truncated,
      columns: table.columns,
      rows: table.rows.map((row) =>
        Object.fromEntries(
          table.columns.map((column, index) => [column, row[index] ?? ""]),
        ),
      ),
    },
    null,
    2,
  )}\n`;
}

// --- a minimal Office Open XML workbook -------------------------------------
// One sheet of inline strings in a stored (uncompressed) zip. Written here,
// rather than through a spreadsheet library, because the console needs only
// text cells and the app should not carry a workbook engine for that.

function xml(value: string): string {
  return (
    value
      // Characters XML 1.0 cannot carry at all.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/gu, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  );
}

function columnName(index: number): string {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function sheetXml(table: ExportTable): string {
  const rows = [table.columns, ...table.rows].map((line, r) => {
    const cells = line
      .map(
        (value, c) =>
          `<c r="${columnName(c)}${String(r + 1)}" t="inlineStr"${r === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(inert(value))}</t></is></c>`,
      )
      .join("");
    return `<row r="${String(r + 1)}">${cells}</row>`;
  });
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<sheetData>${rows.join("")}</sheetData></worksheet>`
  );
}

function workbookFiles(
  table: ExportTable,
  sheetName: string,
): readonly { readonly name: string; readonly data: string }[] {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return [
    {
      name: "[Content_Types].xml",
      data:
        head +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        "</Types>",
    },
    {
      name: "_rels/.rels",
      data:
        head +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/workbook.xml",
      data:
        head +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${xml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data:
        head +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/styles.xml",
      data:
        head +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        "</styleSheet>",
    },
    { name: "xl/worksheets/sheet1.xml", data: sheetXml(table) },
  ];
}

/** A zip of stored entries (no compression): small, dependable, no library. */
export function storedZip(
  files: readonly { readonly name: string; readonly data: string }[],
): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  // 1980-01-01 00:00, the zip epoch: the content is what matters, and a
  // fixed stamp keeps the same export byte-for-byte reproducible.
  const time = 0;
  const date = (0 << 9) | (1 << 5) | 1;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.from(file.data, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

export type ExportMeta = {
  readonly dataset: AdminExportDataset;
  /** ISO instant, also the file name's date. */
  readonly exportedAt: string;
  readonly truncated: boolean;
};

const SHEET_NAMES: Readonly<Record<AdminExportDataset, string>> = {
  accounts: "Accounts",
  organisations: "Organisations",
  audit: "Audit",
};

export function renderExport(
  format: AdminExportFormat,
  table: ExportTable,
  meta: ExportMeta,
): RenderedExport {
  const stem = `capital-q-${meta.dataset}-${meta.exportedAt.slice(0, 10)}`;
  switch (format) {
    case "csv":
      return {
        contentType: "text/csv; charset=utf-8",
        fileName: `${stem}.csv`,
        body: Buffer.from(csv(table), "utf8"),
      };
    case "json":
      return {
        contentType: "application/json; charset=utf-8",
        fileName: `${stem}.json`,
        body: Buffer.from(json(table, meta), "utf8"),
      };
    case "xlsx":
      return {
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        fileName: `${stem}.xlsx`,
        body: storedZip(workbookFiles(table, SHEET_NAMES[meta.dataset])),
      };
  }
}
