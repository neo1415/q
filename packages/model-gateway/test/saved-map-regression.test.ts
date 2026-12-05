import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { PermittedContextPlan } from "@capital-q/contracts";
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
} from "../src/index.js";
import { readNamedInAnswer } from "../src/q/answer-map-read.js";
import { RunRead } from "../src/q/card-subjects.js";
import { mayDrawCompaniesMap } from "../src/q/companies-map.js";
import { createModelGatewayQAnswer } from "../src/q/index.js";
import { countryWords } from "../src/q/named-company-fact.js";
import { analystResultBlocks } from "../src/q/result-blocks.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";

/**
 * Live 2026-12-05 (production b329c0133, run f9c0d534), replayed with
 * fakes. An investor's first turn on Home, "put the companies I saved on
 * a map", was read TOOL_REQUEST / NAVIGATE with no destination; no map was
 * drawn by code, and the model's answer placed every company the run had
 * read -- her feed, her relationships and the companies she PASSED on --
 * beside words about three countries. Now: the saves, and only the saves,
 * are placed, and the countries said are the drawn set's.
 */

type Co = readonly [id: string, name: string, country: string];
const co = (n: number, name: string, country: string): Co => [
  `5b1f3c6e-7a1d-4c2b-9e3f-1a2b3c4d5e${String(n).padStart(2, "0")}`,
  name,
  country,
];
const SAVED: readonly Co[] = [
  co(1, "Watchly", "GH"),
  co(2, "Brancheon Works", "ZA"),
  co(3, "Basketari", "EG"),
];
const PASSED: readonly Co[] = [
  co(4, "Rankpay", "TZ"),
  co(5, "Shambasense", "UG"),
  co(6, "Laterra Bricks", "RW"),
];
const RELATIONSHIPS: readonly Co[] = [co(7, "Kivu Traceworks", "CD")];
const FEED: readonly Co[] = [
  co(8, "Maji Loop", "KE"),
  co(9, "Clinicrest", "SN"),
];
const ALL = [...SAVED, ...PASSED, ...RELATIONSHIPS, ...FEED];
const AT = "2026-12-05T18:57:00.000Z";

const offered = (name: string): QOfferedTool => ({
  toolName: name,
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name,
    description: name,
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: "REVIEWING_COMPANY",
});

const ok = (toolName: string, data: unknown) =>
  ({
    toolName,
    toolVersion: 1,
    classification: "READ_ONLY",
    status: "SUCCEEDED",
    failureCode: null,
    sensitivity: "INTERNAL",
    latencyMs: 1,
    result: { ok: true, data },
  }) as unknown as Omit<QToolCallOutcome, "callId">;

function outcome(proposal: QToolProposal): Omit<QToolCallOutcome, "callId"> {
  const args = proposal.arguments as Record<string, unknown>;
  const decided = (rows: readonly Co[]) =>
    rows.map(([companyId, name]) => ({ companyId, name, stageCode: "seed" }));
  if (proposal.name === "list_my_relationships") {
    return ok(proposal.name, {
      yourSide: "INVESTOR",
      relationshipsRead: "OK",
      relationships: RELATIONSHIPS.map(([id, name]) => ({
        relationshipId: randomUUID(),
        counterpart: { kind: "COMPANY", id, name },
        state: "CONNECTED",
        stateSince: AT,
        milestones: [],
        nextStep: "NONE",
        lastMessage: null,
        messagesRead: "OK",
      })),
      saved: decided(SAVED),
      passed: decided(PASSED),
      truthClass: "VERIFIED",
      source: "Capital Q relationship history",
    });
  }
  if (proposal.name === "discovery_slate") {
    return ok(proposal.name, {
      items: FEED.map(([companyId, name, country]) => ({
        companyId,
        name,
        headquartersCountry: country,
      })),
    });
  }
  const one = ALL.find(([id]) => id === args["companyId"]);
  if (proposal.name === "get_company" && one !== undefined) {
    return ok(proposal.name, {
      companyId: one[0],
      canonicalName: one[1],
      legalName: null,
      websiteUrl: null,
      foundedDate: null,
      headquartersCountry: one[2],
      headquartersCity: null,
      currentStageCode: "SEED",
      shortDescription: null,
      primaryDescription: null,
      companyStatus: "active",
      relationToYou: "NETWORK_VISIBLE",
      truthClass: "USER_CLAIM",
    });
  }
  return {
    ...ok(proposal.name, null),
    status: "FAILED",
    failureCode: "NOT_FOUND",
    result: { ok: false, error: { code: "NOT_FOUND" } },
  } as unknown as Omit<QToolCallOutcome, "callId">;
}

