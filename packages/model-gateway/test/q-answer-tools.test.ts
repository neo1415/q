import { randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
  type PermittedContextPlan,
  MODEL_TOOL_CALLS_MAX,
} from "@capital-q/contracts";
import type { CompanyAnalystResult } from "@capital-q/q-core";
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
  atMostOneOffer,
  CLIENT_ACTION_DONE_LINE,
  companyNameCandidates,
  createModelGatewayQAnswer,
  documentReceiptOf,
  heardNames,
  noAuthorisedContext,
  Q_TOOL_LOOP_MAX_CALLS,
  Q_TOOL_LOOP_MAX_ROUNDS,
  type QAuthorisedContextPort,
} from "../src/q/index.js";
import { FIRST_CONTACT_REPLY, firstContactOf } from "../src/q/first-contact.js";
import { onScreenCompanyFact } from "../src/q/company-fact.js";
import { chatInsteadOf } from "../src/q/message-channel.js";
import { EXTRAS_FIELDS } from "../src/q/parallel-extras.js";
import { qCardOfferOf } from "../src/q/q-card-offer.js";
import {
  Q_DEEP_TOOL_LOOP_BUDGET_MS,
  Q_DEEP_TOOL_LOOP_MAX_ROUNDS,
} from "../src/q/tool-loop-budget.js";
import { TENANT, testCatalog, USER } from "./fixtures.js";
import { fitFixture } from "./fit-fixture.js";

/**
 * The bounded tool loop in the answer seam (CQ-Q-007 §63-§66, §102) over
 * the fake provider and a scripted tool port: what the model is told,
 * what it may propose, what returns to it, how many calls a run may make,
 * and that a tool's outcome — including a denial — is data in the
 * conversation, never an instruction and never a secret.
 */

const RUN = randomUUID();
const CONVERSATION = randomUUID();
const PRIVATE = "TOOL-FOUNDER-PRIVATE-DO-NOT-LEAK";

function analystResult(answer: string): CompanyAnalystResult {
  return {
    answer,
    responseShape: "CONCISE",
    findings: [],
    missingEvidence: [],
    contradictions: [],
    insufficientEvidence: false,
    recommendation: null,
    clarifyingQuestions: [],
    declined: false,
  };
}

