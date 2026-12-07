import { describe, expect, it } from "vitest";

import type { DatabaseExecutor } from "@capital-q/database";

import { createPostgresInvestabilityStore } from "../src/investability/postgres.js";

/**
 * ADR 0083 (owner decision 116): a figure the company published to
 * investors is company-stated. It is shown, labelled as such, and never
 * scored: the scoring reader (investability, which unicorn potential and
 * fit read too) names the exclusion in its WHERE clause, so a published
 * figure is never fetched for a score at all.
 */

const COMPANY = "00000000-0000-4000-8000-000000000001";

function fakeSql() {
  const queries: string[] = [];
  const sql = ((parts: TemplateStringsArray) => {
    const text = parts.join("?");
    queries.push(text);
    if (text.includes("from core.companies c")) {
      return Promise.resolve([
        {
          id: COMPANY,
          tenant_id: "00000000-0000-4000-8000-0000000000aa",
          organisation_id: "00000000-0000-4000-8000-0000000000bb",
          listed: true,
          stage_code: "seed",
          sector_codes: [],
          business_model_codes: [],
          has_description: true,
          has_website: false,
          verified: false,
          profile_updated_at: null,
        },
      ]);
    }
    return Promise.resolve([]);
  }) as unknown as DatabaseExecutor;
  return { sql, queries };
}

describe("published figures are never scored (ADR 0083)", () => {
  it("the investability claims query excludes company_published rows", async () => {
    const { sql, queries } = fakeSql();
    await createPostgresInvestabilityStore({ sql })
      .inputs(COMPANY)
      .catch(() => null);
    const claimsQuery = queries.find(
      (text) =>
        text.includes("from evidence.claims") &&
        text.includes(
          "visibility_scope in ('network_visible', 'public_external')",
        ),
    );
    expect(claimsQuery).toBeDefined();
    expect(claimsQuery).toMatch(/and not company_published/);
  });
});
