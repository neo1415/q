import { z } from "zod";

import { DecimalStringSchema } from "../common/decimal.js";
import { UuidSchema } from "../common/ids.js";
import { CurrencyCodeSchema } from "../common/money.js";
import {
  createCursorPageSchema,
  CursorSchema,
  PageSizeSchema,
} from "../common/pagination.js";
import { UtcTimestampSchema } from "../common/time.js";
import { ResourceVersionSchema } from "../common/version.js";
import { StageCodeSchema } from "./companies.js";

/**
 * `/v1/investors/:investorOrganisationId/mandates` -- the declared investor
 * mandate contract.
 *
 * A mandate is what an investor organisation explicitly says it is looking
 * for: cheque range, stages, geographies, sectors, business and founder
 * attributes, green and red flags, hard exclusions, discovery style and
 * private narrative. It is declared policy only:
 *
 *   Declared Mandate ≠ Observed Behaviour ≠ Q Inference ≠ GateQ ≠ Deployment State
 *
 * Constraints are DATA, never rules: closed dimension and operator
 * vocabularies, three typed value shapes, bounded sizes. There is no
 * expression language and nothing here is ever executed.
 *
 * This is the organisation-internal contract. A future founder-facing
 * Investor Profile projection must not reuse these DTOs: they carry raw
 * mandate text and the full declared constraint set.
 */

export const INVESTOR_MANDATE_STATUSES = ["DRAFT", "ACTIVE", "CLOSED"] as const;
export const InvestorMandateStatusSchema = z.enum(INVESTOR_MANDATE_STATUSES);
export type InvestorMandateStatus = z.infer<typeof InvestorMandateStatusSchema>;

/**
 * How far discovery may stray from the explicit mandate. None of these
 * bypasses a hard exclusion, and none is GateQ inbound policy.
 */
export const DISCOVERY_MODES = ["STRICT", "BALANCED", "EXPLORATORY"] as const;
export const DiscoveryModeSchema = z.enum(DISCOVERY_MODES);
export type DiscoveryMode = z.infer<typeof DiscoveryModeSchema>;

/**
 * Declared preference strength. AVOID is a soft negative (the candidate may
 * still appear); HARD_EXCLUSION makes the candidate ineligible in standard
 * discovery. They are never collapsed. Ranking weights are not defined here.
 */
export const MANDATE_PREFERENCE_CLASSES = [
  "MUST",
  "STRONG",
  "NICE",
  "NEUTRAL",
  "AVOID",
  "HARD_EXCLUSION",
] as const;
export const MandatePreferenceClassSchema = z.enum(MANDATE_PREFERENCE_CLASSES);
export type MandatePreferenceClass = z.infer<
  typeof MandatePreferenceClassSchema
>;

export const MANDATE_CONSTRAINT_OPERATORS = [
  "EQ",
  "NEQ",
  "IN",
  "NOT_IN",
  "GTE",
  "LTE",
  "BETWEEN",
] as const;
export const MandateConstraintOperatorSchema = z.enum(
  MANDATE_CONSTRAINT_OPERATORS,
);
export type MandateConstraintOperator = z.infer<
  typeof MandateConstraintOperatorSchema
>;

/**
 * The closed V1 dimension allowlist. Investment-relevant business and
 * founder dimensions only: no protected or sensitive personal
 * characteristic can be expressed, by construction.
 *
 * `cheque.typical` is derived from `chequeRange.typical` and is not
 * accepted as a client-supplied constraint; `custom.text` is stored but is
 * MANUAL_ONLY for automated use.
 */
export const MANDATE_CONSTRAINT_INPUT_DIMENSIONS = [
  "stage",
  "geography.country",
  "sector",
  "business.attribute",
  "founder.business_attribute",
  "green_flag",
  "red_flag",
  "investment_role",
  "custom.text",
] as const;
export const MANDATE_CONSTRAINT_DIMENSIONS = [
  ...MANDATE_CONSTRAINT_INPUT_DIMENSIONS,
  "cheque.typical",
] as const;
export const MandateConstraintInputDimensionSchema = z.enum(
  MANDATE_CONSTRAINT_INPUT_DIMENSIONS,
);
export const MandateConstraintDimensionSchema = z.enum(
  MANDATE_CONSTRAINT_DIMENSIONS,
);
export type MandateConstraintDimension = z.infer<
  typeof MandateConstraintDimensionSchema
>;

