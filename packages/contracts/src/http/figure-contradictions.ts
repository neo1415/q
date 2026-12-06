import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { UtcTimestampSchema } from "../common/time.js";
import {
  EvidenceStatusSchema,
  LifecycleStatusSchema,
  TruthClassSchema,
} from "../evidence/vocabulary.js";

/**
 * A8 remainder: a founder's own company figures that disagree, and their
 * settlement.
 *
 * `GET /v1/companies/:companyId/figure-contradictions` lists the company's
 * figure claims recorded for the same metric and date with different
 * values (from what they told Q, their deck or a public page), each with
 * its value, support and source. Founder-private: Evidence reads it only
 * for the organisation that owns the company; anyone else gets 404.
 *
 * `POST /v1/companies/:companyId/figure-contradictions/settle` (the app
 * action `company.figure.settle`, Idempotency-Key): `keep` names the
 * reading that is the company's figure, and every other reading becomes
 * SUPERSEDED with the reason kept in its history; `keep: null` lets both
 * stand, each marked CONTRADICTORY. No value changes, nothing is deleted.
 * `claimIds` are the readings shown: if they changed since, nothing is
 * written and the answer is 409.
 */
export const COMPANY_FIGURE_CONTRADICTIONS_PATH =
  "/v1/companies/:companyId/figure-contradictions" as const;
export const COMPANY_FIGURE_CONTRADICTION_SETTLE_PATH =
  "/v1/companies/:companyId/figure-contradictions/settle" as const;

export const FigureContradictionsParamsSchema = z
  .object({ companyId: UuidSchema })
  .strict();

export const FigureValueDtoSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("MONEY"),
      /** Exact decimal string; never a float, never converted. */
      amount: z.string().regex(/^\d{1,15}(?:\.\d{1,4})?$/u),
      currency: z.string().regex(/^[A-Z]{3}$/u),
    })
    .strict(),
  z
    .object({ kind: z.literal("COUNT"), value: z.number().int().min(0) })
    .strict(),
  z.object({ kind: z.literal("PERCENT"), value: z.number() }).strict(),
]);
export type FigureValueDto = z.infer<typeof FigureValueDtoSchema>;

export const FigureReadingDtoSchema = z
  .object({
    claimId: UuidSchema,
    value: FigureValueDtoSchema,
    /** "USD 120,000", "42", "3.5%". */
    valueWords: z.string().min(1).max(80),
    truthClass: TruthClassSchema,
    evidenceStatus: EvidenceStatusSchema,
    lifecycleStatus: LifecycleStatusSchema,
    recordedAt: UtcTimestampSchema,
    source: z
      .object({
        /** Null when the source cannot be read: unknown, never guessed. */
        kind: z
          .enum(["CONVERSATION", "DOCUMENT", "PUBLIC_WEB", "OTHER"])
          .nullable(),
        title: z.string().max(300).nullable(),
        page: z.number().int().min(1).nullable(),
      })
      .strict(),
  })
  .strict();
export type FigureReadingDto = z.infer<typeof FigureReadingDtoSchema>;

export const FigureContradictionDtoSchema = z
  .object({
    claimKey: z.string().min(1).max(80),
    /** "MRR", "licensed seats". */
    label: z.string().min(1).max(80),
    /** The date the figures are for (a month is dated its last day). */
    asOf: z.iso.date().nullable(),
    /** "for October 2026", "on 3 October 2026", "undated". */
    dateWords: z.string().min(1).max(60),
    status: z.enum(["OPEN", "BOTH_STAND"]),
    readings: z.array(FigureReadingDtoSchema).min(2).max(10),
  })
  .strict();
export type FigureContradictionDto = z.infer<
  typeof FigureContradictionDtoSchema
>;

export const FigureContradictionsDtoSchema = z
  .object({ contradictions: z.array(FigureContradictionDtoSchema).max(20) })
  .strict();
export type FigureContradictionsDto = z.infer<
  typeof FigureContradictionsDtoSchema
>;

export const SettleFigureContradictionRequestSchema = z
  .object({
    claimIds: z.array(UuidSchema).min(2).max(10),
    /** The reading that is the company's figure; null lets both stand. */
    keep: UuidSchema.nullable(),
  })
  .strict();
export type SettleFigureContradictionRequest = z.infer<
  typeof SettleFigureContradictionRequestSchema
>;

export const SettleFigureContradictionResponseSchema = z
  .object({
    outcome: z.enum(["SETTLED", "BOTH_STAND", "ALREADY_SETTLED"]),
    keptClaimId: UuidSchema.nullable(),
    revised: z.number().int().min(0),
  })
  .strict();
export type SettleFigureContradictionResponse = z.infer<
  typeof SettleFigureContradictionResponseSchema
>;
