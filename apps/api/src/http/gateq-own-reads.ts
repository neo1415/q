import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import {
  COMPANIES_PATH,
  CompanyDtoSchema,
  createProblemDetails,
  DOCUMENTS_PATH,
  DocumentListResponseSchema,
  FounderApplicationListDtoSchema,
  GATEQ_GATEWAY_PATH,
  GATEQ_MY_APPLICATIONS_PATH,
  GATEQ_OWN_GATEWAY_PATH,
  GATEQ_OWN_GATEWAY_POLICY_PATH,
  GATEQ_PUBLIC_GATEWAY_ME_PATH,
  GATEQ_PUBLIC_GATEWAY_PATH,
  GatewayApplicantMeDtoSchema,
  GatewayPolicyDtoSchema,
  GateqOwnReadQuerySchema,
  INVESTOR_MANDATES_SUFFIX,
  InvestorMandateDtoSchema,
  INVESTORS_PATH,
  ListInvestorMandatesResponseSchema,
  ME_PROFILE_PATH,
  OwnGatewayDtoSchema,
  OwnGatewayPolicyDtoSchema,
  PersonProfileDtoSchema,
  PROBLEM_CONTENT_TYPE,
  PublicGatewayDtoSchema,
  type GatewayApplicantMeDto,
} from "@capital-q/contracts";
import { DUPLICATE_APPLICATION_WINDOW_MS } from "@capital-q/gateq-intake";
import type { ApplicationIdentityLookup } from "@capital-q/security/postgres";

import type { GateqOwnGatewayModule } from "../gateq/own-gateway.js";
import { mandateDraftText } from "../gateq/mandate-draft.js";
import type { QMeContextRead } from "../q/me-context-client.js";
import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";
import { requireOnboardingActorHook } from "../security/onboarding-actor.js";
import { ownReader, segment, type OwnRead } from "./own-reads.js";

/**
 * GateQ page reads (mobile page loaders item 15, 5 Dec 2026; were the web's
 * `/gateq` and `/g/[publicId]` loaders). Which gateway is theirs comes from
 * the verified actor; every other part is this app's own route read in
 * process under the caller's own token, so each owner's authorization runs
 * exactly as for a direct call. Nothing here writes.
 */
export type GateqOwnReadRoutesDependencies = ActorContextDependencies & {
  readonly ownGateway?: Pick<GateqOwnGatewayModule, "find"> | undefined;
  /** Who the caller acts as (the Q API's own-context read). */
  readonly meContext: QMeContextRead;
  /** Lets a person with no organisation yet read their form (F8). */
  readonly identities?: ApplicationIdentityLookup | undefined;
  readonly now?: (() => Date) | undefined;
};

const CARRIED = ["authorization", "x-organisation-id"] as const;

/** The form offers at most this many documents (the type is worded by the client). */
const MATERIALS_MAX = 10;

