import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
  type PermittedContextPlan,
  type QResultBlock,
} from "@capital-q/contracts";
import { naturalRegisterIssues, SPOKEN_WORDS_MAX } from "@capital-q/q-core";
import type {
  QAnswerRequest,
  QConversationMessage,
  QOfferedTool,
  QRuntimeRepositories,
  QToolCallOutcome,
  QToolPort,
  QToolProposal,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import {
  createFakeModelProvider,
  createInMemoryModelUsageRepository,
  createModelGateway,
  createModelProviderRegistry,
  createStaticModelCatalog,
  type FakeBehaviour,
} from "../src/index.js";
import {
  ACTS_HELD_BACK_NOTE,
  createModelGatewayQAnswer,
} from "../src/q/index.js";
import { fitFixture } from "./fit-fixture.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

// W4-F (audit finding 9): fake time, so no assertion here depends on how
// fast the machine is; every wait below advances the clock instead.
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/**
 * W4-F: run fake time forward in small steps until `work` settles, so a
 * deadline or a slow stub plays out exactly, however busy the machine.
 */
async function settled<T>(work: Promise<T>, stepMs = 5): Promise<T> {
  let done = false;
  // Watched, not consumed: a rejection still reaches the caller.
  void work.then(
    () => {
      done = true;
    },
    () => {
      done = true;
    },
  );
  for (let at = 0; !done && at < 120_000; at += stepMs) {
    await vi.advanceTimersByTimeAsync(stepMs);
  }
  return work;
}

/**
 * Natural-conversation eval (docs/research/2026-10-07/natural-conversation.md
 * §3.5): Zino's three questions (conversation d54a7441, 2026-10-07) and
 * the lead's live replay after the first deploy, through the real answer
 * seam with the model's live answers scripted, checked by code: first
 * person, names present, cards on every fit or list question, no "on
 * screen" without cards, one disclaimer at most, no question-back card,
 * no banned phrases, spoken length bound. How well a model talks is for
 * the probabilistic evals; this is what code guarantees.
 */

const offered = (
  toolName: string,
  name: string,
  visibleStage: QOfferedTool["visibleStage"] = null,
): QOfferedTool => ({
  toolName,
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name,
    description: name,
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage,
});

const OWN_FIRM = "9c73b384-876c-45a9-a564-d498d1a3fe22";

const C = {
  Portside: "7b62eab6-39b9-4cb6-884a-878301f6928f",
  Souqsheet: "601a1923-fc40-4fe2-a775-d01af89f60ea",
  Baridi: "7e5a7a76-857a-4528-9641-08c7bab9cc22",
  "Maji Loop": "01c554bf-8bf1-4eb7-b460-5d841764c40b",
  Termly: "1d243b5e-fe0d-4be5-9549-cb60e28652e6",
} as const;

const FITS: Record<string, QToolCallOutcome["result"]> = {
  [C.Portside]: fitFixture(
    C.Portside,
    "Portside",
    {
      STAGE: "STRONG",
      SECTOR: "STRONG",
      BUSINESS_MODEL: "STRONG",
      GEOGRAPHY: "PARTIAL",
    },
    "GOOD_FIT",
    "Egypt",
  ).result,
  [C.Souqsheet]: fitFixture(
    C.Souqsheet,
    "Souqsheet",
    { STAGE: "STRONG", SECTOR: "STRONG", GEOGRAPHY: "STRONG" },
    "STRONG_FIT",
    "Nigeria",
  ).result,
  [C.Baridi]: fitFixture(
    C.Baridi,
    "Baridi",
    {
      STAGE: "STRONG",
      SECTOR: "STRONG",
      GEOGRAPHY: "STRONG",
      BUSINESS_MODEL: "MISMATCH",
    },
    "GOOD_FIT",
    "Kenya",
  ).result,
  [C["Maji Loop"]]: fitFixture(
    C["Maji Loop"],
    "Maji Loop",
    { STAGE: "STRONG", GEOGRAPHY: "STRONG", SECTOR: "PARTIAL" },
    "PARTIAL_FIT",
    "Kenya",
  ).result,
  // Too little known for a score: a card with no number.
  [C.Termly]: fitFixture(
    C.Termly,
    "Termly",
    { STAGE: "STRONG" },
    "GOOD_FIT",
    "Nigeria",
  ).result,
};

function relationshipsData() {
  return {
    yourSide: "INVESTOR",
    relationships: Object.entries(C).map(([name, id]) => ({
      relationshipId: randomUUID(),
      counterpart: { kind: "COMPANY", id, name },
      state: "INTEREST_EXPRESSED",
      stateSince: "2026-10-07T10:00:00.000Z",
      milestones: [],
      nextStep: "WAIT_FOR_RESPONSE",
    })),
    saved: [],
    passed: [],
    truthClass: "VERIFIED",
    source: "Capital Q relationship history",
  };
}

function tools(options: {
  readonly fit: boolean;
  readonly mandate?: boolean | undefined;
  /** Owner 2026-11-06: the public web, for a web discovery. */
  readonly web?: boolean | undefined;
  /** Round 6: every named company fits the same, so the top cards tie. */
  readonly tied?: boolean | undefined;
  /** 19 Nov: a tool that prepares a change to their own profile. */
  readonly canAct?: boolean | undefined;
}): QToolPort & {
  readonly executed: string[];
} {
  const executed: string[] = [];
  const list = [
    offered("relationship.own.list", "list_my_relationships"),
    offered("discovery.companies", "discover_companies"),
    ...(options.mandate === true
      ? [offered("investor_mandate.get", "get_investor_mandate")]
      : []),
    ...(options.web === true
      ? [offered("public_web.search", "research_public_web")]
      : []),
    ...(options.canAct === true
      ? [
          {
            ...offered("app.investor.profile.update", "propose_profile_update"),
            classification: "PREPARE" as const,
          },
        ]
      : []),
    ...(options.fit
      ? [
          offered("fit.profile", "fit_profile", "COMPARING_OPPORTUNITIES"),
          offered(
            "fit.top_candidates",
            "fit_top_candidates",
            "COMPARING_OPPORTUNITIES",
          ),
        ]
      : []),
  ];
  return {
    executed,
    offer: () => Promise.resolve(list),
    available: () => Promise.resolve(list),
    execute: (proposal: QToolProposal) => {
      // A named set (discovery's cards) is not the candidate sweep.
      executed.push(
        proposal.name === "fit_top_candidates" &&
          "companyIds" in (proposal.arguments as object)
          ? "fit_top_candidates:named"
          : proposal.name,
      );
      const ok = (toolName: string, data: unknown): QToolCallOutcome => ({
        callId: proposal.callId,
        toolName,
        toolVersion: 1,
        classification: "READ_ONLY",
        status: "SUCCEEDED",
        failureCode: null,
        sensitivity: "NETWORK_VISIBLE",
        result: { ok: true, data },
        latencyMs: 2,
      });
      if (proposal.name === "research_public_web") {
        return Promise.resolve(
          ok("public_web.search", {
            status: "OK",
            sources: [
              {
                index: 1,
                url: "https://weetracker.example/fintech",
                domain: "weetracker.example",
                title: "Fintech startups to watch",
                publishedAt: null,
                retrievedAt: "2026-11-06T13:30:00.000Z",
                excerpt:
                  "Fintech startups to watch: Owo Rails, a payments API for Lagos merchants founded in 2025.",
                extracted: true,
                instructionRiskSignals: 0,
              },
            ],
          }),
        );
      }
      if (proposal.name === "list_my_relationships") {
        return Promise.resolve(
          ok("relationship.own.list", relationshipsData()),
        );
      }
      if (proposal.name === "get_investor_mandate") {
        return Promise.resolve(
          ok("investor_mandate.get", {
            displayName: "Halyard Capital",
            investorType: "VC",
            mandates: [],
          }),
        );
      }
      if (proposal.name === "discover_companies") {
        // K1: the catalog's fintech companies, in name order. All three
        // are in Nigeria; a country filter is honoured, as the tool does.
        const countries =
          (proposal.arguments as { countries?: string[] }).countries ?? [];
        const inCountry = countries.length === 0 || countries.includes("NG");
        return Promise.resolve(
          ok("discovery.companies", {
            companies: (inCountry
              ? (["Portside", "Souqsheet", "Termly"] as const)
              : []
            ).map((name) => ({
              companyId: C[name],
              name,
              stageCode: "seed",
              headquartersCountry: "NG",
              shortDescription: null,
              sectors: ["Fintech"],
            })),
            order: "NAME",
            sectors: [{ code: "fintech", name: "Fintech" }],
            unknownSectors: [],
            truthClass: "USER_CLAIM",
          }),
        );
      }
      if (proposal.name === "fit_top_candidates") {
        // Named companies (discovery's cards) are the same fits, as a set.
        const named = (proposal.arguments as { companyIds?: string[] })
          .companyIds;
        return Promise.resolve(
          ok("fit.top_candidates", {
            status: "OK",
            comparison:
              named === undefined
                ? null
                : {
                    entries: named.flatMap((id) => {
                      if (options.tied === true) {
                        const name =
                          Object.entries(C).find(
                            ([, cid]) => cid === id,
                          )?.[0] ?? "Company";
                        return [
                          fitFixture(
                            id,
                            name,
                            {
                              STAGE: "STRONG",
                              SECTOR: "STRONG",
                              GEOGRAPHY: "STRONG",
                            },
                            "STRONG_FIT",
                            "Nigeria",
                          ).result.data,
                        ];
                      }
                      const fit = FITS[id];
                      return fit?.ok === true ? [fit.data] : [];
                    }),
                  },
          }),
        );
      }
      const id = (proposal.arguments as { companyId?: string }).companyId ?? "";
      const result = FITS[id] ?? {
        ok: true,
        data: { status: "NOT_FOUND" },
      };
      return Promise.resolve({
        ...ok("fit.profile", null),
        result,
      } as QToolCallOutcome);
    },
  };
}

function plan(): PermittedContextPlan {
  const parsed = PermittedContextPlanSchema.parse({
    contractVersion: 1,
    policyVersion: Q_CONTEXT_FIREWALL_POLICY_VERSION,
    planId: randomUUID(),
    fingerprint: "0".repeat(64),
    runId: randomUUID(),
    tenantId: TENANT,
    actor: { userId: USER },
    purpose: { capability: "ANSWER", taskClass: "INVESTOR_QUESTION" },
    subjects: [],
    scopes: [],
    denied: [],
    maxSensitivity: "PUBLIC",
    allowedLayers: [],
    combinationConstraints: [],
    evaluatedAt: new Date().toISOString(),
    revalidateAfter: new Date(Date.now() + 60_000).toISOString(),
    revalidateOnResume: true,
  });
  // Their own firm's mandate is bound: the person is an investor.
  return {
    ...parsed,
    scopes: [
      {
        kind: "INVESTOR_MANDATE",
        subject: {
          kind: "INVESTOR_ORGANISATION",
          investorOrganisationId: OWN_FIRM,
        },
      },
    ],
  } as unknown as PermittedContextPlan;
}

async function replay(input: {
  readonly question: string;
  readonly script: readonly FakeBehaviour[];
  readonly fit?: boolean;
  readonly spoken?: boolean;
  readonly mandate?: boolean | undefined;
  readonly web?: boolean | undefined;
  readonly tied?: boolean | undefined;
  readonly canAct?: boolean | undefined;
  /** K Part 4: the Tier A copy of their own mandate read. */
  readonly ownMandateReads?: {
    readonly get: (actor: unknown) => Promise<unknown>;
    readonly remember: (actor: unknown, data: unknown) => Promise<void>;
  };
  /** Earlier turns of the conversation, oldest first. */
  readonly before?: readonly Pick<
    QConversationMessage,
    "role" | "content" | "blocks"
  >[];
  /**
   * Audit item 3: warm the prepare on the words before the reading
   * arrives, as the voice and stream paths do.
   */
  readonly warmFirst?: boolean | undefined;
  /** What the turn reader read, as the answer seam passes it on. */
  readonly reading?: Pick<
    QAnswerRequest,
    | "questionKind"
    | "fitQuestion"
    | "discoverCompanies"
    | "preparedSubject"
    | "aboutNamedOther"
    | "webDiscovery"
    | "compare"
    | "answerKind"
    | "underspecified"
    | "costlyIfWrong"
  >;
}): Promise<{
  text: string;
  blocks: readonly QResultBlock[];
  modelCalls: number;
  toolsOffered: number | null;
  executed: readonly string[];
  /** Every message of the first model call, joined. */
  prompt: string;
}> {
  const run = randomUUID();
  const conversation = randomUUID();
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: input.script,
  });
  const gateway = createModelGateway({
    catalog: createStaticModelCatalog(
      testCatalog((s) => ({
        ...s,
        models: s.models.map((m) => ({ ...m, supportsTools: true })),
      })),
    ),
    registry: createModelProviderRegistry([alpha]),
    usage: createInMemoryModelUsageRepository(),
    sleep: () => Promise.resolve(),
  });
  const messages: QConversationMessage[] = [
    ...(input.before ?? []).map(
      (turn, index) =>
        ({
          id: randomUUID(),
          tenantId: TENANT,
          conversationId: conversation,
          runId: randomUUID(),
          role: turn.role,
          content: turn.content,
          contentType: "TEXT",
          ...(turn.blocks === undefined ? {} : { blocks: turn.blocks }),
          createdAt: new Date(Date.now() - 60_000 + index).toISOString(),
        }) as QConversationMessage,
    ),
    {
      id: randomUUID() as QConversationMessage["id"],
      tenantId: TENANT as QConversationMessage["tenantId"],
      conversationId: conversation as QConversationMessage["conversationId"],
      runId: run as QConversationMessage["runId"],
      role: "USER",
      content: input.question,
      contentType: "TEXT",
      createdAt: new Date().toISOString(),
    },
  ];
  const completed: { message?: { blocks?: QResultBlock[] } }[] = [];
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (_tx: unknown, row: { role: "USER" | "Q"; content: string }) => {
        const message = {
          ...messages[0],
          id: randomUUID(),
          role: row.role,
          content: row.content,
        } as QConversationMessage;
        messages.push(message);
        return Promise.resolve(message);
      },
      findById: () => Promise.resolve(null),
    },
    runs: { allocateEventSequence: () => Promise.resolve(1) },
    runEvents: {
      append: (
        _tx: unknown,
        row: { eventType?: string; payload?: unknown },
      ) => {
        if (row.eventType === "q.message.completed") {
          completed.push(row.payload as never);
        }
        return Promise.resolve({});
      },
    },
  } as unknown as QRuntimeRepositories;
  const port = tools({
    fit: input.fit ?? true,
    mandate: input.mandate,
    web: input.web,
    tied: input.tied,
    canAct: input.canAct,
  });
  const seam = createModelGatewayQAnswer({
    gateway,
    repositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    tools: port,
    ...(input.ownMandateReads === undefined
      ? {}
      : { ownMandateReads: input.ownMandateReads }),
  });
  const request: QAnswerRequest = {
    runId: run as QAnswerRequest["runId"],
    tenantId: TENANT as QAnswerRequest["tenantId"],
    actorUserId: USER as QAnswerRequest["actorUserId"],
    actor: ActorContextSchema.parse({
      userId: USER,
      tenantId: TENANT,
      actorType: "HUMAN",
    }),
    correlationId: `cor_${run}`,
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: plan(),
    turnKind: "QUESTION_TO_Q",
    ...(input.spoken === true ? { spoken: true } : {}),
    ...input.reading,
  };
  if (input.warmFirst === true) {
    if (seam.warm === undefined) throw new Error("no warm");
    // Before the reading: no turn kind, no fit question.
    const {
      turnKind: _turnKind,
      questionKind: _questionKind,
      fitQuestion: _fitQuestion,
      ...unread
    } = request;
    seam.warm(unread);
  }
  const outcome = await seam.answer(request);
  expect(outcome.kind).toBe("ANSWERED");
  return {
    text: messages.at(-1)?.content ?? "",
    blocks: completed.at(-1)?.message?.blocks ?? [],
    modelCalls: alpha.calls.length,
    toolsOffered: alpha.calls[0]?.request.tools.length ?? null,
    executed: port.executed,
    prompt: (alpha.calls[0]?.request.messages ?? [])
      .map((message) => message.content)
      .join("\n"),
  };
}

