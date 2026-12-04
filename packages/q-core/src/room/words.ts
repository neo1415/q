import {
  ASSUMPTION_STANDING_LABELS,
  type AssumptionDto,
  type DiscoveryReasonDto,
  type EvidenceStatus,
  type GateCriterionStanding,
  type InvestorGateFitDto,
  type TruthClass,
} from "@capital-q/contracts";

/**
 * The words the Q room cards share with the pages they summarise (moved
 * from the web, mobile phase 3): an assumption's three axes, an investor's
 * published gate in one line, and "what this investor looks for". One
 * vocabulary for the profile, the evidence board, the investor page and
 * Q's room card, on every client.
 */

// ---- An assumption's three axes (the profile card and the board) ------
/**
 * The words for an assumption's three axes, one vocabulary for the
 * profile card, the evidence board and Q's room card. Truth class and
 * evidence status are separate labels, never merged into one; Q's
 * inference is always said as Q's.
 */

export const TRUTH_WORDS: Readonly<Record<TruthClass, string>> = {
  VERIFIED: "Verified",
  USER_CLAIM: "Founder's claim",
  ESTIMATE: "Estimate",
  Q_INFERENCE: "Q's reading of the deck",
  UNKNOWN: "Not known yet",
};

export const EVIDENCE_WORDS: Readonly<Record<EvidenceStatus, string>> = {
  NO_EVIDENCE: "No evidence yet",
  SELF_REPORTED: "Self-reported",
  DOCUMENT_SUPPORTED: "Document supported",
  MULTI_SOURCE_SUPPORTED: "Several sources",
  EXTERNALLY_VERIFIED: "Externally verified",
  PLATFORM_VERIFIED: "Verified by Capital Q",
};

export const UNKNOWN_WORDS: Readonly<
  Record<NonNullable<AssumptionDto["unknownReason"]>, string>
> = {
  NOT_IN_DECK: "Not in the deck",
  UNCLEAR: "Unclear in the deck",
  CONTRADICTORY: "Figures disagree",
  NOT_SHARED: "Nothing shared with you covers this",
};

/** The labels shown beside a claim, in order. */
export function assumptionLabels(assumption: AssumptionDto): readonly string[] {
  if (assumption.standing === "UNKNOWN") {
    return [UNKNOWN_WORDS[assumption.unknownReason ?? "NOT_IN_DECK"]];
  }
  return [
    assumption.truthClass === null ? null : TRUTH_WORDS[assumption.truthClass],
    assumption.evidenceStatus === null
      ? null
      : EVIDENCE_WORDS[assumption.evidenceStatus],
    assumption.source,
  ].filter((label): label is string => label !== null);
}

export const standingWord = (assumption: AssumptionDto): string =>
  ASSUMPTION_STANDING_LABELS[assumption.standing];

export function claimLine(assumption: AssumptionDto): string {
  return assumption.value === null
    ? assumption.label
    : `${assumption.label}: ${assumption.value}`;
}

// ---- An investor's published gate, in one line ------------------------

