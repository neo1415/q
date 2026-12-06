import { askerSideOf } from "@capital-q/model-gateway/q";
import { type QAnswerRequest } from "@capital-q/q-runtime";
import {
  capabilityProjectionRecord,
  eligibleCapabilities,
  projectCapabilities,
  type QCapability,
  readCapabilityPlan,
} from "@capital-q/q-tools";

import { type SpecialistQAnswerDependencies } from "./answer-ports.js";

/**
 * What this run can do beyond the model's tools, from what is composed
 * here, what the plan holds (CQ-QX-008) and the actor's billing plan (C2).
 * Built by code, so Q can neither deny a capability it has nor claim one
 * it has not, nor offer one the plan refuses.
 *
 * The plan is read on the server for the actor's own account, alongside
 * the other per-run reads (never after them). The projection's version
 * and hash go on the run's log line, so a run says which projection Q
 * worked from; a capability the plan withholds is named there with its
 * standing.
 */
export async function runCapabilities(
  dependencies: Pick<
    SpecialistQAnswerDependencies,
    | "offeredTools"
    | "organisationRole"
    | "entitlements"
    | "artifacts"
    | "ownMandate"
    | "visibility"
    | "logger"
  >,
  request: QAnswerRequest,
): Promise<readonly QCapability[]> {
  const [offeredTools, organisationRole, plan] = await Promise.all([
    dependencies.offeredTools === undefined
      ? []
      : dependencies.offeredTools(request).catch(() => []),
    dependencies.organisationRole === undefined
      ? null
      : dependencies.organisationRole(request.actor).catch(() => null),
    readCapabilityPlan(dependencies.entitlements, request.actor),
  ]);
  const eligible = eligibleCapabilities({
    surface: "HOME_Q",
    offeredTools: new Set(offeredTools),
    company: request.subjects.some((subject) => subject.kind === "COMPANY"),
    ownInvestorOrganisation: askerSideOf(request) === "INVESTOR",
    artifacts: dependencies.artifacts !== undefined,
    ownMandate: dependencies.ownMandate !== undefined,
    visibility: dependencies.visibility !== undefined,
    organisationRole,
  });
  const projection = projectCapabilities(eligible, plan);
  dependencies.logger?.info(
    {
      qRunId: request.runId,
      capabilityProjection: capabilityProjectionRecord(projection),
    },
    "q capability projection",
  );
  return projection.offered;
}
