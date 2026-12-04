import type { FastifyInstance } from "fastify";

import { ApiProblemError } from "@capital-q/api-client";
import {
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_ROOM_CARD_PATH,
  QRoomCardParamsSchema,
  QRoomCardQuerySchema,
  QRoomCardViewSchema,
  type QRoomCardView,
  type QRoomObject,
} from "@capital-q/contracts";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";
import { injectFetch } from "./q-arrival-briefing.js";

/**
 * A Q room card's content as one read for every client (mobile phase 3,
 * owner 4 Dec 2026): the web's room and a phone ask this. The card is
 * filled by q-core's `readRoomCard` from the pages' own reads under the
 * caller's verified token; the path's kind and id, and the title, are
 * input only, never proof. A card the person may not see, a record that
 * does not exist and an owner's refusal are the same 404, with nothing of
 * the owner's answer passed on (no counts, no reasons).
 *
 * `GET /v1/q/room/cards/:object/:id?title=…` (reads and changes nothing)
 */
export type RoomCardRead = (input: {
  readonly accessToken: string;
  readonly organisationId?: string | undefined;
  readonly request: {
    readonly object: QRoomObject;
    readonly id: string;
    readonly title: string;
  };
  readonly ownFetch: typeof fetch;
}) => Promise<QRoomCardView | null>;

export function registerRoomCardRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & { readonly read: RoomCardRead },
): void {
  const withContext = requireActorContextHook(dependencies);
  const ownFetch = injectFetch(app);
  app.get(
    Q_ROOM_CARD_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      const params = QRoomCardParamsSchema.safeParse(request.params);
      const query = QRoomCardQuerySchema.safeParse(request.query);
      if (accessToken === null || !params.success || !query.success) {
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
      const notAvailable = () => {
        const problem = createProblemDetails({
          code: "RESOURCE_NOT_FOUND",
          requestId: request.id,
          detail: "This isn't available to you here.",
        });
        return reply
          .status(problem.status)
          .type(PROBLEM_CONTENT_TYPE)
          .send(problem);
      };
      const selected = request.headers["x-organisation-id"];
      try {
        const view = await dependencies.read({
          accessToken,
          ...(typeof selected === "string" ? { organisationId: selected } : {}),
          request: { ...params.data, title: query.data.title },
          ownFetch,
        });
        return view === null ? notAvailable() : QRoomCardViewSchema.parse(view);
      } catch (error: unknown) {
        // An owner's refusal or absence (not found, not theirs, not allowed,
        // no context) is this card's absence; its detail is never passed on.
        if (
          error instanceof ApiProblemError &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 429
        ) {
          return notAvailable();
        }
        throw error;
      }
    },
  );
}
