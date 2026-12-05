import {
  CapitalLedgerDtoSchema,
  CHAT_UNREAD_PATH,
  ChatUnreadDtoSchema,
  companyCapitalLedgerPath,
  MyCommitmentsDtoSchema,
  NETWORK_COMPANY_RELATIONSHIPS_PATH,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_MY_COMMITMENTS_PATH,
  NETWORK_RELATIONSHIP_BRIEFS_PATH,
  RelationshipBriefListSchema,
  RelationshipListDtoSchema,
  REMINDERS_PATH,
  ReminderListSchema,
} from "@capital-q/contracts";
import type { NeedsYouReads } from "@capital-q/network/needs-you";
import { commitmentFacts } from "@capital-q/network/steps";

import { segment, type OwnRead } from "./own-reads.js";

/**
 * The reads a relationship's next step is decided from (the digests and
 * Needs you routes share them): the person's own list, the batched briefs,
 * reminders, unread chat and the commitments waiting on their side. Each
 * is this app's own route, read in process as the caller, so every owner's
 * authorization runs exactly as for a direct call.
 */
export function relationshipStepReads(
  read: OwnRead,
  companyId: string | undefined,
): Pick<
  NeedsYouReads,
  "ownRelationships" | "briefs" | "reminders" | "unread" | "commitments"
> {
  return {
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
    unread: async () =>
      new Map(
        (await read(CHAT_UNREAD_PATH, ChatUnreadDtoSchema)).items.map(
          (item) => [item.relationshipId, item.unread],
        ),
      ),
    commitments: async () =>
      commitmentFacts(
        companyId === undefined
          ? (await read(NETWORK_MY_COMMITMENTS_PATH, MyCommitmentsDtoSchema))
              .commitments
          : (
              await read(
                companyCapitalLedgerPath(companyId),
                CapitalLedgerDtoSchema,
              )
            ).commitments,
      ),
  };
}
