import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { PermittedContextPlan, QResultBlock } from "@capital-q/contracts";
import type {
  QAnswerRequest,
  QConversationMessage,
  QOfferedTool,
  QRuntimeRepositories,
  QToolCallOutcome,
  QToolPort,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import {
  createFakeModelProvider,
  createInMemoryModelUsageRepository,
  createModelGateway,
  createModelProviderRegistry,
  createStaticModelCatalog,
} from "../src/index.js";
import { createModelGatewayQAnswer } from "../src/q/index.js";
import type { QPageMovePort } from "../src/q/navigation-decision.js";
import {
  openedCounterpart,
  openedRecordMismatch,
  turnSubjectNotes,
} from "../src/q/opened-record.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Live 2026-12-06, production ca3e04e8b, fictional investor Savanna, typed
 * from /home. Turn 1 "tell me about Watchly and Ledgerfold" (fit cards);
 * turn 2 "which of them is further along?" (Ledgerfold favoured); turn 3
 * "open that one" opened Ledgerfold's page (OPEN_RECORD_PAGE 84b9641f-...)
 * while the same answer said "I can't open Watchly's website from here
 * because that address isn't available in this conversation" and described
 * Watchly. Replayed with a fake model: no provider, no network, a fixed
 * clock.
 */

const NOW = new Date("2026-12-06T00:10:00.000Z");
const INVESTOR_ORG = "1c4b9266-350c-409d-9582-04a0f771b8a8";
const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";
const SHOWN: readonly [string, string][] = [
  [WATCHLY, "Watchly"],
  [LEDGERFOLD, "Ledgerfold"],
];

/** What the answer model wrote on production for turn 3. */
const LIVE_TEXT =
  "I can't open Watchly's website from here because that address isn't available in this conversation. Watchly sells loss-prevention cameras to small retailers in Accra.";

const openLedgerfold: QResultBlock = {
  kind: "UI_INTENT",
  intent: { kind: "OPEN_RECORD_PAGE", page: "COMPANY", id: LEDGERFOLD },
};

const offered = (name: string, toolName: string): QOfferedTool => ({
  toolName,
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name,
    description: name,
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: null,
});

function build(
  said: string,
  answer: string,
  options: { readonly pageMoves?: QPageMovePort } = {},
) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [
      {
        kind: "JSON",
        value: {
          answer,
          responseShape: "CONCISE",
          insufficientEvidence: false,
        },
      },
    ],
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
  const run = randomUUID();
  const conversation = randomUUID();
  const at = NOW.toISOString();
  const message = (
    role: "USER" | "Q",
    content: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id: randomUUID(),
    tenantId: TENANT,
    conversationId: conversation,
    runId: randomUUID(),
    role,
    content,
    contentType: "TEXT",
    createdAt: at,
    ...extra,
  });
  const messages = [
    message("USER", "tell me about Watchly and Ledgerfold"),
    message(
      "Q",
      "Watchly sells loss-prevention cameras in Accra; Ledgerfold builds bookkeeping software in Lagos.",
      {
        blocks: [
          {
            kind: "ANSWER_CARDS",
            cards: SHOWN.map(([companyId, name]) => ({
              name,
              subject: { kind: "COMPANY", companyId },
            })),
          },
        ],
      },
    ),
    message("USER", "which of them is further along?"),
    message(
      "Q",
      "Ledgerfold is further along on what each states: seed with a stated MRR, while Watchly is pre-seed.",
    ),
    message("USER", said, { runId: run }),
  ] as unknown as QConversationMessage[];
  const stored: { content: string; blocks?: readonly QResultBlock[] }[] = [];
  const tools: QToolPort = {
    offer: () => Promise.resolve([offered("get_company", "company.get")]),
    execute: (proposal) =>
      Promise.resolve({
        callId: proposal.callId,
        toolName: "company.get",
        toolVersion: 1,
        classification: "READ_ONLY",
        status: "SUCCEEDED",
        failureCode: null,
        sensitivity: "CONFIDENTIAL",
        latencyMs: 1,
        result: { ok: true, data: { status: "NONE" } },
      } as unknown as QToolCallOutcome),
  };
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (
        _tx: unknown,
        input: { content: string; blocks?: readonly QResultBlock[] },
      ) => {
        stored.push(input);
        return Promise.resolve({
          ...messages.at(-1),
          id: randomUUID(),
          role: "Q",
          content: input.content,
        } as QConversationMessage);
      },
      findById: () => Promise.resolve(null),
    },
    runs: { allocateEventSequence: () => Promise.resolve(2) },
    runEvents: { append: () => Promise.resolve({}) },
  } as unknown as QRuntimeRepositories;
  const seam = createModelGatewayQAnswer({
    gateway,
    repositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    tools,
    now: () => NOW,
    ...(options.pageMoves === undefined
      ? {}
      : { pageMoves: options.pageMoves }),
  });
  const request = {
    runId: run,
    tenantId: TENANT,
    actorUserId: USER,
    actor: ActorContextSchema.parse({
      userId: USER,
      tenantId: TENANT,
      actorType: "HUMAN",
    }),
    correlationId: `cor_${run}`,
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: {
      runId: run,
      tenantId: TENANT,
      actor: { userId: USER },
      purpose: { capability: "ANSWER", taskClass: "GENERAL_QUESTION" },
      subjects: [],
      screen: { route: "HOME" },
      scopes: [
        { kind: "OWN_Q_CONVERSATION" },
        {
          kind: "INVESTOR_MANDATE",
          subject: {
            kind: "INVESTOR_ORGANISATION",
            investorOrganisationId: INVESTOR_ORG,
          },
        },
      ],
      denied: [],
      maxSensitivity: "CONFIDENTIAL",
    } as unknown as PermittedContextPlan,
  } as unknown as QAnswerRequest;
  return { seam, request, alpha, stored };
}

