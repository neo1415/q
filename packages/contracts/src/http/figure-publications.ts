import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { EvidenceStatusSchema } from "../evidence/vocabulary.js";
import { FigureValueDtoSchema } from "./figure-contradictions.js";

/**
 * A8 founder publish route (owner decision 116, ADR 0083).
 *
 * `GET /v1/companies/:companyId/figure-publications` — the founder's own
 * company figures, each with who can read it now and, when it cannot be
 * shown, why. Founder-only: anyone else gets 404.
 *
 * `POST .../figure-publications/publish` (app action
 * `company.figure.publish`, Idempotency-Key, card-only: confirmed by the
 * button, never by words): shows exactly {claimId, revisionId, value,
 * asOf} to the audience, network_visible or one relationship. If the
 * figure changed since, nothing is written (409); a refusal (conflicting
 * values, or cash, burn and runway together) is 409 with the reason.
 *
 * `POST .../figure-publications/withdraw` (`company.figure.withdraw`):
 * private to the company again, as a new revision.
 *
 * `GET /v1/companies/:companyId/published-figures` — what one investor
 * may read: published figures of a company they can see, network-wide or
 * for their own relationship only. Always company-stated, never scored.
 */
export const COMPANY_FIGURE_PUBLICATIONS_PATH =
  "/v1/companies/:companyId/figure-publications" as const;
export const COMPANY_FIGURE_PUBLISH_PATH =
  "/v1/companies/:companyId/figure-publications/publish" as const;
export const COMPANY_FIGURE_WITHDRAW_PATH =
  "/v1/companies/:companyId/figure-publications/withdraw" as const;
export const COMPANY_PUBLISHED_FIGURES_PATH =
  "/v1/companies/:companyId/published-figures" as const;

export const FigurePublicationParamsSchema = z
  .object({ companyId: UuidSchema })
  .strict();

export const FigureAudienceDtoSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("network_visible") }).strict(),
  z
    .object({
      scope: z.literal("relationship_shared"),
      relationshipId: UuidSchema,
    })
    .strict(),
]);
export type FigureAudienceDto = z.infer<typeof FigureAudienceDtoSchema>;

export const OwnFigureDtoSchema = z
  .object({
    claimId: UuidSchema,
    /** The revision the founder sees; the publish request binds to it. */
    revisionId: UuidSchema,
    claimKey: z.string().min(1).max(80),
    label: z.string().min(1).max(80),
    value: FigureValueDtoSchema,
    valueWords: z.string().min(1).max(80),
    asOf: z.iso.date().nullable(),
    dateWords: z.string().min(1).max(60),
    evidenceStatus: EvidenceStatusSchema,
    /** Null while private to the company. */
    publishedTo: FigureAudienceDtoSchema.nullable(),
    /** Why it cannot be shown now, in plain words; null when it can. */
    refusal: z.string().max(400).nullable(),
  })
  .strict();
export type OwnFigureDto = z.infer<typeof OwnFigureDtoSchema>;

export const OwnFiguresDtoSchema = z
  .object({ figures: z.array(OwnFigureDtoSchema).max(60) })
  .strict();
export type OwnFiguresDto = z.infer<typeof OwnFiguresDtoSchema>;

export const PublishFigureRequestSchema = z
  .object({
    claimId: UuidSchema,
    revisionId: UuidSchema,
    value: FigureValueDtoSchema,
    asOf: z.iso.date().nullable(),
    audience: FigureAudienceDtoSchema,
  })
  .strict();
export type PublishFigureRequest = z.infer<typeof PublishFigureRequestSchema>;

export const WithdrawFigureRequestSchema = z
  .object({ claimId: UuidSchema })
  .strict();
export type WithdrawFigureRequest = z.infer<
  typeof WithdrawFigureRequestSchema
>;

export const FigurePublicationResponseSchema = z
  .object({
    outcome: z.enum([
      "PUBLISHED",
      "ALREADY_PUBLISHED",
      "WITHDRAWN",
      "ALREADY_WITHDRAWN",
    ]),
    claimId: UuidSchema,
  })
  .strict();
export type FigurePublicationResponse = z.infer<
  typeof FigurePublicationResponseSchema
>;

export const PublishedFigureDtoSchema = z
  .object({
    claimId: UuidSchema,
    claimKey: z.string().min(1).max(80),
    label: z.string().min(1).max(80),
    value: FigureValueDtoSchema,
    valueWords: z.string().min(1).max(80),
    asOf: z.iso.date().nullable(),
    dateWords: z.string().min(1).max(60),
    evidenceStatus: EvidenceStatusSchema,
    /** Always the company's own statement: shown as such, never scored. */
    stated: z.literal("COMPANY_STATED"),
    audience: z.enum(["NETWORK", "RELATIONSHIP"]),
  })
  .strict();
export type PublishedFigureDto = z.infer<typeof PublishedFigureDtoSchema>;

export const PublishedFiguresDtoSchema = z
  .object({ figures: z.array(PublishedFigureDtoSchema).max(50) })
  .strict();
export type PublishedFiguresDto = z.infer<typeof PublishedFiguresDtoSchema>;