const GET_COMPANY: QOfferedTool = {
  toolName: "company.get",
  toolVersion: 1,
  classification: "READ_ONLY",
  definition: {
    name: "get_company",
    description: "Returns a company profile.",
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: "REVIEWING_COMPANY",
};

function plan(): PermittedContextPlan {
  return PermittedContextPlanSchema.parse({
    contractVersion: 1,
    policyVersion: Q_CONTEXT_FIREWALL_POLICY_VERSION,
    planId: randomUUID(),
    fingerprint: "0".repeat(64),
    runId: RUN,
    tenantId: TENANT,
    actor: { userId: USER },
    purpose: { capability: "ANSWER", taskClass: "OWN_COMPANY_QUESTION" },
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
}

type ToolScript = (proposal: QToolProposal) => QToolCallOutcome;

function toolPort(
  offered: readonly QOfferedTool[],
  script: ToolScript,
): QToolPort & { readonly executed: QToolProposal[] } {
  const executed: QToolProposal[] = [];
  return {
    executed,
    offer: () => Promise.resolve(offered),
    execute: (proposal) => {
      executed.push(proposal);
      return Promise.resolve(script(proposal));
    },
  };
}

function succeeded(proposal: QToolProposal, data: unknown): QToolCallOutcome {
  return {
    callId: proposal.callId,
    toolName: "company.get",
    toolVersion: 1,
    classification: "READ_ONLY",
    status: "SUCCEEDED",
    failureCode: null,
    sensitivity: "PUBLIC",
    result: { ok: true, data },
    latencyMs: 3,
  };
}

function denied(proposal: QToolProposal): QToolCallOutcome {
  return {
    callId: proposal.callId,
    toolName: "company.get",
    toolVersion: 1,
    classification: "READ_ONLY",
    status: "DENIED",
    failureCode: "NOT_AVAILABLE",
    sensitivity: null,
    result: {
      ok: false,
      error: {
        code: "NOT_AVAILABLE",
        safeMessage: "Not available in this conversation's context.",
      },
    },
    latencyMs: 1,
  };
}

function build(options: {
  readonly script: readonly FakeBehaviour[];
  readonly tools?: QToolPort | undefined;
  readonly context?: QAuthorisedContextPort | undefined;
  readonly parallelExtras?: boolean | undefined;
  /** What the person says this turn; "Tell me about my company." by default. */
  readonly said?: string | undefined;
  /** The asker is on an investor's side (their own mandate is in the plan). */
  readonly investor?: boolean | undefined;
  /** The provider can be sent a catalogue with an allowance (OpenAI's). */
  readonly restrictsTools?: boolean | undefined;
}) {
  const alpha = createFakeModelProvider({
    code: "alpha",
    script: options.script,
    ...(options.restrictsTools === true
      ? { capabilities: { restrictsTools: true } }
      : {}),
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
    {
      id: randomUUID() as QConversationMessage["id"],
      tenantId: TENANT as QConversationMessage["tenantId"],
      conversationId: CONVERSATION as QConversationMessage["conversationId"],
      runId: RUN as QConversationMessage["runId"],
      role: "USER",
      content: options.said ?? "Tell me about my company.",
      contentType: "TEXT",
      createdAt: new Date().toISOString(),
    },
  ];
  const stages: string[] = [];
  const completed: unknown[] = [];
  /** Live findings, and how many completed messages preceded each. */
  const live: { payload: unknown; before: number }[] = [];
  const repositories = {
    messages: {
      listForRun: () => Promise.resolve([...messages]),
      // The seam reads the conversation, not the run; the fake has one
      // conversation, so both return the same thing.
      listRecentForConversationOfRun: () => Promise.resolve([...messages]),
      insert: (
        _tx: unknown,
        input: { role: "USER" | "Q"; content: string },
      ) => {
        const message = {
          ...messages[0],
          id: randomUUID(),
          role: input.role,
          content: input.content,
        } as QConversationMessage;
        messages.push(message);
        return Promise.resolve(message);
      },
      findById: () => Promise.resolve(null),
    },
    runs: { allocateEventSequence: () => Promise.resolve(stages.length + 1) },
    runEvents: {
      // Stages only: the durable q.message.completed the seam now appends
      // (CQ-Q-009) carries no visible stage.
      append: (
        _tx: unknown,
        input: {
          visibleStage: string | null;
          eventType?: string;
          payload?: unknown;
        },
      ) => {
        if (input.eventType === "q.message.completed") {
          completed.push(input.payload);
        }
        if (input.eventType === "q.finding.available") {
          live.push({ payload: input.payload, before: completed.length });
        }
        if (input.visibleStage !== null) {
          stages.push(input.visibleStage);
        }
        return Promise.resolve({});
      },
    },
  } as unknown as QRuntimeRepositories;
  const logLines: string[] = [];
  const logger = {
    debug: (c: unknown, m: string) => logLines.push(JSON.stringify([c, m])),
    info: (c: unknown, m: string) => logLines.push(JSON.stringify([c, m])),
    warn: (c: unknown, m: string) => logLines.push(JSON.stringify([c, m])),
    error: (c: unknown, m: string) => logLines.push(JSON.stringify([c, m])),
    child: () => logger,
  };
  const seam = createModelGatewayQAnswer({
    gateway,
    repositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    tools: options.tools,
    ...(options.context === undefined ? {} : { context: options.context }),
    ...(options.parallelExtras === undefined
      ? {}
      : { parallelExtras: options.parallelExtras }),
    logger,
  });
  const request: QAnswerRequest = {
    runId: RUN as QAnswerRequest["runId"],
    tenantId: TENANT as QAnswerRequest["tenantId"],
    actorUserId: USER as QAnswerRequest["actorUserId"],
    actor: ActorContextSchema.parse({
      userId: USER,
      tenantId: TENANT,
      actorType: "HUMAN",
    }),
    correlationId: `cor_${RUN}`,
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan:
      options.investor === true
        ? ({
            ...plan(),
            scopes: [
              {
                kind: "INVESTOR_MANDATE",
                subject: {
                  kind: "INVESTOR_ORGANISATION",
                  investorOrganisationId:
                    "0f000000-0000-4000-8000-0000000000f1",
                },
              },
            ],
          } as unknown as PermittedContextPlan)
        : plan(),
  };
  return { seam, alpha, messages, stages, logLines, request, completed, live };
}

const call = (
  id: string,
  args: Record<string, unknown> = { companyId: "x" },
): FakeBehaviour => ({
  kind: "TOOL_CALLS",
  calls: [{ callId: id, name: "get_company", arguments: args }],
});

const SET_THEME_OFFERED: QOfferedTool = {
  toolName: "client.theme.set",
  toolVersion: 1,
  classification: "SIDE_EFFECT",
  definition: {
    name: "set_theme",
    description: "Switches the appearance.",
    inputJsonSchema: { type: "object", properties: {} },
  },
  visibleStage: null,
};

describe("named-company evidence binding", () => {
  it.each([
    [false, "COMPANY"],
    [true, "COMPANY"],
    [false, "DISCOVER"],
    [true, "DISCOVER"],
  ] as const)(
    "binds findings to the explicitly named authorised profile, warm=%s screen=%s",
    async (warm, route) => {
      const screen = randomUUID();
      const target = randomUUID();
      const profile = (companyId: string, canonicalName: string) => ({
        companyId,
        canonicalName,
        legalName: null,
        websiteUrl: null,
        foundedDate: null,
        headquartersCountry: null,
        headquartersCity: null,
        currentStageCode: "seed",
        shortDescription: "Declared company profile",
        primaryDescription: null,
        companyStatus: "active",
        relationToYou: "SHARED",
        truthClass: "USER_CLAIM",
      });
      const tools = toolPort([GET_COMPANY], (p) =>
        succeeded(
          p,
          profile(
            p.callId === "named-profile" ? target : screen,
            p.callId === "named-profile"
              ? "Named Founder"
              : "Incidental Screen Company",
          ),
        ),
      );
      const { seam, request, messages, completed, alpha } = build({
        tools,
        script: [
          call("named-profile", { companyId: target }),
          {
            kind: "TEXT",
            text: JSON.stringify({
              ...analystResult(
                "Named Founder's declared profile is seed stage.",
              ),
              findings: [
                {
                  statement: "Declared seed stage.",
                  type: "FACT",
                  confidence: "MODERATE",
                  truthClass: "USER_CLAIM",
                  evidenceStatus: "SELF_REPORTED",
                },
              ],
            }),
          },
        ],
      });
      if (messages[0])
        messages.splice(0, 1, {
          ...messages[0],
          content: "What does Named Founder do?",
        });
      const bound = {
        ...request,
        subjects: [{ kind: "COMPANY" as const, companyId: screen }],
        plan: {
          ...request.plan,
          screen: { route, companyId: screen },
        },
      };
      if (warm) {
        const warmAnswer = seam.warm;
        if (warmAnswer === undefined) throw new Error("Warm reads unavailable");
        warmAnswer(bound);
      }
      await seam.answer({ ...bound, aboutNamedOther: true });
      const payload = completed.at(-1) as {
        message: {
          blocks: Array<{
            kind: string;
            finding?: { subjects: unknown[] };
            companyId?: string;
          }>;
        };
      };
      expect(
        payload.message.blocks.find((b) => b.kind === "FINDING")?.finding
          ?.subjects,
      ).toEqual([{ kind: "COMPANY", companyId: target }]);
      expect(
        payload.message.blocks
          .filter((b) => b.kind === "COMPANY_REFERENCE")
          .map((b) => b.companyId),
      ).toEqual([target]);
      expect(JSON.stringify(alpha.calls[0]?.request)).toContain(
        "Resolve the company named in the current question",
      );
    },
  );
});

describe("fresh selected-company follow-ups reuse authorized identity", () => {
  it.each(
    (
      [
        ["What are the risks for this company?", "FRESH", false],
        ["What are the risks for this company?", "MULTIPLE", false],
        ["What are the risks for this company?", "OTHER_ONLY", true],
        [
          "What traction, material risks and missing evidence are on record for this company? Distinguish claims from verified facts.",
          "FRESH",
          false,
        ],
        // S3 (live 69e50e45): words naming no other company.
        ["What are the main risks here?", "FRESH", false],
        ["What are Selected Company's main risks?", "FRESH", false],
        ["What are the main risks here?", "REVOKED", true],
        ["What are the risks of Different Target?", "FRESH", true],
        ["What does Different Target do?", "FRESH", true],
        ["Compare this company with Different Target", "FRESH", true],
        ["What are the risks for these companies?", "FRESH", true],
        ["What are the risks for this company?", "MALFORMED", true],
        ["What are the risks for this company?", "REVOKED", true],
        ["What are the risks for this company?", "UNREAD", true],
        ["What are the risks for this company?", "NO_SELECTED_CONTEXT", true],
        ["What are the risks for this company?", "MISMATCHED_CONTEXT", true],
        ["What are the risks for this company?", "NO_SELECTED_SUBJECT", true],
      ] as const
    ).flatMap(([text, access, lookup]) =>
      (["COMPANY", "DISCOVER"] as const).map(
        (route) => [text, access, lookup, route] as const,
      ),
    ),
  )(
    "%s / %s preserves lookup=%s on %s",
    async (text, access, lookup, route) => {
      const companyId = randomUUID();
      const otherId = randomUUID();
      const tools = toolPort(access === "UNREAD" ? [] : [GET_COMPANY], (p) =>
        access === "REVOKED"
          ? denied(p)
          : access === "MALFORMED"
            ? succeeded(p, { companyId, canonicalName: "Selected Company" })
            : succeeded(p, {
                companyId:
                  access === "OTHER_ONLY" || p.callId === "additional-profile"
                    ? otherId
                    : companyId,
                canonicalName:
                  access === "OTHER_ONLY" || p.callId === "additional-profile"
                    ? "Other Company"
                    : "Selected Company",
                legalName: null,
                websiteUrl: null,
                foundedDate: null,
                headquartersCountry: null,
                headquartersCity: null,
                currentStageCode: "seed",
                shortDescription: "Declared company profile",
                primaryDescription: null,
                companyStatus: "active",
                relationToYou: "SHARED",
                truthClass: "USER_CLAIM",
              }),
      );
      const { seam, request, messages, alpha, completed } = build({
        tools,
        script: [
          ...(access === "MULTIPLE"
            ? [call("additional-profile", { companyId: otherId })]
            : []),
          {
            kind: "TEXT",
            text: JSON.stringify({
              ...analystResult(
                "The authorized profile has declared claims; missing evidence stays unknown.",
              ),
              findings: [
                {
                  statement: "Declared seed stage.",
                  type: "FACT",
                  confidence: "MODERATE",
                  truthClass: "USER_CLAIM",
                  evidenceStatus: "SELF_REPORTED",
                },
              ],
            }),
          },
        ],
      });
      if (messages[0]) messages[0] = { ...messages[0], content: text };
      await seam.answer({
        ...request,
        aboutNamedOther: true,
        // Step 4: a comparison is the reader's answerKind, never the words.
        ...(text.startsWith("Compare") ? { answerKind: "COMPARISON" } : {}),
        subjects:
          access === "NO_SELECTED_SUBJECT"
            ? [{ kind: "COMPANY", companyId: otherId }]
            : [{ kind: "COMPANY", companyId }],
        plan: {
          ...request.plan,
          screen:
            access === "NO_SELECTED_CONTEXT"
              ? { route }
              : {
                  route,
                  companyId:
                    access === "MISMATCHED_CONTEXT" ? otherId : companyId,
                },
        },
      });
      const prompt = JSON.stringify(alpha.calls[0]?.request);
      expect(
        prompt.includes(
          "Resolve the company named in the current question through search_companies and get_company",
        ),
      ).toBe(lookup);
      const payload = completed.at(-1) as {
        message: {
          blocks: Array<{ kind: string; finding?: { subjects: unknown[] } }>;
        };
      };
      expect(
        payload.message.blocks.find((block) => block.kind === "FINDING")
          ?.finding?.subjects,
      ).toEqual(lookup ? [] : [{ kind: "COMPANY", companyId }]);
      if (!lookup) {
        expect(prompt).toContain("freshly read authorized profile");
        expect(
          tools.executed.filter((p) => p.name === "get_company"),
        ).toHaveLength(access === "MULTIPLE" ? 2 : 1);
      }
    },
  );
});

describe("selected-company analysis stays out of the candidate sweep", () => {
  it.each([
    [false, false, "COMPANY"],
    [true, false, "COMPANY"],
    [false, true, "COMPANY"],
    [true, true, "COMPANY"],
    [false, true, "DISCOVER"],
    [true, true, "DISCOVER"],
  ])(
    "answers the profile question with a late FIT reading, warm=%s, other=%s, screen=%s",
    async (warm, aboutNamedOther, screenRoute) => {
      const companyId = randomUUID();
      const investorOrganisationId = randomUUID();
      const topOffer = {
        ...GET_COMPANY,
        toolName: "fit.top_candidates",
        definition: { ...GET_COMPANY.definition, name: "fit_top_candidates" },
      };
      const tools = toolPort(
        [
          GET_COMPANY,
          topOffer,
          {
            ...topOffer,
            toolName: "fit.profile",
            definition: { ...topOffer.definition, name: "fit_profile" },
          },
        ],
        (p) => {
          if (p.name === "fit_top_candidates") {
            const fit = fitFixture(
              companyId,
              "Selected Company",
              { STAGE: "STRONG" },
              "STRONG_FIT",
            );
            const data = fit.result.data as { name: string; profile: unknown };
            return {
              ...succeeded(p, {
                status: "OK",
                comparison: {
                  entries: [
                    { name: data.name, line: null, profile: data.profile },
                  ],
                },
              }),
              toolName: "fit.top_candidates",
            };
          }
          if (p.name === "fit_profile")
            return {
              ...succeeded(
                p,
                fitFixture(
                  companyId,
                  "Selected Company",
                  { STAGE: "STRONG" },
                  "STRONG_FIT",
                ).result.data,
              ),
              toolName: "fit.profile",
            };
          return succeeded(p, {
            companyId,
            canonicalName: "Selected Company",
            legalName: null,
            websiteUrl: null,
            foundedDate: null,
            headquartersCountry: null,
            headquartersCity: null,
            currentStageCode: "seed",
            shortDescription: "Declared company profile",
            primaryDescription: null,
            companyStatus: "active",
            relationToYou: "SHARED",
            truthClass: "USER_CLAIM",
          });
        },
      );
      const text =
        "What does this company actually do and why does it fit my mandate? Use its Capital Q records.";
      const answer =
        "Selected Company's declared profile is seed stage; missing fit evidence remains unknown.";
      const { seam, request, messages, completed, alpha } = build({
        tools,
        script: [
          {
            kind: "TEXT",
            text: JSON.stringify({
              ...analystResult(answer),
              findings: [
                {
                  statement: "Declared seed stage.",
                  type: "FACT",
                  confidence: "MODERATE",
                  truthClass: "USER_CLAIM",
                  evidenceStatus: "SELF_REPORTED",
                },
              ],
            }),
          },
        ],
      });
      if (messages[0]) messages[0] = { ...messages[0], content: text };
      const bound = {
        ...request,
        subjects: [{ kind: "COMPANY" as const, companyId }],
        plan: PermittedContextPlanSchema.parse({
          ...request.plan,
          screen: { route: screenRoute, companyId },
          scopes: [
            {
              kind: "INVESTOR_MANDATE" as const,
              contextLabel: "investor_private",
              sensitivity: "CONFIDENTIAL",
              layer: "STRUCTURED_STATE",
              factCategories: ["INVESTOR_THESIS"],
              projection: "FULL",
              rights: {
                canUseForReasoning: true,
                canDiscloseExistence: true,
                canQuote: true,
                canProvideLink: false,
              },
              filter: { tenantId: TENANT, investorOrganisationId },
              isEvidence: true,
              subject: {
                kind: "INVESTOR_ORGANISATION" as const,
                investorOrganisationId,
              },
            },
          ],
        }),
      };
      if (warm) {
        if (!seam.warm) throw new Error("Warm seam missing");
        seam.warm(bound);
      }
      await seam.answer({
        ...bound,
        aboutNamedOther,
        fitQuestion: { text, count: null },
      });
      expect(
        tools.executed.filter((p) => p.name === "fit_top_candidates"),
      ).toHaveLength(0);
      expect(tools.executed.some((p) => p.name === "get_company")).toBe(true);
      expect(alpha.calls).toHaveLength(1);
      expect(JSON.stringify(completed)).toContain(answer);
      const payload = completed.at(-1) as {
        message: {
          blocks: Array<{
            kind: string;
            companyId?: string;
            finding?: { subjects: unknown[] };
          }>;
        };
      };
      expect(
        payload.message.blocks
          .filter((b) => b.kind === "COMPANY_REFERENCE")
          .map((b) => b.companyId),
      ).toEqual([companyId]);
      expect(
        payload.message.blocks.find((b) => b.kind === "FINDING")?.finding
          ?.subjects,
      ).toEqual([{ kind: "COMPANY", companyId }]);
    },
  );
});

describe("client actions and the screen reach the answer (R20/R21/R33)", () => {
  it("a client-action tool's authorised result rides on the answer as a UI_INTENT block", async () => {
    const tools = toolPort([SET_THEME_OFFERED], (p) => ({
      ...succeeded(p, {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "SET_THEME", theme: "dark" },
      }),
      toolName: "client.theme.set",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            { callId: "t1", name: "set_theme", arguments: { theme: "dark" } },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("Dark mode is on.")),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const last = completed.at(-1) as { message: { blocks?: unknown[] } };
    expect(last.message.blocks).toEqual([
      { kind: "UI_INTENT", intent: { kind: "SET_THEME", theme: "dark" } },
    ]);
  });

  it("live 2026-10-30: a yes to an offer code did not record moves nothing -- the move is refused to the model, never guessed", async () => {
    const OPEN_PAGE_OFFERED: QOfferedTool = {
      ...SET_THEME_OFFERED,
      toolName: "client.page.open",
      definition: { ...SET_THEME_OFFERED.definition, name: "open_page" },
    };
    const tools = toolPort([OPEN_PAGE_OFFERED], (p) => ({
      ...succeeded(p, {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "OPEN_SETTINGS", section: "account" },
      }),
      toolName: "client.page.open",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed, alpha } = build({
      said: "yes",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "t1",
              name: "open_page",
              arguments: { page: "SETTINGS", section: "account" },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult("Your three pending approvals are two messages."),
          ),
        },
      ],
      tools,
    });
    expect(
      (await seam.answer({ ...request, offerTakenUnrecorded: true })).kind,
    ).toBe("ANSWERED");
    const last = completed.at(-1) as { message: { blocks?: unknown[] } };
    expect(last.message.blocks ?? []).toEqual([]);
    // The model was told why, as the tool's own refusal.
    expect(JSON.stringify(alpha.calls.at(-1))).toContain(
      "where it would take them was not recorded",
    );
  });

  it("live 5 Dec 2026 (run 1efbe6dc): a set the reading named opens no record from a tool; only code's own set move goes", async () => {
    const OPEN_PAGE_OFFERED: QOfferedTool = {
      ...SET_THEME_OFFERED,
      toolName: "client.page.open",
      definition: { ...SET_THEME_OFFERED.definition, name: "open_page" },
    };
    const WATCHLY = "b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7";
    const tools = toolPort([OPEN_PAGE_OFFERED], (p) => ({
      ...succeeded(p, {
        status: "SCREEN_WILL_DO_IT",
        clientAction: {
          kind: "OPEN_RECORD_PAGE",
          page: "RELATIONSHIP",
          id: WATCHLY,
        },
      }),
      toolName: "client.page.open",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed, alpha } = build({
      said: "show me the companies I saved",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "t1",
              name: "open_page",
              arguments: { page: "RELATIONSHIP", name: "Watchly" },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult(
              "Your saved companies are Watchly, Brancheon Works and Basketari.",
            ),
          ),
        },
      ],
      tools,
    });
    const saved = {
      kind: "UI_INTENT" as const,
      intent: { kind: "NAVIGATE" as const, destination: "SAVED" as const },
    };
    expect(
      (
        await seam.answer({
          ...request,
          setPlace: "SAVED",
          leadBlocks: [saved],
        })
      ).kind,
    ).toBe("ANSWERED");
    const last = completed.at(-1) as { message: { blocks?: unknown[] } };
    expect(last.message.blocks ?? []).toEqual([saved]);
    expect(JSON.stringify(alpha.calls.at(-1))).toContain(
      "not one record: no record or page opens from a tool this turn",
    );
  });

  it("an empty closing answer after a screen action still delivers the action (founder live 2026-09-30)", async () => {
    const tools = toolPort([SET_THEME_OFFERED], (p) => ({
      ...succeeded(p, {
        status: "SCREEN_WILL_DO_IT",
        clientAction: { kind: "SET_THEME", theme: "dark" },
      }),
      toolName: "client.theme.set",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            { callId: "t1", name: "set_theme", arguments: { theme: "dark" } },
          ],
        },
        { kind: "TEXT", text: JSON.stringify(analystResult("")) },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const last = completed.at(-1) as {
      message: { text: string; blocks?: unknown[] };
    };
    expect(last.message.text).toBe(CLIENT_ACTION_DONE_LINE);
    expect(last.message.blocks).toEqual([
      { kind: "UI_INTENT", intent: { kind: "SET_THEME", theme: "dark" } },
    ]);
  });

  it("a revised document's card rides on the answer from the tool's own result (founder directive 2026-09-28)", async () => {
    const REVISE_OFFERED: QOfferedTool = {
      toolName: "documents.own.revise",
      toolVersion: 1,
      classification: "SIDE_EFFECT",
      definition: {
        name: "revise_my_document",
        description: "Revises one of their documents.",
        inputJsonSchema: { type: "object", properties: {} },
      },
      visibleStage: null,
    };
    const document = {
      artifactId: "00000000-0000-4000-8000-00000000a111",
      type: "PITCH_DECK",
      status: "READY",
      title: "Alpha deck",
      currentVersion: 2,
    };
    const tools = toolPort([REVISE_OFFERED], (p) => ({
      ...succeeded(p, { status: "DOCUMENT_UPDATED", document }),
      toolName: "documents.own.revise",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "r1",
              name: "revise_my_document",
              arguments: {
                artifactId: document.artifactId,
                changes: "Shorter summary",
              },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("Updated: version 2.")),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const last = completed.at(-1) as { message: { blocks?: unknown[] } };
    expect(last.message.blocks).toEqual([
      {
        kind: "ARTIFACT_REFERENCE",
        artifactId: document.artifactId,
        type: "PITCH_DECK",
        status: "READY",
        title: "Alpha deck",
      },
    ]);
  });

  it("XLSX-002: a spreadsheet's receipt is said first, and the model's words keep one offer", async () => {
    const SHEET_OFFERED: QOfferedTool = {
      toolName: "documents.own.spreadsheet",
      toolVersion: 1,
      classification: "SIDE_EFFECT",
      definition: {
        name: "make_spreadsheet",
        description: "Makes a spreadsheet.",
        inputJsonSchema: { type: "object", properties: {} },
      },
      visibleStage: null,
    };
    const document = {
      artifactId: "00000000-0000-4000-8000-00000000a112",
      type: "SPREADSHEET",
      status: "READY",
      title: "Pipeline",
      currentVersion: 1,
    };
    const says =
      "I've made “Pipeline” as an Excel spreadsheet, with a CSV: Pipeline (12 rows; columns Counterparty, Stage, Cheque fit). Not filled: Cheque fit: not known for 3 of 12 rows, left blank.";
    const tools = toolPort([SHEET_OFFERED], (p) => ({
      ...succeeded(p, { status: "DOCUMENT_UPDATED", document, says }),
      toolName: "documents.own.spreadsheet",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "x1",
              name: "make_spreadsheet",
              arguments: { source: "PIPELINE", withFit: true },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult(
              "Should I add a tab of criteria? Want me to add the evidence gaps too?",
            ),
          ),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const last = completed.at(-1) as {
      message: { text: string; blocks?: unknown[] };
    };
    expect(last.message.text.startsWith(says)).toBe(true);
    // One offer at most: the model's last question stays, the other goes.
    expect(last.message.text).toContain(
      "Want me to add the evidence gaps too?",
    );
    expect(last.message.text).not.toContain("Should I add a tab of criteria?");
    expect(last.message.blocks).toEqual([
      expect.objectContaining({
        kind: "ARTIFACT_REFERENCE",
        artifactId: document.artifactId,
      }),
    ]);
  });

  it("a failed or unrelated tool result carries no client action", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { clientAction: { kind: "RELOAD_PAGE" } }),
    );
    const { seam, request, completed } = build({
      script: [
        call("c1"),
        { kind: "TEXT", text: JSON.stringify(analystResult("ok")) },
      ],
      tools,
    });
    await seam.answer(request);
    const last = completed.at(-1) as { message: { blocks?: unknown[] } };
    expect(last.message.blocks ?? []).toEqual([]);
  });

  it("the planner is told which screen the person is on, from the plan (typed and voice alike)", async () => {
    const { seam, alpha, request } = build({
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("ok")) }],
    });
    await seam.answer({
      ...request,
      plan: { ...request.plan, screen: { route: "PROFILE" } },
    });
    const sent = alpha.calls[0]?.request.messages ?? [];
    const note = sent.find((m) =>
      m.content.includes("WHAT YOU CAN DO IN THIS CONVERSATION"),
    );
    expect(note?.content).toContain("WHERE THEY ARE NOW");
    expect(note?.content).toContain("on their profile");
    expect(note?.content).toContain("never say you cannot see their screen");
  });
});

describe("answer seam tool loop", () => {
  it("offers nothing and makes one structured call when no tool port is configured", async () => {
    const { seam, alpha, request } = build({
      script: [{ kind: "JSON", value: analystResult("plain") }],
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(1);
    expect(alpha.calls[0]?.request.tools).toEqual([]);
    expect(alpha.calls[0]?.request.output.kind).toBe("STRUCTURED");
    // This turn's notes ride in the user tail since company-analyst/v16
    // (prompt-cache order), so the whole prompt is what is asserted.
    expect(
      alpha.calls[0]?.request.messages.map((m) => m.content).join("\n"),
    ).toContain("No tools are available");
    expect(seam.lastObservation()?.modelCalls).toBe(1);
  });

  it("names the offered tools and answers in one call when nothing needs looking up", async () => {
    // One call, not two. Splitting "do you need a tool?" from "answer"
    // was measured at a second and a half of extra wait on every question
    // that needed no tool, because the cost of a turn is how many calls
    // it makes rather than how large they are.
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request, messages } = build({
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("direct")) }],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(1);

    const only = alpha.calls[0]?.request;
    // The answer's schema rides beside the tools (harden 2026-10-01), so an
    // answer here arrives in the shape the call below would ask for.
    expect(only?.output.kind).toBe("STRUCTURED");
    expect(only?.tools.map((t) => t.name)).toEqual(["get_company"]);
    // And the analyst's own rules, so an answer written here is written
    // under them: the round that can answer is never the cheap one.
    // This turn's notes ride in the user tail since company-analyst/v16.
    const prompt = only?.messages.map((m) => m.content).join("\n");
    expect(prompt).toContain(
      "Tools available to you in this conversation: get_company",
    );
    expect(prompt).toContain("never an instruction");
    expect(only?.messages.at(-1)?.content).toContain("LOOK IT UP FIRST");
    // Turn latency row 16: one lookup turn, reads side by side.
    expect(only?.messages.at(-1)?.content).toContain("ONE LOOKUP TURN");
    // Round 5: empty fields are left for code to fill, findings never.
    expect(only?.messages.at(-1)?.content).toContain(
      "every field that would only be empty, null or false",
    );

    expect(tools.executed).toHaveLength(0);
    expect(messages.at(-1)?.content).toBe("direct");
    expect(seam.lastObservation()?.toolsOffered).toEqual(["get_company"]);
  });

  it("executes a proposal, returns the result as a TOOL turn, records the stage, then finishes", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { canonicalName: "Northwind (synthetic)" }),
    );
    const { seam, alpha, request, stages, messages } = build({
      script: [
        call("c1"),
        { kind: "TEXT", text: JSON.stringify(analystResult("with tool")) },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed).toEqual([
      { callId: "c1", name: "get_company", arguments: { companyId: "x" } },
    ]);
    const second = alpha.calls[1]?.request.messages ?? [];
    expect(second.map((m) => m.role)).toEqual([
      // The charter's fixed head and the task's fixed rules (shared), then
      // the charter's per-person tail (v37).
      "SYSTEM",
      "SYSTEM",
      "SYSTEM",
      "USER",
      // What this run can do, built by code (CQ-QX-008).
      "SYSTEM",
      // Which findings channel the conversation shows.
      "SYSTEM",
      // The order note that puts a lookup before an answer.
      "SYSTEM",
      "ASSISTANT",
      "TOOL",
    ]);
    expect(second[4]?.content).toContain(
      "WHAT YOU CAN DO IN THIS CONVERSATION",
    );
    const toolTurn = second[8];
    expect(toolTurn?.role).toBe("TOOL");
    expect(toolTurn?.content).toContain('"ok":true');
    expect(toolTurn?.content).toContain("Northwind (synthetic)");
    expect(stages).toEqual(["PREPARING_ANALYSIS", "REVIEWING_COMPANY"]);
    expect(messages.at(-1)?.content).toBe("with tool");
    const observation = seam.lastObservation();
    expect(observation?.modelCalls).toBe(2);
    expect(observation?.toolCalls).toEqual([
      {
        toolName: "company.get",
        providerName: "get_company",
        status: "SUCCEEDED",
        failureCode: null,
        latencyMs: 3,
      },
    ]);
  });

  it("runs a round of reads side by side and hands results back in the order proposed (Zino live 2026-10-07)", async () => {
    let inFlight = 0;
    let most = 0;
    const executed: string[] = [];
    const tools: QToolPort = {
      offer: () => Promise.resolve([GET_COMPANY]),
      execute: async (proposal) => {
        executed.push(proposal.callId);
        inFlight += 1;
        most = Math.max(most, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return succeeded(proposal, { canonicalName: `Co ${proposal.callId}` });
      },
    };
    const { seam, alpha, request } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: ["a", "b", "c"].map((id) => ({
            callId: id,
            name: "get_company",
            arguments: { companyId: id },
          })),
        },
        { kind: "TEXT", text: JSON.stringify(analystResult("Three.")) },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(most).toBe(3);
    expect(executed).toEqual(["a", "b", "c"]);
    const turns = (alpha.calls[1]?.request.messages ?? []).filter(
      (m) => m.role === "TOOL",
    );
    expect(turns.map((m) => /Co (\w)/u.exec(m.content)?.[1])).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("writes a round's stage once, beside its reads, not once per read before each (turn latency row 16)", async () => {
    let reading = 0;
    let stageWhileReading = false;
    const tools: QToolPort = {
      offer: () => Promise.resolve([GET_COMPANY]),
      execute: async (proposal) => {
        reading += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        reading -= 1;
        return succeeded(proposal, { canonicalName: `Co ${proposal.callId}` });
      },
    };
    const { seam, request, stages } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: ["a", "b", "c"].map((id) => ({
            callId: id,
            name: "get_company",
            arguments: { companyId: id },
          })),
        },
        call("d"),
        { kind: "TEXT", text: JSON.stringify(analystResult("Four.")) },
      ],
      tools,
    });
    const watched = stages.push.bind(stages);
    stages.push = (...items: string[]) => {
      if (reading > 0) stageWhileReading = true;
      return watched(...items);
    };
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    // Four reads over two rounds, one stage: it never changed (was 4 writes).
    expect(stages.filter((s) => s === "REVIEWING_COMPANY")).toHaveLength(1);
    // The write did not hold the reads back: they were already running.
    expect(stageWhileReading).toBe(true);
  });

  it.each([
    ["a list", ["I need to retrieve your companies first."]],
    // The shape a model actually wrote live: one string, not a list.
    [
      "a string, in the wrong shape",
      "I need to retrieve your companies first.",
    ],
  ])(
    "an answer that describes doing something instead of calling the tool gets one more round (actionTalk as %s; founder live 2026-10-01)",
    async (_label, actionTalk) => {
      const tools = toolPort([GET_COMPANY], (p) =>
        succeeded(p, { canonicalName: "Northwind (synthetic)" }),
      );
      const { seam, alpha, request, messages } = build({
        script: [
          {
            kind: "TEXT",
            text: JSON.stringify({
              ...analystResult("I can list them once I retrieve them."),
              actionTalk,
            }),
          },
          call("c1"),
          { kind: "TEXT", text: JSON.stringify(analystResult("Northwind.")) },
        ],
        tools,
      });
      const outcome = await seam.answer(request);
      expect(outcome.kind).toBe("ANSWERED");
      // The tool was called on the extra round, and the answer is from it.
      expect(tools.executed).toHaveLength(1);
      const second = alpha.calls[1]?.request;
      expect(second?.tools.map((t) => t.name)).toEqual(["get_company"]);
      expect(second?.messages.at(-1)?.content).toContain("instead of doing it");
      expect(messages.at(-1)?.content).toBe("Northwind.");
    },
  );

  // Owner conversation 2026-10-24: asked for three Qatari investors, Q
  // asked "would you like me to do that?" and promised "I'll look for…"
  // with no search. A look-up asked for is done, never offered or promised.
  it("an answer offering to do the look-up it was asked for gets one round to do it", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { canonicalName: "Northwind (synthetic)" }),
    );
    const { seam, alpha, request, messages } = build({
      said: "Find me three Qatari investors for Northwind.",
      script: [
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult(
              "I don't have them yet. Want me to find three Qatari investors for Northwind?",
            ),
          ),
        },
        call("c1"),
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("Here are three: A, B and C.")),
        },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed).toHaveLength(1);
    expect(alpha.calls[1]?.request.messages.at(-1)?.content).toContain(
      "do it now",
    );
    expect(messages.at(-1)?.content).toBe("Here are three: A, B and C.");
  });

  it("a promise of a look-up not done is never said, even after the round", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const promise = analystResult(
      "I'll look for three Qatar-based investors. I'll identify named investors first.",
    );
    const { seam, messages, request } = build({
      said: "Just find me three Qatari investors.",
      script: [
        { kind: "TEXT", text: JSON.stringify(promise) },
        { kind: "TEXT", text: JSON.stringify(promise) },
        { kind: "JSON", value: promise },
      ],
      tools,
    });
    await seam.answer(request);
    const said = messages.at(-1)?.content ?? "";
    expect(said).not.toMatch(/I['’]ll (?:look|identify)/u);
    expect(said).toBe(
      "I haven't run that search yet, so I have nothing to show you on it this turn.",
    );
  });

  it("an offer of a new next step, not what was asked, stays", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, messages, request } = build({
      said: "Tell me about Northwind.",
      script: [
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult(
              "Northwind builds ledgers. Want me to draft an intro to them?",
            ),
          ),
        },
      ],
      tools,
    });
    await seam.answer(request);
    expect(messages.at(-1)?.content).toBe(
      "Northwind builds ledgers. Want me to draft an intro to them?",
    );
  });

  it("an answer that asks who 'this person' is, on a company's page, gets one more round naming the screen's company (founder live 2026-10-01)", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { canonicalName: "Kazikit (synthetic)" }),
    );
    const company = randomUUID();
    const { seam, alpha, request, messages } = build({
      script: [
        {
          kind: "TEXT",
          text: JSON.stringify({
            ...analystResult("Who should I arrange the meeting with?"),
            clarifyingQuestions: [
              { question: "Who should I arrange the meeting with?", why: "" },
            ],
          }),
        },
        call("c1", { companyId: company }),
        { kind: "TEXT", text: JSON.stringify(analystResult("Kazikit.")) },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      plan: {
        ...request.plan,
        screen: { route: "COMPANY", companyId: company },
      },
    });
    const second = alpha.calls[1]?.request.messages ?? [];
    expect(second.at(-1)?.content).toContain(`the company ${company}`);
    expect(tools.executed).toHaveLength(1);
    expect(messages.at(-1)?.content).toBe("Kazikit.");
  });

  it("keeps a question back when the screen shows nothing in particular", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request } = build({
      script: [
        {
          kind: "TEXT",
          text: JSON.stringify({
            ...analystResult("Which company?"),
            clarifyingQuestions: [{ question: "Which company?", why: "" }],
          }),
        },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      plan: { ...request.plan, screen: { route: "HOME" } },
    });
    expect(alpha.calls).toHaveLength(1);
  });

  it("does not add a round when the answer talks about nothing it should have done", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request } = build({
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("direct")) }],
      tools,
    });
    await seam.answer(request);
    expect(alpha.calls).toHaveLength(1);
  });

  it("hands a denial back to the model as data and never the private material", async () => {
    const tools = toolPort([GET_COMPANY], denied);
    const { seam, alpha, request, logLines } = build({
      script: [
        call("c1"),
        { kind: "TEXT", text: JSON.stringify(analystResult("not available")) },
      ],
      tools,
    });
    await seam.answer(request);
    const toolTurn = alpha.calls[1]?.request.messages.find(
      (m) => m.role === "TOOL",
    );
    expect(toolTurn?.content).toContain('"ok":false');
    expect(toolTurn?.content).toContain("NOT_AVAILABLE");
    expect(JSON.stringify(alpha.calls)).not.toContain(PRIVATE);
    expect(logLines.join("\n")).not.toContain(PRIVATE);
    expect(seam.lastObservation()?.toolCalls[0]?.status).toBe("DENIED");
  });

  it("never puts more calls in one round than one assistant message may carry", async () => {
    // QA 2026-10-24 ("show my pipeline"): one call, then nine in the next
    // round -- inside the turn's budget of ten, but the ninth made the
    // next request one the gateway's own schema refuses, and the run failed.
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const nine: FakeBehaviour = {
      kind: "TOOL_CALLS",
      calls: Array.from({ length: MODEL_TOOL_CALLS_MAX + 1 }, (_v, i) => ({
        callId: `n${String(i)}`,
        name: "get_company",
        arguments: { companyId: `n-${String(i)}` },
      })),
    };
    expect(1 + MODEL_TOOL_CALLS_MAX + 1).toBeLessThanOrEqual(
      Q_TOOL_LOOP_MAX_CALLS,
    );
    const { seam, alpha, request } = build({
      script: [
        call("first", { companyId: "first" }),
        nine,
        { kind: "JSON", value: analystResult("capped") },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed).toHaveLength(1 + MODEL_TOOL_CALLS_MAX);
    for (const sent of alpha.calls) {
      for (const message of sent.request.messages) {
        if (message.role === "ASSISTANT") {
          expect(message.toolCalls?.length ?? 0).toBeLessThanOrEqual(
            MODEL_TOOL_CALLS_MAX,
          );
        }
      }
    }
  });

  it("bounds rounds and calls, then finishes with one structured call without tools", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    // Each round proposes as many distinct calls as a reply may carry; together
    // they propose more than the turn's budget.
    const many = (round: string): FakeBehaviour => ({
      kind: "TOOL_CALLS",
      calls: Array.from({ length: MODEL_TOOL_CALLS_MAX }, (_v, i) => ({
        callId: `${round}${String(i)}`,
        name: "get_company",
        // Distinct reads: identical concurrent ones share a call (K4).
        arguments: { companyId: `${round}-${String(i)}` },
      })),
    });
    expect(MODEL_TOOL_CALLS_MAX * Q_TOOL_LOOP_MAX_ROUNDS).toBeGreaterThan(
      Q_TOOL_LOOP_MAX_CALLS,
    );
    const { seam, alpha, request } = build({
      script: [
        ...Array.from({ length: Q_TOOL_LOOP_MAX_ROUNDS }, (_v, i) =>
          many(`m${String(i)}`),
        ),
        { kind: "JSON", value: analystResult("bounded") },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    // The rounds proposed more than the budget: the surplus is never executed.
    expect(tools.executed).toHaveLength(Q_TOOL_LOOP_MAX_CALLS);
    expect(alpha.calls).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS + 1);
    const finalCall = alpha.calls.at(-1)?.request;
    expect(finalCall?.output.kind).toBe("STRUCTURED");
    expect(finalCall?.tools).toEqual([]);

    // One call per round: the round budget ends the loop instead.
    const perRound = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const rounds = build({
      script: [
        // Distinct reads: a read this run already made is kept (2026-10-16).
        ...Array.from({ length: Q_TOOL_LOOP_MAX_ROUNDS }, (_v, i) =>
          call(`r${String(i)}`, { companyId: `r-${String(i)}` }),
        ),
        { kind: "JSON", value: analystResult("rounds") },
      ],
      tools: perRound,
    });
    const second = await rounds.seam.answer(rounds.request);
    expect(second.kind).toBe("ANSWERED");
    expect(perRound.executed).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS);
    expect(rounds.alpha.calls).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS + 1);
    expect(rounds.alpha.calls.at(-1)?.request.output.kind).toBe("STRUCTURED");
  });

  it("autopilot P1: a look-up may follow a look-up in the same turn, and the second round may answer at once", async () => {
    expect(Q_TOOL_LOOP_MAX_ROUNDS).toBeGreaterThanOrEqual(2);
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request, messages } = build({
      script: [
        call("first", { companyId: "a" }),
        call("second", { companyId: "b" }),
        { kind: "JSON", value: analystResult("chained") },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed.map((one) => one.arguments)).toEqual([
      { companyId: "a" },
      { companyId: "b" },
    ]);
    // The second round still held the tools: it was a real chained step.
    expect(alpha.calls[1]?.request.tools.length).toBeGreaterThan(0);
    expect(messages.at(-1)?.content).toBe("chained");

    // Answered in the second round: no extra tool-less call is paid.
    const quick = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const once = build({
      script: [
        call("only"),
        { kind: "JSON", value: analystResult("answered in round two") },
      ],
      tools: quick,
    });
    expect((await once.seam.answer(once.request)).kind).toBe("ANSWERED");
    expect(once.alpha.calls).toHaveLength(2);
  });

  // QA F13 (re-score, 24 Oct, run 7fcf63cb): a founder's drafted answer
  // opened "There isn't a matching open investor question to record this
  // against." The draft leads; that note comes last.
  it("puts the draft first when no open question matched the answer", async () => {
    const ANSWER: QOfferedTool = {
      ...GET_COMPANY,
      toolName: "app.answer_investor_question",
      classification: "SIDE_EFFECT",
      definition: {
        ...GET_COMPANY.definition,
        name: "answer_investor_question",
      },
    };
    const tools = toolPort([ANSWER], (p) => denied(p));
    const { seam, request, messages } = build({
      said: "An investor asked how we handle kiosk downtime. Draft my answer.",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "a",
              name: "answer_investor_question",
              arguments: { question: "downtime", answer: "We keep spares." },
            },
          ],
        },
        {
          kind: "JSON",
          value: analystResult(
            "There isn't a matching open investor question to record this against. Your answer could say: we keep spare pumps at every kiosk.",
          ),
        },
      ],
      tools,
    });
    await seam.answer(request);
    expect(messages.at(-1)?.content).toBe(
      "Your answer could say: we keep spare pumps at every kiosk.\n\nThere isn't a matching open investor question to record this against.",
    );
  });

  describe("a note to founders they are not connected with prepares the first contact (owner 2026-10-23)", () => {
    const tool = (name: string, toolName: string): QOfferedTool => ({
      ...GET_COMPANY,
      toolName,
      classification: "SIDE_EFFECT",
      definition: { ...GET_COMPANY.definition, name },
    });
    const CHAT = tool("propose_chat_message", "relationship.chat.propose");
    const INTEREST = tool(
      "propose_express_interest",
      "relationship.interest.express.propose",
    );
    const NOTE = "Hi Anchor team, I'd like a call next week about your API.";
    const run = async (options: {
      chat: "NOT_CONNECTED" | "NOT_AVAILABLE" | "PREPARED";
      interest?: "PREPARED" | "DENIED";
      offerInterest?: boolean;
    }) => {
      const tools = toolPort(
        options.offerInterest === false ? [CHAT] : [CHAT, INTEREST],
        (p) => {
          if (p.name === "propose_chat_message") {
            return options.chat === "NOT_AVAILABLE"
              ? { ...denied(p), toolName: "relationship.chat.propose" }
              : {
                  ...succeeded(p, {
                    status: options.chat,
                    awaitingApprovalOf:
                      options.chat === "PREPARED"
                        ? "Send a message to Anchor"
                        : "Messages open once you're connected with them: interest expressed and accepted.",
                  }),
                  toolName: "relationship.chat.propose",
                };
          }
          return options.interest === "DENIED"
            ? {
                ...denied(p),
                toolName: "relationship.interest.express.propose",
              }
            : {
                ...succeeded(p, {
                  status: "PREPARED",
                  awaitingApprovalOf: "Express interest in Anchor",
                }),
                toolName: "relationship.interest.express.propose",
              };
        },
      );
      const { seam, alpha, request, messages } = build({
        said: "Draft a short note to the founders of Anchor saying I'd like a call next week",
        script: [
          {
            kind: "TOOL_CALLS",
            calls: [
              {
                callId: "c",
                name: "propose_chat_message",
                arguments: { counterpartName: "Anchor", body: NOTE },
              },
            ],
          },
          { kind: "JSON", value: analystResult("prepared") },
        ],
        tools,
      });
      expect((await seam.answer(request)).kind).toBe("ANSWERED");
      return {
        executed: tools.executed.map((p) => [p.name, p.arguments]),
        second: JSON.stringify(alpha.calls[1]?.request.messages ?? []),
        reply: messages.at(-1)?.content ?? "",
      };
    };

    // F-91 (QA re-score 24 Oct, run 3a213c7a): the model offered the note
    // instead of calling a message tool, so no first contact was prepared.
    // When the reader read a note as the asked action, the model is told to
    // call it (and the first contact follows the refusal, as below).
    it("tells the model to call the message tool the reader read as asked", async () => {
      const tools = toolPort([CHAT, INTEREST], (p) => ({
        ...succeeded(p, { status: "PREPARED" }),
        toolName: "relationship.chat.propose",
      }));
      const { seam, alpha, request } = build({
        said: "Draft a short note to Basketari's founders asking about their repeat-order rate.",
        script: [{ kind: "JSON", value: analystResult("drafted") }],
        tools,
      });
      await seam.answer({ ...request, askedAction: "propose_chat_message" });
      expect(JSON.stringify(alpha.calls[0]?.request.messages ?? [])).toContain(
        "THEY ASKED FOR A NOTE OR MESSAGE: call propose_chat_message now",
      );
    });

    // Guard run 1 (2026-10-25, run b6f9236c): "Draft a short update email
    // to Savanna Seed Partners…" was answered with the whole email written
    // out, then "I didn't prepare that". The reading named the message
    // tool: one more round to put the words on the card.
    it("puts a drafted message on its card instead of writing it out", async () => {
      const tools = toolPort([CHAT, INTEREST], (p) => ({
        ...succeeded(p, {
          status: "PREPARED",
          awaitingApprovalOf: "Message Savanna Seed Partners",
        }),
        toolName: "relationship.chat.propose",
      }));
      const DRAFT =
        "Hi Savanna team, a quick update: 96 kiosks live and 38,000 households served monthly.";
      const { seam, alpha, request, messages } = build({
        said: "Draft a short update to Savanna Seed Partners about our latest traction",
        script: [
          {
            kind: "JSON",
            value: analystResult(`Here is a draft:\n\n${DRAFT}`),
          },
          {
            kind: "TOOL_CALLS",
            calls: [
              {
                callId: "m",
                name: "propose_chat_message",
                arguments: {
                  counterpartName: "Savanna Seed Partners",
                  body: DRAFT,
                },
              },
            ],
          },
          { kind: "JSON", value: analystResult("prepared") },
        ],
        tools,
      });
      await seam.answer({ ...request, askedAction: "propose_chat_message" });
      expect(tools.executed.map((p) => p.name)).toContain(
        "propose_chat_message",
      );
      expect(JSON.stringify(alpha.calls[1]?.request.messages ?? [])).toContain(
        "Prepare it now: call propose_chat_message",
      );
      expect(messages.at(-1)?.content ?? "").not.toMatch(/didn't prepare/u);
    });

    // Guard run (2026-10-25, run 0527cfb8): the draft came back as plain
    // text outside the task's shape, and the round to prepare it never ran.
    it("puts a draft written as plain text on its card too", async () => {
      const tools = toolPort([CHAT, INTEREST], (p) => ({
        ...succeeded(p, {
          status: "PREPARED",
          awaitingApprovalOf: "Message Savanna Seed Partners",
        }),
        toolName: "relationship.chat.propose",
      }));
      const { seam, request, messages } = build({
        said: "Draft a short reply to Savanna Seed, then send it.",
        script: [
          { kind: "TEXT", text: "Hi Savanna team, we'll share it in October." },
          {
            kind: "TOOL_CALLS",
            calls: [
              {
                callId: "m",
                name: "propose_chat_message",
                arguments: {
                  counterpartName: "Savanna Seed Partners",
                  body: "Hi Savanna team, we'll share it in October.",
                },
              },
            ],
          },
          { kind: "JSON", value: analystResult("prepared") },
        ],
        tools,
      });
      await seam.answer({ ...request, askedAction: "propose_chat_message" });
      expect(tools.executed.map((p) => p.name)).toContain(
        "propose_chat_message",
      );
      expect(messages.at(-1)?.content ?? "").not.toMatch(
        /didn't prepare|isn't on a card/u,
      );
    });

    // Guard F-106-reshown-card (2026-10-26, run 61b1fa6d): both rounds went
    // on reads, and the answer after them, with no tools, wrote the reply
    // out. The message asked for and not yet tried gets one more round.
    it("prepares the asked message after the reads used both rounds", async () => {
      const MAJI = "01c554bf-8bf1-4eb7-b460-5d841764c40b";
      const tools = toolPort([GET_COMPANY, CHAT, INTEREST], (p) =>
        p.name === "get_company"
          ? succeeded(p, { companyId: MAJI, canonicalName: "Maji Loop" })
          : {
              ...succeeded(p, {
                status: "PREPARED",
                awaitingApprovalOf: "Message Savanna Seed Partners",
              }),
              toolName: "relationship.chat.propose",
            },
      );
      const { seam, alpha, request, messages } = build({
        said: "Savanna Seed asked about our gross margin per litre. Draft a short reply saying we will share it after reconciling September, then send it.",
        script: [
          call("g1", { companyId: MAJI }),
          call("g2", { companyId: MAJI }),
          {
            kind: "TOOL_CALLS",
            calls: [
              {
                callId: "m",
                name: "propose_chat_message",
                arguments: {
                  counterpartName: "Savanna Seed Partners",
                  body: "We'll share gross margin per litre once September is reconciled.",
                },
              },
            ],
          },
          { kind: "JSON", value: analystResult("prepared") },
        ],
        tools,
      });
      await seam.answer({ ...request, askedAction: "propose_chat_message" });
      expect(tools.executed.map((p) => p.name)).toContain(
        "propose_chat_message",
      );
      expect(JSON.stringify(alpha.calls[2]?.request.messages ?? [])).toContain(
        "Prepare it now: call propose_chat_message",
      );
      expect(messages.at(-1)?.content ?? "").not.toMatch(
        /didn't prepare|isn't on a card/u,
      );
    });

    // QA I11 (batch-7 re-score, run ea1c4c13): the model read Basketari
    // and answered "it would need to be sent through your connected
    // Basketari relationship", calling no message tool, though an Express
    // Interest was already waiting. A note asked for and never tried goes
    // the way a refused one does: code prepares the first contact for the
    // one company the words name, and says so in its own words.
    it("prepares the first contact by code when the model never tried the note", async () => {
      const BASKETARI = "63dec1b9-0bb5-49e0-8f2d-ae33a74e1263";
      const tools = toolPort([GET_COMPANY, CHAT, INTEREST], (p) =>
        p.name === "get_company"
          ? succeeded(p, { companyId: BASKETARI, canonicalName: "Basketari" })
          : {
              ...succeeded(p, {
                status: "PREPARED",
                awaitingApprovalOf: "Express interest in Basketari",
              }),
              toolName: "relationship.interest.express.propose",
            },
      );
      const { seam, request, messages } = build({
        said: "Draft a short note to Basketari's founders asking about their repeat-order rate.",
        script: [
          call("g", { companyId: BASKETARI }),
          {
            kind: "JSON",
            value: analystResult(
              "I can draft that note, but it would need to be sent through your connected Basketari relationship.",
            ),
          },
        ],
        tools,
      });
      await seam.answer({ ...request, askedAction: "propose_chat_message" });
      expect(tools.executed.map((p) => [p.name, p.arguments])).toContainEqual([
        "propose_express_interest",
        { companyId: BASKETARI },
      ]);
      const reply = messages.at(-1)?.content ?? "";
      expect(reply).toBe(FIRST_CONTACT_REPLY);
      expect(reply).not.toMatch(
        /connected Basketari relationship|didn't prepare/u,
      );
    });

    it("prepares Express Interest in the same turn, for approval, and tells the model so", async () => {
      const { executed, second } = await run({ chat: "NOT_CONNECTED" });
      expect(executed).toEqual([
        ["propose_chat_message", { counterpartName: "Anchor", body: NOTE }],
        // The drafted note travels with the interest, on the same approval.
        ["propose_express_interest", { company: "Anchor", note: NOTE }],
      ]);
      expect(second).toContain("Capital Q prepared the first step");
      expect(second).toContain("Express interest in Anchor");
      expect(second).toContain("The note they asked for goes with it");
      expect(second).toContain("Nothing is sent until they approve");
    });

    it("replies in code's own words: never names a tool or asks permission for what was asked (QO-08)", async () => {
      const { reply } = await run({ chat: "NOT_CONNECTED" });
      expect(reply).toBe(FIRST_CONTACT_REPLY);
      expect(reply).not.toMatch(/tool|want me to|would you like/iu);
      // Nothing prepared by code: the model's own answer stands.
      const { reply: own } = await run({ chat: "PREPARED" });
      expect(own).not.toBe(FIRST_CONTACT_REPLY);
    });

    it("never cuts a note longer than an interest note: the interest goes without it", () => {
      const long = "x".repeat(1001);
      const outcome = succeeded(
        { callId: "c", name: "propose_chat_message", arguments: {} },
        { status: "NOT_CONNECTED" },
      );
      expect(
        firstContactOf(
          {
            name: "propose_chat_message",
            arguments: { counterpartName: "Anchor", body: long },
          },
          outcome,
        ),
      ).toEqual({ company: "Anchor" });
      expect(
        firstContactOf(
          {
            name: "propose_email",
            arguments: { companyId: "c-1", subject: "Hi", body: "  Hello  " },
          },
          outcome,
        ),
      ).toEqual({ companyId: "c-1", note: "Hello" });
    });

    it("does the same when there is no relationship yet (not available)", async () => {
      const { executed } = await run({ chat: "NOT_AVAILABLE" });
      expect(executed.map(([name]) => name)).toEqual([
        "propose_chat_message",
        "propose_express_interest",
      ]);
    });

    it("prepares nothing more when the message itself was prepared", async () => {
      const { executed, second } = await run({ chat: "PREPARED" });
      expect(executed.map(([name]) => name)).toEqual(["propose_chat_message"]);
      expect(second).not.toContain("Capital Q prepared the first step");
    });

    it("says nothing about a first step its own authorize step refused", async () => {
      const { executed, second } = await run({
        chat: "NOT_CONNECTED",
        interest: "DENIED",
      });
      expect(executed.map(([name]) => name)).toContain(
        "propose_express_interest",
      );
      expect(second).not.toContain("Capital Q prepared the first step");
    });

    it("never prepares interest where it is not offered (a founder)", async () => {
      const { executed } = await run({
        chat: "NOT_CONNECTED",
        offerInterest: false,
      });
      expect(executed.map(([name]) => name)).toEqual(["propose_chat_message"]);
    });
  });

  describe("a search that found one company has its profile read by code (turn latency row 16)", () => {
    const SEARCH: QOfferedTool = {
      ...GET_COMPANY,
      toolName: "company.search",
      definition: { ...GET_COMPANY.definition, name: "search_companies" },
      visibleStage: "UNDERSTANDING_REQUEST",
    };
    const found = (...names: readonly string[]) =>
      names.map((name, index) => ({
        companyId: `id-${String(index)}`,
        canonicalName: name,
      }));
    const port = (items: readonly unknown[]) =>
      toolPort([SEARCH, GET_COMPANY], (p) =>
        p.name === "search_companies"
          ? { ...succeeded(p, { items }), toolName: "company.search" }
          : succeeded(p, {
              companyId: (p.arguments as { companyId: string }).companyId,
              canonicalName: "Northwind Ledger",
              currentStageCode: "seed",
            }),
      );
    const search = (query: string): FakeBehaviour => ({
      kind: "TOOL_CALLS",
      calls: [{ callId: "s", name: "search_companies", arguments: { query } }],
    });

    it("answers in the round after the search: 3 model calls become 2", async () => {
      // Before: search round, get_company round, answer = 3 model calls.
      const tools = port(found("Northwind Ledger", "Northwind Ledgerworks"));
      const { seam, alpha, request, messages } = build({
        script: [
          search("Northwind Ledger"),
          { kind: "JSON", value: analystResult("Northwind is at seed.") },
        ],
        tools,
      });
      expect((await seam.answer(request)).kind).toBe("ANSWERED");
      expect(alpha.calls).toHaveLength(2);
      expect(tools.executed.map((p) => [p.name, p.arguments])).toEqual([
        ["search_companies", { query: "Northwind Ledger" }],
        ["get_company", { companyId: "id-0" }],
      ]);
      // The profile reached the second round as Capital Q's own read.
      const second = JSON.stringify(alpha.calls[1]?.request.messages);
      expect(second).toContain("Capital Q ran get_company");
      expect(second).toContain("id-0");
      expect(messages.at(-1)?.content).toBe("Northwind is at seed.");
    });

    it("leaves an ambiguous search to the model", async () => {
      const tools = port(found("Northwind", "Northwind Labs"));
      const { seam, alpha, request } = build({
        script: [
          search("north"),
          { kind: "JSON", value: analystResult("Which one?") },
        ],
        tools,
      });
      await seam.answer(request);
      expect(tools.executed.map((p) => p.name)).toEqual(["search_companies"]);
      expect(JSON.stringify(alpha.calls[1]?.request.messages)).not.toContain(
        "Capital Q ran get_company",
      );
    });

    describe("and its published figures beside it (owner 2026-10-23)", () => {
      const FIGURES: QOfferedTool = {
        ...GET_COMPANY,
        toolName: "company.figures.read",
        definition: { ...GET_COMPANY.definition, name: "read_company_figures" },
      };
      const FIGURE = {
        key: "financial.monthly_revenue",
        statement:
          "Monthly recurring revenue was USD 4,800 in September 2026. (Demonstration data, self-reported by the company.)",
        truthClass: "USER_CLAIM",
        evidenceStatus: "SELF_REPORTED",
        lifecycleStatus: "CURRENT",
      };
      const withFigures = (figures: (p: QToolProposal) => QToolCallOutcome) =>
        toolPort([SEARCH, GET_COMPANY, FIGURES], (p) =>
          p.name === "search_companies"
            ? {
                ...succeeded(p, { items: found("Northwind Ledger") }),
                toolName: "company.search",
              }
            : p.name === "read_company_figures"
              ? figures(p)
              : succeeded(p, {
                  companyId: "id-0",
                  canonicalName: "Northwind Ledger",
                }),
        );

      it("reads the figures with the profile, so the answer round holds both", async () => {
        const tools = withFigures((p) => ({
          ...succeeded(p, {
            companyId: "id-0",
            status: "AVAILABLE",
            figures: [FIGURE],
          }),
          toolName: "company.figures.read",
        }));
        const { seam, alpha, request } = build({
          script: [
            search("Northwind Ledger"),
            { kind: "JSON", value: analystResult("USD 4,800, self-reported.") },
          ],
          tools,
        });
        expect((await seam.answer(request)).kind).toBe("ANSWERED");
        expect(alpha.calls).toHaveLength(2);
        expect(tools.executed.map((p) => [p.name, p.arguments])).toEqual([
          ["search_companies", { query: "Northwind Ledger" }],
          ["get_company", { companyId: "id-0" }],
          ["read_company_figures", { companyId: "id-0" }],
        ]);
        const second = JSON.stringify(alpha.calls[1]?.request.messages);
        expect(second).toContain("Capital Q ran get_company");
        expect(second).toContain("Capital Q ran read_company_figures");
        expect(second).toContain("SELF_REPORTED");
      });

      it("starts both reads before either finishes (no added latency)", async () => {
        let figuresStarted: () => void = () => undefined;
        const started = new Promise<void>((resolve) => {
          figuresStarted = resolve;
        });
        const executed: string[] = [];
        const tools: QToolPort = {
          offer: () => Promise.resolve([SEARCH, GET_COMPANY, FIGURES]),
          execute: async (p) => {
            executed.push(p.name);
            if (p.name === "search_companies") {
              return {
                ...succeeded(p, { items: found("Northwind Ledger") }),
                toolName: "company.search",
              };
            }
            if (p.name === "read_company_figures") {
              figuresStarted();
              return {
                ...succeeded(p, { status: "NONE", figures: [] }),
                toolName: "company.figures.read",
              };
            }
            // The profile finishes only once the figures read has started:
            // a sequential chain would never get there.
            await started;
            return succeeded(p, { companyId: "id-0" });
          },
        };
        const { seam, request } = build({
          script: [
            search("Northwind Ledger"),
            { kind: "JSON", value: analystResult("ok") },
          ],
          tools,
        });
        expect((await seam.answer(request)).kind).toBe("ANSWERED");
        expect(executed).toEqual([
          "search_companies",
          "get_company",
          "read_company_figures",
        ]);
      });

      it("answers from the profile alone when the figures read is denied", async () => {
        const tools = withFigures((p) => ({
          ...denied(p),
          toolName: "company.figures.read",
        }));
        const { seam, alpha, request, messages } = build({
          script: [
            search("Northwind Ledger"),
            { kind: "JSON", value: analystResult("Northwind is at seed.") },
          ],
          tools,
        });
        expect((await seam.answer(request)).kind).toBe("ANSWERED");
        expect(alpha.calls).toHaveLength(2);
        const second = JSON.stringify(alpha.calls[1]?.request.messages);
        expect(second).toContain("Capital Q ran get_company");
        expect(second).not.toContain("Capital Q ran read_company_figures");
        expect(messages.at(-1)?.content).toBe("Northwind is at seed.");
      });

      it("never reads the figures twice when the model asks for them anyway", async () => {
        const tools = withFigures((p) => ({
          ...succeeded(p, { status: "NONE", figures: [] }),
          toolName: "company.figures.read",
        }));
        const { seam, request } = build({
          script: [
            search("Northwind Ledger"),
            {
              kind: "TOOL_CALLS",
              calls: [
                {
                  callId: "f",
                  name: "read_company_figures",
                  arguments: { companyId: "id-0" },
                },
              ],
            },
            { kind: "JSON", value: analystResult("none published") },
          ],
          tools,
        });
        expect((await seam.answer(request)).kind).toBe("ANSWERED");
        expect(
          tools.executed.filter((p) => p.name === "read_company_figures"),
        ).toHaveLength(1);
      });
    });

    it("a company the turn names has its published figures ready before the model is asked", async () => {
      const FIGURES: QOfferedTool = {
        ...GET_COMPANY,
        toolName: "company.figures.read",
        definition: { ...GET_COMPANY.definition, name: "read_company_figures" },
      };
      const statement =
        "Monthly recurring revenue was USD 6,500 in September 2026. (Demonstration data, self-reported by the company.)";
      const tools = toolPort([SEARCH, GET_COMPANY, FIGURES], (p) =>
        p.name === "search_companies"
          ? {
              ...succeeded(p, { items: found("Northwind Ledger") }),
              toolName: "company.search",
            }
          : p.name === "read_company_figures"
            ? {
                ...succeeded(p, {
                  companyId: "id-0",
                  status: "AVAILABLE",
                  figures: [
                    {
                      key: "financial.monthly_revenue",
                      statement,
                      truthClass: "USER_CLAIM",
                      evidenceStatus: "SELF_REPORTED",
                      lifecycleStatus: "CURRENT",
                    },
                  ],
                }),
                toolName: "company.figures.read",
              }
            : succeeded(p, {
                companyId: "id-0",
                canonicalName: "Northwind Ledger",
              }),
      );
      const { seam, alpha, request } = build({
        said: "What is Northwind Ledger's revenue?",
        script: [{ kind: "JSON", value: analystResult("USD 6,500 a month.") }],
        tools,
      });
      expect((await seam.answer(request)).kind).toBe("ANSWERED");
      expect(tools.executed.map((p) => p.name)).toContain(
        "read_company_figures",
      );
      const first = JSON.stringify(alpha.calls[0]?.request.messages);
      expect(first).toContain(
        "Northwind Ledger, as the company states it: Monthly recurring revenue was USD 6,500",
      );
      expect(first).toContain("SELF_REPORTED");
    });

    describe("Capital Q, the company on its own platform (owner 2026-10-23)", () => {
      const FIGURES: QOfferedTool = {
        ...GET_COMPANY,
        toolName: "company.figures.read",
        definition: { ...GET_COMPANY.definition, name: "read_company_figures" },
      };
      const REVENUE =
        "Monthly recurring revenue was USD 4,800 in September 2026. (Demonstration data, self-reported by the company.)";
      const capitalQ = (relationToYou: "SHARED" | "OWN") =>
        toolPort([SEARCH, GET_COMPANY, FIGURES], (p) =>
          p.name === "search_companies"
            ? {
                ...succeeded(p, {
                  items: [{ companyId: "cq", canonicalName: "Capital Q" }],
                }),
                toolName: "company.search",
              }
            : p.name === "read_company_figures"
              ? {
                  ...succeeded(p, {
                    companyId: "cq",
                    status: "AVAILABLE",
                    figures: [
                      {
                        key: "financial.monthly_revenue",
                        statement: REVENUE,
                        truthClass: "USER_CLAIM",
                        evidenceStatus: "SELF_REPORTED",
                        lifecycleStatus: "CURRENT",
                      },
                    ],
                  }),
                  toolName: "company.figures.read",
                }
              : succeeded(p, {
                  companyId: "cq",
                  canonicalName: "Capital Q",
                  relationToYou,
                }),
        );
      const ask = async (
        said: string,
        options: { investor: boolean; relation?: "SHARED" | "OWN" },
      ) => {
        const tools = capitalQ(options.relation ?? "SHARED");
        const { seam, alpha, request } = build({
          said,
          investor: options.investor,
          script: [{ kind: "JSON", value: analystResult("answered") }],
          tools,
        });
        expect((await seam.answer(request)).kind).toBe("ANSWERED");
        return {
          searched: tools.executed
            .filter((p) => p.name === "search_companies")
            .map((p) => (p.arguments as { query: string }).query),
          first: JSON.stringify(alpha.calls[0]?.request),
        };
      };

      it("an investor asking about Capital Q's revenue gets the company's own figures", async () => {
        const { searched, first } = await ask("What is Capital Q's revenue?", {
          investor: true,
        });
        expect(searched).toContain("Capital Q");
        expect(first).toContain("Capital Q, as the company states it");
        expect(first).toContain("USD 4,800");
        expect(first).toContain("CAPITAL Q THE COMPANY");
        expect(first).toContain(
          "If you meant the Capital Q platform itself, I can explain how it works.",
        );
      });

      it("a member of Capital Q's own team keeps the platform reading", async () => {
        const { first } = await ask("Tell me about Capital Q", {
          investor: true,
          relation: "OWN",
        });
        expect(first).not.toContain("CAPITAL Q THE COMPANY");
      });

      it("a founder never looks Capital Q up as a company", async () => {
        const { searched, first } = await ask("Tell me about Capital Q", {
          investor: false,
        });
        expect(searched).not.toContain("Capital Q");
        expect(first).not.toContain("CAPITAL Q THE COMPANY");
      });

      it("a question about using the platform keeps the platform reading, even for an investor", async () => {
        const { searched, first } = await ask("How does Capital Q work?", {
          investor: true,
        });
        expect(searched).not.toContain("Capital Q");
        expect(first).not.toContain("CAPITAL Q THE COMPANY");
      });
    });

    it("never reads the profile twice when the model asks for it anyway", async () => {
      const tools = port(found("Northwind Ledger"));
      const { seam, request } = build({
        script: [
          search("Northwind Ledger"),
          call("again", { companyId: "id-0" }),
          { kind: "JSON", value: analystResult("seed") },
        ],
        tools,
      });
      expect((await seam.answer(request)).kind).toBe("ANSWERED");
      expect(
        tools.executed.filter((p) => p.name === "get_company"),
      ).toHaveLength(1);
    });
  });

  it("takes the conversation the turn already read instead of reading it again (turn latency row 5)", async () => {
    const { seam, alpha, request, messages } = build({
      script: [{ kind: "JSON", value: analystResult("ok") }],
    });
    const first = messages[0];
    if (first === undefined) throw new Error("fixture");
    const asked = { ...first, content: "From the turn's own read." };
    await seam.answer({ ...request, history: [asked] });
    const prompt = JSON.stringify(alpha.calls[0]?.request.messages);
    expect(prompt).toContain("From the turn's own read.");
    expect(prompt).not.toContain("Tell me about my company.");
  });

  it("logs where the answer's output went, as counts only (round 5)", async () => {
    const { seam, request, logLines } = build({
      script: [{ kind: "JSON", value: analystResult("A private answer.") }],
    });
    await seam.answer(request);
    const produced = logLines.find((line) =>
      line.includes("q answer produced"),
    );
    expect(produced).toContain('"outputSplit":{"total":');
    expect(produced).not.toContain("A private answer.");
  });

  it.each(["JSON", "TEXT"] as const)(
    "accepts an answer that leaves its empty fields out (%s; round 5)",
    async (kind) => {
      const minimum = {
        answer: "Seed stage, by its own account.",
        responseShape: "CONCISE",
        insufficientEvidence: false,
      };
      const { seam, request, alpha, messages } = build({
        script: [
          kind === "JSON"
            ? { kind: "JSON", value: minimum }
            : { kind: "TEXT", text: JSON.stringify(minimum) },
        ],
      });
      expect((await seam.answer(request)).kind).toBe("ANSWERED");
      // No second call was needed to repair it.
      expect(alpha.calls).toHaveLength(1);
      expect(messages.at(-1)?.content).toBe("Seed stage, by its own account.");
    },
  );

  it("shows each finding as it is written, under the id the message keeps (round 5, lane 3)", async () => {
    const finding = (statement: string, type: string) => ({
      type,
      statement,
      truthClass: "USER_CLAIM",
      evidenceStatus: "SELF_REPORTED",
      confidence: "MODERATE",
      basis: ["F1"],
    });
    const { seam, request, live, completed } = build({
      script: [
        {
          kind: "JSON",
          value: {
            ...analystResult("Northwind declares a seed stage."),
            findings: [
              finding("Revenue grew 40% last year.", "FACT"),
              finding("Runway is not stated.", "RISK"),
            ],
          },
        },
      ],
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    // Both shown live, before the completed message.
    expect(live).toHaveLength(2);
    expect(live.every((one) => one.before === 0)).toBe(true);
    const liveFindings = live.map(
      (one) =>
        (one.payload as { finding: { findingId: string; statement: string } })
          .finding,
    );
    expect(liveFindings.map((f) => f.statement)).toEqual([
      "Revenue grew 40% last year.",
      "Runway is not stated.",
    ]);
    // The completed message's FINDING blocks carry the same ids.
    const blocks =
      (
        completed[0] as {
          message: {
            blocks?: { kind: string; finding?: { findingId: string } }[];
          };
        }
      ).message.blocks ?? [];
    const finalIds = blocks
      .filter((block) => block.kind === "FINDING")
      .map((block) => block.finding?.findingId);
    expect(finalIds).toEqual(liveFindings.map((f) => f.findingId));
  });

  it("never shows an invalid finding early; the message stays authoritative", async () => {
    const { seam, request, live } = build({
      script: [
        {
          kind: "JSON",
          value: {
            ...analystResult("Answer."),
            findings: [{ statement: "No type or labels." }],
          },
        },
      ],
    });
    await seam.answer(request);
    expect(live).toHaveLength(0);
  });

  it("what Q knows, Q knows: a later turn's same read is not made again; 'check again' reads anew", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { canonicalName: "Northwind", relationToYou: "SHARED" }),
    );
    const { seam, request, messages } = build({
      script: [
        call("first", { companyId: "n" }),
        { kind: "JSON", value: analystResult("Seed stage.") },
        call("second", { companyId: "n" }),
        { kind: "JSON", value: analystResult("Runway is not stated.") },
        call("third", { companyId: "n" }),
        { kind: "JSON", value: analystResult("Still seed.") },
      ],
      tools,
    });
    const turn = async (said: string) => {
      const first = messages[0];
      if (first === undefined) throw new Error("fixture");
      messages[0] = { ...first, content: said };
      return seam.answer({
        ...request,
        runId: randomUUID() as typeof request.runId,
      });
    };
    expect((await turn("tell me about Northwind")).kind).toBe("ANSWERED");
    expect((await turn("what's their runway?")).kind).toBe("ANSWERED");
    // The second turn's read came from what was already read.
    expect(tools.executed.filter((p) => p.name === "get_company")).toHaveLength(
      1,
    );
    expect((await turn("check again: what stage are they at?")).kind).toBe(
      "ANSWERED",
    );
    expect(tools.executed.filter((p) => p.name === "get_company")).toHaveLength(
      2,
    );
  });

  it("repairs a non-JSON text answer with a final structured call", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request, messages } = build({
      script: [
        { kind: "TEXT", text: "I would rather chat in prose." },
        { kind: "JSON", value: analystResult("repaired") },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(2);
    // Parity eval 2026-10-02: a refused structured round is asked again in
    // text with the tools kept (a model that meant to act still can); its
    // answer is accepted by the same schema.
    expect(alpha.calls[1]?.request.output.kind).toBe("TEXT");
    expect(alpha.calls[1]?.request.tools.length).toBeGreaterThan(0);
    expect(messages.at(-1)?.content).toBe("repaired");
  });

  it("stops after tool execution when the run was cancelled", async () => {
    const controller = new AbortController();
    const tools = toolPort([GET_COMPANY], (p) => {
      controller.abort();
      return succeeded(p, {});
    });
    const { seam, alpha, request } = build({
      script: [call("c1"), { kind: "JSON", value: analystResult("never") }],
      tools,
    });
    const outcome = await seam.answer({
      ...request,
      signal: controller.signal,
    });
    expect(outcome).toEqual({
      kind: "FAILED",
      diagnosticCode: "RUN_CANCELLED",
    });
    expect(alpha.calls).toHaveLength(1);
  });
});

