import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import { BillingFeatureStandingDtoSchema } from "./billing.js";
import { BrandHexSchema } from "./brand-theme.js";
import {
  GATEQ_EMBED_ORIGINS_MAX,
  GatewayDisplayNameSchema,
  GatewayEmbedOriginSchema,
  GatewayLogoRefSchema,
} from "./gateq-appearance.js";

/**
 * `/v1/gateq` — an investor organisation's inbound gateway (CQ-GATE-001).
 *
 *   gateway mode ≠ qualification outcome ≠ access decision
 *   GateQ published policy ≠ investor mandate
 *   qualified ≠ good company ≠ investment-ready ≠ recommended
 *
 * Two audiences on one prefix, and the split is deliberate. Everything
 * under `/v1/gateq/gateways` is the organisation's own configuration and
 * requires an authorised member of the organisation that owns it.
 * `/v1/gateq/public/{publicId}` is the only anonymous surface in the
 * product, and what it returns is a whitelist: a published gateway's own
 * public wording and the KINDS of thing it asks about, never the values it
 * was configured with.
 *
 * What is deliberately absent: anonymous application creation, document
 * upload and the applicant interview. Those are GATE-002.
 */

export const GATEQ_GATEWAYS_PATH = "/v1/gateq/gateways" as const;
export const GATEQ_GATEWAY_PATH = "/v1/gateq/gateways/:gatewayId" as const;
export const GATEQ_GATEWAY_VERSIONS_PATH =
  "/v1/gateq/gateways/:gatewayId/versions" as const;
export const GATEQ_GATEWAY_VERSION_PATH =
  "/v1/gateq/gateways/:gatewayId/versions/:versionId" as const;
export const GATEQ_GATEWAY_PUBLISH_PATH =
  "/v1/gateq/gateways/:gatewayId/versions/:versionId/publish" as const;
export const GATEQ_GATEWAY_QUALIFY_PATH =
  "/v1/gateq/gateways/:gatewayId/qualify" as const;
export const GATEQ_PUBLIC_GATEWAY_PATH = "/v1/gateq/public/:publicId" as const;

export const GatewayInboundModeDtoSchema = z.enum([
  "CLOSED",
  "QUALIFIED",
  "OPEN",
]);
export type GatewayInboundModeDto = z.infer<typeof GatewayInboundModeDtoSchema>;

export const CriterionRequirednessDtoSchema = z.enum(["REQUIRED", "PREFERRED"]);

export const CriterionTypeDtoSchema = z.enum([
  "TAXONOMY",
  "GEOGRAPHY",
  "STAGE",
  "RAISE_SIZE",
  "CHEQUE_COMPATIBILITY",
  "EXCLUDED_TAXONOMY",
]);

const DecimalAmountSchema = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/);
const CurrencySchema = z.string().regex(/^[A-Z]{3}$/);

/**
 * One configured rule, as a client sends it.
 *
 * A closed discriminated union: there is no free-text sector here and no
 * escape hatch, because a gateway's stored authority is canonical taxonomy
 * node ids and a label a person typed is for display only.
 */
export const GatewayCriterionInputSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("TAXONOMY"),
      vocabularyCode: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
      allowedNodeIds: z.array(UuidSchema).min(1).max(64),
    })
    .strict(),
  z
    .object({
      type: z.literal("GEOGRAPHY"),
      allowedCountries: z
        .array(z.string().regex(/^[A-Z]{2}$/))
        .min(1)
        .max(64),
    })
    .strict(),
  z
    .object({
      type: z.literal("STAGE"),
      allowedStageCodes: z
        .array(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/))
        .min(1)
        .max(16),
    })
    .strict(),
  z
    .object({
      type: z.literal("RAISE_SIZE"),
      currency: CurrencySchema,
      minAmount: DecimalAmountSchema.nullable(),
      maxAmount: DecimalAmountSchema.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("CHEQUE_COMPATIBILITY"),
      currency: CurrencySchema,
      minCheque: DecimalAmountSchema,
      maxCheque: DecimalAmountSchema.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("EXCLUDED_TAXONOMY"),
      vocabularyCode: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
      excludedNodeIds: z.array(UuidSchema).min(1).max(64),
    })
    .strict(),
]);

export const GatewayDraftCriterionSchema = z
  .object({
    position: z.number().int().min(1).max(64),
    requiredness: CriterionRequirednessDtoSchema,
    label: z.string().min(1).max(120),
    config: GatewayCriterionInputSchema,
  })
  .strict();

export const CreateGatewayRequestSchema = z
  .object({
    /** Resolved against the caller's own organisation; never trusted as authority. */
    investorOrganisationId: UuidSchema,
    name: z.string().min(1).max(160),
  })
  .strict();
