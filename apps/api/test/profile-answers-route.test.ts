import Fastify, { type FastifyReply } from "fastify";
import { describe, expect, it } from "vitest";

import {
  CAPITAL_OBJECTIVE_CURRENT_SEGMENT,
  CAPITAL_OBJECTIVES_SUFFIX,
  COMPANIES_PATH,
  createProblemDetails,
  INVESTOR_MANDATES_SUFFIX,
  INVESTORS_CURRENT_PATH,
  INVESTORS_PATH,
  ME_PROFILE_ANSWERS_PATH,
  MY_ORGANISATIONS_PATH,
  ONBOARDING_CURRENT_SEGMENT,
  ONBOARDING_PATH,
  ONBOARDING_SESSIONS_SEGMENT,
  PROBLEM_CONTENT_TYPE,
  ProfileAnswersDtoSchema,
} from "@capital-q/contracts";
import { createLogger } from "@capital-q/observability";
import { AuthUserIdSchema, UserIdSchema } from "@capital-q/security";

import { registerProblemHandling } from "../src/http/problem-handler.js";
import { registerProfileAnswersRoutes } from "../src/http/profile-answers.js";

/**
 * Mobile page loaders item 10: GET /v1/me/profile/answers composes the
 * person's own onboarding answers from this app's own routes, asked in
 * process under their token. The own routes are stood in for here, each
 * answering only for the token it was given ("own-token"); any other
 * caller's token gets their own (empty) world, never this one's.
 */

const USER = UserIdSchema.parse("b0000000-0000-4000-8000-000000000001");
const COMPANY = "a0000000-0000-4000-8000-0000000000c1";
const FIRM_ORG = "d0000000-0000-4000-8000-0000000000f1";
const INVESTOR_ORG = "88888888-0000-4000-8000-0000000000c2";
const MANDATE = "99999999-0000-4000-8000-0000000000d1";
const SECTOR = "55555555-5555-4555-8555-555555555555";
const GEO = "55555555-5555-4555-8555-555555555556";
const AT = "2026-10-06T17:21:54.076Z";

function view(journeyType: "founder" | "investor") {
  const responses =
    journeyType === "founder"
      ? [
          {
            stepKey: "F1.categories",
            value: {
              type: "RESOURCE_REFERENCE",
              resourceType: "TAXONOMY_NODE",
              resourceIds: [SECTOR],
            },
          },
        ]
      : [
          {
            stepKey: "I3.sectors",
            value: {
              type: "RESOURCE_REFERENCE",
              resourceType: "TAXONOMY_NODE",
              resourceIds: [SECTOR, GEO],
            },
          },
          // Not a taxonomy step: its ids are never sent for labels.
          {
            stepKey: "I9.documents",
            value: {
              type: "RESOURCE_REFERENCE",
              resourceType: "EVIDENCE_DOCUMENT",
              resourceIds: ["66666666-0000-4000-8000-000000000001"],
            },
          },
        ];
  return {
    session: {
      id: "11111111-0000-4000-8000-000000000001",
      journeyType,
      definitionVersionId: "11111111-0000-4000-8000-000000000002",
      definitionVersion: 1,
      status: "COMPLETED",
      subject: null,
      currentStepKey: null,
      version: 3,
      startedAt: AT,
      lastActivityAt: AT,
      completedAt: AT,
    },
    phases: [],
    currentStep: null,
    progress: {
      currentStepKey: null,
      currentPhaseKey: null,
      eligibleSteps: [],
      eligibleStepCount: 0,
      completedEligibleStepCount: 0,
      canGoBack: false,
      canSkipCurrentStep: false,
      canComplete: false,
    },
    pendingSuggestions: [],
    responses: responses.map((response, index) => ({
      id: `22222222-0000-4000-8000-00000000000${String(index)}`,
      stepKey: response.stepKey,
      responseType: response.value.type,
      value: response.value,
      sourceModality: "SELECTION",
      note: null,
      channel: null,
      createdAt: AT,
    })),
  };
}

const objective = {
  id: "33333333-0000-4000-8000-000000000001",
  companyId: COMPANY,
  objectiveType: "RAISE",
  status: "ACTIVE",
  target: { amount: "1500000", currency: "USD" },
  targetStage: "seed",
  instrumentCode: null,
  targetCloseDate: null,
  useOfFundsSummary: null,
  startedAt: AT,
  closedAt: null,
  version: 1,
  createdAt: AT,
  updatedAt: AT,
};

