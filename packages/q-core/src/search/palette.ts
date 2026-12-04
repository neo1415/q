import {
  HANDLE_PATTERN,
  SEARCH_PALETTE_NAMES_MAX,
  SEARCH_PALETTE_VIDEOS_MAX,
  type DiscoveredInvestorDto,
  type NetworkPitchPageDto,
  type PublicCardDto,
  type PublicCardField,
  type PublicHandleResponse,
  type QSearchPaletteResult,
  type RelationshipSummaryDto,
  type SearchPaletteCard,
  type SearchPaletteNameMatch,
} from "@capital-q/contracts";

import type { ArrivalOwnContext } from "../arrival/own-context.js";

/**
 * The search palette's one read (app prototype "search", option 2; mobile
 * 4 Dec 2026: one composition for the web and a phone). The rules are
 * Search's (founder direction 2026-09-29; demo audit 2026-10-03): a name is
 * matched only among people this person already sees (their relationships
 * and, for a founder, Discover's investors); anyone else is found by their
 * whole @handle, which has a live card or does not; and videos are only
 * those founders opened to everyone on Capital Q that disclosure already
 * shows this viewer. Nothing lists or suggests strangers, and an investor's
 * feed is not read (a search is not a view).
 *
 * Pure: every read is injected by the caller under the person's own token,
 * and each is authorised again by its owner, so nothing here is authority.
 * A read that fails is left out (no matches, no videos, no card), never
 * guessed. Codes and data only: the client words them.
 */

export type SearchPaletteReads = {
  /** Who the person acts as (q-core's own-context rule). */
  readonly context: () => Promise<ArrivalOwnContext>;
  /** Their own relationships for that context; null when unreadable. */
  readonly ownRelationships: (
    context: ArrivalOwnContext,
  ) => Promise<readonly RelationshipSummaryDto[] | null>;
  /** A founder's Discover investors, as Discover lists them. */
  readonly discoverInvestors: () => Promise<readonly DiscoveredInvestorDto[]>;
  /** Pitches opened to the network that disclosure shows this viewer. */
  readonly networkPitches: (
    text: string,
    limit: number,
  ) => Promise<NetworkPitchPageDto>;
  /** A live card by its whole handle, in this viewer's audience; null: none. */
  readonly publicCard: (handle: string) => Promise<PublicHandleResponse | null>;
};

/** Every word of the query, in any case, appears in the name. */
export function matchesName(name: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  const haystack = name.toLowerCase();
  return words.length > 0 && words.every((word) => haystack.includes(word));
}

const QUERY_MAX = 80;

export async function readSearchPalette(
  reads: SearchPaletteReads,
  raw: string,
): Promise<QSearchPaletteResult> {
  const text = raw.trim().slice(0, QUERY_MAX);
  if (text.length === 0) return { kind: "EMPTY" };
  if (text.startsWith("@")) return byHandle(reads, text.slice(1));
  if (text.length < 2) return { kind: "EMPTY" };
  const [people, pitches] = await Promise.all([
    nameMatches(reads, text).catch((): SearchPaletteNameMatch[] => []),
    reads.networkPitches(text, SEARCH_PALETTE_VIDEOS_MAX).catch(() => null),
  ]);
  return {
    kind: "NAMES",
    query: text,
    people,
    videos: (pitches?.items ?? [])
      .slice(0, SEARCH_PALETTE_VIDEOS_MAX)
      .map((item) => ({
        companyId: item.companyId,
        mediaAssetId: item.pitch.mediaAssetId,
        company: item.canonicalName,
        title: item.pitch.title ?? null,
        durationSeconds: item.pitch.durationSeconds,
      })),
  };
}

