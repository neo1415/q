import { describe, expect, it } from "vitest";

import type { QResearchDirective } from "@capital-q/q-runtime";

import {
  answerReasoning,
  answerTaskClass,
  readAnswerKinds,
} from "../src/q/answer-plan.js";
import { answerPathOf } from "../src/q/answer-path.js";
import {
  spokenFastLaneOf,
  spokenLaneResearch,
  type SpokenLaneInput,
} from "../src/q/spoken-lane.js";
import { toolLoopBudget } from "../src/q/tool-loop-budget.js";

/**
 * Owner voice session 26 Nov 2026: spoken turns that ask Q to act, advise
 * or check their own records took 13-21 s on the deep path. These are the
 * decisions the answer makes from the reading (index.ts: budgetClass,
 * toolLoopBudget, the research directive and the answer path), composed
 * as the answer composes them. Pure code: no model, no provider, no words.
 */

const STANDARD = {
  standardRounds: 2,
  standardCalls: 10,
  startedAt: 0,
} as const;

const EXPLICIT: QResearchDirective = {
  mode: "EXPLICIT",
  announceSourceChange: false,
};
const ONLY_IF_EMPTY: QResearchDirective = {
  mode: "ONLY_IF_EMPTY",
  announceSourceChange: true,
};

/** What the answer decides for one reading (index.ts, in order). */
function decide(request: SpokenLaneInput, research: QResearchDirective) {
  const lane = spokenFastLaneOf(request);
  const budgetClass = answerTaskClass(request);
  const loop = toolLoopBudget({
    ...STANDARD,
    kinds: readAnswerKinds(request),
    taskClass: budgetClass,
  });
  const directive = spokenLaneResearch(lane, research);
  const route = answerPathOf({
    turnKind: request.turnKind,
    questionKind: request.questionKind,
    preparedSubject: undefined,
    discover: false,
    fit: false,
    attention: false,
    writingDocument: request.writingDocument === true,
    askedAction: request.executionClass === "CONSEQUENTIAL_ACTION",
    researchMode: directive.mode,
    aboutNamedOther: request.aboutNamedOther === true,
    prepared: {
      mandate: false,
      onScreenRecord: false,
      qWork: false,
      ownCompany: false,
    },
  });
  return {
    lane,
    budgetClass,
    deep: loop.deep,
    rounds: loop.maxRounds(0),
    calls: loop.maxCalls,
    research: directive.mode,
    route,
    reasoning: answerReasoning(request).reasoning,
  };
}

/** "What should I focus on before the raise?" said aloud. */
const ADVISE: SpokenLaneInput = {
  capability: "ANSWER",
  spoken: true,
  turnKind: "QUESTION_TO_Q",
  questionKind: "ADVICE",
  answerKind: "ANALYSIS",
  executionClass: "COMPLEX_ANALYSIS",
};
/** "How's my pipeline looking?" said aloud. */
const OWN_RECORDS: SpokenLaneInput = {
  capability: "ANSWER",
  spoken: true,
  turnKind: "QUESTION_TO_Q",
  questionKind: "THEIR_OWN_RECORDS",
  answerKind: "ANALYSIS",
  executionClass: "ANSWER_FROM_CONTEXT",
};
/** "Send Tensorgate a note asking for their accounts" said aloud. */
const ACT: SpokenLaneInput = {
  capability: "ANSWER",
  spoken: true,
  turnKind: "TOOL_REQUEST",
  answerKind: "ANALYSIS",
  aboutNamedOther: true,
  executionClass: "CONSEQUENTIAL_ACTION",
};
/** "Is Tensorgate's burn sustainable?" said aloud: analysis of a company. */
const ANALYTICAL: SpokenLaneInput = {
  capability: "ANSWER",
  spoken: true,
  turnKind: "QUESTION_TO_Q",
  answerKind: "ANALYSIS",
  aboutNamedOther: true,
  executionClass: "COMPLEX_ANALYSIS",
};

