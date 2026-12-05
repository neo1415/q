import { z } from "zod";

import { HomeVerifyStateSchema } from "../q/home-block.js";

import { KybDtoSchema } from "./reviews-kyb.js";

/**
 * `GET /v1/kyb` (mobile page loaders, item 11; was the web shell's
 * `verify-state.ts`): verification standing plus what it means for the
 * person, decided once on the server by q-core's arrival rules so the web
 * shell, `/verification` and a phone agree.
 *
 * - `nudge`: where the shell's quiet "Verify you and <organisation>"
 *   reminder stands; null when nothing is asked of them (both verified, or
 *   a member the verified organisation confirmed).
 * - `optional`: the person's own verification is only offered (a member
 *   the verified organisation confirmed); setup does not stop for it.
 * - `parts`: which parts the form still asks for.
 *
 * Codes only: each client words them.
 */
export const KybViewDtoSchema = KybDtoSchema.extend({
  nudge: HomeVerifyStateSchema.nullable(),
  optional: z.boolean(),
  parts: z
    .object({
      organisation: z.boolean(),
      person: z.boolean(),
    })
    .strict(),
}).strict();
export type KybViewDto = z.infer<typeof KybViewDtoSchema>;
