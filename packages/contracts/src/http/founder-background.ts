import { z } from "zod";

import { ResourceVersionSchema } from "../common/version.js";
import {
  BUSINESS_TITLE_MAX_LENGTH,
  FOUNDER_SUMMARY_MAX_LENGTH,
} from "./company-team.js";

/**
 * A founder's own background from their profile (F4; moved from the web on
 * 4 Dec 2026 so a phone saves it the same way): their title at the company,
 * previous roles and education, in one save. The founder profile and the
 * membership title stay two separate facts underneath (company-team.ts);
 * this is the one step a client takes. About the caller only: no person id
 * is accepted; the company in the path is input, and the companies service
 * decides whether it is theirs.
 *
 * `PUT /v1/companies/:companyId/founder-background/me` with an
 * Idempotency-Key.
 */
export const COMPANY_FOUNDER_BACKGROUND_ME_SUFFIX =
  "/founder-background/me" as const;
export const COMPANY_FOUNDER_BACKGROUND_ME_PATH =
  `/v1/companies/:companyId${COMPANY_FOUNDER_BACKGROUND_ME_SUFFIX}` as const;

export const companyFounderBackgroundMePath = (companyId: string): string =>
  COMPANY_FOUNDER_BACKGROUND_ME_PATH.replace(
    ":companyId",
    encodeURIComponent(companyId),
  );

const BackgroundTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(BUSINESS_TITLE_MAX_LENGTH);
const BackgroundSummarySchema = z
  .string()
  .trim()
  .min(1)
  .max(FOUNDER_SUMMARY_MAX_LENGTH);

export const SaveFounderBackgroundRequestSchema = z
  .object({
    /**
     * Their title at the company; null clears it; absent leaves it. Their
     * relationship to the company and whether they are a founder are kept
     * as their membership holds them.
     */
    businessTitle: BackgroundTitleSchema.nullable().optional(),
    /** Previous roles and education, saved together; absent leaves both. */
    summaries: z
      .object({
        /** The founder profile's version as the client read it; absent on first creation. */
        expectedVersion: ResourceVersionSchema.optional(),
        professionalSummary: BackgroundSummarySchema.nullable(),
        backgroundSummary: BackgroundSummarySchema.nullable(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type SaveFounderBackgroundRequest = z.infer<
  typeof SaveFounderBackgroundRequestSchema
>;

export const SaveFounderBackgroundResponseSchema = z
  .object({
    /** The founder profile's version after the save; null: summaries not sent. */
    profileVersion: ResourceVersionSchema.nullable(),
    /** Whether the title was written. */
    titleSaved: z.boolean(),
  })
  .strict();
export type SaveFounderBackgroundResponse = z.infer<
  typeof SaveFounderBackgroundResponseSchema
>;
