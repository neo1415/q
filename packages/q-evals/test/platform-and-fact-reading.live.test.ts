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
  capitalQAsCompanyAsked,
  companyFactAskOf,
  createQTurnReader,
  situationHeader,
  type QSituationAsker,
  type QTurnReading,
} from "@capital-q/model-gateway/q";
import { createLogger } from "@capital-q/observability";

import {
  PLATFORM_FACT_CASES,
  gradePlatformFact,
} from "../src/datasets/platform-and-fact-reading/cases.js";

/**
 * LIVE platform-vs-company and one-fact check (audit 2026-11-13 items 7
 * and 8). The real TURN_READER (v100) reads each case once; code grades
 * `capitalQ`, `factAspect` (with answerKind and namedOther) against the
 * dataset. No LLM judge.
 * Synthetic, fictional companies only. PREPARED, NOT RUN.
 *
 * Off unless CQ_LIVE_MODEL_TESTS=1, ANTHROPIC_API_KEY is set and
 * CQ_LIVE_READER_MODEL names the hosted reader model (kept out of the
 * repository):
 *   CQ_LIVE_MODEL_TESTS=1 CQ_LIVE_READER_MODEL=<reader model code> \
 *     node scripts/live-model-tests.mjs packages/q-evals/test/platform-and-fact-reading.live.test.ts
 * CQ_PLATFORM_FACT_REPORT=<file>: the JSON summary (every case, its
 * reading). Stops before a case once the spend reaches the cap. Prints
 * calls, tokens and cost; never the key.
 */
const LIVE = process.env["CQ_LIVE_MODEL_TESTS"] === "1";
const KEY = process.env["ANTHROPIC_API_KEY"];
const MODEL = process.env["CQ_LIVE_READER_MODEL"];
const REPORT = process.env["CQ_PLATFORM_FACT_REPORT"];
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
      code: `fast_classification_platform_fact_${sensitivityClass.toLowerCase()}.v1`,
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
  for (const one of PLATFORM_FACT_CASES) {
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
          correlationId: "cor_platform_fact_live",
        },
      })
      .catch(() => null);
    const grade = gradePlatformFact(one.expected, reading);
    results.push({
      id: one.id,
      pass: grade === true,
      why: grade === true ? null : grade,
      reading,
    });
  }
  return { results, usage };
}

describe("the platform-and-fact dataset and grader ($0, no provider)", () => {
  it("covers both slices: paraphrase, voice, other languages, follow-ups and negatives", () => {
    const ids = PLATFORM_FACT_CASES.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PLATFORM_FACT_CASES.length).toBeGreaterThanOrEqual(16);
    for (const prefix of [
      "fact-para-",
      "fact-voice-",
      "fact-fr-",
      "fact-es-",
      "fact-follow-",
      "fact-other-",
      "fact-neg-",
      "cq-para-",
      "cq-voice-",
      "cq-fr-",
      "cq-es-",
      "cq-neg-",
    ]) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    for (const subject of ["PLATFORM", "COMPANY", null] as const) {
      expect(
        PLATFORM_FACT_CASES.some((one) => one.expected.capitalQ === subject),
      ).toBe(true);
    }
    for (const aspect of [
      "STAGE",
      "HEADQUARTERS",
      "FOUNDED",
      "WHAT",
      "OTHER",
      null,
    ] as const) {
      expect(
        PLATFORM_FACT_CASES.some((one) => one.expected.factAspect === aspect),
      ).toBe(true);
    }
  });

  it("records truthfully what today's word rules decide, and no fact case is one they catch", () => {
    for (const one of PLATFORM_FACT_CASES) {
      expect(
        capitalQAsCompanyAsked({
          text: one.said,
          investorSide: true,
          onboarding: false,
        }),
        one.id,
      ).toBe(one.wordRule.capitalQCompany);
      expect(companyFactAskOf(one.said)?.aspect ?? null, one.id).toBe(
        one.wordRule.factAspect,
      );
    }
    // The reading is what the eval measures: no fact case is one the
    // patterns already answer, and the words get Capital Q wrong somewhere.
    expect(
      PLATFORM_FACT_CASES.filter(
        (one) =>
          one.expected.factAspect !== null &&
          one.wordRule.factAspect === one.expected.factAspect,
      ).map((one) => one.id),
    ).toEqual([]);
    expect(
      PLATFORM_FACT_CASES.some(
        (one) =>
          one.wordRule.capitalQCompany !==
          (one.expected.capitalQ === "COMPANY"),
      ),
    ).toBe(true);
  });

  it("grades every field by code, never the words", () => {
    const want = {
      capitalQ: null,
      factAspect: "FOUNDED" as const,
      company: "Ledgerfold",
    };
    const right = {
      factAspect: "FOUNDED" as const,
      answerKind: "LOOKUP",
      namedOther: { name: "ledgerfold", kind: "COMPANY" },
    };
    expect(gradePlatformFact(want, right)).toBe(true);
    expect(gradePlatformFact(want, { ...right, factAspect: "STAGE" })).toBe(
      "factAspect STAGE",
    );
    expect(gradePlatformFact(want, { ...right, answerKind: "ANALYSIS" })).toBe(
      "answerKind ANALYSIS",
    );
    expect(
      gradePlatformFact(want, {
        ...right,
        namedOther: { name: "Silo Credit", kind: "COMPANY" },
      }),
    ).toBe("namedOther Silo Credit");
    expect(gradePlatformFact(want, { ...right, capitalQ: "PLATFORM" })).toBe(
      "capitalQ PLATFORM",
    );
    expect(
      gradePlatformFact(
        { capitalQ: "COMPANY", factAspect: null, company: null },
        {},
      ),
    ).toBe("capitalQ null");
    expect(gradePlatformFact(want, null)).toBe("not read");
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
              aboutNamedOther: true,
              namedOther: { name: "Ledgerfold", kind: "COMPANY" },
              answerKind: "LOOKUP",
              tool: null,
              factAspect: "FOUNDED",
            },
          },
        ],
      }),
      "reader-under-test",
    );
    expect(results).toHaveLength(PLATFORM_FACT_CASES.length);
    expect(results.filter((r) => r.reading === null).map((r) => r.id)).toEqual(
      [],
    );
    // The scripted reading's fields survive the real parse.
    expect(results[0]?.reading?.factAspect).toBe("FOUNDED");
    expect(results[0]?.pass).toBe(true);
  });
});

describe.skipIf(!LIVE || KEY === undefined || MODEL === undefined)(
  "live: Capital Q platform or company and one company fact on the real reader (TURN_READER v100)",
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
        `platform-and-fact: ${String(summary.passed)}/${String(summary.cases)} passed; calls ${String(summary.calls)}; tokens in ${String(spent.input)} (cached ${String(spent.cached)}) out ${String(spent.output)}; cost $${spent.cost.toFixed(4)}`,
      );
      for (const miss of results.filter((r) => !r.pass)) {
        console.log(`  MISS ${miss.id}: ${miss.why ?? ""}`);
      }
      if (REPORT !== undefined) {
        writeFileSync(REPORT, `${JSON.stringify(summary, null, 2)}\n`);
      }
      expect(spent.cost).toBeLessThanOrEqual(CAP_USD + 0.25);
      expect(results).toHaveLength(PLATFORM_FACT_CASES.length);
      expect(results.filter((r) => !r.pass).map((r) => r.id)).toEqual([]);
    }, 900_000);
  },
);
