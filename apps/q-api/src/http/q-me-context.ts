import type { FastifyInstance } from "fastify";

import {
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_ME_CONTEXT_PATH,
  QMeContextSchema,
  type QMeContext,
} from "@capital-q/contracts";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  requireActorContextOrPersonalHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * Who the person acts as (mobile phase 2, owner 4 Dec 2026): the first read
 * a phone makes, and the rule every web page applies. The person's own, by
 * the verified token; it takes no query and no body, so nothing a client
 * sends can name another person, company or organisation. A person with
 * no organisation yet is answered too (personal context): that is how a
 * new account learns it is NEW.
 *
 * `GET /v1/q/me/context` (reads and changes nothing)
 */
export type MeContextRead = (accessToken: string) => Promise<QMeContext>;

export function registerMeContextRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & {
    readonly identity?: ApplicationIdentityLookup | undefined;
    readonly read: MeContextRead;
  },
): void {
  const { identity } = dependencies;
  const withContext =
    identity === undefined
      ? requireActorContextHook(dependencies)
      : requireActorContextOrPersonalHook({ ...dependencies, identity });
  app.get(
    Q_ME_CONTEXT_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      const query = request.query;
      const noQuery =
        query === undefined ||
        query === null ||
        (typeof query === "object" && Object.keys(query).length === 0);
      if (accessToken === null || !noQuery) {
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
      return QMeContextSchema.parse(await dependencies.read(accessToken));
    },
  );
}
