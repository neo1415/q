import {
  investorDimensionMatches,
  investorReachOf,
  publishedFocusOf,
  type DiscoveryReasonDto,
  type IncomingInterestInvestorViewDto,
  type InvestorDimensionMatchesDto,
  type InvestorGateFitDto,
  type InvestorReach,
  type PublicCardDto,
  type PublishedFitDto,
  type PublishedFocusDto,
} from "@capital-q/contracts";
import {
  publishedFitOf,
  type FounderFacts,
} from "@capital-q/investor-onboarding";
import type { ActorContext } from "@capital-q/security";

/**
 * A founder's read of investors, composed on the server (mobile loaders,
 * audit item 3; ADR 0023, QO-42): for investors the discovery context
 * ALREADY found visible to this founder, what each publishes (their Q Card
 * at the participant audience), their published gate with the founder's
 * own standing, and the three dimension standings and reach derived from
 * those. One card batch, one gate batch and one read of the founder's own
 * company per call, never one round trip per investor.
 *
 * Context Firewall: nothing here reads an investor's mandate; the gate and
 * the card are what they published. The founder's company is resolved
 * from the verified actor, never from the request.
 */

export type InvestorFounderViewPorts = {
  /** Many investors' live cards (participant audience) in one call. */
  readonly investorCards?:
    | ((
        investorOrganisationIds: readonly string[],
      ) => Promise<ReadonlyMap<string, PublicCardDto>>)
    | undefined;
  /** One investor's card; used only when the batch read is not composed. */
  readonly investorCard?:
    | ((investorOrganisationId: string) => Promise<PublicCardDto | null>)
    | undefined;
  /** Published gates checked for the actor's OWN company (one batch). */
  readonly investorGates?:
    | ((
        actor: ActorContext,
        investorOrganisationIds: readonly string[],
      ) => Promise<readonly InvestorGateFitDto[]>)
    | undefined;
  readonly founderFacts?:
    ((actor: ActorContext) => Promise<FounderFacts | null>) | undefined;
};

/** A visible investor, as the discovery read returned it. */
export type VisibleInvestor = {
  readonly investorOrganisationId: string;
  readonly inboundPreference?: string | null | undefined;
  readonly reasons: readonly DiscoveryReasonDto[];
};

export type InvestorFounderView = {
  readonly publishedFit?: PublishedFitDto;
  readonly publishedFocus: PublishedFocusDto;
  /** Absent when the gates read is not composed or failed. */
  readonly gate?: InvestorGateFitDto | null;
  readonly matches: InvestorDimensionMatchesDto;
  readonly reach: InvestorReach;
};

/** Card reads at once when only the single read is composed. */
const CARD_READS_AT_ONCE = 8;

async function cardsOf(
  ports: InvestorFounderViewPorts,
  ids: readonly string[],
): Promise<ReadonlyMap<string, PublicCardDto>> {
  if (ids.length === 0) return new Map();
  if (ports.investorCards !== undefined) {
    return ports.investorCards(ids).catch(() => new Map());
  }
  const single = ports.investorCard;
  if (single === undefined) return new Map();
  const out = new Map<string, PublicCardDto>();
  for (let at = 0; at < ids.length; at += CARD_READS_AT_ONCE) {
    const batch = ids.slice(at, at + CARD_READS_AT_ONCE);
    const cards = await Promise.all(
      batch.map((id) => single(id).catch(() => null)),
    );
    batch.forEach((id, index) => {
      const card = cards[index];
      if (card !== null && card !== undefined) out.set(id, card);
    });
  }
  return out;
}

function inboundOf(
  value: string | null | undefined,
): "CLOSED" | "QUALIFIED" | "OPEN" | null {
  return value === "CLOSED" || value === "QUALIFIED" || value === "OPEN"
    ? value
    : null;
}

export async function investorFounderViews(
  ports: InvestorFounderViewPorts,
  actor: ActorContext,
  investors: readonly VisibleInvestor[],
): Promise<ReadonlyMap<string, InvestorFounderView>> {
  const ids = [...new Set(investors.map((i) => i.investorOrganisationId))];
  if (ids.length === 0) return new Map();
  const [cards, gates, founder] = await Promise.all([
    cardsOf(ports, ids),
    ports.investorGates === undefined
      ? Promise.resolve(null)
      : ports.investorGates(actor, ids).catch(() => null),
    ports.founderFacts === undefined
      ? Promise.resolve(null)
      : ports.founderFacts(actor).catch(() => null),
  ]);
  const gateBy = new Map(
    (gates ?? []).map((gate) => [
      gate.investorOrganisationId.toLowerCase(),
      gate,
    ]),
  );
  const out = new Map<string, InvestorFounderView>();
  for (const investor of investors) {
    const id = investor.investorOrganisationId;
    const card = cards.get(id) ?? null;
    const gate = gateBy.get(id.toLowerCase()) ?? null;
    // QO-42: only for a reader with a company of their own.
    const publishedFit =
      founder === null ||
      (ports.investorCards ?? ports.investorCard) === undefined
        ? undefined
        : publishedFitOf(card, founder);
    out.set(id, {
      ...(publishedFit === undefined ? {} : { publishedFit }),
      publishedFocus: publishedFocusOf(card),
      ...(gates === null ? {} : { gate }),
      matches: investorDimensionMatches(gate, investor.reasons, publishedFit),
      reach: investorReachOf(inboundOf(investor.inboundPreference), gate),
    });
  }
  return out;
}

/**
 * The company's incoming interest, carrying what each interested investor
 * publishes (audit item 3): only for investors the discovery context finds
 * visible to this founder (one read and one disclosure batch), so one they
 * may not see in Discover stays absent here, never guessed.
 */
export function incomingInterestInvestorViews(
  ports: InvestorFounderViewPorts & {
    readonly findInvestors: (
      actor: ActorContext,
      investorOrganisationIds: readonly string[],
    ) => Promise<
      ReadonlyMap<
        string,
        VisibleInvestor & { readonly deploymentState: string | null }
      >
    >;
  },
): (
  actor: ActorContext,
  investorOrganisationIds: readonly string[],
) => Promise<ReadonlyMap<string, IncomingInterestInvestorViewDto>> {
  return async (actor, investorOrganisationIds) => {
    const visible = await ports.findInvestors(actor, investorOrganisationIds);
    const views = await investorFounderViews(ports, actor, [
      ...visible.values(),
    ]);
    const out = new Map<string, IncomingInterestInvestorViewDto>();
    for (const [id, investor] of visible) {
      const view = views.get(id);
      if (view === undefined) continue;
      out.set(id, {
        deploymentState: investor.deploymentState,
        publishedFocus: view.publishedFocus,
        gate: view.gate ?? null,
        matches: view.matches,
        reach: view.reach,
      });
    }
    return out;
  };
}