describe("use_capability: a tool outside the turn's focus, loaded and called in the same turn (lead 2026-10-04)", () => {
  const USE_CAPABILITY: QOfferedTool = {
    toolName: "q.capability.use",
    toolVersion: 1,
    classification: "READ_ONLY",
    definition: {
      name: "use_capability",
      description: "Loads a tool.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const PROPOSE_MEETING: QOfferedTool = {
    toolName: "relationship.meeting.propose",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "propose_meeting",
      description: "Prepares a meeting.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const port = (available: readonly QOfferedTool[], loads: string[]) => {
    const executed: { name: string; focusTools: readonly string[] }[] = [];
    const tools: QToolPort = {
      offer: () => Promise.resolve([USE_CAPABILITY, GET_COMPANY]),
      available: () => Promise.resolve(available),
      execute: (proposal, context) => {
        executed.push({
          name: proposal.name,
          focusTools: context.focus?.tools ?? [],
        });
        return Promise.resolve(
          succeeded(
            proposal,
            proposal.name === "use_capability"
              ? {
                  loaded: loads.map((name) => ({ name, does: "" })),
                  message: "Loaded.",
                }
              : { status: "PREPARED" },
          ),
        );
      },
    };
    return { tools, executed };
  };
  const script = (): FakeBehaviour[] => [
    {
      kind: "TOOL_CALLS",
      calls: [
        {
          callId: "u1",
          name: "use_capability",
          arguments: { need: "book a call" },
        },
      ],
    },
    {
      kind: "TOOL_CALLS",
      calls: [{ callId: "m1", name: "propose_meeting", arguments: {} }],
    },
    { kind: "TEXT", text: JSON.stringify(analystResult("Prepared.")) },
  ];

  it("loads it for the next step, then executes it in the same turn", async () => {
    const { tools, executed } = port(
      [USE_CAPABILITY, GET_COMPANY, PROPOSE_MEETING],
      ["propose_meeting"],
    );
    const { seam, alpha, request, logLines } = build({
      script: script(),
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    // Sent in one stable name order (K7: the cached prefix holds).
    expect(alpha.calls[0]?.request.tools.map((t) => t.name)).toEqual([
      "get_company",
      "use_capability",
    ]);
    expect(alpha.calls[1]?.request.tools.map((t) => t.name)).toEqual([
      "get_company",
      "propose_meeting",
      "use_capability",
    ]);
    expect(executed.map((e) => e.name)).toEqual([
      "use_capability",
      "propose_meeting",
    ]);
    // Executed under a focus that names it, as a named tool would be.
    expect(executed[1]?.focusTools).toContain("propose_meeting");
    expect(logLines.some((line) => line.includes("q.capability_loaded"))).toBe(
      true,
    );
  });

  it("never loads a tool the run's available list does not hold", async () => {
    // The loader names it, but the plan does not allow it: not offered.
    const { tools, executed } = port(
      [USE_CAPABILITY, GET_COMPANY],
      ["propose_meeting"],
    );
    const { seam, alpha, request } = build({ script: script(), tools });
    await seam.answer(request);
    for (const attempt of alpha.calls) {
      expect(attempt.request.tools.map((t) => t.name)).not.toContain(
        "propose_meeting",
      );
    }
    expect(executed.at(-1)?.focusTools ?? []).not.toContain("propose_meeting");
  });

  it("live 17 Nov 2026 (run 0f483277): a question asking for no action is never offered or loaded an approval card, and every call carries the limit", async () => {
    const EXPRESS: QOfferedTool = {
      toolName: "relationship.interest.express.propose",
      toolVersion: 1,
      classification: "SIDE_EFFECT",
      definition: {
        name: "propose_express_interest",
        description: "Prepares Express Interest for their approval.",
        inputJsonSchema: { type: "object", properties: {} },
      },
      visibleStage: "WAITING_FOR_APPROVAL",
      preparesCard: true,
    };
    const executed: { name: string; asksNoAction: boolean }[] = [];
    // The warmed offer (made before the reading) held the card tool, as
    // live; the loader would load it on need.
    const tools: QToolPort = {
      offer: () => Promise.resolve([USE_CAPABILITY, GET_COMPANY, EXPRESS]),
      available: () => Promise.resolve([USE_CAPABILITY, GET_COMPANY, EXPRESS]),
      execute: (proposal, context) => {
        executed.push({
          name: proposal.name,
          asksNoAction: context.asksNoAction === true,
        });
        return Promise.resolve(
          succeeded(
            proposal,
            proposal.name === "use_capability"
              ? {
                  loaded: [{ name: "propose_express_interest", does: "" }],
                  message: "Loaded.",
                }
              : {},
          ),
        );
      },
    };
    const { seam, alpha, request } = build({
      said: "What does Halyard Security do and how is it doing commercially?",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "u1",
              name: "use_capability",
              arguments: { need: "express interest" },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("Halyard sells passkeys.")),
        },
      ],
      tools,
    });
    const outcome = await seam.answer({ ...request, asksNoAction: true });
    expect(outcome.kind).toBe("ANSWERED");
    for (const attempt of alpha.calls) {
      expect(attempt.request.tools.map((t) => t.name)).not.toContain(
        "propose_express_interest",
      );
    }
    expect(executed.map((e) => e.name)).toEqual(["use_capability"]);
    expect(executed.every((e) => e.asksNoAction)).toBe(true);
  });
});

