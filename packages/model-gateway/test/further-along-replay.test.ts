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
import {
  comparisonReads,
  comparisonRedone,
  keepsPreparedCompare,
  PROGRESS_INSTRUCTION,
  progressComparisonAsked,
} from "../src/q/compare-basis.js";
import {
  comparisonFactStatement,
  comparisonTableBlock,
  comparisonVerdict,
} from "../src/q/compare-table.js";
import { createRunCompanies } from "../src/q/card-subjects.js";
import { createModelGatewayQAnswer } from "../src/q/index.js";
import { fitFixture } from "./fit-fixture.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Live 2026-12-05, production 9c747be44, fictional investor Savanna, typed.
 * Turn 1 "tell me about Watchly and Ledgerfold"; turn 2 "which of them is
 * further along?". "Them" bound to the two, but the answer was a
 * mandate-fit ranking (Ledgerfold 9.2/10 first, fit cards): every
 * comparison read fit_profile, opened with code's fit verdict and laid the
 * fits out as cards. Replayed with a fake model; no provider, no network,
 * a fixed clock.
 */

const NOW = new Date("2026-12-05T21:30:00.000Z");
const INVESTOR_ORG = "1c4b9266-350c-409d-9582-04a0f771b8a8";
const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";
const SHOWN: readonly [string, string][] = [
  [WATCHLY, "Watchly"],
  [LEDGERFOLD, "Ledgerfold"],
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
  offered("get_company", "company.get"),
  offered("read_company_figures", "company.figures.read"),
  offered("fit_profile", "fit.profile"),
];

function outcome(proposal: QToolProposal): QToolCallOutcome {
  const companyId = String(
    Reflect.get(proposal.arguments as object, "companyId"),
  );
  const name = SHOWN.find(([id]) => id === companyId)?.[1] ?? "?";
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
    // Ledgerfold states its MRR; Watchly states none (unknown stays unknown).
    return {
      ...base,
      toolName: "company.figures.read",
      result: {
        ok: true,
        data:
          companyId === LEDGERFOLD
            ? {
                companyId,
                status: "AVAILABLE",
                figures: [
                  {
                    key: "mrr",
                    statement: "MRR of $42,000",
                    asOf: "2026-10-31",
                    truthClass: "USER_CLAIM",
                    evidenceStatus: "SELF_REPORTED",
                    lifecycleStatus: "CURRENT",
                  },
                ],
              }
            : { companyId, status: "NONE", figures: [] },
      },
    } as unknown as QToolCallOutcome;
  }
  return {
    ...base,
    ...fitFixture(
      companyId,
      name,
      companyId === LEDGERFOLD
        ? {
            STAGE: "STRONG",
            SECTOR: "STRONG",
            GEOGRAPHY: "STRONG",
            CHEQUE_SIZE: "STRONG",
          }
        : { STAGE: "PARTIAL", SECTOR: "STRONG", GEOGRAPHY: "PARTIAL" },
      companyId === LEDGERFOLD ? "STRONG_FIT" : "GOOD_FIT",
    ),
  };
}

function build(said: string) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [
      {
        kind: "JSON",
        value: {
          answer:
            "Ledgerfold is further along on what each states: it is at seed with a stated MRR of $42,000, while Watchly is at pre-seed and states no traction figure.",
          responseShape: "CONCISE",
          insufficientEvidence: false,
        },
      },
    ],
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
  const conversation = randomUUID();
  const at = NOW.toISOString();
  const messages = [
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: conversation,
      runId: randomUUID(),
      role: "USER",
      content: "tell me about Watchly and Ledgerfold",
      contentType: "TEXT",
      createdAt: at,
    },
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: conversation,
      runId: randomUUID(),
      role: "Q",
      content:
        "Watchly builds asset tracking in Accra; Ledgerfold runs bookkeeping for small firms in Lagos. Both are on screen.",
      contentType: "TEXT",
      blocks: [
        {
          kind: "ANSWER_CARDS",
          cards: SHOWN.map(([companyId, name]) => ({
            name,
            subject: { kind: "COMPANY", companyId },
          })),
        },
      ],
      createdAt: at,
    },
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: conversation,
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
          ...messages[2],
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

/** The reading of "which of them is further along?" under v105. */
const reading = (basis: "FIT" | "PROGRESS" | null) =>
  ({
    turnKind: "QUESTION_TO_Q",
    answerKind: "COMPARISON",
    referencedCompanyIds: [WATCHLY, LEDGERFOLD],
    compare: { count: null, names: [], basis },
  }) as const;

