import type { CorrelationId } from "@capital-q/contracts";
import {
  DocumentIdSchema,
  EvidenceSourceIdSchema,
  recordDocumentFigure,
  StatedFigureSchema,
  statedFigurePeriod,
  type EvidenceService,
  type StatedFigure,
  type StatedFigureMetric,
} from "@capital-q/evidence";
import type { ActorContext } from "@capital-q/security";

import type { FinancialMeasureKey } from "../local-figures/measures.js";
import type { LocalFigureProvenance } from "../local-figures/provenance.js";

/**
 * A8, financial documents (model-free): a figure Capital Q's code read from
 * a founder's financial document (local figures), kept by them unchanged,
 * also becomes their dated company figure claim through the same Evidence
 * path a deck figure takes (recordDocumentFigure):
 *
 *   USER_CLAIM / DOCUMENT_SUPPORTED, founder_private, dated to the period's
 *   end, its evidence the cell's own text at its page or sheet and cell;
 *   a different value already recorded for that figure and date stays
 *   CURRENT beside it, linked CONTRADICTS; the same value is recorded once.
 *
 * The founder's Keep is the approval: nothing here runs before it. A
 * changed figure is their statement, not the document's, so it is not
 * recorded as document-supported (it stays their knowledge, as before).
 * Only a month's figure is bridged: a quarter or a year is not the monthly
 * series the other paths keep, and would read as a false contradiction.
 * A projection never reaches here (the reader offers actuals only) and a
 * date still ahead is refused again. No model is involved at any step.
 */

/** Measures that land on the company figure series the other paths keep. */
const FIGURE_OF: Readonly<
  Partial<
    Record<
      FinancialMeasureKey,
      { readonly metric: StatedFigureMetric; readonly claimKey?: string }
    >
  >
> = {
  // The measure's own series (the onboarding knowledge key, the chart's
  // monthly-revenue key), not "revenue" or "MRR": the label is not kept.
  monthly_revenue: { metric: "REVENUE", claimKey: "financial.monthly_revenue" },
  net_burn: { metric: "BURN" },
  cash_balance: { metric: "CASH" },
  runway_months: { metric: "RUNWAY" },
  gross_margin: { metric: "GROSS_MARGIN" },
};

/** Where in the document, for the claim's locator. */
export type DocumentFigureClaimAt = {
  readonly documentId: string;
  readonly documentVersionId: string;
  readonly page: number | null;
  readonly sheet: string | null;
  readonly cell: string | null;
};

export type DocumentFigureClaimInput = {
  readonly figure: StatedFigure;
  readonly at: DocumentFigureClaimAt;
};

/**
 * The figure the founder kept, as the Evidence figure shape, or null when
 * it does not fit (another measure, not a month, undated, ahead of today,
 * no currency, no cell text, or a value the series cannot hold).
 */
export function documentFigureClaimInput(
  figure: LocalFigureProvenance,
  amount: string,
  today: string,
): DocumentFigureClaimInput | null {
  const mapped = FIGURE_OF[figure.measure];
  if (mapped === undefined || figure.period.granularity !== "MONTH") {
    return null;
  }
  // A month's figure is dated its last day (every figure path's rule); a
  // stated day is itself. A month not yet over is not a figure reached.
  const asOf = figure.period.asOf ?? statedFigurePeriod(figure.period.key).asOf;
  if (asOf === null || asOf > today) return null;
  if (figure.cellAt === null) return null;
  if (figure.documentId === null || figure.documentVersionId === null) {
    return null;
  }
  const value =
    mapped.metric === "GROSS_MARGIN"
      ? { kind: "PERCENT", value: Number(amount) }
      : mapped.metric === "RUNWAY"
        ? { kind: "COUNT", value: Number(amount) }
        : figure.currency === null
          ? null
          : { kind: "MONEY", amount, currency: figure.currency };
  if (value === null) return null;
  const parsed = StatedFigureSchema.safeParse({
    metric: mapped.metric,
    value,
    asOf,
    said: figure.cellAt.text,
    ...(mapped.claimKey === undefined ? {} : { claimKey: mapped.claimKey }),
  });
  if (!parsed.success) return null;
  return {
    figure: parsed.data,
    at: {
      documentId: figure.documentId,
      documentVersionId: figure.documentVersionId,
      page: figure.cellAt.page,
      sheet: figure.cellAt.sheet,
      cell: figure.cellAt.cell,
    },
  };
}

export type DocumentFigureClaimEvidence = Pick<
  EvidenceService,
  | "getDocument"
  | "registerEvidenceSource"
  | "getEvidenceSource"
  | "listClaims"
  | "createClaim"
  | "createEvidenceItem"
  | "linkClaimEvidence"
>;

/** The provenance source per confirmation: "Capital Q's code read this version". */
export const LOCAL_FIGURE_DOCUMENT_REFERENCE_PREFIX = "local-figures:";

/**
 * Records the kept figure as the company's claim. Null (nothing recorded)
 * when the document is not this actor's company's own: its id came from a
 * suggestion's refs, so it is checked again here, never trusted.
 */
export async function recordKeptDocumentFigure(
  evidence: DocumentFigureClaimEvidence,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly input: DocumentFigureClaimInput;
    readonly correlationId: CorrelationId;
  },
): Promise<string | null> {
  const { actor, companyId, correlationId, input } = command;
  const documentId = DocumentIdSchema.safeParse(input.at.documentId);
  if (!documentId.success) return null;
  const document = await evidence
    .getDocument({ actor, documentId: documentId.data })
    .catch(() => null);
  if (document?.companyId !== companyId) return null;
  const source = await evidence.registerEvidenceSource({
    actor,
    correlationId,
    input: {
      sourceType: "DOCUMENT",
      subject: { subjectType: "COMPANY", subjectId: companyId },
      title: document.title.slice(0, 200),
      externalReference: `${LOCAL_FIGURE_DOCUMENT_REFERENCE_PREFIX}${input.at.documentVersionId}`,
      reliabilityClass: "PRIMARY_UNVERIFIED",
      // Owner 2026-10-28/29: a figure the founder confirmed is CONFIDENTIAL
      // and founder_private; the source carries the title, never content.
      visibilityScope: "founder_private",
      sensitivityClass: "CONFIDENTIAL",
      metadata: {
        via: "local_figures",
        documentId: input.at.documentId,
        documentVersionId: input.at.documentVersionId,
        documentType: document.documentType,
      },
    },
  });
  const outcome = await recordDocumentFigure(evidence, {
    actor,
    companyId,
    figure: input.figure,
    document: {
      sourceId: EvidenceSourceIdSchema.parse(source.id),
      documentId: input.at.documentId,
      documentVersionId: input.at.documentVersionId,
      page: input.at.page,
      title: document.title.slice(0, 200),
    },
    at: { sheet: input.at.sheet, cell: input.at.cell },
    visibilityScope: "founder_private",
    correlationId,
  });
  return outcome.claimId;
}