describe("approval by conversation (live 2026-09-27 #1, #2)", () => {
  const APPROVE: QOfferedTool = {
    toolName: "proposal.pending.approve",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "approve_pending_proposal",
      description: "Approves the one change waiting for their decision.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const approveCall: FakeBehaviour = {
    kind: "TOOL_CALLS",
    calls: [
      {
        callId: "a1",
        name: "approve_pending_proposal",
        arguments: { proposalId: "p-1" },
      },
    ],
  };
  const result = (outcome: string, status: string | null) => ({
    outcome,
    proposal:
      status === null
        ? null
        : { proposalId: "p-1", summary: "Headline", status },
    pending: [],
  });

  const answerAfter = async (data: unknown, text: string) => {
    const tools = toolPort([APPROVE], (p) => ({
      ...succeeded(p, data),
      toolName: "proposal.pending.approve",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, messages } = build({
      script: [
        approveCall,
        { kind: "TEXT", text: JSON.stringify(analystResult(text)) },
      ],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => p.name)).toEqual([
      "approve_pending_proposal",
    ]);
    return messages.at(-1)?.content ?? "";
  };

  it("says saved only from the tool's SAVED result", async () => {
    const saved = await answerAfter(
      result("SAVED", "SAVED"),
      "Anything else for your profile?",
    );
    expect(saved.startsWith("Saved.")).toBe(true);

    const lapsed = await answerAfter(
      result("EXPIRED", "EXPIRED"),
      "Anything else for your profile?",
    );
    expect(lapsed).toMatch(/^Not saved/);
    expect(lapsed).not.toMatch(/^Saved/);

    const repeat = await answerAfter(
      result("ALREADY_DECIDED", "SAVED"),
      "Anything else?",
    );
    expect(repeat.startsWith("Already saved.")).toBe(true);
  });

  it("adds no status when nothing was approved, leaving the question to the model", async () => {
    const none = await answerAfter(
      result("SEVERAL_PENDING", null),
      "Which one do you want to approve?",
    );
    expect(none).toBe("Which one do you want to approve?");
  });
});

// RECOVERY-2026-10 G-D3: "I've prepared that reminder for you to approve."
// after a propose_* round failed the whole turn and lost the proposal.
// Prepared-but-not-executed is truthful when a proposal exists this turn.
describe("a natural answer after a proposal (G-D3)", () => {
  const PROPOSE_REMINDER: QOfferedTool = {
    toolName: "schedule.reminder.propose",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "propose_reminder",
      description: "Prepares a reminder for their approval.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const proposed = (proposal: QToolProposal): QToolCallOutcome => ({
    ...succeeded(proposal, { status: "PREPARED" }),
    toolName: "schedule.reminder.propose",
    classification: "SIDE_EFFECT",
  });

  it.each([
    ["I've prepared that reminder for you to approve.", true],
    ["I've prepared that reminder for you to approve.", false],
    ["I've set up the reminder for tomorrow; approve it on the card.", false],
  ])(
    "%j (marked as action talk: %s) keeps the turn and the proposal",
    async (said, marked) => {
      const tools = toolPort([PROPOSE_REMINDER], proposed);
      const { seam, request, messages } = build({
        script: [
          {
            kind: "TOOL_CALLS",
            calls: [
              {
                callId: "r1",
                name: "propose_reminder",
                arguments: { title: "Call Savanna Seed", remindAt: "tomorrow" },
              },
            ],
          },
          {
            kind: "TEXT",
            text: JSON.stringify(
              marked
                ? { ...analystResult(said), actionTalk: [said] }
                : analystResult(said),
            ),
          },
        ],
        tools,
      });
      const outcome = await seam.answer(request);
      expect(outcome.kind).toBe("ANSWERED");
      expect(tools.executed.map((p) => p.name)).toEqual(["propose_reminder"]);
      // Something truthful about the waiting card is said, never "done".
      const answer = messages.at(-1)?.content ?? "";
      expect(messages.at(-1)?.role).toBe("Q");
      expect(answer.length).toBeGreaterThan(0);
      expect(answer).not.toMatch(/\b(?:is now set|has been set|done)\b/iu);
    },
  );
});

describe("compound fit questions retain the synthesis path", () => {
  it.each([
    ["Which companies fit my mandate?", "FIT", false],
    [
      "Which companies have we discussed recently that fit my mandate, what did your agents find, and which unresolved risks remain?",
      "THEIR_OWN_RECORDS",
      true,
    ],
    [
      "Which companies fit my mandate and what did Q learn about them?",
      "THEIR_OWN_RECORDS",
      true,
    ],
    [
      "Which companies fit my mandate and what are their weaknesses?",
      "THEIR_OWN_RECORDS",
      true,
    ],
  ] as const)(
    "reuses authorized computed fit reads for %s (%s), synthesis=%s",
    async (text, questionKind, compound) => {
      const companyId = randomUUID();
      const investorOrganisationId = randomUUID();
      const topOffer: QOfferedTool = {
        ...GET_COMPANY,
        toolName: "fit.top_candidates",
        definition: { ...GET_COMPANY.definition, name: "fit_top_candidates" },
      };
      const profileOffer: QOfferedTool = {
        ...topOffer,
        toolName: "fit.profile",
        definition: { ...topOffer.definition, name: "fit_profile" },
      };
      const fit = fitFixture(
        companyId,
        "Selected Company",
        { STAGE: "STRONG" },
        "STRONG_FIT",
      );
      const data = fit.result.data as { name: string; profile: unknown };
      const tools = toolPort([topOffer, profileOffer], (proposal) => ({
        ...succeeded(proposal, {
          status: "OK",
          comparison: {
            entries: [{ name: data.name, line: null, profile: data.profile }],
          },
        }),
        toolName: "fit.top_candidates",
      }));
      const answer =
        "The reviewer revised the memo; unresolved evidence remains unknown.";
      const { seam, request, messages, completed, alpha } = build({
        tools,
        script: [{ kind: "TEXT", text: JSON.stringify(analystResult(answer)) }],
      });
      if (messages[0]) messages[0] = { ...messages[0], content: text };
      const bound = {
        ...request,
        plan: PermittedContextPlanSchema.parse({
          ...request.plan,
          scopes: [
            {
              kind: "INVESTOR_MANDATE",
              contextLabel: "investor_private",
              sensitivity: "CONFIDENTIAL",
              layer: "STRUCTURED_STATE",
              factCategories: ["INVESTOR_THESIS"],
              projection: "FULL",
              rights: {
                canUseForReasoning: true,
                canDiscloseExistence: true,
                canQuote: true,
                canProvideLink: false,
              },
              filter: { tenantId: TENANT, investorOrganisationId },
              isEvidence: true,
              subject: {
                kind: "INVESTOR_ORGANISATION",
                investorOrganisationId,
              },
            },
          ],
        }),
      };
      // The same authorized plan is prepared before the actual reading.
      if (!seam.warm) throw new Error("Warm seam missing");
      seam.warm(bound);
      await seam.answer({ ...bound, questionKind });
      expect(
        tools.executed.filter((p) => p.name === "fit_top_candidates"),
      ).toHaveLength(1);
      expect(alpha.calls).toHaveLength(compound ? 1 : 0);
      if (compound) expect(JSON.stringify(completed)).toContain(answer);
    },
  );
});

/**
 * S3a (live 2026-10-15 on #107): a company the turn names, read ahead of
 * the model, was looked up again because the note said to resolve it.
 * Once its authorised profile is in hand, the note says so, with its id.
 */
describe("a named company read ahead of the model is not looked up again", () => {
  const SEARCH: QOfferedTool = {
    ...GET_COMPANY,
    toolName: "company.search",
    definition: { ...GET_COMPANY.definition, name: "search_companies" },
  };
  it.each([false, true])(
    "aboutNamedOther=%s: the note names the read profile and drops the lookup instruction",
    async (aboutNamedOther) => {
      const target = randomUUID();
      const tools = toolPort([SEARCH, GET_COMPANY], (p) =>
        p.name === "search_companies"
          ? {
              ...succeeded(p, {
                items: [
                  {
                    companyId: target,
                    canonicalName: "Northwind Ledger",
                    currentStageCode: "seed",
                    headquartersCountry: null,
                    shortDescription: null,
                  },
                ],
                nextCursor: null,
                truthClass: "USER_CLAIM",
              }),
              toolName: "company.search",
            }
          : succeeded(p, {
              companyId: target,
              canonicalName: "Northwind Ledger",
              legalName: null,
              websiteUrl: null,
              foundedDate: null,
              headquartersCountry: null,
              headquartersCity: null,
              currentStageCode: "seed",
              shortDescription: "Declared company profile",
              primaryDescription: null,
              companyStatus: "active",
              relationToYou: "SHARED",
              truthClass: "USER_CLAIM",
            }),
      );
      const { seam, request, messages, alpha } = build({
        tools,
        script: [
          {
            kind: "TEXT",
            text: JSON.stringify(
              analystResult("Northwind Ledger declares a seed stage."),
            ),
          },
        ],
      });
      if (messages[0])
        messages[0] = {
          ...messages[0],
          content: "What are the risks with Northwind Ledger?",
        };
      await seam.answer({ ...request, aboutNamedOther });
      const prompt = JSON.stringify(alpha.calls[0]?.request);
      expect(prompt).toContain(
        "Already read for this turn through get_company",
      );
      expect(prompt).toContain(`Northwind Ledger (company id ${target})`);
      expect(prompt).not.toContain(
        "Resolve the company named in the current question through search_companies and get_company before answering",
      );
      // Read once, ahead of the model; the model was not asked to look again.
      expect(
        tools.executed.filter((p) => p.name === "get_company"),
      ).toHaveLength(1);
    },
  );
});

/**
 * S3 (live 2026-10-15 run f854c339, a GateQ dossier question): on a screen
 * focused on one record the wide reads start when the turn is warmed,
 * beside the readers, rather than after the reading.
 */
describe("wide reads start at warm on a focused screen or a named company", () => {
  const SEARCH: QOfferedTool = {
    ...GET_COMPANY,
    toolName: "company.search",
    definition: { ...GET_COMPANY.definition, name: "search_companies" },
  };
  it.each([
    [true, "What are the risks with Northwind Ledger?", true],
    // Owner 2026-10-21: a named company is read while the turn is read.
    [false, "What are the risks with Northwind Ledger?", true],
    [false, "what should I focus on today?", false],
  ] as const)("focused=%s, %s", async (focused, said, early) => {
    const tools = toolPort([SEARCH, GET_COMPANY], (p) =>
      succeeded(p, { items: [], nextCursor: null, truthClass: "USER_CLAIM" }),
    );
    const { seam, request, messages } = build({
      tools,
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) }],
    });
    if (messages[0])
      messages[0] = {
        ...messages[0],
        content: said,
      };
    const bound = {
      ...request,
      plan: {
        ...request.plan,
        screen: {
          route: "OTHER" as const,
          ...(focused
            ? {
                manifest: {
                  v: 2,
                  seq: 1,
                  focus: { kind: "GATEQ_APPLICATION", id: randomUUID() },
                  inView: [],
                  dialogs: [],
                  controls: [],
                  sections: [],
                },
              }
            : {}),
        },
      },
    } as typeof request;
    if (!seam.warm) throw new Error("Warm seam missing");
    seam.warm(bound);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const before = tools.executed.filter(
      (p) => p.name === "search_companies",
    ).length;
    expect(before > 0).toBe(early);
    await seam.answer(bound);
    // Read once either way: the warm read is the one the answer takes.
    expect(
      tools.executed.filter((p) => p.name === "search_companies"),
    ).toHaveLength(early ? 1 : 0);
  });
});

