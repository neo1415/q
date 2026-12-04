import { inflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { renderExport, storedZip, type ExportTable } from "../src/index.js";

const table: ExportTable = {
  columns: ["Name", "Email"],
  rows: [
    ['Ada "Lovelace"', "ada@fictional.capitalq.local"],
    ['=HYPERLINK("x")', "<b>&</b>"],
  ],
};
const meta = {
  dataset: "accounts" as const,
  exportedAt: "2026-12-04T10:00:00.000Z",
  truncated: false,
};

/** Reads a stored zip back: name → text. */
function unzip(buffer: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  let at = 0;
  while (buffer.readUInt32LE(at) === 0x04034b50) {
    const method = buffer.readUInt16LE(at + 8);
    const size = buffer.readUInt32LE(at + 18);
    const nameLength = buffer.readUInt16LE(at + 26);
    const extra = buffer.readUInt16LE(at + 28);
    const name = buffer.toString("utf8", at + 30, at + 30 + nameLength);
    const start = at + 30 + nameLength + extra;
    const raw = buffer.subarray(start, start + size);
    files.set(
      name,
      (method === 0 ? raw : inflateRawSync(raw)).toString("utf8"),
    );
    at = start + size;
  }
  return files;
}

describe("renderExport", () => {
  it("writes CSV with quoted cells and formulas made inert", () => {
    const out = renderExport("csv", table, meta);
    expect(out.fileName).toBe("capital-q-accounts-2026-12-04.csv");
    expect(out.contentType).toContain("text/csv");
    const text = out.body.toString("utf8");
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(text).toContain('"Ada ""Lovelace"""');
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it("writes JSON keyed by column, keeping values as they are", () => {
    const out = renderExport("json", table, { ...meta, truncated: true });
    const parsed = JSON.parse(out.body.toString("utf8")) as {
      dataset: string;
      truncated: boolean;
      rows: Record<string, string>[];
    };
    expect(parsed.dataset).toBe("accounts");
    expect(parsed.truncated).toBe(true);
    expect(parsed.rows[1]).toEqual({
      Name: '=HYPERLINK("x")',
      Email: "<b>&</b>",
    });
  });

  it("writes an Excel workbook: a valid zip with one escaped, inert sheet", () => {
    const out = renderExport("xlsx", table, meta);
    expect(out.fileName.endsWith(".xlsx")).toBe(true);
    const files = unzip(out.body);
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
    ]);
    const sheet = files.get("xl/worksheets/sheet1.xml") ?? "";
    expect(sheet).toContain("&lt;b&gt;&amp;&lt;/b&gt;");
    expect(sheet).toContain("'=HYPERLINK(&quot;x&quot;)");
    expect(sheet).toContain('r="B3"');
    expect(files.get("xl/workbook.xml")).toContain('name="Accounts"');
    // The end-of-central-directory record counts every entry.
    expect(out.body.readUInt16LE(out.body.length - 12)).toBe(6);
  });

  it("is reproducible byte for byte", () => {
    expect(storedZip([{ name: "a.txt", data: "x" }])).toEqual(
      storedZip([{ name: "a.txt", data: "x" }]),
    );
  });
});
