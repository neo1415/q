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
import { createModelGatewayQAnswer } from "../src/q/index.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Audit 2026-11-13 items 11 and 12, end to end through the gateway answer:
 * a map of companies is drawn by code when the READING asks for one
 * (TURN_READER v101 `map`, here `companiesMap`), whatever the words, and
 * not when the reading asks for none though the words say "map"; the
 * answer opens with code's count of their relationships when the reading
 * asks for a pipeline overview (`pipelineSummary`), and not otherwise.
 * With no reading the words decide, unchanged. Same tool port and plan
 * either way. Fake model; fixed timestamps.
 */

const ALDER = "5b1f3c6e-7a1d-4c2b-9e3f-1a2b3c4d5e01";
const BIRCH = "5b1f3c6e-7a1d-4c2b-9e3f-1a2b3c4d5e02";
const AT = "2026-10-16T10:00:00.000Z";

const PROFILES: Readonly<Record<string, readonly [string, string, string]>> = {
  [ALDER]: ["Alder Pay", "KE", "Nairobi"],
  [BIRCH]: ["Birch Health", "NG", "Lagos"],
};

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
  offered("list_my_relationships", "relationship.list_mine"),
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
  if (proposal.name === "list_my_relationships") {
    return {
      ...base,
      toolName: "relationship.list_mine",
      result: {
        ok: true,
        data: {
          yourSide: "INVESTOR",
          relationshipsRead: "OK",
          relationships: [ALDER, BIRCH].map((id, index) => ({
            relationshipId: randomUUID(),
            counterpart: {
              kind: "COMPANY",
              id,
              name: PROFILES[id]?.[0] ?? "",
            },
            state: index === 0 ? "IN_DILIGENCE" : "CONNECTED",
            stateSince: "2020-01-01T00:00:00.000Z",
            milestones: [],
            nextStep: "NONE",
            lastMessage: null,
            messagesRead: "OK",
          })),
          saved: [],
          passed: [],
          truthClass: "VERIFIED",
          source: "Capital Q relationship history",
        },
      },
    } as unknown as Omit<QToolCallOutcome, "callId">;
  }
  if (proposal.name === "search_companies") {
    const asked = args["query"];
    const query = typeof asked === "string" ? asked.toLowerCase() : "";
    const items = Object.entries(PROFILES)
      .filter(([, [name]]) => name.toLowerCase() === query)
      .map(([companyId, [canonicalName]]) => ({ companyId, canonicalName }));
    return {
      ...base,
      toolName: "company.search",
      result: { ok: true, data: { items } },
    } as unknown as Omit<QToolCallOutcome, "callId">;
  }
  const companyId = String(args["companyId"]);
  const profile = PROFILES[companyId];
  if (proposal.name === "get_company" && profile !== undefined) {
    return {
      ...base,
      toolName: "company.get",
      result: {
        ok: true,
        data: {
          companyId,
          canonicalName: profile[0],
          legalName: null,
          websiteUrl: null,
          foundedDate: null,
          headquartersCountry: profile[1],
          headquartersCity: profile[2],
          currentStageCode: "SEED",
          shortDescription: null,
          primaryDescription: null,
          companyStatus: "active",
          relationToYou: "NETWORK_VISIBLE",
          truthClass: "USER_CLAIM",
        },
      },
    } as unknown as Omit<QToolCallOutcome, "callId">;
  }
  return {
    ...base,
    toolName: proposal.name,
    status: "FAILED",
    failureCode: "NOT_FOUND",
    result: { ok: false, error: { code: "NOT_FOUND" } },
  } as unknown as Omit<QToolCallOutcome, "callId">;
}

