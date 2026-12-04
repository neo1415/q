import { describe, expect, it } from "vitest";

import {
  ADMIN_EXPORT_MAX_ROWS,
  type AdminGrant,
  type PlatformAdmin,
} from "@capital-q/platform-admin";

import { parseExport, runExport } from "../src/http/admin-exports.js";

const grant = (permission: string): AdminGrant =>
  ({
    userId: "b0000000-0000-4000-8000-000000000021",
    role: "operator",
    permission,
    stepUpId: null,
  }) as never;

function account(index: number) {
  return {
    userId: `a0000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    name: `Person ${String(index)}`,
    email: `person${String(index)}@fictional.capitalq.local`,
    createdAt: "2026-11-01T00:00:00.000Z",
    suspended: index === 1,
    organisations: ["Fixture Co"],
  };
}

function fakeAdmin(total: number) {
  const recorded: Parameters<PlatformAdmin["recordAction"]>[] = [];
  const listGrants: string[] = [];
  const admin = {
    listAccounts: (g: AdminGrant, query: { cursor?: string | undefined }) => {
      listGrants.push(g.permission);
      const start = query.cursor === undefined ? 0 : Number(query.cursor);
      const end = Math.min(total, start + 50);
      return Promise.resolve({
        rows: Array.from({ length: end - start }, (_, i) =>
          account(start + i + 1),
        ),
        nextCursor: end < total ? String(end) : null,
        total,
      });
    },
    listOrganisations: () =>
      Promise.resolve({ rows: [], nextCursor: null, total: 0 }),
    searchAudit: () => Promise.resolve({ rows: [], nextCursor: null }),
    recordAction: (...args: Parameters<PlatformAdmin["recordAction"]>) => {
      recorded.push(args);
      return Promise.resolve();
    },
  };
  type ExportAdmin = Pick<
    PlatformAdmin,
    "listAccounts" | "listOrganisations" | "searchAudit" | "recordAction"
  >;
  // The fakes answer only what an export reads.
  const typed: ExportAdmin = admin as never;
  return { admin: typed, recorded, listGrants };
}

describe("parseExport", () => {
  it("reads list and audit filters, and refuses anything else", () => {
    expect(parseExport("accounts", { format: "csv", q: "ada" })).toEqual({
      dataset: "accounts",
      format: "csv",
      filter: { q: "ada" },
    });
    expect(
      parseExport("audit", { format: "json", action: "export", source: "ALL" }),
    ).toEqual({
      dataset: "audit",
      format: "json",
      filter: { source: "ALL", actionPrefix: "export" },
    });
    expect(parseExport("accounts", { format: "pdf" })).toBeNull();
    expect(parseExport("people", { format: "csv" })).toBeNull();
    expect(parseExport("accounts", { format: "csv", limit: "5" })).toBeNull();
  });
});

describe("runExport", () => {
  it("follows the cursor, reads under the dataset grant and audits under the export grant", async () => {
    const { admin, recorded, listGrants } = fakeAdmin(120);
    const result = await runExport(
      admin,
      {
        exportGrant: grant("exports.read"),
        datasetGrant: grant("accounts.read"),
      },
      { dataset: "accounts", format: "json", filter: { q: "person" } },
      new Date("2026-12-04T10:00:00.000Z"),
    );
    expect(result.rows).toBe(120);
    expect(result.truncated).toBe(false);
    expect(listGrants).toEqual([
      "accounts.read",
      "accounts.read",
      "accounts.read",
    ]);
    const body = JSON.parse(result.rendered.body.toString("utf8")) as {
      rows: Record<string, string>[];
    };
    expect(body.rows[0]).toMatchObject({
      Name: "Person 1",
      Suspended: "yes",
    });
    expect(recorded).toHaveLength(1);
    const [auditGrant, action] = recorded[0] ?? [];
    expect(auditGrant?.permission).toBe("exports.read");
    expect(action).toMatchObject({
      actionType: "export.created",
      resourceType: "admin_export",
      resourceId: "accounts",
      metadata: {
        format: "json",
        rows: 120,
        truncated: false,
        filter: { q: "person" },
      },
    });
  });

  it("stops at the row cap and says so in the audit", async () => {
    const { admin, recorded } = fakeAdmin(ADMIN_EXPORT_MAX_ROWS + 75);
    const result = await runExport(
      admin,
      {
        exportGrant: grant("exports.read"),
        datasetGrant: grant("accounts.read"),
      },
      { dataset: "accounts", format: "csv", filter: {} },
    );
    expect(result.rows).toBe(ADMIN_EXPORT_MAX_ROWS);
    expect(result.truncated).toBe(true);
    expect(recorded[0]?.[1].metadata).toMatchObject({
      rows: ADMIN_EXPORT_MAX_ROWS,
      truncated: true,
    });
  });

  it("sends nothing when the audit cannot be written", async () => {
    const { admin } = fakeAdmin(3);
    const failing = {
      ...admin,
      recordAction: () => Promise.reject(new Error("audit down")),
    };
    await expect(
      runExport(
        failing,
        {
          exportGrant: grant("exports.read"),
          datasetGrant: grant("accounts.read"),
        },
        { dataset: "accounts", format: "xlsx", filter: {} },
      ),
    ).rejects.toThrow("audit down");
  });
});
