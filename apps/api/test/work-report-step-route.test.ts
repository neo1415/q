import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import type { QWorkPagePort } from "@capital-q/app-actions";
import type { ChatService } from "@capital-q/communication";
import { parseApiConfig } from "@capital-q/config/api";
import {
  qWorkLaneReportStepsPath,
  QWorkReportDtoSchema,
  QWorkReportStepResultSchema,
  type QWorkReportDto,
} from "@capital-q/contracts";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
  type AuthenticatedPrincipal,
} from "@capital-q/security";

import { createApp, type ApiSecurityDependencies } from "../src/app.js";

/**
 * Mobile (2026-12-04): a first-stage report's next step is the app action
 * `q.work.report.step`, generated at
 * POST /v1/q/work/:delegationId/lanes/:laneId/report/steps. The
 * relationship is read from the person's own report (the port's predicates
 * are the verified actor's), q-core's rules decide whether the step can go
 * and whether a pass stops the lane, and the chat service sends under the
 * request's Idempotency-Key.
 */

const PRINCIPAL: AuthenticatedPrincipal = {
  authUserId: AuthUserIdSchema.parse("a0000000-0000-4000-8000-000000000001"),
};
const USER = UserIdSchema.parse("b0000000-0000-4000-8000-000000000001");
const DELEGATION = "f0000000-0000-4000-8000-000000000001";
const LANE = "f0000000-0000-4000-8000-000000000002";
const OTHER_LANE = "f0000000-0000-4000-8000-000000000099";
const RELATIONSHIP = "f0000000-0000-4000-8000-000000000003";
const KEY = "web:report:11111111-2222-4333-8444-555555555555";
const BODY = "Hi, thank you for the time with Q. It isn’t the right fit.";

const CONTEXT: ActorContext = {
  userId: USER,
  tenantId: TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001"),
  organisationId: OrganisationIdSchema.parse(
    "d0000000-0000-4000-8000-000000000001",
  ),
  membershipId: MembershipIdSchema.parse(
    "e0000000-0000-4000-8000-000000000001",
  ),
  actorType: "HUMAN",
};

const REPORT: QWorkReportDto = QWorkReportDtoSchema.parse({
  counterpartName: "Halyard",
  writtenAt: "2026-12-04T09:00:00.000Z",
  headline: "Strong team, long sales cycles",
  howItWent: "A focused chat.",
  strengths: [],
  concerns: [],
  openQuestions: ["What is your runway today?"],
  recommendation: "PASS",
  why: "Too early.",
  interview: [],
  relationshipId: RELATIONSHIP,
  companyId: null,
  laneOpen: true,
});

const notUnderTest = () => Promise.reject(new Error("not under test"));

function build(options: {
  readonly principal?: AuthenticatedPrincipal | null;
  readonly report?: QWorkReportDto;
}) {
  const sent: unknown[] = [];
  const stopped: unknown[] = [];
  const reads: unknown[] = [];
  const qWork: QWorkPagePort = {
    pause: notUnderTest,
    resume: notUnderTest,
    dismiss: notUnderTest,
    reportSteps: {
      // The port's own predicates: only this person's own lane.
      report: (actor, delegationId, laneId) => {
        reads.push([actor.userId, delegationId, laneId]);
        return Promise.resolve(
          actor.userId === USER &&
            delegationId === DELEGATION &&
            laneId === LANE
            ? (options.report ?? REPORT)
            : null,
        );
      },
      stopLane: (actor, delegationId, laneId) => {
        stopped.push([actor.userId, delegationId, laneId]);
        return Promise.resolve(true);
      },
    },
  };
  const chat = Object.assign({} as ChatService, {
    send: (input: Parameters<ChatService["send"]>[0]) => {
      sent.push({
        relationshipId: input.relationshipId,
        request: input.request,
        idempotencyKey: input.idempotencyKey,
        q: input.qActionId ?? input.qDelegationId ?? null,
      });
      return Promise.resolve({ deduplicated: false } as Awaited<
        ReturnType<ChatService["send"]>
      >);
    },
  });
  const security: ApiSecurityDependencies = {
    authenticator: {
      authenticate: () =>
        Promise.resolve(
          options.principal === undefined ? PRINCIPAL : options.principal,
        ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "RESOLVED", context: CONTEXT }),
    },
    identities: { lookup: () => Promise.resolve(null) },
  };
  const app: FastifyInstance = createApp(
    parseApiConfig({ NODE_ENV: "test" }),
    security,
    { qWork, chat },
  ).app;
  return { app, sent, stopped, reads };
}

