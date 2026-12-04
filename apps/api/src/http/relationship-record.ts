import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import {
  ChatThreadDtoSchema,
  COMPANIES_PATH,
  COMPANY_NETWORK_PREVIEW_SEGMENT,
  COMPANY_PROFILE_SEGMENT,
  CompanyInterestStatusDtoSchema,
  CompanyNetworkPreviewSchema,
  CompanyProfileDtoSchema,
  CompanySideRelationshipRecordQuerySchema,
  CompanySideRelationshipRecordSchema,
  createProblemDetails,
  diligencePath,
  DiligenceDtoSchema,
  DISCOVERY_INVESTOR_PATH,
  DiscoveredInvestorProfileDtoSchema,
  IncomingInterestListDtoSchema,
  InvestorSideRelationshipRecordQuerySchema,
  InvestorSideRelationshipRecordSchema,
  MeetingListSchema,
  NETWORK_COMPANY_INCOMING_INTEREST_PATH,
  NETWORK_COMPANY_INTEREST_PATH,
  NETWORK_COMPANY_RELATIONSHIP_PATH,
  NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIP_PATH,
  NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH,
  NETWORK_RELATIONSHIP_BRIEF_PATH,
  networkRelationshipCommitmentsPath,
  networkRelationshipOutcomePath,
  PROBLEM_CONTENT_TYPE,
  RELATIONSHIP_MEETINGS_PATH,
  RELATIONSHIP_MESSAGES_PATH,
  RelationshipBriefSchema,
  RelationshipCommitmentsDtoSchema,
  RelationshipListDtoSchema,
  RelationshipPassResponseDtoSchema,
  RelationshipStatusResponseDtoSchema,
  UuidSchema,
} from "@capital-q/contracts";
import {
  readCompanySideRecord,
  readInvestorSideRecord,
  RelationshipRecordNotFoundError,
  type RelationshipRecordPartReads,
} from "@capital-q/network/record";

import {
  ownReader,
  ownReadRefused,
  segment,
  type OwnRead,
} from "./own-reads.js";
import {
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * A relationship's record, from one side (mobile page loaders, audit items
 * 6 and 7, 5 Dec 2026; was the web's relationship-page-data.ts):
 *
 *   `GET /v1/network/companies/:companyId/relationship/record` -- the
 *   actor's investor organisation with one company;
 *   `GET /v1/network/investors/:investorOrganisationId/relationship/record
 *   ?companyId=` -- the founder's own company with one investor.
 *
 * The composition is the Network context's (`@capital-q/network/record`);
 * every read it needs is this app's own route, answered in process under
 * the caller's own token and organisation selection (as the relationship
 * digests are), so each owner's authorization runs exactly as it did for
 * the web: the per-party fold, the company's visibility to this investor,
 * the company's own inbox and list, Discover's view of an investor. A side
 * the caller is not, or a counterpart they may not see, is one 404, the
 * same as none.
 *
 * Reads and changes nothing.
 */

const id = (template: string, value: string) =>
  template.replace(":relationshipId", segment(value));

function partReads(read: OwnRead): RelationshipRecordPartReads {
  return {
    thread: (relationshipId) =>
      read(id(RELATIONSHIP_MESSAGES_PATH, relationshipId), ChatThreadDtoSchema),
    meetings: async (relationshipId) =>
      (
        await read(
          id(RELATIONSHIP_MEETINGS_PATH, relationshipId),
          MeetingListSchema,
        )
      ).items,
    diligence: (relationshipId) =>
      read(diligencePath(relationshipId), DiligenceDtoSchema),
    brief: (relationshipId) =>
      read(
        id(NETWORK_RELATIONSHIP_BRIEF_PATH, relationshipId),
        RelationshipBriefSchema,
      ),
    pass: (relationshipId) =>
      read(
        networkRelationshipOutcomePath(relationshipId, "pass"),
        RelationshipPassResponseDtoSchema,
      ),
    commitments: (relationshipId) =>
      read(
        networkRelationshipCommitmentsPath(relationshipId),
        RelationshipCommitmentsDtoSchema,
      ),
    refused: ownReadRefused,
  };
}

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

