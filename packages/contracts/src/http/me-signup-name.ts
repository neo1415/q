import { z } from "zod";

/**
 * `POST /v1/me/signup-name` (page loaders item 5, 5 Dec 2026): the name a
 * person typed when they created their account becomes their profile's
 * name, once.
 *
 * The profile the database makes reads nothing a person supplied, so the
 * sign-up name waits on the account until a client copies it across. This
 * is that copy, server-side: it writes only when the profile has no name,
 * and never overwrites one (a name they changed since is theirs). A repeat
 * changes nothing and answers with the name as it stands, so a client may
 * call it on every arrival. It is the person's own name about themselves,
 * under their own verified session; it is authority for nothing.
 */
export const ME_SIGNUP_NAME_PATH = "/v1/me/signup-name" as const;

export const AdoptSignupNameRequestSchema = z
  .object({
    /** The name on the account, as they typed it at sign-up. */
    displayName: z.string().trim().min(1).max(80),
  })
  .strict();
export type AdoptSignupNameRequest = z.infer<
  typeof AdoptSignupNameRequestSchema
>;

export const AdoptSignupNameResponseSchema = z
  .object({
    /** The profile's name now. */
    displayName: z.string().nullable(),
    /** True only when this call wrote it; false: it already had one. */
    adopted: z.boolean(),
  })
  .strict();
export type AdoptSignupNameResponse = z.infer<
  typeof AdoptSignupNameResponseSchema
>;
