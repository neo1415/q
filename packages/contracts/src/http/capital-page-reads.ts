import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { UtcTimestampSchema } from "../common/time.js";

// Mobile page loaders item 14 (5 Dec 2026): what the investor's Capital
// view composed in the web, answered by the API so a phone reads it too.
// Kept out of http/index.ts (at its line baseline).

/**
 * `GET /v1/network/commitments/mine?include=unrecorded`: the investor's own
 * commitments, plus the invested companies with no commitment recorded at
 * all. Without `include` the read is unchanged (no `unrecorded` key).
 */
export const MyCommitmentsQuerySchema = z
  .object({ include: z.literal("unrecorded").optional() })
  .strict();
export type MyCommitmentsQuery = z.infer<typeof MyCommitmentsQuerySchema>;

/**
 * An INVESTED relationship with a company that has no commitment of theirs
 * at all: an amount not known, said and recordable, never a zero (design
 * 2026-10-20).
 */
export const UnrecordedInvestmentDtoSchema = z
  .object({
    relationshipId: UuidSchema,
    companyId: UuidSchema,
    name: z.string(),
    /** When the relationship became INVESTED. */
    since: UtcTimestampSchema,
  })
  .strict();
export type UnrecordedInvestmentDto = z.infer<
  typeof UnrecordedInvestmentDtoSchema
>;

/** Null when their relationships could not be read (unknown, not none). */
export const UnrecordedInvestmentsSchema = z
  .array(UnrecordedInvestmentDtoSchema)
  .max(200)
  .nullable();
