import type { SearchPaletteNameMatch } from "@capital-q/contracts";

/**
 * Search by name (demo audit 2026-10-03), within what the person can
 * already see -- never a directory. The matching is the Q API's (q-core
 * `readSearchPalette`, mobile 4 Dec 2026): the person's own relationships
 * and, for a founder, the investors their Discover already lists. This
 * file keeps the shared word rule and the web's own words and links.
 */
export { matchesName } from "@capital-q/q-core/search";

export type NameMatch = {
  readonly name: string;
  readonly detail: string;
  readonly href: string;
  readonly kind: "company" | "investor";
  /** A company's id, for its gated photo route. */
  readonly companyId?: string | undefined;
  /**
   * An investor's photo only as the founder's own Discover read returned
   * it (ADR 0023); null otherwise. Never fetched for a search.
   */
  readonly photoUrl?: string | null | undefined;
};

/** A match as the palette shows it: where it opens, and why it is there. */
export function nameMatchOf(match: SearchPaletteNameMatch): NameMatch {
  const id = encodeURIComponent(match.id);
  const company = match.kind === "COMPANY";
  if (match.source === "DISCOVER") {
    return {
      name: match.name,
      detail: "In your Discover",
      href: `/investors/${id}`,
      kind: "investor",
      photoUrl: match.photoUrl,
    };
  }
  return {
    name: match.name,
    detail: "Your relationship",
    href: `/relationships/${company ? "company" : "investor"}/${id}`,
    ...(company
      ? { kind: "company" as const, companyId: match.id }
      : { kind: "investor" as const, photoUrl: match.photoUrl }),
  };
}
