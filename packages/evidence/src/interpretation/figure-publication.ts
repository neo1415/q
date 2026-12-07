import type { CorrelationId } from "@capital-q/contracts";
import type { ActorContext } from "@capital-q/security";

import {
  COMPANY_FIGURE_CLAIM_KEY,
  publishableFigure,
  type ClaimAudience,
} from "../application/claim-audience.js";
import type { EvidenceService } from "../application/service.js";
import { ClaimIdSchema, type Claim } from "../contracts/index.js";
import { ClaimRevisionConflictError } from "../domain/errors.js";
import {
  figureLabelOf,
  figureValueOf,
  valueKey,
} from "./figure-contradiction.js";
import {
  claimDate,
  figureSeriesKey,
  statedFigureAmountWords,
  statedFigureDateWords,
  type StatedFigureValue,
} from "./stated-figure.js";

/**
 * A8 founder publish route (owner decision 116, ADR 0083): a founder shows
 * one of their company's figures to investors, labelled company-stated.
 *
 *   - The approval binds to {claimId, revisionId, value, asOf, audience}.
 *     If the figure changed since the card was made, nothing is written.
 *   - The audience is the network (network_visible) or one relationship
 *     (relationship_shared, bound to it). A withdrawal is a new revision
 *     back to founder_private; the publication stays in the history.
 *   - Refused, in plain words: a figure that is not CURRENT, a figure
 *     marked CONTRADICTORY or with another value open for the same date
 *     (publishing one side would pick a number for the investor), and a
 *     set that would let one audience see two of cash, burn and runway
 *     (any two give the third: the Context Firewall's combination rule,
 *     which the owner has not approved).
 *   - Investor scoring never reads a published figure (ADR 0083).
 */

export type FigurePublicationEvidence = Pick<
  EvidenceService,
  "listClaims" | "getClaim" | "reviseClaimAudience"
>;

/** Cash, burn and runway: any two of them reveal the third. */
const LIQUIDITY_KEYS: Readonly<Record<string, "cash" | "burn" | "runway">> = {
  "financial.cash_balance": "cash",
  "financial.cash": "cash",
  "financial.burn_rate": "burn",
  "financial.burn": "burn",
  "financial.runway_months": "runway",
  "financial.runway": "runway",
};
const LIQUIDITY_WORDS = {
  cash: "cash in the bank",
  burn: "burn",
  runway: "runway",
} as const;

const NETWORK_SCOPES: ReadonlySet<string> = new Set([
  "network_visible",
  "public_external",
]);

export type PublishAudience = Exclude<
  ClaimAudience,
  { readonly scope: "founder_private" }
>;

export type OwnFigure = {
  readonly claimId: string;
  readonly revisionId: string;
  readonly claimKey: string;
  readonly label: string;
  readonly value: StatedFigureValue;
  readonly valueWords: string;
  readonly asOf: string | null;
  readonly dateWords: string;
  readonly evidenceStatus: Claim["evidenceStatus"];
  /** Who reads it now: null while private to the company. */
  readonly publishedTo: PublishAudience | null;
  /** Why it cannot be published now, in plain words; null when it can. */
  readonly refusal: string | null;
};

const CONFLICT =
  "This figure has another value recorded for the same date. Settle which is right first, so investors aren't shown one side of it.";

const audienceOf = (claim: Claim): PublishAudience | null =>
  claim.companyPublished !== true
    ? null
    : claim.visibilityScope === "relationship_shared" &&
        typeof claim.sharedRelationshipId === "string"
      ? {
          scope: "relationship_shared",
          relationshipId: claim.sharedRelationshipId,
        }
      : { scope: "network_visible" };

const sameAudience = (a: PublishAudience | null, b: PublishAudience): boolean =>
  a !== null &&
  a.scope === b.scope &&
  (a.scope !== "relationship_shared" ||
    (b.scope === "relationship_shared" &&
      a.relationshipId === b.relationshipId));

/** Does `claim` reach `audience`? A network figure reaches every relationship too. */
function reaches(claim: Claim, audience: PublishAudience): boolean {
  if (claim.lifecycleStatus !== "CURRENT") return false;
  if (NETWORK_SCOPES.has(claim.visibilityScope)) return true;
  return (
    audience.scope === "relationship_shared" &&
    claim.visibilityScope === "relationship_shared" &&
    claim.sharedRelationshipId === audience.relationshipId
  );
}

/**
 * Why publishing `claim` to `audience` is refused, or null. Pure: the
 * company's own claims are passed in (as the actor reads them).
 */