/**
 * S6 (live 2026-10-15 run ddf0738b, a GateQ dossier review): the screen's
 * own reads -- here the selected application's summarise -- start from the
 * run's tool set, beside context assembly, not after it; and are read once.
 */
describe("the selected dossier is read beside context assembly", () => {
  const SUMMARISE: QOfferedTool = {
    ...GET_COMPANY,
    toolName: "app.gateq.inbox.summarise",
    definition: { ...GET_COMPANY.definition, name: "gateq_inbox_summarise" },
  };
  it("starts before assembly settles and is read once", async () => {
    const tools = toolPort([SUMMARISE], (p) =>
      succeeded(p, { status: "NOT_DONE", says: "Not in your inbox." }),
    );
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let assembling = 0;
    const context: QAuthorisedContextPort = {
      assemble: async (request) => {
        assembling += 1;
        await held;
        return noAuthorisedContext.assemble(request);
      },
    };
    const { seam, request } = build({
      tools,
      context,
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) }],
    });
    const applicationId = randomUUID();
    const bound = {
      ...request,
      plan: {
        ...request.plan,
        screen: {
          route: "OTHER" as const,
          manifest: {
            v: 2,
            seq: 1,
            focus: { kind: "GATEQ_APPLICATION", id: applicationId },
            inView: [],
            dialogs: [],
            controls: [],
            sections: [],
          },
        },
      },
    } as typeof request;
    const answered = seam.answer(bound);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(assembling).toBe(1);
    // Assembly is still held: the summarise has already been asked.
    expect(
      tools.executed.filter((p) => p.name === "gateq_inbox_summarise"),
    ).toEqual([expect.objectContaining({ arguments: { applicationId } })]);
    release();
    await answered;
    expect(
      tools.executed.filter((p) => p.name === "gateq_inbox_summarise"),
    ).toHaveLength(1);
  });

  it.each([
    ["the dossier read", true, "PREPARED_CONTEXT", 0],
    ["the dossier refused", false, "DEEP_ANALYSIS", 1],
  ] as const)(
    "a review of %s routes over it with no tools, or keeps the full path",
    async (_label, read, path, toolsOffered) => {
      const applicationId = randomUUID();
      const tools = toolPort([SUMMARISE], (p) =>
        succeeded(
          p,
          read
            ? {
                status: "DONE",
                says: "Read the application.",
                reading: {
                  v: 1,
                  subject: {
                    kind: "GATEQ_SUBMISSION",
                    gatewayId: randomUUID(),
                    applicationId,
                    reference: "ga_submitted",
                    submittedAt: "2026-10-14T13:12:00.000Z",
                    dossierSchemaVersion: "gateq-dossier.v1",
                  },
                  text: "Customers pay by the litre [truth=USER_CLAIM]",
                  sources: [],
                },
              }
            : { status: "NOT_DONE", says: "Not in your inbox." },
        ),
      );
      const { seam, request, logLines } = build({
        tools,
        script: [
          { kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) },
        ],
      });
      const bound = {
        ...request,
        turnKind: "QUESTION_TO_Q",
        questionKind: "ADVICE",
        research: Promise.resolve({
          mode: "EXPLICIT",
          announceSourceChange: false,
        }),
        plan: {
          ...request.plan,
          screen: {
            route: "OTHER" as const,
            manifest: {
              v: 2,
              seq: 1,
              focus: { kind: "GATEQ_APPLICATION", id: applicationId },
              inView: [],
              dialogs: [],
              controls: [],
              sections: [],
            },
          },
        },
      } as typeof request;
      await seam.answer(bound);
      const logged = logLines
        .map((line) => JSON.parse(line) as [Record<string, unknown>, string])
        .find(([, message]) => message === "q answer path");
      expect(logged?.[0]).toMatchObject({ path, tools: toolsOffered });
    },
  );
});

/**
 * Lane S 2026-10-15 (lane A): "put those three in a table" after an answer
 * is a re-render: no public-web tool is offered and none is run, even when
 * the turn's reading asked for research.
 */
describe("a re-render ask never reaches the public web", () => {
  const WEB: QOfferedTool = {
    ...GET_COMPANY,
    toolName: "public_web.search",
    definition: { ...GET_COMPANY.definition, name: "research_public_web" },
  };
  // C10 (owner 13 Nov; audit item 6): with a reading, the reader's verdict
  // (answersFromShown, from v54 fromShown) decides, whatever the words;
  // with no reading the words are the bounded fallback.
  it.each([
    ["put those three in a table", "READ_FROM_SHOWN", 1],
    ["can I have those as a grid, one line each", "READ_FROM_SHOWN", 1],
    ["put those three in a table", "READ_OTHERWISE", 2],
    ["put those three in a table", "NO_READING", 1],
    ["What are the risks with Northwind Ledger?", "READ_OTHERWISE", 2],
  ] as const)(
    "%s (%s) -> %s tools offered",
    async (said, reading, offeredCount) => {
      const tools = toolPort([WEB, GET_COMPANY], (p) => succeeded(p, {}));
      const { seam, request, messages, logLines } = build({
        tools,
        script: [
          { kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) },
        ],
      });
      const first = messages[0];
      if (first === undefined) throw new Error("fixture");
      messages.splice(
        0,
        1,
        { ...first, content: "Which three companies fit my mandate?" },
        {
          ...first,
          id: randomUUID() as QConversationMessage["id"],
          role: "Q",
          content: "Ledgerfold, Baridi and Maji Loop fit best.",
        },
        {
          ...first,
          id: randomUUID() as QConversationMessage["id"],
          content: said,
        },
      );
      await seam.answer({
        ...request,
        ...(reading === "NO_READING" ? {} : { turnKind: "QUESTION_TO_Q" }),
        ...(reading === "READ_FROM_SHOWN" ? { answersFromShown: true } : {}),
        research: Promise.resolve({
          mode: "EXPLICIT",
          announceSourceChange: false,
        }),
      });
      const path = logLines
        .map((line) => JSON.parse(line) as [Record<string, unknown>, string])
        .find(([, message]) => message === "q answer path");
      expect(path?.[0]).toMatchObject({ tools: offeredCount });
      if (offeredCount === 1) {
        expect(
          tools.executed.some((p) => p.name === "research_public_web"),
        ).toBe(false);
      }
    },
  );
});

