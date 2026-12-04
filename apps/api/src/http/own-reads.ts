import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { PROBLEM_CONTENT_TYPE } from "@capital-q/contracts";

/**
 * Reads of this app's own routes, in process, as the caller (mobile
 * 2026-12-04): a composition (relationship digests, a relationship's
 * record) asks each owning route under the caller's own token and
 * organisation selection, so every owner's authorization runs exactly as
 * it does for a direct call. Nothing else is carried in.
 */

/** A read of this app's own route refused or failed. */
export class OwnReadError extends Error {
  readonly status: number;
  readonly body: string;
  readonly contentType: string | undefined;
  constructor(status: number, body: string, contentType: string | undefined) {
    super(`OWN_READ_${String(status)}`);
    this.name = "OwnReadError";
    this.status = status;
    this.body = body;
    this.contentType = contentType;
  }
}

/** The owner refused (4xx): not theirs, or not there. */
export const ownReadRefused = (error: unknown): boolean =>
  error instanceof OwnReadError && error.status < 500;

/** Only the caller's own credentials and selection are carried in. */
const CARRIED = ["authorization", "x-organisation-id"] as const;

export type OwnRead = <T>(
  url: string,
  schema: { readonly parse: (value: unknown) => T },
) => Promise<T>;

export function ownReader(
  app: FastifyInstance,
  request: FastifyRequest,
): OwnRead {
  const headers: Record<string, string> = {};
  for (const name of CARRIED) {
    const value = request.headers[name];
    if (typeof value === "string") headers[name] = value;
  }
  return async <T>(
    url: string,
    schema: { readonly parse: (value: unknown) => T },
  ): Promise<T> => {
    const reply = await app.inject({ method: "GET", url, headers });
    if (reply.statusCode !== 200) {
      const type = reply.headers["content-type"];
      throw new OwnReadError(
        reply.statusCode,
        reply.body,
        typeof type === "string" ? type : undefined,
      );
    }
    return schema.parse(JSON.parse(reply.body));
  };
}

/** A refusal is answered as its owner gave it; anything else is rethrown. */
export function replyOwnRefusal(
  reply: FastifyReply,
  error: unknown,
): FastifyReply {
  if (error instanceof OwnReadError && error.status < 500) {
    return reply
      .status(error.status)
      .type(error.contentType ?? PROBLEM_CONTENT_TYPE)
      .send(error.body);
  }
  throw error;
}

export const segment = (value: string) => encodeURIComponent(value);