export function figurePublicationRefusal(
  claims: readonly Claim[],
  claim: Claim,
  audience: PublishAudience,
): string | null {
  if (claim.lifecycleStatus === "CONTRADICTORY") return CONFLICT;
  if (!publishableFigure(claim) || figureValueOf(claim) === null) {
    return "Only a current figure your company stated can be shown to investors.";
  }
  const value = figureValueOf(claim);
  const series = figureSeriesKey(claim.claimKey);
  const asOf = claimDate(claim);
  const open = claims.some((other) => {
    if (other.id === claim.id) return false;
    if (
      other.lifecycleStatus !== "CURRENT" &&
      other.lifecycleStatus !== "CONTRADICTORY"
    ) {
      return false;
    }
    if (figureSeriesKey(other.claimKey) !== series) return false;
    if (claimDate(other) !== asOf) return false;
    const otherValue = figureValueOf(other);
    return (
      otherValue !== null &&
      value !== null &&
      valueKey(otherValue) !== valueKey(value)
    );
  });
  if (open) return CONFLICT;
  const kind = LIQUIDITY_KEYS[claim.claimKey];
  if (kind === undefined) return null;
  // Each audience the publication would reach: a network figure reaches
  // every relationship as well, so each relationship's own set counts.
  const audiences: PublishAudience[] =
    audience.scope === "network_visible"
      ? [
          audience,
          ...[
            ...new Set(
              claims
                .filter(
                  (other) =>
                    other.visibilityScope === "relationship_shared" &&
                    typeof other.sharedRelationshipId === "string",
                )
                .map((other) => other.sharedRelationshipId as string),
            ),
          ].map((relationshipId): PublishAudience => ({
            scope: "relationship_shared",
            relationshipId,
          })),
        ]
      : [audience];
  for (const target of audiences) {
    const shown = new Set<"cash" | "burn" | "runway">();
    for (const other of claims) {
      if (other.id === claim.id || !reaches(other, target)) continue;
      const otherKind = LIQUIDITY_KEYS[other.claimKey];
      if (otherKind !== undefined && otherKind !== kind) shown.add(otherKind);
    }
    if (shown.size > 0) {
      const already = [...shown]
        .map((one) => LIQUIDITY_WORDS[one])
        .join(" and ");
      return `Capital Q doesn't show cash in the bank, burn and runway together: any two of them reveal the third. Investors there can already see your ${already}, so your ${LIQUIDITY_WORDS[kind]} stays private.`;
    }
  }
  return null;
}

/** The company's figures the founder may show or has shown, newest date first. */
export async function listOwnFigures(
  evidence: Pick<EvidenceService, "listClaims">,
  actor: ActorContext,
  companyId: string,
): Promise<readonly OwnFigure[]> {
  const claims = await evidence.listClaims({
    actor,
    subject: { subjectType: "COMPANY", subjectId: companyId },
  });
  const out: OwnFigure[] = [];
  for (const claim of claims) {
    if (!COMPANY_FIGURE_CLAIM_KEY.test(claim.claimKey)) continue;
    if (
      claim.lifecycleStatus !== "CURRENT" &&
      claim.lifecycleStatus !== "CONTRADICTORY"
    ) {
      continue;
    }
    // Figures already shown to the network some other way (a seeded
    // listing) are not the founder's to publish or withdraw here.
    if (
      claim.companyPublished !== true &&
      NETWORK_SCOPES.has(claim.visibilityScope)
    ) {
      continue;
    }
    if (claim.truthClass !== "USER_CLAIM") continue;
    const value = figureValueOf(claim);
    if (value === null) continue;
    const asOf = claimDate(claim);
    const publishedTo = audienceOf(claim);
    out.push({
      claimId: claim.id,
      revisionId: claim.currentRevisionId,
      claimKey: figureSeriesKey(claim.claimKey),
      label: figureLabelOf(figureSeriesKey(claim.claimKey)),
      value,
      valueWords: statedFigureAmountWords(value),
      asOf,
      dateWords: statedFigureDateWords(asOf),
      evidenceStatus: claim.evidenceStatus,
      publishedTo,
      refusal: figurePublicationRefusal(
        claims,
        claim,
        publishedTo ?? { scope: "network_visible" },
      ),
    });
  }
  return out
    .sort(
      (a, b) =>
        (b.asOf ?? "").localeCompare(a.asOf ?? "") ||
        a.claimKey.localeCompare(b.claimKey),
    )
    .slice(0, OWN_FIGURES_MAX);
}

export const OWN_FIGURES_MAX = 60;

export type FigurePublicationOutcome = {
  readonly outcome:
    | "PUBLISHED"
    | "ALREADY_PUBLISHED"
    | "WITHDRAWN"
    | "ALREADY_WITHDRAWN"
    | "CHANGED"
    | "REFUSED";
  readonly claimId: string;
  /** For REFUSED: why, in plain words. */
  readonly reason: string | null;
};

