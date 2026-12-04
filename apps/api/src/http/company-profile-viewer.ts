import type {
  FastifyInstance,
  FastifyRequest,
  onRequestHookHandler,
} from "fastify";

import {
  COMPANIES_PATH,
  COMPANY_DATA_ROOM_SEGMENT,
  COMPANY_DECK_SEGMENT,
  COMPANY_PROFILE_VIEWER_SEGMENT,
  CompanyDeckViewSchema,
  CompanyInterestStatusDtoSchema,
  CompanyProfileViewerDtoSchema,
  companyQuestionsRouteOf,
  DataRoomViewSchema,
  deepestSectorLabels,
  diligencePath,
  DiligenceDtoSchema,
  isMatchedRelationshipState,
  ListTaxonomyNodesResponseSchema,
  MeetingListSchema,
  NETWORK_COMPANY_INTEREST_PATH,
  NETWORK_COMPANY_RELATIONSHIP_PATH,
  RELATIONSHIP_MEETINGS_PATH,
  relationshipInDiligence,
  RelationshipStatusResponseDtoSchema,
  TAXONOMY_NODES_SEGMENT,
  TAXONOMY_PATH,
  TAXONOMY_VOCABULARIES_SEGMENT,
  type CompanyProfileViewer,
  type CompanyProfileViewerPart,
} from "@capital-q/contracts";
import type { ActorContext } from "@capital-q/security";

import { getActorContext } from "../security/actor-context.js";
import { ownReader } from "./relationship-digests.js";

/**
 * `GET /v1/companies/:companyId/profile/viewer` (mobile page loaders,
 * 5 Dec 2026; was the web's `/company/[companyId]` page loader): the
 * reader's own standing with a company, beside the profile.
 *
 * The company and the reader's role are decided exactly as the profile
 * decides them (the profile route hands its own `companyFor` and
 * `viewerOf` in), so a company the reader may not see is the profile's
 * not-found and nothing else is read. Every other fact is this app's own
 * route, answered in process under the caller's own token and
 * organisation selection, so each owner's authorization runs as it did for
 * the web: the interest and the relationship only for an investor, the
 * diligence area's own shares, the meetings of an open match, the deck and
 * data room as they are shown to this reader. Rules are the contracts'
 * (`companyQuestionsRouteOf`, `relationshipInDiligence`,
 * `deepestSectorLabels`). A part that cannot be read is named in
 * `unavailable`, never guessed.
 *
 * Reads and changes nothing.
 */

export type CompanyProfileViewerRouteDependencies<
  Company,
  Id extends string,
> = {
  readonly withContext: onRequestHookHandler;
  readonly companyIdOf: (request: FastifyRequest) => Id;
  /** The profile's own read: the company as this actor may see it, or its not-found. */
  readonly companyFor: (actor: ActorContext, companyId: Id) => Promise<Company>;
  readonly viewerOf: (
    actor: ActorContext,
    company: Company,
  ) => Promise<CompanyProfileViewer>;
  readonly idOf: (company: Company) => string;
  /** The company's industry nodes, as the profile's overview names them. */
  readonly sectorNodeIds: (companyId: string) => Promise<readonly string[]>;
};

const segment = (value: string) => encodeURIComponent(value);
/** The profile's overview names at most this many sectors. */
const MAX_SECTORS = 32;

