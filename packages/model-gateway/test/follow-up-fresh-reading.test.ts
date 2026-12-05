import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type {
  QConversationMessage,
  QToolCallOutcome,
  QToolExecutionContext,
  QToolProposal,
} from "@capital-q/q-runtime";

import { createReadCache, wantsFreshOf } from "../src/q/read-cache.js";
import {
  followsUpPublicSources,
  publicResearchFollowUp,
} from "../src/q/research-follow-up.js";

/**
 * Audit 2026-11-13 item 14 (owner C10: no keyword routing): whether a turn
 * asks for newer information is the reading's `wantsFresh` (TURN_READER
 * v104), and whom a research follow-up is about comes from the reading's
 * references. The English word lists (FRESH_ASK, PRONOUN) decide only when
 * the turn was not read. None of the phrasings below carries today's
 * trigger words, unless a case says so to show the reading outranks them.
 */

const TENANT = randomUUID();
const USER = randomUUID();

function context(said: string, wantsFresh?: boolean): QToolExecutionContext {
  return {
    actor: {
      userId: USER,
      tenantId: TENANT,
      organisationId: "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0",
      membershipId: "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2",
      actorType: "HUMAN",
    },
    runId: randomUUID(),
    correlationId: `cor_${randomUUID()}`,
    capability: "ANSWER",
    plan: {
      policyVersion: 1,
      tenantId: TENANT,
      actor: { userId: USER },
      maxSensitivity: "CONFIDENTIAL",
      scopes: [{ kind: "COMPANY_PROFILE", subject: "x" }],
      combinationConstraints: [],
      planId: randomUUID(),
    },
    conversation: {
      latestUserText: said,
      ...(wantsFresh === undefined ? {} : { wantsFresh }),
    },
  } as unknown as QToolExecutionContext;
}

const proposal = (): QToolProposal => ({
  callId: randomUUID(),
  name: "get_company",
  arguments: { companyId: "1ab2cc02-160f-4812-a6b1-8be7e43afd3e" },
});

const outcome: QToolCallOutcome = {
  callId: "c",
  toolName: "company.get",
  toolVersion: 1,
  classification: "READ_ONLY",
  status: "SUCCEEDED",
  failureCode: null,
  sensitivity: "PUBLIC",
  result: { ok: true, data: { canonicalName: "Northwind" } },
  latencyMs: 40,
};

/** A fixed clock: no test reads the real one. */
const clock = () => 1_000_000;

const message = (
  id: string,
  runId: string,
  role: "USER" | "Q",
  content: string,
  blocks?: QConversationMessage["blocks"],
): QConversationMessage =>
  ({
    id,
    tenantId: "t",
    conversationId: "c",
    runId,
    role,
    content,
    contentType: "TEXT",
    ...(blocks === undefined ? {} : { blocks }),
  }) as unknown as QConversationMessage;

const source = (title: string) =>
  ({
    kind: "PUBLIC_SOURCE",
    url: "https://example.com/story",
    domain: "example.com",
    title,
    publishedOn: "2026-11-01",
    retrievedOn: "2026-12-01",
  }) as const;

/** Public research on Moniepoint, while Northwind is on their screen. */
const history: QConversationMessage[] = [
  message("m1", "r1", "USER", "What does the press say about Moniepoint Inc?"),
  message("m2", "r1", "Q", "Here is what Moniepoint Inc's coverage says…", [
    source("Moniepoint Inc | TechCabal"),
  ]),
];

const northwind = { companyId: randomUUID(), name: "Northwind", own: false };

describe("wantsFresh decides fresh reads when the turn was read (v104)", () => {
  const unseen = [
    "has anything changed with them since we spoke?",
    "um so can you uh have another look at their numbers",
    "quoi de neuf chez eux depuis la semaine dernière ?",
    "¿hay algo nuevo sobre ellos desde entonces?",
  ];

  it("a reading's true reads anew, in any words and language", () => {
    for (const said of unseen) {
      expect(wantsFreshOf(true, said)).toBe(true);
      const cache = createReadCache(clock);
      cache.keep(proposal(), context(said, true), outcome);
      expect(cache.get(proposal(), context(said, true))).toBeNull();
      // The same words, read as not wanting anything newer: served.
      expect(cache.get(proposal(), context(said, false))).not.toBeNull();
    }
  });

  it("a reading's false outranks the words (negative)", () => {
    // "latest" is in the word list; the reading says they want what was found.
    const said = "what did the latest article you found say?";
    expect(wantsFreshOf(false, said)).toBe(false);
    const cache = createReadCache(clock);
    cache.keep(proposal(), context(said, false), outcome);
    expect(cache.get(proposal(), context(said, false))).not.toBeNull();
  });

  it("no reading: today's words decide, unchanged", () => {
    expect(wantsFreshOf(undefined, "check again please")).toBe(true);
    expect(wantsFreshOf(undefined, "has anything changed since?")).toBe(false);
    const cache = createReadCache(clock);
    cache.keep(proposal(), context("what's their runway?"), outcome);
    expect(cache.get(proposal(), context("what's their runway?"))).not.toBe(
      null,
    );
    expect(cache.get(proposal(), context("refresh their runway"))).toBeNull();
  });
});