/** The approved card's exact figure: the run writes nothing if it moved. */
export type FigurePublicationBinding = {
  readonly claimId: string;
  readonly revisionId: string;
  readonly value: StatedFigureValue;
  readonly asOf: string | null;
};

const ownClaim = async (
  evidence: Pick<EvidenceService, "getClaim">,
  actor: ActorContext,
  companyId: string,
  claimId: string,
): Promise<Claim | null> => {
  const id = ClaimIdSchema.safeParse(claimId);
  if (!id.success) return null;
  const read = await evidence
    .getClaim({ actor, claimId: id.data })
    .catch(() => null);
  return read === null ||
    read.claim.subjectType !== "COMPANY" ||
    read.claim.subjectId !== companyId
    ? null
    : read.claim;
};

/** Whether the claim still holds exactly the bound value and date. */
function bound(claim: Claim, binding: FigurePublicationBinding): boolean {
  const value = figureValueOf(claim);
  return (
    value !== null &&
    valueKey(value) === valueKey(binding.value) &&
    claimDate(claim) === binding.asOf
  );
}

/** The figure as the card would bind it, or null when it is not theirs. */
export async function ownFigureOf(
  evidence: Pick<EvidenceService, "getClaim">,
  actor: ActorContext,
  companyId: string,
  claimId: string,
): Promise<Claim | null> {
  return ownClaim(evidence, actor, companyId, claimId);
}

/**
 * Publishes one figure as approved. Safe to repeat: the same figure
 * already shown to the same audience answers ALREADY_PUBLISHED.
 */
export async function publishFigure(
  evidence: FigurePublicationEvidence,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly binding: FigurePublicationBinding;
    readonly audience: PublishAudience;
    readonly correlationId: CorrelationId;
    readonly idempotencyKey: string;
  },
): Promise<FigurePublicationOutcome> {
  const { actor, binding, audience } = command;
  const claim = await ownClaim(
    evidence,
    actor,
    command.companyId,
    binding.claimId,
  );
  const none = { claimId: binding.claimId, reason: null };
  if (claim === null) return { outcome: "CHANGED", ...none };
  if (sameAudience(audienceOf(claim), audience) && bound(claim, binding)) {
    return { outcome: "ALREADY_PUBLISHED", ...none };
  }
  if (
    claim.currentRevisionId !== binding.revisionId ||
    !bound(claim, binding)
  ) {
    return { outcome: "CHANGED", ...none };
  }
  const claims = await evidence.listClaims({
    actor,
    subject: { subjectType: "COMPANY", subjectId: command.companyId },
  });
  const refusal = figurePublicationRefusal(claims, claim, audience);
  if (refusal !== null) {
    return { outcome: "REFUSED", claimId: claim.id, reason: refusal };
  }
  try {
    await evidence.reviseClaimAudience({
      actor,
      correlationId: command.correlationId,
      idempotencyKey: command.idempotencyKey,
      input: {
        claimId: claim.id,
        expectedRevisionNumber: claim.currentRevisionNumber,
        audience,
        changeReason:
          audience.scope === "network_visible"
            ? "Published by the company to investors on Capital Q (company-stated)."
            : "Published by the company to one investor relationship (company-stated).",
      },
    });
  } catch (error: unknown) {
    if (error instanceof ClaimRevisionConflictError) {
      return { outcome: "CHANGED", ...none };
    }
    throw error;
  }
  return { outcome: "PUBLISHED", ...none };
}

/** Withdraws one published figure: a new revision back to founder_private. */
export async function withdrawFigurePublication(
  evidence: FigurePublicationEvidence,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly claimId: string;
    readonly correlationId: CorrelationId;
    readonly idempotencyKey: string;
  },
): Promise<FigurePublicationOutcome> {
  const { actor } = command;
  const none = { claimId: command.claimId, reason: null };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const claim = await ownClaim(
      evidence,
      actor,
      command.companyId,
      command.claimId,
    );
    if (claim === null) return { outcome: "CHANGED", ...none };
    if (claim.companyPublished !== true) {
      return { outcome: "ALREADY_WITHDRAWN", ...none };
    }
    try {
      await evidence.reviseClaimAudience({
        actor,
        correlationId: command.correlationId,
        idempotencyKey: command.idempotencyKey,
        input: {
          claimId: claim.id,
          expectedRevisionNumber: claim.currentRevisionNumber,
          audience: { scope: "founder_private" },
          changeReason:
            "Withdrawn by the company: private to the company again. What investors already saw cannot be recalled.",
        },
      });
      return { outcome: "WITHDRAWN", ...none };
    } catch (error: unknown) {
      if (!(error instanceof ClaimRevisionConflictError)) throw error;
    }
  }
  return { outcome: "CHANGED", ...none };
}
