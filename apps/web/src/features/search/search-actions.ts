"use server";

import { z } from "zod";

import { getSearchPalette } from "@capital-q/api-client";
import type { QCardSubjectType, SearchPaletteCard } from "@capital-q/contracts";

import {
  cardDescriptor,
  cardFieldValue,
  cardTagline,
  websiteLabel,
} from "@/features/q-card/card-content";
import { qApiSession } from "@/features/q/context";

import { nameMatchOf, type NameMatch } from "./name-matches";

/**
 * The search palette's one read (app prototype "search", option 2), server
 * side so the session never reaches the browser. The rules are Search's
 * (founder direction 2026-09-29; demo audit 2026-10-03) and live in the Q
 * API (`GET /v1/q/search/palette`, q-core `readSearchPalette`; mobile
 * 4 Dec 2026, the same read a phone makes): a name is matched only among
 * people this person already sees; anyone else is found by their whole
 * @handle; videos are only those disclosure already shows this viewer.
 * This is a thin caller that keeps only the web's own words and links.
 */

export type PaletteVideo = {
  readonly companyId: string;
  readonly mediaAssetId: string;
  readonly company: string;
  readonly title: string | null;
  readonly durationSeconds: number | null;
};

export type PaletteCard = {
  readonly handle: string;
  readonly name: string;
  readonly subjectType: QCardSubjectType;
  /** "Venture fund · Kenya": only from the fields the card shows. */
  readonly descriptor: string | null;
  readonly tagline: string | null;
  readonly place: string | null;
  readonly website: { readonly url: string; readonly label: string } | null;
  /** A claim Capital Q verified, said exactly; demo attestations excluded. */
  readonly verified: readonly string[];
  /**
   * Where connecting happens for this viewer, when the card is someone
   * their own pages already show (an investor in their Discover, a company
   * among their relationships); null otherwise.
   */
  readonly connectHref: string | null;
};

export type PaletteResult =
  | { readonly kind: "EMPTY" }
  | {
      readonly kind: "NAMES";
      readonly query: string;
      readonly people: readonly NameMatch[];
      readonly videos: readonly PaletteVideo[];
    }
  | { readonly kind: "CARD"; readonly card: PaletteCard }
  | { readonly kind: "NO_CARD"; readonly handle: string }
  | { readonly kind: "ERROR" };

const Query = z.string().max(200);

const VERIFIED_WORDS: Readonly<Record<string, string>> = {
  ORGANISATION_VERIFIED: "Organisation verified by Capital Q",
  FOUNDER_IDENTITY_VERIFIED: "Founder identity verified by Capital Q",
};

export async function searchPaletteAction(raw: string): Promise<PaletteResult> {
  const parsed = Query.safeParse(raw);
  if (!parsed.success) return { kind: "ERROR" };
  if (parsed.data.trim().length === 0) return { kind: "EMPTY" };
  try {
    const session = await qApiSession();
    if (session === null) return { kind: "ERROR" };
    const result = await getSearchPalette(session, parsed.data);
    switch (result.kind) {
      case "EMPTY":
      case "NO_CARD":
        return result;
      case "NAMES":
        return {
          kind: "NAMES",
          query: result.query,
          people: result.people.map(nameMatchOf),
          videos: result.videos,
        };
      case "CARD":
        return { kind: "CARD", card: paletteCardOf(result.card) };
    }
  } catch {
    return { kind: "ERROR" };
  }
}

/** The card in the web's words, from the fields the Q API passed on. */
function paletteCardOf(card: SearchPaletteCard): PaletteCard {
  const { fields } = card;
  const read = (key: (typeof fields)[number]["key"]) => {
    const field = fields.find((candidate) => candidate.key === key);
    return field === undefined ? null : cardFieldValue(field);
  };
  const website = fields.find((field) => field.key === "websiteUrl")?.value;
  const place =
    card.subjectType === "COMPANY"
      ? [read("headquartersCity"), read("headquartersCountry")]
          .filter((part): part is string => part !== null)
          .join(", ") || null
      : card.subjectType === "PERSON"
        ? read("countryCode")
        : read("hqCountry");
  const connect = card.connect;
  return {
    handle: card.handle,
    name: card.name,
    subjectType: card.subjectType,
    descriptor: cardDescriptor(card.subjectType, fields),
    tagline: cardTagline(card.subjectType, fields),
    place,
    website:
      website === undefined || !/^https?:\/\//iu.test(website)
        ? null
        : { url: website, label: websiteLabel(website) },
    verified: card.verified.map((label) => VERIFIED_WORDS[label] ?? label),
    connectHref:
      connect === null
        ? null
        : connect.kind === "INVESTOR"
          ? `/investors/${encodeURIComponent(connect.id)}`
          : `/company/${encodeURIComponent(connect.id)}`,
  };
}
