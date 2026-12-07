import { describe, expect, it } from "vitest";

import type { ActorContext } from "@capital-q/security";

import {
  CAPABILITY_PLAN_FEATURES,
  CAPABILITY_PROJECTION_VERSION,
  cachedCapabilityPlan,
  capabilityProjectionRecord,
  createDefaultQTools,
  eligibleCapabilities,
  projectCapabilities,
  Q_TOOL_GATES,
  readCapabilityPlan,
  type QCapabilityRunFacts,
  type QEntitlementPort,
  type QPlanFeature,
  type QToolPorts,
} from "../src/index.js";
import { actorA, actorB } from "./support.js";

/**
 * C2 (acceptance matrix 13 Nov): the versioned capability projection. What
 * Q may offer this actor now is the registry narrowed by composed facts
 * and by the actor's plan; it carries a version and a deterministic hash.
 */

const feature = (
  key: string,
  over: Partial<QPlanFeature> = {},
): QPlanFeature => ({
  key,
  name: key === "q.research" ? "Web research" : "Q handles it",
  included: true,
  limit: 20,
  used: 3,
  unitSingular: "request",
  unitPlural: "requests",
  resetsAt: "2027-01-01T00:00:00.000Z",
  ...over,
});

/** A plan port keyed by the actor's organisation, as billing resolves it. */
function plans(
  byOrganisation: Record<string, readonly QPlanFeature[] | "FAIL">,
): Pick<QEntitlementPort, "summary"> {
  return {
    summary: (actor: ActorContext) => {
      const features = byOrganisation[actor.organisationId ?? ""];
      if (features === undefined || features === "FAIL") {
        return Promise.reject(new Error("billing unavailable"));
      }
      return Promise.resolve({
        planName: "Free",
        source: "LAUNCH_DEFAULT",
        endsAt: null,
        features,
      });
    },
  };
}

const facts: QCapabilityRunFacts = {
  surface: "HOME_Q",
  offeredTools: new Set([
    "propose_errand",
    "research_public_web",
    "get_company",
  ]),
  company: true,
  ownInvestorOrganisation: false,
  artifacts: false,
  ownMandate: false,
  visibility: false,
  organisationRole: null,
};
const eligible = eligibleCapabilities(facts);
const ids = (list: readonly { id: string }[]) => list.map((c) => c.id);