const mandate = {
  id: MANDATE,
  investorOrganisationId: INVESTOR_ORG,
  name: "Main",
  status: "ACTIVE",
  effectiveFrom: null,
  effectiveTo: null,
  discoveryMode: null,
  chequeRange: { currency: "USD", min: "250000", max: "1000000" },
  minStageCode: "seed",
  maxStageCode: "series_a",
  rawMandateText: "Inference infrastructure",
  constraints: [],
  taxonomyPreferences: [],
  version: 2,
  createdAt: AT,
  updatedAt: AT,
};

const investor = {
  id: INVESTOR_ORG,
  investorType: "VC",
  displayName: "Beacon Ventures",
  websiteUrl: null,
  hqCountry: null,
  publicDescription: null,
  deploymentState: null,
  inboundPreference: null,
  verificationState: "unverified",
  visibility: "network_visible",
  version: 1,
  createdAt: AT,
  updatedAt: AT,
};

function notFound(reply: FastifyReply, requestId: string) {
  const problem = createProblemDetails({
    code: "RESOURCE_NOT_FOUND",
    requestId,
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

type Side = "FOUNDER" | "INVESTOR";

function server(
  options: {
    readonly side?: Side;
    readonly signedIn?: boolean;
    readonly noSession?: boolean;
    readonly noObjective?: boolean;
    readonly mandateFails?: boolean;
    readonly sessionFails?: boolean;
    readonly labels?: "OK" | "FAIL" | "ABSENT";
  } = {},
) {
  const side = options.side ?? "FOUNDER";
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const seen: string[] = [];
  const labelled: string[][] = [];
  const own = (request: { headers: Record<string, unknown> }) =>
    request.headers["authorization"] === "Bearer own-token";
  app.addHook("onRequest", (request, _reply, done) => {
    if (!request.url.startsWith(ME_PROFILE_ANSWERS_PATH)) {
      seen.push(`${String(request.headers["authorization"])} ${request.url}`);
    }
    done();
  });
  // Stand-ins for this app's own routes.
  app.get(
    `${ONBOARDING_PATH}${ONBOARDING_SESSIONS_SEGMENT}${ONBOARDING_CURRENT_SEGMENT}`,
    (request, reply) => {
      const journey = (request.query as { journeyType?: string }).journeyType;
      if (options.sessionFails === true && own(request)) {
        return reply.status(500).send({});
      }
      const mine =
        own(request) &&
        options.noSession !== true &&
        journey === (side === "FOUNDER" ? "founder" : "investor");
      return mine
        ? view(journey === "founder" ? "founder" : "investor")
        : notFound(reply, request.id);
    },
  );
  app.get(MY_ORGANISATIONS_PATH, (request) => ({
    items: !own(request)
      ? []
      : [
          {
            organisationId: FIRM_ORG,
            name: side === "FOUNDER" ? "Tensorgate" : "Beacon Ventures",
            kind: side === "FOUNDER" ? "COMPANY" : "FIRM",
            organisationType:
              side === "FOUNDER" ? "company" : "investment_firm",
            role: "OWNER",
            memberCount: 1,
            active: true,
            companyId: side === "FOUNDER" ? COMPANY : null,
          },
        ],
  }));
  app.get(INVESTORS_CURRENT_PATH, (request, reply) =>
    own(request) && side === "INVESTOR"
      ? investor
      : notFound(reply, request.id),
  );
  app.get<{ Params: { id: string } }>(
    `${COMPANIES_PATH}/:id${CAPITAL_OBJECTIVES_SUFFIX}${CAPITAL_OBJECTIVE_CURRENT_SEGMENT}`,
    (request, reply) =>
      own(request) &&
      request.params.id === COMPANY &&
      options.noObjective !== true
        ? objective
        : notFound(reply, request.id),
  );
  app.get<{ Params: { id: string } }>(
    `${INVESTORS_PATH}/:id${INVESTOR_MANDATES_SUFFIX}`,
    (request, reply) => {
      if (options.mandateFails === true) return reply.status(500).send({});
      return own(request) && request.params.id === INVESTOR_ORG
        ? {
            items: [
              {
                id: MANDATE,
                investorOrganisationId: INVESTOR_ORG,
                name: "Main",
                status: "ACTIVE",
                discoveryMode: null,
                effectiveFrom: null,
                effectiveTo: null,
                version: 2,
                createdAt: AT,
              },
            ],
          }
        : notFound(reply, request.id);
    },
  );
  app.get<{ Params: { id: string; mandateId: string } }>(
    `${INVESTORS_PATH}/:id${INVESTOR_MANDATES_SUFFIX}/:mandateId`,
    (request, reply) =>
      own(request) && request.params.mandateId === MANDATE
        ? mandate
        : notFound(reply, request.id),
  );
  registerProfileAnswersRoutes(app, {
    authenticator: {
      authenticate: () =>
        Promise.resolve(
          options.signedIn === false
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  "a0000000-0000-4000-8000-000000000009",
                ),
              },
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "CONTEXT_REQUIRED" }),
    },
    identities: {
      lookup: () => Promise.resolve({ userId: USER, displayName: null }),
    },
    ...(options.labels === "ABSENT"
      ? {}
      : {
          taxonomyNodes: (ids: readonly string[]) => {
            labelled.push([...ids]);
            return options.labels === "FAIL"
              ? Promise.reject(new Error("taxonomy down"))
              : Promise.resolve(
                  ids.map((id) => ({
                    id,
                    displayName: id === SECTOR ? "Semiconductors" : "Europe",
                  })),
                );
          },
        }),
  });
  return { app, seen, labelled };
}

