import type {
  DiscoveryCompanySlateDto,
  HomeBriefingFacts,
  HomeRelationshipFact,
  IncomingInterestListDto,
  MarketplaceReadinessAssessment,
  OnboardingNudgeView,
  QPendingApprovalList,
  QRehearsalPartnersDto,
  RelationshipBriefList,
  RelationshipListDto,
} from "@capital-q/contracts";

import type { ArrivalOwnContext } from "./own-context.js";

/**
 * Q's briefing facts on Home (R35; moved from the web, page loaders item
 * 1), read by the caller under the person's own token through the
 * ordinary APIs, each of which authorises the read again. Nothing here is
 * authority, and nothing here is wording: the facts are codes, ids and
 * what a read returned verbatim; each client says them in its own words.
 *
 * The Context Firewall at this layer is which reads run for whom: an
 * investor's facts are built only from the investor's own reads (their
 * relationships, their slate, their approvals) and never call a company's
 * inbox, readiness or anything else founder-private, so no founder-private
 * fact can reach them whatever a response carried. Each response is then
 * narrowed to the named fields of the contract.
 *
 * Every read is bounded and optional: a read that fails or is slow is
 * absent, and absent says nothing.
 */

export type HomeBriefingReads = {
  readonly pendingApprovals: () => Promise<QPendingApprovalList>;
  readonly investorRelationships: () => Promise<RelationshipListDto>;
  readonly companyRelationships: (
    companyId: string,
  ) => Promise<RelationshipListDto>;
  /** R1: the briefs of the relationships the briefing would speak of. */
  readonly relationshipBriefs?:
    | ((query: {
        readonly companyId?: string | undefined;
        readonly relationshipIds: readonly string[];
      }) => Promise<RelationshipBriefList>)
    | undefined;
  readonly incomingInterest: (
    companyId: string,
  ) => Promise<IncomingInterestListDto>;
  readonly readiness: (
    companyId: string,
  ) => Promise<MarketplaceReadinessAssessment>;
  readonly companySlate: () => Promise<DiscoveryCompanySlateDto>;
  /** Today's setup reminder, if the server's policy gives one (read only). */
  readonly setupNudge: () => Promise<OnboardingNudgeView | null>;
  /** The journey this person started and has not finished. */
  readonly unfinishedSetup?:
    (() => Promise<"founder" | "investor" | null>) | undefined;
  /** REHEARSE: their own upcoming calls, with whom (Q API). */
  readonly rehearsalPartners?:
    (() => Promise<QRehearsalPartnersDto>) | undefined;
};

/** Past this, a read is treated as unanswered rather than waited for. */
export const HOME_READ_BUDGET_MS = 1500;
/** What counts as news: a week, so a weekly visitor misses nothing. */
const NEWS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The slate's own budget (investor lane 2026-10-30: a cold slate read took
 * longer than the general budget, so the briefing said nothing about
 * pitches until it was warm). The briefing is never awaited by Home's
 * page, so waiting longer for it holds nothing up.
 */
export const HOME_SLATE_BUDGET_MS = 6000;

/** A read within its budget; undefined when it failed or ran past it. */
export async function withinBudget<T>(
  read: () => Promise<T>,
  budgetMs: number = HOME_READ_BUDGET_MS,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), budgetMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(read), late]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function approvalFacts(list: QPendingApprovalList | undefined) {
  return list?.items.map((item) => ({
    approvalId: item.approvalId,
    summary: item.summary,
    conversationId: item.conversationId,
  }));
}

function setupNudgeFact(nudge: OnboardingNudgeView | null | undefined) {
  return nudge === null || nudge === undefined
    ? undefined
    : {
        journeyType: nudge.journeyType,
        doneCount: nudge.doneCount,
        requiredCount: nudge.requiredCount,
        minutesLeft: nudge.minutesLeft,
        day: nudge.day,
      };
}

function relationshipFacts(
  list: RelationshipListDto | undefined,
): readonly HomeRelationshipFact[] | undefined {
  return list?.items.map((item) => ({
    relationshipId: item.relationshipId,
    counterpart: {
      kind: item.counterpart.kind,
      id: item.counterpart.id,
      name: item.counterpart.name,
    },
    state: item.state,
    stateSince: item.stateSince,
  }));
}

/**
 * The calls behind each newly connected relationship, from the briefs in
 * one call (R1). A brief whose calls were unread says so; a read that
 * failed leaves the facts as they were (nothing claimed about calls).
 */