export type CreateGatewayRequest = z.infer<typeof CreateGatewayRequestSchema>;

export const GatewayDraftRequestSchema = z
  .object({
    inboundMode: GatewayInboundModeDtoSchema,
    publicTitle: z.string().min(1).max(160),
    publicDescription: z.string().min(1).max(2000).nullable().optional(),
    criteria: z.array(GatewayDraftCriterionSchema).max(64),
  })
  .strict();
export type GatewayDraftRequest = z.infer<typeof GatewayDraftRequestSchema>;

export const QualifyCompanyRequestSchema = z
  .object({ companyId: UuidSchema })
  .strict();

export const GatewayDtoSchema = z
  .object({
    id: UuidSchema,
    publicId: z.string(),
    name: z.string(),
    status: z.enum(["ACTIVE", "DISABLED"]),
    createdAt: z.string(),
  })
  .strict();
export type GatewayDto = z.infer<typeof GatewayDtoSchema>;

export const GatewayVersionDtoSchema = z
  .object({
    id: UuidSchema,
    versionNumber: z.number().int().min(1),
    status: z.enum(["DRAFT", "PUBLISHED", "SUPERSEDED", "ARCHIVED"]),
    inboundMode: GatewayInboundModeDtoSchema,
    publicTitle: z.string(),
    publicDescription: z.string().nullable(),
    publishedAt: z.string().nullable(),
  })
  .strict();
export type GatewayVersionDto = z.infer<typeof GatewayVersionDtoSchema>;

export const GatewayPolicyDtoSchema = z
  .object({
    gateway: GatewayDtoSchema,
    version: GatewayVersionDtoSchema,
    criteria: z.array(GatewayDraftCriterionSchema.extend({ id: UuidSchema })),
  })
  .strict();
export type GatewayPolicyDto = z.infer<typeof GatewayPolicyDtoSchema>;

/**
 * B12 (directive 2026-11-13 §5): how applicants may do the interview.
 * TEXT (typing) is always permitted: it is the accessible fallback and is
 * never switched off. VOICE is talking with Q; VIDEO is the face-to-face
 * room, which also needs the organisation's plan to include it. What is
 * actually offered also depends on the service being switched on.
 */
export const GATEQ_INTERVIEW_MODES = ["TEXT", "VOICE", "VIDEO"] as const;
export const GateqInterviewModeSchema = z.enum(GATEQ_INTERVIEW_MODES);
export type GateqInterviewMode = z.infer<typeof GateqInterviewModeSchema>;

export const GatewayInterviewOptionsSchema = z
  .object({
    permitted: z.array(GateqInterviewModeSchema).min(1).max(3),
    defaultMode: GateqInterviewModeSchema,
  })
  .strict()
  .refine((o) => o.permitted.includes("TEXT"), {
    message: "typing is always permitted",
    path: ["permitted"],
  })
  .refine((o) => new Set(o.permitted).size === o.permitted.length, {
    message: "each option once",
    path: ["permitted"],
  })
  .refine((o) => o.permitted.includes(o.defaultMode), {
    message: "the default must be a permitted option",
    path: ["defaultMode"],
  });
export type GatewayInterviewOptions = z.infer<
  typeof GatewayInterviewOptionsSchema
>;

/** What every gateway offered before B12, and what an unset version means. */
export const DEFAULT_GATEWAY_INTERVIEW_OPTIONS: GatewayInterviewOptions = {
  permitted: ["TEXT", "VOICE", "VIDEO"],
  defaultMode: "TEXT",
};

/**
 * Its own path rather than new fields on the strict draft DTOs, so a web
 * and an API release can deploy in either order: an older API answers 404
 * here (the studio hides the section), and an older web never calls it.
 * GET needs investor.gateway.view; PUT needs investor.gateway.edit and a
 * DRAFT version (organisation admins; members read only, decision 110).
 */
export const GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH =
  "/v1/gateq/gateways/:gatewayId/versions/:versionId/interview-options" as const;

export const GatewayInterviewOptionsRequestSchema =
  GatewayInterviewOptionsSchema;
export type GatewayInterviewOptionsRequest = GatewayInterviewOptions;

export const GatewayInterviewOptionsDtoSchema = z
  .object({
    versionId: UuidSchema,
    options: GatewayInterviewOptionsSchema,
    /** The caller may change these options now (an admin, on a draft). */
    editable: z.boolean(),
    /**
     * The organisation's plan standing for paid video interviews; null
     * when the server cannot say (wording only, never authority).
     */
    videoPlan: BillingFeatureStandingDtoSchema.nullable(),
  })
  .strict();
