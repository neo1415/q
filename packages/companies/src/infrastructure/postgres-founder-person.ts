import type { DatabaseExecutor } from "@capital-q/database";

import type { FounderPersonSource } from "../domain/founder-person.js";

type FounderRow = {
  user_id: string;
  name: string | null;
  business_title: string | null;
  professional_summary: string | null;
  birth_year: number | null;
  age_visibility_scope: string | null;
  building_since: number | null;
  companies_founded: number | null;
  exits: string | null;
  looking_for: string | null;
  location: string | null;
  has_facts: boolean;
};

type LineRow = {
  user_id: string;
  from_year: number | null;
  to_year: number | null;
  title: string;
  detail: string | null;
  supporting_document_id: string | null;
  visibility_scope: string;
};

function sourceOf(
  row: FounderRow & { readonly name: string },
  lines: readonly LineRow[],
): FounderPersonSource {
  return {
    name: row.name,
    businessTitle: row.business_title,
    isFounder: true,
    professionalSummary: row.professional_summary,
    // Identity verification is its own workflow (verification_claims);
    // not read here yet, so never claimed.
    identityVerified: false,
    facts: row.has_facts
      ? {
          birthYear: row.birth_year,
          ageShared: row.age_visibility_scope === "network_visible",
          buildingSince: row.building_since,
          companiesFounded: row.companies_founded,
          exits: row.exits,
          lookingFor: row.looking_for,
          location: row.location,
        }
      : null,
    background: lines.map((line) => ({
      fromYear: line.from_year,
      toYear: line.to_year,
      title: line.title,
      detail: line.detail,
      supportingDocumentId: line.supporting_document_id,
      shared: line.visibility_scope === "network_visible",
    })),
  };
}

/**
 * The founder at a position among a company's current founders (founders
 * first, then by start, as the team list orders them), with the facts and
 * background lines they keep about themselves. Server-only; the caller has
 * decided the reader may see the company's team (ADR 0041) and projects it
 * through `projectFounderPerson`.
 */
export function createPostgresFounderPersonSource(options: {
  readonly sql: DatabaseExecutor;
}) {
  /** Founders at positions `from`..`from + count - 1`, one read each for rows and lines. */
  const founders = async (company: {
    readonly tenantId: string;
    readonly companyId: string;
    readonly from: number;
    readonly count: number;
  }): Promise<
    { readonly position: number; readonly source: FounderPersonSource | null }[]
  > => {
    const rows = await options.sql<FounderRow[]>`
      select m.user_id,
             nullif(btrim(coalesce(p.display_name, concat_ws(' ', p.given_name, p.family_name))), '') as name,
             m.business_title, f.professional_summary,
             x.birth_year, x.age_visibility_scope, x.building_since, x.companies_founded,
             x.exits, x.looking_for, x.location, (x.user_id is not null) as has_facts
        from core.company_members m
        join identity.user_profiles p on p.id = m.user_id
        left join core.founder_profiles f on f.tenant_id = m.tenant_id and f.user_id = m.user_id
        left join core.founder_person_facts x on x.user_id = m.user_id
       where m.tenant_id = ${company.tenantId}
         and m.company_id = ${company.companyId}
         and m.is_current and m.is_founder
       order by m.started_at asc, m.id asc
       offset ${company.from - 1} limit ${company.count}`;
    const named = rows.filter(
      (row): row is FounderRow & { name: string } => row.name !== null,
    );
    const lines =
      named.length === 0
        ? []
        : await options.sql<LineRow[]>`
            select user_id, from_year, to_year, title, detail, supporting_document_id, visibility_scope
              from (
                select e.*, row_number() over (
                         partition by e.user_id
                         order by e.sort_order, e.from_year desc nulls last
                       ) as n
                  from core.founder_background_entries e
                 where e.user_id = any(${named.map((row) => row.user_id)}::uuid[])
              ) ranked
             where n <= 40
             order by user_id, n`;
    return rows.map((row, index) => ({
      position: company.from + index,
      source:
        row.name === null
          ? null
          : sourceOf(
              { ...row, name: row.name },
              lines.filter((line) => line.user_id === row.user_id),
            ),
    }));
  };

  return {
    founderAt: async (company: {
      readonly tenantId: string;
      readonly companyId: string;
      readonly position: number;
    }): Promise<FounderPersonSource | null> => {
      if (
        !Number.isInteger(company.position) ||
        company.position < 1 ||
        company.position > 20
      )
        return null;
      const [found] = await founders({
        tenantId: company.tenantId,
        companyId: company.companyId,
        from: company.position,
        count: 1,
      });
      return found?.source ?? null;
    },
    /**
     * The first `count` founders (at most 20), in the team's order: one read
     * for the founders and one for all their background lines, where the
     * page used to ask position by position. A founder with no name is null.
     */
    foundersUpTo: async (company: {
      readonly tenantId: string;
      readonly companyId: string;
      readonly count: number;
    }) =>
      !Number.isInteger(company.count) || company.count < 1
        ? []
        : founders({
            tenantId: company.tenantId,
            companyId: company.companyId,
            from: 1,
            count: Math.min(company.count, 20),
          }),
  };
}
