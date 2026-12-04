"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  ApiProblemError,
  extractGatewayPolicy,
  listGateways,
  openOwnGateway,
  publishOwnGatewayPolicy,
} from "@capital-q/api-client";
import {
  GATEQ_MANDATE_TEXT_MAX_CHARS,
  PublishOwnGatewayPolicyRequestSchema,
  type GatewayDto,
  type PolicyExtractionDto,
} from "@capital-q/contracts";

import { apiSession, resolveOwnContext } from "@/features/q/context";

/**
 * The investor organisation's own gateway (CQ-GATE-001), opened with one
 * press. The API does all of it (`gateway.open`): finds their open gateway
 * or creates one named for the organisation, then publishes a first version
 * that takes applications. It decides whether they may; this only asks.
 */
export type GatewayResult =
  | { readonly ok: true; readonly gateway: GatewayDto }
  | { readonly ok: false; readonly message: string };

export async function openGatewayAction(): Promise<GatewayResult> {
  const session = await apiSession();
  if (session === null) {
    return { ok: false, message: "Sign in again to carry on." };
  }
  try {
    // One key per press: a retried request is the same intent.
    const gateway = await openOwnGateway(session, randomUUID());
    return { ok: true, gateway };
  } catch (error: unknown) {
    return {
      ok: false,
      message: problemWords(
        error,
        "Couldn't open your gateway just now. Please try again.",
      ),
    };
  }
}

// ---------------------------------------------------------------------------
// P7: the mandate, read into rules the investor confirms, then published
// ---------------------------------------------------------------------------

export type ExtractResult =
  | { readonly ok: true; readonly extraction: PolicyExtractionDto }
  | { readonly ok: false; readonly message: string };

const ClientKey = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9:_-]+$/);

function problemWords(error: unknown, fallback: string): string {
  return error instanceof ApiProblemError &&
    error.status < 500 &&
    error.problem?.detail !== undefined
    ? error.problem.detail
    : fallback;
}

/** The member's own ACTIVE gateway: never an id the browser names. */
async function ownGateway() {
  const context = await resolveOwnContext();
  const session = await apiSession();
  if (context.kind !== "INVESTOR" || session === null) return null;
  const { gateways } = await listGateways(
    session,
    context.investorOrganisationId,
  );
  const gateway = gateways.find((item) => item.status === "ACTIVE");
  return gateway === undefined ? null : { session, gateway };
}

export async function extractPolicyAction(input: {
  readonly text: string;
  readonly sourceKind: "PASTED_TEXT" | "UPLOADED_FILE";
  readonly clientRequestId: string;
}): Promise<ExtractResult> {
  const text = input.text.trim().slice(0, GATEQ_MANDATE_TEXT_MAX_CHARS);
  const key = ClientKey.safeParse(input.clientRequestId);
  if (text === "" || !key.success) {
    return { ok: false, message: "Paste your mandate first." };
  }
  try {
    const own = await ownGateway();
    if (own === null) {
      return { ok: false, message: "Open your gateway first." };
    }
    const extraction = await extractGatewayPolicy(own.session, own.gateway.id, {
      text,
      sourceKind:
        input.sourceKind === "UPLOADED_FILE" ? "UPLOADED_FILE" : "PASTED_TEXT",
      clientRequestId: key.data,
    });
    return { ok: true, extraction };
  } catch (error: unknown) {
    return {
      ok: false,
      message: problemWords(
        error,
        "Couldn't read that just now. Please try again.",
      ),
    };
  }
}

/**
 * Publish exactly the rules the investor confirmed. The payload is
 * validated against the API's own contract here and again there; the API
 * drafts and publishes it on their own gateway (`gateway.policy.publish`):
 * a rule that reaches GateQ is the one they saw, not the one Q proposed.
 */
export async function publishPolicyAction(
  criteria: unknown,
): Promise<GatewayResult> {
  const parsed = PublishOwnGatewayPolicyRequestSchema.safeParse({ criteria });
  if (!parsed.success) {
    return { ok: false, message: "One of the rules isn't complete." };
  }
  const session = await apiSession();
  if (session === null) {
    return { ok: false, message: "Sign in again to carry on." };
  }
  try {
    const gateway = await publishOwnGatewayPolicy(
      session,
      parsed.data,
      randomUUID(),
    );
    return { ok: true, gateway };
  } catch (error: unknown) {
    return {
      ok: false,
      message: problemWords(
        error,
        "Couldn't publish just now. Please try again.",
      ),
    };
  }
}
