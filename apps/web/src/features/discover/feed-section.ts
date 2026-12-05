import type { QManifestRef } from "@capital-q/contracts";

/**
 * What the Discover feed section tells Q (Q room R1). A slate that was
 * not read (the request failed or never answered) is unknown, never an
 * empty feed: live 2026-12-05 the page sent `total: 0` and "0 companies"
 * for a failed slate. Only a slate actually read with no items is empty.
 */
export type FeedSection = {
  readonly refs: readonly QManifestRef[];
  /** Null: the slate was not read, so how many it holds is unknown. */
  readonly total: number | null;
  readonly label: string;
};

const REFS_MAX = 12;

export function feedSection(
  slate: { readonly items: readonly { readonly companyId: string }[] } | null,
): FeedSection {
  if (slate === null) {
    return { refs: [], total: null, label: "Discover feed (not loaded)" };
  }
  return {
    refs: slate.items.slice(0, REFS_MAX).map((item) => ({
      kind: "COMPANY" as const,
      id: item.companyId,
    })),
    total: slate.items.length,
    label: `${String(slate.items.length)} companies`,
  };
}
