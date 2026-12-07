import { createHash } from "node:crypto";

import type { ActorContext } from "@capital-q/security";

import type { QCapability } from "./capabilities.js";
import type { QEntitlementPort, QPlanFeature } from "./tools/plan.js";

/**
 * C2 (acceptance matrix 13 Nov): the versioned capability projection --
 * what Q may offer or do for THIS actor now, from the capability registry
 * (R20) narrowed by the run's composed facts AND by the actor's plan.
 *
 * - Versioned: CAPABILITY_PROJECTION_VERSION names the projection's rules;
 *   `hash` is a deterministic digest of its content (the same eligible
 *   capabilities and plan standings give the same hash), so a run's log
 *   line says exactly which projection Q worked from.
 * - Plan-aware: a capability whose tool draws on a plan feature (the
 *   tool gates of ADR 0034) carries AVAILABLE, NOT_IN_PLAN, LIMIT_REACHED
 *   or UNKNOWN. Only AVAILABLE is offered. A failed plan read is UNKNOWN,
 *   never AVAILABLE, and the capability stays listed with its standing
 *   and a plain reason -- withheld, never silently dropped.
 *
 * Nothing here is authority: the tool's own authorize and the plan gate
 * (gateQTool) still decide at call time. This only keeps Q from offering
 * what the plan refuses, and lets it say why.
 */
export const CAPABILITY_PROJECTION_VERSION = "capability-projection.v1";

export type QCapabilityPlanStanding =
  "AVAILABLE" | "NOT_IN_PLAN" | "LIMIT_REACHED" | "UNKNOWN";

/**
 * The plan feature each plan-gated capability draws on, by the provider
 * name the registry uses. Kept equal to Q_TOOL_GATES (keyed by tool id) by
 * a test that builds the tools.
 */
export const CAPABILITY_PLAN_FEATURES: Readonly<Record<string, string>> =
  Object.freeze({
    propose_errand: "q.delegations",
    propose_q_outreach: "q.delegations",
    propose_stand_in: "q.delegations",
    propose_standing_instruction: "q.delegations",
    propose_q_job: "q.delegations",
    research_public_web: "q.research",
  });

/**
 * The actor's plan as read for one run. NOT_COMPOSED: no billing port is
 * composed, so no tool is plan-gated either and nothing is withheld.
 */
export type QCapabilityPlanRead =
  | { readonly kind: "NOT_COMPOSED" }
  | { readonly kind: "FAILED" }
  | {
      readonly kind: "READ";
      readonly planName: string;
      readonly features: ReadonlyMap<string, QPlanFeature>;
    };

/**
 * Reads the actor's plan through the entitlement port, on the server, for
 * the actor's own billing account (the port resolves it from the actor).
 * Never throws: a failure is FAILED, which projects as UNKNOWN.
 */
export async function readCapabilityPlan(
  entitlements: Pick<QEntitlementPort, "summary"> | undefined,
  actor: ActorContext,
): Promise<QCapabilityPlanRead> {
  if (entitlements === undefined) return { kind: "NOT_COMPOSED" };
  try {
    const summary = await entitlements.summary(actor);
    return {
      kind: "READ",
      planName: summary.planName,
      features: new Map(summary.features.map((f) => [f.key, f])),
    };
  } catch {
    return { kind: "FAILED" };
  }
}

export type QCapabilityPlanEntry = {
  readonly id: string;
  readonly feature: string;
  readonly standing: QCapabilityPlanStanding;
  /** Plain words Q can say; null when AVAILABLE. */
  readonly reason: string | null;
};

export type QCapabilityProjection = {
  readonly version: typeof CAPABILITY_PROJECTION_VERSION;
  readonly hash: string;
  readonly plan: QCapabilityPlanRead["kind"];
  /** What Q may offer this run, in registry order. */
  readonly offered: readonly QCapability[];
  /** Every plan-gated eligible capability and its standing. */
  readonly planStandings: readonly QCapabilityPlanEntry[];
};

const SEE_PLANS = "You can see what each plan includes in Settings → Plan.";

function standingOf(
  feature: string,
  plan: QCapabilityPlanRead,
): Omit<QCapabilityPlanEntry, "id" | "feature"> {
  if (plan.kind === "NOT_COMPOSED")
    return { standing: "AVAILABLE", reason: null };
  const known = plan.kind === "READ" ? plan.features.get(feature) : undefined;
  if (plan.kind === "FAILED" || known === undefined) {
    return {
      standing: "UNKNOWN",
      reason:
        "Q couldn't check your plan just now, so it won't offer this until it can.",
    };
  }
  if (!known.included || known.limit === 0) {
    return {
      standing: "NOT_IN_PLAN",
      reason: `${known.name} isn't included in your ${plan.planName} plan. ${SEE_PLANS}`,
    };
  }
  if (
    known.limit !== null &&
    known.used !== null &&
    known.used >= known.limit
  ) {
    const units = known.limit === 1 ? known.unitSingular : known.unitPlural;
    const resets = known.resetsAt === null ? "" : " a month";
    return {
      standing: "LIMIT_REACHED",
      reason: `Your ${plan.planName} plan includes ${String(known.limit)} ${units}${resets} and you've used them all. ${SEE_PLANS}`,
    };
  }
  return { standing: "AVAILABLE", reason: null };
}

