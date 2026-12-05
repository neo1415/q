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
 * Audit 2026-11-13 item 5: the reader's `documentAsk` (TURN_READER v99)
 * reaches the answer as `documentAsk`, under the same plan and actor, so
 * the attached-document note follows the reading rather than the words. A
 * speculative answer written without it is never adopted. Fakes only.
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
            message("USER", "here's our deck"),
            message("Q", "It's Kazikit's seed deck: 12 slides (p. 1)."),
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

const reading = (text: string, documentAsk?: unknown) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: { kind: "GENERAL", text },
  aboutNamedOther: false,
  ...(documentAsk === undefined ? {} : { documentAsk }),
});

describe("v99 documentAsk on the answer path", () => {
  it.each([
    ["would an LP sign off on this?", "CRITIQUE"],
    ["um so yeah can you just fill me in on what i sent over", "SUMMARY"],
    ["and where does it fall down?", "CRITIQUE"],
    ["who signs it for them?", "QUESTION"],
  ] as const)(
    "%s, read %s, reaches the answer under the same plan",
    async (said, ask) => {
      const s = seam(said, reading(said, ask));
      const req = request();
      await s.answer.answer(req);
      const delegated = s.delegated[0];
      expect(delegated?.documentAsk).toBe(ask);
      // Nothing about authorization changes: the same plan and actor.
      expect(delegated?.plan).toBe(req.plan);
      expect(delegated?.actor).toBe(req.actor);
    },
  );

  it("a reading with no ask, or null, adds nothing (the words decide later)", async () => {
    for (const read of [
      reading("what's Kazikit's stage?"),
      reading("what's Kazikit's stage?", null),
    ]) {
      const s = seam("what's Kazikit's stage?", read);
      await s.answer.answer(request());
      expect(s.delegated[0]).toBeDefined();
      expect(s.delegated[0]?.documentAsk).toBeUndefined();
    }
  });

  it("a speculative answer written without the reading's ask is never adopted", () => {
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
    expect(misfit({ ...base, documentAsk: "CRITIQUE" })).toBe("NOTE");
    expect(misfit(base)).toBeNull();
  });
});
