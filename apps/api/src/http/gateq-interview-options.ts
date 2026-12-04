import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import {
  createProblemDetails,
  GATEQ_APPLY_INTERVIEW_MODES_PATH,
  GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH,
  GatewayInterviewOptionsDtoSchema,
  GateqInterviewModesDtoSchema,
  parseContract,
  PROBLEM_CONTENT_TYPE,
  UuidSchema,
  type BillingFeatureStandingDto,
} from "@capital-q/contracts";
import {
  GatewayNotFoundError,
  GatewayVersionNotDraftError,
  GateQNoPublishedPolicyError,
  type GatewayId,
  type GatewayVersionId,
  type GateQService,
} from "@capital-q/gateq";
import {
  IntakeRefusedError,
  type GateqInterviewModes,
} from "@capital-q/gateq-intake";
import {
  FEATURE_VIDEO_INTERVIEWS,
  type EntitlementService,
} from "@capital-q/billing";
import type { GateqInterviewOptionsPort } from "@capital-q/app-actions";
import type { ActorContext } from "@capital-q/security";

import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * B12 (directive 2026-11-13 §5): plan-based interview availability.
 *
 * The studio reads which interview options a draft version permits and
 * the organisation's plan for paid video interviews; it changes them
 * through the generated app action route (same path, PUT). Authority
 * is GateQ's own: the gateway's owning organisation, read from its row,
 * with investor.gateway.view to read and investor.gateway.edit to change
 * (admins; members read only). Another organisation's gateway, or a
 * version of a different gateway, is the same 404 as one that does not
 * exist.
 *
 * The applicant's route says which modes this application has now and why
 * not, by its guest credential, exactly as the video and voice routes do.
 */
export type GateqInterviewOptionsRoutesDependencies =
  ActorContextDependencies & {
    readonly gateq: Pick<
      GateQService,
      "interviewOptions" | "setInterviewOptions"
    >;
    /** Absent: no plan standing is shown (wording only, never authority). */
    readonly entitlements?: Pick<EntitlementService, "summary"> | undefined;
  };

export type GateqInterviewModesRoutesDependencies = {
  readonly modes: GateqInterviewModes;
};

function problem(
  request: FastifyRequest,
  reply: FastifyReply,
  code: "RESOURCE_NOT_FOUND",
  detail: string,
) {
  const body = createProblemDetails({ code, requestId: request.id, detail });
  return reply
    .status(body.status)
    .type(PROBLEM_CONTENT_TYPE)
    .header("Cache-Control", "no-store")
    .send(body);
}

const idsOf = (
  request: FastifyRequest,
): { gatewayId: GatewayId; versionId: GatewayVersionId } => {
  const params = request.params as {
    gatewayId?: string;
    versionId?: string;
  };
  return {
    gatewayId: parseContract(
      UuidSchema,
      params.gatewayId,
      "The gateway id is not valid.",
    ) as GatewayId,
    versionId: parseContract(
      UuidSchema,
      params.versionId,
      "The version id is not valid.",
    ) as GatewayVersionId,
  };
};

type OptionsDependencies = Pick<
  GateqInterviewOptionsRoutesDependencies,
  "gateq" | "entitlements"
>;

/** The options as the studio reads them, with the plan standing. */
function optionsReader({ gateq, entitlements }: OptionsDependencies) {
  /** The gateway organisation's video interview standing, or null. */
  const videoPlan = async (
    actor: ActorContext,
    organisationId: string,
  ): Promise<BillingFeatureStandingDto | null> => {
    if (entitlements === undefined) return null;
    try {
      // The organisation's account, from the gateway row (authorised above).
      const summary = await entitlements.summary({
        organisationId,
        userId: actor.userId,
      });
      return (
        summary.features.find((f) => f.key === FEATURE_VIDEO_INTERVIEWS) ?? null
      );
    } catch {
      return null;
    }
  };

  return async (
    actor: ActorContext,
    ids: { gatewayId: GatewayId; versionId: GatewayVersionId },
  ) => {
    const read = await gateq.interviewOptions({ actor, ...ids });
    return GatewayInterviewOptionsDtoSchema.parse({
      versionId: read.version.id,
      options: read.options,
      editable: read.editable,
      videoPlan: await videoPlan(actor, read.gateway.organisationId),
    });
  };
}

