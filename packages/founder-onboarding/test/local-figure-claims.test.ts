import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { Claim, ExtractedBlock } from "@capital-q/evidence";
import type { KnowledgeWriteGate } from "@capital-q/q-knowledge";

import {
  createFinancialKnowledgeRecorder,
  extractLocalFigures,
  localFigureOf,
  localFigureRefs,
} from "../src/index.js";
import {
  documentFigureClaimInput,
  recordKeptDocumentFigure,
  type DocumentFigureClaimEvidence,
} from "../src/integration/document-figure-claim.js";
import type { LocalFigureProvenance } from "../src/local-figures/provenance.js";

/**
 * A8, financial documents (model-free): a founder's spreadsheet is read by
 * code into figures they confirm; a figure they keep unchanged becomes the
 * company's dated USER_CLAIM / DOCUMENT_SUPPORTED claim at its sheet and
 * cell, beside (never over) a different figure already recorded.
 */

const COMPANY = "11111111-1111-4111-8111-111111111111";
const OTHER_COMPANY = "11111111-1111-4111-8111-111111111112";
const DOC = "44444444-4444-4444-8444-444444444444";
const VERSION = "55555555-5555-4555-8555-555555555555";
const USER = "66666666-6666-4666-8666-666666666666";

function sheet(
  rows: readonly (readonly string[])[],
  range: string,
  name = "P&L",
): ExtractedBlock {
  return {
    kind: "spreadsheet_range",
    sheet: name,
    range,
    rows: rows.map((row) => [...row]),
    locator: { index: 0, sheet: name, range },
  };
}

// B2:E7 on sheet "P&L": a stated currency and scale, two actual months and
// a forecast month, a blank cash cell for September.
const MODEL = sheet(
  [
    ["USD '000", "Aug 2026", "Sep 2026", "Oct 2026"],
    ["", "Actual", "Actual", "Forecast"],
    ["MRR", "48", "51.5", "60"],
    ["Net burn", "(61)", "(65)", "(70)"],
    ["Closing cash", "375", "", "240"],
    ["Gross margin %", "61%", "63%", "65%"],
  ],
  "B2:E7",
);

const read = (blocks: readonly ExtractedBlock[]) =>
  extractLocalFigures(blocks).candidates;

describe("figures read by code from a spreadsheet", () => {
  it("reads the latest actual month at its sheet and A1 cell, in the stated currency and units", () => {
    const candidates = read([MODEL]);
    const mrr = candidates.find((c) => c.measure === "monthly_revenue");
    expect(mrr).toMatchObject({
      value: { kind: "MONEY", amount: "51500", currency: "USD" },
      period: { granularity: "MONTH", key: "2026-09" },
      cell: "51.5",
      locator: { sheet: "P&L", cell: "D4", row: 3, column: 3 },
    });
    expect(candidates.find((c) => c.measure === "net_burn")).toMatchObject({
      value: { kind: "MONEY", amount: "65000", currency: "USD" },
      locator: { cell: "D5" },
    });
    expect(candidates.find((c) => c.measure === "gross_margin")).toMatchObject({
      value: { kind: "PERCENT", value: "63" },
      locator: { cell: "D7" },
    });
  });

  it("never claims the forecast column as an actual", () => {
    const candidates = read([MODEL]);
    expect(candidates.some((c) => c.period.key === "2026-10")).toBe(false);
    expect(JSON.stringify(candidates)).not.toContain('"60000"');
  });

  it("keeps a blank cell unknown: no figure, never zero", () => {
    const cash = read([MODEL]).find((c) => c.measure === "cash_balance");
    // September is blank: nothing is offered for it, not 0 and not August.
    expect(cash).toBeUndefined();
  });

  it("offers no money figure whose currency is not stated", () => {
    const bare = sheet(
      [
        ["Metric", "Aug 2026", "Sep 2026"],
        ["MRR", "48,000", "51,000"],
      ],
      "A1:C2",
    );
    expect(read([bare]).filter((c) => c.measure === "monthly_revenue")).toEqual(
      [],
    );
  });

  it("names no cell when the window skipped empty rows (the row is not known)", () => {
    const gappy = sheet(
      [
        ["USD", "Aug 2026", "Sep 2026"],
        ["MRR", "48,000", "51,000"],
      ],
      // Two grid rows over a four-row range: rows were left out.
      "A1:C4",
    );
    const mrr = read([gappy]).find((c) => c.measure === "monthly_revenue");
    expect(mrr?.locator).toMatchObject({ sheet: "P&L", cell: null });
  });

  it("carries the sheet, cell and the cell's own text on the offer", () => {
    const mrr = read([MODEL]).find((c) => c.measure === "monthly_revenue");
    const figure = localFigureOf(
      localFigureRefs(mrr ?? (undefined as never), {
        documentId: DOC,
        documentVersionId: VERSION,
      }),
    );
    expect(figure?.cellAt).toEqual({
      page: null,
      sheet: "P&L",
      cell: "D4",
      text: "51.5",
    });
  });
});