type Table = {
  columns: { label: string }[];
  rows: { label: string; cells: string[] }[];
};
const tableIn = (blocks: readonly unknown[] | undefined) =>
  (blocks ?? []).find(
    (block) => Reflect.get(block as object, "kind") === "TABLE",
  ) as Table | undefined;
const cardsIn = (blocks: readonly unknown[] | undefined) =>
  (blocks ?? []).filter(
    (block) => Reflect.get(block as object, "kind") === "ANSWER_CARDS",
  );
const fitReads = (executed: readonly QToolProposal[]) =>
  executed.filter((call) => call.name === "fit_profile");
const promptOf = (alpha: ReturnType<typeof build>["alpha"]) =>
  (alpha.calls.at(-1)?.request.messages ?? [])
    .map((message) =>
      typeof message.content === "string" ? message.content : "",
    )
    .join("\n");

describe("Savanna 2026-12-05 replayed: 'which of them is further along?'", () => {
  it("is a progress comparison: no fit read, no fit row, verdict or cards; stage and traction with their labels", async () => {
    const { seam, request, alpha, executed, stored } = build(
      "which of them is further along?",
    );
    // The prepare is warmed on the words, before the turn is read.
    seam.warm?.(request);
    const done = await seam.answer({ ...request, ...reading("PROGRESS") });
    expect(done.kind).toBe("ANSWERED");
    expect(fitReads(executed)).toEqual([]);
    const last = stored.at(-1);
    const table = tableIn(last?.blocks);
    expect(table?.columns.map((column) => column.label)).toEqual([
      "Watchly",
      "Ledgerfold",
    ]);
    const labels = table?.rows.map((row) => row.label) ?? [];
    expect(labels).toEqual(
      expect.arrayContaining(["Stage", "Traction", "Team"]),
    );
    expect(labels).not.toContain("Mandate fit");
    expect(labels).not.toContain("Cheque fit");
    const traction = table?.rows.find((row) => row.label === "Traction");
    // Self-reported stays self-reported; Watchly's unknown stays empty.
    expect(traction?.cells[1]).toMatch(/MRR of \$42,000 \(company-stated/u);
    expect(traction?.cells[0]).toBe("");
    expect(cardsIn(last?.blocks)).toEqual([]);
    expect(last?.content ?? "").not.toMatch(
      /mandate fit|\d(?:\.\d)?\/10|leads:/iu,
    );
    const prompt = promptOf(alpha);
    expect(prompt).toContain(PROGRESS_INSTRUCTION);
    expect(prompt).not.toMatch(/VERDICT, if they ask which is better/u);
  });

  // The same reading, whatever the words: code decides nothing from them.
  for (const [said, spoken] of [
    ["which one has more traction so far?", false],
    ["um which of the two is like more established", true],
    ["laquelle des deux est la plus avancée ?", false],
    ["¿cuál de las dos está más avanzada?", false],
    ["and who has more paying customers?", false],
  ] as const) {
    it(`a paraphrase, "${said}", is the same progress comparison`, async () => {
      const { seam, request, executed, stored } = build(said);
      seam.warm?.(request);
      await seam.answer({
        ...request,
        ...reading("PROGRESS"),
        ...(spoken ? { spoken: true } : {}),
      });
      expect(fitReads(executed)).toEqual([]);
      const last = stored.at(-1);
      expect(tableIn(last?.blocks)?.rows.map((row) => row.label)).not.toContain(
        "Mandate fit",
      );
      expect(cardsIn(last?.blocks)).toEqual([]);
      expect(last?.content ?? "").not.toMatch(/mandate fit|\d\/10/iu);
    });
  }

  it("negative: 'which is the better fit for me?' (basis FIT) still reads fit and leads with Capital Q's fit verdict", async () => {
    const { seam, request, executed, stored } = build(
      "which is the better fit for me?",
    );
    seam.warm?.(request);
    await seam.answer({ ...request, ...reading("FIT") });
    expect(fitReads(executed).length).toBeGreaterThan(0);
    const last = stored.at(-1);
    expect(tableIn(last?.blocks)?.rows.map((row) => row.label)).toContain(
      "Mandate fit",
    );
    expect(last?.content ?? "").toMatch(
      /^On Capital Q's mandate fit, Ledgerfold leads/u,
    );
  });

  it("a comparison with no basis named keeps the behaviour before v105 (fit verdict)", async () => {
    const { seam, request, executed, stored } = build("how do they compare?");
    seam.warm?.(request);
    await seam.answer({ ...request, ...reading(null) });
    expect(fitReads(executed).length).toBeGreaterThan(0);
    expect(stored.at(-1)?.content ?? "").toMatch(
      /^On Capital Q's mandate fit, Ledgerfold leads/u,
    );
  });

  it("a prepare warmed on named words is rebuilt for a PROGRESS reading (no fit table kept)", async () => {
    const { seam, request, stored } = build(
      "is Watchly or Ledgerfold further along?",
    );
    seam.warm?.(request);
    await seam.answer({
      ...request,
      ...reading("PROGRESS"),
      compare: {
        count: null,
        names: ["Watchly", "Ledgerfold"],
        basis: "PROGRESS",
      },
    });
    const last = stored.at(-1);
    expect(tableIn(last?.blocks)?.rows.map((row) => row.label)).not.toContain(
      "Mandate fit",
    );
    expect(cardsIn(last?.blocks)).toEqual([]);
    expect(last?.content ?? "").not.toMatch(/mandate fit/iu);
  });
});

describe("compare-basis.ts, by code", () => {
  const all = new Set(["get_company", "read_company_figures", "fit_profile"]);

  it("PROGRESS reads no fit; FIT, null and no reading read it as before", () => {
    const names = (basis: "FIT" | "PROGRESS" | null | undefined) =>
      comparisonReads(basis === undefined ? undefined : { basis }, all).map(
        (tool) => tool.name,
      );
    expect(names("PROGRESS")).toEqual(["get_company", "read_company_figures"]);
    for (const basis of ["FIT", null, undefined] as const) {
      expect(names(basis)).toEqual([
        "get_company",
        "read_company_figures",
        "fit_profile",
      ]);
    }
    // Never a tool the plan did not offer.
    expect(
      comparisonReads({ basis: "FIT" }, new Set(["get_company"])).map(
        (tool) => tool.name,
      ),
    ).toEqual(["get_company"]);
  });

  it("no reading: the warmed prepare and its keep rule are unchanged", () => {
    expect(progressComparisonAsked({})).toBe(false);
    expect(comparisonRedone({}, null)).toBe(false);
    expect(comparisonRedone({ compare: { basis: null } }, null)).toBe(true);
    expect(comparisonRedone({ compare: { basis: null } }, {})).toBe(false);
    expect(comparisonRedone({ compare: { basis: "PROGRESS" } }, {})).toBe(true);
    expect(keepsPreparedCompare({}, false)).toBe(true);
    expect(keepsPreparedCompare({ contactStatusAsked: true }, false)).toBe(
      false,
    );
    expect(keepsPreparedCompare({ contactStatusAsked: true }, true)).toBe(true);
    expect(keepsPreparedCompare({ compare: { basis: "PROGRESS" } }, true)).toBe(
      false,
    );
  });

  it("a progress table keeps Stage, Traction and Team even when unknown, and carries no verdict", () => {
    const read = createRunCompanies();
    for (const [id, name] of SHOWN) {
      read.note(
        "r",
        outcome({
          callId: `c-${id}`,
          name: "get_company",
          arguments: { companyId: id },
        } as unknown as QToolProposal),
      );
      void name;
    }
    const fits = SHOWN.map(([id, name]) => {
      const fit = fitFixture(id, name, { STAGE: "STRONG" });
      return {
        companyId: id,
        name,
        profile: Reflect.get(fit.result.data as object, "profile"),
      };
    });
    const table = comparisonTableBlock({
      question: "which is further along?",
      read: read.read("r"),
      fits: fits as never,
      only: [WATCHLY, LEDGERFOLD],
      compareAsked: true,
      basis: "PROGRESS",
    });
    if (table === null || table.kind !== "TABLE") throw new Error("no table");
    expect(table.rows.map((row) => row.label)).toEqual([
      "What they do",
      "Stage",
      "Based in",
      "Traction",
      "Team",
    ]);
    expect(comparisonVerdict(table, fits as never)).toBe(null);
    const statement = comparisonFactStatement(table, fits as never, "PROGRESS");
    expect(statement).toContain(PROGRESS_INSTRUCTION);
    expect(statement).not.toMatch(/VERDICT|how each fits the mandate/u);
    expect(statement).toMatch(/Traction: Watchly: not known/u);
  });
});
