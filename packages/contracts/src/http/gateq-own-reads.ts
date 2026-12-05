import { z } from "zod";

import { UuidSchema } from "../common/ids.js";
import { GatewayDtoSchema, GatewayPolicyDtoSchema } from "./gateq.js";

// Mobile page loaders item 15 (5 Dec 2026): the GateQ reads the web pages
// composed, answered by the API so a phone reads the same. Kept out of
// http/index.ts (at its line baseline). Server-side readers only: the
// policy schema is large, so browser code must not import this module.

/** These reads take no query; any key is refused (422). */
export const GateqOwnReadQuerySchema = z.object({}).strict();

/**
 * `GET /v1/gateq/own-gateway` (`GATEQ_OWN_GATEWAY_PATH`): the caller's
 * investor organisation (from the verified actor, never the request) and
 * its gateway: an open (ACTIVE) one first, else the first they have (a
 * paused gateway is still theirs to see and reopen), else null. 404 when
 * they act for no investor organisation.
 */
export const OwnGatewayDtoSchema = z
  .object({
    investorOrganisationId: UuidSchema,
    gateway: GatewayDtoSchema.nullable(),
  })
  .strict();
export type OwnGatewayDto = z.infer<typeof OwnGatewayDtoSchema>;

/**
 * `GET /v1/gateq/own-gateway/policy` (`GATEQ_OWN_GATEWAY_POLICY_PATH`): the
 * same gateway, its policy as `GET /v1/gateq/gateways/:id` answers it
 * (null when none or unreadable) and their ACTIVE mandate written out in
 * plain words for the rules editor (GateQ B2; null when none or
 * unreadable). Nothing is drafted or published by this read.
 */
export const OwnGatewayPolicyDtoSchema = z
  .object({
    investorOrganisationId: UuidSchema,
    gateway: GatewayDtoSchema.nullable(),
    policy: GatewayPolicyDtoSchema.nullable(),
    mandateDraft: z.string().max(20_000).nullable(),
  })
  .strict();
export type OwnGatewayPolicyDto = z.infer<typeof OwnGatewayPolicyDtoSchema>;

/**
 * `GET /v1/gateq/public/:publicId/me`: what the signed-in person's GateQ
 * form starts from at this gateway (F1), and whether they already applied
 * here within the one-application window (B8, the server's own window).
 * Only the caller's own data; an unknown, unpublished or disabled gateway
 * is the public read's same 404. Nothing is sent anywhere by this read:
 * the form shows it and only what the founder confirms leaves on Send.
 * Their contact email is not here: the client has its own signed-in email.
 */
export const GATEQ_PUBLIC_GATEWAY_ME_PATH =
  "/v1/gateq/public/:publicId/me" as const;

export const GatewayApplicantPrefillSchema = z
  .object({
    companyName: z.string().max(300),
    oneLiner: z.string().nullable(),
    stageCode: z.string().nullable(),
    country: z.string().nullable(),
    /** Their own profile name (live D7). */
    contactName: z.string().nullable(),
  })
  .strict();

export const GatewayApplicantMeDtoSchema = z
  .object({
    /** Their company's profile; null when they are not a founder here. */
    prefill: GatewayApplicantPrefillSchema.nullable(),
    /** No company yet (or its name unknown): the form asks for one. */
    needsCompany: z.boolean(),
    /** Documents they could choose to share (not archived), at most 10. */
    materials: z
      .array(
        z
          .object({
            id: UuidSchema,
            title: z.string(),
            documentType: z.string(),
          })
          .strict(),
      )
      .max(10),
    /** Their own sent application here within the window, else null. */
    applied: z
      .object({ fund: z.string().max(200), sentAt: z.string() })
      .strict()
      .nullable(),
    /** CONTEXT: who they act as could not be read; nothing is prefilled. */
    unavailable: z.array(z.enum(["CONTEXT"])).max(1),
  })
  .strict();
export type GatewayApplicantMeDto = z.infer<typeof GatewayApplicantMeDtoSchema>;
