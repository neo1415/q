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
 * Live 2026-12-05 (production 9c747be44, fictional Savanna): "which of them
 * is further along?" about Watchly and Ledgerfold was answered as a
 * mandate-fit ranking. TURN_READER v105's `compare.basis` reaches the
 * answer with the comparison; a PROGRESS reading never sends a fit question,
 * whatever the question kind beside it, so no fit ranking can answer it.
 * The words decide nothing here: every phrasing below carries the same
 * reading. Fakes only.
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
            message("USER", "tell me about Watchly and Ledgerfold"),
            message(
              "Q",
              "Watchly tracks assets in Accra; Ledgerfold keeps books in Lagos.",
            ),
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

const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";

/** A v105 reading of a comparison of the two companies they pointed at. */
const reading = (
  text: string,
  basis: "FIT" | "PROGRESS" | null,
  questionKind = "GENERAL",
) => ({
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: { kind: questionKind, text },
  aboutNamedOther: false,
  answerKind: "COMPARISON",
  compare: { count: null, names: [], basis },
  references: [
    {
      phrase: "them",
      entityIds: [WATCHLY, LEDGERFOLD],
      confidence: "HIGH",
      named: null,
    },
  ],
});

describe("v105 compare.basis on the answer path", () => {
  it.each([
    // The live turn.
    "which of them is further along?",
    // Paraphrases with no "further along" wording.
    "which one has more traction so far?",
    "who's more mature as a business?",
    "which is ahead, stage-wise and revenue-wise?",
    // Spoken, with disfluencies.
    "um so which of those two is like more advanced",
    // French and Spanish.
    "laquelle des deux est la plus avancée ?",
    "¿cuál de las dos está más avanzada?",
    // A follow-up.
    "and on customers, who's ahead?",
  ])("%s: a PROGRESS comparison, never a fit question", async (said) => {
    const s = seam(said, reading(said, "PROGRESS"));
    const req = request();
    await s.answer.answer(req);
    const sent = s.delegated[0];
    expect(sent?.compare).toEqual({
      count: null,
      names: [],
      basis: "PROGRESS",
    });
    expect(sent?.fitQuestion).toBeUndefined();
    expect(sent?.plan).toBe(req.plan);
    expect(sent?.actor).toBe(req.actor);
  });

  it("a reading that also wrote FIT beside PROGRESS still sends no fit question", async () => {
    const said = "which of them is further along?";
    const s = seam(said, reading(said, "PROGRESS", "FIT"));
    await s.answer.answer(request());
    expect(s.delegated[0]?.compare?.basis).toBe("PROGRESS");
    expect(s.delegated[0]?.fitQuestion).toBeUndefined();
  });

  it("negative: 'which is the better fit?' keeps its fit question and basis FIT", async () => {
    const said = "which is the better fit?";
    const s = seam(said, reading(said, "FIT", "FIT"));
    await s.answer.answer(request());
    expect(s.delegated[0]?.compare?.basis).toBe("FIT");
    expect(s.delegated[0]?.fitQuestion?.text).toBe(said);
  });

  it("negative: no basis named stays null (the behaviour before v105)", async () => {
    const said = "how do they compare?";
    const s = seam(said, reading(said, null));
    await s.answer.answer(request());
    expect(s.delegated[0]?.compare).toEqual({
      count: null,
      names: [],
      basis: null,
    });
  });

  it("an older reading without basis reads as no basis", async () => {
    const said = "how do they stack up?";
    const s = seam(said, {
      ...reading(said, null),
      compare: { count: 2, names: [] },
    });
    await s.answer.answer(request());
    expect(s.delegated[0]?.compare?.basis ?? null).toBe(null);
    expect(s.delegated[0]?.compare?.count).toBe(2);
  });

  it("a speculative answer is not adopted when the reading's basis differs", () => {
    const base = request();
    const research = { allowed: false } as never;
    const misfit = (final: QAnswerRequest, speculative = base) =>
      speculationMisfit({
        final,
        finalResearch: research,
        ownRecords: false,
        speculative,
        speculativeResearch: research,
      });
    const progress = {
      ...base,
      compare: { count: null, names: [], basis: "PROGRESS" as const },
    };
    expect(misfit(progress)).toBe("NOTE");
    expect(misfit(progress, progress)).toBeNull();
    expect(
      misfit({ ...base, compare: { count: null, names: [], basis: null } }),
    ).toBeNull();
  });
});