describe("the spoken fast lane (owner 26 Nov 2026)", () => {
  it("spoken advice: dialogue budget, standard loop, no web waited on", () => {
    // Before: EVIDENCE_SYNTHESIS, the deep loop and an early web search.
    expect(decide({ ...ADVISE, spoken: false }, EXPLICIT)).toMatchObject({
      lane: null,
      budgetClass: "EVIDENCE_SYNTHESIS",
      deep: true,
      research: "EXPLICIT",
      route: { path: "DEEP_ANALYSIS", because: "RESEARCH" },
    });
    expect(decide(ADVISE, EXPLICIT)).toEqual({
      lane: "ADVISE",
      budgetClass: "NORMAL_DIALOGUE",
      deep: false,
      rounds: 2,
      calls: 10,
      // The model still holds the research tool; nothing forces a search.
      research: "OFFERED",
      route: { path: "DEEP_ANALYSIS", because: "ADVICE" },
      // Thinking is unchanged: the same reasoning as the typed turn.
      reasoning: "LOW",
    });
  });

  it("spoken own-records check: dialogue budget, standard loop, records first", () => {
    expect(
      decide({ ...OWN_RECORDS, spoken: false }, ONLY_IF_EMPTY),
    ).toMatchObject({
      lane: null,
      budgetClass: "EVIDENCE_SYNTHESIS",
      deep: true,
    });
    expect(decide(OWN_RECORDS, ONLY_IF_EMPTY)).toEqual({
      lane: "OWN_RECORDS",
      budgetClass: "NORMAL_DIALOGUE",
      deep: false,
      rounds: 2,
      calls: 10,
      research: "ONLY_IF_EMPTY",
      route: { path: "TARGETED_RETRIEVAL", because: "THEIR_OWN_RECORDS" },
      reasoning: "LOW",
    });
  });

  it("spoken action: dialogue budget, standard loop, no web waited on; still an action", () => {
    expect(decide({ ...ACT, spoken: false }, EXPLICIT)).toMatchObject({
      lane: null,
      budgetClass: "EVIDENCE_SYNTHESIS",
      deep: true,
      research: "EXPLICIT",
    });
    expect(decide(ACT, EXPLICIT)).toMatchObject({
      lane: "ACT",
      budgetClass: "NORMAL_DIALOGUE",
      deep: false,
      rounds: 2,
      research: "OFFERED",
      // An action keeps its action path (its tool, authorize and approval).
      route: { path: "DEEP_ANALYSIS", because: "ACTION" },
    });
  });

  it("a genuinely analytical spoken question still goes deep", () => {
    expect(decide(ANALYTICAL, EXPLICIT)).toMatchObject({
      lane: null,
      budgetClass: "EVIDENCE_SYNTHESIS",
      deep: true,
      rounds: 5,
      research: "EXPLICIT",
      route: { path: "DEEP_ANALYSIS", because: "RESEARCH" },
    });
  });

  it.each<[string, SpokenLaneInput]>([
    ["advice about someone else", { ...ADVISE, aboutNamedOther: true }],
    ["advice that asks for the web", { ...ADVISE, asksForWeb: true }],
    ["a comparison", { ...ADVISE, answerKind: "COMPARISON" }],
    [
      "a compound ask with a comparison part",
      {
        ...OWN_RECORDS,
        askParts: [
          { ask: "What's my runway?", kind: "LOOKUP" },
          { ask: "How does it compare with Ledgerfold's?", kind: "COMPARISON" },
        ],
      },
    ],
    ["a document", { ...ACT, answerKind: "DOCUMENT" }],
    ["a report being written", { ...ADVISE, writingDocument: true }],
    ["a multi-source ask", { ...OWN_RECORDS, executionClass: "MULTI_SOURCE" }],
    ["an unread turn", { ...ADVISE, turnKind: undefined }],
    ["a turn read as unread", { ...ADVISE, turnUnread: true }],
    ["a typed turn", { ...ADVISE, spoken: undefined }],
    ["another capability", { ...ADVISE, capability: "INVESTIGATE" }],
  ])("%s keeps the full path", (_, request) => {
    expect(spokenFastLaneOf(request)).toBeNull();
  });

  it("never touches a directive other than an explicit search for advice or an action", () => {
    expect(spokenLaneResearch("OWN_RECORDS", EXPLICIT)).toBe(EXPLICIT);
    expect(spokenLaneResearch(null, EXPLICIT)).toBe(EXPLICIT);
    expect(spokenLaneResearch("ADVISE", ONLY_IF_EMPTY)).toBe(ONLY_IF_EMPTY);
    expect(spokenLaneResearch("ADVISE", undefined)).toBeUndefined();
  });
});