function firstTurn(reading: Partial<QAnswerRequest>) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: [
      {
        kind: "JSON",
        value: {
          answer: "They're grouped across Ghana, South Africa and Egypt.",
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
  const said = "put the companies I saved on a map";
  const messages = [
    {
      id: randomUUID(),
      tenantId: TENANT,
      conversationId: randomUUID(),
      runId: run,
      role: "USER",
      content: said,
      contentType: "TEXT",
      createdAt: AT,
    },
  ] as unknown as QConversationMessage[];
  const persisted: { content: string; blocks: unknown }[] = [];
  const tools: QToolPort = {
    offer: () =>
      Promise.resolve(
        [
          "search_companies",
          "get_company",
          "list_my_relationships",
          "discovery_slate",
        ].map(offered),
      ),
    execute: (proposal) =>
      Promise.resolve({
        callId: proposal.callId,
        ...outcome(proposal),
      } as QToolCallOutcome),
  };
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (_tx: unknown, row: { content: string; blocks?: unknown }) => {
        persisted.push({ content: row.content, blocks: row.blocks });
        return Promise.resolve({
          ...messages[0],
          id: randomUUID(),
          role: "Q",
          content: row.content,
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
    ...reading,
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: {
      runId: run,
      tenantId: TENANT,
      actor: { userId: USER },
      purpose: { capability: "ANSWER", taskClass: "GENERAL_QUESTION" },
      subjects: [],
      screen: { route: "HOME" },
      scopes: [{ kind: "OWN_Q_CONVERSATION" }],
      denied: [],
      maxSensitivity: "PUBLIC",
    } as unknown as PermittedContextPlan,
  } as unknown as QAnswerRequest;
  return { seam, request, alpha, persisted };
}

type MapPlace = { label: string; countryCode: string | null };
const placesOf = (blocks: unknown): MapPlace[] =>
  ((blocks ?? []) as { kind: string; places?: MapPlace[] }[]).flatMap(
    (block) => (block.kind === "MAP" ? (block.places ?? []) : []),
  );

const countriesSaid = (text: string, set: readonly Co[]): string[] =>
  set
    .map(([, , code]) => countryWords(code))
    .filter((words) => text.includes(words));

describe("live 2026-12-05: a map of their saves, first turn on Home", () => {
  it("read as a page request with a SAVED map: code places exactly the saves, and says only their countries", async () => {
    const { seam, request, alpha, persisted } = firstTurn({
      turnKind: "TOOL_REQUEST",
      companiesMap: { scope: "SAVED", names: [] },
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(0);
    const places = persisted.flatMap((row) => placesOf(row.blocks));
    expect(places.map((place) => place.label)).toEqual(
      SAVED.map(([, name]) => name),
    );
    const text = persisted.map((row) => row.content).join(" ");
    for (const [, name] of [...PASSED, ...RELATIONSHIPS, ...FEED]) {
      expect(text).not.toContain(name);
    }
    expect(countriesSaid(text, SAVED)).toEqual([
      "Ghana",
      "South Africa",
      "Egypt",
    ]);
    expect(countriesSaid(text, [...PASSED, ...RELATIONSHIPS, ...FEED])).toEqual(
      [],
    );
  });

  it("a page request with no map read stays as it was: no map drawn by code", () => {
    expect(mayDrawCompaniesMap({ turnKind: "TOOL_REQUEST" })).toBe(false);
    expect(
      mayDrawCompaniesMap({
        turnKind: "TOOL_REQUEST",
        companiesMap: { scope: "SAVED", names: [] },
        askedAction: "save_company",
      }),
    ).toBe(false);
  });

  it("when the model draws the map, it places only the companies its answer names, never everything the run read", () => {
    const read = new RunRead();
    for (const [id, name, country] of ALL) {
      read.companyNames.set(id, name);
      read.countries.set(id, country);
    }
    const result = {
      answer: "They're grouped across Ghana, South Africa and Egypt.",
      findings: [
        {
          statement:
            "The saved companies are Watchly in Ghana, Brancheon Works in South Africa and Basketari in Egypt.",
        },
      ],
      visual: "MAP",
    };
    const places = placesOf(
      analystResultBlocks({ result, subjects: [], read }) ?? [],
    );
    expect(places.map((place) => place.label)).toEqual(
      SAVED.map(([, name]) => name),
    );
    // The countries the words name are exactly the drawn set's.
    const drawn = new Set(places.map((place) => place.countryCode));
    const said = `${result.answer} ${result.findings[0]?.statement ?? ""}`;
    for (const [, , code] of ALL) {
      expect(said.includes(countryWords(code)), code).toBe(drawn.has(code));
    }
    // Named nothing: no company map at all.
    expect(
      readNamedInAnswer(read, { answer: "Here they are on a map." })
        .companyNames.size,
    ).toBe(0);
  });
});
