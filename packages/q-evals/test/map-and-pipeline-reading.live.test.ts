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
  asksForPipelineSummary,
  companiesMapAskOf,
  createQTurnReader,
  situationHeader,
  type QSituationAsker,
  type QTurnReading,
} from "@capital-q/model-gateway/q";
import { createLogger } from "@capital-q/observability";

import {
  MAP_PIPELINE_CASES,
  gradeMapPipeline,
} from "../src/datasets/map-and-pipeline-reading/cases.js";

/**
 * LIVE map-of-companies and pipeline-overview check (audit 2026-11-13
 * items 11 and 12). The real TURN_READER (v101) reads each case once; code
 * grades `map` (scope, and the names for NAMED) and `pipelineSummary`
 * (with its period) against the dataset. No LLM judge.
 * Synthetic, fictional companies only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/map-and-pipeline-reading.live.test.ts
 * CQ_MAP_PIPELINE_REPORT=<file>: the JSON summary (every case, its
 * reading). Stops before a case once the spend reaches the cap. Prints
 * calls, tokens and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_MAP_PIPELINE_REPORT"];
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
      code: `fast_classification_map_pipeline_${sensitivityClass.toLowerCase()}.v1`,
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
  for (const one of MAP_PIPELINE_CASES) {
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
          correlationId: "cor_map_pipeline_live",
        },
      })
      .catch(() => null);
    const grade = gradeMapPipeline(one.expected, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the map-and-pipeline dataset and grader ($0, no provider)", () => {
  it("covers both slices: paraphrase, voice, other languages, follow-ups and negatives", () => {
    const ids = MAP_PIPELINE_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(MAP_PIPELINE_CASES.length).toBeGreaterThanOrEqual(16);
    for (const prefix of [
      "map-para-",
      "map-voice-",
      "map-fr-",
      "map-es-",
      "map-follow-",
      "map-neg-",
      "pipe-para-",
      "pipe-voice-",
      "pipe-fr-",
      "pipe-es-",
      "pipe-follow-",
      "pipe-neg-",
    ]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    for (const scope of [
      "NAMED",
      "SHOWN",
      "PIPELINE",
      "SAVED",
      "BEST_FITS",
    ] as const) {
      expect(
        MAP_PIPELINE_CASES.some((one) => one.expected.map?.scope === scope),
      ).toBe(true);
    }
    for (const period of ["THIS_WEEK", "THIS_MONTH", null] as const) {
      expect(
        MAP_PIPELINE_CASES.some(
          (one) => one.expected.pipelineSummary?.period === period,
        ),
      ).toBe(true);
    }
    expect(
      MAP_PIPELINE_CASES.some(
        (one) =>
          one.expected.map === null && one.expected.pipelineSummary === null,
      ),
    ).toBe(true);
  });

  it("records truthfully what today's word rules decide, and no positive case is one they catch", () => {
    for (const one of MAP_PIPELINE_CASES) {
      expect(
        companiesMapAskOf(one.said, one.cardsShown ? ["shown"] : [])?.scope ??
          null,
        one.id,
      ).toBe(one.wordRule.map);
      expect(asksForPipelineSummary(one.said), one.id).toBe(
        one.wordRule.pipelineSummary,
      );
    }
    // The reading is what the eval measures: no positive case is one the
    // words already catch, and the words fire wrongly somewhere.
    expect(
      MAP_PIPELINE_CASES.filter(
        (one) =>
          (one.expected.map !== null && one.wordRule.map !== null) ||
          (one.expected.pipelineSummary !== null &&
            one.wordRule.pipelineSummary),
      ).map((one) => one.id),
    ).toEqual([]);
    expect(
      MAP_PIPELINE_CASES.filter(
        (one) =>
          (one.expected.map === null && one.wordRule.map !== null) ||
          (one.expected.pipelineSummary === null &&
            one.wordRule.pipelineSummary),
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("grades every field by code, never the words", () => {
    const named = {
      map: { scope: "NAMED" as const, names: ["Ledgerfold", "Silo Credit"] },
      pipelineSummary: null,
    };
    expect(
      gradeMapPipeline(named, {
        map: { scope: "NAMED", names: ["silo credit", "ledgerfold"] },
      }),
    ).toBe(true);
    expect(
      gradeMapPipeline(named, {
        map: { scope: "NAMED", names: ["Ledgerfold"] },
      }),
    ).toBe("map names Ledgerfold");
    expect(gradeMapPipeline(named, { map: { scope: "SHOWN" } })).toBe(
      "map SHOWN",
    );
    expect(gradeMapPipeline(named, {})).toBe("map null");
    const week = {
      map: null,
      pipelineSummary: { period: "THIS_WEEK" as const },
    };
    expect(
      gradeMapPipeline(week, { pipelineSummary: { period: "THIS_WEEK" } }),
    ).toBe(true);
    expect(gradeMapPipeline(week, { pipelineSummary: { period: null } })).toBe(
      "pipelineSummary period null",
    );
    expect(gradeMapPipeline(week, { map: { scope: "PIPELINE" } })).toBe(
      "map PIPELINE; pipelineSummary null",
    );
    expect(gradeMapPipeline(week, null)).toBe("not read");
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
              question: null,
              aboutNamedOther: false,
              answerKind: "LOOKUP",
              tool: null,
              map: { scope: "PIPELINE", names: [] },
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(MAP_PIPELINE_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's fields survive the real parse.
    expect(results[0]?.reading?.map).toEqual({ scope: "PIPELINE", names: [] });
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: a map of companies and a pipeline overview on the real reader (TURN_READER v101)",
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
        `map-and-pipeline: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(MAP_PIPELINE_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