function answer(
  request: FastifyRequest,
  reply: FastifyReply,
  code: "VALIDATION_FAILED" | "RESOURCE_NOT_FOUND",
) {
  const problem = createProblemDetails({
    code,
    requestId: request.id,
    ...(code === "VALIDATION_FAILED"
      ? { detail: "The request is not valid." }
      : {}),
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

const noQuery = (request: FastifyRequest) =>
  GateqOwnReadQuerySchema.safeParse(request.query ?? {}).success;

/** Their ACTIVE mandate in plain words; null when none or unreadable. */
async function mandateDraft(
  read: OwnRead,
  investorOrganisationId: string,
): Promise<string | null> {
  const base = `${INVESTORS_PATH}/${segment(investorOrganisationId)}${INVESTOR_MANDATES_SUFFIX}`;
  try {
    const page = await read(
      `${base}?status=ACTIVE&limit=1`,
      ListInvestorMandatesResponseSchema,
    );
    const first = page.items[0];
    if (first === undefined) return null;
    const text = mandateDraftText(
      await read(`${base}/${segment(first.id)}`, InvestorMandateDtoSchema),
    );
    return text.length === 0 ? null : text;
  } catch {
    return null;
  }
}

export function registerGateqOwnReadRoutes(
  app: FastifyInstance,
  dependencies: GateqOwnReadRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const { ownGateway, identities } = dependencies;
  const now = dependencies.now ?? (() => new Date());

  if (ownGateway !== undefined) {
    app.get(
      GATEQ_OWN_GATEWAY_PATH,
      { onRequest: withContext },
      async (request, reply) => {
        void reply.header("Cache-Control", "no-store");
        if (!noQuery(request))
          return answer(request, reply, "VALIDATION_FAILED");
        const found = await ownGateway.find(getActorContext(request));
        if (found === null) return answer(request, reply, "RESOURCE_NOT_FOUND");
        return OwnGatewayDtoSchema.parse(found);
      },
    );

    app.get(
      GATEQ_OWN_GATEWAY_POLICY_PATH,
      { onRequest: withContext },
      async (request, reply) => {
        void reply.header("Cache-Control", "no-store");
        if (!noQuery(request))
          return answer(request, reply, "VALIDATION_FAILED");
        const found = await ownGateway.find(getActorContext(request));
        if (found === null) return answer(request, reply, "RESOURCE_NOT_FOUND");
        const { gateway, investorOrganisationId } = found;
        if (gateway === null) {
          return OwnGatewayPolicyDtoSchema.parse({
            ...found,
            policy: null,
            mandateDraft: null,
          });
        }
        const read = ownReader(app, request);
        const [policy, draft] = await Promise.all([
          read(
            GATEQ_GATEWAY_PATH.replace(":gatewayId", segment(gateway.id)),
            GatewayPolicyDtoSchema,
          ).catch(() => null),
          mandateDraft(read, investorOrganisationId),
        ]);
        return OwnGatewayPolicyDtoSchema.parse({
          ...found,
          policy,
          mandateDraft: draft,
        });
      },
    );
  }

  app.get(
    GATEQ_PUBLIC_GATEWAY_ME_PATH,
    {
      onRequest:
        identities === undefined
          ? withContext
          : requireOnboardingActorHook({ ...dependencies, identities }),
    },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      if (!noQuery(request)) return answer(request, reply, "VALIDATION_FAILED");
      const raw = (request.params as { publicId?: unknown }).publicId;
      const publicId = typeof raw === "string" ? raw : "";
      const read = ownReader(app, request);
      // The public read's own rule: unknown, unpublished, disabled and
      // malformed are one 404, and nothing else is read for them.
      const gateway = await read(
        GATEQ_PUBLIC_GATEWAY_PATH.replace(":publicId", segment(publicId)),
        PublicGatewayDtoSchema,
      ).catch(() => null);
      if (gateway === null) return answer(request, reply, "RESOURCE_NOT_FOUND");

      const headers: Record<string, string> = {};
      for (const name of CARRIED) {
        const value = request.headers[name];
        if (typeof value === "string") headers[name] = value;
      }
      const since = now().getTime() - DUPLICATE_APPLICATION_WINDOW_MS;
      const [context, applied] = await Promise.all([
        dependencies.meContext(headers),
        // B8 / live D5: their own sent application here within the
        // server's window, from their own list. Unreadable: none known, and
        // Submit still enforces the rule.
        read(GATEQ_MY_APPLICATIONS_PATH, FounderApplicationListDtoSchema)
          .then((mine) => {
            const hit = mine.applications.find(
              (application) =>
                application.gatewayPublicId === gateway.publicId &&
                Date.parse(application.sentAt) >= since,
            );
            return hit === undefined
              ? null
              : { fund: hit.fund, sentAt: hit.sentAt };
          })
          .catch(() => null),
      ]);
      const base = { applied, materials: [] };
      if (context === null) {
        return GatewayApplicantMeDtoSchema.parse({
          ...base,
          prefill: null,
          needsCompany: false,
          unavailable: ["CONTEXT"],
        } satisfies GatewayApplicantMeDto);
      }
      if (context.kind !== "FOUNDER") {
        // An investor or a person with no company applies like anyone else.
        return GatewayApplicantMeDtoSchema.parse({
          ...base,
          prefill: null,
          needsCompany: context.kind === "NONE",
          unavailable: [],
        } satisfies GatewayApplicantMeDto);
      }
      const [company, documents, profile] = await Promise.all([
        read(
          `${COMPANIES_PATH}/${segment(context.companyId)}`,
          CompanyDtoSchema,
        ).catch(() => null),
        read(
          `${DOCUMENTS_PATH}?companyId=${segment(context.companyId)}&limit=20`,
          DocumentListResponseSchema,
        )
          .then((list) => list.documents)
          .catch(() => []),
        // Live D7: the contact's full name is their own profile name.
        read(ME_PROFILE_PATH, PersonProfileDtoSchema).catch(() => null),
      ]);
      const name = company?.canonicalName ?? context.label;
      if (name === null) {
        return GatewayApplicantMeDtoSchema.parse({
          ...base,
          prefill: null,
          needsCompany: true,
          unavailable: [],
        } satisfies GatewayApplicantMeDto);
      }
      return GatewayApplicantMeDtoSchema.parse({
        applied,
        prefill: {
          companyName: name,
          oneLiner: company?.shortDescription ?? null,
          stageCode: company?.currentStageCode ?? null,
          country: company?.headquartersCountry ?? null,
          contactName: profile?.displayName ?? null,
        },
        needsCompany: false,
        materials: documents
          .filter((document) => document.status !== "ARCHIVED")
          .slice(0, MATERIALS_MAX)
          .map((document) => ({
            id: document.id,
            title: document.title,
            documentType: document.documentType,
          })),
        unavailable: [],
      } satisfies GatewayApplicantMeDto);
    },
  );
}
