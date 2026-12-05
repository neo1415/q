import { z } from "zod";

import { TurnReaderV101ResultSchema } from "./turn-reader-v101.js";

/**
 * v102 (live 2026-12-05, production 094fd8878): "how do I invite a
 * colleague to Capital Q?" was answered "I can't invite a colleague from
 * the tools available". The reading now says, by meaning, when a turn asks
 * for help with one of a closed set of product topics (`productHelp`), so
 * code answers from the product's own fact instead of a word list (owner
 * C10: no keyword routing).
 *
 * TEAM_INVITE: inviting a person to join their own company or firm on
 * Capital Q -- how it is done, or asking for it. `invitee` carries the
 * email address(es) they gave, exactly as said, and the role they named
 * (MEMBER, ADMIN, or OTHER for any other title, such as an analyst);
 * null when no address was given. Code acts only on an address that is
 * really in their words, and on their role as the server reads it.
 *
 * Lenient: optional, and a malformed value reads as not stated, so older
 * readings parse and the words remain only the no-reading fallback.
 */
export const TURN_READER_V102_SCHEMA_VERSION = 102;
export const PRODUCT_HELP_TOPICS = ["TEAM_INVITE"] as const;
export type ProductHelpTopic = (typeof PRODUCT_HELP_TOPICS)[number];
export const INVITEE_ROLES = ["MEMBER", "ADMIN", "OTHER"] as const;
export type InviteeRole = (typeof INVITEE_ROLES)[number];
const InviteeSchema = z.object({
  emails: z.array(z.string().trim().min(3).max(254)).min(1).max(10),
  role: z.enum(INVITEE_ROLES).nullable().default(null).catch(null),
});
const ProductHelpSchema = z.object({
  topic: z.enum(PRODUCT_HELP_TOPICS),
  invitee: InviteeSchema.nullable().default(null).catch(null),
});
export type ProductHelpRead = z.infer<typeof ProductHelpSchema>;
// Flat, as v96 and later (TS2589).
export const TurnReaderV102ResultSchema = z
  .object({
    ...TurnReaderV101ResultSchema.shape,
    productHelp: ProductHelpSchema.nullable().default(null).catch(null),
  })
  .strict();
export type TurnReaderV102Result = z.infer<typeof TurnReaderV102ResultSchema>;
