import {
  RELATIONSHIP_DIGESTS_MAX,
  type RelationshipBrief,
  type RelationshipDigestCounterpart,
  type RelationshipDigestDto,
  type RelationshipSummaryDto,
  type ReminderDto,
} from "@capital-q/contracts";

import { nextStepOf, rowFacts, type CommitmentFact } from "../steps/index.js";

/**
 * Relationship digests (moved from the web's relationship-data.ts,
 * 2026-12-04, so a phone and the web read one composition): what a
 * Relationships list card shows beside the state. Every part is read as
 * the asking person through the reads that own it (the person's own list,
 * the batched Relationship Brief, their reminders, the counterpart's
 * network profile); a part that cannot be read is null, never a made-up
 * value. State and "since" stay on the list row: they are the projector's,
 * and nothing here recomputes them.
 *
 * Pure: types from the contracts only, so the web's own list helpers can
 * share the same rule (`stepDigest`) without a second copy.
 */

export type RelationshipStepDigest = Omit<
  RelationshipDigestDto,
  "relationshipId" | "counterpart" | "nextStep"
>;

/**
 * A card's facts from its Relationship Brief (R1): the same read Q answers
 * from. An UNAVAILABLE source is null here (unknown), never an empty one.
 */
export function digestFacts(
  brief: RelationshipBrief | undefined,
  inDiligence: boolean,
): Pick<
  RelationshipStepDigest,
  "messages" | "nextCall" | "callsRead" | "diligence"
> {
  if (brief === undefined) {
    return {
      messages: null,
      nextCall: null,
      callsRead: false,
      diligence: null,
    };
  }
  const latest = brief.messages.latest;
  const last = latest.status === "OK" ? latest.message : null;
  const meetings = brief.meetings;
  const obligations = brief.obligations;
  const documents = brief.documents;
  return {
    messages:
      latest.status !== "OK"
        ? null
        : {
            count: brief.messages.count,
            more: false,
            last:
              last === null
                ? null
                : {
                    text: last.preview ?? "",
                    mine: last.from === "YOU",
                    senderName: last.senderName,
                    sentAt: last.sentAt,
                  },
          },
    nextCall:
      meetings.status === "OK" && meetings.nextScheduled !== null
        ? { startsAt: meetings.nextScheduled.startsAt }
        : null,
    callsRead: meetings.status === "OK",
    diligence:
      !inDiligence || obligations.status !== "OK" || documents.status !== "OK"
        ? null
        : {
            openRequests: obligations.openRequests.length,
            firstOpenTitle: obligations.openRequests[0]?.title ?? null,
            unopenedShares: documents.items.filter(
              (d) => d.openedByYourSide === false,
            ).length,
          },
  };
}

/** What decides a row's next step: its brief and its reminders. */
export function stepDigest(
  item: Pick<RelationshipSummaryDto, "relationshipId" | "state">,
  brief: RelationshipBrief | undefined,
  reminders: readonly ReminderDto[],
  now: number,
): RelationshipStepDigest {
  const own = reminders.filter(
    (reminder) => reminder.relationshipId === item.relationshipId,
  );
  const pending = own
    .filter((reminder) => reminder.status === "PENDING")
    .toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  return {
    ...digestFacts(brief, item.state === "IN_DILIGENCE"),
    nextReminder:
      pending[0] === undefined
        ? null
        : { title: pending[0].title, dueAt: pending[0].dueAt },
    followUpDue: own.some(
      (reminder) =>
        reminder.status === "DELIVERED" ||
        (reminder.status === "PENDING" && Date.parse(reminder.dueAt) <= now),
    ),
  };
}

/** The counterpart reads, as the network shows them to this side. */
export type CompanyPreviewRead = {
  readonly shortDescription: string | null;
  readonly websiteUrl: string | null;
  readonly currentStageCode: string | null;
  readonly headquartersCountry: string | null;
};
export type DiscoveredInvestorRead = {
  readonly photoUrl?: string | null | undefined;
  readonly publicDescription: string | null;
  readonly websiteUrl: string | null;
  readonly investorType: string;
  readonly hqCountry: string | null;
};

/**
 * Each read, as the asking person (their own token or actor): the caller
 * decides how; each owner's authorization is applied there, never here.
 */