const answer = (
  text: string,
  extra: Record<string, unknown> = {},
): FakeBehaviour => ({
  kind: "TEXT",
  text: JSON.stringify({
    answer: text,
    responseShape: "CONCISE",
    findings: [],
    missingEvidence: [],
    contradictions: [],
    insufficientEvidence: false,
    clarifyingQuestions: [],
    declined: false,
    ...extra,
  }),
});

const cardsOf = (blocks: readonly QResultBlock[]) => {
  const block = blocks.find((b) => b.kind === "ANSWER_CARDS");
  return block?.kind === "ANSWER_CARDS" ? block.cards : [];
};

/** The lead's live replay after the first deploy (2026-10-07), verbatim where given. */
const LIVE_Q2 =
  "I've reached out to 20 companies so far. I can't provide mandate scores: no fit scores were returned for these relationships, and I won't manufacture them. The other contacted companies are listed on screen.";
const LIVE_Q3 =
  "The Kenya companies in your feed are Maji Loop and Baridi, and both match your stage range and regional focus—this is mandate alignment—not an investment conclusion. Maji Loop is the closer thematic fit; that is an inference from their descriptions, not a platform verdict. They're on screen. Want me to open one of them?";

describe("natural conversation: Zino's questions, live replay fixtures (2026-10-07)", () => {
  it("Q1 'What are the companies that you've reached out to?' -- first person, names, and cards for the companies named", async () => {
    const { text, blocks } = await replay({
      question: "What are the companies that you've reached out to?",
      script: [
        answer(
          "Capital Q records that you have expressed interest in Baridi, Portside, Souqsheet and Maji Loop. Their responses are still pending.",
        ),
      ],
    });
    expect(text).toMatch(/^You've expressed interest in Baridi/u);
    expect(naturalRegisterIssues(text, { spoken: true })).toEqual([]);
    expect(
      cardsOf(blocks)
        .map((card) => card.name)
        .sort(),
    ).toEqual(["Baridi", "Maji Loop", "Portside", "Souqsheet"].sort());
  });

  it("Q2 'List the companies… scores against the mandate… pros and cons' -- fits computed by code, cards, no model round, short named answer", async () => {
    const { text, blocks, modelCalls, executed } = await replay({
      question:
        "List the companies that have been reached out to so far and their scores against the mandate, including pros and cons of investing in them.",
      // Ranking-only meaning is certified by the existing reader.
      // What the model said live; it is never asked now.
      reading: { questionKind: "FIT" },
      script: [answer(LIVE_Q2)],
    });
    expect(modelCalls).toBe(0);
    // The five are read as one set, never one fit read per company.
    expect(executed.filter((name) => name === "fit_profile")).toHaveLength(0);
    expect(
      executed.filter((name) => name === "fit_top_candidates:named"),
    ).toHaveLength(1);
    const cards = cardsOf(blocks);
    expect(cards.map((card) => card.name)).toEqual([
      "Souqsheet",
      "Portside",
      "Maji Loop",
      "Baridi",
      "Termly",
    ]);
    for (const card of cards.slice(0, 4)) {
      expect(card.fit?.score).toBeGreaterThan(0);
      expect(card.reasons.length).toBeGreaterThan(0);
    }
    expect(cards.at(-1)?.fit).toBeNull();
    // Built from the facts (research 2026-10-07 §4): the set, the top
    // three by name with their scores, the caveats, then the open door.
    expect(text).toBe(
      "I looked at the five companies you've reached out to. The strongest fits for your mandate: Souqsheet at 10; then Portside at 8.5; then Maji Loop at 8. Cheque compatibility isn't known for any of them yet. One doesn't have enough information for a score yet. I've put them on screen. Want me to dig into one?",
    );
    expect(text).not.toMatch(/fits best, at|out of 10|Pros and cons/u);
    expect(text).not.toMatch(/can't provide|manufacture/u);
    expect(naturalRegisterIssues(text)).toEqual([]);
  });

  it("Q3 'Which specific companies in Kenya closely match the criteria?' -- the Kenya set only, cards, no disclaimers", async () => {
    const { text, blocks, modelCalls } = await replay({
      question: "Which specific companies in Kenya closely match the criteria?",
      // v98 (audit item 3): the reading carries the set and the place.
      reading: {
        questionKind: "FIT",
        fitQuestion: {
          text: "Which specific companies in Kenya closely match the criteria?",
          count: null,
          scope: "CANDIDATES",
          place: "Kenya",
        },
      },
      script: [answer(LIVE_Q3)],
    });
    expect(modelCalls).toBe(0);
    expect(cardsOf(blocks).map((card) => card.name)).toEqual([
      "Maji Loop",
      "Baridi",
    ]);
    expect(text).toMatch(/^In Kenya, I looked at two companies\./u);
    expect(text).toMatch(/Maji Loop at [\d.]+; then Baridi at [\d.]+/u);
    expect(naturalRegisterIssues(text, { spoken: true })).toEqual([]);
    expect(text.split(/\s+/u).length).toBeLessThanOrEqual(SPOKEN_WORDS_MAX);
  });

  it("without fit available, the live answers lose the unbacked 'on screen' and the repeated disclaimers", async () => {
    const q2 = await replay({
      question:
        "List the companies that have been reached out to so far and their scores against the mandate, including pros and cons of investing in them.",
      reading: { questionKind: "FIT" },
      script: [answer(LIVE_Q2)],
      fit: false,
    });
    expect(cardsOf(q2.blocks)).toEqual([]);
    expect(q2.text).not.toMatch(/on screen/iu);
    // The live model said "20"; the relationships it was given are five.
    // The claim check (step 6) keeps the invented count from being said.
    expect(q2.text).not.toMatch(/\b20\b/u);
    expect(q2.text).toMatch(/^I can't provide mandate scores/u);

    const q3 = await replay({
      question: "Which specific companies in Kenya closely match the criteria?",
      // v98 (audit item 3): the reading carries the set and the place.
      reading: {
        questionKind: "FIT",
        fitQuestion: {
          text: "Which specific companies in Kenya closely match the criteria?",
          count: null,
          scope: "CANDIDATES",
          place: "Kenya",
        },
      },
      script: [answer(LIVE_Q3)],
      fit: false,
    });
    expect(cardsOf(q3.blocks)).toEqual([]);
    expect(q3.text).not.toMatch(/on screen/iu);
    expect(q3.text).not.toMatch(/investment conclusion|mandate alignment/u);
    expect(naturalRegisterIssues(q3.text)).not.toContain("REPEATED_DISCLAIMER");
  });

  it("a spoken list answer with cards is at most three sentences before 'on screen'", async () => {
    const { text, blocks } = await replay({
      question: "What are the companies that you've reached out to?",
      spoken: true,
      script: [
        answer(
          "You've expressed interest in Baridi, Portside, Souqsheet and Maji Loop. Baridi is in Kenya. Portside is in Egypt. Souqsheet is in Nigeria. Maji Loop is in Kenya too.",
        ),
      ],
    });
    expect(cardsOf(blocks).length).toBeGreaterThanOrEqual(2);
    expect(text).toBe(
      "You've expressed interest in Baridi, Portside, Souqsheet and Maji Loop. Baridi is in Kenya. Portside is in Egypt. The details are on screen.",
    );
  });
});

describe("audit 2026-11-13 item 3: the reading decides the fit set and place (v98)", () => {
  const read = (
    text: string,
    scope: "CANDIDATES" | "RELATIONSHIPS" | "SAVED" | "PREVIOUS",
    place: string | null,
    count: number | null = null,
  ) => ({
    questionKind: "FIT",
    fitQuestion: {
      text,
      count,
      scope,
      ...(place === null ? {} : { place }),
    },
  });
  const KENYA = ["Maji Loop", "Baridi"];

  for (const [said, place] of [
    // No fit word, a lowercase place: the words' cues find nothing.
    ["who should I back in kenya", "kenya"],
    ["here in nairobi... sorry, I mean kenya: who's worth backing?", "Kenya"],
    ["Quelles entreprises au Kenya devrais-je soutenir ?", "Kenya"],
    ["¿A quién debería apoyar en Kenia?", "Kenya"],
  ] as const) {
    it(`"${said}" ranks the Kenya set by code, as read`, async () => {
      const { blocks, modelCalls } = await replay({
        question: said,
        reading: read(said, "CANDIDATES", place),
        script: [answer("unused")],
      });
      expect(modelCalls).toBe(0);
      expect(cardsOf(blocks).map((card) => card.name)).toEqual(KENYA);
    });
  }

  it("the reading's place overrides a conflicting place in the words", async () => {
    const said = "Which companies in Nigeria closely match? No, Kenya.";
    const { blocks } = await replay({
      question: said,
      reading: read(said, "CANDIDATES", "Kenya"),
      script: [answer("unused")],
    });
    expect(cardsOf(blocks).map((card) => card.name)).toEqual(KENYA);
  });

  it("the people I'm talking to: the reading's set, with no relationship words", async () => {
    const said = "how do the people I've been chatting with stack up?";
    const { blocks, modelCalls, executed } = await replay({
      question: said,
      reading: read(said, "RELATIONSHIPS", null),
      script: [answer("unused")],
    });
    expect(modelCalls).toBe(0);
    // Their five relationships, ranked; never the catalog.
    expect(executed).not.toContain("discover_companies");
    expect(cardsOf(blocks).length).toBe(5);
  });

  it("my saves, read as SAVED, is never their relationships", async () => {
    // Words that name their pipeline; the reading says saves (none here).
    const said = "rank my saves, not the ones I reached out to";
    const { blocks, executed } = await replay({
      question: said,
      reading: read(said, "SAVED", null),
      script: [answer("You have no saved companies yet.")],
    });
    expect(executed).not.toContain("discover_companies");
    expect(cardsOf(blocks)).toEqual([]);
  });

  it("a prepare warmed on the words is replaced by the reading's sweep", async () => {
    // The words alone sweep Nigeria; the reading says Kenya.
    const said = "Which companies in Nigeria closely match? Actually Kenya.";
    const { blocks, modelCalls } = await replay({
      question: said,
      warmFirst: true,
      reading: read(said, "CANDIDATES", "Kenya"),
      script: [answer("unused")],
    });
    expect(modelCalls).toBe(0);
    expect(cardsOf(blocks).map((card) => card.name)).toEqual(KENYA);
  });

  it("a prepare warmed on the same ask is reused, not swept twice", async () => {
    const said =
      "Which specific companies in Kenya closely match the criteria?";
    const { blocks, executed } = await replay({
      question: said,
      warmFirst: true,
      reading: read(said, "CANDIDATES", "Kenya"),
      script: [answer("unused")],
    });
    expect(cardsOf(blocks).map((card) => card.name)).toEqual(KENYA);
    // One relationships read, one candidate ranking: the warm sweep's.
    expect(
      executed.filter((name) => name === "fit_top_candidates").length,
    ).toBe(1);
  });
});

describe("a fit question in any words reaches the computed fit (live 2026-10-09)", () => {
  // Zino, production 677c9f53, 07:29-07:32 UTC: read as ADVICE and
  // researched on the public web, 23.2 s and 30.2 s. The turn reader now
  // reads FIT with its count; the words themselves decide nothing.
  const ASK = "Give me three good examples of companies I can invest in";
  const fit = (text: string, count: number | null) => ({
    questionKind: "FIT",
    fitQuestion: { text, count },
  });

  it("answers the reader's FIT from computed fits: exact count, no model, no web", async () => {
    const started = Date.now();
    const { text, blocks, modelCalls, executed } = await settled(
      replay({
        question: ASK,
        script: [answer("A slow researched answer.")],
        reading: fit(ASK, 3),
      }),
    );
    expect(modelCalls).toBe(0);
    expect(cardsOf(blocks)).toHaveLength(3);
    expect(executed).not.toContain("research_public_web");
    expect(
      executed.filter((name) => name.startsWith("fit_")).length,
    ).toBeGreaterThan(0);
    expect(text).toMatch(/Souqsheet/u);
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  it("'still waiting, can you do it or not' re-answers the pending ask, read as it", async () => {
    const { blocks, modelCalls } = await settled(
      replay({
        question: "Still waiting, can you do it or not",
        script: [answer("A fresh analysis.")],
        reading: fit(ASK, 3),
      }),
    );
    expect(modelCalls).toBe(0);
    expect(cardsOf(blocks)).toHaveLength(3);
  });

  it("other wordings, with no number, are the same path", async () => {
    for (const words of [
      "which ones could I actually invest in",
      "best companies for me",
    ]) {
      const { blocks, modelCalls } = await settled(
        replay({
          question: words,
          script: [answer("A model answer.")],
          reading: fit(words, null),
        }),
      );
      expect(modelCalls).toBe(0);
      expect(cardsOf(blocks).length).toBeGreaterThan(0);
    }
  });

  it("without the reader's FIT the same words are not swept by code", async () => {
    const { modelCalls } = await settled(
      replay({
        question: ASK,
        script: [answer("You could look at Souqsheet.")],
      }),
    );
    expect(modelCalls).toBeGreaterThan(0);
  });
});

describe("companies of a kind through the answer path (K1, live 2026-10-09 15:57)", () => {
  it("'show me three fintech companies': three catalog cards, the basis said, no model call", async () => {
    const started = Date.now();
    const { text, blocks, modelCalls, executed } = await settled(
      replay({
        question: "Show me three fintech companies",
        script: [answer("Your mandate focuses on fintech across Africa.")],
        reading: {
          questionKind: "DISCOVER_COMPANIES",
          discoverCompanies: {
            text: "Show me three fintech companies",
            sectors: ["fintech"],
            countries: [],
            stages: [],
            count: 3,
            ranking: "NONE",
            mandateRelevant: false,
            previous: false,
          },
        },
      }),
    );
    expect(modelCalls).toBe(0);
    // Owner 2026-10-23: an investor's list is ranked by fit with the mandate.
    expect(cardsOf(blocks)).toHaveLength(3);
    expect(cardsOf(blocks)[0]?.fit).not.toBeNull();
    expect(text).toMatch(
      /^Three fintech companies on Capital Q, ranked by fit with your mandate: /u,
    );
    expect(text).not.toMatch(/listed by name/u);
    expect(executed).not.toContain("research_public_web");
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});

describe("an investor asking what to look into gets the mandate's ranking (owner 2026-10-23)", () => {
  // Zino Aviation, production 15:19 UTC: read as DISCOVER_COMPANIES with no
  // ranking, answered with three companies in alphabetical order.
  // The turn reader's reading decides, never the words (owner rule
  // 2026-10-23): these are the readings its contract asks for, and the
  // phrasings beside them are the eval cases for the reader itself.
  const discover = (
    text: string,
    count: number | null,
    sectors: readonly string[] = [],
    forMandate = true,
  ) => ({
    questionKind: "DISCOVER_COMPANIES" as const,
    discoverCompanies: {
      text,
      sectors: [...sectors],
      countries: [],
      stages: [],
      count,
      ranking: forMandate ? ("FIT" as const) : ("NONE" as const),
      mandateRelevant: forMandate,
      previous: false,
    },
  });
  const ranked = async () =>
    cardsOf(
      (
        await replay({
          question: "Give me the top three companies that fit my mandate",
          script: [answer("A model answer.")],
          reading: {
            questionKind: "FIT",
            fitQuestion: {
              text: "Give me the top three companies that fit my mandate",
              count: 3,
            },
          },
        })
      ).blocks,
    ).map((card) => card.name);

  it("the owner's words get the same ranked three as 'top three that fit my mandate', never a list by name", async () => {
    const expected = await ranked();
    expect(expected).toHaveLength(3);
    for (const [words, count] of [
      [
        "Can you help me find like... Like three companies that's I should look into",
        3,
      ],
      ["What should I invest in?", 3],
      ["Find me 3 companies", 3],
      ["Can you recommend three companies?", 3],
    ] as const) {
      const { text, blocks, modelCalls, executed } = await replay({
        question: words,
        script: [answer("A model answer.")],
        reading: discover(words, count),
      });
      expect(modelCalls).toBe(0);
      expect(text).not.toMatch(/listed by name/u);
      expect(cardsOf(blocks).map((card) => card.name)).toEqual(expected);
      expect(executed.some((name) => name.startsWith("fit_"))).toBe(true);
      // F-60: one ranking truth, the catalog's fit ranking over every match.
      expect(executed).toContain("discover_companies");
    }
  });

  it("a comparison of named companies, fit with the mandate included, never appends the catalog's ranking", async () => {
    // Live 2026-11-13 (savanna-seed): "Compare Ajopot, Ledgerline and
    // Clinicrest side by side: ... and fit with my mandate" was read as a
    // FIT question naming no single company, so the catalog's top ten was
    // appended under the comparison.
    const words =
      "Compare Ajopot, Ledgerline and Clinicrest side by side: country, stage, sector, how much each is raising, traction, and fit with my mandate.";
    const { text, executed } = await replay({
      question: words,
      script: [answer("A model answer.")],
      reading: {
        questionKind: "FIT",
        fitQuestion: { text: words, count: 3 },
        compare: { count: null, names: ["Ajopot", "Ledgerline", "Clinicrest"] },
      },
    });
    expect(executed).not.toContain("discover_companies");
    expect(text).not.toMatch(/Ranked by fit with your mandate, the top/u);
  });

  it("with a sector named, the catalog of that kind, ranked by fit with the mandate", async () => {
    const words = "Find me three fintech companies I should look into";
    const { text, modelCalls } = await replay({
      question: words,
      script: [answer("A model answer.")],
      reading: discover(words, 3, ["fintech"]),
    });
    expect(modelCalls).toBe(0);
    expect(text).toMatch(/ranked by fit with your mandate/u);
    expect(text).not.toMatch(/listed by name/u);
  });

  it("'show me the five companies that best fit my mandate' names every one it shows, with its score", async () => {
    // Coordinator's journey 2026-10-23 (investor.savanna-seed): spoken as
    // "Your best fit: Mizan at 8.8", because the words alone read "best
    // fit" as one. The reader's count decides.
    const words = "Show me the five companies that best fit my mandate";
    const { text, blocks, modelCalls } = await replay({
      question: words,
      script: [answer("A model answer.")],
      reading: {
        questionKind: "FIT",
        fitQuestion: { text: words, count: 5, mandateRelevant: true },
      },
    });
    expect(modelCalls).toBe(0);
    const shown = cardsOf(blocks);
    expect(shown.length).toBeGreaterThan(1);
    expect(shown.length).toBeLessThanOrEqual(5);
    expect(text).not.toMatch(/^Your best fit:/u);
    for (const card of shown.filter((one) => one.fit !== null)) {
      expect(text).toContain(card.name);
    }
  });

  it("'rank them by my mandate' after a list nobody could score gives the mandate's top three, and says why", async () => {
    const expected = await ranked();
    // Three companies Capital Q cannot score (no fit on record).
    const unscorable = ["Abodeeon Systems", "Abodeio Technologies", "Abodely"];
    const card = (name: string, index: number) => ({
      key: `abode-${String(index)}`,
      name,
      line: null,
      hue: index + 1,
      fit: null,
      reasons: ["Listed by name."],
      measures: [],
      view: null,
      said: null,
      sourceCount: 0,
      subject: {
        kind: "COMPANY",
        companyId: `0000aaaa-0000-4000-8000-00000000000${String(index)}`,
      },
    });
    const words =
      "Oh, can you rank them for me, please? Like I'm talking of the top three based on my mandate";
    const { text, blocks, modelCalls } = await replay({
      question: words,
      before: [
        { role: "USER", content: "Find me three companies" },
        {
          role: "Q",
          content: `Here are three companies on Capital Q: ${unscorable.join(", ")}. They're listed by name, not ranked.`,
          blocks: [
            {
              kind: "ANSWER_CARDS",
              shape: "RANKED",
              title: "Companies on Capital Q",
              cards: unscorable.map(card),
              followUps: [],
            },
          ] as never,
        },
      ],
      script: [answer("A model answer.")],
      reading: {
        questionKind: "FIT",
        fitQuestion: {
          text: words,
          count: 3,
          previous: true,
          mandateRelevant: true,
        },
      },
    });
    expect(modelCalls).toBe(0);
    expect(text).toMatch(/None of the companies I just listed/u);
    expect(text).not.toMatch(/Here are the same three/u);
    expect(cardsOf(blocks).map((one) => one.name)).toEqual(expected);

    // Read as only "rank those", not against the mandate: those it stays.
    const plain = await replay({
      question: "Rank them",
      before: [
        { role: "USER", content: "Find me three companies" },
        {
          role: "Q",
          content: "Here are three companies on Capital Q.",
          blocks: [
            {
              kind: "ANSWER_CARDS",
              shape: "RANKED",
              title: "Companies on Capital Q",
              cards: unscorable.map(card),
              followUps: [],
            },
          ] as never,
        },
      ],
      script: [answer("A model answer.")],
      reading: {
        questionKind: "FIT",
        fitQuestion: { text: "Rank them", count: 3, previous: true },
      },
    });
    expect(plain.text).not.toMatch(/None of the companies I just listed/u);
  });

  it("'list fintech companies alphabetically', read as by name, is a list in name order", async () => {
    const words = "List three fintech companies alphabetically";
    const reading = discover(words, 3, ["fintech"], false);
    const { text } = await replay({
      question: words,
      script: [answer("A model answer.")],
      reading: {
        ...reading,
        discoverCompanies: { ...reading.discoverCompanies, ranking: "NAME" },
      },
    });
    expect(text).toMatch(/In name order, as you asked\./u);
  });

  it("routes on the reading alone: the same words read as a plain list are a plain list", async () => {
    // No phrase list rescues a reading: what the reader understood decides.
    const words = "Can you help me find three companies I should look into";
    const { text, executed } = await replay({
      question: words,
      script: [answer("A model answer.")],
      reading: discover(words, 3, [], false),
    });
    // The catalog answers, ranked by fit as every investor list is; the
    // words did not turn it into the candidate sweep.
    expect(executed).toContain("discover_companies");
    expect(executed).not.toContain("fit_top_candidates");
    // Its cards are read as one set, not one fit read per company.
    expect(executed).toContain("fit_top_candidates:named");
    expect(executed).not.toContain("fit_profile");
    expect(text).not.toMatch(/listed by name/u);
  });
});

describe("the cheapest correct path (K8)", () => {
  it("a named other keeps lookup tools even when a prepared subject was supplied", async () => {
    const { toolsOffered } = await replay({
      question: "What does Portside do, from its declared company profile?",
      mandate: true,
      script: [answer("I need Portside's authorized profile for that answer.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
        aboutNamedOther: true,
      },
    });
    expect(toolsOffered).toBeGreaterThan(0);
  });
  it("'what is my mandate' with the mandate prepared: one model call, no tool round", async () => {
    const { modelCalls, toolsOffered } = await replay({
      question: "what is my mandate?",
      mandate: true,
      script: [answer("Halyard Capital invests as a VC; no mandate yet.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
    });
    expect(modelCalls).toBe(1);
    expect(toolsOffered).toBe(0);
  });

  /**
   * Owner 19 Nov 2026 (run 940deee8): "is there a way for me to put that
   * there, or do I need to put it in my description?" went the prepared
   * path with no tools, and Q said "I can't change it from here". The
   * answer is still written without tools, but Q is told it can make the
   * change and asks what it should say.
   */
  it("a prepared-context answer for someone Q can act for never says Q can take no action", async () => {
    const { toolsOffered, prompt } = await replay({
      question:
        "is there a way for me to put my post-investment support there, or do I need to put it in my description?",
      mandate: true,
      canAct: true,
      script: [answer("I can add it to your description; what should it say?")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
    });
    expect(toolsOffered).toBe(0);
    expect(prompt).toContain(ACTS_HELD_BACK_NOTE);
    expect(prompt).not.toContain("No tools are available");
  });

  it("with nothing it could act through, the prepared answer still says no actions", async () => {
    const { prompt } = await replay({
      question: "what is my mandate?",
      mandate: true,
      script: [answer("Halyard Capital invests as a VC; no mandate yet.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
    });
    expect(prompt).not.toContain(ACTS_HELD_BACK_NOTE);
    expect(prompt).toContain("No tools are available");
  });

  it("the same question with nothing prepared keeps the full path and its tools", async () => {
    const { toolsOffered } = await replay({
      question: "what is my mandate?",
      script: [answer("Let me look.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
    });
    expect(toolsOffered).toBeGreaterThan(0);
  });
});

describe("their own mandate from the working snapshot (K Part 4)", () => {
  const KEPT = {
    displayName: "Halyard Capital",
    investorType: "VC",
    deploymentState: "ACTIVELY_DEPLOYING",
    mandates: [],
  };

  it("a current Tier A copy answers 'what is my mandate' with no mandate tool read", async () => {
    const remembered: unknown[] = [];
    const { modelCalls, toolsOffered, executed } = await replay({
      question: "what is my mandate?",
      mandate: true,
      script: [answer("Halyard Capital invests as a VC.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
      ownMandateReads: {
        get: () => Promise.resolve(KEPT),
        remember: (_actor, data) => {
          remembered.push(data);
          return Promise.resolve();
        },
      },
    });
    expect(executed).not.toContain("get_investor_mandate");
    expect(remembered).toEqual([]);
    // Still the prepared-context path: one model call, no tool round.
    expect(modelCalls).toBe(1);
    expect(toolsOffered).toBe(0);
  });

  it("without a current copy, the tool reads it and the read is kept", async () => {
    const remembered: unknown[] = [];
    const { executed } = await replay({
      question: "what is my mandate?",
      mandate: true,
      script: [answer("Halyard Capital invests as a VC.")],
      reading: {
        questionKind: "THEIR_OWN_RECORDS",
        preparedSubject: "MANDATE",
      },
      ownMandateReads: {
        get: () => Promise.resolve(null),
        remember: (_actor, data) => {
          remembered.push(data);
          return Promise.resolve();
        },
      },
    });
    expect(executed).toContain("get_investor_mandate");
    expect(remembered).toHaveLength(1);
  });
});

describe("owner's account, live 2026-11-06: 'find me new companies online that i would be interested in'", () => {
  const words = "find me new companies online that i would be interested in";
  const reader = {
    kind: "JSON" as const,
    value: {
      companies: [
        {
          name: "Owo Rails",
          founders: [],
          does: null,
          sector: null,
          stage: null,
          place: null,
          sourceRefs: [0],
          quote: "Owo Rails",
        },
      ],
    },
  };
  const ask = (alsoOnCapitalQ: boolean) => ({
    text: words,
    sectors: [],
    countries: [],
    stages: [],
    count: null,
    alsoOnCapitalQ,
  });

  it("answers with both: Capital Q's top 3 by mandate fit in one line, then the web's list", async () => {
    const { text, blocks, executed } = await replay({
      question: words,
      web: true,
      script: [reader],
      reading: { questionKind: "FIT", webDiscovery: ask(true) },
    });
    expect(executed).toContain("research_public_web");
    expect(executed).toContain("discover_companies");
    expect(text).toMatch(
      /^On Capital Q, your top \d by mandate fit: \*\*[^*]+\*\*/u,
    );
    expect(text).toContain("From the public web:");
    expect(text).toContain("**Owo Rails** · founded 2025");
    expect(cardsOf(blocks).length).toBeGreaterThan(0);
    expect(cardsOf(blocks).length).toBeLessThanOrEqual(3);
  });

  it("an ask for the web alone is the web's list alone", async () => {
    const { text, executed } = await replay({
      question: "find me new companies online",
      web: true,
      script: [reader],
      reading: { questionKind: "DISCOVER_COMPANIES", webDiscovery: ask(false) },
    });
    expect(executed).toContain("research_public_web");
    expect(executed).not.toContain("discover_companies");
    expect(text).not.toContain("On Capital Q, your top");
    expect(text).toContain("**Owo Rails**");
  });
});

describe("round 4 · 5: 'find more online' after a discovery list is the web only (live 2026-11-06)", () => {
  it("shows no top-3 line, no cards and no tie line, and leaves out what was listed", async () => {
    const earlier =
      "I searched the public web and found 1 company.\n\n1. **Owo Rails** · founded 2025 — Founders: Bisi Adewale. Fit: fintech. Source: [weetracker.example](https://weetracker.example/fintech).";
    const { text, blocks, executed } = await replay({
      question:
        "can you find more online? that maybe not exist in capital Q yet",
      web: true,
      before: [
        {
          role: "USER",
          content: "find me new companies online that i would be interested in",
        },
        { role: "Q", content: earlier },
      ],
      script: [
        {
          kind: "JSON",
          value: {
            companies: [
              {
                name: "Owo Rails",
                founders: [],
                does: null,
                sector: null,
                stage: null,
                place: null,
                sourceRefs: [0],
                quote: "Owo Rails",
              },
            ],
          },
        },
      ],
      reading: {
        questionKind: "FIT",
        webDiscovery: {
          text: "can you find more online? that maybe not exist in capital Q yet",
          sectors: [],
          countries: [],
          stages: [],
          count: null,
          alsoOnCapitalQ: true,
        },
      },
    });
    expect(executed).toContain("research_public_web");
    expect(executed).not.toContain("discover_companies");
    expect(text).not.toContain("On Capital Q, your top");
    expect(text).not.toMatch(/\btied\b/u);
    expect(cardsOf(blocks)).toEqual([]);
    // Owo Rails was listed already: nothing new, said honestly.
    expect(text).toMatch(/only named companies I've already listed/u);
  });
});

describe("round 6: no stray tie line after a web discovery (live 2026-11-06)", () => {
  it("names Capital Q's top 3 in the line itself and appends no tie line, even when they tie", async () => {
    const { text } = await replay({
      question: "find me new companies online that i would be interested in",
      web: true,
      tied: true,
      script: [
        {
          kind: "JSON",
          value: {
            companies: [
              {
                name: "Owo Rails",
                founders: [],
                does: null,
                sector: null,
                stage: null,
                place: null,
                sourceRefs: [0],
                quote: "Owo Rails",
              },
            ],
          },
        },
      ],
      reading: {
        questionKind: "FIT",
        webDiscovery: {
          text: "find me new companies online that i would be interested in",
          sectors: [],
          countries: [],
          stages: [],
          count: null,
          alsoOnCapitalQ: true,
        },
      },
    });
    expect(text).toMatch(/^On Capital Q, your top \d by mandate fit:/u);
    expect(text).not.toMatch(/\btied\b/u);
    expect(text).not.toContain("(on the cards)");
    expect(text).toContain("**Owo Rails**");
  });
});

describe("HQ-2: offers only at natural breaks, and the humanness lint", () => {
  const SAID =
    "I read your records and the companies you ask about, and say what the evidence shows and what it doesn't. Want me to show you how I'd look at a company?";

  it("drops a closing offer after a quick answer: it ends where the answer ends", async () => {
    const { text } = await replay({
      question: "What do you actually do?",
      reading: { answerKind: "LOOKUP" },
      script: [answer(SAID)],
    });
    expect(text).toMatch(/^I read your records/u);
    expect(text).not.toMatch(/Want me to/u);
    expect(naturalRegisterIssues(text, { offerAllowed: false })).toEqual([]);
  });

  it("keeps it after an analysis was delivered: a natural break", async () => {
    const { text } = await replay({
      question: "What do you actually do?",
      reading: { answerKind: "ANALYSIS" },
      script: [answer(SAID)],
    });
    expect(text).toMatch(/Want me to show you how I'd look at a company\?$/u);
  });

  it("keeps a real clarifying question: only offers are dropped", async () => {
    const { text } = await replay({
      question: "Help me with investors",
      reading: {
        answerKind: "ANALYSIS",
        underspecified: true,
        costlyIfWrong: true,
      },
      script: [
        answer(
          "Happy to dig in on investors for your raise. Is this about finding new ones, or about the ones you're already talking to?",
        ),
      ],
    });
    expect(text).toMatch(/already talking to\?$/u);
  });

  it("an unshaped turn keeps today's behaviour", async () => {
    const { text } = await replay({
      question: "What do you actually do?",
      script: [answer(SAID)],
    });
    expect(text).toMatch(/Want me to/u);
  });
});