export function registerCompanyProfileViewerRoute<Company, Id extends string>(
  app: FastifyInstance,
  dependencies: CompanyProfileViewerRouteDependencies<Company, Id>,
): void {
  app.get(
    `${COMPANIES_PATH}/:companyId${COMPANY_PROFILE_VIEWER_SEGMENT}`,
    { onRequest: dependencies.withContext },
    async (request, reply) => {
      const actor = getActorContext(request);
      const company = await dependencies.companyFor(
        actor,
        dependencies.companyIdOf(request),
      );
      const companyId = dependencies.idOf(company);
      const viewer = await dependencies.viewerOf(actor, company);
      const investor = viewer === "INVESTOR";
      // A founder viewing another company has no overview: no sectors,
      // deck or data room are asked for them (the profile's own shape).
      const full = viewer !== "FOUNDER";
      const read = ownReader(app, request);
      const unavailable = new Set<CompanyProfileViewerPart>();
      const attempt = <T>(
        part: CompanyProfileViewerPart,
        promise: Promise<T>,
      ): Promise<T | null> =>
        promise.catch(() => {
          unavailable.add(part);
          return null;
        });
      const companyBase = `${COMPANIES_PATH}/${segment(companyId)}`;

      const sectorLabels = async (): Promise<string[]> => {
        const wanted = (await dependencies.sectorNodeIds(companyId)).slice(
          0,
          MAX_SECTORS,
        );
        if (wanted.length === 0) return [];
        // Reference data; the profile carries only node ids.
        const page = await read(
          `${TAXONOMY_PATH}${TAXONOMY_VOCABULARIES_SEGMENT}/industry${TAXONOMY_NODES_SEGMENT}?status=ACTIVE&limit=100`,
          ListTaxonomyNodesResponseSchema,
        );
        return deepestSectorLabels(page.items, wanted);
      };

      const [interest, standing, sectors, deck, room] = await Promise.all([
        investor
          ? attempt(
              "INTEREST",
              read(
                NETWORK_COMPANY_INTEREST_PATH.replace(
                  ":companyId",
                  segment(companyId),
                ),
                CompanyInterestStatusDtoSchema,
              ),
            )
          : null,
        investor
          ? attempt(
              "RELATIONSHIP",
              read(
                NETWORK_COMPANY_RELATIONSHIP_PATH.replace(
                  ":companyId",
                  segment(companyId),
                ),
                RelationshipStatusResponseDtoSchema,
              ),
            )
          : null,
        full ? attempt("SECTORS", sectorLabels()) : [],
        full && viewer !== "OWNER"
          ? attempt(
              "DECK",
              read(
                `${companyBase}${COMPANY_DECK_SEGMENT}`,
                CompanyDeckViewSchema,
              ),
            )
          : null,
        full && viewer !== "OWNER"
          ? attempt(
              "DATA_ROOM",
              read(
                `${companyBase}${COMPANY_DATA_ROOM_SEGMENT}`,
                DataRoomViewSchema,
              ),
            )
          : null,
      ]);

      const relationship = standing?.relationship ?? null;
      const connected =
        relationship !== null && isMatchedRelationshipState(relationship.state);
      const inDiligence = relationshipInDiligence(relationship);
      const [area, meetings] = await Promise.all([
        inDiligence && relationship !== null
          ? attempt(
              "DILIGENCE",
              read(
                diligencePath(relationship.relationshipId),
                DiligenceDtoSchema,
              ),
            )
          : null,
        investor && connected
          ? attempt(
              "MEETINGS",
              read(
                RELATIONSHIP_MEETINGS_PATH.replace(
                  ":relationshipId",
                  segment(relationship.relationshipId),
                ),
                MeetingListSchema,
              ),
            )
          : null,
      ]);

      // The owner's own uploads are not news to the owner.
      const arrival =
        viewer === "OWNER" ||
        deck?.viewer === "OWNER" ||
        room?.viewer === "OWNER"
          ? null
          : {
              deckVersion:
                deck === null ? null : (deck.deck?.versionNumber ?? 0),
              openDocuments:
                room === null
                  ? null
                  : room.documents.filter(
                      (document) => document.access === "OPEN",
                    ).length,
            };

      void reply.header("Cache-Control", "no-store");
      return CompanyProfileViewerDtoSchema.parse({
        companyId,
        viewer,
        interest: interest?.interest ?? null,
        relationship,
        connected,
        met:
          relationship?.milestones.some(
            (milestone) => milestone.state === "MEETING_HELD",
          ) ?? false,
        questionsRoute: companyQuestionsRouteOf(relationship),
        diligence: inDiligence
          ? { titles: (area?.shares ?? []).map((share) => share.title) }
          : null,
        meetings: meetings?.items ?? null,
        sectorLabels: sectors ?? [],
        arrival,
        unavailable: [...unavailable],
      });
    },
  );
}
