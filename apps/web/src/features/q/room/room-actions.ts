"use server";

import { getRoomCard } from "@capital-q/api-client";
import { QShowInQRoomIntentSchema } from "@capital-q/contracts";

import { qApiSession } from "@/features/q/context";

import { roomCardHref, type RoomCardView } from "./room-card-view";

/**
 * Q room R4: a card's content, read as the person (server side, so the
 * session never reaches the browser). The Q API fills it from the pages'
 * own reads under the person's token (`GET /v1/q/room/cards/:object/:id`,
 * q-core's `readRoomCard`), the same card a phone gets; a card the person
 * may not open is its 404. This only adds the record's own page.
 */

export type RoomCardResult =
  | { readonly ok: true; readonly view: RoomCardView }
  | { readonly ok: false; readonly message: string };

const UNAVAILABLE: RoomCardResult = {
  ok: false,
  message: "This isn't available to you here.",
};

export async function loadRoomCardAction(
  raw: unknown,
): Promise<RoomCardResult> {
  const parsed = QShowInQRoomIntentSchema.safeParse(raw);
  if (!parsed.success || parsed.data.id === undefined) return UNAVAILABLE;
  const intent = parsed.data;
  const session = await qApiSession();
  if (session === null) {
    return { ok: false, message: "Sign in again to see this." };
  }
  try {
    const view = await getRoomCard(session, {
      object: intent.object,
      id: parsed.data.id,
      title: intent.title,
    });
    return {
      ok: true,
      view: { ...view, href: view.href ?? roomCardHref(intent) },
    };
  } catch {
    return UNAVAILABLE;
  }
}
