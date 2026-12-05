import { z } from "zod";

import {
  IncomingConnectionRequestDtoSchema,
  isMatchedRelationshipState,
  type InterestResponseStatus,
} from "./relationships.js";

/**
 * `GET /v1/network/connection-requests` items (mobile page loaders, item 9;
 * was the web `/investors` page reading the investor's own relationship
 * list beside the inbox): `overtakenByMatch` is true when a request is still
 * unanswered but the company and this investor are already matched another
 * way (the investor's own interest was accepted, say), so there is nothing
 * left to answer. When the relationships cannot be read it is false: every
 * pending request stays answerable, as before.
 */
export const IncomingConnectionRequestItemDtoSchema =
  IncomingConnectionRequestDtoSchema.extend({
    overtakenByMatch: z.boolean(),
  }).strict();
export type IncomingConnectionRequestItemDto = z.infer<
  typeof IncomingConnectionRequestItemDtoSchema
>;

export const IncomingConnectionRequestInboxDtoSchema = z
  .object({ items: z.array(IncomingConnectionRequestItemDtoSchema).max(200) })
  .strict();
export type IncomingConnectionRequestInboxDto = z.infer<
  typeof IncomingConnectionRequestInboxDtoSchema
>;

/**
 * The rule: unanswered, and the relationship's state (the investor's own
 * per-party fold; null when there is none or it could not be read) is a
 * matched one.
 */
export function connectionRequestOvertakenByMatch(
  response: InterestResponseStatus,
  relationshipState: string | null,
): boolean {
  return (
    response !== "ACCEPTED" &&
    response !== "DECLINED" &&
    relationshipState !== null &&
    isMatchedRelationshipState(relationshipState)
  );
}