async function withCalls(
  facts: readonly HomeRelationshipFact[] | undefined,
  reads: HomeBriefingReads,
  since: string,
  companyId: string | undefined,
): Promise<readonly HomeRelationshipFact[] | undefined> {
  const read = reads.relationshipBriefs;
  if (facts === undefined || read === undefined) return facts;
  const ids = facts
    .filter(
      (fact) =>
        fact.state === "CONNECTED" &&
        Date.parse(fact.stateSince) >= Date.parse(since),
    )
    .map((fact) => fact.relationshipId);
  if (ids.length === 0) return facts;
  const briefs = await withinBudget(() =>
    read({ companyId, relationshipIds: ids }),
  );
  if (briefs === undefined) return facts;
  const byId = new Map(briefs.items.map((b) => [b.relationshipId, b]));
  return facts.map((fact) => {
    const brief = byId.get(fact.relationshipId);
    if (brief === undefined) return fact;
    return {
      ...fact,
      calls:
        brief.meetings.status === "OK"
          ? {
              status: "OK" as const,
              nextAt: brief.meetings.nextScheduled?.startsAt ?? null,
            }
          : { status: "UNAVAILABLE" as const },
    };
  });
}

function readinessGaps(assessment: MarketplaceReadinessAssessment | undefined) {
  // Not assessed yet says nothing either way.
  if (assessment === undefined || assessment.state === "not_assessed") {
    return undefined;
  }
  return assessment.requirements
    .filter((result) => result.outcome === "OUTSTANDING")
    .map((result) => ({
      requirement: result.requirement,
      description: result.description,
    }));
}

/** REHEARSE: their own calls in the next week, soonest first. */
async function partnersWithin(reads: HomeBriefingReads, now: Date) {
  const read = reads.rehearsalPartners;
  if (read === undefined) return undefined;
  const partners = await withinBudget(read);
  if (partners === undefined) return undefined;
  const until = now.getTime() + NEWS_WINDOW_MS;
  return partners.upcoming
    .filter((call) => {
      const at = Date.parse(call.startsAt);
      return at > now.getTime() && at <= until;
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((call) => ({
      meetingId: call.meetingId,
      counterpartName: call.counterpart.name,
      startsAt: call.startsAt,
    }));
}

/** The briefing's facts for this person's side; null with no side. */
export async function readHomeBriefingFacts(
  context: ArrivalOwnContext,
  reads: HomeBriefingReads,
  now: Date,
): Promise<HomeBriefingFacts | null> {
  const since = new Date(now.getTime() - NEWS_WINDOW_MS).toISOString();
  switch (context.kind) {
    case "FOUNDER": {
      const { companyId } = context;
      const [
        approvals,
        relationships,
        interest,
        readiness,
        nudge,
        partners,
        unfinished,
      ] = await Promise.all([
        withinBudget(reads.pendingApprovals),
        withinBudget(() => reads.companyRelationships(companyId)),
        withinBudget(() => reads.incomingInterest(companyId)),
        withinBudget(() => reads.readiness(companyId)),
        withinBudget(reads.setupNudge),
        partnersWithin(reads, now),
        reads.unfinishedSetup === undefined
          ? Promise.resolve(undefined)
          : withinBudget(reads.unfinishedSetup),
      ]);
      return {
        role: "FOUNDER",
        since,
        approvals: approvalFacts(approvals),
        relationships: await withCalls(
          relationshipFacts(relationships),
          reads,
          since,
          companyId,
        ),
        interest: interest?.items
          .filter((item) => item.response === "PENDING")
          .map((item) => ({
            interestId: item.interestId,
            investorName: item.investorName,
          })),
        readinessGaps: readinessGaps(readiness),
        setupNudge: setupNudgeFact(nudge),
        setupOpen: unfinished === "founder",
        upcomingCalls: partners,
      };
    }
    case "INVESTOR": {
      const [approvals, relationships, slate, nudge, partners] =
        await Promise.all([
          withinBudget(reads.pendingApprovals),
          withinBudget(reads.investorRelationships),
          withinBudget(reads.companySlate, HOME_SLATE_BUDGET_MS),
          withinBudget(reads.setupNudge),
          partnersWithin(reads, now),
        ]);
      return {
        role: "INVESTOR",
        since,
        approvals: approvalFacts(approvals),
        relationships: await withCalls(
          relationshipFacts(relationships),
          reads,
          since,
          undefined,
        ),
        pitches: slate?.items
          .filter((item) => item.pitch !== null)
          .map((item) => ({
            companyId: item.companyId,
            name: item.canonicalName,
            outsideRegions: item.reasonCodes.includes("GEOGRAPHY_MISMATCH"),
          })),
        // None in their declared regions: the slate shows others, and the
        // clients say so rather than "match your mandate".
        pitchesOutsideRegions:
          slate?.notes.includes("NONE_IN_DECLARED_GEOGRAPHY") === true,
        mandate:
          slate === undefined
            ? undefined
            : slate.notes.includes("NO_ACTIVE_MANDATE")
              ? "NOT_ACTIVE"
              : slate.notes.includes("MANDATE_HAS_NO_PREFERENCES")
                ? "NO_PREFERENCES"
                : "ACTIVE",
        setupNudge: setupNudgeFact(nudge),
        upcomingCalls: partners,
      };
    }
    case "NONE":
      return null;
  }
}