/** The move code resolved and opened for "that one" (q-specialists). */
const openedByCode = {
  leadBlocks: [openLedgerfold],
  openedRecord: { page: "COMPANY", id: LEDGERFOLD, name: "Ledgerfold" },
} as const;

const promptOf = (alpha: ReturnType<typeof build>["alpha"]) =>
  (alpha.calls.at(-1)?.request.messages ?? [])
    .map((message) =>
      typeof message.content === "string" ? message.content : "",
    )
    .join("\n");

const opensIn = (blocks: readonly QResultBlock[] | undefined) =>
  openedCounterpart(blocks ?? []);

/** A page-move port whose decision opened Ledgerfold (W4). */
const decided = (how: "JOINED" | "PUBLISHED"): QPageMovePort => ({
  start: () => undefined,
  settle: (_request, blocks) =>
    Promise.resolve(
      how === "JOINED" ? [...(blocks ?? []), openLedgerfold] : blocks,
    ),
  movedTo: () => (how === "PUBLISHED" ? [openLedgerfold] : undefined),
});

describe("Savanna 2026-12-06 replayed: 'open that one' opens Ledgerfold", () => {
  it("the answer is told the opened record is its subject", async () => {
    const { seam, request, alpha } = build(
      "open that one",
      "Ledgerfold is open on your screen.",
    );
    await seam.answer({ ...request, ...openedByCode });
    const prompt = promptOf(alpha);
    expect(prompt).toContain("WHAT THIS TURN OPENED");
    expect(prompt).toMatch(/they mean Ledgerfold/u);
    expect(prompt).toContain(LEDGERFOLD);
  });

  it("the live text (Watchly's website, Watchly described) is replaced by the opening line; the move stands", async () => {
    const { seam, request, stored } = build("open that one", LIVE_TEXT);
    const done = await seam.answer({ ...request, ...openedByCode });
    expect(done.kind).toBe("ANSWERED");
    const last = stored.at(-1);
    expect(last?.content).toBe("I've opened Ledgerfold.");
    expect(opensIn(last?.blocks)).toBe(LEDGERFOLD);
  });

  it("an answer that keeps to Ledgerfold is stored as written", async () => {
    const text =
      "I've opened Ledgerfold. It builds bookkeeping software for small firms in Lagos.";
    const { seam, request, stored } = build("open that one", text);
    await seam.answer({ ...request, ...openedByCode });
    expect(stored.at(-1)?.content).toBe(text);
  });

  // The same check whatever the words: code reads the records, not them.
  for (const [said, spoken] of [
    ["pull that one up for me", false],
    ["um yeah open the one you just said", true],
    ["ouvre celle-là", false],
    ["ábrela, por favor", false],
  ] as const) {
    it(`a paraphrase, "${said}", is held to the opened record`, async () => {
      const { seam, request, stored } = build(said, LIVE_TEXT);
      await seam.answer({
        ...request,
        ...openedByCode,
        ...(spoken ? { spoken: true } : {}),
      });
      expect(stored.at(-1)?.content).toBe("I've opened Ledgerfold.");
    });
  }

  it("the page-move decision's move joined at persist time is held the same way", async () => {
    const { seam, request, stored } = build("open that one", LIVE_TEXT, {
      pageMoves: decided("JOINED"),
    });
    await seam.answer(request);
    const last = stored.at(-1);
    expect(opensIn(last?.blocks)).toBe(LEDGERFOLD);
    expect(last?.content).toBe("I've opened Ledgerfold.");
  });

  it("a move already published as its own message holds the answer too", async () => {
    const { seam, request, stored } = build("open that one", LIVE_TEXT, {
      pageMoves: decided("PUBLISHED"),
    });
    await seam.answer(request);
    expect(stored.at(-1)?.content).toBe("I've opened Ledgerfold.");
  });

  it("follow-up: they ask about Watchly beside the move, so Watchly may be described", async () => {
    const text =
      "I've opened Ledgerfold. Watchly, by contrast, is pre-seed and states no traction.";
    const { seam, request, stored } = build(
      "open that one and remind me how Watchly differs",
      text,
    );
    await seam.answer({ ...request, ...openedByCode });
    expect(stored.at(-1)?.content).toBe(text);
  });

  it("negative: 'open Watchly's website' with a website on record opens no record page and is unchanged", async () => {
    const text =
      "Here's Watchly's website: https://watchly.example. It opens in a new tab.";
    const { seam, request, stored } = build("open Watchly's website", text);
    await seam.answer(request);
    const last = stored.at(-1);
    expect(last?.content).toBe(text);
    expect(opensIn(last?.blocks)).toBe(null);
  });

  it("negative: no move at all leaves a Watchly answer alone", async () => {
    const text = "Watchly sells loss-prevention cameras in Accra.";
    const { seam, request, stored } = build("what does Watchly do?", text);
    await seam.answer(request);
    expect(stored.at(-1)?.content).toBe(text);
  });
});

