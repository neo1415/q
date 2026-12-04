import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { QRoomObjectSchema, type QRoomObject } from "./ui-intent.js";

/**
 * Q room R4: a card's content as one Q API read (mobile phase 3, owner
 * 4 Dec 2026). The model chose only the kind and the record id; the card
 * is filled by code from the pages' own reads under the person's verified
 * token, so a card shows exactly what that page would, and nothing for a
 * record the person may not open (the same 404 as one that does not
 * exist). Never model text.
 *
 * `GET /v1/q/room/cards/:object/:id?title=…` (reads and changes nothing)
 */
export const Q_ROOM_CARD_PATH = "/v1/q/room/cards/:object/:id" as const;

export const qRoomCardPath = (input: {
  readonly object: QRoomObject;
  readonly id: string;
  readonly title: string;
}): string =>
  `${Q_ROOM_CARD_PATH.replace(":object", encodeURIComponent(input.object)).replace(":id", encodeURIComponent(input.id))}?${new URLSearchParams({ title: input.title }).toString()}`;

export const QRoomCardParamsSchema = z
  .object({ object: QRoomObjectSchema, id: UuidSchema })
  .strict();
export type QRoomCardParams = z.infer<typeof QRoomCardParamsSchema>;

/**
 * The record's name as its own service gave it (the room intent's title),
 * used only as words in a heading; never an identity.
 */
export const QRoomCardQuerySchema = z
  .object({ title: z.string().trim().min(1).max(120) })
  .strict();
export type QRoomCardQuery = z.infer<typeof QRoomCardQuerySchema>;

const Words = z.string().max(4_000);

export const QRoomCardViewSchema = z
  .object({
    heading: Words,
    lead: Words.nullable(),
    facts: z.array(z.object({ label: Words, value: Words }).strict()).max(100),
    items: z
      .array(
        z
          .object({
            id: z.string().max(200),
            title: Words,
            meta: Words.nullable(),
          })
          .strict(),
      )
      .max(100),
    /** Items beyond those listed. */
    more: z.number().int().min(0),
    /**
     * Null: the record's own page, which the client maps from the kind and
     * the id. A path only when the card leads somewhere else (a GateQ
     * draft application form).
     */
    href: z.string().max(2_000).nullable(),
    /** The open button's words. */
    open: Words,
  })
  .strict();
export type QRoomCardView = z.infer<typeof QRoomCardViewSchema>;
