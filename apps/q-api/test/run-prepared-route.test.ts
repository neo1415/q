import { describe, expect, it } from "vitest";

import { parseQApiConfig } from "@capital-q/config/q-api";
import {
  qRunPreparedPath,
  QRunPreparedSchema,
  QRunSummarySchema,
  type QRunSummary,
} from "@capital-q/contracts";
import type { QActionService } from "@capital-q/q-actions";
import { QRunNotFoundError, type QRuntimeService } from "@capital-q/q-runtime";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
  type ActorContext,
} from "@capital-q/security";

import { createApp, type QApiSecurityDependencies } from "../src/app.js";

/**
 * Mobile phase 3: GET /v1/q/runs/:runId/prepared folds a run and the
 * person's approval queue into what it has come to. Both are this app's
 * own routes, answered in process under the caller's token, so another
 * person's run is the run route's own 404.
 */

const TOKEN_A = "h.alice.s";
const TOKEN_B = "h.bola.s";

function context(n: 1 | 2): ActorContext {
  return {
    userId: UserIdSchema.parse(`b0000000-0000-4000-8000-00000000000${n}`),
    tenantId: TenantIdSchema.parse(`c0000000-0000-4000-8000-00000000000${n}`),
    organisationId: OrganisationIdSchema.parse(
      `d0000000-0000-4000-8000-00000000000${n}`,
    ),
    membershipId: MembershipIdSchema.parse(
      `e0000000-0000-4000-8000-00000000000${n}`,
    ),
    actorType: "HUMAN",
  };
}

const NOW = "2026-12-04T09:00:00.000Z";
const RUN_WORKING = "f0000000-0000-4000-8000-000000000001";
const RUN_APPROVAL = "f0000000-0000-4000-8000-000000000002";
const RUN_ANSWER = "f0000000-0000-4000-8000-000000000003";
const RUN_FAILED = "f0000000-0000-4000-8000-000000000004";
const APPROVAL_ID = "f1000000-0000-4000-8000-000000000001";
const CONVERSATION = "f2000000-0000-4000-8000-000000000001";

function summary(
  runId: string,
  status: string,
  text: string | null = null,
): QRunSummary {
  return QRunSummarySchema.parse({
    runId,
    conversationId: CONVERSATION,
    capability: "ANSWER",
    status,
    visibleStage: null,
    subjects: [],
    messages:
      text === null
        ? []
        : [
            {
              messageId: "f3000000-0000-4000-8000-000000000001",
              runId,
              role: "Q",
              text,
              createdAt: NOW,
            },
          ],
    correlationId: "cor_00000000-0000-4000-8000-000000000001",
    createdAt: NOW,
    ...(status === "FAILED" || status === "COMPLETED"
      ? { completedAt: NOW }
      : {}),
  });
}

/** Person 1's runs; person 2 has none. */
const RUNS: Readonly<Record<string, QRunSummary>> = {
  [RUN_WORKING]: summary(RUN_WORKING, "SYNTHESIS"),
  [RUN_APPROVAL]: summary(RUN_APPROVAL, "AWAITING_APPROVAL"),
  [RUN_ANSWER]: summary(RUN_ANSWER, "COMPLETED", "Halyard looks strong."),
  [RUN_FAILED]: summary(RUN_FAILED, "FAILED"),
};

const notUsed = () => Promise.reject(new Error("not used"));

