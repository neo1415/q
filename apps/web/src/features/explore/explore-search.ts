import "server-only";

import { getExploreSearch } from "@capital-q/api-client";
import {
  exploreProfileHref,
  type ExploreSearchTab,
} from "@capital-q/contracts";

import { countryLabel, stageLabel } from "@/features/company/declared-labels";
import { qApiSession } from "@/features/q/context";

import {
  profileFromCompany,
  type ExploreSearchView,
  type ProfileResult,
  type SearchChip,
} from "./explore-search-view";

/**
 * Explore's search, on the server, under the person's own session. The Q
 * API composes it (`GET /v1/q/explore/search`, mobile loaders item 12):
 * chips read from the query, the index's companies and pitches after
 * disclosure, and names matched only among people the person already sees
 * (their own relationships and, for a founder, Discover's investors). This
 * only words it. Every result opens a profile.
 */
export async function loadExploreSearch(input: {
  readonly query: string;
  readonly tab: ExploreSearchTab;
}): Promise<ExploreSearchView | null> {
  const session = await qApiSession();
  if (session === null) return null;
  const found = await getExploreSearch(session, input.query);
  const chips: SearchChip[] = found.chips.map((chip) => ({
    kind:
      chip.kind === "STAGE"
        ? "stage"
        : chip.kind === "SECTOR"
          ? "sector"
          : "country",
    label:
      chip.kind === "STAGE"
        ? (stageLabel(chip.code) ?? chip.phrase)
        : (chip.label ?? chip.phrase),
    without: chip.without,
  }));
  const companies: ProfileResult[] = found.companies.map((company) =>
    company.source === "INDEX"
      ? profileFromCompany({
          companyId: company.companyId,
          canonicalName: company.name,
          shortDescription: company.shortDescription,
          currentStageCode: company.currentStageCode,
          headquartersCountry: company.headquartersCountry,
        })
      : relationshipResult(
          "company",
          company.companyId,
          company.name,
          company.photoUrl,
        ),
  );
  const investors: ProfileResult[] = found.investors.map((investor) =>
    investor.source === "RELATIONSHIP"
      ? relationshipResult(
          "investor",
          investor.investorOrganisationId,
          investor.name,
          investor.photoUrl,
        )
      : {
          kind: "investor",
          id: investor.investorOrganisationId,
          name: investor.name,
          line: null,
          meta: "In your Discover",
          href: exploreProfileHref("investor", investor.investorOrganisationId),
          photoUrl: investor.photoUrl,
        },
  );
  return {
    query: found.query,
    tab: input.tab,
    chips,
    companies,
    investors,
    people: found.people.map((person) =>
      relationshipResult(
        person.kind === "COMPANY" ? "company" : "investor",
        person.id,
        person.name,
        person.photoUrl,
      ),
    ),
    pitches: found.pitches,
    related: found.related.map((related) =>
      related.countryCode === null
        ? related.sectorLabel
        : `${related.sectorLabel} in ${countryLabel(related.countryCode) ?? related.countryCode}`,
    ),
  };
}

function relationshipResult(
  kind: "company" | "investor",
  id: string,
  name: string,
  photoUrl: string | null,
): ProfileResult {
  return {
    kind,
    id,
    name,
    line: null,
    meta: "Your relationship",
    href: exploreProfileHref(kind, id),
    photoUrl,
  };
}
