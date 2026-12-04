import "server-only";

import {
  getCapitalLedger,
  getChatUnread,
  getMyCommitments,
  listCompanyRelationships,
  listInvestorRelationships,
  listRelationshipBriefs,
  listRelationshipDigests,
} from "@capital-q/api-client";
import type {
  RelationshipBrief,
  RelationshipDigestDto,
  RelationshipSummaryDto,
  ReminderDto,
} from "@capital-q/contracts";
import { stepDigest } from "@capital-q/network/digests";

import { countryLabel, stageLabel } from "@/features/company/declared-labels";
import { investorTypeLabel } from "@/features/investors/investor-labels";

import { apiSession, type OwnContext } from "@/features/q/context";

import {
  commitmentFacts,
  lastActivityAt,
  listOrder,
  nextStepFor,
  pageAfter,
  rowFacts,
  type CommitmentFact,
  type NextStep,
} from "./relationships-view";
import { relationshipHref } from "./relationship-words";

/**
 * The side's own relationships (CQ-WEB-030), or undefined when they
 * couldn't be read. A person with neither a company nor an investor
 * organisation has none. Each row is the API's answer from the per-party
 * projection over relationship events: state and "since" are read, never
 * recomputed here, and the API decides which relationships this person
 * may see.
 */
export async function ownRelationships(
  context: OwnContext,
): Promise<readonly RelationshipSummaryDto[] | undefined> {
  if (context.kind !== "FOUNDER" && context.kind !== "INVESTOR") return [];
  const session = await apiSession();
  if (session === null) return undefined;
  try {
    const list =
      context.kind === "FOUNDER"
        ? await listCompanyRelationships(session, context.companyId)
        : await listInvestorRelationships(session);
    return list.items;
  } catch {
    return undefined;
  }
}

/**
 * What a relationship card shows beside the state (founder design
 * 2026-09-28, Relationships list): who the counterpart is, the last
 * message, the next call, the next reminder. Every part is read as the
 * person through the same endpoints the relationship page uses; a part
 * that can't be read is null and its tile falls back to the action that
 * would create it, never to a made-up value.
 */
export type RelationshipDigest = {
  /** A short-lived signed photo URL, when the counterpart has one. */
  readonly photoUrl: string | null;
  readonly about: string | null;
  readonly chips: readonly string[];
  readonly websiteUrl: string | null;
  /** Null: the chat could not be read (unknown, never "no messages"). */
  readonly messages: {
    readonly count: number;
    /** The thread holds more than the one page read. */
    readonly more: boolean;
    readonly last: {
      readonly text: string;
      readonly mine: boolean;
      readonly senderName: string;
      readonly sentAt: string;
    } | null;
  } | null;
  readonly nextCall: { readonly startsAt: string } | null;
  /**
   * Whether the calls were read. False: nextCall is unknown, so the card
   * must not offer "Book a call" as if none were booked.
   */
  readonly callsRead?: boolean | undefined;
  readonly nextReminder: {
    readonly title: string;
    readonly dueAt: string;
  } | null;
  /** A reminder on it has come due and not been dismissed. */
  readonly followUpDue: boolean;
  /**
   * In diligence (2026-10-04): what waits on this side. The founder's open
   * requests; the investor's shares nobody on their side has opened yet.
   */
  readonly diligence?: {
    readonly openRequests: number;
    readonly firstOpenTitle: string | null;
    readonly unopenedShares: number;
  } | null;
};

/** Cards read in full; beyond this the list still shows state and dates. */
const DIGEST_LIMIT = 20;

/** A digest's counterpart in this page's words (stage, country, type). */
function cardOf(digest: RelationshipDigestDto): RelationshipDigest {
  const counterpart = digest.counterpart;
  const chips =
    counterpart === null
      ? []
      : counterpart.kind === "COMPANY"
        ? [
            stageLabel(counterpart.stageCode),
            countryLabel(counterpart.countryCode),
          ]
        : [
            counterpart.investorType === null
              ? null
              : investorTypeLabel(counterpart.investorType),
            countryLabel(counterpart.countryCode),
          ];
  return {
    photoUrl: counterpart?.kind === "INVESTOR" ? counterpart.photoUrl : null,
    about: counterpart?.about ?? null,
    chips: chips.filter((chip): chip is string => chip !== null),
    websiteUrl: counterpart?.websiteUrl ?? null,
    messages: digest.messages,
    nextCall: digest.nextCall,
    callsRead: digest.callsRead,
    nextReminder: digest.nextReminder,
    followUpDue: digest.followUpDue,
    diligence: digest.diligence,
  };
}