/**
 * The projection for one run: pure over the eligible capabilities and the
 * plan read, so the same inputs always give the same projection and hash.
 */
export function projectCapabilities(
  eligible: readonly QCapability[],
  plan: QCapabilityPlanRead,
): QCapabilityProjection {
  const planStandings: QCapabilityPlanEntry[] = [];
  const offered: QCapability[] = [];
  for (const capability of eligible) {
    const feature =
      capability.performedBy.kind === "TOOL"
        ? CAPABILITY_PLAN_FEATURES[capability.performedBy.providerName]
        : undefined;
    if (feature === undefined) {
      offered.push(capability);
      continue;
    }
    const entry = { id: capability.id, feature, ...standingOf(feature, plan) };
    planStandings.push(entry);
    if (entry.standing === "AVAILABLE") offered.push(capability);
  }
  const hash = createHash("sha256")
    .update(
      JSON.stringify({
        version: CAPABILITY_PROJECTION_VERSION,
        plan: plan.kind,
        eligible: eligible.map((capability) => capability.id),
        standings: planStandings.map((entry) => [
          entry.id,
          entry.feature,
          entry.standing,
        ]),
      }),
    )
    .digest("hex")
    .slice(0, 32);
  return {
    version: CAPABILITY_PROJECTION_VERSION,
    hash,
    plan: plan.kind,
    offered: Object.freeze(offered),
    planStandings: Object.freeze(planStandings),
  };
}

type QPlanSummary = Awaited<ReturnType<QEntitlementPort["summary"]>>;

/** The plan read the projection takes, cached per billing account. */
export type CachedCapabilityPlanReader = Pick<QEntitlementPort, "summary"> & {
  /** Drop this actor's account entry, so the next read goes to the port. */
  readonly invalidate: (actor: ActorContext) => void;
};

export type CapabilityPlanCacheOptions = {
  /** How long a read stands (default 60 s): a plan change shows within it. */
  readonly ttlMs?: number;
  /** Most accounts held at once; the least recently used is dropped. */
  readonly maxEntries?: number;
  /** The clock, in epoch milliseconds (injected by tests). */
  readonly now?: () => number;
};

/**
 * The billing account a summary belongs to, mirroring the billing
 * package's accountKeyOf (the organisation's plan when acting for one,
 * else the person's own), scoped by tenant. Never coarser than the account
 * the port reads, so one account's plan is never served to another.
 */
function planCacheKeyOf(actor: ActorContext): string {
  const account =
    actor.organisationId === undefined
      ? `p:${actor.userId}`
      : `o:${actor.organisationId}`;
  return `${actor.tenantId}|${account}`;
}

/**
 * C2: a short in-process cache in front of the projection's plan read, so
 * repeated turns (and the reads within one turn) do not re-query billing.
 * Only the projection uses it: the tool gates' check and consume stay
 * uncached and authoritative, so a stale AVAILABLE still meets the gate's
 * plain refusal. A failed read is never cached. Concurrent reads for one
 * account share the one in-flight read.
 */
export function cachedCapabilityPlan(
  entitlements: Pick<QEntitlementPort, "summary">,
  options: CapabilityPlanCacheOptions = {},
): CachedCapabilityPlanReader {
  const ttlMs = options.ttlMs ?? 60_000;
  const maxEntries = Math.max(1, options.maxEntries ?? 500);
  const now = options.now ?? (() => Date.now());
  const entries = new Map<
    string,
    { readonly at: number; readonly read: Promise<QPlanSummary> }
  >();
  return {
    summary: (actor) => {
      const key = planCacheKeyOf(actor);
      const at = now();
      const held = entries.get(key);
      entries.delete(key);
      if (held !== undefined && at - held.at < ttlMs) {
        entries.set(key, held); // the most recently used goes last
        return held.read;
      }
      const entry = { at, read: entitlements.summary(actor) };
      entries.set(key, entry);
      entry.read.catch(() => {
        if (entries.get(key) === entry) entries.delete(key);
      });
      for (const oldest of entries.keys()) {
        if (entries.size <= maxEntries) break;
        entries.delete(oldest);
      }
      return entry.read;
    },
    invalidate: (actor) => {
      entries.delete(planCacheKeyOf(actor));
    },
  };
}

/** The projection as a run's log line records it (no plan counts). */
export function capabilityProjectionRecord(projection: QCapabilityProjection) {
  return {
    version: projection.version,
    hash: projection.hash,
    plan: projection.plan,
    offered: projection.offered.length,
    withheld: projection.planStandings
      .filter((entry) => entry.standing !== "AVAILABLE")
      .map((entry) => `${entry.id}:${entry.standing}`),
  };
}
