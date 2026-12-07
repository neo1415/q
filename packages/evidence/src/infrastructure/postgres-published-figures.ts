import { z } from "zod";

import type { DatabaseExecutor } from "@capital-q/database";

import { StructuredValueSchema } from "../contracts/index.js";
import {
  figureLabelOf,
  figureValueOf,
} from "../interpretation/figure-contradiction.js";
import {
  claimDate,
  figureSeriesKey,
  statedFigureAmountWords,
  statedFigureDateWords,
  type StatedFigureValue,
} from "../interpretation/stated-figure.js";

/**
 * ADR 0083: the figures a company published, as one investor may read
 * them. The caller has already decided the investor may see the company
 * (disclosure) and resolved their own relationship with it (Network);
 * this read names its eligibility in the WHERE clause, so nothing private
 * is fetched at all:
 *
 *   company_published, CURRENT, about this company, and either
 *   network_visible, or relationship_shared for exactly that relationship.
 *
 * Read in the company's tenant by the privileged server role (the same
 * rule cq_app's policy states in the database). Each figure is the
 * company's own statement: shown as company-stated, never scored.
 */

export type PublishedFigure = {
  readonly claimId: string;
  readonly claimKey: string;
  readonly label: string;
  readonly value: StatedFigureValue;
  readonly valueWords: string;
  readonly asOf: string | null;
  readonly dateWords: string;
  readonly evidenceStatus: string;
  /** NETWORK: every investor who can see the company; RELATIONSHIP: only them. */
  readonly audience: "NETWORK" | "RELATIONSHIP";
};

export const PUBLISHED_FIGURES_MAX = 50;

const Row = z.object({
  id: z.string().uuid(),
  claim_key: z.string(),
  structured_value: z
    .unknown()
    .transform((value) =>
      typeof value === "string" ? (JSON.parse(value) as unknown) : value,
    )
    .pipe(StructuredValueSchema.nullable()),
  valid_from: z
    .union([z.date(), z.string()])
    .nullable()
    .transform((value) =>
      value === null
        ? null
        : value instanceof Date
          ? value.toISOString()
          : value,
    ),
  evidence_status: z.string(),
  visibility_scope: z.enum(["network_visible", "relationship_shared"]),
});

export type PublishedFigureQueryPort = {
  readonly listForViewer: (query: {
    readonly companyId: string;
    /** The viewer's own relationship with the company; null: none. */
    readonly relationshipId: string | null;
  }) => Promise<readonly PublishedFigure[]>;
};

export function createPostgresPublishedFigureQueryPort(options: {
  readonly sql: DatabaseExecutor;
}): PublishedFigureQueryPort {
  const { sql } = options;
  return {
    listForViewer: async ({ companyId, relationshipId }) => {
      const rows = await sql`
        select c.id, c.claim_key, c.structured_value, c.valid_from,
               c.evidence_status, c.visibility_scope
          from evidence.claims c
         where c.subject_type = 'COMPANY'
           and c.subject_id = ${companyId}::uuid
           and c.company_published
           and c.lifecycle_status = 'CURRENT'
           and (c.visibility_scope = 'network_visible'
                or (c.visibility_scope = 'relationship_shared'
                    and c.shared_relationship_id = ${relationshipId}::uuid))
         order by c.claim_key, c.valid_from desc nulls last, c.id
         limit ${PUBLISHED_FIGURES_MAX}`;
      const out: PublishedFigure[] = [];
      for (const raw of rows) {
        const row = Row.safeParse(raw);
        if (!row.success) continue;
        const stored = {
          structuredValue: row.data.structured_value,
          validFrom: row.data.valid_from,
        };
        const value = figureValueOf(stored);
        if (value === null) continue;
        const asOf = claimDate(stored);
        const series = figureSeriesKey(row.data.claim_key);
        out.push({
          claimId: row.data.id,
          claimKey: series,
          label: figureLabelOf(series),
          value,
          valueWords: statedFigureAmountWords(value),
          asOf,
          dateWords: statedFigureDateWords(asOf),
          evidenceStatus: row.data.evidence_status,
          audience:
            row.data.visibility_scope === "network_visible"
              ? "NETWORK"
              : "RELATIONSHIP",
        });
      }
      return out;
    },
  };
}