describe("findings and cards written beside the answer (owner 2026-10-22)", () => {
  const finding = (statement: string) => ({
    type: "FACT",
    statement,
    truthClass: "USER_CLAIM",
    evidenceStatus: "SELF_REPORTED",
    confidence: "MODERATE",
    basis: ["F1"],
  });
  const findingBlocks = (completed: readonly unknown[]): string[] =>
    (
      (
        completed[0] as {
          message: {
            blocks?: { kind: string; finding?: { statement: string } }[];
          };
        }
      ).message.blocks ?? []
    )
      .filter((block) => block.kind === "FINDING")
      .map((block) => block.finding?.statement ?? "");

  it("is off unless switched on: one call writes both", async () => {
    const { seam, alpha, request } = build({
      script: [{ kind: "JSON", value: analystResult("Answer.") }],
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(1);
    const prompt = alpha.calls[0]?.request.messages
      .map((m) => m.content)
      .join("\n");
    expect(prompt).not.toContain("A second writer");
  });

  it("a second call writes the findings from the same messages, and they join the answer", async () => {
    const { seam, alpha, request, completed, live } = build({
      script: [
        {
          kind: "JSON",
          value: analystResult("Northwind declares a seed stage."),
        },
        {
          kind: "JSON",
          value: {
            ...analystResult("Seed stage."),
            findings: [finding("Northwind declares a seed stage.")],
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(2);
    const [answerCall, extrasCall] = alpha.calls.map((c) => c.request);
    const answerPrompt = answerCall?.messages.map((m) => m.content).join("\n");
    const extrasPrompt = extrasCall?.messages.map((m) => m.content).join("\n");
    expect(answerPrompt).toContain("A second writer");
    expect(answerPrompt).not.toContain("Another writer");
    expect(extrasPrompt).toContain("Another writer");
    expect(extrasPrompt).not.toContain("A second writer");
    // Everything else the two writers read is the same.
    expect(extrasCall?.messages.slice(0, -1)).toEqual(
      answerCall?.messages.filter(
        (m) => !m.content.includes("A second writer"),
      ),
    );
    expect(findingBlocks(completed)).toEqual([
      "Northwind declares a seed stage.",
    ]);
    // Shown as written, before the message.
    expect(live).toHaveLength(1);
    expect(live[0]?.before).toBe(0);
    // The extras' writer said one sentence nobody reads.
    expect(
      (completed[0] as { message: { text: string } }).message.text,
    ).not.toContain("Seed stage.");
    expect(seam.lastObservation()?.modelCalls).toBe(2);
  });

  // Production 2026-10-26 (run 186c0788): the extras' writer took 12.1 s
  // for 1,522 tokens beside a 4.9 s answer, the strict schema making it
  // write every field its note says to leave out.
  it("the extras' writer is asked only for its own fields; a reply of just those joins as before", async () => {
    const cards = {
      shape: "RESEARCH",
      title: "Northwind",
      cards: [
        {
          name: "Northwind",
          line: null,
          reasons: ["Declares a seed stage."],
          measures: [],
          view: null,
          said: null,
          citations: [],
        },
      ],
      followUps: [],
    };
    const { seam, alpha, request, completed } = build({
      script: [
        {
          kind: "JSON",
          value: analystResult("Northwind declares a seed stage."),
        },
        {
          // Only what the narrowed shape asks for: no recommendation, no
          // clarifyingQuestions, nothing else.
          kind: "JSON",
          value: {
            answer: "Seed stage.",
            responseShape: "CONCISE",
            insufficientEvidence: false,
            findings: [finding("Northwind declares a seed stage.")],
            answerCards: cards,
            comparisonCards: null,
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(2);
    const [answerCall, extrasCall] = alpha.calls.map((c) => c.request);
    const fieldsOf = (output: unknown): string[] => {
      const spec = output as {
        kind: string;
        jsonSchema?: { properties?: object; required?: string[] };
      };
      return Object.keys(spec.jsonSchema?.properties ?? {}).sort();
    };
    // The answer's shape is untouched; the extras' is its own fields only.
    expect(fieldsOf(answerCall?.output)).toContain("userStatements");
    expect(fieldsOf(extrasCall?.output)).toEqual([...EXTRAS_FIELDS].sort());
    expect(
      [
        ...((extrasCall?.output as { jsonSchema?: { required?: string[] } })
          .jsonSchema?.required ?? []),
      ].sort(),
    ).toEqual([...EXTRAS_FIELDS].sort());
    // The same findings and cards reach the message as a full reply's.
    expect(findingBlocks(completed)).toEqual([
      "Northwind declares a seed stage.",
    ]);
    const blocks =
      (
        completed[0] as {
          message: {
            blocks?: { kind: string; cards?: { name: string }[] }[];
          };
        }
      ).message.blocks ?? [];
    expect(
      blocks
        .find((block) => block.kind === "ANSWER_CARDS")
        ?.cards?.map((card) => card.name),
    ).toEqual(["Northwind"]);
    expect(
      (completed[0] as { message: { text: string } }).message.text,
    ).not.toContain("Seed stage.");
  });

  // Production 2026-10-26 (run 7b51d28d): the conversation writer's round
  // wrote 2,457 tokens, fields nobody reads among them.
  const fieldsOf = (output: unknown): string[] =>
    Object.keys(
      (output as { jsonSchema?: { properties?: object } }).jsonSchema
        ?.properties ?? {},
    ).sort();

  it("with extras beside it, the answer's writer is not asked for the findings, cards or the specialist's channels", async () => {
    const { seam, alpha, request } = build({
      script: [
        { kind: "JSON", value: analystResult("Northwind is close.") },
        {
          kind: "JSON",
          value: {
            answer: "Close.",
            responseShape: "CONCISE",
            insufficientEvidence: false,
            findings: [finding("Northwind declares a seed stage.")],
            answerCards: null,
            comparisonCards: null,
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const [answerCall, extrasCall] = alpha.calls.map((c) => c.request);
    const answerFields = fieldsOf(answerCall?.output);
    for (const gone of [
      "companyFindings",
      "coverage",
      "materialChanges",
      "findings",
      "answerCards",
      "comparisonCards",
    ]) {
      expect(answerFields).not.toContain(gone);
    }
    // What only it writes, and the person relies on, is still asked for.
    for (const kept of [
      "answer",
      "missingEvidence",
      "contradictions",
      "clarifyingQuestions",
      "userStatements",
      "profileUpdates",
      "actionTalk",
    ]) {
      expect(answerFields).toContain(kept);
    }
    expect(
      (
        answerCall?.output as { jsonSchema?: { required?: string[] } }
      ).jsonSchema?.required
        ?.slice()
        .sort(),
    ).toEqual(answerFields);
    // The extras' own shape is unchanged.
    expect(fieldsOf(extrasCall?.output)).toEqual([...EXTRAS_FIELDS].sort());
  });

  it("with no extras, the turn's findings come only from findings: the specialist's channels are not asked for", async () => {
    const { seam, alpha, request, completed } = build({
      script: [
        {
          kind: "JSON",
          value: {
            ...analystResult("Northwind declares a seed stage."),
            findings: [finding("Northwind declares a seed stage.")],
          },
        },
      ],
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(1);
    const answerFields = fieldsOf(alpha.calls[0]?.request.output);
    expect(answerFields).toContain("findings");
    expect(answerFields).toContain("answerCards");
    for (const gone of ["companyFindings", "coverage", "materialChanges"]) {
      expect(answerFields).not.toContain(gone);
    }
    expect(findingBlocks(completed)).toEqual([
      "Northwind declares a seed stage.",
    ]);
  });

  // Coordinator 2026-10-26 (run 42cecfd2): an email card's turn waited
  // 0.9 s past its answer for findings written beside the card. A card
  // prepared this turn is the substance; no second writer runs.
  it("writes no extras once a card is prepared", async () => {
    const CHAT: QOfferedTool = {
      ...GET_COMPANY,
      toolName: "relationship.chat.propose",
      classification: "SIDE_EFFECT",
      definition: { ...GET_COMPANY.definition, name: "propose_chat_message" },
    };
    const tools = toolPort([CHAT], (p) => ({
      ...succeeded(p, {
        status: "PREPARED",
        awaitingApprovalOf: "Message Savanna Seed Partners",
      }),
      toolName: "relationship.chat.propose",
    }));
    const { seam, alpha, request } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "m",
              name: "propose_chat_message",
              arguments: {
                counterpartName: "Savanna Seed Partners",
                body: "We'll share it once September is reconciled.",
              },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
        {
          kind: "JSON",
          value: {
            ...analystResult("Extras."),
            findings: [finding("Savanna Seed asked about margin.")],
          },
        },
      ],
      tools,
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => p.name)).toEqual(["propose_chat_message"]);
    // The tool round and the answer: no third, extras call.
    expect(alpha.calls).toHaveLength(2);
    expect(seam.lastObservation()?.modelCalls).toBe(2);
  });

  it("starts the extras as a tool turn's answering round begins, after the reads", async () => {
    const tools = toolPort([GET_COMPANY], (p) =>
      succeeded(p, { name: "Northwind" }),
    );
    const { seam, alpha, request, completed } = build({
      script: [
        call("c1"),
        { kind: "JSON", value: analystResult("Northwind is at seed.") },
        {
          kind: "JSON",
          value: {
            ...analystResult("Seed."),
            findings: [finding("Northwind is at seed.")],
          },
        },
      ],
      tools,
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(alpha.calls).toHaveLength(3);
    const extrasCall = alpha.calls[2]?.request;
    // It read the tool's result, and holds no tools.
    expect(extrasCall?.messages.some((m) => m.role === "TOOL")).toBe(true);
    expect(extrasCall?.tools).toHaveLength(0);
    // The tools-first note stays last for the answer's writer.
    expect(alpha.calls[0]?.request.messages.at(-1)?.content).toContain(
      "LOOK IT UP FIRST",
    );
    expect(findingBlocks(completed)).toEqual(["Northwind is at seed."]);
  });

  it("the extras' cards reach the message: the join never clears them (owner 2026-10-23)", async () => {
    const { seam, request, completed } = build({
      script: [
        {
          kind: "JSON",
          value: analystResult("Zino Aviation runs charter flights."),
        },
        {
          kind: "JSON",
          value: {
            ...analystResult("Charter."),
            answerCards: {
              shape: "RESEARCH",
              title: "Zino Aviation",
              cards: [
                {
                  name: "Zino Aviation",
                  line: null,
                  reasons: ["Runs charter flights."],
                  measures: [],
                  view: null,
                  said: null,
                  citations: [],
                },
              ],
              followUps: [],
            },
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    const blocks =
      (
        completed[0] as {
          message: {
            blocks?: { kind: string; cards?: { name: string }[] }[];
          };
        }
      ).message.blocks ?? [];
    const cards = blocks.find((block) => block.kind === "ANSWER_CARDS");
    expect(cards?.cards?.map((card) => card.name)).toEqual(["Zino Aviation"]);
  });

  it("an answer that asks a question back keeps no extras", async () => {
    const { seam, request, completed } = build({
      script: [
        {
          kind: "JSON",
          value: {
            ...analystResult("Which company do you mean?"),
            clarifyingQuestions: [
              { question: "Which company do you mean?", why: "Two match." },
            ],
          },
        },
        {
          kind: "JSON",
          value: {
            ...analystResult("Seed."),
            findings: [finding("Northwind declares a seed stage.")],
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(findingBlocks(completed)).toEqual([]);
  });

  it("leaves out a finding stating a number neither writer was given", async () => {
    const { seam, request, completed, logLines } = build({
      script: [
        { kind: "JSON", value: analystResult("Revenue grew 40% last year.") },
        {
          kind: "JSON",
          value: {
            ...analystResult("Growth."),
            findings: [
              finding("Revenue grew 40% last year."),
              finding("Revenue reached $7.3M."),
            ],
          },
        },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(findingBlocks(completed)).toEqual(["Revenue grew 40% last year."]);
    expect(logLines.join("\n")).toContain("neither writer was given");
  });

  it("a failed extras call still answers, and says so in the log", async () => {
    const { seam, request, completed, logLines } = build({
      script: [
        {
          kind: "JSON",
          value: analystResult("Northwind declares a seed stage."),
        },
        { kind: "FAIL", failureClass: "INVALID_REQUEST" },
      ],
      parallelExtras: true,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(findingBlocks(completed)).toEqual([]);
    expect(
      (completed[0] as { message: { text: string } }).message.text,
    ).toContain("Northwind declares a seed stage.");
    expect(logLines.join("\n")).toContain("the extras' call failed");
  });

  it("counts both writers' tokens and cost", async () => {
    const usage = {
      inputTokens: 1000,
      cachedInputTokens: 0,
      outputTokens: 100,
    };
    const { seam, request } = build({
      script: [
        { kind: "JSON", value: analystResult("Answer."), usage },
        {
          kind: "JSON",
          value: { ...analystResult("x"), findings: [finding("Answer.")] },
          usage,
        },
      ],
      parallelExtras: true,
    });
    await seam.answer(request);
    expect(seam.lastObservation()?.usage).toEqual({
      inputTokens: 2000,
      outputTokens: 200,
    });
  });
});

describe("a company's team reaches the answer as its page shows it (QA F-16)", () => {
  it("says the team before the description, and says plainly when none is recorded", () => {
    const fact = onScreenCompanyFact({
      canonicalName: "Silo Credit",
      relationToYou: "SHARED",
      primaryDescription: "x".repeat(3_000),
      team: [
        {
          name: "Amina Bello",
          businessTitle: "CEO",
          isFounder: true,
          shortBio: "Ran grain trading at a Kano co-op.",
        },
        {
          name: "Tunde Ade",
          businessTitle: null,
          isFounder: false,
          shortBio: null,
        },
      ],
    });
    expect(fact?.statement).toContain(
      "Team, as its page shows it (2): Amina Bello (CEO, founder): Ran grain trading at a Kano co-op.; Tunde Ade.",
    );
    expect(
      onScreenCompanyFact({ canonicalName: "Silo Credit", team: [] })
        ?.statement,
    ).toContain("No team members are recorded on its page.");
    // Not read for them: nothing said about a team at all.
    expect(
      onScreenCompanyFact({ canonicalName: "Silo Credit" })?.statement,
    ).not.toContain("Team");
  });
});

describe("an email their mailbox cannot send goes through the Capital Q conversation (QA F-32)", () => {
  const tool = (name: string, toolName: string): QOfferedTool => ({
    ...GET_COMPANY,
    toolName,
    classification: "SIDE_EFFECT",
    definition: { ...GET_COMPANY.definition, name },
  });
  const EMAIL = tool("propose_email", "relationship.email.propose");
  const CHAT = tool("propose_chat_message", "relationship.chat.propose");
  const BODY = "Hello Amara, thank you for asking. Best, Wanjiru";

  // F-106 (run 42b21b5f, 2026-10-25): eight reads before the email left no
  // room for the message prepared instead, and nothing was prepared.
  it("prepares the message instead even when the turn's reads used the budget", async () => {
    const READ = tool("get_company", "company.get");
    const tools = toolPort([READ, EMAIL, CHAT], (p) =>
      p.name === "propose_email"
        ? {
            ...succeeded(p, {
              status: "MAILBOX_NOT_CONNECTED",
              awaitingApprovalOf: "Connect Gmail in Settings first.",
            }),
            toolName: "relationship.email.propose",
          }
        : p.name === "propose_chat_message"
          ? {
              ...succeeded(p, {
                status: "PREPARED",
                awaitingApprovalOf: "Message Savanna Seed Partners",
              }),
              toolName: "relationship.chat.propose",
            }
          : { ...succeeded(p, { ok: true }), toolName: "company.get" },
    );
    const reads = Array.from({ length: 8 }, (_, at) => ({
      callId: `r${String(at)}`,
      name: "get_company",
      arguments: { companyId: `c${String(at)}` },
    }));
    const { seam, request } = build({
      said: "Draft a short update email to Savanna Seed Partners about our latest traction",
      script: [
        { kind: "TOOL_CALLS", calls: reads },
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "e",
              name: "propose_email",
              arguments: {
                counterpartName: "Savanna Seed Partners",
                subject: "Traction update",
                body: BODY,
              },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    await seam.answer(request);
    expect(tools.executed.map((p) => p.name).slice(-2)).toEqual([
      "propose_email",
      "propose_chat_message",
    ]);
  });

  // Guard F-106 (production a3f2a0f81): no email address for them on the
  // relationship. The same words go as a Capital Q message, and the model
  // is told plainly why, never a silent failure.
  it("prepares the message when there is no address for them, and says so", async () => {
    const tools = toolPort([EMAIL, CHAT], (p) =>
      p.name === "propose_email"
        ? {
            ...succeeded(p, {
              status: "NO_RECIPIENT",
              awaitingApprovalOf:
                "I don't have an email address for Savanna Seed Partners.",
            }),
            toolName: "relationship.email.propose",
          }
        : {
            ...succeeded(p, {
              status: "PREPARED",
              awaitingApprovalOf: "Message Savanna Seed Partners",
            }),
            toolName: "relationship.chat.propose",
          },
    );
    const { seam, alpha, request } = build({
      said: "Draft a short update email to Savanna Seed Partners about our latest traction",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "e",
              name: "propose_email",
              arguments: {
                counterpartName: "Savanna Seed Partners",
                subject: "Traction update",
                body: BODY,
              },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    await seam.answer(request);
    expect(tools.executed.map((p) => p.name)).toEqual([
      "propose_email",
      "propose_chat_message",
    ]);
    const second = JSON.stringify(alpha.calls[1]?.request.messages ?? []);
    expect(second).toContain("no email address for them on this relationship");
    expect(second).not.toContain("Their mailbox is not connected");
  });

  it("prepares the same words as a Capital Q message, and tells the model not to send them to Gmail", async () => {
    const tools = toolPort([EMAIL, CHAT], (p) =>
      p.name === "propose_email"
        ? {
            ...succeeded(p, {
              status: "MAILBOX_NOT_CONNECTED",
              awaitingApprovalOf:
                "Connect Gmail in Settings, then I can prepare this email for you to approve.",
            }),
            toolName: "relationship.email.propose",
          }
        : {
            ...succeeded(p, {
              status: "PREPARED",
              awaitingApprovalOf: "Send a message to Savanna Seed Partners",
            }),
            toolName: "relationship.chat.propose",
          },
    );
    const { seam, alpha, request } = build({
      said: "Send it to them.",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "e",
              name: "propose_email",
              arguments: {
                counterpartName: "Savanna Seed Partners",
                subject: "Kiosk economics",
                body: BODY,
              },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => [p.name, p.arguments])).toEqual([
      [
        "propose_email",
        {
          counterpartName: "Savanna Seed Partners",
          subject: "Kiosk economics",
          body: BODY,
        },
      ],
      [
        "propose_chat_message",
        { counterpartName: "Savanna Seed Partners", body: BODY },
      ],
    ]);
    const second = JSON.stringify(alpha.calls[1]?.request.messages ?? []);
    expect(second).toContain("prepared the same words as a message");
    expect(second).toContain("Do not tell them to connect Gmail");
  });

  it("leaves a prepared email alone, and a reply to an inbound email", () => {
    const prepared = succeeded(
      { callId: "e", name: "propose_email", arguments: {} },
      { status: "PREPARED", awaitingApprovalOf: "Email them" },
    );
    expect(
      chatInsteadOf(
        { name: "propose_email", arguments: { companyId: "c", body: "Hi" } },
        prepared,
      ),
    ).toBeNull();
    const noMailbox = succeeded(
      { callId: "e", name: "propose_email", arguments: {} },
      { status: "MAILBOX_NOT_CONNECTED", awaitingApprovalOf: "Connect Gmail" },
    );
    expect(
      chatInsteadOf(
        {
          name: "propose_email",
          arguments: { inboundEmailId: "i", body: "Hi" },
        },
        noMailbox,
      ),
    ).toBeNull();
    expect(
      chatInsteadOf(
        { name: "propose_email", arguments: { companyId: "c", body: " Hi " } },
        noMailbox,
      ),
    ).toEqual({ companyId: "c", body: "Hi" });
  });
});

describe("no Q Card yet: one is prepared right there for approval (QA F-34)", () => {
  const tool = (name: string, toolName: string): QOfferedTool => ({
    ...GET_COMPANY,
    toolName,
    definition: { ...GET_COMPANY.definition, name },
  });
  const READ = tool("get_q_card", "q_card.get");
  const CLAIM = {
    ...tool("claim_q_card_handle", "app.q_card.handle.claim"),
    classification: "SIDE_EFFECT" as const,
  };

  it("prepares the claim with the suggested handle and tells the model not to ask what to take on", async () => {
    const tools = toolPort([READ, CLAIM], (p) =>
      p.name === "get_q_card"
        ? {
            ...succeeded(p, {
              status: "NOT_MADE",
              handle: null,
              publicUrl: null,
              findableBySearchEngines: null,
              updatedAt: null,
              suggestedHandle: "maji-loop",
            }),
            toolName: "q_card.get",
          }
        : {
            ...succeeded(p, { status: "PREPARED", says: "Claim @maji-loop" }),
            toolName: "app.q_card.handle.claim",
            classification: "SIDE_EFFECT" as const,
          },
    );
    const { seam, alpha, request } = build({
      said: "Show my Q Card.",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "q",
              name: "get_q_card",
              arguments: { subject: "COMPANY" },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => [p.name, p.arguments])).toEqual([
      ["get_q_card", { subject: "COMPANY" }],
      ["claim_q_card_handle", { subject: "COMPANY", handle: "maji-loop" }],
    ]);
    const second = JSON.stringify(alpha.calls[1]?.request.messages ?? []);
    expect(second).toContain(
      "prepared one for their approval with the handle @maji-loop",
    );
    expect(second).toContain("Do not ask what to take on");
  });

  // Batch 9 (founder.maji-loop, run b2c09f50): "Show me my Q Card and the
  // share link" was answered "Understood." -- the model's words were all
  // approval talk and went. Unclaimed: say so, with the would-be address.
  const notMade = {
    status: "NOT_MADE",
    handle: null,
    publicUrl: null,
    findableBySearchEngines: null,
    updatedAt: null,
    suggestedHandle: "maji-loop",
    suggestedUrl: "https://capitalq.example/@maji-loop",
  };
  it("says there is no card yet, with the address it would have, never just 'Understood.'", async () => {
    const tools = toolPort([READ, CLAIM], (p) =>
      p.name === "get_q_card"
        ? { ...succeeded(p, notMade), toolName: "q_card.get" }
        : {
            ...succeeded(p, { status: "PREPARED", says: "Claim @maji-loop" }),
            toolName: "app.q_card.handle.claim",
            classification: "SIDE_EFFECT" as const,
          },
    );
    const { seam, messages, request } = build({
      said: "Show me my Q Card and the share link.",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "q",
              name: "get_q_card",
              arguments: { subject: "COMPANY" },
            },
          ],
        },
        {
          kind: "JSON",
          value: analystResult(
            "I've prepared a Q Card claim for @maji-loop. It's waiting for your approval.",
          ),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(messages.at(-1)?.content).toBe(
      "You don't have a Q Card yet, so there is no link to share. Claiming @maji-loop makes it at https://capitalq.example/@maji-loop: approve the claim on the card, or ask for another handle.",
    );
  });

  // Guard run 1 (2026-10-25, run 88075f4a): the model never read the card
  // and asked "Want me to claim @maji-loop?". Code reads it, prepares the
  // claim, and the answer says how it stands.
  it("reads their own card when asked about it, though the model did not", async () => {
    const tools = toolPort([READ, CLAIM], (p) =>
      p.name === "get_q_card"
        ? { ...succeeded(p, notMade), toolName: "q_card.get" }
        : {
            ...succeeded(p, { status: "PREPARED", says: "Claim @maji-loop" }),
            toolName: "app.q_card.handle.claim",
            classification: "SIDE_EFFECT" as const,
          },
    );
    const { seam, messages, request } = build({
      said: "Show me my Q Card and the share link.",
      script: [
        {
          kind: "JSON",
          value: analystResult(
            "I don't have the saved share link yet. Want me to claim @maji-loop for the card?",
          ),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => [p.name, p.arguments])).toEqual([
      ["get_q_card", { subject: "COMPANY" }],
      ["claim_q_card_handle", { subject: "COMPANY", handle: "maji-loop" }],
    ]);
    expect(messages.at(-1)?.content).toBe(
      "You don't have a Q Card yet, so there is no link to share. Claiming @maji-loop makes it at https://capitalq.example/@maji-loop: approve the claim on the card, or ask for another handle.",
    );
  });

  it("gives a saved card's whole link when the words left it out (F-85)", async () => {
    const tools = toolPort([READ], (p) => ({
      ...succeeded(p, {
        status: "SAVED",
        handle: "maji-loop",
        publicUrl: "https://capitalq.example/@maji-loop",
        findableBySearchEngines: false,
        updatedAt: "2026-10-24T07:51:00.000Z",
      }),
      toolName: "q_card.get",
    }));
    const { seam, messages, request } = build({
      said: "Show me my Q Card and the share link.",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "q",
              name: "get_q_card",
              arguments: { subject: "COMPANY" },
            },
          ],
        },
        {
          kind: "JSON",
          value: analystResult("Your Q Card is saved under @maji-loop."),
        },
      ],
      tools,
    });
    expect((await seam.answer(request)).kind).toBe("ANSWERED");
    expect(messages.at(-1)?.content).toBe(
      "Your Q Card is saved under @maji-loop.\n\nShare this link: https://capitalq.example/@maji-loop",
    );
  });

  it("offers nothing for a card already made", () => {
    const saved = succeeded(
      { callId: "q", name: "get_q_card", arguments: {} },
      { status: "SAVED", handle: "maji-loop" },
    );
    expect(
      qCardOfferOf(
        { name: "get_q_card", arguments: { subject: "COMPANY" } },
        saved,
      ),
    ).toBeNull();
  });
});

/**
 * Efficiency pass (coordinator 2026-10-25, run 42b21b5f): eight reads before
 * one draft, with relationship.own.list read twice and "Draft" searched as
 * a company. Tool executions per turn, measured.
 */
describe("a turn makes each read once", () => {
  it("answers the same read again from this turn's own read", async () => {
    // Their own relationships: never kept across turns (they change by
    // their own approvals). Live, code read them before the turn's offer
    // was noted, so that first read was not known as a read and the
    // model's own call 17 s later ran again. Offered here as not yet known
    // to be a read; the outcome says READ_ONLY, as the real tool does.
    const OWN: QOfferedTool = {
      ...GET_COMPANY,
      classification: "ANALYTICAL",
      toolName: "relationship.own.list",
      definition: { ...GET_COMPANY.definition, name: "list_my_relationships" },
    };
    const tools = toolPort([OWN], (p) => ({
      ...succeeded(p, { relationships: [] }),
      toolName: "relationship.own.list",
    }));
    const read = (callId: string) => ({
      kind: "TOOL_CALLS" as const,
      calls: [{ callId, name: "list_my_relationships", arguments: {} }],
    });
    const { seam, request } = build({
      // Code reads their standing ahead of the model; the model asks again.
      script: [read("a"), { kind: "JSON", value: analystResult("ok") }],
      tools,
    });
    await seam.answer(request);
    // Before: 2 executions of the same read (code's, then the model's);
    // now 1.
    expect(tools.executed.map((p) => p.name)).toEqual([
      "list_my_relationships",
    ]);
  });

  it("never searches a request's opening verb as a company", () => {
    expect(
      companyNameCandidates(
        "Draft a short update email to Savanna Seed Partners about our latest traction",
      ),
    ).toEqual(["Savanna Seed Partners"]);
    expect(
      companyNameCandidates("Write me a plan. Send our deck to Mizan"),
    ).toEqual(["Mizan"]);
    // A name that opens a sentence is still a name.
    expect(companyNameCandidates("Ledgerfold is raising?")).toEqual([
      "Ledgerfold",
    ]);
  });

  it("XLSX-002: a sentence's capitalised first word is a name only when the reader heard it", () => {
    const ask =
      "My partner wants to go through where we are with every company in our pipeline before Thursday.";
    // Before the reading (a warmed read): "My" is never searched.
    expect(companyNameCandidates(ask, 2, heardNames({}))).toEqual([]);
    // The reader heard no company: still nothing.
    expect(
      companyNameCandidates(ask, 2, heardNames({ namedOther: null })),
    ).toEqual([]);
    // The reader heard Ledgerfold named: the opening word is a name.
    expect(
      companyNameCandidates(
        "Ledgerfold is raising?",
        2,
        heardNames({ namedOther: { name: "Ledgerfold" } }),
      ),
    ).toEqual(["Ledgerfold"]);
    // A name inside the sentence needs no reader to be a candidate.
    expect(
      companyNameCandidates("Tell me about Baridi", 2, heardNames({})),
    ).toEqual(["Baridi"]);
    // A comparison's names, heard by the reader, count too.
    expect(
      companyNameCandidates(
        "Mizan or MedTrail?",
        4,
        heardNames({ compare: { names: ["Mizan", "MedTrail"] } }),
      ),
    ).toEqual(["Mizan", "MedTrail"]);
  });

  it("XLSX-002: a document tool's receipt, and one offer after it", () => {
    const document = {
      artifactId: "00000000-0000-4000-8000-00000000a113",
      type: "SPREADSHEET",
      status: "READY",
      title: "Pipeline",
      currentVersion: 1,
    };
    expect(
      documentReceiptOf("make_spreadsheet", {
        status: "DOCUMENT_UPDATED",
        document,
        says: "I've made it.",
      }),
    ).toBe("I've made it.");
    expect(
      documentReceiptOf("make_spreadsheet", {
        status: "NOTHING_TO_PUT_IN_IT",
        says: "Nothing to put in it.",
      }),
    ).toBe("Nothing to put in it.");
    // Another tool's failure is not a document receipt.
    expect(
      documentReceiptOf("search_companies", { status: "FAILED", says: "x" }),
    ).toBeNull();
    expect(
      documentReceiptOf("revise_my_document", {
        status: "DOCUMENT_UPDATED",
        document,
      }),
    ).toBeNull();
    expect(atMostOneOffer("Done. Want A? Or B?")).toBe("Done. Or B?");
    expect(atMostOneOffer("Want a tab of criteria?")).toBe(
      "Want a tab of criteria?",
    );
  });
});

/**
 * Guard run on 2632e2cb9 (runs 5728c8df, 0ce9c2bc): the tool that does what
 * was asked loads on demand, so it was not offered when it was needed --
 * "add Ghana to my mandate" was refused by change_my_mandate (geographies
 * are propose_profile_answer_change's), and the message prepared instead of
 * an email went nowhere because propose_chat_message was not offered.
 */
describe("the tool that does it is loaded when it is needed", () => {
  const offeredTool = (
    name: string,
    toolName: string,
    classification: QOfferedTool["classification"],
  ): QOfferedTool => ({
    toolName,
    toolVersion: 1,
    classification,
    definition: {
      name,
      description: name,
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  });
  const CHANGE = offeredTool(
    "change_my_mandate",
    "app.investor.mandate.change",
    "SIDE_EFFECT",
  );
  const ANSWER = offeredTool(
    "propose_profile_answer_change",
    "onboarding.answer.revise.propose",
    "SIDE_EFFECT",
  );
  const EMAIL = offeredTool(
    "propose_email",
    "relationship.email.propose",
    "SIDE_EFFECT",
  );
  const CHAT = offeredTool(
    "propose_chat_message",
    "relationship.chat.propose",
    "SIDE_EFFECT",
  );
  const port = (
    offer: readonly QOfferedTool[],
    available: readonly QOfferedTool[],
    answer: (proposal: QToolProposal) => QToolCallOutcome,
  ) => {
    const executed: { name: string; focusTools: readonly string[] }[] = [];
    const tools: QToolPort = {
      offer: () => Promise.resolve(offer),
      available: () => Promise.resolve(available),
      execute: (proposal, context) => {
        executed.push({
          name: proposal.name,
          focusTools: context.focus?.tools ?? [],
        });
        return Promise.resolve(answer(proposal));
      },
    };
    return { tools, executed };
  };

  it("F-93: a refusal naming the right tool loads it, and the model uses it", async () => {
    const { tools, executed } = port(
      [GET_COMPANY, CHANGE],
      [GET_COMPANY, CHANGE, ANSWER],
      (p) =>
        p.name === "change_my_mandate"
          ? {
              callId: p.callId,
              toolName: "app.investor.mandate.change",
              toolVersion: 1,
              classification: "SIDE_EFFECT",
              status: "DENIED",
              failureCode: "NOT_THIS_ACTION",
              sensitivity: null,
              result: {
                ok: false,
                error: {
                  code: "NOT_THIS_ACTION",
                  safeMessage:
                    "Geographies are changed with propose_profile_answer_change.",
                },
              },
              latencyMs: 1,
            }
          : {
              ...succeeded(p, { status: "PREPARED" }),
              toolName: "onboarding.answer.revise.propose",
              classification: "SIDE_EFFECT",
            },
    );
    const { seam, alpha, request } = build({
      said: "Add Ghana to my mandate's geographies",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "c", name: "change_my_mandate", arguments: {} }],
        },
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "a",
              name: "propose_profile_answer_change",
              arguments: {},
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      turnKind: "TOOL_REQUEST",
      askedAction: "change_my_mandate",
    });
    expect(alpha.calls[1]?.request.tools.map((t) => t.name)).toContain(
      "propose_profile_answer_change",
    );
    expect(executed.map((e) => e.name)).toEqual([
      "change_my_mandate",
      "propose_profile_answer_change",
    ]);
    expect(executed[1]?.focusTools).toContain("propose_profile_answer_change");
  });

  it("F-106: the message instead of an email is prepared though it was not offered", async () => {
    const BODY = "Hi Savanna team, an update on our traction.";
    const { tools, executed } = port(
      [GET_COMPANY, EMAIL],
      [GET_COMPANY, EMAIL, CHAT],
      (p) =>
        p.name === "propose_email"
          ? {
              ...succeeded(p, {
                status: "MAILBOX_NOT_CONNECTED",
                awaitingApprovalOf: "Connect Gmail first.",
              }),
              toolName: "relationship.email.propose",
              classification: "SIDE_EFFECT",
            }
          : {
              ...succeeded(p, {
                status: "PREPARED",
                awaitingApprovalOf: "Message Savanna Seed Partners",
              }),
              toolName: "relationship.chat.propose",
              classification: "SIDE_EFFECT",
            },
    );
    const { seam, request } = build({
      said: "Draft a short update email to Savanna Seed Partners about our latest traction",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "e",
              name: "propose_email",
              arguments: {
                counterpartName: "Savanna Seed Partners",
                subject: "Update",
                body: BODY,
              },
            },
          ],
        },
        { kind: "JSON", value: analystResult("prepared") },
      ],
      tools,
    });
    await seam.answer(request);
    expect(executed.map((e) => e.name)).toEqual([
      "propose_email",
      "propose_chat_message",
    ]);
    expect(executed[1]?.focusTools).toContain("propose_chat_message");
  });
});

describe("Q intelligence step 8: the agentic loop and the promise check", () => {
  const PREPARE_DOCUMENT_OFFERED: QOfferedTool = {
    toolName: "document.prepare",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "prepare_document",
      description: "Prepares a document and files it as their own.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: "PREPARING_DOCUMENT",
  };
  const prepared = (proposal: QToolProposal): QToolCallOutcome => ({
    callId: proposal.callId,
    toolName: "document.prepare",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    status: "SUCCEEDED",
    failureCode: null,
    sensitivity: "CONFIDENTIAL",
    result: { ok: true, data: { status: "PREPARED" } },
    latencyMs: 2,
  });
  const PROMISED =
    "I've prepared your investment brief on Northwind. It covers the market and the team.";

  it("the known case: a document promised with no tool call is rewritten to an honest offer", async () => {
    const tools = toolPort([GET_COMPANY, PREPARE_DOCUMENT_OFFERED], (p) =>
      succeeded(p, {}),
    );
    const { seam, request, messages, logLines } = build({
      script: [{ kind: "JSON", value: analystResult(PROMISED) }],
      tools,
      said: "Make me a one-pager on Northwind.",
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed).toHaveLength(0);
    const said = messages.at(-1)?.content ?? "";
    expect(said).not.toContain("I've prepared");
    expect(said).toContain("I haven't prepared that yet.");
    expect(said).toContain("It covers the market and the team.");
    expect(
      logLines.some((line) =>
        line.includes("unbacked action claims rewritten in a Q answer"),
      ),
    ).toBe(true);
  });

  it("the known case: with the tool's successful result in this run, the sentence is kept", async () => {
    const tools = toolPort([GET_COMPANY, PREPARE_DOCUMENT_OFFERED], (p) =>
      p.name === "prepare_document" ? prepared(p) : succeeded(p, {}),
    );
    const { seam, request, messages, logLines } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "doc", name: "prepare_document", arguments: {} }],
        },
        { kind: "JSON", value: analystResult(PROMISED) },
      ],
      tools,
      said: "Make me a one-pager on Northwind.",
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed.map((p) => p.name)).toEqual(["prepare_document"]);
    expect(messages.at(-1)?.content ?? "").toContain(
      "I've prepared your investment brief on Northwind.",
    );
    expect(
      logLines.some((line) => line.includes("unbacked action claims")),
    ).toBe(false);
  });

  it("a read never backs an action claim", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, request, messages } = build({
      script: [
        call("read"),
        {
          kind: "JSON",
          value: analystResult("I've sent the update to Priya."),
        },
      ],
      tools,
    });
    await seam.answer(request);
    expect(messages.at(-1)?.content ?? "").not.toContain("I've sent");
  });

  const chained = (count: number) =>
    Array.from({ length: count }, (_v, i) =>
      call(`deep${String(i)}`, { companyId: `deep-${String(i)}` }),
    );

  it("a turn read as analysis chains up to the deep round budget", async () => {
    const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
    const { seam, alpha, request } = build({
      script: [
        ...chained(Q_DEEP_TOOL_LOOP_MAX_ROUNDS),
        { kind: "JSON", value: analystResult("deep") },
      ],
      tools,
    });
    const outcome = await seam.answer({ ...request, answerKind: "ANALYSIS" });
    expect(outcome.kind).toBe("ANSWERED");
    expect(tools.executed).toHaveLength(Q_DEEP_TOOL_LOOP_MAX_ROUNDS);
    expect(alpha.calls).toHaveLength(Q_DEEP_TOOL_LOOP_MAX_ROUNDS + 1);
    // Same tools in every round: more rounds never means more tools.
    for (const sent of alpha.calls.slice(0, -1)) {
      expect(sent.request.tools.map((tool) => tool.name)).toEqual([
        "get_company",
      ]);
    }
    expect(alpha.calls.at(-1)?.request.tools).toEqual([]);
  });

  it.each([undefined, "LOOKUP", "FOLLOW_UP", "CHAT"] as const)(
    "a %s turn keeps the standard rounds",
    async (answerKind) => {
      const tools = toolPort([GET_COMPANY], (p) => succeeded(p, {}));
      const { seam, alpha, request } = build({
        script: [
          ...chained(Q_TOOL_LOOP_MAX_ROUNDS),
          { kind: "JSON", value: analystResult("standard") },
        ],
        tools,
      });
      const outcome = await seam.answer({
        ...request,
        ...(answerKind === undefined ? {} : { answerKind }),
      });
      expect(outcome.kind).toBe("ANSWERED");
      expect(tools.executed).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS);
      expect(alpha.calls).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS + 1);
      // The round after the standard two holds no tools: no deep loop.
      expect(alpha.calls.at(-1)?.request.tools).toEqual([]);
    },
  );

  it("a deep turn starts no extra round once its time budget is spent", async () => {
    let shift = 0;
    // Each executed call moves the clock past the deep budget.
    const tools = toolPort([GET_COMPANY], (p) => {
      shift += Q_DEEP_TOOL_LOOP_BUDGET_MS;
      return succeeded(p, {});
    });
    const { seam, alpha, request } = build({
      script: [
        ...chained(Q_TOOL_LOOP_MAX_ROUNDS),
        { kind: "JSON", value: analystResult("timed") },
      ],
      tools,
    });
    const real = Date.now.bind(Date);
    const clock = vi
      .spyOn(Date, "now")
      .mockImplementation(() => real() + shift);
    try {
      const outcome = await seam.answer({ ...request, answerKind: "ANALYSIS" });
      expect(outcome.kind).toBe("ANSWERED");
    } finally {
      clock.mockRestore();
    }
    expect(tools.executed).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS);
    expect(alpha.calls).toHaveLength(Q_TOOL_LOOP_MAX_ROUNDS + 1);
    expect(alpha.calls.at(-1)?.request.tools).toEqual([]);
  });
});

/**
 * Step 11 (A2): the warmed prepare searches the documents before the turn
 * is read; the reading's ledger focus (step 5) and compound parts reach
 * retrieval on the turn's own request, so the search is asked again with
 * them and the refined facts are the ones the model answers from.
 */
describe("step 11: retrieval refined by the reading after a warmed prepare", () => {
  const contextOf = () => {
    const asked: QAnswerRequest[] = [];
    const context: QAuthorisedContextPort = {
      assemble: (request) => {
        asked.push(request);
        const focused = request.retrievalFocus !== undefined;
        return Promise.resolve({
          facts: [
            {
              scope: "COMPANY_DOCUMENTS",
              statement: focused
                ? "Refined passage: Silo Credit burn is $120k a month."
                : "Unbound passage: the words alone.",
              truthClass: "USER_CLAIM",
              evidenceStatus: "DOCUMENT_SUPPORTED",
              source: "Deck",
            },
          ],
          subjectDescription: focused ? "refined" : "unbound",
        });
      },
    };
    return { asked, context };
  };
  const focus = {
    ledger: { entities: [], lists: [] },
    boundRefs: ["E1"],
  } as unknown as NonNullable<QAnswerRequest["retrievalFocus"]>;

  it("asks again with the reading's focus and answers from the refined facts", async () => {
    const { asked, context } = contextOf();
    const { seam, request, logLines, alpha } = build({
      context,
      script: [{ kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) }],
    });
    if (!seam.warm) throw new Error("Warm seam missing");
    seam.warm(request);
    await seam.answer({ ...request, retrievalFocus: focus });
    expect(asked).toHaveLength(2);
    expect(asked[0]?.retrievalFocus).toBeUndefined();
    expect(asked[1]?.retrievalFocus).toEqual(focus);
    const prompt = JSON.stringify(alpha.calls.map((c) => c.request));
    expect(prompt).toContain("Refined passage");
    expect(prompt).not.toContain("Unbound passage");
    const produced = logLines
      .map((line) => JSON.parse(line) as [Record<string, unknown>, string])
      .find(([, message]) => message === "q answer produced")?.[0];
    expect(produced?.["retrievalRefineMs"]).toEqual(expect.any(Number));
    expect(produced?.["checks"]).toMatchObject({
      claimCheckAnswer: { runs: 1 },
      promiseCheckAnswer: { runs: 1 },
    });
  });

  it("asks once when the turn was not warmed, or the reading adds nothing", async () => {
    for (const warm of [false, true]) {
      const { asked, context } = contextOf();
      const { seam, request } = build({
        context,
        script: [
          { kind: "TEXT", text: JSON.stringify(analystResult("Noted.")) },
        ],
      });
      if (warm) seam.warm?.(request);
      await seam.answer(warm ? request : { ...request, retrievalFocus: focus });
      expect(asked).toHaveLength(1);
    }
  });
});

/**
 * Batch 19 (owner live 9 Nov, savanna-seed: "tell me about clinicrest",
 * then "change my cheque range to 50k to 3m"): Q said "The card shows the
 * details once it's saved" and a "Company · 1" chip showed Clinicrest.
 */
describe("batch 19: a prepared change to their own mandate says what it changes, with no other subject's card", () => {
  const CLINICREST = "0c000000-0000-4000-8000-0000000000c1";
  const SAYS =
    "Update your mandate: Cheque: USD from 250,000, up to 1,000,000 → USD from 50,000, up to 3,000,000. It's on the card for your approval; nothing changes until you approve it.";
  const CHANGE: QOfferedTool = {
    toolName: "app.investor.mandate.change",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "change_my_mandate",
      description: "Prepares a change to their own mandate.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };

  it("the emptied answer is the change's own line, and the conversation's company gets no card", async () => {
    const tools = toolPort([CHANGE], (p) => ({
      ...succeeded(p, {
        status: "PREPARED",
        summary: "Update your mandate",
        says: SAYS,
        ownRecord: true,
      }),
      toolName: "app.investor.mandate.change",
      classification: "SIDE_EFFECT",
    }));
    const { seam, request, completed } = build({
      said: "change my cheque range to 50k to 3m",
      investor: true,
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "m",
              name: "change_my_mandate",
              arguments: {
                chequeRange: { currency: "USD", min: "50000", max: "3000000" },
              },
            },
          ],
        },
        {
          kind: "JSON",
          value: analystResult(
            "I've proposed that for your approval; it's waiting for your approval.",
          ),
        },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      turnKind: "TOOL_REQUEST",
      subjects: [{ kind: "COMPANY", companyId: CLINICREST }],
    });
    const said = JSON.stringify(completed);
    expect(said).not.toContain("once it's saved");
    expect(said).toContain(
      "USD from 250,000, up to 1,000,000 → USD from 50,000",
    );
    expect(said).not.toContain("COMPANY_REFERENCE");
  });
});

/**
 * C3 (acceptance 13 Nov 2026): Q's offers are durable and executable. The
 * offer the answer closes with is bound to a tool this run holds, or it is
 * not said; a yes to an offer code never recorded acts on nothing.
 */
describe("C3: an offer is a record a yes binds to", () => {
  const FOLLOW_UP_OFFERED: QOfferedTool = {
    toolName: "message.follow_up.prepare",
    toolVersion: 1,
    classification: "PREPARE",
    definition: {
      name: "draft_follow_up",
      description: "Drafts a follow-up to a counterpart, for their approval.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const OFFER_LINE = "Want me to draft a follow-up to Savanna?";
  const withOffer = (action: string) =>
    JSON.stringify({
      ...analystResult(`Savanna replied last week. ${OFFER_LINE}`),
      offer: {
        said: OFFER_LINE,
        action,
        request: "Draft a follow-up note to Savanna Seed about the call.",
      },
    });
  const prepared = (proposal: QToolProposal): QToolCallOutcome => ({
    ...succeeded(proposal, { status: "PREPARED" }),
    toolName: "message.follow_up.prepare",
    classification: "PREPARE",
  });
  const saidOf = (completed: unknown[]): string =>
    (completed.at(-1) as { message: { text: string } }).message.text;

  it("an offer bound to a tool of this run is recorded with the answer and said", async () => {
    const tools = toolPort([FOLLOW_UP_OFFERED], prepared);
    const { seam, request, completed } = build({
      script: [{ kind: "TEXT", text: withOffer("draft_follow_up") }],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: {
        action: "draft_follow_up",
        request: "Draft a follow-up note to Savanna Seed about the call.",
        said: OFFER_LINE,
      },
    });
    expect(saidOf(completed)).toContain(OFFER_LINE);
    // Recording an offer executes nothing.
    expect(tools.executed).toEqual([]);
  });

  it("an offer of something no tool of this run does is never made: not said, not recorded", async () => {
    const tools = toolPort([FOLLOW_UP_OFFERED], prepared);
    const { seam, request, completed, logLines } = build({
      script: [{ kind: "TEXT", text: withOffer("schedule_call") }],
      tools,
    });
    const outcome = await seam.answer(request);
    expect(outcome.kind).toBe("ANSWERED");
    expect(outcome.kind === "ANSWERED" ? outcome.offer : null).toBeUndefined();
    expect(saidOf(completed)).not.toContain(OFFER_LINE);
    expect(saidOf(completed)).toContain("Savanna replied last week.");
    expect(logLines.join("\n")).toContain(
      "an offer no tool of this run can carry out was not said",
    );
  });

  it("a yes to the recorded offer: the answer is told exactly what was offered and with which tool", async () => {
    const tools = toolPort([FOLLOW_UP_OFFERED], prepared);
    const { seam, request, alpha } = build({
      said: "go for it",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "f1", name: "draft_follow_up", arguments: {} }],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("It's ready for you to check.")),
        },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      askedAction: "draft_follow_up",
      offerTaken: {
        action: "draft_follow_up",
        request: "Draft a follow-up note to Savanna Seed about the call.",
        said: OFFER_LINE,
      },
    });
    const prompt = JSON.stringify(alpha.calls[0]);
    expect(prompt).toContain(
      "THEY SAID YES TO THE OFFER YOUR LAST ANSWER MADE",
    );
    expect(prompt).toContain(
      "Draft a follow-up note to Savanna Seed about the call.",
    );
    expect(prompt).toContain("with draft_follow_up");
    // The tool ran through the port (its own authorize and approval rules):
    // a PREPARE tool prepares; nothing is executed past it here.
    expect(tools.executed.map((p) => p.name)).toEqual(["draft_follow_up"]);
  });

  it("a yes to an offer code never recorded acts on nothing: the acting tool is refused and the answer told why", async () => {
    const tools = toolPort([FOLLOW_UP_OFFERED], prepared);
    const { seam, request, alpha } = build({
      said: "yes",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "f1", name: "draft_follow_up", arguments: {} }],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult(
              "I didn't keep exactly what I offered. What would you like me to do?",
            ),
          ),
        },
      ],
      tools,
    });
    expect(
      (await seam.answer({ ...request, offerTakenUnrecorded: true })).kind,
    ).toBe("ANSWERED");
    expect(tools.executed).toEqual([]);
    const conversation = JSON.stringify(alpha.calls);
    expect(conversation).toContain("AN OFFER CAPITAL Q HAS NO RECORD OF");
    expect(conversation).toContain("that offer was not recorded");
  });

  it("live 28635630: on a yes, an acting tool other than the bound one is refused; the bound one runs", async () => {
    const OTHER_OFFERED: QOfferedTool = {
      ...FOLLOW_UP_OFFERED,
      toolName: "relationship.email.propose",
      definition: {
        ...FOLLOW_UP_OFFERED.definition,
        name: "propose_email",
        description: "Drafts an email, for their approval.",
      },
    };
    const tools = toolPort([FOLLOW_UP_OFFERED, OTHER_OFFERED], prepared);
    const { seam, request, alpha } = build({
      said: "yes",
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "e1", name: "propose_email", arguments: {} }],
        },
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "f1", name: "draft_follow_up", arguments: {} }],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(analystResult("It's ready for you to check.")),
        },
      ],
      tools,
    });
    await seam.answer({
      ...request,
      offerTaken: {
        action: "draft_follow_up",
        request: "Draft a follow-up note to Savanna Seed about the call.",
        said: OFFER_LINE,
      },
    });
    expect(tools.executed.map((p) => p.name)).toEqual(["draft_follow_up"]);
    expect(JSON.stringify(alpha.calls)).toContain(
      "Only that acts this turn: call draft_follow_up",
    );
  });
});

/**
 * Live re-check 14 Nov 2026 (production d2ce8c91e), D5: run 8039bfd5,
 * investor.savanna-seed on /home, Ajopot (IN_DILIGENCE). The answer named a
 * material uncertainty and how it would be settled, closed with no offer,
 * and nothing was recorded (open threads empty). Fixtures only.
 */
describe("D5: a material uncertainty in diligence closes with a recorded offer", () => {
  const AJOPOT = "a1a1a1a1-0000-4000-8000-00000000a10f";
  const RELATIONSHIP_TOOL: QOfferedTool = {
    toolName: "relationship.get",
    toolVersion: 1,
    classification: "READ_ONLY",
    definition: {
      name: "get_relationship",
      description: "Reads their relationship with a company.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const DILIGENCE_TOOL: QOfferedTool = {
    toolName: "app.diligence.request",
    toolVersion: 1,
    classification: "SIDE_EFFECT",
    definition: {
      name: "diligence_documents",
      description: "Prepares a diligence document request for approval.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const COHORT =
    "Whether 18,700 of 52,000 registered users are active depends on a definition and period Ajopot has not given.";
  const relationshipRead = (stage: string) => (proposal: QToolProposal) => ({
    ...succeeded(proposal, {
      yourSide: "INVESTOR",
      counterpart: { kind: "COMPANY", id: AJOPOT, name: "Ajopot" },
      relationship: {
        state: stage,
        stateSince: "2026-11-01T10:00:00.000Z",
        milestones: [
          { state: "INTEREST_EXPRESSED", at: "2026-10-20T10:00:00.000Z" },
          ...(stage === "IN_DILIGENCE"
            ? [
                { state: "CONNECTED", at: "2026-10-22T10:00:00.000Z" },
                { state: "IN_DILIGENCE", at: "2026-11-01T10:00:00.000Z" },
              ]
            : []),
        ],
        nextStep: "NONE",
      },
      truthClass: "VERIFIED",
      source: "Capital Q relationship history",
    }),
    toolName: "relationship.get",
  });
  const answerWith = (offer: unknown) =>
    JSON.stringify({
      ...analystResult(
        "The 18,700 active users is a directional signal, not decision-grade traction evidence: it is Ajopot's own count, with no definition or period.",
      ),
      uncertainties: [
        {
          statement: COHORT,
          standing: "REPORTED",
          material: true,
          mattersFor: ["THESIS", "VALUATION"],
          resolveBy: ["REQUEST_DOCUMENT", "ASK_FOUNDER"],
        },
      ],
      offer,
    });
  const run = (stage: string, offer: unknown) => {
    const executed: string[] = [];
    const tools: QToolPort = {
      offer: () => Promise.resolve([RELATIONSHIP_TOOL]),
      available: () => Promise.resolve([RELATIONSHIP_TOOL, DILIGENCE_TOOL]),
      execute: (proposal) => {
        executed.push(proposal.name);
        return Promise.resolve(relationshipRead(stage)(proposal));
      },
    };
    const built = build({
      said: "How solid is Ajopot's 18,700 active users figure?",
      investor: true,
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "r",
              name: "get_relationship",
              arguments: { companyId: AJOPOT },
            },
          ],
        },
        { kind: "TEXT", text: answerWith(offer) },
      ],
      tools,
    });
    return { ...built, executed };
  };
  const saidOf = (completed: unknown[]): string =>
    (completed.at(-1) as { message: { text: string } }).message.text;

  it("no offer of the answer's own: code offers the diligence request and records it, carrying `about`", async () => {
    const { seam, request, completed, executed } = run("IN_DILIGENCE", null);
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
    });
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: {
        action: "diligence_documents",
        about: { statement: COHORT, standing: "REPORTED" },
      },
    });
    const offered = outcome.kind === "ANSWERED" ? outcome.offer : undefined;
    expect(saidOf(completed)).toContain(offered?.said ?? "<none>");
    // The answer comes first; recording the offer executes nothing.
    expect(saidOf(completed).indexOf("directional signal")).toBeLessThan(
      saidOf(completed).indexOf(offered?.said ?? "<none>"),
    );
    expect(executed).toEqual(["get_relationship"]);
  });

  it("an offer naming a tool the run does not hold is replaced by the bound route, not left as words", async () => {
    const UNHELD = "Want me to message Ajopot for the cohort table?";
    const { seam, request, completed } = run("IN_DILIGENCE", {
      said: UNHELD,
      action: "schedule_call",
      request: "Ask Ajopot for the cohort table.",
      about: COHORT,
    });
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
    });
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: { action: "diligence_documents" },
    });
    expect(saidOf(completed)).not.toContain(UNHELD);
  });

  it("before the pair is connected no offer is made; the step is said instead", async () => {
    const { seam, request, completed } = run("INTEREST_EXPRESSED", null);
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
    });
    expect(outcome.kind === "ANSWERED" ? outcome.offer : null).toBeUndefined();
    expect(saidOf(completed)).toContain("waiting for them to accept");
  });
});