function provenance(
  overrides: Partial<LocalFigureProvenance> = {},
): LocalFigureProvenance {
  return {
    measuresVersion: "FINANCIAL_MEASURES_v1",
    measure: "monthly_revenue",
    period: { granularity: "MONTH", key: "2026-09", asOf: null, label: "" },
    currency: "USD",
    confidence: "HIGH",
    documentId: DOC,
    documentVersionId: VERSION,
    where: null,
    cellAt: { page: null, sheet: "P&L", cell: "D4", text: "51.5" },
    ...overrides,
  };
}

const TODAY = "2026-12-06";

describe("the figure a founder kept, as a dated company claim", () => {
  it("dates a month's figure its last day, on the measure's own series", () => {
    expect(documentFigureClaimInput(provenance(), "51500", TODAY)).toEqual({
      figure: {
        // Owner decision 116: one series with the deck's "Revenue".
        metric: "REVENUE",
        value: { kind: "MONEY", amount: "51500", currency: "USD" },
        asOf: "2026-09-30",
        said: "51.5",
      },
      at: {
        documentId: DOC,
        documentVersionId: VERSION,
        page: null,
        sheet: "P&L",
        cell: "D4",
      },
    });
  });

  it("records nothing as a claim for a month not over, a quarter, no currency or a fractional runway", () => {
    const cases: [LocalFigureProvenance, string][] = [
      [
        provenance({
          period: {
            granularity: "MONTH",
            key: "2026-12",
            asOf: null,
            label: "",
          },
        }),
        "1",
      ],
      [
        provenance({
          period: {
            granularity: "QUARTER",
            key: "2026-Q3",
            asOf: null,
            label: "",
          },
        }),
        "1",
      ],
      [provenance({ currency: null }), "51500"],
      [provenance({ measure: "runway_months", currency: null }), "14.5"],
      [provenance({ measure: "headcount" }), "12"],
      [provenance({ cellAt: null }), "51500"],
    ];
    for (const [figure, amount] of cases) {
      expect(documentFigureClaimInput(figure, amount, TODAY)).toBeNull();
    }
  });
});

const actor = {
  userId: USER,
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
} as never;

function existing(amount: string, asOf: string): Claim {
  return {
    id: randomUUID(),
    claimKey: "financial.monthly_revenue",
    lifecycleStatus: "CURRENT",
    structuredValue: { kind: "MONEY", amount, currency: "USD", asOf },
    validFrom: null,
  } as unknown as Claim;
}