function build() {
  const asked: string[] = [];
  const runtime: QRuntimeService = {
    createRun: notUsed,
    getRun: (query) => {
      asked.push(`run ${query.actor.userId.slice(-1)}`);
      const found = RUNS[query.runId];
      if (found === undefined || query.actor.userId !== context(1).userId) {
        return Promise.reject(new QRunNotFoundError());
      }
      return Promise.resolve({
        run: {} as never,
        messages: [],
        visibleStage: null,
        summary: found,
      });
    },
    appendMessage: notUsed,
    cancelRun: notUsed,
    listConversations: notUsed,
    getConversation: notUsed,
    archiveConversation: notUsed,
    hideConversationMessage: notUsed,
    recordSpokenExchange: notUsed,
  };
  const actions: QActionService = {
    propose: notUsed,
    revise: notUsed,
    readProposal: notUsed,
    currentRevision: (_tenantId, _runId, actionId) => Promise.resolve(actionId),
    getApproval: notUsed,
    approve: notUsed,
    reject: notUsed,
    executeApproved: notUsed,
    findApprovalForAction: () => Promise.resolve(null),
    listPendingApprovals: (query) => {
      asked.push(`approvals ${query.actor.userId.slice(-1)}`);
      return Promise.resolve(
        query.actor.userId === context(1).userId
          ? [
              {
                approvalId: APPROVAL_ID as never,
                runId: RUN_APPROVAL as never,
                conversationId: null,
                summary: "Send Halyard a note",
                requestedAt: NOW,
                expiresAt: "2026-12-05T09:00:00.000Z",
                actionType: "app.chat.message.send" as never,
              },
            ]
          : [],
      );
    },
  };
  const security: QApiSecurityDependencies = {
    authenticator: {
      authenticate: (request) => {
        const header = request.headers.authorization;
        const user =
          header === `Bearer ${TOKEN_A}`
            ? "1"
            : header === `Bearer ${TOKEN_B}`
              ? "2"
              : null;
        return Promise.resolve(
          user === null
            ? null
            : {
                authUserId: AuthUserIdSchema.parse(
                  `a0000000-0000-4000-8000-00000000000${user}`,
                ),
              },
        );
      },
    },
    resolver: {
      resolveHumanContext: (input) =>
        Promise.resolve({
          status: "RESOLVED",
          context: context(input.principal.authUserId.endsWith("2") ? 2 : 1),
        }),
    },
  };
  const { app } = createApp(parseQApiConfig({ NODE_ENV: "test" }), security, {
    qRuntime: runtime,
    qActions: actions,
  });
  return { app, asked };
}

const get = (
  app: ReturnType<typeof build>["app"],
  token: string | null,
  url: string,
) =>
  app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });

describe("GET /v1/q/runs/:runId/prepared", () => {
  it("says where each of the person's own runs stands", async () => {
    const { app } = build();
    const read = async (runId: string) => {
      const response = await get(app, TOKEN_A, qRunPreparedPath(runId));
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      return QRunPreparedSchema.parse(response.json());
    };
    expect(await read(RUN_WORKING)).toEqual({ state: "WORKING" });
    expect(await read(RUN_APPROVAL)).toEqual({
      state: "APPROVAL",
      approvalId: APPROVAL_ID,
    });
    expect(await read(RUN_ANSWER)).toEqual({
      state: "ANSWER",
      text: "Halyard looks strong.",
      conversationId: CONVERSATION,
    });
    expect(await read(RUN_FAILED)).toEqual({ state: "FAILED" });
    await app.close();
  });

  it("is 401 without a session, and reads nothing", async () => {
    const { app, asked } = build();
    const response = await get(app, null, qRunPreparedPath(RUN_ANSWER));
    expect(response.statusCode).toBe(401);
    expect(asked).toEqual([]);
    await app.close();
  });

  it("refuses an extra query and a malformed run id (422)", async () => {
    const { app, asked } = build();
    const extra = await get(
      app,
      TOKEN_A,
      `${qRunPreparedPath(RUN_ANSWER)}?userId=b0000000-0000-4000-8000-000000000002`,
    );
    expect(extra.statusCode).toBe(422);
    expect(extra.headers["content-type"]).toContain("application/problem+json");
    const malformed = await get(app, TOKEN_A, qRunPreparedPath("not-a-run"));
    expect(malformed.statusCode).toBe(422);
    expect(asked).toEqual([]);
    await app.close();
  });

  it("another person's run is the run route's 404, and their queue is never read", async () => {
    const { app, asked } = build();
    const response = await get(app, TOKEN_B, qRunPreparedPath(RUN_APPROVAL));
    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toContain(
      "application/problem+json",
    );
    expect(response.body).not.toContain(APPROVAL_ID);
    expect(response.body).not.toContain("Halyard");
    expect(asked).toEqual(["run 2"]);
    await app.close();
  });
});