export const MANDATE_CONSTRAINTS_MAX = 100;
export const MANDATE_CONSTRAINT_CODES_MAX = 50;
export const MANDATE_CUSTOM_TEXT_MAX_LENGTH = 1000;
export const MANDATE_RAW_TEXT_MAX_LENGTH = 8192;
export const MANDATE_NAME_MAX_LENGTH = 120;

/** A bounded declared code. Not yet canonical taxonomy; CQ-TAX-002 maps it. */
export const DeclaredCodeSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, "expected a lower_snake_case code")
  .max(64);

/** A non-negative exact amount. Unknown is expressed by omission, never by zero. */
export const ChequeAmountSchema = DecimalStringSchema.refine(
  (value) => !value.startsWith("-"),
  { message: "a cheque amount cannot be negative" },
);

/** The three value shapes. `kind` is the discriminator; nothing else is accepted. */
export const MandateCodesValueSchema = z
  .object({
    kind: z.literal("codes"),
    values: z
      .array(z.string().min(1).max(64))
      .min(1)
      .max(MANDATE_CONSTRAINT_CODES_MAX),
  })
  .strict();
export const MandateAmountValueSchema = z
  .object({
    kind: z.literal("amount"),
    amount: ChequeAmountSchema,
    currency: CurrencyCodeSchema,
  })
  .strict();
export const MandateTextValueSchema = z
  .object({
    kind: z.literal("text"),
    text: z.string().trim().min(1).max(MANDATE_CUSTOM_TEXT_MAX_LENGTH),
  })
  .strict();
export const MandateConstraintValueSchema = z.discriminatedUnion("kind", [
  MandateCodesValueSchema,
  MandateAmountValueSchema,
  MandateTextValueSchema,
]);
export type MandateConstraintValue = z.infer<
  typeof MandateConstraintValueSchema
>;

/** importance = HARD_EXCLUSION ⇔ isHardExclusion. Contradictions fail validation. */
function hardExclusionCoherent(value: {
  importance: MandatePreferenceClass;
  isHardExclusion: boolean;
}): boolean {
  return (value.importance === "HARD_EXCLUSION") === value.isHardExclusion;
}

export const MandateConstraintInputSchema = z
  .object({
    dimension: MandateConstraintInputDimensionSchema,
    operator: MandateConstraintOperatorSchema,
    value: MandateConstraintValueSchema,
    importance: MandatePreferenceClassSchema,
    isHardExclusion: z.boolean(),
  })
  .strict()
  .refine(hardExclusionCoherent, {
    message: "importance HARD_EXCLUSION and isHardExclusion must agree",
    path: ["isHardExclusion"],
  });
export type MandateConstraintInput = z.infer<
  typeof MandateConstraintInputSchema
>;

const ConstraintListSchema = z
  .array(MandateConstraintInputSchema)
  .max(MANDATE_CONSTRAINTS_MAX);

export const MANDATE_TAXONOMY_PREFERENCES_MAX = 100;

/**
 * A declared preference for one canonical taxonomy node (CQ-TAX-001). The
 * node is a TaxonomyNodeId from the same vocabulary companies are
 * classified with; the strength is the existing preference scale, and
 * HARD_EXCLUSION ⇔ isExclusion. No new scale, no free text, no weight.
 */
export const MandateTaxonomyPreferenceInputSchema = z
  .object({
    nodeId: UuidSchema,
    preferenceStrength: MandatePreferenceClassSchema,
    isExclusion: z.boolean(),
  })
  .strict()
  .refine(
    (value) =>
      (value.preferenceStrength === "HARD_EXCLUSION") === value.isExclusion,
    {
      message: "preferenceStrength HARD_EXCLUSION and isExclusion must agree",
      path: ["isExclusion"],
    },
  );
export type MandateTaxonomyPreferenceInput = z.infer<
  typeof MandateTaxonomyPreferenceInputSchema
>;

const TaxonomyPreferenceListSchema = z
  .array(MandateTaxonomyPreferenceInputSchema)
  .max(MANDATE_TAXONOMY_PREFERENCES_MAX)
  .refine(
    (items) => new Set(items.map((item) => item.nodeId)).size === items.length,
    { message: "each taxonomy node may appear once" },
  );

/**
 * The cheque envelope on the wire. Persisted as min / max / currency on the
 * mandate; `typical` becomes a `cheque.typical` constraint. Exact strings
 * only. Ordering (min ≤ typical ≤ max) is checked with exact-decimal
 * comparison in the domain, never with floating point.
 */
