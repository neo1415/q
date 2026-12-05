import {
  Q_ME_CONTEXT_PATH,
  QMeContextSchema,
  type QOwnContext,
} from "@capital-q/contracts";

/**
 * Who the caller acts as (founder of a company, investor, or neither), as
 * the Q API's `GET /v1/q/me/context` answers it: the rule every web page
 * and a phone apply (mobile page loaders item 15, for the GateQ form's
 * prefill). The same read the web makes, carrying ONLY the caller's own
 * bearer and organisation selection; no service credential passes here.
 *
 * Null when it is unconfigured or could not be read: unknown, never NONE.
 */
export type QMeContextRead = (
  headers: Readonly<Record<string, string>>,
) => Promise<QOwnContext | null>;

export function createQMeContextRead(options: {
  readonly baseUrl: string | undefined;
  readonly timeoutMs?: number;
  readonly fetch?: typeof globalThis.fetch;
}): QMeContextRead {
  const base = options.baseUrl?.replace(/\/$/, "");
  const timeoutMs = options.timeoutMs ?? 15_000;
  const call: typeof globalThis.fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  return async (headers) => {
    if (base === undefined) return null;
    try {
      const response = await call(`${base}${Q_ME_CONTEXT_PATH}`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) return null;
      return QMeContextSchema.parse(await response.json()).context;
    } catch {
      return null;
    }
  };
}
