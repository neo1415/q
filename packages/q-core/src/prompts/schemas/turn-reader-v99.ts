import { z } from "zod";

import { TurnReaderV98ResultSchema } from "./turn-reader-v98.js";

/**
 * v99 (audit 2026-11-13 item 5: attached document, summary vs critique by
 * words). What a turn about an attached document asks of it was read by a
 * word list (attached-document-intent.ts), so a judgement or a summary
 * asked for in other words fell to the wrong note. The reading now says it
 * by meaning, in any words and any language (`documentAsk`): SUMMARY (what
 * it is and says), CRITIQUE (a judgement of it), QUESTION (one particular
 * thing in it); null when the turn asks nothing of a document. Whether a
 * document was attached, and which, stays code's. Lenient: optional, and a
 * malformed value reads as not stated, so older readings parse and the
 * words remain only the no-reading fallback.
 */
export const TURN_READER_V99_SCHEMA_VERSION = 99;
export const DOCUMENT_ASKS = ["SUMMARY", "CRITIQUE", "QUESTION"] as const;
export type DocumentAsk = (typeof DOCUMENT_ASKS)[number];
// Flat, as v96 and v98 (TS2589).
export const TurnReaderV99ResultSchema = z
  .object({
    ...TurnReaderV98ResultSchema.shape,
    documentAsk: z.enum(DOCUMENT_ASKS).nullable().default(null).catch(null),
  })
  .strict();
export type TurnReaderV99Result = z.infer<typeof TurnReaderV99ResultSchema>;
