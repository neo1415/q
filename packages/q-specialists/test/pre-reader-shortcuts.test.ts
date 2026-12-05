import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
  type QResultBlock,
} from "@capital-q/contracts";
import {
  asksForOwnMandate,
  type QTurnReader,
  type QTurnReading,
} from "@capital-q/model-gateway/q";
import { pleasantryOf } from "@capital-q/q-core";
import type {
  QAnswerRequest,
  QConversationMessage,
  QRuntimeRepositories,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import { createSpecialistQAnswer } from "../src/answer.js";
import { resolveFastNavigation } from "../src/fast-navigation.js";
import {
  asksForRecordShortcut,
  namedRecordShortcutOf,
} from "../src/named-record-request.js";
import {
  offerReplyOf,
  pageRequestOf,
  pageShortcutOf,
  shortcutWords,
} from "../src/page-request.js";
import { tabShortcutOf } from "../src/tab-request.js";

/**
 * Audit 2026-11-13 item 1 (pre-reader code lanes): code acts before the
 * turn reader only on a closed set of exact, short requests (latency);
 * everything open-ended is read. No live or paid call.
 */

describe("pageShortcutOf: the closed-set page shortcut", () => {
  it.each([
    ["open discover", "DISCOVER"],
    ["Take me to my pipeline", "CRM_PIPELINE"],
    ["Okay, open Discover.", "DISCOVER"],
    ["can you take me to rehearsals?", "REHEARSALS"],
    ["Open Discover, no, actually Rehearsals", "REHEARSALS"],
    ["take me home", "HOME"],
    // A show verb for one of their own surfaces (QA 2026-10-24).
    ["Show my pipeline", "CRM_PIPELINE"],
    ["show me my saved companies", "SAVED"],
    // A show verb that calls it a page.
    ["show me the saved page", "SAVED"],
  ])("still fires, with no reading: %s", (said, destination) => {
    const asked = pageShortcutOf(said);
    expect(asked?.target).toEqual({ kind: "DESTINATION", destination });
  });

  it.each([
    // Misreads the old words made: what Q just made, not a page.
    "show me the comparison",
    "pull up the results",
    "show me the news",
    "bring up the pitch",
    // A page Capital Q lacks: the reading's unknownScreen says so.
    "take me to the queue page",
    // Negation and questions with a page word.
    "don't open discover",
    "why did you open discover?",
    "What's in my pipeline?",
    "I'm on the discover page",
    // More than the move: the reading's parts carry the rest.
    "Open discover. What's new there?",
    "take me to discover and show me the top three fintechs",
    // Long, spoken.
    "So um, what I'd really like is if you could open the discover page now",
    // Taken back.
    "open discover, no wait",
  ])("is read, not answered by words: %s", (said) => {
    expect(pageShortcutOf(said)).toBeNull();
  });

  it("keeps the parser itself: the words still name the page for the reading's fallback", () => {
    expect(pageRequestOf("show me the comparison")).toMatchObject({
      kind: "PAGE",
      mode: "SHOW",
    });
    expect(pageRequestOf("take me to the queue page")?.kind).toBe("UNKNOWN");
  });

  it("shortcutWords: one short sentence, never one taken back", () => {
    expect(shortcutWords("Um, open discover.")).toBe("open discover");
    expect(shortcutWords("Open discover. Then the Daily.")).toBeNull();
    expect(shortcutWords("x".repeat(61))).toBeNull();
    expect(shortcutWords("never mind")).toBeNull();
  });
});

describe("tabShortcutOf: the closed-set tab shortcut", () => {
  it.each([
    ["open the data room", "dataroom"],
    ["now the pitch deck", "deck"],
    ["go to the team tab", "team"],
  ])("still fires: %s", (said, tab) => {
    expect(tabShortcutOf(said)?.tab).toBe(tab);
  });

  it.each([
    // What Q can see is a question, not a move.
    "can you see the deck?",
    // A named record's tab is the record shortcut's.
    "open Nixo's team tab",
    "don't open the data room",
    "open the data room and tell me what is missing from it today please",
  ])("is not the tab shortcut: %s", (said) => {
    expect(tabShortcutOf(said)).toBeNull();
  });
});

describe("namedRecordShortcutOf: the closed-set record shortcut", () => {
  it.each([
    ["Open Shiftwell.", "Shiftwell", "PAGE"],
    ["Take me to Shiftwell relationship.", "Shiftwell", "RELATIONSHIP"],
    ["show me the data room for Shiftwell", "Shiftwell", "DATA_ROOM"],
    ["Show me Ledgerline's pitch video", "Ledgerline", "ELEVATOR"],
  ])("still fires: %s", (said, name, facet) => {
    expect(namedRecordShortcutOf(said)).toMatchObject({ name, facet });
  });

  it.each([
    // A show verb naming only the company can ask about it.
    "show me Tensorgate",
    "pull up Halyard Security",
    // Negation, a question, more than one sentence, too long.
    "don't open Shiftwell",
    "Why did you open Shiftwell?",
    "You open documents. I want to see the data room for Shiftwell.",
    "Okay so could you please take me to the Shiftwell Health relationship page",
  ])("is read, not resolved by words: %s", (said) => {
    expect(namedRecordShortcutOf(said)).toBeNull();
  });

  it("the record lane's shape needs a page verb", () => {
    expect(asksForRecordShortcut("open Shiftwell")).toBe(true);
    expect(asksForRecordShortcut("what does Shiftwell do?")).toBe(false);
  });
});

describe("the screen's early move follows the same closed set", () => {
  const input = (text: string, opened: string[] = []) => ({
    text,
    side: "INVESTOR" as const,
    counterpartNames: () => Promise.resolve(["Shiftwell Health"]),
    open: (page: string, name: string) => {
      opened.push(`${page}:${name}`);
      return Promise.resolve(null);
    },
  });

  it("moves on the shortcut, leaves every other page request to Q", async () => {
    expect(await resolveFastNavigation(input("open discover"))).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "NAVIGATE", destination: "DISCOVER" },
    });
    for (const said of [
      "show me the comparison",
      "take me to the queue page",
      "don't open discover",
    ]) {
      const opened: string[] = [];
      expect(await resolveFastNavigation(input(said, opened)), said).toEqual({
        kind: "LEAVE_TO_Q",
      });
      // Never looked up as a record either.
      expect(opened, said).toEqual([]);
    }
  });
});

