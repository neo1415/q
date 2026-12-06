import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { PermittedContextPlan } from "@capital-q/contracts";
import type {
  QAnswerRequest,
  QConversationMessage,
  QOfferedTool,
  QRuntimeRepositories,
  QToolCallOutcome,
  QToolPort,
  QToolProposal,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import {
  createFakeModelProvider,
  createInMemoryModelUsageRepository,
  createModelGateway,
  createModelProviderRegistry,
  createStaticModelCatalog,
} from "../src/index.js";
import { OVERVIEW_INSTRUCTION } from "../src/q/compare-basis.js";
import { codeFitCardsAsked, comparisonWeighsFit } from "../src/q/fit-asked.js";
import { createModelGatewayQAnswer } from "../src/q/index.js";
import { fitFixture } from "./fit-fixture.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Live 2026-12-06 (fictional investor Savanna, typed): "tell me about
 * Ledgerfold and Watchly" -- an overview of each -- came back as mandate-fit
 * cards. The analyst read each company's fit (fit_profile) to assess them,
 * and code laid any two fits a run read out as "Fit against your mandate"
 * cards, whatever the reading asked. One company never drew cards (two
 * fits are needed), so the defect showed only for two. Replayed with a
 * fake model; no provider, no network, a fixed clock.
 */

const NOW = new Date("2026-12-06T09:00:00.000Z");
const INVESTOR_ORG = "1c4b9266-350c-409d-9582-04a0f771b8a8";
const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";
const COMPANIES: readonly [string, string][] = [
  [LEDGERFOLD, "Ledgerfold"],
  [WATCHLY, "Watchly"],
];

const offered = (name: string, toolName: string): QOfferedTool => ({
  toolName,
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name,
    description: name,
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: null,
});

const OFFERED = [
  offered("search_companies", "company.search"),
  offered("get_company", "company.get"),
  offered("read_company_figures", "company.figures.read"),
  offered("fit_profile", "fit.profile"),
];

function outcome(proposal: QToolProposal): QToolCallOutcome {
  if (proposal.name === "search_companies") {
    // Exact-name search: the one company of that name.
    const query = String(Reflect.get(proposal.arguments as object, "query"));
    return {
      callId: proposal.callId,
      toolName: "company.search",
      toolVersion: 1,
      classification: "READ_ONLY",
      status: "SUCCEEDED",
      failureCode: null,
      sensitivity: "CONFIDENTIAL",
      latencyMs: 1,
      result: {
        ok: true,
        data: {
          items: COMPANIES.filter(
            ([, name]) => name.toLowerCase() === query.trim().toLowerCase(),
          ).map(([companyId, canonicalName]) => ({
            companyId,
            canonicalName,
          })),
        },
      },
    } as unknown as QToolCallOutcome;
  }
  const companyId = String(
    Reflect.get(proposal.arguments as object, "companyId"),
  );
  const name = COMPANIES.find(([id]) => id === companyId)?.[1] ?? "?";
  const base = {
    callId: proposal.callId,
    toolVersion: 1,
    classification: "READ_ONLY",
    status: "SUCCEEDED",
    failureCode: null,
    sensitivity: "CONFIDENTIAL",
    latencyMs: 1,
  } as const;
  if (proposal.name === "get_company") {
    return {
      ...base,
      toolName: "company.get",
      result: {
        ok: true,
        data: {
          companyId,
          canonicalName: name,
          legalName: null,
          websiteUrl: null,
          foundedDate: null,
          headquartersCountry: companyId === WATCHLY ? "GH" : "NG",
          headquartersCity: companyId === WATCHLY ? "Accra" : "Lagos",
          currentStageCode: companyId === WATCHLY ? "pre_seed" : "seed",
          shortDescription: `${name} does one thing well.`,
          primaryDescription: null,
          companyStatus: "active",
          relationToYou: "SHARED",
          truthClass: "USER_CLAIM",
        },
      },
    } as unknown as QToolCallOutcome;
  }
  if (proposal.name === "read_company_figures") {
    return {
      ...base,
      toolName: "company.figures.read",
      result: { ok: true, data: { companyId, status: "NONE", figures: [] } },
    } as unknown as QToolCallOutcome;
  }
  return {
    ...base,
    ...fitFixture(
      companyId,
      name,
      companyId === LEDGERFOLD
        ? { STAGE: "STRONG", SECTOR: "STRONG", GEOGRAPHY: "STRONG" }
        : { STAGE: "PARTIAL", SECTOR: "STRONG", GEOGRAPHY: "PARTIAL" },
      companyId === LEDGERFOLD ? "STRONG_FIT" : "GOOD_FIT",
    ),
  };
}

/** The analyst assesses both: it reads each profile and each fit. */
const ANALYST_READS = {
  kind: "TOOL_CALLS" as const,
  calls: COMPANIES.flatMap(([companyId], index) => [
    {
      callId: `profile-${String(index)}`,
      name: "get_company",
      arguments: { companyId },
    },
    {
      callId: `fit-${String(index)}`,
      name: "fit_profile",
      arguments: { companyId },
    },
  ]),
};

const analystText = (answer: string) => ({
  kind: "TEXT" as const,
  text: JSON.stringify({
    answer,
    responseShape: "CONCISE",
    insufficientEvidence: false,
  }),
});

function build(said: string, answer: string) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [ANALYST_READS, analystText(answer)],
  });
  const gateway = createModelGateway({
    catalog: createStaticModelCatalog(
      testCatalog((s) => ({
        ...s,
        models: s.models.map((m) => ({ ...m, supportsTools: true })),
      })),
    ),
    registry: createModelProviderRegistry([alpha]),
    usage: createInMemoryModelUsageRepository(),
    sleep: () => Promise.resolve(),
  });
  const run = randomUUID();
  const at = NOW.toISOString();
  const messages = [
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: randomUUID(),
      runId: run,
      role: "USER",
      content: said,
      contentType: "TEXT",
      createdAt: at,
    },
  ] as unknown as QConversationMessage[];
  const executed: QToolProposal[] = [];
  const stored: { content: string; blocks?: readonly unknown[] }[] = [];
  const tools: QToolPort = {
    offer: () => Promise.resolve(OFFERED),
    execute: (proposal) => {
      executed.push(proposal);
      return Promise.resolve(outcome(proposal));
    },
  };
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (
        _tx: unknown,
        input: { content: string; blocks?: readonly unknown[] },
      ) => {
        stored.push(input);
        return Promise.resolve({
          ...messages[0],
          id: randomUUID(),
          role: "Q",
          content: input.content,
        } as QConversationMessage);
      },
      findById: () => Promise.resolve(null),
    },
    runs: { allocateEventSequence: () => Promise.resolve(2) },
    runEvents: { append: () => Promise.resolve({}) },
  } as unknown as QRuntimeRepositories;
  const seam = createModelGatewayQAnswer({
    gateway,
    repositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    tools,
    now: () => NOW,
  });
  const request = {
    runId: run,
    tenantId: TENANT,
    actorUserId: USER,
    actor: ActorContextSchema.parse({
      userId: USER,
      tenantId: TENANT,
      actorType: "HUMAN",
    }),
    correlationId: `cor_${run}`,
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: {
      runId: run,
      tenantId: TENANT,
      actor: { userId: USER },
      purpose: { capability: "ANSWER", taskClass: "GENERAL_QUESTION" },
      subjects: [],
      screen: { route: "HOME" },
      scopes: [
        { kind: "OWN_Q_CONVERSATION" },
        {
          kind: "INVESTOR_MANDATE",
          subject: {
            kind: "INVESTOR_ORGANISATION",
            investorOrganisationId: INVESTOR_ORG,
          },
        },
      ],
      denied: [],
      maxSensitivity: "CONFIDENTIAL",
    } as unknown as PermittedContextPlan,
  } as unknown as QAnswerRequest;
  return { seam, request, alpha, executed, stored };
}

