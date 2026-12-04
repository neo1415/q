import type { FastifyInstance } from "fastify";

import {
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_SEARCH_PALETTE_PATH,
  QSearchPaletteQuerySchema,
  QSearchPaletteResultSchema,
  type QSearchPaletteResult,
} from "@capital-q/contracts";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  requireActorContextOrPersonalHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * The search palette as one read for every client (mobile, 4 Dec 2026):
 * the web's palette and a phone ask this. q-core's `readSearchPalette`
 * composes it from the Capital Q API's own routes under the caller's
 * verified token, so each owner decides what this person may see; the
 * text is input only. A person not yet in an organisation may search too
 * (a whole @handle), as on the web.
 *
 * `GET /v1/q/search/palette?q=…` (reads and changes nothing)
 */
export type SearchPaletteRead = (input: {
  readonly accessToken: string;
  readonly organisationId?: string | undefined;
  readonly text: string;
}) => Promise<QSearchPaletteResult>;

export function registerSearchPaletteRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & {
    readonly identity?: ApplicationIdentityLookup | undefined;
    readonly read: SearchPaletteRead;
  },
): void {
  const { identity } = dependencies;
  const withContext =
    identity === undefined
      ? requireActorContextHook(dependencies)
      : requireActorContextOrPersonalHook({ ...dependencies, identity });
  app.get(
    Q_SEARCH_PALETTE_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      const query = QSearchPaletteQuerySchema.safeParse(request.query ?? {});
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
      return QSearchPaletteResultSchema.parse(
        await dependencies.read({
          accessToken,
          ...(typeof selected === "string" ? { organisationId: selected } : {}),
          text: query.data.q,
        }),
      );
    },
  );
}
