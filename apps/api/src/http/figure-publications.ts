import type { FastifyInstance } from "fastify";

import {
  COMPANY_FIGURE_PUBLICATIONS_PATH,
  COMPANY_PUBLISHED_FIGURES_PATH,
  FigurePublicationParamsSchema,
  OwnFiguresDtoSchema,
  parseContract,
  PublishedFiguresDtoSchema,
  type OwnFiguresDto,
  type PublishedFiguresDto,
} from "@capital-q/contracts";
import {
  EvidenceSubjectNotFoundError,
  listOwnFigures,
  type FigurePublicationEvidence,
} from "@capital-q/evidence";

import type { PublishedFiguresReader } from "../published-figures.js";
import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * A8 founder publish route (owner decision 116, ADR 0083): the reads. The
 * writes are the app actions `company.figure.publish` and
 * `company.figure.withdraw`.
 *
 * - The founder's own figures, with who reads each: Evidence lists a
 *   company's claims only for the organisation that owns it, so anyone
 *   else gets the one 404.
 * - An investor's view of a company's published figures: always
 *   company-stated, never scored; null from the reader is the same 404
 *   (not an investor, or not a company they may see).
 */

export type FigurePublicationRoutesDependencies = ActorContextDependencies & {
  readonly evidence: Pick<FigurePublicationEvidence, "listClaims">;
  readonly publishedFigures?: PublishedFiguresReader | undefined;
};

export function registerFigurePublicationRoutes(
  app: FastifyInstance,
  dependencies: FigurePublicationRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const params = (raw: unknown) =>
    parseContract(
      FigurePublicationParamsSchema,
      raw,
      "The company id is not valid.",
    );

  app.get(
    COMPANY_FIGURE_PUBLICATIONS_PATH,
    { onRequest: withContext },
    async (request, reply): Promise<OwnFiguresDto> => {
      const { companyId } = params(request.params);
      const figures = await listOwnFigures(
        dependencies.evidence,
        getActorContext(request),
        companyId,
      );
      void reply.header("Cache-Control", "no-store");
      return OwnFiguresDtoSchema.parse({
        figures: figures.map((figure) => ({
          claimId: figure.claimId,
          revisionId: figure.revisionId,
          claimKey: figure.claimKey,
          label: figure.label,
          value: figure.value,
          valueWords: figure.valueWords,
          asOf: figure.asOf,
          dateWords: figure.dateWords,
          evidenceStatus: figure.evidenceStatus,
          publishedTo: figure.publishedTo,
          refusal: figure.refusal,
        })),
      });
    },
  );

  app.get(
    COMPANY_PUBLISHED_FIGURES_PATH,
    { onRequest: withContext },
    async (request, reply): Promise<PublishedFiguresDto> => {
      const { companyId } = params(request.params);
      const read = dependencies.publishedFigures;
      const figures =
        read === undefined
          ? null
          : await read(getActorContext(request), companyId);
      if (figures === null) {
        throw new EvidenceSubjectNotFoundError();
      }
      void reply.header("Cache-Control", "no-store");
      return PublishedFiguresDtoSchema.parse({
        figures: figures.map((figure) => ({
          claimId: figure.claimId,
          claimKey: figure.claimKey,
          label: figure.label,
          value: figure.value,
          valueWords: figure.valueWords,
          asOf: figure.asOf,
          dateWords: figure.dateWords,
          evidenceStatus: figure.evidenceStatus,
          stated: "COMPANY_STATED",
          audience: figure.audience,
        })),
      });
    },
  );
}