// --- the answer seam: what is read and what is not ----------------------

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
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
      evaluatedAt: new Date().toISOString(),
      revalidateAfter: new Date(Date.now() + 60_000).toISOString(),
      revalidateOnResume: true,
    }),
  };
}

/** A plain question reading: no navigation asked. */
const NO_MOVE = {
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: { kind: "THEIR_OWN_RECORDS", text: "x" },
  navigation: { mode: "NONE", negated: false, destination: null, tab: null },
} as unknown as QTurnReading;

function seam(
  said: string,
  earlier: readonly { role: "USER" | "Q"; content: string }[] = [],
) {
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
      createdAt: new Date().toISOString(),
    }) as unknown as QConversationMessage;
  const history = [
    ...earlier.map((one) => message(one.role, one.content)),
    message("USER", said),
  ];
  let reads = 0;
  const turns: QTurnReader = {
    read: () => {
      reads += 1;
      return Promise.resolve(NO_MOVE);
    },
  };
  const stored: { content: string; blocks: readonly QResultBlock[] }[] = [];
  let delegated = 0;
  const answer = createSpecialistQAnswer({
    specialist: {
      id: "company-intelligence",
      version: "v1",
      supports: () => false,
      investigate: () => Promise.reject(new Error("not used")),
    },
    delegate: {
      warm: () => undefined,
      answer: () => {
        delegated += 1;
        return Promise.resolve({
          kind: "ANSWERED",
          messageId: "m",
          modelPolicyVersion: "none",
          promptBundleVersion: "b",
        });
      },
    },
    counterpartNames: () => Promise.resolve(["Shiftwell Health"]),
    openRecord: { open: () => Promise.resolve(null) },
    repositories: {
      messages: {
        listRecentForConversationOfRun: () => Promise.resolve(history),
        mark: () => Promise.resolve(),
        insert: (_tx: unknown, input: Omit<QConversationMessage, "id">) => {
          if (input.role === "Q") {
            stored.push({
              content: input.content,
              blocks: input.blocks ?? [],
            });
          }
          return Promise.resolve({
            ...input,
            createdAt: input.createdAt || new Date().toISOString(),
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
  return {
    answer,
    stored,
    reads: () => reads,
    delegated: () => delegated,
  };
}

const moves = (blocks: readonly QResultBlock[]) =>
  blocks.filter((block) => block.kind === "UI_INTENT");

describe("the answer: the shortcut stays instant, the rest is read", () => {
  it("'open rehearsals' moves at once with no reading (latency kept)", async () => {
    const s = seam("open rehearsals");
    await s.answer.answer(request());
    expect(s.reads()).toBe(0);
    expect(moves(s.stored[0]?.blocks ?? [])).toEqual([
      {
        kind: "UI_INTENT",
        intent: { kind: "NAVIGATE", destination: "REHEARSALS" },
      },
    ]);
  });

  it("'show me the comparison' after Q compared is read: no page moves on the words", async () => {
    const s = seam("show me the comparison", [
      { role: "USER", content: "Compare Ledgerline and Clinicrest" },
      {
        role: "Q",
        content:
          "Ledgerline is further along on revenue; Clinicrest has the stronger team.",
      },
    ]);
    await s.answer.answer(request());
    expect(s.reads()).toBe(1);
    expect(s.stored.flatMap((one) => moves(one.blocks))).toEqual([]);
    expect(s.delegated()).toBe(1);
  });

  it("'don't open rehearsals, just tell me what's there' is read: nothing moves", async () => {
    const s = seam("don't open rehearsals, just tell me what's there");
    await s.answer.answer(request());
    expect(s.reads()).toBe(1);
    expect(s.stored.flatMap((one) => moves(one.blocks))).toEqual([]);
  });

  it("a page Capital Q lacks is never refused by words before the reading", async () => {
    const s = seam("take me to the queue page");
    await s.answer.answer(request());
    expect(s.reads()).toBe(1);
    expect(s.stored.map((one) => one.content).join(" ")).not.toMatch(
      /can't open that yet/u,
    );
  });

  it("'take me to Brightmoor' (no such record) says nothing by words before the reading", async () => {
    const s = seam("take me to Brightmoor");
    await s.answer.answer(request());
    expect(s.reads()).toBe(1);
    expect(s.stored.map((one) => one.content).join(" ")).not.toMatch(
      /can't find/u,
    );
  });
});

describe("the kept closed sets: anchored, short, documented", () => {
  it("pleasantries of 60 characters or less, and nothing more", () => {
    expect(pleasantryOf("hi Q")).toBe("GREETING");
    expect(pleasantryOf("thanks!")).toBe("THANKS");
    expect(pleasantryOf("thanks, now open discover")).toBeNull();
    expect(pleasantryOf("hi, which companies fit my mandate?")).toBeNull();
  });

  it("a reply to Q's page offer: yes or stay, 60 characters or less", () => {
    expect(offerReplyOf("Yes, open it.")).toBe("OPEN");
    expect(offerReplyOf("stay here")).toBe("STAY");
    expect(offerReplyOf("yes, and which of them replied last?")).toBeNull();
    expect(offerReplyOf("no, show me the saved ones instead")).toBeNull();
  });

  it("a plain recall of their own mandate, the whole utterance and nothing more", () => {
    expect(asksForOwnMandate("what's my mandate?")).toBe(true);
    expect(asksForOwnMandate("remind me of my cheque size")).toBe(true);
    // Paraphrases and judgement: the reading's.
    expect(asksForOwnMandate("what am I looking for in deals?")).toBe(false);
    expect(
      asksForOwnMandate("what's my mandate and does Ledgerline fit it?"),
    ).toBe(false);
    expect(asksForOwnMandate("don't tell me my mandate again")).toBe(false);
  });
});
