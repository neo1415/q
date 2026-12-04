"use server";

import { randomUUID } from "node:crypto";

import { startDiscoverWithMandate } from "@capital-q/api-client";

import { apiSession, resolveOwnContext } from "@/features/q/context";

export type StartDiscoverResult =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

/**
 * "Show me companies now" (owner 2026-10-28): an investor who has started
 * their mandate but not finished it switches Discover on with what they
 * have told Q so far. Their tap is the declaration: the draft mandate they
 * defined becomes active through the Investor domain's own transition
 * (capability, version, audit, event), under their own session. Later
 * answers keep refining the same mandate; nothing is inferred or filled in.
 *
 * The organisation comes from the server's own resolution of who they
 * are, never from the browser. The rule (no active mandate and exactly one
 * draft: activate it) is the investors package's, behind api's app action
 * `investor.mandate.start_discover` (2026-12-04, the same route a phone
 * calls); this is a thin caller that keeps only its own words.
 */
export async function startDiscoverWithMandateSoFarAction(): Promise<StartDiscoverResult> {
  const [context, session] = await Promise.all([
    resolveOwnContext(),
    apiSession(),
  ]);
  if (session === null) {
    return { ok: false, message: "You are signed out. Sign in and try again." };
  }
  if (context.kind !== "INVESTOR") {
    return { ok: false, message: "Discover ranks companies for investors." };
  }
  try {
    const result = await startDiscoverWithMandate(
      session,
      context.investorOrganisationId,
      randomUUID(),
    );
    if (result.outcome === "ACTIVATED" || result.outcome === "ALREADY_ACTIVE") {
      return { ok: true };
    }
    // Several drafts, or none: which one to switch on is theirs to say, in setup.
    return {
      ok: false,
      message: "Choose which mandate to use in your setup first.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Discover couldn't be switched on just now. Try again in a moment.",
    };
  }
}
