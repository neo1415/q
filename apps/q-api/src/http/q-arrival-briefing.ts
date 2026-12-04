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
import { ActorContextRequiredError } from "@capital-q/security";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";
import { extractBearerToken } from "@capital-q/security/supabase";

import {
  requireActorContextHook,
  requireActorContextOrPersonalHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * The arrival briefing as one read for every client (mobile phase 2, owner
 * decision 4 Dec 2026): the web's /api/q-arrival and a phone ask this.
 * The person's own, by the verified token; the body only carries what the
 * device remembers (what it showed, what it dismissed, its language).
 *
 * With `home`, the answer also carries Home's block (page loaders item 1):
 * who is arriving, the greeting's facts, the starters and Q's briefing
 * facts. Home's block alone (`home.only`) is also answered for a person
 * with no organisation yet (personal context), since that is how a new
 * account learns it is FIRST_TIME; the full briefing still needs one.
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
    /** Given: a person with no organisation is answered Home's block alone. */
    readonly identity?: ApplicationIdentityLookup | undefined;
  },
): void {
  const { identity } = dependencies;
  const withContext =
    identity === undefined
      ? requireActorContextHook(dependencies)
      : requireActorContextOrPersonalHook({ ...dependencies, identity });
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
      // A personal context (no organisation) reads Home's block alone; the
      // full briefing is refused as the strict hook refused it before.
      if (
        request.actorContext?.organisationId === undefined &&
        body.data.home?.only !== true
      ) {
        throw new ActorContextRequiredError();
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
