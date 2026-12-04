import {
  investorDimensionMatches,
  investorReachOf,
  NO_PUBLISHED_FOCUS,
  publishedFocusOf,
  type DiscoveryReasonDto,
  type InvestorDimensionMatchesDto,
  type InvestorGateFitDto,
  type InvestorReach,
  type PublicCardDto,
  type PublishedFitDto,
  type PublishedFocusDto,
} from "@capital-q/contracts";

import type { MatchState } from "./match-marks";

/**
 * What an investor publishes, read for a founder (ADR 0023; app prototypes
 * "investors" and "investor", 2026-10-20). The API composes it (mobile
 * loaders, audit item 3: `publishedFocus`, `gate`, `matches` and `reach`
 * on every founder-facing investor read), from the investor's Q Card as a
 * participant reads it, their published GateQ criteria with the founder's
 * own standing, and Discover's declared-profile reasons. The rules live in
 * contracts (discovery-reads.ts) so the server and every client agree;
 * this file only words them. Absent stays absent: an empty list is "not
 * published", never "none", and an unanswered criterion is "not known
 * yet", never a no.
 */

export type PublishedMandate = PublishedFocusDto;

export const NOTHING_PUBLISHED: PublishedMandate = NO_PUBLISHED_FOCUS;

/** The focus as the API sent it; nothing composed reads as nothing published. */
export function focusOf(
  published: PublishedFocusDto | undefined,
): PublishedMandate {
  return published ?? NOTHING_PUBLISHED;
}

/** For a design fixture holding a card: the same rule the API applies. */
export function publishedMandate(card: PublicCardDto | null): PublishedMandate {
  return publishedFocusOf(card);
}

/** True when the investor has put any of their focus on their card. */
export function hasPublishedFocus(mandate: PublishedMandate): boolean {
  return (
    mandate.stages.length +
      mandate.sectors.length +
      mandate.geographies.length +
      mandate.businessModels.length +
      mandate.customerTypes.length +
      mandate.lookFor.length >
      0 || mandate.cheque !== null
  );
}

function joined(items: readonly string[]): string | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0] ?? null;
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;
}

/** "Seed and Series A. Security and Infrastructure." Null: none published. */
export function focusLine(mandate: PublishedMandate): string | null {
  const parts = [joined(mandate.stages), joined(mandate.sectors)].filter(
    (part): part is string => part !== null,
  );
  return parts.length === 0 ? null : `${parts.join(". ")}.`;
}

/** "Seed, Security, United Kingdom." for the sheet; null when nothing. */
export function looksForSentence(mandate: PublishedMandate): string | null {
  const parts = [
    joined(mandate.stages),
    joined(mandate.sectors),
    joined(mandate.geographies),
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : `${parts.join(", ")}.`;
}

export type MatchDimension = "STAGE" | "SECTOR" | "GEOGRAPHY";
export const MATCH_DIMENSIONS: readonly MatchDimension[] = [
  "STAGE",
  "SECTOR",
  "GEOGRAPHY",
];
export const DIMENSION_WORDS: Readonly<Record<MatchDimension, string>> = {
  STAGE: "Stage",
  SECTOR: "Sector",
  GEOGRAPHY: "Geography",
};

const MARK: Readonly<Record<InvestorDimensionMatchesDto["stage"], MatchState>> =
  {
    MET: "ok",
    NOT_MET: "no",
    PARTLY: "part",
    UNKNOWN: "unk",
  };

/** The API's three standings as marks; not composed reads as not known. */
export function matchMarks(
  matches: InvestorDimensionMatchesDto | undefined,
): Readonly<Record<MatchDimension, MatchState>> {
  return {
    STAGE: MARK[matches?.stage ?? "UNKNOWN"],
    SECTOR: MARK[matches?.sector ?? "UNKNOWN"],
    GEOGRAPHY: MARK[matches?.geography ?? "UNKNOWN"],
  };
}

/** For a design fixture: the same rule the API applies, as marks. */
export function dimensionMatches(
  gate: InvestorGateFitDto | null,
  reasons: readonly DiscoveryReasonDto[],
  published?: PublishedFitDto,
): Readonly<Record<MatchDimension, MatchState>> {
  return matchMarks(investorDimensionMatches(gate, reasons, published));
}

/** How a founder can reach them, from their own choices only. */
export type Reach = InvestorReach;

/** For a design fixture: the same rule the API applies. */
export function reachOf(
  inbound: "CLOSED" | "QUALIFIED" | "OPEN" | null | undefined,
  gate: InvestorGateFitDto | null,
): Reach {
  return investorReachOf(inbound, gate);
}

export const REACH_WORDS: Readonly<Record<Reach, string>> = {
  GATE: "Apply via GateQ",
  OPEN: "Open to founders",
  QUALIFIED: "Only companies that fit their mandate",
  CLOSED: "Not taking requests",
  NOT_STATED: "Hasn’t said how to reach them",
};

/** Where the "Apply via GateQ" press goes: their gate's own form. */
export function gateHref(gate: InvestorGateFitDto | null): string | null {
  if (gate === null || !gate.acceptingApplications) return null;
  return `/g/${encodeURIComponent(gate.publicId)}`;
}
