import {
  FEATURE_VIDEO_INTERVIEWS,
  type BillingAccount,
  type EntitlementService,
} from "@capital-q/billing";
import {
  DEFAULT_GATEWAY_INTERVIEW_OPTIONS,
  type GatewayInterviewOptions,
} from "@capital-q/contracts";
import type {
  Gateway,
  GatewayId,
  GatewayVersion,
  GatewayVersionId,
} from "@capital-q/gateq";
import type {
  GateqInterviewOptionsPort,
  GateqVideoPlanPort,
  InterviewApplicationRef,
} from "@capital-q/gateq-intake";

/**
 * B12: the GateQ interview's options and video plan, composed from the
 * gateway rows and billing.
 *
 * Authority comes only from rows: the application's own (frozen) version
 * and its gateway, cross-checked for the same gateway and tenant. The
 * billing account is the gateway's owning organisation — never the
 * applicant, never a request body. A guest has no Capital Q user, so the
 * metered unit's actor is the person who published the version that
 * permits video (the human who authorised the cost), or the gateway's
 * creator for a version published before that was recorded.
 */

/** Typing only: what an application whose version cannot be read gets. */
const TYPING_ONLY: GatewayInterviewOptions = {
  permitted: ["TEXT"],
  defaultMode: "TEXT",
};

export function createGateqInterviewPorts(deps: {
  readonly gateways: {
    readonly findById: (id: GatewayId) => Promise<Gateway | null>;
  };
  readonly versions: {
    readonly findById: (id: GatewayVersionId) => Promise<GatewayVersion | null>;
  };
  readonly entitlements?:
    Pick<EntitlementService, "check" | "consume" | "release"> | undefined;
}): {
  readonly options: GateqInterviewOptionsPort;
  readonly videoPlan: GateqVideoPlanPort | undefined;
} {
  const rowsOf = async (application: InterviewApplicationRef) => {
    const [gateway, version] = await Promise.all([
      deps.gateways.findById(application.gatewayId as GatewayId),
      deps.versions.findById(application.gatewayVersionId as GatewayVersionId),
    ]);
    if (
      gateway === null ||
      version === null ||
      version.gatewayId !== gateway.id ||
      gateway.id !== application.gatewayId ||
      gateway.tenantId !== application.tenantId ||
      version.tenantId !== application.tenantId
    )
      return null;
    return { gateway, version };
  };

  const accountOf = (gateway: Gateway): BillingAccount => ({
    organisationId: gateway.organisationId,
    userId: gateway.createdByUserId,
  });

  const options: GateqInterviewOptionsPort = async (application) => {
    const rows = await rowsOf(application);
    // Fail closed to typing, the mode that costs nothing and is always on.
    if (rows === null) return TYPING_ONLY;
    return rows.version.interviewOptions ?? DEFAULT_GATEWAY_INTERVIEW_OPTIONS;
  };

  const entitlements = deps.entitlements;
  const videoPlan: GateqVideoPlanPort | undefined =
    entitlements === undefined
      ? undefined
      : {
          check: async (application) => {
            const rows = await rowsOf(application);
            if (rows === null) return { allowed: false };
            const decision = await entitlements.check(
              accountOf(rows.gateway),
              FEATURE_VIDEO_INTERVIEWS,
            );
            return { allowed: decision.allowed };
          },
          consume: async ({ application, idempotencyKey }) => {
            const rows = await rowsOf(application);
            if (rows === null) return { allowed: false };
            const decision = await entitlements.consume({
              account: accountOf(rows.gateway),
              feature: FEATURE_VIDEO_INTERVIEWS,
              idempotencyKey,
              actorUserId:
                rows.version.publishedByUserId ?? rows.gateway.createdByUserId,
              surface: "API",
            });
            return { allowed: decision.allowed };
          },
          release: async ({ application, idempotencyKey, reason }) => {
            const rows = await rowsOf(application);
            if (rows === null) return;
            await entitlements.release({
              account: accountOf(rows.gateway),
              feature: FEATURE_VIDEO_INTERVIEWS,
              idempotencyKey,
              reason,
            });
          },
        };

  return { options, videoPlan };
}
