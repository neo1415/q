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
  createQTurnReader,
  situationHeader,
  type QSituationAsker,
  type QTurnReading,
} from "@capital-q/model-gateway/q";
import { createLogger } from "@capital-q/observability";

import {
  FIT_READING_CASES,
  gradeFitReading,
} from "../src/datasets/fit-reading/cases.js";

/**
 * LIVE fit-reading check (audit 2026-11-13 item 3). The real TURN_READER
 * (v98) reads each case once; code grades `question.fitScope` and
 * `question.place` against the dataset. No LLM judge. Synthetic, fictional
 * companies only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/fit-reading.live.test.ts
 * CQ_FIT_READING_REPORT=<file>: the JSON summary (every case, its reading).
 * Stops before a case once the spend reaches the cap. Prints calls, tokens
 * and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_FIT_READING_REPORT"];
const CAP_USD = 1.5;

const NOW = "2026-11-30T09:00:00.000Z";
const PROVIDER = "a1000000-0000-4000-8000-000000000004";
const READER_MODEL = "a2000000-0000-4000-8000-000000000098";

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
      id: "a3000000-0000-4000-8000-000000000098",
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
      id: `a4000000-0000-4000-8000-00000000098${String(index)}`,
      code: `fast_classification_fit_reading_${sensitivityClass.toLowerCase()}.v1`,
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

const INVESTOR: QSituationAsker = {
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
  for (const one of FIT_READING_CASES) {
    if (spentUsd() >= CAP_USD) break;
    const reading = await reader
      .read({
        utterance: one.said,
        recentTurns: one.recent,
        modality: one.modality,
        situation: situationHeader({
          now: new Date(NOW),
          asker: { ...INVESTOR, onScreen: null },
          surface: "CHAT",
          page: "HOME",
        }),
        attribution: {
          tenantId: "c0000000-0000-4000-8000-000000000001",
          userId: "b0000000-0000-4000-8000-000000000001",
          correlationId: "cor_fit_reading_live",
        },
      })
      .catch(() => null);
    const grade = gradeFitReading(one.expected, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the fit-reading dataset and grader ($0, no provider)", () => {
  it("covers paraphrase, voice, other languages, sets, follow-ups and negatives", () => {
    const ids = FIT_READING_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(FIT_READING_CASES.length).toBeGreaterThanOrEqual(18);
    for (const prefix of ["para-", "lang-", "scope-", "follow-", "neg-"]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    expect(
      FIT_READING_CASES.filter((one) => one.modality === "VOICE").length,
    ).toBeGreaterThanOrEqual(3);
    for (const scope of [
      "CANDIDATES",
      "RELATIONSHIPS",
      "SAVED",
      "PREVIOUS",
    ] as const) {
      expect(
        FIT_READING_CASES.some((one) => one.expected?.scope === scope),
      ).toBe(true);
    }
  });

  it("grades the typed set and place, never the words", () => {
    const want = { scope: "CANDIDATES" as const, place: "Kenya" };
    const read = (question: Record<string, unknown> | null) => ({
      question:
        question === null ? null : { kind: "FIT", text: "x", ...question },
    });
    expect(
      gradeFitReading(want, read({ fitScope: "CANDIDATES", place: "kenya" })),
    ).toBe(true);
    expect(
      gradeFitReading(want, read({ fitScope: "SAVED", place: "Kenya" })),
    ).toBe("scope SAVED");
    expect(
      gradeFitReading(want, read({ fitScope: "CANDIDATES", place: null })),
    ).toBe("place null");
    expect(gradeFitReading(null, read(null))).toBe(true);
    expect(gradeFitReading(null, read({ fitScope: "CANDIDATES" }))).toMatch(
      /^read FIT/u,
    );
    expect(
      gradeFitReading(
        { scope: "PREVIOUS", place: null, count: 2 },
        read({ fitScope: "PREVIOUS", count: 3 }),
      ),
    ).toBe("count 3");
    expect(gradeFitReading(want, null)).toBe("not read");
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
                kind: "FIT",
                text: "who should I back in kenya",
                fitScope: "CANDIDATES",
                place: "Kenya",
              },
              aboutNamedOther: false,
              tool: null,
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(FIT_READING_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's set and place survive the real parse.
    expect(results[0]?.reading?.question?.fitScope).toBe("CANDIDATES");
    expect(results[0]?.reading?.question?.place).toBe("Kenya");
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: the fit set and place on the real reader (TURN_READER v98)",
  () => {
    it("reads every case's set and place within $1.50", async () => {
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
        at: new Date().toISOString(),
        cases: results.length,
        passed: results.filter((r) => r.pass).length,
        calls: usage.entries.length,
        tokens: spent,
        results,
      };
      console.log(
        `fit-reading: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(FIT_READING_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
