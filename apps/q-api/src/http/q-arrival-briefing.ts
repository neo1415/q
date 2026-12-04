import type { FastifyInstance, InjectOptions } from "fastify";

import {
  ArrivalBriefingRequestSchema,
  ArrivalBriefingSchema,
  createProblemDetails,
  PROBLEM_CONTENT_TYPE,
  Q_ARRIVAL_BRIEFING_PATH,
  type ArrivalBriefing,
  type ArrivalBriefingRequest,
} from "@capital-q/contracts";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * The arrival briefing as one read for every client (mobile phase 2, owner
 * decision 4 Dec 2026): the web's /api/q-arrival and a phone ask this.
 * The person's own, by the verified token; the body only carries what the
 * device remembers (what it showed, what it dismissed, its language).
 *
 * `POST /v1/q/arrival/briefing` (reads and changes nothing)
 */
export type ArrivalBriefingAssembler = (input: {
  readonly accessToken: string;
  readonly request: ArrivalBriefingRequest;
  /** The Q API's own routes, answered in process under the same token. */
  readonly ownFetch: typeof fetch;
  readonly timings: Record<string, number>;
}) => Promise<ArrivalBriefing>;

const HOP_HEADERS = new Set([
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
]);

/**
 * A fetch over Fastify's `inject`: a request to this app's own route, with
 * the caller's headers (their bearer token), through every hook a network
 * request passes (authentication, the workspace gate, the rate limit, the
 * Context Firewall in the handler). Only a path on this app is reachable.
 */
export function injectFetch(app: FastifyInstance): typeof fetch {
  return async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      if (!HOP_HEADERS.has(key)) headers[key] = value;
    });
    const method = (init?.method ?? "GET").toUpperCase();
    const options: InjectOptions = {
      method: method as NonNullable<InjectOptions["method"]>,
      url: `${url.pathname}${url.search}`,
      headers,
      ...(typeof init?.body === "string" ? { payload: init.body } : {}),
    };
    const reply = await app.inject(options);
    const responseHeaders = new Headers();
    for (const [key, value] of Object.entries(reply.headers)) {
      if (value === undefined || HOP_HEADERS.has(key)) continue;
      responseHeaders.set(
        key,
        Array.isArray(value) ? value.join(", ") : String(value),
      );
    }
    const empty = reply.statusCode === 204 || reply.statusCode === 304;
    return new Response(empty ? null : reply.payload, {
      status: reply.statusCode,
      headers: responseHeaders,
    });
  };
}

export function registerArrivalBriefingRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies & {
    readonly assemble: ArrivalBriefingAssembler;
  },
): void {
  const withContext = requireActorContextHook(dependencies);
  const ownFetch = injectFetch(app);
  app.post(
    Q_ARRIVAL_BRIEFING_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const body = ArrivalBriefingRequestSchema.safeParse(request.body);
      const header = request.headers.authorization;
      const accessToken = extractBearerToken(
        typeof header === "string" ? header : undefined,
      );
      if (!body.success || accessToken === null) {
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
      const started = Date.now();
      const timings: Record<string, number> = {};
      const briefing = await dependencies.assemble({
        accessToken,
        request: body.data,
        ownFetch,
        timings,
      });
      // Read names and milliseconds only: no content and no ids.
      request.log.info(
        {
          totalMs: Date.now() - started,
          cards: briefing.cards.length,
          reads: Object.fromEntries(
            Object.entries(timings).filter(([name]) => !name.includes(":")),
          ),
        },
        "arrival briefing read",
      );
      return ArrivalBriefingSchema.parse(briefing);
    },
  );
}