function fake(
  claims: readonly Claim[] = [],
  document: { companyId: string } | Error = { companyId: COMPANY },
) {
  const calls: { method: string; input: Record<string, unknown> }[] = [];
  let registered: Record<string, unknown> | null = null;
  const evidence: DocumentFigureClaimEvidence = {
    getDocument: () =>
      document instanceof Error
        ? Promise.reject(document)
        : Promise.resolve({
            ...document,
            id: DOC,
            title: "FY26 model",
            documentType: "FINANCIAL_MODEL",
          } as never),
    registerEvidenceSource: (command) => {
      registered = command.input;
      calls.push({ method: "source", input: registered });
      return Promise.resolve({
        id: "77777777-7777-4777-8777-777777777777",
      } as never);
    },
    getEvidenceSource: () =>
      Promise.resolve({
        id: "77777777-7777-4777-8777-777777777777",
        sourceType: "DOCUMENT",
        subjectType: "COMPANY",
        subjectId: COMPANY,
        metadata: (registered?.["metadata"] ?? {}) as never,
      } as never),
    listClaims: (query) =>
      Promise.resolve(claims.filter((c) => c.claimKey === query.claimKey)),
    createClaim: (command) => {
      calls.push({ method: "claim", input: command.input });
      return Promise.resolve({
        id: "88888888-8888-4888-8888-888888888888",
      } as never);
    },
    createEvidenceItem: (command) => {
      calls.push({ method: "item", input: command.input });
      return Promise.resolve({ id: randomUUID() } as never);
    },
    linkClaimEvidence: (command) => {
      calls.push({ method: "link", input: command.input });
      return Promise.resolve({} as never);
    },
  };
  return { evidence, calls };
}

const kept = documentFigureClaimInput(provenance(), "51500", TODAY);
const keep = (evidence: DocumentFigureClaimEvidence, companyId = COMPANY) =>
  recordKeptDocumentFigure(evidence, {
    actor,
    companyId,
    input: kept ?? (undefined as never),
    correlationId: "cor_test_local_claims",
  });

describe("recording a kept figure through the document-figure path", () => {
  it("is USER_CLAIM / DOCUMENT_SUPPORTED, founder_private, located at its sheet and cell", async () => {
    const { evidence, calls } = fake();
    await expect(keep(evidence)).resolves.toBe(
      "88888888-8888-4888-8888-888888888888",
    );
    expect(calls.find((c) => c.method === "source")?.input).toMatchObject({
      sourceType: "DOCUMENT",
      visibilityScope: "founder_private",
      sensitivityClass: "CONFIDENTIAL",
      metadata: { via: "local_figures", documentVersionId: VERSION },
    });
    expect(calls.find((c) => c.method === "claim")?.input).toMatchObject({
      claimKey: "financial.revenue",
      truthClass: "USER_CLAIM",
      evidenceStatus: "DOCUMENT_SUPPORTED",
      lifecycleStatus: "CURRENT",
      // Never wider than the founder's own: no investor reads it.
      visibilityScope: "founder_private",
      validFrom: "2026-09-30T00:00:00.000Z",
      structuredValue: {
        kind: "MONEY",
        amount: "51500",
        currency: "USD",
        asOf: "2026-09-30",
      },
    });
    expect(calls.find((c) => c.method === "item")?.input).toMatchObject({
      summary: "51.5",
      evidenceStatus: "DOCUMENT_SUPPORTED",
      locator: {
        kind: "document",
        documentVersionId: VERSION,
        sheet: "P&L",
        cell: "D4",
      },
    });
  });

  it("links the deck's Revenue for the same month as CONTRADICTS (one series, decision 116)", async () => {
    const deck = {
      ...existing("50000", "2026-09-30"),
      claimKey: "financial.revenue",
    } as Claim;
    const { evidence, calls } = fake([deck]);
    await keep(evidence);
    expect(
      calls.filter((c) => c.method === "link").map((c) => c.input),
    ).toContainEqual(
      expect.objectContaining({
        claimId: deck.id,
        relationship: "CONTRADICTS",
      }),
    );
  });

  // `existing` rows carry the legacy `financial.monthly_revenue` key: they
  // are still read as the same series, never rewritten.
  it("keeps a different figure for the same month beside it, linked CONTRADICTS; another month is history", async () => {
    const clash = existing("50000", "2026-09-30");
    const history = existing("48000", "2026-08-31");
    const { evidence, calls } = fake([clash, history]);
    await keep(evidence);
    const links = calls.filter((c) => c.method === "link").map((c) => c.input);
    expect(links).toContainEqual(
      expect.objectContaining({
        claimId: clash.id,
        relationship: "CONTRADICTS",
      }),
    );
    expect(links.some((l) => l["claimId"] === history.id)).toBe(false);
  });

  it("records the same figure once", async () => {
    const same = existing("51500", "2026-09-30");
    const { evidence, calls } = fake([same]);
    await expect(keep(evidence)).resolves.toBe(same.id);
    expect(calls.some((c) => c.method === "claim")).toBe(false);
  });

  it("writes nothing for a document of another company, or one this actor cannot see (another tenant, an investor)", async () => {
    for (const document of [
      { companyId: OTHER_COMPANY },
      new Error("DocumentNotFound"),
    ]) {
      const { evidence, calls } = fake([], document);
      await expect(keep(evidence)).resolves.toBeNull();
      expect(calls).toEqual([]);
    }
  });

  it("the knowledge the founder keeps cites the claim", async () => {
    const { evidence } = fake();
    const submitted: Parameters<KnowledgeWriteGate["submit"]>[0][] = [];
    await createFinancialKnowledgeRecorder({
      evidence,
      gate: {
        submit: (command) => {
          submitted.push(command);
          return Promise.resolve({ outcome: "PERSISTED" } as never);
        },
      },
    }).record({
      actor,
      companyId: COMPANY as never,
      sessionId: "s",
      correlationId: "cor_test_local_claims",
      claim: {
        stepKey: "F5.monthly_revenue",
        knowledgeKey: "financial.monthly_revenue",
        statement: "The founder confirmed monthly revenue.",
        structuredValue: {},
        fromDocument: {
          externalReference: "document-figure:x",
          validFrom: "2026-09-01T00:00:00.000Z",
          validTo: "2026-10-01T00:00:00.000Z",
          claim: kept ?? undefined,
        },
      },
    });
    expect(submitted[0]?.candidate).toMatchObject({
      supportingClaimIds: ["88888888-8888-4888-8888-888888888888"],
      truthClassProposal: "USER_CLAIM",
    });
  });
});