function build(input: {
  readonly said: string;
  readonly reading?: Partial<QAnswerRequest> | undefined;
}) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [
      {
        kind: "JSON",
        value: {
          answer: "Two are moving: one in diligence, one connected.",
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
      content: input.said,
      contentType: "TEXT",
      createdAt: AT,
    },
  ] as unknown as QConversationMessage[];
  const actor = ActorContextSchema.parse({
    userId: USER,
    tenantId: TENANT,
    actorType: "HUMAN",
  });
  const executed: QToolProposal[] = [];
  const persisted: { content: string; blocks: unknown }[] = [];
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
      insert: (_tx: unknown, row: { content: string; blocks?: unknown }) => {
        persisted.push({ content: row.content, blocks: row.blocks });
        return Promise.resolve({
          ...messages[0],
          id: randomUUID(),
          role: "Q",
          content: row.content,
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
  });
  const request = {
    runId: run,
    tenantId: TENANT,
    actorUserId: USER,
    actor,
    correlationId: `cor_${run}`,
    capability: "ANSWER",
    subjects: [],
    ...input.reading,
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
  } as unknown as QAnswerRequest;
  return { seam, request, alpha, executed, persisted };
}

const drewMap = (persisted: readonly { blocks: unknown }[]): boolean =>
  JSON.stringify(persisted.map((row) => row.blocks)).includes('"MAP"');

const QUESTION = { turnKind: "QUESTION_TO_Q" } as const;

describe("a map of companies, by the reading (audit item 11)", () => {
  it("a spoken paraphrase with no map word places their relationships, with no model call", async () => {
    const { seam, request, alpha, persisted } = build({
      said: "so uh where in the world are the folks I'm talking to, can you plot that",
      reading: {
        ...QUESTION,
        companiesMap: { scope: "PIPELINE", names: [] },
      },
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(0);
    expect(drewMap(persisted)).toBe(true);
    expect(persisted.map((row) => row.content).join(" ")).toContain(
      "Nairobi, Kenya",
    );
  });

  it("a named company in Spanish is placed from its declared country", async () => {
    const { seam, request, alpha, persisted } = build({
      said: "¿dónde queda Birch Health? enséñamelo en el mapa",
      reading: {
        ...QUESTION,
        companiesMap: { scope: "NAMED", names: ["Birch Health"] },
      },
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(0);
    expect(drewMap(persisted)).toBe(true);
    expect(persisted.map((row) => row.content).join(" ")).toContain("Lagos");
  });

  it("a reading that asks for no map goes to the model, though the words say map", async () => {
    const { seam, request, alpha, executed } = build({
      said: "show me on a map where my top companies are based",
      reading: QUESTION,
    });
    await seam.answer(request);
    expect(
      executed.some((call) => call.callId.startsWith("q-companies-map")),
    ).toBe(false);
    expect(alpha.calls.length).toBeGreaterThan(0);
  });

  it("with no reading, the words draw the map exactly as before", async () => {
    const { seam, request, alpha, persisted } = build({
      said: "show me a map of where Alder Pay is",
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(0);
    expect(drewMap(persisted)).toBe(true);
  });
});

describe("the pipeline lead, by the reading (audit item 12)", () => {
  const LEAD = "You have 2 relationships on Capital Q";

  it("a paraphrase with none of the pattern's words opens with code's count", async () => {
    const { seam, request, persisted } = build({
      said: "how are things going with everyone I'm talking to?",
      reading: {
        ...QUESTION,
        questionKind: "THEIR_OWN_RECORDS",
        pipelineSummary: { period: null },
      },
    });
    await seam.answer(request);
    expect(persisted.map((row) => row.content).join(" ")).toContain(LEAD);
  });

  it("the reading's period, in French, is the lead's window", async () => {
    const { seam, request, persisted } = build({
      said: "fais-moi le point sur mes relations cette semaine",
      reading: {
        ...QUESTION,
        questionKind: "THEIR_OWN_RECORDS",
        pipelineSummary: { period: "THIS_WEEK" },
      },
    });
    await seam.answer(request);
    expect(persisted.map((row) => row.content).join(" ")).toContain(
      "None changed stage this week",
    );
  });

  it("a reading without it opens with no count, though the words match", async () => {
    const { seam, request, persisted } = build({
      said: "summarise my pipeline this month",
      reading: { ...QUESTION, questionKind: "THEIR_OWN_RECORDS" },
    });
    await seam.answer(request);
    expect(persisted.map((row) => row.content).join(" ")).not.toContain(LEAD);
  });

  it("with no reading, the words open with the count exactly as before", async () => {
    const { seam, request, persisted } = build({
      said: "summarise my pipeline this month",
    });
    await seam.answer(request);
    expect(persisted.map((row) => row.content).join(" ")).toContain(
      `${LEAD}: 1 in diligence and 1 connected. None changed stage this month.`,
    );
  });
});
