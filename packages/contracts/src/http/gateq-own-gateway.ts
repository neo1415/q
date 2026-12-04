import { z } from "zod";

import { GatewayDraftCriterionSchema } from "./gateq.js";

// Mobile logic (audit 2026-12-04): the investor organisation's own gateway,
// opened and published by the API in one request, so the web and a mobile
// app are both thin callers. Re-exported whole from the HTTP index.

/**
 * POST: open the caller's own gateway. The API finds their organisation's
 * open gateway (from the verified actor, never a body field), or creates
 * one named for the organisation (counted against the plan's gateways),
 * then drafts and publishes a first version that takes applications
 * (OPEN: no screening rules until they add some). Publishing is an
 * organisation admin's act; the API's own checks decide.
 */
export const GATEQ_OWN_GATEWAY_PATH = "/v1/gateq/own-gateway" as const;

export const OpenOwnGatewayRequestSchema = z.object({}).strict();
export type OpenOwnGatewayRequest = z.infer<typeof OpenOwnGatewayRequestSchema>;

/**
 * PUT: publish exactly the rules the investor confirmed (P7) on their own
 * open gateway, as a new version: a draft of these rules, then published.
 * No rules: the gateway takes every application (OPEN). Positions are
 * renumbered in the order sent.
 */
export const GATEQ_OWN_GATEWAY_POLICY_PATH =
  "/v1/gateq/own-gateway/policy" as const;

export const PublishOwnGatewayPolicyRequestSchema = z
  .object({ criteria: z.array(GatewayDraftCriterionSchema).max(64) })
  .strict();
export type PublishOwnGatewayPolicyRequest = z.infer<
  typeof PublishOwnGatewayPolicyRequestSchema
>;