export type RelationshipDigestReads = {
  /** The person's own list (the per-party projection). */
  readonly ownRelationships: () => Promise<readonly RelationshipSummaryDto[]>;
  readonly briefs: (
    relationshipIds: readonly string[],
  ) => Promise<readonly RelationshipBrief[]>;
  readonly reminders: () => Promise<readonly ReminderDto[]>;
  readonly companyPreview: (companyId: string) => Promise<CompanyPreviewRead>;
  /**
   * Through Discover, so a founder sees exactly what Discover would show
   * them of this investor, and nothing when it would show nothing.
   */
  readonly discoveredInvestor: (
    investorOrganisationId: string,
  ) => Promise<DiscoveredInvestorRead>;
  /** Unread chat by relationship id (for the next step). */
  readonly unread: () => Promise<ReadonlyMap<string, number>>;
  /** The commitments waiting on this side, by relationship id. */
  readonly commitments: () => Promise<Readonly<Record<string, CommitmentFact>>>;
};

async function counterpartOf(
  reads: RelationshipDigestReads,
  side: "COMPANY" | "INVESTOR",
  item: RelationshipSummaryDto,
): Promise<RelationshipDigestCounterpart | null> {
  if (item.counterpart.kind === "COMPANY") {
    const company = await reads.companyPreview(item.counterpart.id);
    return {
      kind: "COMPANY",
      about: company.shortDescription,
      websiteUrl: company.websiteUrl,
      stageCode: company.currentStageCode,
      countryCode: company.headquartersCountry,
    };
  }
  // Only a company's side reads an investor through Discover.
  if (side !== "COMPANY") return null;
  const investor = await reads.discoveredInvestor(item.counterpart.id);
  return {
    kind: "INVESTOR",
    photoUrl: investor.photoUrl ?? null,
    about: investor.publicDescription,
    websiteUrl: investor.websiteUrl,
    investorType: investor.investorType,
    countryCode: investor.hqCountry,
  };
}

/**
 * The cards for the named rows of the person's own list. The ids are
 * input, never proof: only rows of their own list are read, in their list's
 * order, at most RELATIONSHIP_DIGESTS_MAX. The briefs in ONE call (R1
 * batching), the reminders in one, and each counterpart's network profile;
 * a source that fails is unknown for its part, not the whole card. The
 * own list failing is the caller's failure (nothing to read against).
 */
export async function readRelationshipDigests(
  reads: RelationshipDigestReads,
  input: {
    readonly side: "COMPANY" | "INVESTOR";
    readonly relationshipIds: readonly string[];
    readonly now: number;
  },
): Promise<readonly RelationshipDigestDto[]> {
  const items = await reads.ownRelationships();
  const wanted = new Set(input.relationshipIds);
  const page = items
    .filter((item) => wanted.has(item.relationshipId))
    .slice(0, RELATIONSHIP_DIGESTS_MAX);
  if (page.length === 0) return [];
  const [briefs, reminders, counterparts, unread, commitments] =
    await Promise.all([
      reads
        .briefs(page.map((item) => item.relationshipId))
        .then(
          (list) => new Map(list.map((brief) => [brief.relationshipId, brief])),
        )
        .catch(() => new Map<string, RelationshipBrief>()),
      reads.reminders().catch(() => [] as readonly ReminderDto[]),
      Promise.all(
        page.map((item) =>
          counterpartOf(reads, input.side, item).catch(() => null),
        ),
      ),
      reads.unread().catch(() => new Map<string, number>()),
      reads
        .commitments()
        .catch((): Readonly<Record<string, CommitmentFact>> => ({})),
    ]);
  return page.map((item, at) => {
    const digest = stepDigest(
      item,
      briefs.get(item.relationshipId),
      reminders,
      input.now,
    );
    return {
      relationshipId: item.relationshipId,
      counterpart: counterparts[at] ?? null,
      ...digest,
      // The row's one next step, decided as the list decides it.
      nextStep: nextStepOf(
        item,
        rowFacts(
          digest,
          unread.get(item.relationshipId) ?? 0,
          commitments[item.relationshipId],
        ),
        input.side,
        input.now,
      ),
    };
  });
}
