import type {
  FastifyInstance,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
  RouteHandlerMethod,
} from "fastify";

import {
  ApiProblemError,
  getQApproval,
  getQRun,
  listPendingQApprovals,
  type ApiSession,
} from "@capital-q/api-client";
import {
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_RUN_PREPARED_SUFFIX,
  Q_RUN_REPLY_DRAFT_SUFFIX,
  Q_RUNS_PATH,
  QRunPreparedSchema,
  QRunReplyDraftSchema,
} from "@capital-q/contracts";
import { preparedOf, replyDraftOf } from "@capital-q/q-core/arrival";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  requireActorContextOrPersonalHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";
import { injectFetch } from "./q-arrival-briefing.js";

/**
 * What a run Q was asked to prepare has come to (mobile phase 3, owner
 * 4 Dec 2026). The rule is q-core's `preparedOf`; the run and the approval
 * queue are this app's own routes, answered in process under the caller's
 * own token and organisation selection, so the same ownership checks run as
 * for any caller: another person's run is the run route's 404.
 *
 * `GET /v1/q/runs/:runId/prepared` (reads and changes nothing)
 *
 * A reply Q was asked to draft in a conversation (mobile, owner 4 Dec
 * 2026) is the same kind of read with q-core's `replyDraftOf`. It names the
 * waiting approval that holds Q's prepared copy of the message and never
 * decides it: the client declines it through the approval rejection route.
 *
 * `GET /v1/q/runs/:runId/reply-draft` (reads and changes nothing)
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export function registerQRunPreparedRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & {
    readonly identity?: ApplicationIdentityLookup | undefined;
  },
): void {
  const { identity } = dependencies;
  const withContext =
    identity === undefined
      ? requireActorContextHook(dependencies)
      : requireActorContextOrPersonalHook({ ...dependencies, identity });
  const ownFetch = injectFetch(app);
  type Params = { Params: { runId: string } };
  /** One handler shape for both reads; each route stays its own call. */
  const handle =
    (
      answer: (q: ApiSession, runId: string) => Promise<unknown>,
    ): RouteHandlerMethod<
      RawServerDefault,
      RawRequestDefaultExpression,
      RawReplyDefaultExpression,
      Params
    > =>
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      const query = request.query;
      const noQuery =
        typeof query !== "object" ||
        query === null ||
        Object.keys(query).length === 0;
      if (
        accessToken === null ||
        !UUID.test(request.params.runId) ||
        !noQuery
      ) {
        const problem = createProblemDetails({
          code: "VALIDATION_FAILED",
          requestId: request.id,
          detail: "The request is not valid.",
        });
        return reply
          .status(problem.status)
          .type(PROBLEM_CONTENT_TYPE)
          .send(problem);
      }
      const selected = request.headers["x-organisation-id"];
      // The base is never used to leave the process: ownFetch serves it.
      const q: ApiSession = {
        baseUrl: "http://q-api.internal",
        accessToken,
        fetch: ownFetch,
        ...(typeof selected === "string" ? { organisationId: selected } : {}),
      };
      try {
        return await answer(q, request.params.runId);
      } catch (error: unknown) {
        // The run route's own refusal (not found, not theirs) is answered
        // as it was given; anything else is this route's failure.
        if (error instanceof ApiProblemError && error.problem !== undefined) {
          return reply
            .status(error.status)
            .type(PROBLEM_CONTENT_TYPE)
            .send(error.problem);
        }
        throw error;
      }
    };
  app.get<Params>(
    `${Q_RUNS_PATH}/:runId${Q_RUN_PREPARED_SUFFIX}`,
    { onRequest: withContext },
    handle(async (q, runId) =>
      QRunPreparedSchema.parse(
        await preparedOf(await getQRun(q, runId), () =>
          listPendingQApprovals(q),
        ),
      ),
    ),
  );
  // Reads only: the approval queue and one approval's bound content, both
  // the approval routes' own (the requested approver's). Nothing decided.
  app.get<Params>(
    `${Q_RUNS_PATH}/:runId${Q_RUN_REPLY_DRAFT_SUFFIX}`,
    { onRequest: withContext },
    handle(async (q, runId) =>
      QRunReplyDraftSchema.parse(
        await replyDraftOf(await getQRun(q, runId), {
          pending: () => listPendingQApprovals(q),
          approval: (approvalId) =>
            getQApproval(q, approvalId).catch(() => null),
        }),
      ),
    ),
  );
}