/**
 * The cards' facts for rows of the person's own list, by id, composed by
 * the Network context behind api's `GET /v1/network/relationship-digests`
 * (mobile 2026-12-04, the same read a phone makes): the briefs in one
 * batched read, the reminders in one, and each counterpart's network
 * profile, all as the person. The ids are input, never proof: the API
 * answers only rows of their own list. A part that can't be read is null
 * there. Undefined: the read failed as a whole (or they are signed out).
 */
export async function digestsByIds(
  context: OwnContext,
  relationshipIds: readonly string[],
): Promise<Readonly<Record<string, RelationshipDigest>> | undefined> {
  if (context.kind !== "FOUNDER" && context.kind !== "INVESTOR") return {};
  const session = await apiSession();
  if (session === null) return undefined;
  if (relationshipIds.length === 0) return {};
  try {
    const list = await listRelationshipDigests(session, {
      companyId: context.kind === "FOUNDER" ? context.companyId : undefined,
      relationshipIds: relationshipIds.slice(0, DIGEST_LIMIT),
    });
    return Object.fromEntries(
      list.items.map((digest) => [digest.relationshipId, cardOf(digest)]),
    );
  } catch {
    return undefined;
  }
}

/**
 * The cards' facts for one page; a read that fails as a whole leaves the
 * cards with their state and dates only.
 */
export async function relationshipDigests(
  context: OwnContext,
  items: readonly RelationshipSummaryDto[],
): Promise<Readonly<Record<string, RelationshipDigest>>> {
  return (
    (await digestsByIds(
      context,
      items.map((item) => item.relationshipId),
    )) ?? {}
  );
}

/**
 * The commitments waiting on this side, by relationship id, from the same
 * Capital read its "Needs you" lists. Unreadable: none known (empty).
 */
export async function ownCommitmentFacts(
  context: OwnContext,
): Promise<Readonly<Record<string, CommitmentFact>>> {
  if (context.kind !== "FOUNDER" && context.kind !== "INVESTOR") return {};
  const session = await apiSession();
  if (session === null) return {};
  try {
    const book =
      context.kind === "FOUNDER"
        ? await getCapitalLedger(session, context.companyId)
        : await getMyCommitments(session);
    return commitmentFacts(book.commitments);
  } catch {
    return {};
  }
}

/** R34: unread chat per relationship; an unreadable count is none. */
export async function unreadByRelationship(): Promise<
  ReadonlyMap<string, number>
> {
  const session = await apiSession();
  if (session === null) return new Map();
  try {
    const { items } = await getChatUnread(session);
    return new Map(items.map((item) => [item.relationshipId, item.unread]));
  } catch {
    return new Map();
  }
}

/**
 * Every relationship's own next step, decided exactly as the Pipeline
 * list decides it (same facts, same first page read in full, same
 * nextStepFor), so the Overview's "Needs you" and Pipeline's filter can
 * never disagree. One batched brief read; no per-row profile reads.
 */
export async function relationshipSteps(
  context: OwnContext,
  items: readonly RelationshipSummaryDto[],
  reminders: readonly ReminderDto[],
  now: number,
): Promise<
  readonly {
    readonly item: RelationshipSummaryDto;
    readonly step: NextStep;
    readonly at: string;
  }[]
> {
  if (context.kind !== "FOUNDER" && context.kind !== "INVESTOR") return [];
  const side = context.kind === "FOUNDER" ? "COMPANY" : "INVESTOR";
  const session = await apiSession();
  if (session === null || items.length === 0) return [];
  const page = pageAfter(items.toSorted(listOrder), null).items.slice(
    0,
    DIGEST_LIMIT,
  );
  const [briefs, unread, commitments] = await Promise.all([
    listRelationshipBriefs(session, {
      companyId: context.kind === "FOUNDER" ? context.companyId : undefined,
      relationshipIds: page.map((item) => item.relationshipId),
    })
      .then(
        (list) =>
          new Map(list.items.map((brief) => [brief.relationshipId, brief])),
      )
      .catch(() => new Map<string, RelationshipBrief>()),
    unreadByRelationship(),
    ownCommitmentFacts(context),
  ]);
  const read = new Set(page.map((item) => item.relationshipId));
  return items.map((item) => {
    const facts = rowFacts(
      read.has(item.relationshipId)
        ? stepDigest(item, briefs.get(item.relationshipId), reminders, now)
        : undefined,
      unread.get(item.relationshipId) ?? 0,
      commitments[item.relationshipId],
    );
    return {
      item,
      step: nextStepFor(item, facts, side, now, relationshipHref(item)),
      at: lastActivityAt(item, facts),
    };
  });
}