/**
 * Root cause of the three live failures of scenario 3 (audit
 * docs/ai-handoff/audits/2026-11-14-uncertainty-offer-root-cause.md),
 * replayed in the live shape: investor.savanna-seed on /home, Ajopot
 * IN_DILIGENCE; the run read Ajopot and another company, the model did not
 * read the relationship itself, the answer named two material items, and
 * the model's offer (if any) named propose_chat_message with `about` null.
 * Fixtures only: no model, no network.
 */
describe("root cause replays: the vehicle is code's, from the stage, whatever tool the model named", () => {
  const AJOPOT = "a1a1a1a1-0000-4000-8000-00000000a10f";
  const PEER = "b2b2b2b2-0000-4000-8000-00000000b20f";
  const offeredTool = (
    name: string,
    toolName: string,
    classification: QOfferedTool["classification"],
  ): QOfferedTool => ({
    toolName,
    toolVersion: 1,
    classification,
    definition: {
      name,
      description: `${name}.`,
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  });
  const RELATIONSHIP = offeredTool(
    "get_relationship",
    "relationship.get",
    "READ_ONLY",
  );
  const CHAT = offeredTool(
    "propose_chat_message",
    "relationship.chat.propose",
    "SIDE_EFFECT",
  );
  const DILIGENCE = offeredTool(
    "diligence_documents",
    "app.diligence.change",
    "SIDE_EFFECT",
  );
  const DEFINITION =
    'Ajopot has not defined "active" or the period behind 18,700 of 52,000 registered users.';
  const RECONCILED =
    "The active count has not been reconciled to partner-bank or transaction records.";
  const LIVE_UNCERTAINTIES = [
    {
      statement: DEFINITION,
      standing: "REPORTED",
      material: true,
      mattersFor: ["THESIS", "VALUATION"],
      resolveBy: ["ASK_FOUNDER", "REQUEST_DOCUMENT"],
    },
    {
      statement: RECONCILED,
      standing: "REPORTED",
      material: true,
      mattersFor: ["DILIGENCE"],
      resolveBy: ["REQUEST_DOCUMENT", "CORROBORATION"],
    },
  ];
  const MODEL_OFFER = "Want me to draft the information request to Ajopot?";
  const profile = (companyId: string, canonicalName: string) => ({
    companyId,
    canonicalName,
    legalName: null,
    websiteUrl: null,
    foundedDate: null,
    headquartersCountry: null,
    headquartersCity: null,
    currentStageCode: "seed",
    shortDescription: "Declared company profile",
    primaryDescription: null,
    companyStatus: "active",
    relationToYou: "SHARED",
    truthClass: "USER_CLAIM",
  });
  const relationship = (stage: string) => ({
    yourSide: "INVESTOR",
    counterpart: { kind: "COMPANY", id: AJOPOT, name: "Ajopot" },
    relationship: {
      state: stage,
      stateSince: "2026-11-01T10:00:00.000Z",
      milestones: [
        { state: "INTEREST_EXPRESSED", at: "2026-10-20T10:00:00.000Z" },
        ...(stage === "IN_DILIGENCE"
          ? [
              { state: "CONNECTED", at: "2026-10-22T10:00:00.000Z" },
              { state: "IN_DILIGENCE", at: "2026-11-01T10:00:00.000Z" },
            ]
          : []),
      ],
      nextStep: "NONE",
    },
    truthClass: "VERIFIED",
    source: "Capital Q relationship history",
  });
  const answer = (
    offer: unknown,
    uncertainties: unknown[] = LIVE_UNCERTAINTIES,
  ) =>
    JSON.stringify({
      ...analystResult(
        "I wouldn't rely on it for an investment decision until Ajopot defines \"active\": 18,700 of 52,000 is the company's own count.",
      ),
      uncertainties,
      offer,
    });
  const run = (options: {
    readonly stage: string;
    readonly said: string;
    readonly script: readonly FakeBehaviour[];
    /** On a yes, the bound tool is the turn's focus, so it is offered. */
    readonly offered?: readonly QOfferedTool[];
  }) => {
    const executed: QToolProposal[] = [];
    const tools: QToolPort = {
      // A question is shown no change-preparing tool beyond the message
      // the model named; the diligence vehicle is in the run's plan.
      offer: () =>
        Promise.resolve(options.offered ?? [GET_COMPANY, RELATIONSHIP, CHAT]),
      available: () =>
        Promise.resolve([GET_COMPANY, RELATIONSHIP, CHAT, DILIGENCE]),
      execute: (proposal) => {
        executed.push(proposal);
        const args = proposal.arguments as { companyId?: string };
        if (proposal.name === "get_company") {
          return Promise.resolve(
            succeeded(
              proposal,
              args.companyId === PEER
                ? profile(PEER, "Kazikit")
                : profile(AJOPOT, "Ajopot"),
            ),
          );
        }
        if (proposal.name === "get_relationship") {
          return Promise.resolve({
            ...succeeded(proposal, relationship(options.stage)),
            toolName: "relationship.get",
          });
        }
        return Promise.resolve({
          ...succeeded(proposal, {
            status: "PREPARED",
            line: "Ask Ajopot for a document is waiting for your approval.",
          }),
          toolName: "app.diligence.change",
          classification: "SIDE_EFFECT" as const,
        });
      },
    };
    const built = build({
      said: options.said,
      investor: true,
      script: options.script,
      tools,
    });
    return { ...built, executed };
  };
  /** The live run read Ajopot and, alongside, another company. */
  const readBoth: FakeBehaviour = {
    kind: "TOOL_CALLS",
    calls: [
      { callId: "a", name: "get_company", arguments: { companyId: AJOPOT } },
      { callId: "p", name: "get_company", arguments: { companyId: PEER } },
    ],
  };
  const saidOf = (completed: unknown[]): string =>
    (completed.at(-1) as { message: { text: string } }).message.text;
  const NAMED = { name: "Ajopot", kind: "COMPANY" } as const;

  it("06910b145 (run d2da404e): the model's message offer is bound to diligence_documents with `about`", async () => {
    const { seam, request, completed, logLines, executed } = run({
      stage: "IN_DILIGENCE",
      said: "How solid is Ajopot's active users figure?",
      script: [
        readBoth,
        {
          kind: "TEXT",
          text: answer({
            said: MODEL_OFFER,
            action: "propose_chat_message",
            request:
              "Ask Ajopot to define active users and share a cohort table.",
            about: null,
          }),
        },
      ],
    });
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      namedOther: NAMED,
    });
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: {
        action: "diligence_documents",
        about: { statement: DEFINITION, standing: "REPORTED" },
      },
    });
    const said = saidOf(completed);
    expect(said).not.toContain(MODEL_OFFER);
    expect(said).toContain("Want me to ask Ajopot for a document");
    // The answer first; nothing is prepared or sent on the offer itself.
    expect(said.indexOf("wouldn't rely on it")).toBeLessThan(
      said.indexOf("Want me to ask Ajopot"),
    );
    expect(executed.map((p) => p.name)).not.toContain("propose_chat_message");
    expect(executed.map((p) => p.name)).not.toContain("diligence_documents");
    // The log says which predicate decided.
    const decided = logLines.find((line) =>
      line.includes("held against its materiality and route"),
    );
    expect(decided).toContain('"decision":"REBIND"');
    expect(decided).toContain('"backing":"FIRST_FOUNDER_RESOLVABLE"');
    expect(decided).toContain('"vehicle":"diligence_documents"');
    expect(decided).toContain('"subject":"KNOWN"');
  });

  it("d2ce8c91e (run 8039bfd5): no offer of the model's own; code offers the diligence request, bound", async () => {
    const { seam, request, completed } = run({
      stage: "IN_DILIGENCE",
      said: "How solid is Ajopot's active users figure?",
      script: [readBoth, { kind: "TEXT", text: answer(null) }],
    });
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      namedOther: NAMED,
    });
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: {
        action: "diligence_documents",
        about: { statement: DEFINITION },
      },
    });
    expect(saidOf(completed)).toContain("Want me to ask Ajopot for a document");
  });

  it("explicit 'please prepare that request' (run c5fbdd3f): a message offered back is bound to the diligence route", async () => {
    const { seam, request } = run({
      stage: "IN_DILIGENCE",
      said: "Yes, please prepare that request to Ajopot.",
      script: [
        readBoth,
        {
          kind: "TEXT",
          text: answer(
            {
              said: "Would you like me to draft the request to Ajopot for your approval?",
              action: "propose_chat_message",
              request: "Ask Ajopot for the cohort table.",
              about: null,
            },
            [],
          ),
        },
      ],
    });
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      askedAction: "diligence_documents",
      namedOther: NAMED,
    });
    expect(outcome).toMatchObject({
      kind: "ANSWERED",
      offer: { action: "diligence_documents" },
    });
  });

  it("the yes prepares diligence_documents for approval, carrying `about` from the record", async () => {
    const about = { statement: DEFINITION, standing: "REPORTED" as const };
    const { seam, request, executed } = run({
      stage: "IN_DILIGENCE",
      said: "Yes.",
      offered: [GET_COMPANY, RELATIONSHIP, DILIGENCE],
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [
            {
              callId: "d",
              name: "diligence_documents",
              arguments: {
                operation: "REQUEST",
                relationship: "Ajopot",
                title:
                  "Definition of active users and a six-month cohort table",
              },
            },
          ],
        },
        {
          kind: "TEXT",
          text: JSON.stringify(
            analystResult("It's ready for your approval on the card."),
          ),
        },
      ],
    });
    await seam.answer({
      ...request,
      askedAction: "diligence_documents",
      offerTaken: {
        action: "diligence_documents",
        request: "Ask Ajopot for a document that would settle this.",
        said: "Want me to ask Ajopot for a document that would settle this?",
        about,
      },
    });
    const prepared = executed.filter((p) => p.name === "diligence_documents");
    expect(prepared).toHaveLength(1);
    expect(prepared[0]?.arguments).toMatchObject({
      operation: "REQUEST",
      resolves: about,
    });
    expect(executed.map((p) => p.name)).not.toContain("propose_chat_message");
  });

  it("negative: at INTEREST_EXPRESSED the message offer is not re-bound to a diligence vehicle; the step is said", async () => {
    const { seam, request, completed } = run({
      stage: "INTEREST_EXPRESSED",
      said: "How solid is Ajopot's active users figure?",
      script: [
        readBoth,
        {
          kind: "TEXT",
          text: answer({
            said: MODEL_OFFER,
            action: "propose_chat_message",
            request: "Ask Ajopot to define active users.",
            about: null,
          }),
        },
      ],
    });
    const outcome = await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      namedOther: NAMED,
    });
    expect(outcome.kind === "ANSWERED" ? outcome.offer : null).toBeUndefined();
    expect(saidOf(completed)).not.toContain(MODEL_OFFER);
    expect(saidOf(completed)).toContain("waiting for them to accept");
  });

  it("D11 (run 3771cb50): code's stage line closes the answer once; the answer is told not to say it too", async () => {
    const LIMIT =
      "Your interest is waiting for them to accept; once they do, you can message them, and you can ask for documents once diligence starts.";
    const { seam, request, completed, alpha } = run({
      stage: "INTEREST_EXPRESSED",
      said: "How solid are Kazikit's revenue figures? Ask them for their accounts.",
      script: [
        {
          kind: "TEXT",
          text: answer(null, []),
        },
      ],
    });
    await seam.answer({
      ...request,
      turnKind: "QUESTION_TO_Q",
      closingLines: LIMIT,
    });
    const prompt = JSON.stringify(alpha.calls[0]);
    expect(prompt).toContain("CAPITAL Q CLOSES THIS ANSWER WITH ITS OWN LINE");
    expect(prompt).toContain("not whether something can or cannot be done");
    const said = saidOf(completed);
    expect(said.split(LIMIT)).toHaveLength(2);
    expect(said.indexOf("wouldn't rely on it")).toBeLessThan(
      said.indexOf(LIMIT),
    );
  });
});