type PortDependencies = Omit<OptionsDependencies, "gateq"> & {
  readonly gateq: Pick<
    GateQService,
    | "interviewOptions"
    | "setInterviewOptions"
    | "getPolicy"
    | "createDraft"
    | "publishVersion"
  >;
};

/**
 * ADR 0040: the studio's change is the declared app action
 * `gateway.interview_options.set` (its route is generated); this is the
 * service it runs. GateQ authorises on the gateway's row, as for a read.
 * `publish` (gateway.interview_options.publish, mobile logic 2026-12-04)
 * is the studio's whole Save: the published version copied into a draft
 * with the new options, then published, so no client runs the sequence.
 */
export function gateqInterviewOptionsPort(
  dependencies: PortDependencies,
): GateqInterviewOptionsPort {
  const answer = optionsReader(dependencies);
  const { gateq } = dependencies;
  return {
    publish: async ({ actor, gatewayId, options }) => {
      const id = gatewayId as GatewayId;
      try {
        // The published policy (GateQ's view check); none published is the
        // same refusal as a gateway that is not theirs.
        const policy = await gateq.getPolicy({ actor, gatewayId: id });
        // Edit, then publish: each GateQ's own check on the gateway's row
        // (organisation admins). A refusal at the first step leaves nothing.
        const draft = await gateq.createDraft({
          actor,
          gatewayId: id,
          inboundMode: policy.version.inboundMode,
          publicTitle: policy.version.publicTitle,
          publicDescription: policy.version.publicDescription,
          criteria: policy.criteria.map((criterion) => ({
            position: criterion.position,
            requiredness: criterion.requiredness,
            label: criterion.label,
            config: criterion.config,
          })),
        });
        await gateq.setInterviewOptions({
          actor,
          gatewayId: id,
          versionId: draft.id,
          options,
        });
        await gateq.publishVersion({
          actor,
          gatewayId: id,
          versionId: draft.id,
        });
        return {
          ok: true,
          value: await answer(actor, { gatewayId: id, versionId: draft.id }),
        };
      } catch (error: unknown) {
        // A refused edit or publish (not an admin) is the central 403,
        // as for `set`.
        if (
          error instanceof GatewayNotFoundError ||
          error instanceof GateQNoPublishedPolicyError
        )
          return { ok: false, reason: "NOT_FOUND" };
        throw error;
      }
    },
    set: async ({ actor, gatewayId, versionId, options }) => {
      const ids = {
        gatewayId: gatewayId as GatewayId,
        versionId: versionId as GatewayVersionId,
      };
      try {
        await dependencies.gateq.setInterviewOptions({
          actor,
          ...ids,
          options,
        });
        return { ok: true, value: await answer(actor, ids) };
      } catch (error: unknown) {
        if (error instanceof GatewayNotFoundError)
          return { ok: false, reason: "NOT_FOUND" };
        if (error instanceof GatewayVersionNotDraftError)
          return { ok: false, reason: "NOT_DRAFT" };
        throw error;
      }
    },
  };
}

export function registerGateqInterviewOptionsRoutes(
  app: FastifyInstance,
  dependencies: GateqInterviewOptionsRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const answer = optionsReader(dependencies);

  const refused = (
    error: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    if (error instanceof GatewayNotFoundError)
      return problem(request, reply, "RESOURCE_NOT_FOUND", "No such gateway.");
    throw error;
  };

  app.get(
    GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      try {
        const dto = await answer(getActorContext(request), idsOf(request));
        void reply.header("Cache-Control", "no-store");
        return dto;
      } catch (error: unknown) {
        return refused(error, request, reply);
      }
    },
  );
}

function credential(request: FastifyRequest): string {
  const header = request.headers.authorization;
  if (typeof header !== "string") return "";
  const [scheme, value] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" ? (value ?? "") : "";
}

export function registerGateqInterviewModesRoutes(
  app: FastifyInstance,
  dependencies: GateqInterviewModesRoutesDependencies,
): void {
  app.get(GATEQ_APPLY_INTERVIEW_MODES_PATH, async (request, reply) => {
    try {
      const modes = await dependencies.modes.modes(credential(request));
      void reply.header("Cache-Control", "no-store");
      return GateqInterviewModesDtoSchema.parse(modes);
    } catch (error: unknown) {
      // Forged, expired or another application's credential: one 404.
      if (error instanceof IntakeRefusedError)
        return problem(request, reply, "RESOURCE_NOT_FOUND", "Not found.");
      throw error;
    }
  });
}
