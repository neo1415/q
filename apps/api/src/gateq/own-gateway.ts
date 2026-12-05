import type {
  GateqOwnGatewayPort,
  GateqOwnGatewayResult,
} from "@capital-q/app-actions";
import {
  billingAccountOf,
  FEATURE_GATEWAYS,
  type EntitlementService,
} from "@capital-q/billing";
import {
  GatewayNotFoundError,
  type GateQService,
  type Gateway,
} from "@capital-q/gateq";
import {
  AuthorizationDeniedError,
  type ActorContext,
} from "@capital-q/security";

/**
 * Mobile logic (audit 2026-12-04): the investor organisation's own gateway
 * as the declared actions `gateway.open` and `gateway.policy.publish` run
 * it, whole on the server, so the web and a mobile app are thin callers.
 *
 * Which gateway is theirs is resolved from the verified actor (their
 * investor organisation, then its open gateway), never from anything the
 * caller sent. Every step is GateQ's own service as the person: creating
 * needs investor.gateway.create and counts against the plan's gateways
 * (the same check as POST /v1/gateq/gateways), drafting needs edit and
 * publishing needs publish, on the gateway's row. A refusal at any step is
 * a typed answer, never which internal check said no.
 */
export type GateqOwnGatewayDependencies = {
  readonly gateq: Pick<
    GateQService,
    "listGateways" | "createGateway" | "createDraft" | "publishVersion"
  >;
  /** The investor organisation the actor acts for, or null. */
  readonly ownInvestorOrganisationId: (
    actor: ActorContext,
  ) => Promise<string | null>;
  /** The organisation's public name, for a new gateway's wording. */
  readonly displayNameFor: (query: {
    readonly tenantId: string;
    readonly investorOrganisationId: string;
  }) => Promise<string | null>;
  /** Absent: no plan limit is applied (as for the gateways route). */
  readonly entitlements?: Pick<EntitlementService, "check"> | undefined;
};

const FALLBACK_NAME = "Our fund";

const dto = (gateway: Gateway) => ({
  id: gateway.id,
  publicId: gateway.publicId,
  name: gateway.name,
  status: gateway.status,
  createdAt: gateway.createdAt,
});

/** Their organisation and its gateway, as the GET reads answer it. */
export type OwnGatewayFound = {
  readonly investorOrganisationId: string;
  readonly gateway: ReturnType<typeof dto> | null;
};

/**
 * The port plus its read (mobile page loaders item 15): which gateway is
 * theirs, from the verified actor. Null when they act for no investor
 * organisation; GateQ's own list check refuses one they may not see.
 */
export type GateqOwnGatewayModule = GateqOwnGatewayPort & {
  readonly find: (actor: ActorContext) => Promise<OwnGatewayFound | null>;
};

export function createGateqOwnGatewayPort(
  dependencies: GateqOwnGatewayDependencies,
): GateqOwnGatewayModule {
  const { gateq } = dependencies;

  /** Their organisation and its gateways, or null when they act for none. */
  const theirs = async (actor: ActorContext) => {
    const investorOrganisationId = await dependencies
      .ownInvestorOrganisationId(actor)
      .catch(() => null);
    if (investorOrganisationId === null) return null;
    const gateways = await gateq.listGateways({
      actor,
      investorOrganisationId,
      organisationId: actor.organisationId ?? "",
    });
    const name =
      (await dependencies
        .displayNameFor({ tenantId: actor.tenantId, investorOrganisationId })
        .catch(() => null)) ?? FALLBACK_NAME;
    return {
      investorOrganisationId,
      name,
      active: gateways.find((gateway) => gateway.status === "ACTIVE") ?? null,
      activeCount: gateways.filter((gateway) => gateway.status === "ACTIVE")
        .length,
    };
  };

  const refused = (error: unknown): GateqOwnGatewayResult => {
    if (
      error instanceof GatewayNotFoundError ||
      error instanceof AuthorizationDeniedError
    ) {
      return { ok: false, reason: "NOT_ADMIN" };
    }
    throw error;
  };

  return {
    // B6/B7 (was the web's GateQ page): a paused gateway is still theirs to
    // see and reopen; an open one wins when there are several.
    find: async (actor) => {
      const investorOrganisationId = await dependencies
        .ownInvestorOrganisationId(actor)
        .catch(() => null);
      if (investorOrganisationId === null) return null;
      const gateways = await gateq.listGateways({
        actor,
        investorOrganisationId,
        organisationId: actor.organisationId ?? "",
      });
      const gateway =
        gateways.find((item) => item.status === "ACTIVE") ??
        gateways[0] ??
        null;
      return {
        investorOrganisationId,
        gateway: gateway === null ? null : dto(gateway),
      };
    },

    open: async (actor) => {
      try {
        const own = await theirs(actor);
        if (own === null) return { ok: false, reason: "NO_ORGANISATION" };
        let gateway = own.active;
        if (gateway === null) {
          if (dependencies.entitlements !== undefined) {
            const decision = await dependencies.entitlements.check(
              billingAccountOf(actor),
              FEATURE_GATEWAYS,
              { count: own.activeCount },
            );
            if (!decision.allowed) return { ok: false, reason: "PLAN_LIMIT" };
          }
          gateway = await gateq.createGateway({
            actor,
            investorOrganisationId: own.investorOrganisationId,
            // The organisation is the actor's resolved one, as the route's.
            organisationId: actor.organisationId ?? "",
            name: own.name,
          });
        }
        const version = await gateq.createDraft({
          actor,
          gatewayId: gateway.id,
          inboundMode: "OPEN",
          publicTitle: `Apply to ${own.name}`,
          publicDescription: `Tell Q about your company. ${own.name} reviews every application.`,
          criteria: [],
        });
        await gateq.publishVersion({
          actor,
          gatewayId: gateway.id,
          versionId: version.id,
        });
        return { ok: true, value: dto(gateway) };
      } catch (error: unknown) {
        return refused(error);
      }
    },

    publishPolicy: async (actor, criteria) => {
      try {
        const own = await theirs(actor);
        if (own === null) return { ok: false, reason: "NO_ORGANISATION" };
        if (own.active === null) return { ok: false, reason: "NO_GATEWAY" };
        const gateway = own.active;
        // Exactly the rules they confirmed, in the order they confirmed
        // them; GateQ validates each again before it is stored.
        const version = await gateq.createDraft({
          actor,
          gatewayId: gateway.id,
          inboundMode: criteria.length === 0 ? "OPEN" : "QUALIFIED",
          publicTitle: `Do we fit? Ask Q about ${own.name}`,
          publicDescription: `Q checks your company against ${own.name}'s published mandate. Nothing is shared unless you choose to.`,
          criteria: criteria.map((criterion, index) => ({
            ...criterion,
            position: index + 1,
          })),
        });
        await gateq.publishVersion({
          actor,
          gatewayId: gateway.id,
          versionId: version.id,
        });
        return { ok: true, value: dto(gateway) };
      } catch (error: unknown) {
        return refused(error);
      }
    },
  };
}