export const MandateChequeRangeSchema = z
  .object({
    currency: CurrencyCodeSchema,
    min: ChequeAmountSchema.optional(),
    typical: ChequeAmountSchema.optional(),
    max: ChequeAmountSchema.optional(),
  })
  .strict();
export type MandateChequeRange = z.infer<typeof MandateChequeRangeSchema>;

const NameSchema = z.string().trim().min(1).max(MANDATE_NAME_MAX_LENGTH);
const RawTextSchema = z.string().trim().min(1).max(MANDATE_RAW_TEXT_MAX_LENGTH);

export const CreateInvestorMandateRequestSchema = z
  .object({
    name: NameSchema,
    discoveryMode: DiscoveryModeSchema.optional(),
    chequeRange: MandateChequeRangeSchema.optional(),
    minStageCode: StageCodeSchema.optional(),
    maxStageCode: StageCodeSchema.optional(),
    rawMandateText: RawTextSchema.optional(),
    constraints: ConstraintListSchema.optional(),
    taxonomyPreferences: TaxonomyPreferenceListSchema.optional(),
  })
  .strict();
export type CreateInvestorMandateRequest = z.infer<
  typeof CreateInvestorMandateRequestSchema
>;

export const INVESTOR_MANDATE_EDITABLE_FIELDS = [
  "name",
  "discoveryMode",
  "chequeRange",
  "minStageCode",
  "maxStageCode",
  "rawMandateText",
  "constraints",
  "taxonomyPreferences",
] as const;
export type InvestorMandateEditableField =
  (typeof INVESTOR_MANDATE_EDITABLE_FIELDS)[number];

/**
 * A declared-policy snapshot update. `constraints`, when present, replaces
 * the whole client-editable constraint set atomically; `chequeRange`
 * replaces the whole cheque envelope including the typical cheque. `null`
 * clears an optional field. No status, effective dates, tenant, investor or
 * creator fields exist here.
 */
