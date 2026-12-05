import {
  EXPLORE_SEARCH_TABS,
  exploreProfileHref,
  type ExploreSearchDto,
  type ExploreSearchTab,
  type ExploreTileDto,
} from "@capital-q/contracts";

import { countryLabel, stageLabel } from "../company/declared-labels";

/**
 * Search inside Explore (E4): one box, tabs Top · Companies · Investors ·
 * People · Pitches. Every company or investor result opens their PROFILE
 * (the Discover company profile with its tabs; the investor's profile),
 * never a Q card. Pure: the server loader feeds it what the viewer may
 * already see, and nothing here widens that. Reading the query into chips,
 * the merge and related searches are the Q API's (`GET /v1/q/explore/search`,
 * q-core `readExploreSearch`); this file words them.
 */

export type ProfileResult = {
  readonly kind: "company" | "investor";
  readonly id: string;
  readonly name: string;
  readonly line: string | null;
  readonly meta: string;
  readonly href: string;
  readonly photoUrl?: string | null | undefined;
};

export type SearchChip = {
  readonly label: string;
  readonly kind: "stage" | "sector" | "country";
  /** The query without this word. */
  readonly without: string;
};

export type ExploreSearchView = {
  readonly query: string;
  readonly tab: ExploreSearchTab;
  readonly chips: readonly SearchChip[];
  readonly companies: readonly ProfileResult[];
  readonly investors: readonly ProfileResult[];
  readonly people: readonly ProfileResult[];
  readonly pitches: readonly ExploreTileDto[];
  readonly related: readonly string[];
};

export function searchTabOf(raw: unknown): ExploreSearchTab {
  return typeof raw === "string" &&
    (EXPLORE_SEARCH_TABS as readonly string[]).includes(raw)
    ? (raw as ExploreSearchTab)
    : "top";
}

export const SEARCH_TAB_LABELS: Readonly<Record<ExploreSearchTab, string>> = {
  top: "Top",
  companies: "Companies",
  investors: "Investors",
  people: "People",
  pitches: "Pitches",
};

export type SectorWord = { readonly nodeId: string; readonly label: string };

export function profileFromCompany(
  company: ExploreSearchDto["companies"][number],
): ProfileResult {
  return {
    kind: "company",
    id: company.companyId,
    name: company.canonicalName,
    line: company.shortDescription,
    meta: [
      stageLabel(company.currentStageCode),
      countryLabel(company.headquartersCountry),
    ]
      .filter((part): part is string => part !== null)
      .join(" · "),
    href: exploreProfileHref("company", company.companyId),
  };
}

export function searchHref(
  query: string,
  tab: ExploreSearchTab = "top",
): string {
  const params = new URLSearchParams();
  if (query.trim().length > 0) params.set("q", query.trim());
  if (tab !== "top") params.set("tab", tab);
  const text = params.toString();
  return text.length === 0 ? "/explore" : `/explore?${text}`;
}
