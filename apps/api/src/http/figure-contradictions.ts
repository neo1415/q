import type { FastifyInstance } from "fastify";

import {
  COMPANY_FIGURE_CONTRADICTIONS_PATH,
  FigureContradictionsDtoSchema,
  FigureContradictionsParamsSchema,
  parseContract,
  type FigureContradictionsDto,
} from "@capital-q/contracts";
import {
  listFigureContradictions,
  type FigureContradictionEvidence,
} from "@capital-q/evidence";

import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * A8 remainder: the founder's own company figures that disagree, for the
 * screen where they settle them (the action is `company.figure.settle`).
 * A read only. The company in the path is input, never proof: Evidence
 * lists a company's claims only for the organisation that owns it, so
 * another company's founder, an investor or anyone else gets the one 404
 * (Context Firewall: founder-private figures never reach them).
 */

export type FigureContradictionRoutesDependencies = ActorContextDependencies & {
  readonly evidence: FigureContradictionEvidence;
};

export function registerFigureContradictionRoutes(
  app: FastifyInstance,
  dependencies: FigureContradictionRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  app.get(
    COMPANY_FIGURE_CONTRADICTIONS_PATH,
    { onRequest: withContext },
    async (request, reply): Promise<FigureContradictionsDto> => {
      const { companyId } = parseContract(
        FigureContradictionsParamsSchema,
        request.params,
        "The company id is not valid.",
      );
      const contradictions = await listFigureContradictions(
        dependencies.evidence,
        getActorContext(request),
        companyId,
      );
      void reply.header("Cache-Control", "no-store");
      return FigureContradictionsDtoSchema.parse({
        contradictions: contradictions.map((found) => ({
          claimKey: found.claimKey,
          label: found.label,
          asOf: found.asOf,
          dateWords: found.dateWords,
          status: found.status,
          readings: found.readings.map((reading) => ({
            claimId: reading.claimId,
            value: reading.value,
            valueWords: reading.valueWords,
            truthClass: reading.truthClass,
            evidenceStatus: reading.evidenceStatus,
            lifecycleStatus: reading.lifecycleStatus,
            recordedAt: reading.recordedAt,
            source: {
              kind: reading.source.kind,
              title: reading.source.title?.slice(0, 300) ?? null,
              page: reading.source.page,
            },
          })),
        })),
      });
    },
  );
}
