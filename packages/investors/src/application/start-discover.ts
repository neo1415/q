import type { CorrelationId, StartDiscoverOutcome } from "@capital-q/contracts";
import type { ActorContext } from "@capital-q/security";

import type { InvestorOrganisationId } from "../contracts/index.js";
import type {
  InvestorMandateId,
  InvestorMandateSummary,
} from "../contracts/mandate.js";
import type { InvestorService } from "./service.js";

/**
 * "Show me companies now" (owner 2026-10-28): an investor who has started
 * their mandate but not finished it switches Discover on with what they
 * have told Q so far. Their tap is the declaration: the one draft they
 * defined becomes active through the Investor domain's own transition
 * (capability, version, audit, event), under their own actor. Nothing is
 * inferred or filled in. Several drafts: which one is theirs to say.
 *
 * Moved from the web (2026-12-04) so every client applies one rule.
 */
export type DiscoverMandateChoice =
  | {
      readonly kind: "ALREADY_ACTIVE";
      readonly mandate: InvestorMandateSummary;
    }
  | { readonly kind: "ACTIVATE"; readonly mandate: InvestorMandateSummary }
  | { readonly kind: "NO_DRAFT" }
  | { readonly kind: "SEVERAL_DRAFTS" };

/** The rule, on what was read: an active one, else exactly one draft. */
export function discoverMandateChoice(
  active: readonly InvestorMandateSummary[],
  drafts: readonly InvestorMandateSummary[],
): DiscoverMandateChoice {
  const current = active[0];
  if (current !== undefined)
    return { kind: "ALREADY_ACTIVE", mandate: current };
  const draft = drafts[0];
  if (draft === undefined) return { kind: "NO_DRAFT" };
  if (drafts.length > 1) return { kind: "SEVERAL_DRAFTS" };
  return { kind: "ACTIVATE", mandate: draft };
}

export type StartDiscoverWithMandateCommand = {
  readonly actor: ActorContext;
  readonly investorOrganisationId: InvestorOrganisationId;
  readonly correlationId: CorrelationId;
};

export type StartDiscoverWithMandateResult = {
  readonly outcome: StartDiscoverOutcome;
  readonly mandateId: InvestorMandateId | null;
};

/**
 * Reads and activates through the service's own use cases, so its
 * authorization (investor.mandate.view to read, investor.mandate.edit to
 * activate, on the actor's own organisation) and the version check apply
 * exactly as on the mandate page.
 */
export async function startDiscoverWithMandateSoFar(
  service: Pick<
    InvestorService,
    "listInvestorMandates" | "activateInvestorMandate"
  >,
  command: StartDiscoverWithMandateCommand,
): Promise<StartDiscoverWithMandateResult> {
  const scope = {
    actor: command.actor,
    investorOrganisationId: command.investorOrganisationId,
  };
  const active = await service.listInvestorMandates({
    ...scope,
    status: "ACTIVE",
    limit: 1,
  });
  // Two are enough to tell one draft from several.
  const drafts =
    active.items.length > 0
      ? { items: [] }
      : await service.listInvestorMandates({
          ...scope,
          status: "DRAFT",
          limit: 2,
        });
  const choice = discoverMandateChoice(active.items, drafts.items);
  switch (choice.kind) {
    case "ALREADY_ACTIVE":
      return { outcome: "ALREADY_ACTIVE", mandateId: choice.mandate.id };
    case "NO_DRAFT":
    case "SEVERAL_DRAFTS":
      return { outcome: choice.kind, mandateId: null };
    case "ACTIVATE": {
      const activated = await service.activateInvestorMandate({
        ...scope,
        mandateId: choice.mandate.id,
        input: { expectedVersion: choice.mandate.version },
        correlationId: command.correlationId,
      });
      return { outcome: "ACTIVATED", mandateId: activated.id };
    }
  }
}
