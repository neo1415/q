import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
  type QResultBlock,
} from "@capital-q/contracts";
import type { QTurnReader, QTurnReading } from "@capital-q/model-gateway/q";
import type {
  QAnswerRequest,
  QConversationMessage,
  QRuntimeRepositories,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import { createSpecialistQAnswer } from "../src/answer.js";
import { setMoveOf, setPlaceOf } from "../src/answer-navigation.js";
import { speculationMisfit } from "../src/speculation.js";

/**
 * Live 5 Dec 2026 on 26f510ea4 (typed, fictional investor Savanna, run
 * 1efbe6dc): "show me the companies I saved" was read QUESTION_TO_Q,
 * THEIR_OWN_RECORDS, navigation OFFER_ONLY with destination SAVED and no
 * reader tool; the answer model then called open_page on the first saved
 * company and said "I've opened Watchly's relationship page." A set the
 * reading names is where the turn is: its page comes up with the answer,
 * and no single record of it opens. Replayed at the answer seam with the
 * same reading; no live or paid call.
 */

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const WATCHLY = "b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7";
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
    askerSide: "INVESTOR",
    correlationId: "cor_test",
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: PermittedContextPlanSchema.parse({
      contractVersion: 1,
      policyVersion: Q_CONTEXT_FIREWALL_POLICY_VERSION,
      planId: randomUUID(),
      fingerprint: "0".repeat(64),
      runId,
      tenantId: TENANT,
      actor: { userId: USER, organisationId: actor.organisationId },
      purpose: { capability: "ANSWER", taskClass: "INVESTOR_QUESTION" },
      subjects: [],
      scopes: [],
      denied: [],
      maxSensitivity: "CONFIDENTIAL",
      allowedLayers: [],
      combinationConstraints: [],
      evaluatedAt: "2026-12-05T11:34:09.000Z",
      revalidateAfter: "2099-01-01T00:00:00.000Z",
      revalidateOnResume: true,
    }),
  };
}

type Nav = {
  readonly mode: "GO" | "CONTEXT" | "OFFER_ONLY" | "NONE";
  readonly negated?: boolean;
  readonly destination: string | null;
};

/** The reading run 1efbe6dc logged, with the navigation given. */
function reading(
  navigation: Nav,
  more: Record<string, unknown> = {},
): QTurnReading {
  return {
    kind: "QUESTION_TO_Q",
    confidence: "HIGH",
    transcript: "CLEAR",
    question: { kind: "THEIR_OWN_RECORDS", text: "x" },
    namedOther: null,
    tool: null,
    navigation: { negated: false, tab: null, ...navigation },
    ...more,
  } as unknown as QTurnReading;
}

const SAVED_READ = reading({ mode: "OFFER_ONLY", destination: "SAVED" });

function seam(said: string, read: QTurnReading) {
  const conversationId = randomUUID();
  const message = (role: "USER" | "Q", content: string) =>
    ({
      id: randomUUID(),
      tenantId: TENANT,
      conversationId,
      runId: randomUUID(),
      role,
      content,
      contentType: "TEXT",
      createdAt: "2026-12-05T11:34:09.000Z",
    }) as unknown as QConversationMessage;
  const history = [
    message("USER", "show me my pipeline"),
    message(
      "Q",
      "3 companies: Watchly in diligence, Brancheon Works and Basketari in first meeting. Would you like to open it?",
    ),
    message("USER", said),
  ];
  const turns: QTurnReader = { read: () => Promise.resolve(read) };
  const stored: { content: string; blocks: readonly QResultBlock[] }[] = [];
  const delegated: QAnswerRequest[] = [];
  const opened: string[] = [];
  const answer = createSpecialistQAnswer({
    specialist: {
      id: "company-intelligence",
      version: "v1",
      supports: () => false,
      investigate: () => Promise.reject(new Error("not used")),
    },
    delegate: {
      warm: () => undefined,
      answer: (asked) => {
        delegated.push(asked);
        return Promise.resolve({
          kind: "ANSWERED",
          messageId: "m",
          modelPolicyVersion: "none",
          promptBundleVersion: "b",
        });
      },
    },
    counterpartNames: () =>
      Promise.resolve(["Watchly", "Brancheon Works", "Basketari"]),
    openRecord: {
      open: (_request, target) => {
        opened.push(`${target.page}:${target.name ?? target.id ?? ""}`);
        return Promise.resolve({
          kind: "OPEN_RECORD_PAGE",
          page: target.page,
          id: WATCHLY,
        });
      },
    },
    repositories: {
      messages: {
        listRecentForConversationOfRun: () => Promise.resolve(history),
        mark: () => Promise.resolve(),
        insert: (_tx: unknown, input: Omit<QConversationMessage, "id">) => {
          if (input.role === "Q") {
            stored.push({ content: input.content, blocks: input.blocks ?? [] });
          }
          return Promise.resolve({
            ...input,
            createdAt: input.createdAt || "2026-12-05T11:34:10.000Z",
            id: randomUUID(),
          });
        },
      },
      runs: { allocateEventSequence: () => Promise.resolve(1) },
      runEvents: { append: () => Promise.resolve({}) },
    } as unknown as QRuntimeRepositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    turns,
  });
  return { answer, stored, delegated, opened };
}

const navigateTo = (destination: string): QResultBlock => ({
  kind: "UI_INTENT",
  intent: { kind: "NAVIGATE", destination } as never,
});

const recordMoves = (blocks: readonly QResultBlock[]) =>
  blocks.filter(
    (block) =>
      block.kind === "UI_INTENT" && block.intent.kind === "OPEN_RECORD_PAGE",
  );

