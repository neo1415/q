import type { CorrelationId } from "@capital-q/contracts";
import {
  DocumentIdSchema,
  EvidenceSourceIdSchema,
  recordDocumentFigure,
  statedFigureClashes,
  statedFigureKey,
  StatedFigureSchema,
  statedFigurePeriod,
  statedFigureStructuredValue,
  statedFigureWords,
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
 * figure they changed before keeping it is their statement, not the
 * document's (owner decision 116): a USER_CLAIM / SELF_REPORTED company
 * claim, its evidence their own entry, never the cell; the cell it
 * replaced is named on the source as context only. Only a month's figure is bridged: a quarter or a year is not the monthly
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
  // Owner decision 116: a month's revenue in a spreadsheet and a deck's
  // "Revenue" are one measure, on one series (`financial.revenue`), so a
  // different value for the same month links as a contradiction. Rows
  // recorded earlier under `financial.monthly_revenue` are read as the
  // same series (figureSeriesKey), never rewritten.
  monthly_revenue: { metric: "REVENUE" },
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
  /**
   * Owner decision 116: the founder changed the figure before keeping it.
   * The claim is then their own statement (SELF_REPORTED); `at` is the
   * cell it replaced, kept on the source as context, never as evidence.
   */
  readonly edited?: true | undefined;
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
  options: { readonly edited?: boolean | undefined } = {},
): DocumentFigureClaimInput | null {
  const edited = options.edited === true;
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
    // Their own entry when they changed it; the cell's own text otherwise.
    said: edited ? `Entered by the founder: ${amount}` : figure.cellAt.text,
    ...(mapped.claimKey === undefined ? {} : { claimKey: mapped.claimKey }),
  });
  if (!parsed.success) return null;
  return {
    ...(edited ? { edited: true as const } : {}),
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
  if (input.edited === true) {
    return recordEditedDocumentFigure(evidence, {
      ...command,
      documentTitle: document.title.slice(0, 200),
    });
  }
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

/**
 * Owner decision 116: a figure the founder changed before keeping it is
 * their own statement about the company (USER_CLAIM / SELF_REPORTED,
 * founder_private), its evidence their entry (a statement, no locator).
 * The document and the cell it replaced are named on the source's
 * metadata as context only: the edited value was never in that cell.
 * A different value already recorded for the same figure and date stays
 * CURRENT beside it, linked CONTRADICTS; the same value is recorded once.
 */
async function recordEditedDocumentFigure(
  evidence: DocumentFigureClaimEvidence,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly input: DocumentFigureClaimInput;
    readonly correlationId: CorrelationId;
    readonly documentTitle: string;
  },
): Promise<string | null> {
  const { actor, companyId, correlationId, input } = command;
  const figure = StatedFigureSchema.parse(input.figure);
  const { same, clashes } = await statedFigureClashes(
    evidence,
    actor,
    companyId,
    figure,
  );
  if (same !== null) return same.id;
  const metric = statedFigureKey(figure);
  const subject = { subjectType: "COMPANY" as const, subjectId: companyId };
  const source = await evidence.registerEvidenceSource({
    actor,
    correlationId,
    input: {
      sourceType: "USER_STATEMENT",
      subject,
      title: "Figure the founder changed from their financial document",
      externalReference: `${LOCAL_FIGURE_DOCUMENT_REFERENCE_PREFIX}${input.at.documentVersionId}:edited`,
      reliabilityClass: "USER_STATEMENT",
      visibilityScope: "founder_private",
      sensitivityClass: "CONFIDENTIAL",
      metadata: {
        via: "local_figures",
        edited: true,
        // Context only: where the figure they replaced was read.
        documentId: input.at.documentId,
        documentVersionId: input.at.documentVersionId,
        documentTitle: command.documentTitle,
        ...(input.at.sheet === null ? {} : { replacedSheet: input.at.sheet }),
        ...(input.at.cell === null ? {} : { replacedCell: input.at.cell }),
        ...(input.at.page === null ? {} : { replacedPage: input.at.page }),
      },
    },
  });
  const sourceId = EvidenceSourceIdSchema.parse(source.id);
  const structuredValue = statedFigureStructuredValue(figure);
  const validFrom =
    figure.asOf === null ? null : `${figure.asOf}T00:00:00.000Z`;
  const claim = await evidence.createClaim({
    actor,
    correlationId,
    input: {
      subject,
      claimType: metric.claimType,
      claimKey: metric.claimKey,
      statement: `The company's ${statedFigureWords(figure)}, as the founder stated it, changing the figure read from their document "${command.documentTitle}" (self-reported).`,
      structuredValue,
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      lifecycleStatus: "CURRENT",
      validFrom,
      sourceId,
      visibilityScope: "founder_private",
    },
  });
  const item = await evidence.createEvidenceItem({
    actor,
    correlationId,
    input: {
      sourceId,
      evidenceType: `${metric.claimType}.stated`,
      summary: figure.said,
      structuredValue,
      locator: { kind: "statement" },
      validFrom,
      evidenceStatus: "SELF_REPORTED",
      reliabilityClass: "USER_STATEMENT",
    },
  });
  for (const [claimId, relationship] of [
    [claim.id, "SUPPORTS"],
    ...clashes.map((clash) => [clash.id, "CONTRADICTS"] as const),
  ] as const) {
    await evidence.linkClaimEvidence({
      actor,
      correlationId,
      input: { claimId, evidenceItemId: item.id, relationship },
    });
  }
  return claim.id;
}
