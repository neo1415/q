import type { FastifyInstance } from "fastify";

import {
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_EXPLORE_SEARCH_PATH,
  QExploreSearchQuerySchema,
  QExploreSearchResultSchema,
  type QExploreSearchResult,
} from "@capital-q/contracts";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  requireActorContextOrPersonalHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * Explore's search as one read for every client (mobile page loaders item
 * 12): q-core's `readExploreSearch` composes it from the Capital Q API's own
 * routes under the caller's verified token, so each owner decides what this
 * person may see; the text is input only. As on the web, a person not
 * yet in an organisation may search too (the index, without names).
 *
 * `GET /v1/q/explore/search?q=…` (reads and changes nothing)
 */
export type ExploreSearchRead = (input: {
  readonly accessToken: string;
  readonly organisationId?: string | undefined;
  readonly text: string;
}) => Promise<QExploreSearchResult>;

export function registerExploreSearchRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & {
    readonly identity?: ApplicationIdentityLookup | undefined;
    readonly read: ExploreSearchRead;
  },
): void {
  const { identity } = dependencies;
  const withContext =
    identity === undefined
      ? requireActorContextHook(dependencies)
      : requireActorContextOrPersonalHook({ ...dependencies, identity });
  app.get(
    Q_EXPLORE_SEARCH_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      const query = QExploreSearchQuerySchema.safeParse(request.query ?? {});
      if (accessToken === null || !query.success) {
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
      return QExploreSearchResultSchema.parse(
        await dependencies.read({
          accessToken,
          ...(typeof selected === "string" ? { organisationId: selected } : {}),
          text: query.data.q,
        }),
      );
    },
  );
}