describe("the capability projection (C2)", () => {
  it("is deterministic: the same inputs give the same hash, and it carries its version", async () => {
    const port = plans({
      [actorA.organisationId ?? ""]: [
        feature("q.delegations"),
        feature("q.research"),
      ],
    });
    const a = projectCapabilities(
      eligible,
      await readCapabilityPlan(port, actorA),
    );
    const b = projectCapabilities(
      eligibleCapabilities(facts),
      await readCapabilityPlan(port, actorA),
    );
    expect(a.version).toBe(CAPABILITY_PROJECTION_VERSION);
    expect(a.hash).toMatch(/^[0-9a-f]{32}$/u);
    expect(b.hash).toBe(a.hash);
    expect(ids(a.offered)).toEqual(ids(eligible));
    // A changed standing is a different projection.
    const limited = projectCapabilities(eligible, {
      kind: "READ",
      planName: "Free",
      features: new Map([
        ["q.delegations", feature("q.delegations")],
        ["q.research", feature("q.research", { used: 20 })],
      ]),
    });
    expect(limited.hash).not.toBe(a.hash);
    expect(capabilityProjectionRecord(limited)).toEqual({
      version: CAPABILITY_PROJECTION_VERSION,
      hash: limited.hash,
      plan: "READ",
      offered: eligible.length - 1,
      withheld: ["tool.research_public_web:LIMIT_REACHED"],
    });
  });

  it("a capability the plan does not include is not offered, and says why in plain words", () => {
    const projection = projectCapabilities(eligible, {
      kind: "READ",
      planName: "Free",
      features: new Map([
        ["q.delegations", feature("q.delegations", { included: false })],
        ["q.research", feature("q.research", { limit: 0 })],
      ]),
    });
    expect(ids(projection.offered)).not.toContain("tool.propose_errand");
    expect(ids(projection.offered)).not.toContain("tool.research_public_web");
    expect(ids(projection.offered)).toContain("tool.get_company");
    expect(projection.planStandings).toEqual([
      {
        id: "tool.propose_errand",
        feature: "q.delegations",
        standing: "NOT_IN_PLAN",
        reason:
          "Q handles it isn't included in your Free plan. You can see what each plan includes in Settings → Plan.",
      },
      expect.objectContaining({
        id: "tool.research_public_web",
        standing: "NOT_IN_PLAN",
      }),
    ]);
  });

  it("a used-up monthly allowance is LIMIT_REACHED and not offered", () => {
    const projection = projectCapabilities(eligible, {
      kind: "READ",
      planName: "Free",
      features: new Map([
        ["q.delegations", feature("q.delegations", { limit: 5, used: 5 })],
        ["q.research", feature("q.research", { limit: null, used: 90 })],
      ]),
    });
    expect(ids(projection.offered)).not.toContain("tool.propose_errand");
    // Unlimited is available, however much is used.
    expect(ids(projection.offered)).toContain("tool.research_public_web");
    expect(projection.planStandings[0]?.standing).toBe("LIMIT_REACHED");
    expect(projection.planStandings[0]?.reason).toContain(
      "includes 5 requests a month",
    );
  });

  it("a failed plan read is UNKNOWN: listed with its standing, never offered as available", async () => {
    const plan = await readCapabilityPlan(
      plans({ [actorA.organisationId ?? ""]: "FAIL" }),
      actorA,
    );
    expect(plan).toEqual({ kind: "FAILED" });
    const projection = projectCapabilities(eligible, plan);
    expect(ids(projection.offered)).not.toContain("tool.propose_errand");
    expect(ids(projection.offered)).not.toContain("tool.research_public_web");
    expect(projection.planStandings.map((entry) => entry.standing)).toEqual([
      "UNKNOWN",
      "UNKNOWN",
    ]);
    expect(projection.planStandings[0]?.reason).toMatch(/couldn't check/u);
    // A feature the plan read does not name is UNKNOWN too, not AVAILABLE.
    const partial = projectCapabilities(eligible, {
      kind: "READ",
      planName: "Free",
      features: new Map([["q.research", feature("q.research")]]),
    });
    expect(partial.planStandings[0]).toMatchObject({
      id: "tool.propose_errand",
      standing: "UNKNOWN",
    });
    expect(ids(partial.offered)).toContain("tool.research_public_web");
  });

  it("one organisation's plan never shapes another's projection", async () => {
    const port = plans({
      [actorA.organisationId ?? ""]: [
        feature("q.delegations", { included: false }),
        feature("q.research", { used: 20 }),
      ],
      [actorB.organisationId ?? ""]: [
        feature("q.delegations"),
        feature("q.research"),
      ],
    });
    expect(actorA.organisationId).not.toBe(actorB.organisationId);
    const a = projectCapabilities(
      eligible,
      await readCapabilityPlan(port, actorA),
    );
    const b = projectCapabilities(
      eligible,
      await readCapabilityPlan(port, actorB),
    );
    expect(ids(a.offered)).not.toContain("tool.propose_errand");
    expect(ids(b.offered)).toEqual(ids(eligible));
    expect(b.planStandings.every((e) => e.standing === "AVAILABLE")).toBe(true);
    // B's projection is the same whether or not A was projected first.
    const bAlone = projectCapabilities(
      eligible,
      await readCapabilityPlan(port, actorB),
    );
    expect(bAlone.hash).toBe(b.hash);
    expect(a.hash).not.toBe(b.hash);
  });

  it("with no billing port composed nothing is plan-gated and nothing is withheld", async () => {
    const plan = await readCapabilityPlan(undefined, actorA);
    const projection = projectCapabilities(eligible, plan);
    expect(projection.plan).toBe("NOT_COMPOSED");
    expect(ids(projection.offered)).toEqual(ids(eligible));
  });

  it("names exactly the features of the tool gates (Q_TOOL_GATES), by provider name", () => {
    const STUB = {} as never;
    const ports: QToolPorts = {
      companies: STUB,
      capital: STUB,
      mandates: STUB,
      investors: STUB,
      authorization: STUB,
      disclosure: STUB,
      research: STUB,
      relationships: STUB,
      chat: STUB,
      work: STUB,
      jobs: STUB,
    };
    const fromGates = Object.fromEntries(
      createDefaultQTools(ports).flatMap((tool) => {
        const gate = Q_TOOL_GATES[tool.id];
        return gate === undefined ? [] : [[tool.providerName, gate.feature]];
      }),
    );
    expect(fromGates).toEqual(CAPABILITY_PLAN_FEATURES);
  });
});

describe("the projection's plan cache (C2)", () => {
  const counting = () => {
    const reads: string[] = [];
    let fail = false;
    const port: Pick<QEntitlementPort, "summary"> = {
      summary: (actor: ActorContext) => {
        reads.push(actor.userId);
        if (fail) return Promise.reject(new Error("billing down"));
        return Promise.resolve({
          planName: `plan of ${actor.organisationId ?? actor.userId}`,
          source: "LAUNCH_DEFAULT",
          endsAt: null,
          features: [feature("q.research")],
        });
      },
    };
    return {
      port,
      reads,
      failing: (value: boolean) => {
        fail = value;
      },
    };
  };
  // An injected clock: no test reads the wall clock.
  const clock = () => {
    let at = 1_000_000;
    return {
      now: () => at,
      advance: (ms: number) => {
        at += ms;
      },
    };
  };

  it("serves a repeated read from the cache within the TTL", async () => {
    const source = counting();
    const time = clock();
    const cache = cachedCapabilityPlan(source.port, { now: time.now });
    const first = await cache.summary(actorA);
    time.advance(59_999);
    const second = await cache.summary(actorA);
    expect(second).toBe(first);
    expect(source.reads).toHaveLength(1);
  });

  it("re-reads once the TTL has passed, so a plan change shows", async () => {
    const source = counting();
    const time = clock();
    const cache = cachedCapabilityPlan(source.port, {
      now: time.now,
      ttlMs: 60_000,
    });
    await cache.summary(actorA);
    time.advance(60_000);
    await cache.summary(actorA);
    expect(source.reads).toHaveLength(2);
  });

  it("never serves one account's plan to another", async () => {
    const source = counting();
    const time = clock();
    const cache = cachedCapabilityPlan(source.port, { now: time.now });
    const a = await cache.summary(actorA);
    const b = await cache.summary(actorB);
    expect(a.planName).toBe(`plan of ${String(actorA.organisationId)}`);
    expect(b.planName).toBe(`plan of ${String(actorB.organisationId)}`);
    // The same person acting personally is a different billing account.
    const personal: ActorContext = {
      userId: actorA.userId,
      tenantId: actorA.tenantId,
      actorType: actorA.actorType,
    };
    const own = await cache.summary(personal);
    expect(own.planName).toBe(`plan of ${actorA.userId}`);
    // The same organisation id under another tenant is not shared either.
    await cache.summary({ ...actorA, tenantId: actorB.tenantId });
    expect(source.reads).toHaveLength(4);
  });

  it("holds at most maxEntries accounts, dropping the least recently used", async () => {
    const source = counting();
    const time = clock();
    const cache = cachedCapabilityPlan(source.port, {
      now: time.now,
      maxEntries: 2,
    });
    const third: ActorContext = { ...actorA, tenantId: actorB.tenantId };
    await cache.summary(actorA);
    await cache.summary(actorB);
    await cache.summary(actorA); // A is now the most recently used
    await cache.summary(third); // evicts B
    expect(source.reads).toHaveLength(3);
    await cache.summary(actorA);
    await cache.summary(third);
    expect(source.reads).toHaveLength(3);
    await cache.summary(actorB);
    expect(source.reads).toHaveLength(4);
  });

  it("never caches a failed read, and invalidates on demand", async () => {
    const source = counting();
    const time = clock();
    const cache = cachedCapabilityPlan(source.port, { now: time.now });
    source.failing(true);
    expect((await readCapabilityPlan(cache, actorA)).kind).toBe("FAILED");
    source.failing(false);
    expect((await readCapabilityPlan(cache, actorA)).kind).toBe("READ");
    expect((await readCapabilityPlan(cache, actorA)).kind).toBe("READ");
    cache.invalidate(actorA);
    await cache.summary(actorA);
    expect(source.reads).toHaveLength(3);
  });
});
