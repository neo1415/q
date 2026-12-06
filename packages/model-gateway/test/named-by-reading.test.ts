import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { PermittedContextPlan } from "@capital-q/contracts";
import type {
  QAnswerRequest,
  QConversationMessage,
  QOfferedTool,
  QRetrievalFocus,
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
import { createModelGatewayQAnswer } from "../src/q/index.js";
import {
  namedReadMeant,
  namesOfReading,
  prewarmNameCandidates,
  turnNamesACompany,
  withNamedByReading,
  type WordNamedRead,
} from "../src/q/named-reads-reading.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Audit 2026-11-13 item 9 (owner C10: no keyword routing). Capitalised
 * words and stop words used to decide which companies' records reached the
 * answer ("A company on Capital Q this turn names"). Now the reading
 * decides (namedOther, compare.names, the names its references bound, the
 * records bound in retrievalFocus); the words' candidates only prewarm the
 * same authorised, memoised reads. With no reading at all, the words decide
 * as before. Fake model, fake tools; no provider.
 */

const LEDGERFOLD = "5b1f3c6e-7a1d-4c2b-9e3f-1a2b3c4d5e6f";
const WATCHLY = "6c2a4d7f-8b2e-4d3c-8f4a-2b3c4d5e6f70";
const NAMES: Readonly<Record<string, string>> = {
  [LEDGERFOLD]: "Ledgerfold",
  [WATCHLY]: "Watchly",
};
const LEDGERFOLD_LINE = "Working-capital loans for informal retailers.";
const WATCHLY_LINE = "Watch-time analytics for creators.";

const offered = (name: string, toolName: string): QOfferedTool => ({
  toolName,
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name,
    description: name,
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: "REVIEWING_COMPANY",
});

const OFFERED = [
  offered("search_companies", "company.search"),
  offered("get_company", "company.get"),
];

const base = {
  toolVersion: 1,
  classification: "READ_ONLY",
  status: "SUCCEEDED",
  failureCode: null,
  sensitivity: "INTERNAL",
  latencyMs: 1,
} as const;

function outcome(proposal: QToolProposal): Omit<QToolCallOutcome, "callId"> {
  const args = proposal.arguments as Record<string, unknown>;
  if (proposal.name === "search_companies") {
    const raw = args["query"];
    const query = (typeof raw === "string" ? raw : "").toLowerCase();
    const items = Object.entries(NAMES)
      .filter(([, name]) => name.toLowerCase() === query)
      .map(([companyId, canonicalName]) => ({ companyId, canonicalName }));
    return {
      ...base,
      toolName: "company.search",
      result: { ok: true, data: { items } },
    } as unknown as Omit<QToolCallOutcome, "callId">;
  }
  const companyId = String(args["companyId"]);
  return {
    ...base,
    toolName: "company.get",
    result: {
      ok: true,
      data: {
        companyId,
        canonicalName: NAMES[companyId] ?? "Unknown",
        legalName: null,
        websiteUrl: null,
        foundedDate: null,
        headquartersCountry: "KE",
        headquartersCity: "Nairobi",
        currentStageCode: "SEED",
        shortDescription:
          companyId === LEDGERFOLD ? LEDGERFOLD_LINE : WATCHLY_LINE,
        primaryDescription: null,
        companyStatus: "active",
        relationToYou: "NETWORK_VISIBLE",
        truthClass: "USER_CLAIM",
      },
    },
  } as unknown as Omit<QToolCallOutcome, "callId">;
}

type Reading = Partial<
  Pick<
    QAnswerRequest,
    | "turnKind"
    | "namedOther"
    | "compare"
    | "referenceReading"
    | "retrievalFocus"
  >
>;

function build(said: string) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [
      {
        kind: "JSON",
        value: {
          answer: "Here is what the record says.",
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
  const messages = [
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: conversation,
      runId: run,
      role: "USER",
      content: said,
      contentType: "TEXT",
      createdAt: "2026-12-06T10:00:00.000Z",
    },
  ] as unknown as QConversationMessage[];
  const actor = ActorContextSchema.parse({
    userId: USER,
    tenantId: TENANT,
    actorType: "HUMAN",
  });
  const executed: QToolProposal[] = [];
  const tools: QToolPort = {
    offer: () => Promise.resolve(OFFERED),
    execute: (proposal) => {
      executed.push(proposal);
      return Promise.resolve({
        callId: proposal.callId,
        ...outcome(proposal),
      } as QToolCallOutcome);
    },
  };
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (_tx: unknown, row: { content: string }) =>
        Promise.resolve({
          ...messages[0],
          id: randomUUID(),
          role: "Q",
          content: row.content,
        } as QConversationMessage),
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
  });
  const request = (reading: Reading): QAnswerRequest =>
    ({
      runId: run,
      tenantId: TENANT,
      actorUserId: USER,
      actor,
      correlationId: `cor_${run}`,
      capability: "ANSWER",
      subjects: [],
      ...reading,
      retrieval: { kind: "NOT_CONFIGURED" },
      plan: {
        runId: run,
        tenantId: TENANT,
        actor: { userId: USER },
        purpose: { capability: "ANSWER", taskClass: "GENERAL_QUESTION" },
        subjects: [],
        screen: { route: "HOME" },
        scopes: [{ kind: "OWN_Q_CONVERSATION" }],
        denied: [],
        maxSensitivity: "PUBLIC",
      } as unknown as PermittedContextPlan,
    }) as unknown as QAnswerRequest;
  const sent = () =>
    alpha.calls
      .flatMap((call) => call.request.messages.map((m) => m.content))
      .join("\n");
  return { seam, request, sent, executed };
}

