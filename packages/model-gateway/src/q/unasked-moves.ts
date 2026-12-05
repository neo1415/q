import type { QResultBlock } from "@capital-q/contracts";
import { asksForDrawing, asksForMove } from "@capital-q/q-core";

/** What Q draws in place: the answer IS the object, shown where they are. */
const DRAWN: ReadonlySet<QResultBlock["kind"]> = new Set([
  "MAP",
  "CHART",
  "TABLE",
  "TIMELINE",
]);

/** Intents that take the person off the page they are on. */
const MOVES: ReadonlySet<string> = new Set([
  "NAVIGATE",
  "OPEN_COMPANY",
  "OPEN_RECORD_PAGE",
  "OPEN_SETTINGS",
  "OPEN_SETUP",
]);

/**
 * Owner 2026-10-15 ("I asked for a map, it showed the map ... but
 * immediately switched to the profile of that company"): an answer that
 * draws something, or answers a request to see something drawn, never
 * also moves the person away unless their own words asked to go. Hosted,
 * the model drew a MAP and called open_page in the same turn; the screen
 * followed the move and the map was gone the moment it landed.
 *
 * Code, from the person's words: the move is dropped, the drawing stays.
 * A move they asked for ("open Tensorgate and show me a chart") is kept.
 */
export function withoutUnaskedMoves(
  blocks: readonly QResultBlock[],
  asked: string,
): QResultBlock[] {
  const draws =
    blocks.some((block) => DRAWN.has(block.kind)) || asksForDrawing(asked);
  if (!draws || asksForMove(asked)) return [...blocks];
  return blocks.filter(
    (block) => block.kind !== "UI_INTENT" || !MOVES.has(block.intent.kind),
  );
}

/** Live 2026-10-30: a yes to an offer code did not record moves nothing. */
export const UNRECORDED_OFFER_MOVE =
  "They said yes to something your last answer offered, but where it would take them was not recorded, so their screen does not move this turn. Answer here, in place, from what you hold; do not say you are opening or taking them anywhere.";

/**
 * Live 5 Dec 2026 (run 1efbe6dc, "show me the companies I saved" opened
 * the first saved company): the reading named one of their own sets
 * (QAnswerRequest.setPlace), so no tool opens one record or page of it;
 * whether the set's page comes up is code's.
 */
export const SET_PLACE_MOVE =
  "They asked to see one of their own lists, not one record: no record or page opens from a tool this turn, and the list's own page is code's to bring up. Answer here, naming what the list holds; never say you opened or are opening a record or page.";

/**
 * Live 2026-10-30: whether a tool's authorised result would move the
 * person's screen (its clientAction is a move). Used to refuse a move on a
 * turn that took Q up on an offer code did not record, where any
 * destination would be a guess at what was offered.
 */
export function carriesScreenMove(data: unknown): boolean {
  if (typeof data !== "object" || data === null) return false;
  const action = (data as { readonly clientAction?: unknown }).clientAction;
  if (typeof action !== "object" || action === null) return false;
  const kind = (action as { readonly kind?: unknown }).kind;
  return typeof kind === "string" && MOVES.has(kind);
}

/**
 * The runs whose screen no tool result moves (bounded, in memory), each
 * with what the model is told when a tool's result would move it: a yes
 * to an offer code did not record, or a set the reading named.
 */
export function createUnmovedRuns(limit = 256) {
  const runs = new Map<string, string>();
  return {
    mark(request: {
      readonly runId: string;
      readonly offerTakenUnrecorded?: true | undefined;
      readonly setPlace?: string | undefined;
    }): void {
      const why =
        request.offerTakenUnrecorded === true
          ? UNRECORDED_OFFER_MOVE
          : request.setPlace === undefined
            ? null
            : SET_PLACE_MOVE;
      if (why === null) return;
      runs.set(request.runId, why);
      const [oldest] = runs.keys();
      if (runs.size > limit && oldest !== undefined) runs.delete(oldest);
    },
    /** C3: a yes to an offer code holds no record of acts on nothing. */
    offerUnrecorded: (runId: string): boolean =>
      runs.get(runId) === UNRECORDED_OFFER_MOVE,
    /** The refusal for a tool result that would move their screen; null: none. */
    refusal(
      runId: string,
      result: { readonly ok: boolean; readonly data?: unknown },
    ): string | null {
      const why = runs.get(runId);
      return why !== undefined && result.ok && carriesScreenMove(result.data)
        ? why
        : null;
    },
  };
}