export type GatewayInterviewOptionsDto = z.infer<
  typeof GatewayInterviewOptionsDtoSchema
>;

/**
 * What a qualification tells the organisation.
 *
 * Reason codes, never prose: REC-007's lesson is that a natural-language
 * layer belongs above a deterministic one, and Q may turn one of these
 * into a sentence without ever deciding which one it is. No number of any
 * kind appears here, because a number would be a score.
 */
export const QualificationCriterionDtoSchema = z
  .object({
    criterionId: UuidSchema,
    label: z.string(),
    requiredness: CriterionRequirednessDtoSchema,
    dimension: CriterionTypeDtoSchema,
    // UNRESOLVED (decision 91): the applicant's own values disagree.
    status: z.enum(["MATCH", "NO_MATCH", "UNKNOWN", "UNRESOLVED"]),
    reasonCode: z.string().max(64),
    observed: z.string().max(64).nullable(),
  })
  .strict();

export const QualificationResultDtoSchema = z
  .object({
    gatewayId: UuidSchema,
    gatewayVersionNumber: z.number().int().min(1),
    inboundMode: GatewayInboundModeDtoSchema,
    outcome: z.enum([
      "QUALIFIED",
      "NOT_QUALIFIED",
      "INSUFFICIENT_INFORMATION",
      "UNRESOLVED",
    ]),
    access: z.enum(["MAY_APPLY", "MAY_NOT_APPLY", "NEEDS_INFORMATION"]),
    accessReasonCode: z.string().max(64),
    criteria: z.array(QualificationCriterionDtoSchema).max(64),
    evaluatedAt: z.string(),
  })
  .strict();
export type QualificationResultDto = z.infer<
  typeof QualificationResultDtoSchema
>;

/**
 * The anonymous projection of a published gateway (§19–§20).
 *
 * A whitelist, and the shape is the enforcement: there is no field here
 * for a mandate, a member, a draft, a node id, an internal identifier or a
 * rejection rule, so none of them can be returned by forgetting to remove
 * one. `criteria` carries the kind of thing asked about and the label the
 * organisation chose — enough for a founder to decide whether to apply,
 * and not the organisation's commercial position.
 */
export const PublicGatewayDtoSchema = z
  .object({
    publicId: z.string(),
    organisationDisplayName: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    inboundMode: GatewayInboundModeDtoSchema,
    acceptingApplications: z.boolean(),
    criteria: z
      .array(
        z
          .object({
            label: z.string(),
            requiredness: CriterionRequirednessDtoSchema,
            dimension: CriterionTypeDtoSchema,
          })
          .strict(),
      )
      .max(64),
    publishedAt: z.string(),
    /**
     * The organisation's photo and cover, short-lived signed URLs, only
     * where its own Q Card shows them to the public (founder ask
     * 2026-10-04). Absent or null: nothing to show.
     */
    organisationPhotoUrl: z.string().url().nullable().optional(),
    organisationCoverUrl: z.string().url().nullable().optional(),
    /**
     * F4: the investor's published promise to founders, "we reply to every
     * qualified application within N working days". Absent or null: no
     * promise was made, and none is implied.
     */
    replyWithinDays: z.number().int().min(1).max(60).nullable().optional(),
    /**
     * B6: the investing organisation's own brand colour, lowercase
     * #rrggbb, only when its tenant set one of its own (the platform
     * default is Capital Q's and is never echoed). The web derives AA-safe
     * accent tokens from it; absent or null: Capital Q's accent.
     */
    organisationAccentHex: BrandHexSchema.nullable().optional(),
    /**
     * B7: the sites the organisation allows to frame its embed (origins
     * only). Absent or empty: any site may, as before. Sites that embed a
     * public gateway are public places, so listing them discloses nothing.
     */
    embedOrigins: z
      .array(GatewayEmbedOriginSchema)
      .max(GATEQ_EMBED_ORIGINS_MAX)
      .optional(),
    /**
     * Brand from website (2026-11-14): the name the organisation's admins
     * chose to show on their gateway. Absent: the canonical record's name
     * (organisationDisplayName), which stays the authority everywhere else.
     */
    gatewayDisplayName: GatewayDisplayNameSchema.nullable().optional(),
    /**
     * The gateway's logo, stored by Capital Q (never hot-linked): served at
     * GATEQ_PUBLIC_GATEWAY_LOGO_PATH; the asset id makes the URL change
     * when the logo does. ICON: the site's icon, which the admin chose
     * knowing it is not a full logo.
     */
    gatewayLogo: GatewayLogoRefSchema.nullable().optional(),
  })
  .strict();
export type PublicGatewayDto = z.infer<typeof PublicGatewayDtoSchema>;