const OVERVIEW =
  "Ledgerfold runs bookkeeping for small firms in Lagos and is at seed. Watchly sells loss-prevention cameras to retailers in Accra and is at pre-seed.";

/** "Tell me about A and B" as the turn reader reads it: no fit, no compare. */
const overviewReading = {
  turnKind: "QUESTION_TO_Q",
  answerKind: "LOOKUP",
  namedOther: { name: "Ledgerfold", kind: "COMPANY" },
} as const;

type Table = { rows: { label: string }[] };
const rowsOf = (blocks: readonly unknown[] | undefined) =>
  (
    (blocks ?? []).find(
      (block) => Reflect.get(block as object, "kind") === "TABLE",
    ) as Table | undefined
  )?.rows.map((row) => row.label) ?? [];

type Card = { name?: string; fit?: unknown };
const cardsIn = (blocks: readonly unknown[] | undefined) =>
  (blocks ?? []).flatMap((block) =>
    Reflect.get(block as object, "kind") === "ANSWER_CARDS"
      ? [block as { title?: string; cards: Card[] }]
      : [],
  );
const fitCardsIn = (blocks: readonly unknown[] | undefined) =>
  cardsIn(blocks).filter(
    (block) =>
      /fit/iu.test(block.title ?? "") ||
      block.cards.some((card) => card.fit !== undefined),
  );

