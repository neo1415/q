import type { FastifyInstance } from "fastify";

import {
  COMPANIES_PATH,
  COMPANY_DECK_SEGMENT,
  CompanyDeckViewSchema,
  createProblemDetails,
  NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH,
  networkRelationshipCommitmentsPath,
  NOTIFICATIONS_PATH,
  NotificationListSchema,
  PROBLEM_CONTENT_TYPE,
  RelationshipCommitmentsDtoSchema,
  RelationshipNeedsYouDtoSchema,
  RelationshipNeedsYouQuerySchema,
} from "@capital-q/contracts";
import { readNeedsYou } from "@capital-q/network/needs-you";
import { pendingDeckSections } from "@capital-q/q-core/arrival";

import { ownReader, replyOwnRefusal, segment } from "./own-reads.js";
import { relationshipStepReads } from "./relationship-step-reads.js";
import {
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * `GET /v1/network/relationships/needs-you[?companyId=&parts=]` (mobile
 * page loaders, 5 Dec 2026; was the web's Relationships page): the
 * Overview's "Needs you" queue and every relationship's own next step and
 * the state counts (Pipeline's chips and filter), composed by the Network
 * context (`readNeedsYou`). Every read is this app's own route, answered
 * in process under the caller's own token and organisation selection: the
 * own list decides which rows exist (a company not theirs is its refusal),
 * notices, reminders and chat are the person's own, commitments their
 * side's, and the deck the founder's own company's.
 *
 * Reads and changes nothing. Codes and data only; the client words them.
 */
export function registerRelationshipNeedsYouRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  app.get(
    NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const parsed = RelationshipNeedsYouQuerySchema.safeParse(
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
      const { companyId, parts } = parsed.data;
      const read = ownReader(app, request);
      try {
        const answer = await readNeedsYou(
          {
            ...relationshipStepReads(read, companyId),
            notices: async () =>
              (await read(NOTIFICATIONS_PATH, NotificationListSchema)).items,
            relationshipCommitments: (relationshipId) =>
              read(
                networkRelationshipCommitmentsPath(relationshipId),
                RelationshipCommitmentsDtoSchema,
              ),
            deckPending: async () =>
              companyId === undefined
                ? 0
                : pendingDeckSections(
                    await read(
                      `${COMPANIES_PATH}/${segment(companyId)}${COMPANY_DECK_SEGMENT}`,
                      CompanyDeckViewSchema,
                    ),
                  ),
          },
          {
            side: companyId === undefined ? "INVESTOR" : "COMPANY",
            now: Date.now(),
            queue: parts !== "steps",
          },
        );
        return RelationshipNeedsYouDtoSchema.parse(answer);
      } catch (error: unknown) {
        // The own list's refusal (a company not theirs, no organisation)
        // is answered as that route gave it; anything else is this one's.
        return replyOwnRefusal(reply, error);
      }
    },
  );
}
