import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import {
  HandleSchema,
  PUBLIC_VERIFICATION_LABELS,
  PublicCardFieldSchema,
  QCardSubjectTypeSchema,
} from "../http/public-identity.js";

/**
 * The search palette as one Q API read (mobile, 4 Dec 2026; was the web's
 * search-actions.ts), so a phone and the web find the same people. The
 * rules are Search's (founder direction 2026-09-29; demo audit 2026-10-03):
 * a name is matched only among people this person already sees (their own
 * relationships and, for a founder, their Discover's investors); anyone
 * else is found by their whole @handle, which has a live card or does not;
 * and videos are only those founders opened to everyone on Capital Q that
 * disclosure already shows this viewer. Nothing lists or suggests
 * strangers. Every read is under the caller's verified token.
 *
 * Codes and data only: the client words them (a card's descriptor and
 * place from its fields, where a match opens).
 *
 * `GET /v1/q/search/palette?q=…` (reads and changes nothing)
 */
export const Q_SEARCH_PALETTE_PATH = "/v1/q/search/palette" as const;

export const qSearchPalettePath = (text: string): string =>
  `${Q_SEARCH_PALETTE_PATH}?${new URLSearchParams({ q: text }).toString()}`;

/** What the person typed; at most 80 characters of it are searched. */
export const QSearchPaletteQuerySchema = z
  .object({ q: z.string().max(200) })
  .strict();
export type QSearchPaletteQuery = z.infer<typeof QSearchPaletteQuerySchema>;

export const SEARCH_PALETTE_NAMES_MAX = 12;
export const SEARCH_PALETTE_VIDEOS_MAX = 3;

/** Someone the person already sees, matched by name. */
export const SearchPaletteNameMatchSchema = z
  .object({
    name: z.string().max(500),
    /** Where they already see them: their own relationships, or Discover. */
    source: z.enum(["RELATIONSHIP", "DISCOVER"]),
    kind: z.enum(["COMPANY", "INVESTOR"]),
    /** The canonical company or investor organisation. */
    id: UuidSchema,
    /**
     * An investor's photo only as the founder's own Discover read returned
     * it (ADR 0023); null otherwise. Never fetched for a search.
     */
    photoUrl: z.string().max(4096).nullable(),
  })
  .strict();
export type SearchPaletteNameMatch = z.infer<
  typeof SearchPaletteNameMatchSchema
>;

export const SearchPaletteVideoSchema = z
  .object({
    companyId: UuidSchema,
    mediaAssetId: UuidSchema,
    company: z.string().max(500),
    title: z.string().max(500).nullable(),
    durationSeconds: z.number().int().nullable(),
  })
  .strict();
export type SearchPaletteVideo = z.infer<typeof SearchPaletteVideoSchema>;

/** A live card found by its whole @handle, in this viewer's audience. */
export const SearchPaletteCardSchema = z
  .object({
    handle: HandleSchema,
    name: z.string().max(500),
    subjectType: QCardSubjectTypeSchema,
    /**
     * Only the fields this viewer may see, filtered again here (the
     * public_external ones unless the API built a participant's view).
     */
    fields: z.array(PublicCardFieldSchema).max(24),
    /** Claims Capital Q verified; demo attestations are left out. */
    verified: z.array(z.enum(PUBLIC_VERIFICATION_LABELS)).max(2),
    /**
     * Where connecting happens for this viewer: the one entity their own
     * pages already show under the card's name (a founder's Discover
     * investor, or an investor's relationship company); null otherwise.
     */
    connect: z
      .object({ kind: z.enum(["COMPANY", "INVESTOR"]), id: UuidSchema })
      .strict()
      .nullable(),
  })
  .strict();
export type SearchPaletteCard = z.infer<typeof SearchPaletteCardSchema>;

export const QSearchPaletteResultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("EMPTY") }).strict(),
  z
    .object({
      kind: z.literal("NAMES"),
      query: z.string().max(80),
      people: z
        .array(SearchPaletteNameMatchSchema)
        .max(SEARCH_PALETTE_NAMES_MAX),
      videos: z.array(SearchPaletteVideoSchema).max(SEARCH_PALETTE_VIDEOS_MAX),
    })
    .strict(),
  z.object({ kind: z.literal("CARD"), card: SearchPaletteCardSchema }).strict(),
  z.object({ kind: z.literal("NO_CARD"), handle: z.string().max(80) }).strict(),
]);
export type QSearchPaletteResult = z.infer<typeof QSearchPaletteResultSchema>;
