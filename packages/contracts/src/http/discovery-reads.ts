import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import type { DiscoveryReasonDto, PublishedFitDto } from "./discovery.js";
import { InvestorGateFitDtoSchema, type InvestorGateFitDto } from "./gateq.js";
import type { PublicCardDto, PublicCardField } from "./public-identity.js";

/**
 * A founder's read of an investor, composed on the server (mobile loaders,
 * 5 Dec 2026, audit item 3; ADR 0023, QO-42). Carried on
 * `GET /v1/discovery/investors` items, on
 * `GET /v1/discovery/investors/:investorOrganisationId`, and on
 * `GET /v1/network/companies/:companyId/incoming-interest` items, so a
 * client never reads one Q Card per investor.
 *
 * Built ONLY from what the investor publishes: their Q Card as a signed-in
 * participant reads it, their published GateQ criteria with the founder's
 * own standing, and Discover's declared-profile reasons. The private
 * mandate never reaches this code: no field here could carry it. Unknown
 * stays unknown: an empty list is "not published", never "none", and an
 * unanswered criterion is UNKNOWN, never NOT_MET.
 *
 * The rules are pure functions over the published facts, kept here so the
 * server composes them and a client (or a design fixture) reads the same
 * answer. Deterministic: no model, no behaviour, no ranking input.
 */

const CardWordsSchema = z.array(z.string().min(1).max(400)).max(64);

/** What their Q Card publishes of their focus, as a participant reads it. */
export const PublishedFocusDtoSchema = z
  .object({
    stages: CardWordsSchema,
    sectors: CardWordsSchema,
    geographies: CardWordsSchema,
    businessModels: CardWordsSchema,
    customerTypes: CardWordsSchema,
    lookFor: CardWordsSchema,
    /** As the card states it, with its currency ("USD 250,000"). */
    cheque: z.string().min(1).max(400).nullable(),
    /** Their `/@handle`, when they have a live card. */
    handle: z.string().min(1).max(64).nullable(),
  })
  .strict();
export type PublishedFocusDto = z.infer<typeof PublishedFocusDtoSchema>;

/** PARTLY: the gate checks it and some criteria are met, some not. */
export const InvestorDimensionStandingSchema = z.enum([
  "MET",
  "NOT_MET",
  "PARTLY",
  "UNKNOWN",
]);
export type InvestorDimensionStanding = z.infer<
  typeof InvestorDimensionStandingSchema
>;

export const InvestorDimensionMatchesDtoSchema = z
  .object({
    stage: InvestorDimensionStandingSchema,
    sector: InvestorDimensionStandingSchema,
    geography: InvestorDimensionStandingSchema,
  })
  .strict();
export type InvestorDimensionMatchesDto = z.infer<
  typeof InvestorDimensionMatchesDtoSchema
>;

/** How a founder can reach them, from the investor's own choices only. */
export const InvestorReachSchema = z.enum([
  "GATE",
  "OPEN",
  "QUALIFIED",
  "CLOSED",
  "NOT_STATED",
]);
export type InvestorReach = z.infer<typeof InvestorReachSchema>;

/**
 * The facts every founder-facing investor read carries. Each is optional
 * on the wire so an older server still parses; absent means not composed,
 * never "none".
 */
export const InvestorFounderViewFields = {
  publishedFocus: PublishedFocusDtoSchema.optional(),
  /** Their published gate with the founder's standing; null: none published. */
  gate: InvestorGateFitDtoSchema.nullable().optional(),
  matches: InvestorDimensionMatchesDtoSchema.optional(),
  reach: InvestorReachSchema.optional(),
} as const;

/**
 * The same facts on a company's incoming interest (audit item 3), for an
 * investor this founder may see in Discover; absent for one they may not,
 * so the card says "not known yet" rather than a guess.
 */
export const IncomingInterestInvestorViewDtoSchema = z
  .object({
    /** Their declared deployment state; null: not stated. */
    deploymentState: z.string().nullable(),
    publishedFocus: PublishedFocusDtoSchema,
    gate: InvestorGateFitDtoSchema.nullable(),
    matches: InvestorDimensionMatchesDtoSchema,
    reach: InvestorReachSchema,
  })
  .strict();
export type IncomingInterestInvestorViewDto = z.infer<
  typeof IncomingInterestInvestorViewDtoSchema
>;

export const NO_PUBLISHED_FOCUS: PublishedFocusDto = {
  stages: [],
  sectors: [],
  geographies: [],
  businessModels: [],
  customerTypes: [],
  lookFor: [],
  cheque: null,
  handle: null,
};

/** "Seed; Series A" as the card joins a list field. */
function cardListItems(field: PublicCardField): string[] {
  return field.value
    .split(";")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, 64);
}

