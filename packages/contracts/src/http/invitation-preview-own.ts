import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import { InvitationPreviewDtoSchema } from "./team.js";

/**
 * `GET /v1/invitations/preview` (mobile page loaders, item 13; was the web
 * `/join/[token]` page matching organisation name and role against
 * `GET /v1/me/invitations`): the preview, plus `invitationId` and
 * `expiresAt` ONLY when a signed-in caller is the person it was sent to
 * (their verified sign-in email), it is still PENDING and they are not
 * already in. Anyone else holding the link (signed out, or another
 * account) gets the plain preview with both absent, so the id never
 * leaves the server for them.
 */
export const InvitationPreviewWithOwnDtoSchema =
  InvitationPreviewDtoSchema.extend({
    invitationId: UuidSchema.optional(),
    expiresAt: z.string().optional(),
  }).strict();
export type InvitationPreviewWithOwnDto = z.infer<
  typeof InvitationPreviewWithOwnDtoSchema
>;