describe("live 2026-12-06 replayed: 'tell me about Ledgerfold and Watchly'", () => {
  it("is an overview of each: no 'Fit against your mandate' cards from the fits the analyst read", async () => {
    const { seam, request, executed, stored } = build(
      "tell me about Ledgerfold and Watchly",
      OVERVIEW,
    );
    seam.warm?.(request);
    const done = await seam.answer({ ...request, ...overviewReading });
    expect(done.kind).toBe("ANSWERED");
    // The analyst did read both fits: the reads are not the defect.
    expect(executed.filter((call) => call.name === "fit_profile")).toHaveLength(
      2,
    );
    const last = stored.at(-1);
    expect(last?.content ?? "").toContain("Ledgerfold runs bookkeeping");
    expect(fitCardsIn(last?.blocks)).toEqual([]);
  });

  // The reading decides, whatever the words or language.
  for (const [said, answerKind] of [
    ["parlez-moi de Ledgerfold et de Watchly", "LOOKUP"],
    ["háblame de Ledgerfold y Watchly", "ANALYSIS"],
    ["um so what's the story with ledgerfold and watchly", "LOOKUP"],
  ] as const) {
    it(`"${said}" read as an overview (${answerKind}) draws no fit cards`, async () => {
      const { seam, request, stored } = build(said, OVERVIEW);
      seam.warm?.(request);
      await seam.answer({ ...request, ...overviewReading, answerKind });
      expect(fitCardsIn(stored.at(-1)?.blocks)).toEqual([]);
    });
  }

  it("a reading that set compare without a basis for an overview (answerKind not COMPARISON) draws no fit cards", async () => {
    const { seam, request, alpha, stored } = build(
      "tell me about Ledgerfold and Watchly",
      OVERVIEW,
    );
    seam.warm?.(request);
    await seam.answer({
      ...request,
      ...overviewReading,
      compare: { count: null, names: ["Ledgerfold", "Watchly"], basis: null },
    });
    const last = stored.at(-1);
    expect(fitCardsIn(last?.blocks)).toEqual([]);
    expect(last?.content ?? "").not.toMatch(/mandate fit|\d(?:\.\d)?\/10/iu);
    // A side-by-side overview: each company's own facts, no fit row.
    const rows = rowsOf(last?.blocks);
    expect(rows).toEqual(expect.arrayContaining(["Stage", "Traction"]));
    expect(rows).not.toContain("Mandate fit");
    const prompt = (alpha.calls.at(-1)?.request.messages ?? [])
      .map((message) =>
        typeof message.content === "string" ? message.content : "",
      )
      .join("\n");
    expect(prompt).toContain(OVERVIEW_INSTRUCTION);
  });

  it("negative: 'who's further along, Ledgerfold or Watchly?' (basis PROGRESS) is still the progress comparison", async () => {
    const { seam, request, stored } = build(
      "who's further along, Ledgerfold or Watchly?",
      "Ledgerfold is at seed; Watchly is at pre-seed.",
    );
    seam.warm?.(request);
    await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      answerKind: "COMPARISON",
      compare: {
        count: null,
        names: ["Ledgerfold", "Watchly"],
        basis: "PROGRESS",
      },
    });
    const last = stored.at(-1);
    const rows = rowsOf(last?.blocks);
    expect(rows).toEqual(expect.arrayContaining(["Stage", "Traction"]));
    expect(rows).not.toContain("Mandate fit");
    expect(fitCardsIn(last?.blocks)).toEqual([]);
  });

  it("negative: 'which fits my mandate better, Ledgerfold or Watchly?' (basis FIT) still lays out fit cards", async () => {
    const { seam, request, stored } = build(
      "which fits my mandate better, Ledgerfold or Watchly?",
      "Ledgerfold fits your mandate better than Watchly on stage and geography.",
    );
    seam.warm?.(request);
    await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      answerKind: "COMPARISON",
      compare: { count: null, names: ["Ledgerfold", "Watchly"], basis: "FIT" },
    });
    const last = stored.at(-1);
    expect(fitCardsIn(last?.blocks).length).toBeGreaterThan(0);
    expect(rowsOf(last?.blocks)).toContain("Mandate fit");
  });

  it("negative: the same FIT comparison asked in Spanish keeps its fit cards (the reading, not the words)", async () => {
    const { seam, request, stored } = build(
      "¿cuál encaja mejor con mi mandato, Ledgerfold o Watchly?",
      "Ledgerfold fits your mandate better than Watchly on stage and geography.",
    );
    seam.warm?.(request);
    await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      answerKind: "COMPARISON",
      compare: { count: null, names: ["Ledgerfold", "Watchly"], basis: "FIT" },
    });
    expect(fitCardsIn(stored.at(-1)?.blocks).length).toBeGreaterThan(0);
  });

  it("an unread turn (no reading) keeps the behaviour before: two fits read, cards laid out", async () => {
    const { seam, request, stored } = build(
      "tell me about Ledgerfold and Watchly",
      OVERVIEW,
    );
    await seam.answer(request);
    expect(fitCardsIn(stored.at(-1)?.blocks).length).toBeGreaterThan(0);
  });
});