export const UpdateInvestorMandateRequestSchema = z
  .object({
    expectedVersion: ResourceVersionSchema,
    name: NameSchema.optional(),
    discoveryMode: DiscoveryModeSchema.nullable().optional(),
    chequeRange: MandateChequeRangeSchema.nullable().optional(),
    minStageCode: StageCodeSchema.nullable().optional(),
    maxStageCode: StageCodeSchema.nullable().optional(),
    rawMandateText: RawTextSchema.nullable().optional(),
    constraints: ConstraintListSchema.optional(),
    taxonomyPreferences: TaxonomyPreferenceListSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      INVESTOR_MANDATE_EDITABLE_FIELDS.some(
        (field) => value[field] !== undefined,
      ),
    { message: "expected at least one field to update" },
  );
export type UpdateInvestorMandateRequest = z.infer<
  typeof UpdateInvestorMandateRequestSchema
>;

/** Activation and closure carry the version the client read, when it has one. */
export const InvestorMandateTransitionRequestSchema = z
  .object({
    expectedVersion: ResourceVersionSchema.optional(),
  })
  .strict();
export type InvestorMandateTransitionRequest = z.infer<
  typeof InvestorMandateTransitionRequestSchema
>;

export const InvestorMandateConstraintDtoSchema = z.object({
  id: UuidSchema,
  dimension: MandateConstraintInputDimensionSchema,
  operator: MandateConstraintOperatorSchema,
  value: MandateConstraintValueSchema,
  importance: MandatePreferenceClassSchema,
  isHardExclusion: z.boolean(),
});
export type InvestorMandateConstraintDto = z.infer<
  typeof InvestorMandateConstraintDtoSchema
>;

/** A stored taxonomy preference: the node's identity plus the declared strength. */
export const InvestorMandateTaxonomyPreferenceDtoSchema = z.object({
  nodeId: UuidSchema,
  vocabularyCode: z.string(),
  canonicalCode: z.string(),
  preferenceStrength: MandatePreferenceClassSchema,
  isExclusion: z.boolean(),
  /**
   * The node's display name, on `GET .../mandates/:mandateId` only (mobile
   * page loaders item 14). Absent when the name could not be read; the
   * client then says the canonical code in words.
   */
  displayName: z.string().max(200).optional(),
});
export type InvestorMandateTaxonomyPreferenceDto = z.infer<
  typeof InvestorMandateTaxonomyPreferenceDtoSchema
>;

/** Organisation-internal. Carries raw text and every declared constraint. */
export const InvestorMandateDtoSchema = z.object({
  id: UuidSchema,
  investorOrganisationId: UuidSchema,
  name: z.string(),
  status: InvestorMandateStatusSchema,
  effectiveFrom: UtcTimestampSchema.nullable(),
  effectiveTo: UtcTimestampSchema.nullable(),
  discoveryMode: DiscoveryModeSchema.nullable(),
  chequeRange: MandateChequeRangeSchema.nullable(),
  minStageCode: z.string().nullable(),
  maxStageCode: z.string().nullable(),
  rawMandateText: z.string().nullable(),
  constraints: z.array(InvestorMandateConstraintDtoSchema),
  taxonomyPreferences: z.array(InvestorMandateTaxonomyPreferenceDtoSchema),
  version: ResourceVersionSchema,
  createdAt: UtcTimestampSchema,
  updatedAt: UtcTimestampSchema,
});
export type InvestorMandateDto = z.infer<typeof InvestorMandateDtoSchema>;

export const InvestorMandateSummaryDtoSchema = z.object({
  id: UuidSchema,
  investorOrganisationId: UuidSchema,
  name: z.string(),
  status: InvestorMandateStatusSchema,
  discoveryMode: DiscoveryModeSchema.nullable(),
  effectiveFrom: UtcTimestampSchema.nullable(),
  effectiveTo: UtcTimestampSchema.nullable(),
  version: ResourceVersionSchema,
  createdAt: UtcTimestampSchema,
});
export type InvestorMandateSummaryDto = z.infer<
  typeof InvestorMandateSummaryDtoSchema
>;

export const ListInvestorMandatesResponseSchema = createCursorPageSchema(
  InvestorMandateSummaryDtoSchema,
);
export type ListInvestorMandatesResponse = z.infer<
  typeof ListInvestorMandatesResponseSchema
>;

/** Query-string form: values arrive as strings. Status is the only filter. */
export const ListInvestorMandatesQuerySchema = z
  .object({
    cursor: CursorSchema.optional(),
    limit: z.preprocess(
      (value) =>
        value === undefined || value === "" ? undefined : Number(value),
      PageSizeSchema.optional(),
    ),
    status: InvestorMandateStatusSchema.optional(),
  })
  .strict();
export type ListInvestorMandatesQuery = z.infer<
  typeof ListInvestorMandatesQuerySchema
>;

export const INVESTOR_MANDATES_SUFFIX = "/mandates" as const;
export const INVESTOR_MANDATE_ACTIVATE_SUFFIX = "/activate" as const;
export const INVESTOR_MANDATE_CLOSE_SUFFIX = "/close" as const;

/**
 * "Show me companies now" (owner 2026-10-28; mobile 2026-12-04): Discover
 * switched on with the mandate defined so far. With no ACTIVE mandate and
 * exactly one DRAFT, that draft is activated; otherwise nothing changes
 * and the outcome says why. The rule is the investors package's
 * (`startDiscoverWithMandateSoFar`); the route is the app action
 * `investor.mandate.start_discover`.
 */
export const INVESTOR_MANDATE_START_DISCOVER_SUFFIX =
  "/start-discover" as const;

export const START_DISCOVER_OUTCOMES = [
  /** An ACTIVE mandate already shapes Discover: nothing changed. */
  "ALREADY_ACTIVE",
  /** Their one DRAFT mandate is now ACTIVE. */
  "ACTIVATED",
  /** No mandate to switch on: they define one in setup first. */
  "NO_DRAFT",
  /** Several drafts: which one to use is theirs to say, in setup. */
  "SEVERAL_DRAFTS",
] as const;
export const StartDiscoverOutcomeSchema = z.enum(START_DISCOVER_OUTCOMES);
export type StartDiscoverOutcome = z.infer<typeof StartDiscoverOutcomeSchema>;

/** No fields: the organisation is the path's, the mandate the rule's. */
export const StartDiscoverWithMandateRequestSchema = z.object({}).strict();
export type StartDiscoverWithMandateRequest = z.infer<
  typeof StartDiscoverWithMandateRequestSchema
>;

export const StartDiscoverWithMandateResponseSchema = z
  .object({
    outcome: StartDiscoverOutcomeSchema,
    /** The mandate Discover uses now; null when nothing changed for want of one. */
    mandateId: UuidSchema.nullable(),
  })
  .strict();
export type StartDiscoverWithMandateResponse = z.infer<
  typeof StartDiscoverWithMandateResponseSchema
>;