/** Answered as production does: warmed before the reading, then read. */
async function answered(said: string, reading: Reading, warm = true) {
  const built = build(said);
  if (warm) built.seam.warm?.(built.request({}));
  const outcome = await built.seam.answer(built.request(reading));
  expect(outcome.kind).toBe("ANSWERED");
  return built;
}

const LEDGERFOLD_ONLY: Reading = {
  turnKind: "QUESTION_TO_Q",
  namedOther: { name: "Ledgerfold", kind: "COMPANY" },
};

describe("item 9: whom the turn is about is the reading's, not the capitals'", () => {
  it("unread (no reading at all): every word candidate's record reaches the answer, as before", async () => {
    const { sent } = await answered(
      "Should I trust Ledgerfold's numbers, given what Watchly told me?",
      {},
      false,
    );
    expect(sent()).toContain(LEDGERFOLD_LINE);
    expect(sent()).toContain(WATCHLY_LINE);
  });

  for (const [label, said] of [
    [
      "English",
      "Should I trust Ledgerfold's numbers, given what Watchly told me?",
    ],
    ["spoken", "so um Watchly said something about uh Ledgerfold, is it legit"],
    ["French", "Est-ce que Ledgerfold est sérieux, d'après Watchly ?"],
    ["Spanish", "dime si Ledgerfold es de fiar, según Watchly"],
  ] as const) {
    it(`${label}: the reading means Ledgerfold only, so Watchly's record (found by its capital) is a prewarm and nothing else`, async () => {
      const { sent, executed } = await answered(said, LEDGERFOLD_ONLY);
      expect(sent()).toContain(LEDGERFOLD_LINE);
      expect(sent()).not.toContain(WATCHLY_LINE);
      // The prewarm still ran: authorised, memoised reads, latency only.
      expect(
        executed.some(
          (call) =>
            call.name === "search_companies" &&
            String((call.arguments as { query?: unknown }).query) === "Watchly",
        ),
      ).toBe(true);
    });
  }

  it("a comparison's names decide, whatever the capitals", async () => {
    const { sent } = await answered("put Ledgerfold next to Watchly for me", {
      turnKind: "QUESTION_TO_Q",
      compare: { count: null, names: ["Ledgerfold", "Watchly"] },
    });
    expect(sent()).toContain(LEDGERFOLD_LINE);
    expect(sent()).toContain(WATCHLY_LINE);
  });

  it("a follow-up whose references the reading bound keeps that record", async () => {
    const { sent } = await answered("and Watchly, how big is their team?", {
      turnKind: "QUESTION_TO_Q",
      referenceReading: { pointsBack: true, names: ["Watchly"] },
    });
    expect(sent()).toContain(WATCHLY_LINE);
  });

  it("negative: a reading that names no company keeps no word-found record", async () => {
    const { sent } = await answered(
      "What did Watchly mean by that, generally speaking?",
      { turnKind: "QUESTION_TO_Q", namedOther: null },
    );
    expect(sent()).not.toContain(WATCHLY_LINE);
  });

  it("unwarmed with a reading: the reading's name is read; the capital it did not mean is not kept", async () => {
    const { sent } = await answered(
      "Should I trust Ledgerfold's numbers, given what Watchly told me?",
      LEDGERFOLD_ONLY,
      false,
    );
    expect(sent()).toContain(LEDGERFOLD_LINE);
    expect(sent()).not.toContain(WATCHLY_LINE);
  });
});

