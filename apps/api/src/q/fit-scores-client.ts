import {
  FIT_COMPANIES_PATH,
  FIT_IDS_MAX,
  FitProfileListDtoSchema,
  type CompanyScoresDto,
} from "@capital-q/contracts";

/**
 * The company scores (ADR 0074) the Q API gives one reader, for the
 * pipeline's ranked orders (mobile page loaders, 5 Dec 2026; the web read
 * them itself). The same read the web makes, `GET /v1/fit/companies?ids=`,
 * carrying ONLY the caller's own bearer and organisation selection, the
 * way the onboarding interviewer client reaches q-api: q-api decides what
 * this person may see (mandate fit, premium Unicorn Potential). No service
 * credential passes through here, and nothing is computed from the scores
 * but an order.
 *
 * A company the Q API did not answer for simply has none (it ranks last);
 * a failed or unconfigured read is "none known", never an error.
 */
export type QFitScores = (
  headers: Readonly<Record<string, string>>,
  companyIds: readonly string[],
) => Promise<readonly CompanyScoresDto[]>;

export function createQFitScores(options: {
  readonly baseUrl: string | undefined;
  readonly timeoutMs?: number;
  readonly fetch?: typeof globalThis.fetch;
}): QFitScores {
  const base = options.baseUrl?.replace(/\/$/, "");
  const timeoutMs = options.timeoutMs ?? 15_000;
  const call: typeof globalThis.fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  return async (headers, companyIds) => {
    const ids = [...new Set(companyIds)];
    if (base === undefined || ids.length === 0) return [];
    const batches: string[][] = [];
    for (let at = 0; at < ids.length; at += FIT_IDS_MAX) {
      batches.push(ids.slice(at, at + FIT_IDS_MAX));
    }
    const read = await Promise.all(
      batches.map(async (batch) => {
        try {
          const response = await call(
            `${base}${FIT_COMPANIES_PATH}?ids=${encodeURIComponent(batch.join(","))}`,
            { headers, signal: AbortSignal.timeout(timeoutMs) },
          );
          if (!response.ok) return [];
          return FitProfileListDtoSchema.parse(await response.json()).items;
        } catch {
          return [];
        }
      }),
    );
    return read
      .flat()
      .flatMap((item) => (item.scores === undefined ? [] : [item.scores]));
  };
}