/** Their relationships first, then (a founder's) Discover investors, once each. */
async function nameMatches(
  reads: SearchPaletteReads,
  query: string,
): Promise<SearchPaletteNameMatch[]> {
  const context = await reads.context();
  if (context.kind === "NONE") return [];
  const [relationships, investors] = await Promise.all([
    reads.ownRelationships(context).catch(() => null),
    context.kind === "FOUNDER"
      ? reads.discoverInvestors().catch(() => [])
      : Promise.resolve([]),
  ]);
  const photos = new Map(
    investors.map((investor) => [
      investor.investorOrganisationId,
      investor.photoUrl ?? null,
    ]),
  );
  const seen = new Set<string>();
  const out: SearchPaletteNameMatch[] = [];
  for (const item of relationships ?? []) {
    if (!matchesName(item.counterpart.name, query)) continue;
    seen.add(item.counterpart.id);
    const company = item.counterpart.kind === "COMPANY";
    out.push({
      name: item.counterpart.name,
      source: "RELATIONSHIP",
      kind: company ? "COMPANY" : "INVESTOR",
      id: item.counterpart.id,
      photoUrl: company ? null : (photos.get(item.counterpart.id) ?? null),
    });
  }
  for (const investor of investors) {
    if (seen.has(investor.investorOrganisationId)) continue;
    if (!matchesName(investor.displayName, query)) continue;
    out.push({
      name: investor.displayName,
      source: "DISCOVER",
      kind: "INVESTOR",
      id: investor.investorOrganisationId,
      photoUrl: investor.photoUrl ?? null,
    });
  }
  return out.slice(0, SEARCH_PALETTE_NAMES_MAX);
}

/**
 * The fields this viewer may be shown, re-checked here: the API's
 * projection already decides the audience; this is the second layer, so a
 * projection bug never puts a members-only value in front of the public.
 */
export function cardFieldsForAudience(
  card: Pick<PublicCardDto, "audience" | "fields">,
): readonly PublicCardField[] {
  return card.audience === "PARTICIPANT"
    ? card.fields
    : card.fields.filter((field) => field.scope === "public_external");
}

async function byHandle(
  reads: SearchPaletteReads,
  raw: string,
): Promise<QSearchPaletteResult> {
  const handle = raw.toLowerCase();
  if (!HANDLE_PATTERN.test(handle)) return { kind: "NO_CARD", handle };
  const found = await reads.publicCard(handle).catch(() => null);
  if (found === null || found.kind !== "CARD") {
    return { kind: "NO_CARD", handle };
  }
  const card: SearchPaletteCard = {
    handle: found.handle,
    name: found.name,
    subjectType: found.subjectType,
    fields: [...cardFieldsForAudience(found)],
    verified: found.verified.filter(
      (label) => !found.demoAttested.includes(label),
    ),
    connect: await connectFor(reads, found).catch(() => null),
  };
  return { kind: "CARD", card };
}

/**
 * Where "Connect on Capital Q" goes: only when exactly one entity this
 * viewer's own pages already show carries the card's name (a founder's
 * Discover investor, or an investor's relationship company). A card names
 * nobody by id, so nothing here widens what the viewer may reach; with no
 * single such match the card just opens in full.
 */
async function connectFor(
  reads: SearchPaletteReads,
  card: Pick<PublicCardDto, "subjectType" | "name">,
): Promise<SearchPaletteCard["connect"]> {
  const same = (other: string) =>
    other.trim().toLowerCase() === card.name.trim().toLowerCase();
  const context = await reads.context();
  if (
    context.kind === "FOUNDER" &&
    card.subjectType === "INVESTOR_ORGANISATION"
  ) {
    const hits = (await reads.discoverInvestors()).filter((item) =>
      same(item.displayName),
    );
    const only = hits.length === 1 ? hits[0] : undefined;
    return only === undefined
      ? null
      : { kind: "INVESTOR", id: only.investorOrganisationId };
  }
  if (context.kind === "INVESTOR" && card.subjectType === "COMPANY") {
    const hits = ((await reads.ownRelationships(context)) ?? []).filter(
      (item) =>
        item.counterpart.kind === "COMPANY" && same(item.counterpart.name),
    );
    const only = hits.length === 1 ? hits[0] : undefined;
    return only === undefined
      ? null
      : { kind: "COMPANY", id: only.counterpart.id };
  }
  return null;
}