describe("item 9: the decision functions", () => {
  const group = (said: string, companyId: string): WordNamedRead => ({
    said,
    name: NAMES[companyId] ?? null,
    companyId,
    facts: [
      {
        scope: "COMPANY_PROFILE",
        statement: `${said} profile`,
        truthClass: "USER_CLAIM",
        evidenceStatus: "SELF_REPORTED",
      },
    ],
  });

  it("namesOfReading is null only when the turn was not read", () => {
    expect(namesOfReading({})).toBeNull();
    expect(
      namesOfReading({
        turnKind: "QUESTION_TO_Q",
        namedOther: { name: "Ledgerfold", kind: "COMPANY" },
        compare: { count: null, names: ["ledgerfold", "Watchly"] },
      }),
    ).toEqual(["Ledgerfold", "Watchly"]);
    expect(
      namesOfReading({ turnKind: "QUESTION_TO_Q", capitalQAsked: "COMPANY" }),
    ).toEqual(["Capital Q"]);
  });

  it("a record bound by the reading is meant by id, whatever was said", () => {
    const focus: QRetrievalFocus = {
      ledger: {
        entities: [
          {
            ref: "E1",
            kind: "COMPANY",
            id: WATCHLY,
            name: "Watchly",
            firstTurn: 1,
            lastTurn: 1,
            via: ["SAID_BY_THEM"],
            of: null,
            value: null,
          },
        ],
        lists: [],
      },
      boundRefs: ["E1"],
    } as unknown as QRetrievalFocus;
    const reading = { turnKind: "QUESTION_TO_Q", retrievalFocus: focus };
    expect(namedReadMeant(reading, group("Watchly", WATCHLY))).toBe(true);
    expect(namedReadMeant(reading, group("Ledgerfold", LEDGERFOLD))).toBe(
      false,
    );
    expect(turnNamesACompany(reading, "how big is their team")).toBe(true);
  });

  it("withNamedByReading: kept by the reading's name, all kept unread, none kept for a reading naming none", () => {
    const wide = {
      namedCompanies: [],
      namedByWords: [
        group("Ledgerfold", LEDGERFOLD),
        group("Watchly", WATCHLY),
      ],
    };
    const statements = (w: {
      namedCompanies: readonly { statement: string }[];
    }) => w.namedCompanies.map((fact) => fact.statement);
    expect(statements(withNamedByReading(wide, {}))).toEqual([
      "Ledgerfold profile",
      "Watchly profile",
    ]);
    expect(statements(withNamedByReading(wide, LEDGERFOLD_ONLY))).toEqual([
      "Ledgerfold profile",
    ]);
    expect(
      statements(withNamedByReading(wide, { turnKind: "QUESTION_TO_Q" })),
    ).toEqual([]);
  });

  it("turnNamesACompany: the reading's, the words only unread", () => {
    expect(turnNamesACompany({}, "What does Ledgerfold do?")).toBe(true);
    expect(turnNamesACompany({}, "what should I do next?")).toBe(false);
    // Read: the words' capital does not make it a named turn.
    expect(
      turnNamesACompany(
        { turnKind: "QUESTION_TO_Q" },
        "What does Ledgerfold do?",
      ),
    ).toBe(false);
    expect(
      turnNamesACompany(LEDGERFOLD_ONLY, "c'est quoi leur activité ?"),
    ).toBe(true);
  });

  it("prewarm candidates are unchanged search terms (the no-reading fallback's)", () => {
    expect(
      prewarmNameCandidates("risks with northwind ledger?", [], 2, []),
    ).toEqual(["northwind ledger"]);
    expect(prewarmNameCandidates("Tell me about Baridi", [], 2, [])).toEqual([
      "Baridi",
    ]);
  });
});