const param = (request: FastifyRequest, name: string): string | null => {
  const raw = (request.params as Record<string, unknown>)[name];
  return typeof raw === "string" && UuidSchema.safeParse(raw).success
    ? raw.toLowerCase()
    : null;
};

export function registerRelationshipRecordRoutes(
  app: FastifyInstance,
  dependencies: ActorContextDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);

  app.get(
    NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const companyId = param(request, "companyId");
      if (companyId === null)
        return answer(request, reply, "RESOURCE_NOT_FOUND");
      if (
        !InvestorSideRelationshipRecordQuerySchema.safeParse(
          request.query ?? {},
        ).success
      ) {
        return answer(request, reply, "VALIDATION_FAILED");
      }
      const read = ownReader(app, request);
      const company = `${COMPANIES_PATH}/${segment(companyId)}`;
      const ofCompany = (template: string) =>
        template.replace(":companyId", segment(companyId));
      try {
        const record = await readInvestorSideRecord(
          {
            ...partReads(read),
            companyPreview: () =>
              read(
                `${company}${COMPANY_NETWORK_PREVIEW_SEGMENT}`,
                CompanyNetworkPreviewSchema,
              ),
            relationship: async () =>
              (
                await read(
                  ofCompany(NETWORK_COMPANY_RELATIONSHIP_PATH),
                  RelationshipStatusResponseDtoSchema,
                )
              ).relationship,
            ownInterest: () =>
              read(
                ofCompany(NETWORK_COMPANY_INTEREST_PATH),
                CompanyInterestStatusDtoSchema,
              ),
            companyProfile: () =>
              read(
                `${company}${COMPANY_PROFILE_SEGMENT}`,
                CompanyProfileDtoSchema,
              ),
          },
          { companyId, now: new Date() },
        );
        return InvestorSideRelationshipRecordSchema.parse(record);
      } catch (error: unknown) {
        if (error instanceof RelationshipRecordNotFoundError) {
          return answer(request, reply, "RESOURCE_NOT_FOUND");
        }
        throw error;
      }
    },
  );

  app.get(
    NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");
      const investorOrganisationId = param(request, "investorOrganisationId");
      if (investorOrganisationId === null) {
        return answer(request, reply, "RESOURCE_NOT_FOUND");
      }
      const query = CompanySideRelationshipRecordQuerySchema.safeParse(
        request.query ?? {},
      );
      if (!query.success) return answer(request, reply, "VALIDATION_FAILED");
      const companyId = query.data.companyId.toLowerCase();
      const read = ownReader(app, request);
      const ofCompany = (template: string) =>
        template.replace(":companyId", segment(companyId));
      try {
        const record = await readCompanySideRecord(
          {
            ...partReads(read),
            incomingInterest: async () =>
              (
                await read(
                  ofCompany(NETWORK_COMPANY_INCOMING_INTEREST_PATH),
                  IncomingInterestListDtoSchema,
                )
              ).items,
            relationship: async () =>
              (
                await read(
                  NETWORK_INVESTOR_RELATIONSHIP_PATH.replace(
                    ":investorOrganisationId",
                    segment(investorOrganisationId),
                  ),
                  RelationshipStatusResponseDtoSchema,
                )
              ).relationship,
            ownRelationships: async () =>
              (
                await read(
                  ofCompany(NETWORK_COMPANY_RELATIONSHIPS_PATH),
                  RelationshipListDtoSchema,
                )
              ).items,
            discoveredInvestor: () =>
              read(
                DISCOVERY_INVESTOR_PATH.replace(
                  ":investorOrganisationId",
                  segment(investorOrganisationId),
                ),
                DiscoveredInvestorProfileDtoSchema,
              ),
          },
          { companyId, investorOrganisationId, now: new Date() },
        );
        return CompanySideRelationshipRecordSchema.parse(record);
      } catch (error: unknown) {
        if (error instanceof RelationshipRecordNotFoundError) {
          return answer(request, reply, "RESOURCE_NOT_FOUND");
        }
        throw error;
      }
    },
  );
}