const post = (
  app: FastifyInstance,
  options: {
    readonly lane?: string;
    readonly body?: unknown;
    readonly key?: string | null;
    readonly auth?: boolean;
  } = {},
) =>
  app.inject({
    method: "POST",
    url: qWorkLaneReportStepsPath(DELEGATION, options.lane ?? LANE),
    headers: {
      ...(options.auth === false ? {} : { authorization: "Bearer t" }),
      ...(options.key === null
        ? {}
        : { "idempotency-key": options.key ?? KEY }),
    },
    payload: options.body ?? { step: "PASS", body: BODY },
  });

describe("POST /v1/q/work/:delegationId/lanes/:laneId/report/steps", () => {
  it("sends a pass to the report's own relationship under the key, then stops the lane", async () => {
    const { app, sent, stopped } = build({});
    const response = await post(app);
    expect(response.statusCode).toBe(200);
    expect(QWorkReportStepResultSchema.parse(response.json())).toEqual({
      sent: true,
      stopped: true,
    });
    expect(sent).toEqual([
      {
        relationshipId: RELATIONSHIP,
        request: { kind: "TEXT", body: BODY },
        idempotencyKey: KEY,
        // The person's own send: never marked as Q's.
        q: null,
      },
    ]);
    expect(stopped).toEqual([[USER, DELEGATION, LANE]]);
    await app.close();
  });

  it("a call goes out and stops nothing; a finished lane is not stopped", async () => {
    const call = build({});
    const response = await post(call.app, {
      body: { step: "CALL", body: "Would 30 minutes next week work?" },
    });
    expect(response.json()).toEqual({ sent: true, stopped: false });
    expect(call.sent).toHaveLength(1);
    expect(call.stopped).toEqual([]);
    await call.app.close();
    const done = build({ report: { ...REPORT, laneOpen: false } });
    expect((await post(done.app)).json()).toEqual({
      sent: true,
      stopped: false,
    });
    expect(done.stopped).toEqual([]);
    await done.app.close();
  });

  it("a blocked step says why and sends nothing (409)", async () => {
    const noQuestions = build({ report: { ...REPORT, openQuestions: [] } });
    const response = await post(noQuestions.app, {
      body: { step: "QUESTIONS", body: "1. Runway?" },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json<{ detail: string }>().detail).toBe(
      "This report has no open questions to send.",
    );
    expect(noQuestions.sent).toEqual([]);
    await noQuestions.app.close();
    const noChat = build({ report: { ...REPORT, relationshipId: null } });
    const blocked = await post(noChat.app);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json<{ detail: string }>().detail).toMatch(
      /no conversation/u,
    );
    expect(noChat.sent).toEqual([]);
    expect(noChat.stopped).toEqual([]);
    await noChat.app.close();
  });

  it("is 401 without a session, and reads and sends nothing", async () => {
    const { app, sent, reads } = build({ principal: null });
    const response = await post(app, { auth: false });
    expect(response.statusCode).toBe(401);
    expect(reads).toEqual([]);
    expect(sent).toEqual([]);
    await app.close();
  });

  it("refuses a malformed step, an extra field and a missing key (422)", async () => {
    const { app, sent, reads } = build({});
    for (const options of [
      { body: { step: "SHOUT", body: BODY } },
      { body: { step: "PASS", body: "   " } },
      {
        body: { step: "PASS", body: BODY, relationshipId: RELATIONSHIP },
      },
      { key: null },
    ]) {
      const response = await post(app, options);
      expect(response.statusCode).toBe(422);
    }
    expect(reads).toEqual([]);
    expect(sent).toEqual([]);
    await app.close();
  });

  it("another person's lane is 404: nothing sent, nothing stopped", async () => {
    const { app, sent, stopped } = build({});
    const response = await post(app, { lane: OTHER_LANE });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain(RELATIONSHIP);
    expect(sent).toEqual([]);
    expect(stopped).toEqual([]);
    await app.close();
  });
});