const get = (app: ReturnType<typeof server>["app"], token = "own-token") =>
  app.inject({
    method: "GET",
    url: ME_PROFILE_ANSWERS_PATH,
    headers: { authorization: `Bearer ${token}` },
  });

describe("GET /v1/me/profile/answers (mobile loaders item 10)", () => {
  it("a founder: their answers, labels in one batch, and the objective as the raise", async () => {
    const { app, seen, labelled } = server();
    const response = await get(app);
    expect(response.statusCode).toBe(200);
    const body = ProfileAnswersDtoSchema.parse(response.json());
    expect(body).toMatchObject({
      status: "READ",
      journey: "founder",
      completed: true,
      labels: { [SECTOR]: "Semiconductors" },
      mandate: null,
      objective: { id: objective.id },
      unavailable: [],
    });
    expect(labelled).toEqual([[SECTOR]]);
    // Every own read ran under the caller's own token.
    expect(seen.every((line) => line.startsWith("Bearer own-token "))).toBe(
      true,
    );
    await app.close();
  });

  it("an investor: the active mandate over the answers; only taxonomy steps labelled", async () => {
    const { app, labelled } = server({ side: "INVESTOR" });
    const body = ProfileAnswersDtoSchema.parse((await get(app)).json());
    expect(body).toMatchObject({
      status: "READ",
      journey: "investor",
      mandate: { id: MANDATE, rawMandateText: "Inference infrastructure" },
      objective: null,
      labels: { [SECTOR]: "Semiconductors", [GEO]: "Europe" },
    });
    expect(labelled).toEqual([[SECTOR, GEO]]);
    await app.close();
  });

  it("no session but an objective: READ with the raise only; neither: NONE", async () => {
    const some = server({ noSession: true });
    expect(
      ProfileAnswersDtoSchema.parse((await get(some.app)).json()),
    ).toMatchObject({
      status: "READ",
      session: null,
      objective: { id: objective.id },
    });
    await some.app.close();
    const none = server({ noSession: true, noObjective: true });
    expect((await get(none.app)).json()).toEqual({ status: "NONE" });
    await none.app.close();
  });

  it("a part that can't be read is named, never turned into none", async () => {
    const mandateDown = server({ side: "INVESTOR", mandateFails: true });
    expect(
      ProfileAnswersDtoSchema.parse((await get(mandateDown.app)).json()),
    ).toMatchObject({
      status: "READ",
      mandate: null,
      unavailable: ["MANDATE"],
    });
    await mandateDown.app.close();
    for (const labels of ["FAIL", "ABSENT"] as const) {
      const labelsDown = server({ labels });
      expect(
        ProfileAnswersDtoSchema.parse((await get(labelsDown.app)).json()),
      ).toMatchObject({ status: "READ", labels: {}, unavailable: ["LABELS"] });
      await labelsDown.app.close();
    }
    const sessionDown = server({ sessionFails: true });
    expect((await get(sessionDown.app)).json()).toEqual({
      status: "UNAVAILABLE",
    });
    await sessionDown.app.close();
  });

  it("another caller gets their own (here, empty) answers, never these", async () => {
    const { app, labelled } = server();
    const response = await get(app, "someone-else");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "NONE" });
    expect(JSON.stringify(response.json())).not.toContain(COMPANY);
    expect(labelled).toEqual([]);
    await app.close();
  });

  it("signed out is 401 and reads nothing", async () => {
    const { app, seen } = server({ signedIn: false });
    expect((await get(app)).statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("an unknown query parameter is 422 and reads nothing", async () => {
    const { app, seen } = server({});
    const response = await app.inject({
      method: "GET",
      url: `${ME_PROFILE_ANSWERS_PATH}?companyId=x`,
      headers: { authorization: "Bearer own-token" },
    });
    expect(response.statusCode).toBe(422);
    expect(seen).toEqual([]);
    await app.close();
  });
});
