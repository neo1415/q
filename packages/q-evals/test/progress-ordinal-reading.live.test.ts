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
  gradeProgress,
  PROGRESS_CASES,
} from "../src/datasets/progress-ordinal-reading/cases.js";

/**
 * LIVE progress-comparison and ordinal reading check (C10, 5 Dec 2026).
 * The real TURN_READER (v105) reads each case once; code grades
 * `compare.basis`, that a PROGRESS reading asks no fit, and whom the
 * comparison or its `references` name. No LLM judge. Fictional companies
 * only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/progress-ordinal-reading.live.test.ts
 * CQ_PROGRESS_REPORT=<file>: the JSON summary (every case, its reading).
 * Stops before a case once the spend reaches the cap. Prints calls, tokens
 * and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_PROGRESS_REPORT"];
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
      code: `fast_classification_progress_${sensitivityClass.toLowerCase()}.v1`,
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
  for (const one of PROGRESS_CASES) {
    if (spentUsd() >= CAP_USD) break;
    const reading = await reader
      .read({
        utterance: one.said,
        recentTurns: one.recent,
        modality: one.modality,
        situation: situationHeader({
          now: new Date(NOW),
          asker: { ...ASKERS.INVESTOR, onScreen: null },
          surface: "CHAT",
          page: "HOME",
        }),
        attribution: {
          tenantId: "c0000000-0000-4000-8000-000000000001",
          userId: "b0000000-0000-4000-8000-000000000001",
          correlationId: "cor_progress_live",
        },
      })
      .catch(() => null);
    const grade = gradeProgress(one, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the progress and ordinal dataset and grader ($0, no provider)", () => {
  it("covers the replay, paraphrase, voice, other languages, a follow-up and negatives", () => {
    const ids = PROGRESS_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PROGRESS_CASES.length).toBeGreaterThanOrEqual(14);
    for (const prefix of [
      "progress-replay-",
      "progress-para-",
      "progress-voice-",
      "progress-fr-",
      "progress-es-",
      "progress-follow-",
      "progress-neg-",
      "ordinal-para-",
      "ordinal-ref-",
      "ordinal-es-",
    ]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    for (const basis of ["PROGRESS", "FIT", "NONE"] as const) {
      expect(PROGRESS_CASES.some((one) => one.basis === basis)).toBe(true);
    }
  });

  it("grades every field by code, never the words", () => {
    const want = {
      basis: "PROGRESS" as const,
      names: ["Watchly", "Ledgerfold"],
    };
    expect(
      gradeProgress(want, {
        compare: { names: ["watchly", "Ledgerfold"], basis: "PROGRESS" },
        question: { fitScope: null },
      }),
    ).toBe(true);
    // Names may come through references (a follow-up's "them").
    expect(
      gradeProgress(want, {
        compare: { names: [], basis: "PROGRESS" },
        references: [
          { named: { name: "Watchly" } },
          { named: { name: "Ledgerfold" } },
        ],
      }),
    ).toBe(true);
    // The live defect: read as a fit ranking.
    expect(
      gradeProgress(want, {
        compare: { names: ["Watchly", "Ledgerfold"], basis: "FIT" },
        question: { fitScope: "CANDIDATES" },
      }),
    ).toBe("basis FIT; fitScope CANDIDATES");
    expect(
      gradeProgress(want, {
        compare: { names: ["Watchly", "Ledgerfold"], basis: null },
      }),
    ).toBe("basis null");
    expect(gradeProgress(want, { compare: null })).toBe(
      "no comparison; not named Watchly, Ledgerfold",
    );
    expect(
      gradeProgress(
        { basis: "NONE", names: ["Acorn Grid"] },
        { references: [{ named: { name: "Acorn Grid" } }] },
      ),
    ).toBe(true);
    expect(
      gradeProgress(
        { basis: "NONE", names: ["Acorn Grid"] },
        { compare: { names: ["Acorn Grid"], basis: null } },
      ),
    ).toBe("compared");
    expect(gradeProgress(want, null)).toBe("not read");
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
              answerKind: "FOLLOW_UP",
              tool: null,
              compare: {
                count: 2,
                names: ["Watchly", "Ledgerfold"],
                basis: "PROGRESS",
              },
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(PROGRESS_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's fields survive the real parse.
    expect(results[0]?.reading?.compare?.basis).toBe("PROGRESS");
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: progress comparisons and ordinals on the real reader (TURN_READER v105)",
  () => {
    it("reads every case within $1.50", async () => {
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
        `progress-ordinal: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(PROGRESS_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