/** "meets Seed or pre-seed, Fintech · not met: East Africa only · not known yet: raise". */
export function gateLine(gate: InvestorGateFitDto): string {
  const of = (standing: GateCriterionStanding) =>
    gate.criteria.filter((c) => c.standing === standing).map((c) => c.label);
  const parts = [
    of("MET").length === 0 ? null : `meets ${of("MET").join(", ")}`,
    of("NOT_MET").length === 0 ? null : `not met: ${of("NOT_MET").join(", ")}`,
    of("UNKNOWN").length === 0
      ? null
      : `not known yet: ${of("UNKNOWN").join(", ")}`,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? "no published criteria" : parts.join(" · ");
}

// ---- What this investor looks for (Q.05) ------------------------------

/**
 * "What this investor looks for" (Q.05; design
 * docs/design/2026-10-07/overdeliver, "investor"), as words.
 *
 * Built ONLY from what the investor publishes: their public profile (and
 * the founder's Discover reasons, which are computed against that public
 * profile) and their published GateQ criteria with the founder's own
 * standing on each (met / not met / not known yet), as the API computed
 * it. The private mandate never reaches this code: no field here can carry
 * it, and the API that fills it never reads it for a founder.
 *
 * Unknown is never a "no": a criterion the founder's profile cannot answer
 * reads "Not known yet" with what would answer it.
 */

export type LooksForStanding = "MET" | "NOT_MET" | "UNKNOWN";

export type LooksForRow = {
  readonly label: string;
  readonly standing: LooksForStanding;
  /** The founder's fit in words. */
  readonly words: string;
  readonly required: boolean;
};

export const STANDING_WORDS: Readonly<Record<LooksForStanding, string>> = {
  MET: "Met",
  NOT_MET: "Not met",
  UNKNOWN: "Not known yet",
};

type Dimension = InvestorGateFitDto["criteria"][number]["dimension"];

const SUBJECT: Readonly<Record<Dimension, string>> = {
  TAXONOMY: "sector",
  EXCLUDED_TAXONOMY: "sector",
  GEOGRAPHY: "location",
  STAGE: "stage",
  RAISE_SIZE: "raise",
  CHEQUE_COMPATIBILITY: "raise",
};

const ANSWER_WHERE: Readonly<Record<Dimension, string>> = {
  TAXONOMY: "Add your sectors to your profile.",
  EXCLUDED_TAXONOMY: "Add your sectors to your profile.",
  GEOGRAPHY: "Add where you are based to your profile.",
  STAGE: "Add your stage to your profile.",
  RAISE_SIZE: "Save your raise on Capital.",
  CHEQUE_COMPATIBILITY: "Save your raise on Capital.",
};

export function criterionWords(
  dimension: Dimension,
  standing: LooksForStanding,
): string {
  const subject = SUBJECT[dimension];
  if (standing === "UNKNOWN") {
    return `Your ${subject} isn't on your profile yet. ${ANSWER_WHERE[dimension]}`;
  }
  if (dimension === "EXCLUDED_TAXONOMY") {
    return standing === "MET"
      ? "Your sector is not one they exclude."
      : "Your sector is one they exclude.";
  }
  return standing === "MET"
    ? `Your ${subject} is within what they publish.`
    : `Your ${subject} is outside what they publish.`;
}

export function gateRows(gate: InvestorGateFitDto | null): LooksForRow[] {
  if (gate === null) return [];
  return gate.criteria.map((criterion) => ({
    label: criterion.label,
    standing: criterion.standing,
    words: criterionWords(criterion.dimension, criterion.standing),
    required: criterion.requiredness === "REQUIRED",
  }));
}

/**
 * Discover's reasons that are matches WITH the founder: each is a "met".
 * "Deploying now" is a fact about the investor, not a match with anyone,
 * and the hero already says it (live check 2026-10-16: it was the only
 * "match" ever listed). A topic the investor's gate already covers is
 * said there, once.
 */
export function profileRows(
  reasons: readonly DiscoveryReasonDto[],
  covered: readonly LooksForRow[] = [],
): LooksForRow[] {
  const said = new Set(covered.map((row) => row.label.toLowerCase()));
  const LABEL: Partial<Record<DiscoveryReasonDto["kind"], string>> = {
    STAGE_IN_RANGE: "Stage",
    SECTOR_MATCH: "Sector",
    GEOGRAPHY_MATCH: "Geography",
    BUSINESS_MODEL_MATCH: "Business model",
    CUSTOMER_TYPE_MATCH: "Customer type",
  };
  return reasons.flatMap((reason) => {
    const label = LABEL[reason.kind];
    return label === undefined || said.has(label.toLowerCase())
      ? []
      : [
          {
            label,
            standing: "MET" as const,
            words: reason.detail,
            required: false,
          },
        ];
  });
}

/** Where "Draft my application" goes: the gate's own form, or nowhere. */
export function draftHref(gate: InvestorGateFitDto | null): string | null {
  if (gate === null || !gate.acceptingApplications) return null;
  return `/g/${encodeURIComponent(gate.publicId)}`;
}

export function standingTally(rows: readonly LooksForRow[]): string {
  const met = rows.filter((row) => row.standing === "MET").length;
  const unknown = rows.filter((row) => row.standing === "UNKNOWN").length;
  const parts = [`You meet ${String(met)} of ${String(rows.length)}`];
  if (unknown > 0) parts.push(`${String(unknown)} not known yet`);
  return parts.join("; ");
}
