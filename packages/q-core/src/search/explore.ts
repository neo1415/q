import type {
  ExploreRelatedSearch,
  ExploreSearchChip,
  ExploreSearchCompany,
  ExploreSearchDto,
  ExploreSearchInvestor,
  ExploreSearchPerson,
  ExploreTileDto,
  QExploreSearchResult,
} from "@capital-q/contracts";

import { matchesName, type SearchPaletteReads } from "./palette.js";

/**
 * Explore's search (E4; mobile page loaders item 12, was the web's
 * `loadExploreSearch`): one composition for the web and a phone, served at
 * q-api `GET /v1/q/explore/search`. The index answers companies and pitches
 * after disclosure; names are matched only among people the person
 * already sees (their own relationships and, for a founder, Discover's
 * investors), with the palette's own word rule. Every read is injected
 * under the person's own token and authorised again by its owner, so
 * nothing here is authority. No model reads the query. Codes and data
 * only: the client words them.
 */

export type SectorWord = { readonly nodeId: string; readonly label: string };
export type CountryWord = { readonly code: string; readonly name: string };

export type ExploreSearchReads = Pick<
  SearchPaletteReads,
  "context" | "ownRelationships" | "discoverInvestors"
> & {
  /** The industry vocabulary's active nodes (the sector words); [] when unreadable. */
  readonly sectors: () => Promise<readonly SectorWord[]>;
  /** The Explore index (`GET /v1/discovery/explore/search`). */
  readonly index: (
    text: string,
    sectorNodeIds: readonly string[],
  ) => Promise<ExploreSearchDto>;
};

/** Stage words a query may hold, by their declared stage code. */
const STAGE_WORDS: Readonly<Record<string, string>> = {
  "pre-seed": "pre_seed",
  preseed: "pre_seed",
  seed: "seed",
  "series a": "series_a",
  "series b": "series_b",
  "series c": "series_c_plus",
};

const QUERY_MAX = 80;

/**
 * Read a query into removable chips, deterministically: declared stages,
 * industry sectors and countries by name. What is left is free text (stage
 * words stay in it: the index matches declared stages).
 */
export function parseExploreQuery(
  query: string,
  sectors: readonly SectorWord[],
  countries: readonly CountryWord[],
): {
  readonly chips: readonly ExploreSearchChip[];
  readonly sectorNodeIds: readonly string[];
  readonly text: string;
} {
  const original = query.trim().replace(/\s+/g, " ").slice(0, QUERY_MAX);
  let rest = ` ${original.toLowerCase()} `;
  const chips: ExploreSearchChip[] = [];
  const sectorNodeIds: string[] = [];
  const take = (phrase: string): boolean => {
    const at = rest.indexOf(` ${phrase} `);
    if (at < 0) return false;
    rest = `${rest.slice(0, at)} ${rest.slice(at + phrase.length + 2)}`;
    return true;
  };
  const without = (phrase: string) =>
    original
      .replace(
        new RegExp(
          `(^|\\s)${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`,
          "i",
        ),
        " ",
      )
      .replace(/\s+/g, " ")
      .trim();
  for (const [phrase, code] of Object.entries(STAGE_WORDS)) {
    if (take(phrase)) {
      chips.push({
        kind: "STAGE",
        code,
        label: null,
        phrase,
        without: without(phrase),
      });
      rest = `${rest}${phrase} `;
    }
  }
  const bySize = [...sectors].sort((a, b) => b.label.length - a.label.length);
  for (const sector of bySize) {
    const phrase = sector.label.toLowerCase();
    if (phrase.length >= 3 && take(phrase)) {
      chips.push({
        kind: "SECTOR",
        code: sector.nodeId,
        label: sector.label,
        phrase,
        without: without(phrase),
      });
      sectorNodeIds.push(sector.nodeId);
    }
  }
  for (const country of countries) {
    const phrase = country.name.toLowerCase();
    if (rest.includes(` ${phrase} `)) {
      chips.push({
        kind: "COUNTRY",
        code: country.code,
        label: country.name,
        phrase,
        without: without(phrase),
      });
    }
  }
  return {
    chips,
    sectorNodeIds,
    text: rest.trim().replace(/\s+/g, " "),
  };
}