describe("opened-record.ts, by code", () => {
  const earlier = [
    {
      role: "Q",
      content: "",
      blocks: [
        {
          kind: "ANSWER_CARDS",
          cards: SHOWN.map(([companyId, name]) => ({
            name,
            subject: { kind: "COMPANY", companyId },
          })),
        },
      ],
    },
  ] as unknown as QConversationMessage[];
  const base = {
    blocks: [openLedgerfold],
    request: {},
    said: "open that one",
    earlier,
  } as const;

  it("names the other record and the line; never a word list", () => {
    const verdict = openedRecordMismatch({ ...base, content: LIVE_TEXT });
    expect(verdict?.others).toEqual(["Watchly"]);
    expect(verdict?.line).toBe("I've opened Ledgerfold.");
  });

  it("a name inside the opened record's own name is not another record", () => {
    const shared = [
      {
        role: "Q",
        content: "",
        blocks: [
          {
            kind: "ANSWER_CARDS",
            cards: [
              {
                name: "Ledgerfold Pay",
                subject: { kind: "COMPANY", companyId: LEDGERFOLD },
              },
              {
                name: "Ledgerfold",
                subject: { kind: "COMPANY", companyId: WATCHLY },
              },
            ],
          },
        ],
      },
    ] as unknown as QConversationMessage[];
    expect(
      openedRecordMismatch({
        ...base,
        earlier: shared,
        content: "I've opened Ledgerfold Pay.",
      }),
    ).toBe(null);
  });

  it("a comparison, or another record the reading bound, is asked about", () => {
    expect(
      openedRecordMismatch({
        ...base,
        content: LIVE_TEXT,
        request: { answerKind: "COMPARISON" },
      }),
    ).toBe(null);
    expect(
      openedRecordMismatch({
        ...base,
        content: LIVE_TEXT,
        request: { referencedCompanyIds: [WATCHLY] },
      }),
    ).toBe(null);
  });

  it("two records opened at once, or none, name no subject", () => {
    const openWatchly: QResultBlock = {
      kind: "UI_INTENT",
      intent: { kind: "OPEN_RECORD_PAGE", page: "COMPANY", id: WATCHLY },
    };
    expect(
      openedRecordMismatch({
        ...base,
        blocks: [openLedgerfold, openWatchly],
        content: LIVE_TEXT,
      }),
    ).toBe(null);
    expect(
      openedRecordMismatch({ ...base, blocks: [], content: LIVE_TEXT }),
    ).toBe(null);
  });

  it("an opened record known only by id is said plainly", () => {
    const verdict = openedRecordMismatch({
      ...base,
      earlier: [
        {
          role: "Q",
          content: "",
          blocks: [
            {
              kind: "ANSWER_CARDS",
              cards: [
                {
                  name: "Watchly",
                  subject: { kind: "COMPANY", companyId: WATCHLY },
                },
              ],
            },
          ],
        },
      ] as unknown as QConversationMessage[],
      content: LIVE_TEXT,
    });
    expect(verdict?.line).toBe("I've opened it for you.");
  });

  it("subject notes: references first, then the opened record", () => {
    expect(turnSubjectNotes({})).toEqual([]);
    const notes = turnSubjectNotes({
      references: " that one: Ledgerfold",
      openedRecord: { page: "COMPANY", id: LEDGERFOLD, name: "Ledgerfold" },
    });
    expect(notes).toHaveLength(2);
    expect(notes[1]?.content).toMatch(/WHAT THIS TURN OPENED/u);
  });
});