describe("a research follow-up follows the reading (v104)", () => {
  const follows = (
    question: string,
    extra: Partial<Parameters<typeof followsUpPublicSources>[0]> = {},
  ) =>
    followsUpPublicSources({
      history,
      question,
      aboutNamedOther: false,
      researchedNames: ["Moniepoint Inc"],
      ...extra,
    });

  it("asks the web again when the reading wants it fresh, whatever the words", () => {
    expect(follows("and since then?", { wantsFresh: true })).toBe(false);
    expect(follows("et depuis, du nouveau ?", { wantsFresh: true })).toBe(
      false,
    );
    expect(follows("¿y desde entonces?", { wantsFresh: true })).toBe(false);
  });

  it("answers from what was read when the reading does not want it fresh", () => {
    expect(
      follows("what did the latest piece say?", { wantsFresh: false }),
    ).toBe(true);
  });

  it("keeps the research subject the reading's references bound", () => {
    expect(
      follows("what's the biggest risk for an investor there?", {
        aboutNamedOther: true,
        namedEntity: "Kuda",
        reading: { pointsBack: true, names: ["Moniepoint Inc"] },
      }),
    ).toBe(true);
  });

  it("no reading: the words decide, unchanged", () => {
    expect(follows("Any news on them today?")).toBe(false);
    expect(follows("What are the biggest risks?")).toBe(true);
  });
});

describe("the follow-up's subject comes from the reading's references", () => {
  const followUp = (
    question: string,
    reading?: { pointsBack: boolean; names: readonly string[] },
    selected = northwind,
  ) =>
    publicResearchFollowUp({
      history,
      question,
      aboutNamedOther: false,
      selected,
      ...(reading === undefined ? {} : { reading }),
    });

  it("a paraphrase with no pronoun binds the subject the reading named", () => {
    for (const question of [
      "and how much did the round bring in?",
      "uh what was the round size again",
      "et le montant de la levée ?",
      "¿y cuánto levantaron en esa ronda?",
    ]) {
      expect(
        followUp(question, { pointsBack: true, names: ["Moniepoint Inc"] }),
      ).toMatchObject({ target: "GENERAL", entityName: "Moniepoint Inc" });
    }
  });

  it("a follow-up of a follow-up keeps the subject the reading bound", () => {
    const longer = [
      ...history,
      message("m3", "r2", "USER", "and the round size?"),
      message("m4", "r2", "Q", "Moniepoint Inc raised a Series C."),
    ];
    expect(
      publicResearchFollowUp({
        history: longer,
        question: "who led it?",
        aboutNamedOther: false,
        selected: northwind,
        reading: { pointsBack: true, names: ["Moniepoint Inc"] },
      }),
    ).toMatchObject({ entityName: "Moniepoint Inc" });
  });

  it("negatives: no pointing in the reading, two subjects, a name nobody said", () => {
    // A pronoun the reading did not read as pointing back: the ordinary path.
    expect(
      followUp("is it worth the risk in general?", {
        pointsBack: false,
        names: [],
      }),
    ).toBeNull();
    // Two subjects bound: no single follow-up subject is chosen.
    expect(
      followUp("compare them", {
        pointsBack: true,
        names: ["Moniepoint Inc", "Northwind"],
      }),
    ).toBeNull();
    // A name never said here is never searched; the last turn's public
    // target (quoted in their own words) is the fallback.
    expect(
      followUp("and their round?", { pointsBack: true, names: ["Opay Ltd"] }),
    ).toMatchObject({ entityName: "Moniepoint Inc" });
    // The subject the reading bound is the record on screen: ordinary path.
    expect(
      followUp("and their round?", { pointsBack: true, names: ["Northwind"] }),
    ).toBeNull();
  });

  it("no reading: the pronoun words decide, unchanged", () => {
    expect(followUp("what did they raise?")).toMatchObject({
      entityName: "Moniepoint Inc",
    });
    expect(followUp("what was raised?")).toBeNull();
  });
});
