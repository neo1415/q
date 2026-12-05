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
import { contextShortcutOf } from "../src/context-request.js";
import {
  opensPreviousCard,
  ordinalRecallShortcut,
  ordinalShortcutOf,
  pageOrdinalShortcut,
  previousAnswerCards,
} from "../src/ordinal-shortcut.js";

/**
 * Audit 2026-11-13 item 1 (C10, 5 Dec 2026): "what was the second one?"
 * and "open the second one" act before the turn reader only as a closed
 * set -- one sentence of 60 characters or less, a bare ordinal, over the
 * cards Q itself showed in its previous answer. Everything else is read
 * (fromShown, reference). "Open that one" is never a pre-reader lane.
 * Fakes only; no live or paid call.
 */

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
      revalidateAfter: "2099-01-01T00:00:00.000Z",
      revalidateOnResume: true,
    }),
  };
}

/** A plain question reading: no navigation asked. */

const NIXO = "9d1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f74";
const HALYARD = "5f1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f70";
const ACORN = "1a1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f75";
const FUND = "7b1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f72";

/** A card as Q stores it; only the name and subject matter here. */
const card = (name: string, subject: Record<string, string>) => ({
  name,
  subject,
  line: null,
  fit: null,
  reasons: [],
  measures: [],
});

const CARDS: QResultBlock = {
  kind: "ANSWER_CARDS",
  cards: [
    card("Nixo", { kind: "COMPANY", companyId: NIXO }),
    card("Halyard", { kind: "COMPANY", companyId: HALYARD }),
    card("Acorn", { kind: "COMPANY", companyId: ACORN }),
  ],
} as unknown as QResultBlock;

const FUNDS: QResultBlock = {
  kind: "ANSWER_CARDS",
  cards: [
    card("Halyard", { kind: "COMPANY", companyId: HALYARD }),
    card("Savanna Capital", {
      kind: "INVESTOR_ORGANISATION",
      investorOrganisationId: FUND,
    }),
  ],
} as unknown as QResultBlock;

type Turn = {
  readonly role: "USER" | "Q";
  readonly content: string;
  readonly blocks?: readonly QResultBlock[];
};

function historyOf(
  turns: readonly Turn[],
  said: string,
): QConversationMessage[] {
  const conversationId = randomUUID();
  return [...turns, { role: "USER" as const, content: said }].map(
    (one) =>
      ({
        id: randomUUID(),
        tenantId: TENANT,
        conversationId,
        runId: randomUUID(),
        role: one.role,
        content: one.content,
        contentType: "TEXT",
        createdAt: "2026-12-05T09:00:00.000Z",
        ...(one.blocks === undefined ? {} : { blocks: one.blocks }),
      }) as unknown as QConversationMessage,
  );
}

/** Q listed three companies in its previous answer. */
const LISTED: readonly Turn[] = [
  { role: "USER", content: "three fintech companies" },
  { role: "Q", content: "Here are three.", blocks: [CARDS] },
];

/** The cards were two answers ago; the previous answer was prose. */
const OLDER: readonly Turn[] = [
  ...LISTED,
  { role: "USER", content: "what is a SAFE?" },
  { role: "Q", content: "A SAFE is a simple agreement for future equity." },
];

const READ_FROM_SHOWN = {
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: { kind: "GENERAL", text: "x" },
  aboutNamedOther: false,
} as unknown as QTurnReading;

function seam(said: string, turns: readonly Turn[]) {
  const history = historyOf(turns, said);
  let reads = 0;
  const reader: QTurnReader = {
    read: () => {
      reads += 1;
      return Promise.resolve(READ_FROM_SHOWN);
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
    openRecord: { open: () => Promise.resolve(null) },
    offeredTools: () => Promise.resolve(["open_page"]),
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
            createdAt: input.createdAt || "2026-12-05T09:00:01.000Z",
            id: randomUUID(),
          });
        },
      },
      runs: { allocateEventSequence: () => Promise.resolve(1) },
      runEvents: { append: () => Promise.resolve({}) },
    } as unknown as QRuntimeRepositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    turns: reader,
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

