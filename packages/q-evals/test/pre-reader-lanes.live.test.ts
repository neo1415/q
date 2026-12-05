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
  PRE_READER_LANE_CASES,
  gradePreReaderLane,
} from "../src/datasets/pre-reader-lanes/cases.js";

/**
 * LIVE pre-reader lanes check (audit 2026-11-13 item 1). The turns the
 * page, tab and record lanes no longer answer by words now reach the real
 * TURN_READER (v98); it reads each case once and code grades the typed
 * navigation intent (mode, negated, destination, tab), the record
 * referenced and a missing page's unknownScreen. No LLM judge. Synthetic,
 * fictional companies only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/pre-reader-lanes.live.test.ts
 * CQ_PRE_READER_LANES_REPORT=<file>: the JSON summary (every case, its reading).
 * Stops before a case once the spend reaches the cap. Prints calls, tokens
 * and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_PRE_READER_LANES_REPORT"];
const CAP_USD = 1.5;

const NOW = "2026-11-30T09:00:00.000Z";
const PROVIDER = "a1000000-0000-4000-8000-000000000004";
const READER_MODEL = "a2000000-0000-4000-8000-000000000198";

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
      id: "a3000000-0000-4000-8000-000000000198",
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
      id: `a4000000-0000-4000-8000-00000000198${String(index)}`,
      code: `fast_classification_pre_reader_lanes_${sensitivityClass.toLowerCase()}.v1`,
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
  for (const one of PRE_READER_LANE_CASES) {
    if (spentUsd() >= CAP_USD) break;
    const reading = await reader
      .read({
        utterance: one.said,
        recentTurns: one.recent,
        modality: one.modality ?? "TEXT",
        situation: situationHeader({
          now: new Date(NOW),
          asker: { ...INVESTOR, onScreen: null },
          surface: "CHAT",
          page: "HOME",
        }),
        attribution: {
          tenantId: "c0000000-0000-4000-8000-000000000001",
          userId: "b0000000-0000-4000-8000-000000000001",
          correlationId: "cor_pre_reader_lanes_live",
        },
      })
      .catch(() => null);
    const grade = gradePreReaderLane(one.expected, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the pre-reader lanes dataset and grader ($0, no provider)", () => {
  it("covers misreads, negations, paraphrases, missing pages, records, follow-ups and kept shortcuts", () => {
    const ids = PRE_READER_LANE_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PRE_READER_LANE_CASES.length).toBeGreaterThanOrEqual(18);
    for (const prefix of [
      "mis-",
      "neg-",
      "para-",
      "unk-",
      "rec-",
      "follow-",
      "keep-",
    ]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    expect(
      PRE_READER_LANE_CASES.filter((one) => one.modality === "VOICE").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("grades the typed intent, tab, record and missing page, never the words", () => {
    const go = (extra: Record<string, unknown> = {}) => ({
      navigation: {
        mode: "GO",
        negated: false,
        destination: null,
        tab: null,
        ...extra,
      },
    });
    expect(
      gradePreReaderLane({ mode: "GO", tab: "team" }, go({ tab: "team" })),
    ).toBe(true);
    expect(gradePreReaderLane({ mode: "GO", tab: "team" }, go())).toBe(
      "tab null",
    );
    expect(gradePreReaderLane({ mode: "NONE" }, go())).toBe("mode GO");
    expect(
      gradePreReaderLane(
        { mode: "GO", record: "Shiftwell" },
        { ...go(), reference: { name: "Shiftwell Health" } },
      ),
    ).toBe(true);
    expect(
      gradePreReaderLane(
        { mode: "GO", record: "Shiftwell" },
        { ...go(), reference: null },
      ),
    ).toBe("record none");
    expect(
      gradePreReaderLane(
        { mode: "GO", unknownScreen: "queue" },
        { tool: { unknownScreen: { named: "queue" } } },
      ),
    ).toBe(true);
    expect(gradePreReaderLane({ mode: "GO" }, null)).toBe("not read");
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
                kind: "THEIR_OWN_RECORDS",
                text: "show me the comparison",
              },
              aboutNamedOther: false,
              tool: null,
              navigation: { mode: "NONE", negated: false },
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(PRE_READER_LANE_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's navigation survives the real parse.
    expect(results[0]?.reading?.navigation?.mode).toBe("NONE");
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: the pre-reader lanes' turns on the real reader (TURN_READER v98)",
  () => {
    it("reads every case's navigation within $1.50", async () => {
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
        `pre-reader-lanes: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(PRE_READER_LANE_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
