"use server";

import { z } from "zod";

import { resolveOwnContext } from "@/features/q/context";

import { digestsByIds, type RelationshipDigest } from "./relationship-data";
import { PAGE_SIZE } from "./relationships-view";

/**
 * The details of the Relationships list's next rows. The list is ordered
 * on the page (by Suitability or by time, owner 2026-10-17), so the next
 * rows are named by id. The ids are input, never proof: api's relationship
 * digests read (the Network context's composition, mobile 2026-12-04)
 * answers only rows of the person's own list, under their session. A thin
 * caller.
 */
const Ids = z.array(z.string().uuid()).min(1).max(PAGE_SIZE);

export async function moreRelationshipDigestsAction(
  ids: readonly string[],
): Promise<
  | {
      readonly ok: true;
      readonly digests: Readonly<Record<string, RelationshipDigest>>;
      readonly ids: readonly string[];
    }
  | { readonly ok: false }
> {
  const parsed = Ids.safeParse(ids);
  if (!parsed.success) return { ok: false };
  const context = await resolveOwnContext();
  const digests = await digestsByIds(context, parsed.data);
  if (digests === undefined) return { ok: false };
  return { ok: true, digests, ids: Object.keys(digests) };
}