// ---------------------------------------------------------------------------
// Q.05 · investors' published gates, checked for a founder's own company
// ---------------------------------------------------------------------------

/**
 * `GET /v1/gateq/investor-gates?ids=a,b` — for a founder: which of these
 * investor organisations has a published gate, and how their OWN company
 * stands on each published criterion (met, not met, not known yet).
 *
 * Only what the gate already publishes (the investor's labels, what kind
 * of thing each asks about) plus the same deterministic qualification the
 * application runs; never a threshold, never a mandate, never a score. The
 * company is the caller's own, resolved by the server.
 */
export const GATEQ_INVESTOR_GATES_PATH = "/v1/gateq/investor-gates" as const;
export const GATEQ_INVESTOR_GATES_MAX = 50;

export const InvestorGatesQuerySchema = z
  .object({
    ids: z
      .string()
      .max(GATEQ_INVESTOR_GATES_MAX * 37)
      .transform((value) => [
        ...new Set(value.split(",").filter((id) => id.length > 0)),
      ])
      .pipe(z.array(UuidSchema).min(1).max(GATEQ_INVESTOR_GATES_MAX)),
  })
  .strict();

export const GateCriterionStandingSchema = z.enum([
  "MET",
  "NOT_MET",
  "UNKNOWN",
]);
export type GateCriterionStanding = z.infer<typeof GateCriterionStandingSchema>;

export const InvestorGateFitDtoSchema = z
  .object({
    investorOrganisationId: UuidSchema,
    publicId: z.string().max(64),
    title: z.string().max(160),
    acceptingApplications: z.boolean(),
    criteria: z
      .array(
        z
          .object({
            label: z.string().max(120),
            requiredness: CriterionRequirednessDtoSchema,
            dimension: CriterionTypeDtoSchema,
            standing: GateCriterionStandingSchema,
          })
          .strict(),
      )
      .max(64),
  })
  .strict();
export type InvestorGateFitDto = z.infer<typeof InvestorGateFitDtoSchema>;

export const InvestorGateFitListDtoSchema = z
  .object({
    items: z.array(InvestorGateFitDtoSchema).max(GATEQ_INVESTOR_GATES_MAX),
  })
  .strict();
export type InvestorGateFitListDto = z.infer<
  typeof InvestorGateFitListDtoSchema
>;

// ---------------------------------------------------------------------------
// P7 · reading a mandate into a DRAFT gate policy
// ---------------------------------------------------------------------------

export const GATEQ_GATEWAY_POLICY_EXTRACTIONS_PATH =
  "/v1/gateq/gateways/:gatewayId/policy-extractions" as const;

export const GATEQ_MANDATE_TEXT_MAX_CHARS = 20_000;

/**
 * The investor's mandate, pasted or read from a text file in their browser.
 * Consequential enough to be idempotent: one `clientRequestId` is one
 * reading, however often a flaky connection retries it.
 */
export const PolicyExtractionRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(GATEQ_MANDATE_TEXT_MAX_CHARS),
    sourceKind: z.enum(["PASTED_TEXT", "UPLOADED_FILE"]),
    clientRequestId: z
      .string()
      .min(8)
      .max(128)
      .regex(/^[A-Za-z0-9:_-]+$/),
  })
  .strict();
export type PolicyExtractionRequest = z.infer<
  typeof PolicyExtractionRequestSchema
>;

export const MandateDimensionDtoSchema = z.enum([
  "STAGE",
  "GEOGRAPHY",
  "SECTOR",
  "CHEQUE",
]);

/** One proposed criterion. A draft: nothing is a rule until published. */
export const PolicyProposalDtoSchema = z
  .object({
    dimension: MandateDimensionDtoSchema,
    requiredness: CriterionRequirednessDtoSchema,
    label: z.string().min(1).max(120),
    config: GatewayCriterionInputSchema,
    valueLabels: z.array(z.string().max(200)).max(64),
    quote: z.string().max(240),
  })
  .strict();
export type PolicyProposalDto = z.infer<typeof PolicyProposalDtoSchema>;

export const PolicyExtractionDtoSchema = z
  .object({
    extractionId: UuidSchema,
    readerVersion: z.string().max(64),
    proposals: z.array(PolicyProposalDtoSchema).max(64),
    /** What the mandate never said. Unknown, not "anything goes". */
    notFound: z.array(MandateDimensionDtoSchema).max(4),
    /** Places named negatively. Reported for the investor; never a rule. */
    excludedPlaces: z.array(z.string().max(200)).max(64),
    deduplicated: z.boolean(),
  })
  .strict();
export type PolicyExtractionDto = z.infer<typeof PolicyExtractionDtoSchema>;
