import { z } from "zod";

import { UuidSchema } from "../common/ids.js";

import { BillingFeatureStandingDtoSchema } from "./billing.js";

// B12: GateQ interview options per gateway version (the studio) and the
// applicant's interview modes. Re-exported whole from the HTTP index.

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

/**
 * PUT (mobile logic, audit 2026-12-04): change the options applicants meet
 * now. The API copies the published version into a draft with these
 * options and publishes it, in one request; the answer is the new
 * published version's options. Organisation admins only (GateQ's own
 * investor.gateway.edit and publish checks on the gateway's row).
 */
export const GATEQ_GATEWAY_LIVE_INTERVIEW_OPTIONS_PATH =
  "/v1/gateq/gateways/:gatewayId/interview-options" as const;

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
 * B12: which ways of doing the interview this applicant has now, and why
 * not. The gateway version they applied under says what is permitted; the
 * services, the session limits and the organisation's plan say what is
 * available. Typing is always available until submission, and every mode
 * writes to the same interview, so switching never loses an answer. Its
 * own path so web and API releases deploy in either order (an older API
 * answers 404 and the page keeps today's behaviour).
 */
export const GATEQ_APPLY_INTERVIEW_MODES_PATH =
  "/v1/gateq/apply/interview-modes" as const;
export const GATEQ_INTERVIEW_MODE_UNAVAILABLE_REASONS = [
  /** The investor's gateway does not offer this way. */
  "NOT_PERMITTED",
  /** The service is not switched on or not configured. */
  "NOT_OFFERED",
  "SUBMITTED",
  /** This application has used its sessions of this kind. */
  "APPLICATION_SESSIONS_USED",
  /** The person's shared weekly video allowance is spent. */
  "WEEKLY_ALLOWANCE_USED",
  /**
   * The gateway's video interviews are used up for now (cost limit). The
   * investor's plan is not named to the applicant.
   */
  "LIMIT_REACHED",
] as const;
export const GateqInterviewModeUnavailableReasonSchema = z.enum(
  GATEQ_INTERVIEW_MODE_UNAVAILABLE_REASONS,
);
export type GateqInterviewModeUnavailableReason = z.infer<
  typeof GateqInterviewModeUnavailableReasonSchema
>;
export const GateqInterviewModesDtoSchema = z
  .object({
    modes: z
      .array(
        z
          .object({
            mode: GateqInterviewModeSchema,
            permitted: z.boolean(),
            available: z.boolean(),
            reason: GateqInterviewModeUnavailableReasonSchema.nullable(),
          })
          .strict(),
      )
      .length(3),
    /** The investor's chosen first option. */
    defaultMode: GateqInterviewModeSchema,
    /** The default when available, otherwise voice, otherwise typing. */
    suggestedMode: GateqInterviewModeSchema,
  })
  .strict();
export type GateqInterviewModesDto = z.infer<
  typeof GateqInterviewModesDtoSchema
>;