describe("the ordinal closed set, by its words", () => {
  it.each([
    ["what was the second one?", "RECALL", 2],
    ["which was the third company again?", "RECALL", 3],
    ["who's the last one", "RECALL", -1],
    ["remind me what the first one was", "RECALL", 1],
    ["open the second one", "OPEN", 2],
    ["um, open the 3rd card", "OPEN", 3],
    ["can you open the last one please", "OPEN", -1],
    ["take me to the first company.", "OPEN", 1],
  ] as const)("%s is in the set (%s %d)", (said, act, position) => {
    expect(ordinalShortcutOf(said)).toEqual({ act, position });
  });

  it.each([
    // Naming something else: a subject, a list, a page or a part.
    "open the second investor in my pipeline",
    "open the second one's deck",
    "what was the second one's raise?",
    "open the second relationship",
    // A question about the place, not its name or page.
    "tell me about the second one",
    "why is the second one ranked there?",
    // Two sentences, or longer than 60 characters.
    "Open the second one. Then tell me its runway.",
    "so could you please go ahead and open up the second one on that list for me",
    // Taken back, a correction, a demonstrative, a non-ordinal.
    "open the second one, no wait, don't",
    "not that one, the second one",
    "open that one",
    "open the top two",
  ])("%s is read, not a shortcut", (said) => {
    expect(ordinalShortcutOf(said)).toBeNull();
  });

  it("counts only in the cards of Q's previous answer", () => {
    expect(previousAnswerCards(historyOf(LISTED, "x"))?.length).toBe(3);
    expect(previousAnswerCards(historyOf(OLDER, "x"))).toBeNull();
    expect(
      ordinalRecallShortcut(
        "what was the second one?",
        historyOf(LISTED, "what was the second one?"),
      ),
    ).toBe("The second one was Halyard.");
    expect(
      ordinalRecallShortcut(
        "what was the last one?",
        historyOf(LISTED, "what was the last one?"),
      ),
    ).toBe("The last one was Acorn.");
    expect(
      ordinalRecallShortcut(
        "what was the second one?",
        historyOf(OLDER, "what was the second one?"),
      ),
    ).toBeNull();
    // A place past the end binds nothing.
    expect(
      ordinalRecallShortcut(
        "what was the fifth one?",
        historyOf(LISTED, "what was the fifth one?"),
      ),
    ).toBeNull();
  });

  it("opens only the record code bound, when it is that previous card", () => {
    const history = historyOf(
      [{ role: "Q", content: "Two.", blocks: [FUNDS] }],
      "open the second one",
    );
    expect(opensPreviousCard("open the second one", history, FUND)).toBe(true);
    expect(opensPreviousCard("open the second one", history, HALYARD)).toBe(
      false,
    );
    expect(opensPreviousCard("explain the second one", history, FUND)).toBe(
      false,
    );
  });

  it("a list on their own page: one short sentence that goes there, or a correction", () => {
    expect(pageOrdinalShortcut("open the second one", false)).toBe(true);
    expect(
      pageOrdinalShortcut(
        "Open the first relationship in this pipeline.",
        false,
      ),
    ).toBe(true);
    expect(pageOrdinalShortcut("not that investor, the second one", true)).toBe(
      true,
    );
    expect(pageOrdinalShortcut("explain the second one", false)).toBe(false);
    expect(
      pageOrdinalShortcut(
        "Open the second one. Then tell me what their runway looks like.",
        false,
      ),
    ).toBe(false);
  });
});

describe("the screen's pointing lane follows the same closed set", () => {
  it.each(["open their deck", "open the memo", "open the second one"])(
    "%s may act before the reading",
    (said) => {
      expect(contextShortcutOf(said)).not.toBeNull();
    },
  );

  it.each([
    // Demonstratives and pronouns: the reading binds them.
    "open that one",
    "open this one",
    "show me that",
    "open it",
    "go back to the other one",
    "open that deck",
    // An ordinal with more words.
    "open the second one's deck",
    "open the second relationship",
    // Longer than one short sentence.
    "could you open their deck for me, and then tell me the raise?",
  ])("%s is read", (said) => {
    expect(contextShortcutOf(said)).toBeNull();
  });
});

describe("the answer: the closed set stays instant, the rest is read", () => {
  it("'what was the second one?' after Q's list: the name, no reading, no model", async () => {
    const s = seam("what was the second one?", LISTED);
    await s.answer.answer(request());
    expect(s.reads()).toBe(0);
    expect(s.delegated()).toBe(0);
    expect(s.stored[0]?.content).toBe("The second one was Halyard.");
  });

  it("'open the second one' after Q's list opens that card at once", async () => {
    const s = seam("open the second one", LISTED);
    await s.answer.answer(request());
    expect(s.reads()).toBe(0);
    expect(moves(s.stored[0]?.blocks ?? [])).toEqual([
      {
        kind: "UI_INTENT",
        intent: { kind: "OPEN_RECORD_PAGE", page: "COMPANY", id: HALYARD },
      },
    ]);
  });

  it("'open the second one' on an investor card of Q's previous answer opens that fund", async () => {
    const s = seam("open the second one", [
      { role: "Q", content: "Two.", blocks: [FUNDS] },
    ]);
    await s.answer.answer(request());
    expect(s.reads()).toBe(0);
    expect(moves(s.stored[0]?.blocks ?? [])).toEqual([
      {
        kind: "UI_INTENT",
        intent: { kind: "OPEN_RECORD_PAGE", page: "INVESTOR", id: FUND },
      },
    ]);
  });

  it.each([
    // The cards were an older answer's.
    ["what was the second one?", OLDER],
    ["open the second one", OLDER],
    // More words, or a question about the place.
    ["what was the second one's raise?", LISTED],
    ["tell me about the second one", LISTED],
    ["open the second one and tell me its runway", LISTED],
    // A demonstrative, no ordinal.
    ["open that one", LISTED],
  ] as const)("%s is read: no move or name by words", async (said, turns) => {
    const s = seam(said, turns);
    await s.answer.answer(request());
    expect(s.reads()).toBe(1);
    expect(s.stored.flatMap((one) => moves(one.blocks))).toEqual([]);
    expect(s.stored.map((one) => one.content).join(" ")).not.toMatch(
      /one was /u,
    );
  });
});