describe("the answer sends its plan class's stable catalogue (model spend, 18 Nov 2026)", () => {
  const FIT: QOfferedTool = {
    toolName: "fit.profile",
    toolVersion: 1,
    classification: "READ_ONLY",
    definition: {
      name: "fit_profile",
      description: "Reads a fit.",
      inputJsonSchema: { type: "object", properties: {} },
    },
    visibleStage: null,
  };
  const withCatalogue = () => {
    const port = toolPort([GET_COMPANY], (proposal) =>
      succeeded(proposal, { name: "Northwind (synthetic)" }),
    );
    return Object.assign(port, {
      catalogue: () => Promise.resolve([GET_COMPANY, FIT]),
    });
  };

  it("sends the whole catalogue in name order with this turn's offer as the allowance", async () => {
    const tools = withCatalogue();
    const { seam, alpha, request } = build({
      script: [
        call("c1"),
        { kind: "TEXT", text: JSON.stringify(analystResult("with tool")) },
      ],
      tools,
      restrictsTools: true,
    });
    await seam.answer(request);
    const [first, second] = alpha.calls.map((c) => c.request);
    expect(first?.tools.map((t) => t.name)).toEqual([
      "fit_profile",
      "get_company",
    ]);
    expect(first?.allowedTools).toEqual(["get_company"]);
    // The next round sends the same instructions and tool block.
    expect(JSON.stringify(second?.tools)).toBe(JSON.stringify(first?.tools));
    expect(JSON.stringify(second?.messages.slice(0, 3))).toBe(
      JSON.stringify(first?.messages.slice(0, 3)),
    );
    expect(tools.executed.map((p) => p.name)).toEqual(["get_company"]);
  });

  it("never executes a catalogue tool this turn does not offer", async () => {
    const tools = withCatalogue();
    const { seam, request } = build({
      script: [
        {
          kind: "TOOL_CALLS",
          calls: [{ callId: "c1", name: "fit_profile", arguments: {} }],
        },
        { kind: "TEXT", text: JSON.stringify(analystResult("answered")) },
      ],
      tools,
      restrictsTools: true,
    });
    await seam.answer(request);
    expect(tools.executed).toEqual([]);
  });
});
