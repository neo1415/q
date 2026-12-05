import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  createFakeModelProvider,
  createInMemoryModelUsageRepository,
  createModelGateway,
  createModelProviderRegistry,
  createStaticModelCatalog,
  type ModelCatalogSnapshot,
} from "@capital-q/model-gateway";
import { createAnthropicModelProvider } from "@capital-q/model-gateway/providers/anthropic";
import {
  asksAboutOthersInterest,
  attachedDocumentIntent,
  createQTurnReader,
  situationHeader,
  type QSituationAsker,
  type QTurnReading,
} from "@capital-q/model-gateway/q";
import { createLogger } from "@capital-q/observability";

import {
  DOCUMENT_OTHERS_CASES,
  gradeDocumentOthers,
} from "../src/datasets/document-and-others-reading/cases.js";

/**
 * LIVE document-ask and others'-activity check (audit 2026-11-13 items 5
 * and 17). The real TURN_READER (v99) reads each case once; code grades
 * `documentAsk` and `othersActivity` against the dataset. No LLM judge.
 * Synthetic, fictional companies only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/document-and-others-reading.live.test.ts
 * CQ_DOCUMENT_OTHERS_REPORT=<file>: the JSON summary (every case, its
 * reading). Stops before a case once the spend reaches the cap. Prints
 * calls, tokens and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_DOCUMENT_OTHERS_REPORT"];
const CAP_USD = 1.25;

const NOW = "2026-12-05T09:00:00.000Z";
const PROVIDER = "a1000000-0000-4000-8000-000000000005";
const READER_MODEL = "a2000000-0000-4000-8000-000000000099";

const catalogFor = (modelCode: string): ModelCatalogSnapshot => ({
  providers: [
    {
      id: PROVIDER,
      code: "anthropic",
      name: "Anthropic",
      status: "ACTIVE",
      privacyPolicyClass: "NO_TRAINING_DEFAULT_RETENTION",
      supportsZeroRetention: false,
      regionSupport: [],
      ownerApprovedCeiling: "CONFIDENTIAL",
    },
  ],
  models: [
    {
      id: READER_MODEL,
      providerId: PROVIDER,
      modelCode,
      modelFamily: "reader-under-test",
      modelType: "TEXT_GENERATION",
      status: "ACTIVE",
      contextWindow: 1_000_000,
      maxOutputTokens: 128_000,
      supportsTools: true,
      supportsStructuredOutput: true,
      supportsVision: true,
      supportsAudio: false,
      supportsRealtime: false,
      supportsPromptCache: true,
      supportsReasoning: true,
      sensitivityCeiling: "CONFIDENTIAL",
      qualityClass: "HIGH",
      latencyClass: "STANDARD",
      effectiveFrom: NOW,
      effectiveTo: null,
    },
  ],
  // Conservative stand-in prices so the cap errs on the safe side.
  prices: [
    {
      id: "a3000000-0000-4000-8000-000000000099",
      modelId: READER_MODEL,
      pricingRegion: "global",
      currency: "USD",
      inputPerMillion: 3,
      cachedInputPerMillion: 0.3,
      outputPerMillion: 15,
      effectiveFrom: NOW,
      effectiveTo: null,
    },
  ],
  routingPolicies: (["PUBLIC", "INTERNAL", "CONFIDENTIAL"] as const).map(
    (sensitivityClass, index) => ({
      id: `a4000000-0000-4000-8000-00000000099${String(index)}`,
      code: `fast_classification_document_others_${sensitivityClass.toLowerCase()}.v1`,
      taskClass: "FAST_CLASSIFICATION" as const,
      sensitivityClass,
      qualityFloor: "STANDARD" as const,
      latencyTargetMs: 9_000,
      costCeilingUsd: 0.25,
      preferredModels: [READER_MODEL],
      fallbackModels: [],
      allowFreeRouter: false,
      status: "ACTIVE" as const,
      version: 1,
    }),
  ),
  loadedAt: NOW,
});

const ASKERS: Readonly<Record<"INVESTOR" | "FOUNDER", QSituationAsker>> = {
  INVESTOR: {
    displayName: "Zino Ade",
    role: "INVESTOR",
    organisation: "Zino Aviation",
    timeZone: "Africa/Lagos",
    own: {
      kind: "INVESTOR_ORGANISATION",
      city: null,
      country: "NG",
      website: "https://zino.aero",
    },
  },
  FOUNDER: {
    displayName: "Ada Okafor",
    role: "FOUNDER",
    organisation: "Ajopot",
    timeZone: "Africa/Lagos",
    own: { kind: "COMPANY", city: "Lagos", country: "NG", website: null },
  },
};

type CaseResult = {
  id: string;
  pass: boolean;
  why: string | null;
  reading: QTurnReading | null;
};

/** Every case through the real reader on the given provider, within the cap. */
async function runCases(
  provider: Parameters<typeof createModelProviderRegistry>[0][number],
  modelCode: string,
): Promise<{
  readonly results: CaseResult[];
  readonly usage: ReturnType<typeof createInMemoryModelUsageRepository>;
}> {
  const usage = createInMemoryModelUsageRepository();
  const reader = createQTurnReader({
    gateway: createModelGateway({
      catalog: createStaticModelCatalog(catalogFor(modelCode)),
      registry: createModelProviderRegistry([provider]),
      usage,
    }),
    logger: createLogger(
      { serviceName: "q-evals-live", environment: "test" },
      { level: "silent" },
    ),
  });
  const spentUsd = () =>
    usage.entries.reduce((sum, r) => sum + (r.costUsd ?? 0), 0);
  const results: CaseResult[] = [];
  for (const one of DOCUMENT_OTHERS_CASES) {
    if (spentUsd() >= CAP_USD) break;
    const reading = await reader
      .read({
        utterance: one.said,
        recentTurns: one.recent,
        modality: one.modality,
        situation: situationHeader({
          now: new Date(NOW),
          asker: { ...ASKERS[one.side], onScreen: null },
          surface: "CHAT",
          page: "HOME",
        }),
        attribution: {
          tenantId: "c0000000-0000-4000-8000-000000000001",
          userId: "b0000000-0000-4000-8000-000000000001",
          correlationId: "cor_document_others_live",
        },
      })
      .catch(() => null);
    const grade = gradeDocumentOthers(one.expected, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the document-ask and others'-activity dataset and grader ($0, no provider)", () => {
  it("covers both slices: paraphrase, voice, other languages, follow-ups and negatives", () => {
    const ids = DOCUMENT_OTHERS_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(DOCUMENT_OTHERS_CASES.length).toBeGreaterThanOrEqual(16);
    for (const prefix of [
      "doc-para-",
      "doc-voice-",
      "doc-fr-",
      "doc-es-",
      "doc-follow-",
      "doc-neg-",
      "oth-para-",
      "oth-voice-",
      "oth-fr-",
      "oth-follow-",
      "oth-neg-",
    ]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    for (const ask of ["SUMMARY", "CRITIQUE", "QUESTION", null] as const) {
      expect(
        DOCUMENT_OTHERS_CASES.some((one) => one.expected.documentAsk === ask),
      ).toBe(true);
    }
  });

  it("records truthfully what today's word rules decide, and each asked case is one they miss", () => {
    for (const one of DOCUMENT_OTHERS_CASES) {
      expect(attachedDocumentIntent(one.said), one.id).toBe(
        one.wordRule.attachedDocument,
      );
      expect(asksAboutOthersInterest(one.said), one.id).toBe(
        one.wordRule.othersInterest,
      );
    }
    // The reading is what the eval measures: no asked case is one the
    // words already get right.
    const wordsRight = DOCUMENT_OTHERS_CASES.filter(
      (one) =>
        (one.expected.othersActivity && one.wordRule.othersInterest) ||
        (one.expected.documentAsk !== null &&
          one.expected.documentAsk !== "QUESTION" &&
          one.expected.documentAsk === one.wordRule.attachedDocument),
    );
    expect(wordsRight.map((one) => one.id)).toEqual([]);
  });

  it("grades both fields by code, never the words", () => {
    const want = { documentAsk: "CRITIQUE" as const, othersActivity: false };
    expect(gradeDocumentOthers(want, { documentAsk: "CRITIQUE" })).toBe(true);
    expect(gradeDocumentOthers(want, { documentAsk: "SUMMARY" })).toBe(
      "documentAsk SUMMARY",
    );
    expect(
      gradeDocumentOthers(want, {
        documentAsk: "CRITIQUE",
        othersActivity: true,
      }),
    ).toBe("othersActivity true");
    expect(
      gradeDocumentOthers({ documentAsk: null, othersActivity: true }, {}),
    ).toBe("othersActivity false");
    expect(gradeDocumentOthers(want, null)).toBe("not read");
  });

  it("is a valid static catalog and runs end to end on a scripted model", async () => {
    expect(() =>
      createStaticModelCatalog(catalogFor("reader-under-test")),
    ).not.toThrow();
    const { results } = await runCases(
      createFakeModelProvider({
        code: "anthropic",
        script: [
          {
            kind: "JSON",
            value: {
              kind: "QUESTION_TO_Q",
              confidence: "HIGH",
              transcript: "CLEAR",
              question: {
                kind: "ADVICE",
                text: "would a seed fund take a meeting off this deck?",
              },
              aboutNamedOther: false,
              tool: null,
              documentAsk: "CRITIQUE",
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(DOCUMENT_OTHERS_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's ask survives the real parse.
    expect(results[0]?.reading?.documentAsk).toBe("CRITIQUE");
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: the document ask and others' activity on the real reader (TURN_READER v99)",
  () => {
    it("reads every case within $1.25", async () => {
      const { results, usage } = await runCases(
        createAnthropicModelProvider({ apiKey: KEY ?? "" }),
        MODEL ?? "",
      );
      const spent = usage.entries.reduce(
        (sum, r) => ({
          input: sum.input + r.inputTokens,
          cached: sum.cached + r.cachedInputTokens,
          output: sum.output + r.outputTokens,
          cost: sum.cost + (r.costUsd ?? 0),
        }),
        { input: 0, cached: 0, output: 0, cost: 0 },
      );
      const summary = {
        cases: results.length,
        passed: results.filter((r) => r.pass).length,
        calls: usage.entries.length,
        tokens: spent,
        results,
      };
      console.log(
        `document-and-others: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(DOCUMENT_OTHERS_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
