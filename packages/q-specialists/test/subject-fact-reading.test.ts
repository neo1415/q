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
 * Audit 2026-11-13 items 7 and 8: the reader's `capitalQ` and `factAspect`
 * (TURN_READER v100) reach the answer as `capitalQAsked` and
 * `companyFactAspect`, beside `answerKind` and `namedOther`, under the same
 * plan and actor; code decides from them (model-gateway subject-reading.ts).
 * A speculative answer written without them is never adopted. Fakes only.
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

describe("v100 capitalQ and factAspect on the answer path", () => {
  it.each([
    ["and since when have they existed?", "FOUNDED"],
    ["¿dónde tienen la sede?", "HEADQUARTERS"],
    ["ils en sont à quel stade ?", "STAGE"],
    ["what's their thing, basically", "WHAT"],
    ["who's their auditor?", "OTHER"],
  ] as const)(
    "%s, read %s, reaches the answer under the same plan",
    async (said, aspect) => {
      const s = seam(
        said,
        reading(said, {
          answerKind: "LOOKUP",
          factAspect: aspect,
          namedOther: { name: "Ledgerfold", kind: "COMPANY" },
        }),
      );
      const req = request();
      await s.answer.answer(req);
      const delegated = s.delegated[0];
      expect(delegated?.companyFactAspect).toBe(aspect);
      expect(delegated?.answerKind).toBe("LOOKUP");
      expect(delegated?.namedOther).toEqual({
        name: "Ledgerfold",
        kind: "COMPANY",
      });
      expect(delegated?.plan).toBe(req.plan);
      expect(delegated?.actor).toBe(req.actor);
    },
  );

  it.each(["PLATFORM", "COMPANY"] as const)(
    "capitalQ %s reaches the answer",
    async (subject) => {
      const said = "and Capital Q itself?";
      const s = seam(said, reading(said, { capitalQ: subject }));
      await s.answer.answer(request());
      expect(s.delegated[0]?.capitalQAsked).toBe(subject);
    },
  );

  it("a reading with neither, or null, adds nothing", async () => {
    for (const read of [
      reading("what are the risks?", {}),
      reading("what are the risks?", { capitalQ: null, factAspect: null }),
    ]) {
      const s = seam("what are the risks?", read);
      await s.answer.answer(request());
      expect(s.delegated[0]).toBeDefined();
      expect(s.delegated[0]?.capitalQAsked).toBeUndefined();
      expect(s.delegated[0]?.companyFactAspect).toBeUndefined();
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
    expect(misfit({ ...base, companyFactAspect: "STAGE" })).toBe("NOTE");
    expect(misfit({ ...base, capitalQAsked: "COMPANY" })).toBe("NOTE");
    expect(misfit({ ...base, capitalQAsked: "PLATFORM" })).toBe("NOTE");
    expect(misfit(base)).toBeNull();
  });
});
