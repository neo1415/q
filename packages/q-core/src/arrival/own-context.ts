import type { MyOrganisationDto } from "@capital-q/contracts";

/**
 * The context the person's arrival is about: a founder's canonical
 * company, an investor's organisation, or neither. Resolved by the caller
 * from what Capital Q already knows under the person's own token; nothing
 * here is authority (every read it leads to is authorised again by its
 * owner), and nothing guesses: NONE marked `unavailable` means Capital Q
 * could not be asked, so "no context" is not known to be true.
 */
export type ArrivalOwnContext =
  | {
      readonly kind: "FOUNDER";
      readonly companyId: string;
      readonly label: string | null;
    }
  | {
      readonly kind: "INVESTOR";
      readonly investorOrganisationId: string;
      readonly label: string | null;
    }
  | {
      readonly kind: "NONE";
      readonly unavailable?: true;
    };

/**
 * F11/F23: the company a person works in through a membership, whatever
 * journey made them a member. The one they act for (the active context)
 * wins; with none active, their only company. `FIRM` means they act for
 * an investment firm now, so no company is their context. Null: their
 * memberships do not decide it.
 */
export function companyFromMemberships(
  mine: readonly MyOrganisationDto[] | null,
): { readonly companyId: string; readonly label: string } | "FIRM" | null {
  if (mine === null || mine.length === 0) return null;
  const active = mine.find((organisation) => organisation.active);
  if (active !== undefined) {
    if (active.companyId !== null) {
      return { companyId: active.companyId, label: active.name };
    }
    return active.kind === "FIRM" ? "FIRM" : null;
  }
  const companies = mine.filter((organisation) => organisation.companyId);
  const only = companies.length === 1 ? companies[0] : undefined;
  return only === undefined || only.companyId === null
    ? null
    : { companyId: only.companyId, label: only.name };
}