/**
 * Related searches from the results' own declared facts: a pitch's first
 * named sector, with its country when declared; never what others searched.
 * At most three, none equal to the query.
 */
export function relatedExploreSearches(
  pitches: readonly ExploreTileDto[],
  sectors: readonly SectorWord[],
  countries: readonly CountryWord[],
  query: string,
): ExploreRelatedSearch[] {
  const labelOf = new Map(sectors.map((s) => [s.nodeId, s.label]));
  const countryOf = new Map(countries.map((c) => [c.code, c.name]));
  const out: ExploreRelatedSearch[] = [];
  const phrases: string[] = [];
  for (const pitch of pitches) {
    const nodeId = pitch.sectorNodeIds.find((id) => labelOf.has(id));
    const sectorLabel = nodeId === undefined ? undefined : labelOf.get(nodeId);
    if (nodeId === undefined || sectorLabel === undefined) continue;
    const code = pitch.headquartersCountry;
    const phrase =
      code === null
        ? sectorLabel
        : `${sectorLabel} in ${countryOf.get(code) ?? code}`;
    if (
      phrase.toLowerCase() !== query.toLowerCase() &&
      !phrases.includes(phrase)
    ) {
      phrases.push(phrase);
      out.push({ sectorNodeId: nodeId, sectorLabel, countryCode: code });
    }
    if (out.length >= 3) break;
  }
  return out;
}

export async function readExploreSearch(
  reads: ExploreSearchReads,
  raw: string,
  countries: readonly CountryWord[],
): Promise<QExploreSearchResult> {
  const query = raw.trim().slice(0, QUERY_MAX);
  const [sectors, context] = await Promise.all([
    reads.sectors().catch((): SectorWord[] => []),
    reads.context(),
  ]);
  const parsed = parseExploreQuery(query, sectors, countries);
  const [found, relationships, discovered] = await Promise.all([
    // The index is the search: when it fails, the search fails.
    reads.index(parsed.text, parsed.sectorNodeIds),
    context.kind === "NONE"
      ? Promise.resolve([])
      : reads.ownRelationships(context).catch(() => null),
    context.kind === "FOUNDER"
      ? reads.discoverInvestors().catch(() => [])
      : Promise.resolve([]),
  ]);

  const companies = new Map<string, ExploreSearchCompany>(
    found.companies.map((company) => [
      company.companyId,
      {
        companyId: company.companyId,
        name: company.canonicalName,
        source: "INDEX",
        shortDescription: company.shortDescription,
        currentStageCode: company.currentStageCode,
        headquartersCountry: company.headquartersCountry,
        photoUrl: null,
      },
    ]),
  );
  const investors = new Map<string, ExploreSearchInvestor>();
  const people: ExploreSearchPerson[] = [];
  for (const item of relationships ?? []) {
    if (!matchesName(item.counterpart.name, query)) continue;
    const photoUrl = item.counterpart.photoUrl ?? null;
    const id = item.counterpart.id;
    const name = item.counterpart.name;
    if (item.counterpart.kind === "COMPANY") {
      people.push({ kind: "COMPANY", id, name, photoUrl });
      if (!companies.has(id)) {
        companies.set(id, {
          companyId: id,
          name,
          source: "RELATIONSHIP",
          shortDescription: null,
          currentStageCode: null,
          headquartersCountry: null,
          photoUrl,
        });
      }
    } else {
      people.push({ kind: "INVESTOR", id, name, photoUrl });
      investors.set(id, {
        investorOrganisationId: id,
        name,
        source: "RELATIONSHIP",
        photoUrl,
      });
    }
  }
  for (const investor of discovered) {
    if (investors.has(investor.investorOrganisationId)) continue;
    if (!matchesName(investor.displayName, query)) continue;
    investors.set(investor.investorOrganisationId, {
      investorOrganisationId: investor.investorOrganisationId,
      name: investor.displayName,
      source: "DISCOVER",
      photoUrl: investor.photoUrl ?? null,
    });
  }
  return {
    query,
    chips: [...parsed.chips],
    companies: [...companies.values()],
    investors: [...investors.values()],
    people,
    pitches: found.pitches,
    related: relatedExploreSearches(found.pitches, sectors, countries, query),
  };
}