describe("fit-asked.ts, by code", () => {
  const read = { turnKind: "QUESTION_TO_Q" } as const;

  it("code lays out fit cards only when the reading asked about fit", () => {
    // Not read: unchanged (FAKE mode, a reader that failed).
    expect(codeFitCardsAsked({})).toBe(true);
    // An overview, a lookup, an analysis without a fit ask: no.
    for (const answerKind of ["LOOKUP", "ANALYSIS", "FOLLOW_UP", undefined]) {
      expect(codeFitCardsAsked({ ...read, answerKind })).toBe(false);
    }
    // A FIT question, a FIT comparison: yes.
    expect(
      codeFitCardsAsked({ ...read, fitQuestion: { text: "x", count: null } }),
    ).toBe(true);
    expect(codeFitCardsAsked({ ...read, compare: { basis: "FIT" } })).toBe(
      true,
    );
    // A comparison with no basis named, read as a comparison: as before v105.
    expect(
      codeFitCardsAsked({
        ...read,
        answerKind: "COMPARISON",
        compare: { basis: null },
      }),
    ).toBe(true);
    // ... but no basis on an overview of several is never defaulted to FIT.
    expect(
      codeFitCardsAsked({ ...read, answerKind: "LOOKUP", compare: {} }),
    ).toBe(false);
    // Code's own sweep of a set keeps its cards (its named-only rule)...
    expect(codeFitCardsAsked({ ...read, answerKind: "LOOKUP" }, true)).toBe(
      true,
    );
    // PROGRESS is never fit, even beside a fit question or a sweep.
    expect(
      codeFitCardsAsked({ ...read, compare: { basis: "PROGRESS" } }, true),
    ).toBe(false);
    expect(
      codeFitCardsAsked({
        ...read,
        compare: { basis: "PROGRESS" },
        fitQuestion: { text: "x", count: null },
      }),
    ).toBe(false);
  });

  it("a comparison weighs fit unless PROGRESS, or no basis on an overview", () => {
    expect(comparisonWeighsFit({})).toBe(true);
    expect(comparisonWeighsFit({ compare: { basis: "FIT" } })).toBe(true);
    expect(
      comparisonWeighsFit({
        ...read,
        answerKind: "COMPARISON",
        compare: { basis: null },
      }),
    ).toBe(true);
    expect(comparisonWeighsFit({ compare: { basis: "PROGRESS" } })).toBe(false);
    expect(
      comparisonWeighsFit({
        ...read,
        answerKind: "LOOKUP",
        compare: { basis: null },
      }),
    ).toBe(false);
    // A compound turn with a comparison part keeps the comparison's fit.
    expect(
      comparisonWeighsFit({
        ...read,
        answerKind: "LOOKUP",
        askParts: [{ ask: "a", kind: "COMPARISON" }],
        compare: { basis: null },
      }),
    ).toBe(true);
  });
});
