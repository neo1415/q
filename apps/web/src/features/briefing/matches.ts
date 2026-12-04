import type {
  ArrivalMatch,
  ArrivalMatches,
  FitBand,
} from "@capital-q/contracts";

/**
 * Investor arrival (audit E-02; Zino 2026-10-08: "as an investor it
 * notices new companies that meet my mandate, tells me all of them and
 * gives its opinion"). The companies come from their own precomputed
 * slate (deterministic, declared-mandate ranking); Q's take is written by
 * code from the fit profile's own reasons and unknowns. No model, no
 * number, no percentage: fit with a mandate is said as fit, never as a
 * view on the business (Fit ≠ Business Quality).
 */

// The new matches and Q's take on each are shared with the arrival
// briefing the Q API assembles (mobile phase 2): one rule, in q-core.
export type { ArrivalMatch, ArrivalMatches } from "@capital-q/contracts";
export {
  ARRIVAL_MATCHES_MAX,
  FIT_IS_NOT_QUALITY,
  matchOpinion,
  newMatchesFor,
} from "@capital-q/q-core/arrival";

function list(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

const BAND_ORDER: readonly FitBand[] = [
  "STRONG_FIT",
  "GOOD_FIT",
  "PARTIAL_FIT",
  "WEAK_FIT",
  "NOT_ENOUGH_INFORMATION",
  "OUTSIDE_MANDATE",
];

const NUMBER_WORDS = [
  "No",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
];

/** What Q says about the new matches, all of them by name (up to six). */
export function matchesWords(matches: ArrivalMatches | null): string | null {
  if (matches === null || matches.items.length === 0) return null;
  const count =
    matches.total <= 10
      ? (NUMBER_WORDS[matches.total] ?? String(matches.total))
      : String(matches.total);
  const fresh = matches.label === "SINCE_LAST_VISIT" ? "new " : "";
  const head =
    matches.total === 1
      ? `${matches.label === "SINCE_LAST_VISIT" ? "A new company" : "One company in your feed"} fits your mandate: ${matches.items[0]?.name ?? ""}.`
      : `${count} ${fresh}companies in your feed fit your mandate: ${list(matches.items.map((item) => item.name))}${matches.total > matches.items.length ? ", and more" : ""}.`;
  const best = bestFit(matches);
  const strongest =
    best === null
      ? null
      : `${best.name} fits best. ${best.take.split(". ")[0]?.replace(/\.$/u, "") ?? ""}.`;
  return [head, strongest].filter((part) => part !== null).join(" ");
}

/**
 * The best fit, only when it is a real fit (D10, 2026-10-12): ordered as Q
 * and Discover order (fit-order.v1): the canonical score out of 10 first,
 * then the band, then the slate's own order. A tie at the top is not a
 * "best", so nothing is claimed (null). Shared by every language.
 */
export function bestFit(matches: ArrivalMatches): ArrivalMatch | null {
  const ordered = [...matches.items].sort(
    (a, b) =>
      (b.score ?? -1) - (a.score ?? -1) ||
      BAND_ORDER.indexOf(a.band ?? "NOT_ENOUGH_INFORMATION") -
        BAND_ORDER.indexOf(b.band ?? "NOT_ENOUGH_INFORMATION"),
  );
  const [best, next] = ordered;
  const tiedAtTop =
    best !== undefined &&
    next !== undefined &&
    best.band === next.band &&
    (best.score ?? null) === (next.score ?? null);
  return best !== undefined &&
    matches.items.length > 1 &&
    !tiedAtTop &&
    (best.band === "STRONG_FIT" || best.band === "GOOD_FIT")
    ? best
    : null;
}

const SEEN_KEY = "cq.arrival.seen-matches";
const SEEN_MAX = 200;

/** What earlier arrivals on this browser showed; null: none remembered. */
export function readSeenMatches(): ReadonlySet<string> | null {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === "string"))
      : null;
  } catch {
    return null;
  }
}

/** Remembers what this arrival showed (a per-browser convenience only). */
export function rememberSeenMatches(ids: readonly string[]): void {
  try {
    const before = readSeenMatches() ?? new Set<string>();
    const next = [...new Set([...ids, ...before])].slice(0, SEEN_MAX);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    // Not remembered: the next arrival says "in your feed", not "new".
  }
}
