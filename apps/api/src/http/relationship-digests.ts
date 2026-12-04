import type { FastifyInstance } from "fastify";

import {
  COMPANIES_PATH,
  COMPANY_NETWORK_PREVIEW_SEGMENT,
  CompanyNetworkPreviewSchema,
  createProblemDetails,
  DISCOVERY_INVESTOR_PATH,
  DiscoveredInvestorProfileDtoSchema,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_RELATIONSHIP_BRIEFS_PATH,
  NETWORK_RELATIONSHIP_DIGESTS_PATH,
  PROBLEM_CONTENT_TYPE,
  RelationshipBriefListSchema,
  RelationshipDigestListSchema,
  RelationshipDigestQuerySchema,
  RelationshipListDtoSchema,
  REMINDERS_PATH,
  ReminderListSchema,
} from "@capital-q/contracts";
import {
  readRelationshipDigests,
  type RelationshipDigestReads,
} from "@capital-q/network/digests";

import { ownReader, replyOwnRefusal, segment } from "./own-reads.js";
import {
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * `GET /v1/network/relationship-digests?ids=…[&companyId=…]` (mobile
 * 2026-12-04; was the web's relationship-data.ts): the Relationships list
 * cards' facts for a page of the person's own list. The composition is the
 * Network context's (`readRelationshipDigests`); every read it needs is
 * this app's own route, answered in process under the caller's own token
 * and organisation selection, so each owner's authorization runs exactly
 * as it did for the web: their own list decides which rows exist, a
 * company that is not theirs is that list's refusal, and a counterpart is
 * shown only as the network or Discover shows it to them.
 *
 * Reads and changes nothing.
 */

export function registerRelationshipDigestRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  app.get(
    NETWORK_RELATIONSHIP_DIGESTS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const parsed = RelationshipDigestQuerySchema.safeParse(
        request.query ?? {},
      );
      if (!parsed.success) {
        const problem = createProblemDetails({
          code: "VALIDATION_FAILED",
          requestId: request.id,
          detail: "The request is not valid.",
        });
        return reply
          .status(problem.status)
          .type(PROBLEM_CONTENT_TYPE)
          .send(problem);
      }
      const { companyId, ids } = parsed.data;
      const read = ownReader(app, request);
      const reads: RelationshipDigestReads = {
        ownRelationships: async () =>
          (
            await read(
              companyId === undefined
                ? NETWORK_INVESTOR_RELATIONSHIPS_PATH
                : NETWORK_COMPANY_RELATIONSHIPS_PATH.replace(
                    ":companyId",
                    segment(companyId),
                  ),
              RelationshipListDtoSchema,
            )
          ).items,
        briefs: async (relationshipIds) => {
          const query = new URLSearchParams({ ids: relationshipIds.join(",") });
          if (companyId !== undefined) query.set("companyId", companyId);
          return (
            await read(
              `${NETWORK_RELATIONSHIP_BRIEFS_PATH}?${query.toString()}`,
              RelationshipBriefListSchema,
            )
          ).items;
        },
        reminders: async () =>
          (await read(REMINDERS_PATH, ReminderListSchema)).items,
        companyPreview: (id) =>
          read(
            `${COMPANIES_PATH}/${segment(id)}${COMPANY_NETWORK_PREVIEW_SEGMENT}`,
            CompanyNetworkPreviewSchema,
          ),
        discoveredInvestor: (id) =>
          read(
            DISCOVERY_INVESTOR_PATH.replace(
              ":investorOrganisationId",
              segment(id),
            ),
            DiscoveredInvestorProfileDtoSchema,
          ),
      };
      try {
        const items = await readRelationshipDigests(reads, {
          side: companyId === undefined ? "INVESTOR" : "COMPANY",
          relationshipIds: ids.split(","),
          now: Date.now(),
        });
        return RelationshipDigestListSchema.parse({ items });
      } catch (error: unknown) {
        // The own list's refusal (a company not theirs, no organisation)
        // is answered as that route gave it; anything else is this one's.
        return replyOwnRefusal(reply, error);
      }
    },
  );
}
