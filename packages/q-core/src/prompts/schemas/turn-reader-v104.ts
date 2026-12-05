import { z } from "zod";

import { TurnReaderV102ResultSchema } from "./turn-reader-v102.js";

/**
 * v104 (audit 2026-11-13 item 14, owner C10: no keyword routing): whether
 * the turn asks for newer information than Q already holds -- the latest,
 * an update, a current figure, or to look or check again -- read by meaning
 * in any words and any language. Code used an English word list
 * (read-cache FRESH_ASK) for this: a read kept for ten minutes was served
 * again to "has anything changed since we spoke?" and "¿hay algo nuevo?".
 *
 * `wantsFresh` true bypasses the read cache (the read is made anew, then
 * kept) and starts a public-research follow-up afresh instead of answering
 * from what this person already read. False: they do not ask for newer
 * information. Null: not stated (an older reading), so the absence never
 * reads as a refusal.
 *
 * Lenient: optional, and a malformed value reads as not stated, so older
 * readings parse and the words remain only the no-reading fallback.
 */
export const TURN_READER_V104_SCHEMA_VERSION = 104;
// Flat, as v96 and later (TS2589).
export const TurnReaderV104ResultSchema = z
  .object({
    ...TurnReaderV102ResultSchema.shape,
    wantsFresh: z.boolean().nullable().default(null).catch(null),
  })
  .strict();
export type TurnReaderV104Result = z.infer<typeof TurnReaderV104ResultSchema>;