describe("a set the reading names: its page, never one record of it", () => {
  it("replay 1efbe6dc: 'show me the companies I saved' brings up the saved list, no record", async () => {
    const s = seam("show me the companies I saved", SAVED_READ);
    await s.answer.answer(request());
    expect(s.opened).toEqual([]);
    expect(s.delegated).toHaveLength(1);
    const asked = s.delegated[0];
    // The saved list goes with the answer (N1: Q does not say it in place).
    expect(asked?.leadBlocks).toEqual([navigateTo("SAVED")]);
    // The answer's own tools may open no record or page this turn.
    expect(asked?.setPlace).toBe("SAVED");
    expect(s.stored.flatMap((one) => recordMoves(one.blocks))).toEqual([]);
  });

  it.each([
    ["my saved ones", SAVED_READ, "SAVED"],
    [
      "pull up what I've saved",
      // Read GO, and with the first saved company as its reference: the
      // set still wins; the record is never opened.
      reading(
        { mode: "GO", destination: "SAVED" },
        {
          kind: "TOOL_REQUEST",
          reference: {
            open: "RELATIONSHIP",
            name: "Watchly",
            shown: null,
            retryLast: false,
            sameFor: null,
          },
        },
      ),
      "SAVED",
    ],
    [
      "the companies I passed on",
      reading({ mode: "OFFER_ONLY", destination: "PASSED" }),
      "PASSED",
    ],
  ])("paraphrase: %s", async (said, read, destination) => {
    const s = seam(said, read);
    await s.answer.answer(request());
    expect(s.opened).toEqual([]);
    expect(s.delegated[0]?.leadBlocks).toEqual([navigateTo(destination)]);
    expect(s.delegated[0]?.setPlace).toBe(destination);
  });

  it("a single named company still opens its record ('pull up Watchly')", async () => {
    const s = seam(
      "pull up Watchly",
      reading(
        { mode: "GO", destination: null },
        {
          kind: "TOOL_REQUEST",
          namedOther: { name: "Watchly", kind: "COMPANY" },
          reference: {
            open: "COMPANY",
            name: "Watchly",
            shown: null,
            retryLast: false,
            sameFor: null,
          },
        },
      ),
    );
    await s.answer.answer(request());
    expect(s.opened).toEqual(["COMPANY:Watchly"]);
    expect(s.delegated.every((one) => one.setPlace === undefined)).toBe(true);
  });

  it("'what's in my pipeline?' (OFFER_ONLY): said in place, nothing moves (N1), no record opens", async () => {
    const s = seam(
      "what's in my pipeline?",
      reading({ mode: "OFFER_ONLY", destination: "CRM_PIPELINE" }),
    );
    await s.answer.answer(request());
    expect(s.delegated[0]?.leadBlocks).toBeUndefined();
    expect(s.delegated[0]?.setPlace).toBe("CRM_PIPELINE");
  });

  it("negated or NONE: no set move and no set guard", async () => {
    const s = seam(
      "what's on my saved list? don't open it",
      reading({ mode: "NONE", negated: true, destination: "SAVED" }),
    );
    await s.answer.answer(request());
    expect(s.delegated[0]?.leadBlocks).toBeUndefined();
    expect(s.delegated[0]?.setPlace).toBeUndefined();
  });
});

describe("setPlaceOf / setMoveOf: the reading's fields only", () => {
  const nav = (
    mode: Nav["mode"],
    destination: string | null,
    negated = false,
  ) =>
    ({
      navigation: { mode, negated, destination },
    }) as unknown as Parameters<typeof setPlaceOf>[0];

  it("names a set for GO and OFFER_ONLY, not CONTEXT, NONE or negated", () => {
    expect(setPlaceOf(nav("GO", "SAVED"))).toBe("SAVED");
    expect(setPlaceOf(nav("OFFER_ONLY", "PASSED"))).toBe("PASSED");
    expect(setPlaceOf(nav("CONTEXT", "CRM_PIPELINE"))).toBeNull();
    expect(setPlaceOf(nav("NONE", "SAVED"))).toBeNull();
    expect(setPlaceOf(nav("GO", "SAVED", true))).toBeNull();
    // A screen that is not a set (their settings, a record stand-in).
    expect(setPlaceOf(nav("GO", "SETTINGS"))).toBeNull();
    expect(setPlaceOf(nav("GO", "OWN_DECK"))).toBeNull();
    expect(setPlaceOf(null)).toBeNull();
  });

  it("moves for GO, and for a SHOW of a set Q does not say in place (N1)", () => {
    expect(setMoveOf(nav("GO", "CRM_PIPELINE"))).toBe("CRM_PIPELINE");
    expect(setMoveOf(nav("OFFER_ONLY", "SAVED"))).toBe("SAVED");
    expect(setMoveOf(nav("OFFER_ONLY", "CRM_PIPELINE"))).toBeNull();
    expect(setMoveOf(nav("OFFER_ONLY", "RELATIONSHIPS"))).toBeNull();
  });

  it("a set turn never adopts a speculation written before the reading", () => {
    const final = { ...request(), setPlace: "SAVED" } as QAnswerRequest;
    expect(
      speculationMisfit({
        final,
        finalResearch: { kind: "NONE" } as never,
        ownRecords: true,
        speculative: { ...final, setPlace: undefined },
        speculativeResearch: { kind: "NONE" } as never,
      }),
    ).toBe("SHAPE");
  });
});
