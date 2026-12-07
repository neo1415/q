import type { PublishedFigureQueryPort } from "@capital-q/evidence";
import type { ActorContext } from "@capital-q/security";

/**
 * ADR 0083: what one investor may read of a company's published figures.
 * Authorization resolves before the read (Context Firewall): the company
 * must be one Disclosure lets them view; the relationship is the one
 * between the company and their own investor organisation, resolved on
 * the server from their membership, never from the request. Anyone who is
 * not an investor, or cannot see the company, gets null (the route's 404).
 * The read itself names its eligibility in SQL (published, CURRENT, the
 * network or exactly that relationship).
 */
export function createPublishedFiguresReader(dependencies: {
  readonly canView: (
    actor: ActorContext,
    companyId: string,
  ) => Promise<boolean>;
  readonly investorOrganisationOf: (
    actor: ActorContext,
  ) => Promise<string | null>;
  readonly relationshipIdOf: (
    companyId: string,
    investorOrganisationId: string,
  ) => Promise<string | null>;
  readonly figures: PublishedFigureQueryPort;
}) {
  return async (actor: ActorContext, companyId: string) => {
    const investorOrganisationId =
      await dependencies.investorOrganisationOf(actor);
    if (investorOrganisationId === null) return null;
    if (!(await dependencies.canView(actor, companyId))) return null;
    const relationshipId = await dependencies.relationshipIdOf(
      companyId,
      investorOrganisationId,
    );
    return dependencies.figures.listForViewer({ companyId, relationshipId });
  };
}

export type PublishedFiguresReader = ReturnType<
  typeof createPublishedFiguresReader
>;
