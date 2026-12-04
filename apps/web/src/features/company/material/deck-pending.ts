// Shared with the arrival briefing the Q API assembles (mobile phase 2).
export { deckReviewHref, pendingDeckSections } from "@capital-q/q-core/arrival";

/** "Confirm 6 deck sections…": what the founder can do about it, in words. */
export function deckReviewLine(pending: number): string {
  return pending === 1
    ? "Confirm 1 deck section: investors see it as unconfirmed, and your Investability stays an early read, until you do."
    : `Confirm ${String(pending)} deck sections: investors see them as unconfirmed, and your Investability stays an early read, until you do.`;
}

export const DECK_REVIEW_TITLE = "Confirm Q's reading of your deck";
