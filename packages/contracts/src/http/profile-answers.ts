import { z } from "zod";

import { CapitalObjectiveDtoSchema } from "./capital-objectives.js";
import { InvestorMandateDtoSchema } from "./investor-mandates.js";
import { OnboardingSessionViewSchema } from "./onboarding.js";

/**
 * `GET /v1/me/profile/answers` (mobile page loaders, item 10; was the web
 * `/profile` page's `loadProfileAnswers`): what the person answered in
 * onboarding for the side they act for, composed on the server from the
 * API's own routes asked as them.
 *
 * - The side (founder or investor) is the person's own context, resolved on
 *   the server exactly as `GET /v1/q/me/context` resolves it; the client
 *   names nothing.
 * - `session`: their latest onboarding session for that journey (null: none,
 *   while a founder's capital objective exists).
 * - `labels`: taxonomy names for the node ids those answers hold, read in
 *   one batch (at most 40 ids).
 * - `mandate`: an investor's ACTIVE mandate as it stands now. It is the
 *   declared truth over the onboarding answers it began from (a change made
 *   through Q writes only the mandate): its stages, cheque range and thesis
 *   are shown in place of those answers; an unstated field leaves the
 *   answer shown.
 * - `objective`: a founder's current capital objective. Once one exists it
 *   IS the raise: it replaces the raise answers.
 * - `unavailable`: parts that could not be read; never turned into "none".
 *
 * Data only: grouping and wording are each client's.
 */
export const ME_PROFILE_ANSWERS_PATH = "/v1/me/profile/answers" as const;

/** No query parameters: an unknown one is refused, as on the other reads. */
export const ProfileAnswersQuerySchema = z.object({}).strict();

export const PROFILE_ANSWERS_TAXONOMY_IDS_MAX = 40;

export const ProfileAnswersPartSchema = z.enum([
  "LABELS",
  "MANDATE",
  "OBJECTIVE",
]);
export type ProfileAnswersPart = z.infer<typeof ProfileAnswersPartSchema>;

export const ProfileAnswersDtoSchema = z.discriminatedUnion("status", [
  z
    .object({
      status: z.literal("READ"),
      journey: z.enum(["founder", "investor"]),
      session: OnboardingSessionViewSchema.nullable(),
      completed: z.boolean(),
      labels: z.record(z.string(), z.string().max(200)),
      mandate: InvestorMandateDtoSchema.nullable(),
      objective: CapitalObjectiveDtoSchema.nullable(),
      unavailable: z.array(ProfileAnswersPartSchema).max(3),
    })
    .strict(),
  /** Nothing was ever answered, or they act for no company or firm. */
  z.object({ status: z.literal("NONE") }).strict(),
  /** Their context or session could not be read just now. */
  z.object({ status: z.literal("UNAVAILABLE") }).strict(),
]);
export type ProfileAnswersDto = z.infer<typeof ProfileAnswersDtoSchema>;