describe("a figure the founder changed before keeping it (decision 116)", () => {
  const edited = documentFigureClaimInput(provenance(), "52000", TODAY, {
    edited: true,
  });
  const keepEdited = (evidence: DocumentFigureClaimEvidence) =>
    recordKeptDocumentFigure(evidence, {
      actor,
      companyId: COMPANY,
      input: edited ?? (undefined as never),
      correlationId: "cor_test_local_claims",
    });

  it("is their own SELF_REPORTED claim; the cell is context only, never evidence", async () => {
    expect(edited).toMatchObject({
      edited: true,
      figure: { said: "Entered by the founder: 52000" },
    });
    const { evidence, calls } = fake();
    await expect(keepEdited(evidence)).resolves.toBe(
      "88888888-8888-4888-8888-888888888888",
    );
    expect(calls.find((c) => c.method === "source")?.input).toMatchObject({
      sourceType: "USER_STATEMENT",
      reliabilityClass: "USER_STATEMENT",
      visibilityScope: "founder_private",
      metadata: { edited: true, replacedSheet: "P&L", replacedCell: "D4" },
    });
    expect(calls.find((c) => c.method === "claim")?.input).toMatchObject({
      claimKey: "financial.revenue",
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      visibilityScope: "founder_private",
      structuredValue: { kind: "MONEY", amount: "52000", currency: "USD" },
    });
    const item = calls.find((c) => c.method === "item")?.input;
    expect(item).toMatchObject({
      evidenceStatus: "SELF_REPORTED",
      locator: { kind: "statement" },
    });
    expect(JSON.stringify(item?.["locator"])).not.toMatch(/D4|cell|sheet/);
  });

  it("links a different value already recorded for that month as CONTRADICTS", async () => {
    const clash = existing("51500", "2026-09-30");
    const { evidence, calls } = fake([clash]);
    await keepEdited(evidence);
    expect(
      calls.filter((c) => c.method === "link").map((c) => c.input),
    ).toContainEqual(
      expect.objectContaining({
        claimId: clash.id,
        relationship: "CONTRADICTS",
      }),
    );
  });

  it("records the same value once", async () => {
    const same = existing("52000", "2026-09-30");
    const { evidence, calls } = fake([same]);
    await expect(keepEdited(evidence)).resolves.toBe(same.id);
    expect(calls.some((c) => c.method === "claim")).toBe(false);
  });
});