/** What an investor's Q Card publishes of their focus (participant read). */
export function publishedFocusOf(
  card: PublicCardDto | null,
): PublishedFocusDto {
  if (card === null || card.subjectType !== "INVESTOR_ORGANISATION") {
    return NO_PUBLISHED_FOCUS;
  }
  // The projection already decided the audience; this is the second layer.
  const fields =
    card.audience === "PARTICIPANT"
      ? card.fields
      : card.fields.filter((field) => field.scope === "public_external");
  const field = (key: PublicCardField["key"]) =>
    fields.find((candidate) => candidate.key === key);
  const list = (key: PublicCardField["key"]) => {
    const found = field(key);
    return found === undefined ? [] : cardListItems(found);
  };
  const cheque = field("mandateTypicalCheque")?.value.trim() ?? "";
  return {
    stages: list("mandateStages"),
    sectors: list("mandateSectors"),
    geographies: list("mandateGeographies"),
    businessModels: list("mandateBusinessModels"),
    customerTypes: list("mandateCustomerTypes"),
    lookFor: list("mandateLookFor"),
    cheque: cheque.length === 0 ? null : cheque.slice(0, 400),
    handle: card.handle,
  };
}

type Dimension = keyof InvestorDimensionMatchesDto;
const DIMENSIONS: readonly Dimension[] = ["stage", "sector", "geography"];

type GateDimension = InvestorGateFitDto["criteria"][number]["dimension"];
const OF_GATE: Readonly<Partial<Record<GateDimension, Dimension>>> = {
  STAGE: "stage",
  TAXONOMY: "sector",
  EXCLUDED_TAXONOMY: "sector",
  GEOGRAPHY: "geography",
};
const OF_REASON: Readonly<
  Partial<Record<DiscoveryReasonDto["kind"], Dimension>>
> = {
  STAGE_IN_RANGE: "stage",
  SECTOR_MATCH: "sector",
  GEOGRAPHY_MATCH: "geography",
};

/**
 * Stage, sector and geography. A dimension the gate checks reads from the
 * founder's standing on its criteria: all met is MET, none met is NOT_MET,
 * some met is PARTLY, and any criterion the founder's profile cannot answer
 * (with none failed) is UNKNOWN. A dimension the gate does not check reads
 * from what their Q Card publishes against the founder's own company
 * (QO-42), else from Discover's declared-profile reasons; anything else is
 * UNKNOWN.
 */
export function investorDimensionMatches(
  gate: InvestorGateFitDto | null,
  reasons: readonly DiscoveryReasonDto[],
  published?: PublishedFitDto,
): InvestorDimensionMatchesDto {
  const out: Record<Dimension, InvestorDimensionStanding> = {
    stage: "UNKNOWN",
    sector: "UNKNOWN",
    geography: "UNKNOWN",
  };
  for (const dimension of DIMENSIONS) {
    const standings = (gate?.criteria ?? [])
      .filter((criterion) => OF_GATE[criterion.dimension] === dimension)
      .map((criterion) => criterion.standing);
    if (standings.length > 0) {
      const met = standings.filter((s) => s === "MET").length;
      const notMet = standings.filter((s) => s === "NOT_MET").length;
      out[dimension] =
        notMet === 0
          ? met === standings.length
            ? "MET"
            : "UNKNOWN"
          : met === 0
            ? "NOT_MET"
            : "PARTLY";
      continue;
    }
    const onCard = published?.[dimension] ?? "UNKNOWN";
    if (onCard !== "UNKNOWN") {
      out[dimension] = onCard;
      continue;
    }
    if (reasons.some((reason) => OF_REASON[reason.kind] === dimension)) {
      out[dimension] = "MET";
    }
  }
  return out;
}

export function investorReachOf(
  inbound: "CLOSED" | "QUALIFIED" | "OPEN" | null | undefined,
  gate: InvestorGateFitDto | null,
): InvestorReach {
  if (inbound === "CLOSED") return "CLOSED";
  if (gate !== null && gate.acceptingApplications) return "GATE";
  if (inbound === "OPEN") return "OPEN";
  if (inbound === "QUALIFIED") return "QUALIFIED";
  return "NOT_STATED";
}

/**
 * One Saved or Passed company as the reader may see it (mobile loaders,
 * audit item 4): the company's own name and declared facts, read under
 * the same rule as its network preview (own company, or network-visible
 * by disclosure). A company they may no longer see is absent from
 * `items`, never zeroed.
 */
export const SavedCompanyPreviewDtoSchema = z
  .object({
    companyId: UuidSchema,
    canonicalName: z.string(),
    shortDescription: z.string().nullable(),
    currentStageCode: z.string().nullable(),
    headquartersCountry: z.string().nullable(),
  })
  .strict();
export type SavedCompanyPreviewDto = z.infer<
  typeof SavedCompanyPreviewDtoSchema
>;
