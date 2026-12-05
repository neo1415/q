import { z } from "zod";

import {
  TurnQuestionV91Schema,
  TurnReaderV96ResultSchema,
} from "./turn-reader.js";

/**
 * v98 (audit 2026-11-13 item 3: fit ranking, words before the reader).
 * Which set a FIT question ranks and the place it narrows to were read by
 * code from the words -- the set from cue lists, the place by
 * capitalisation -- so "who should I back in kenya" lost its place and
 * "the people I'm talking to" missed the set. The reading now says both by
 * meaning, in any language: `question.fitScope` (CANDIDATES: their own
 * candidates; RELATIONSHIPS: companies they are in contact with; SAVED:
 * their saves; PREVIOUS: the companies Q just showed) and `question.place`
 * (the place they narrow to, as they named it; null for none). Which
 * companies those are, and whether one is in that place, stays code's,
 * from the records and the geography reference data. Lenient: optional,
 * and a malformed value reads as not stated, so older readings parse.
 */
export const TURN_READER_V98_SCHEMA_VERSION = 98;
export const FIT_SCOPES = [
  "CANDIDATES",
  "RELATIONSHIPS",
  "SAVED",
  "PREVIOUS",
] as const;
export type FitScope = (typeof FIT_SCOPES)[number];
export const TurnQuestionV98Schema = TurnQuestionV91Schema.extend({
  fitScope: z.enum(FIT_SCOPES).nullable().default(null).catch(null),
  place: z.string().trim().min(1).max(80).nullable().default(null).catch(null),
}).strict();
export type TurnQuestionV98 = z.infer<typeof TurnQuestionV98Schema>;
// Flat, as v96 (TS2589).
export const TurnReaderV98ResultSchema = z
  .object({
    ...TurnReaderV96ResultSchema.shape,
    question: TurnQuestionV98Schema.nullable().default(null),
  })
  .strict();
export type TurnReaderV98Result = z.infer<typeof TurnReaderV98ResultSchema>;
