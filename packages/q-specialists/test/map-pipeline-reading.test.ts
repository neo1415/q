import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { QTurnReader, QTurnSkimmer } from "@capital-q/model-gateway/q";
import type {
  QAnswerRequest,
  QConversationMessage,
  QRuntimeRepositories,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import { createSpecialistQAnswer } from "../src/answer.js";
import { speculationMisfit } from "../src/speculation.js";

/**
 * Audit 2026-11-13 items 11 and 12: the reader's `map` and `pipelineSummary`
 * (TURN_READER v101) reach the answer as `companiesMap` and
 * `pipelineSummary`, under the same plan and actor; code decides from them
 * (model-gateway map-and-pipeline-reading.ts). A speculative answer written
 * without them is never adopted. Fakes only.
 */

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const CONVERSATION = randomUUID();

const actor = ActorContextSchema.parse({
  userId: USER,
  tenantId: TENANT,
  organisationId: "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0",
  membershipId: "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2",
  actorType: "HUMAN",
});

function request(): QAnswerRequest {
  const runId = randomUUID();
  return {
    runId: runId as QAnswerRequest["runId"],
    tenantId: TENANT as QAnswerRequest["tenantId"],
    actorUserId: USER as QAnswerRequest["actorUserId"],
    actor,
    correlationId: "cor_test",
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: {
      runId,
      scopes: [],
      denied: [],
    } as unknown as QAnswerRequest["plan"],
  };
}

function message(role: "USER" | "Q", content: string): QConversationMessage {
  return {
    id: randomUUID() as QConversationMessage["id"],
    tenantId: TENANT as QConversationMessage["tenantId"],
    conversationId: CONVERSATION as QConversationMessage["conversationId"],
    runId: randomUUID() as QConversationMessage["runId"],
    role,
    content,
    contentType: "TEXT",
    createdAt: "2026-12-05T09:00:00.000Z",
  };
}

function seam(said: string, reading: Record<string, unknown>) {
  const turns: QTurnReader = {
    read: () => Promise.resolve(reading as never),
  };
  const turnSkim: QTurnSkimmer = { skim: () => Promise.resolve(null) };
  const delegated: QAnswerRequest[] = [];
  const answer = createSpecialistQAnswer({
    specialist: {
      id: "company-intelligence",
      version: "v1",
      supports: () => false,
      investigate: () => Promise.reject(new Error("not used")),
    },
    delegate: {
      warm: () => undefined,
      answer: (req) => {
        delegated.push(req);
        return Promise.resolve({
          kind: "ANSWERED",
          messageId: "m",
          modelPolicyVersion: "none",
          promptBundleVersion: "b",
        });
      },
    },
    repositories: {
      messages: {
        listRecentForConversationOfRun: () =>
          Promise.resolve([
            message("USER", "tell me about Ledgerfold"),
            message("Q", "Ledgerfold describes itself as an SME lender."),
            message("USER", said),
          ]),
        mark: () => Promise.resolve(),
        insert: (_tx: unknown, input: Omit<QConversationMessage, "id">) =>
          Promise.resolve({ ...input, id: randomUUID() }),
      },
      runs: { allocateEventSequence: () => Promise.resolve(1) },
      runEvents: { append: () => Promise.resolve({}) },
    } as unknown as QRuntimeRepositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    turns,
    turnSkim,
  });
  return { answer, delegated };
}

const reading = (text: string, extra: Record<string, unknown>) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: { kind: "GENERAL", text },
  aboutNamedOther: false,
  ...extra,
});

describe("v101 map and pipelineSummary on the answer path", () => {
  it.each([
    ["où sont-elles, sur une carte ?", { scope: "SHOWN", names: [] }],
    [
      "plot where Ledgerfold and Maji Loop sit",
      { scope: "NAMED", names: ["Ledgerfold", "Maji Loop"] },
    ],
    [
      "show me geographically the ones I bookmarked",
      { scope: "SAVED", names: [] },
    ],
    [
      "y los que estoy hablando, ¿dónde quedan?",
      { scope: "PIPELINE", names: [] },
    ],
  ] as const)("%s reaches the answer as its map", async (said, map) => {
    const s = seam(said, reading(said, { map }));
    const req = request();
    await s.answer.answer(req);
    expect(s.delegated[0]?.companiesMap).toEqual(map);
    expect(s.delegated[0]?.plan).toBe(req.plan);
    expect(s.delegated[0]?.actor).toBe(req.actor);
  });

  it.each([
    ["how are things with everyone I'm talking to?", null],
    ["¿cómo va todo este mes con los fondos?", "THIS_MONTH"],
    ["fais-moi le point cette semaine", "THIS_WEEK"],
  ] as const)(
    "%s reaches the answer as a pipeline overview",
    async (said, period) => {
      const s = seam(said, reading(said, { pipelineSummary: { period } }));
      await s.answer.answer(request());
      expect(s.delegated[0]?.pipelineSummary).toEqual({ period });
    },
  );

  it("a reading with neither, or null, adds nothing", async () => {
    for (const read of [
      reading("what are the risks?", {}),
      reading("what are the risks?", { map: null, pipelineSummary: null }),
    ]) {
      const s = seam("what are the risks?", read);
      await s.answer.answer(request());
      expect(s.delegated[0]).toBeDefined();
      expect(s.delegated[0]?.companiesMap).toBeUndefined();
      expect(s.delegated[0]?.pipelineSummary).toBeUndefined();
    }
  });

  it("a speculative answer written without the reading's fields is never adopted", () => {
    const base = request();
    const research = { allowed: false } as never;
    const misfit = (final: QAnswerRequest) =>
      speculationMisfit({
        final,
        finalResearch: research,
        ownRecords: false,
        speculative: base,
        speculativeResearch: research,
      });
    expect(
      misfit({ ...base, companiesMap: { scope: "PIPELINE", names: [] } }),
    ).toBe("NOTE");
    expect(misfit({ ...base, pipelineSummary: { period: null } })).toBe("NOTE");
    expect(misfit(base)).toBeNull();
  });
});
