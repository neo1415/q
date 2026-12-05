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
 * Audit 2026-11-13 items 13 and 14: the reader's `wantsFresh` (TURN_READER
 * v104) and what its references pointed at reach the answer as
 * `wantsFresh` and `referenceReading`, under the same plan and actor; the
 * read cache and the research follow-up decide from them (model-gateway
 * read-cache.ts, research-follow-up.ts). With no reading neither is sent,
 * so the words remain the fallback there. A speculative answer written
 * without a fresh read or a bound subject is never adopted. Fakes only.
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

describe("v104 wantsFresh and the follow-up's references on the answer path", () => {
  it.each([
    "has anything moved on with them since?",
    "um can you uh look at that one more time",
    "quoi de neuf depuis la dernière fois ?",
    "¿hay novedades desde entonces?",
  ])("%s reaches the answer as a fresh ask", async (said) => {
    const s = seam(said, reading(said, { wantsFresh: true, references: [] }));
    const req = request();
    await s.answer.answer(req);
    expect(s.delegated[0]?.wantsFresh).toBe(true);
    expect(s.delegated[0]?.referenceReading).toEqual({
      pointsBack: false,
      names: [],
    });
    expect(s.delegated[0]?.plan).toBe(req.plan);
    expect(s.delegated[0]?.actor).toBe(req.actor);
  });

  it("a reading's false and null are false (negatives)", async () => {
    for (const wantsFresh of [false, null]) {
      const said = "what did the latest article say?";
      const s = seam(said, reading(said, { wantsFresh }));
      await s.answer.answer(request());
      expect(s.delegated[0]?.wantsFresh).toBe(false);
    }
  });

  it("a follow-up that points back carries pointsBack", async () => {
    const said = "and their round size?";
    const s = seam(
      said,
      reading(said, {
        kind: "QUESTION_TO_Q",
        references: [
          { phrase: "their", entityIds: [], confidence: "HIGH", named: null },
        ],
      }),
    );
    await s.answer.answer(request());
    expect(s.delegated[0]?.referenceReading?.pointsBack).toBe(true);
  });

  it("an older reading with neither field adds nothing", async () => {
    const s = seam("what are the risks?", reading("what are the risks?", {}));
    await s.answer.answer(request());
    expect(s.delegated[0]).toBeDefined();
    expect(s.delegated[0]?.wantsFresh).toBeUndefined();
  });

  it("a speculative answer is not adopted when the reading wants it fresh or bound a subject", () => {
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
    expect(misfit({ ...base, wantsFresh: true })).toBe("NOTE");
    expect(
      misfit({
        ...base,
        referenceReading: { pointsBack: true, names: ["Ledgerfold"] },
      }),
    ).toBe("NOTE");
    expect(
      misfit({
        ...base,
        wantsFresh: false,
        referenceReading: { pointsBack: false, names: [] },
      }),
    ).toBeNull();
  });
});
