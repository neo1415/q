/**
 * Q's briefing when somebody opens Home (R35): a short line and a few
 * cards about what changed or waits on them, composed here from facts the
 * server read under their own session.
 *
 * Pure and deterministic: no model says what happened. Every card is a
 * fact from an authorised read and links to the real page for it. A read
 * that failed is absent, and absent says nothing -- it is never "none".
 * Nothing to say is no briefing at all, not a filler line.
 *
 * The fact types are deliberately narrow: the resolver copies only the
 * fields named here out of each response, so nothing else a response
 * carries can reach the briefing, and each role's facts come only from
 * reads that role is authorised for (q-core `readHomeBriefingFacts`).
 */

import type { RelationshipStateV2 } from "@capital-q/contracts";

/** An approval Q prepared that waits on this person. */
export type ApprovalFact = {
  readonly approvalId: string;
  readonly summary: string;
  /** Where it was asked; the card opens that conversation. */
  readonly conversationId: string | null;
};

/** One of their side's relationships, as the projection reads it. */
export type RelationshipFact = {
  readonly relationshipId: string;
  readonly counterpartName: string;
  readonly href: string;
  readonly state: RelationshipStateV2;
  readonly stateSince: string;
  /** For a company, the counterpart's id, so a slate company can be matched. */
  readonly counterpartId: string;
  /**
   * From the Relationship Brief (R1), when it was read: the next booked
   * call, or that the calls could not be read. Absent: not read, and the
   * line then claims nothing about calls.
   */
  readonly calls?:
    | { readonly status: "OK"; readonly nextAt: string | null }
    | { readonly status: "UNAVAILABLE" }
    | undefined;
};

/** Founder only: an investor's interest in their company, unanswered. */
export type InterestFact = {
  readonly interestId: string;
  readonly investorName: string;
};

/** Founder only: a readiness requirement still outstanding. */
export type ReadinessGapFact = {
  readonly requirement: string;
  readonly description: string;
  readonly href: string;
};

/** Investor only: a company on their slate that has a pitch. */
export type PitchFact = {
  readonly companyId: string;
  readonly name: string;
  /**
   * The slate's own reason: its location is known and outside the
   * geography the investor declared. Absent or false: not known to be.
   */
  readonly outsideRegions?: boolean | undefined;
};

/**
 * Their setup, part-way (founder directive 2026-09-27): given only on the
 * days the server's reminder policy says so, never composed from a guess.
 */
export type SetupNudgeFact = {
  readonly journeyType: "founder" | "investor";
  readonly doneCount: number;
  readonly requiredCount: number;
  readonly minutesLeft: number;
  /** The day it was given for; one card per day, recognisably. */
  readonly day: string;
};

/**
 * REHEARSE: one of their own booked calls in the coming week, with the
 * person they are meeting, so Q can suggest rehearsing it first.
 */
export type UpcomingCallFact = {
  readonly meetingId: string;
  readonly counterpartName: string;
  readonly startsAt: string;
};

export type FounderBriefingFacts = {
  readonly role: "FOUNDER";
  /** Changes since this instant are news. */
  readonly since: string;
  readonly approvals?: readonly ApprovalFact[] | undefined;
  readonly relationships?: readonly RelationshipFact[] | undefined;
  readonly interest?: readonly InterestFact[] | undefined;
  readonly readinessGaps?: readonly ReadinessGapFact[] | undefined;
  readonly setupNudge?: SetupNudgeFact | undefined;
  /** Their founder setup is started and not finished (from the session). */
  readonly setupOpen?: boolean | undefined;
  readonly upcomingCalls?: readonly UpcomingCallFact[] | undefined;
};

export type InvestorBriefingFacts = {
  readonly role: "INVESTOR";
  readonly since: string;
  readonly approvals?: readonly ApprovalFact[] | undefined;
  readonly relationships?: readonly RelationshipFact[] | undefined;
  /** Companies ranked against their mandate that have a pitch. */
  readonly pitches?: readonly PitchFact[] | undefined;
  /** The slate found none in their declared regions; these are outside. */
  readonly pitchesOutsideRegions?: boolean | undefined;
  /** What the slate says about their mandate, when it says anything. */
  readonly mandate?: "ACTIVE" | "NOT_ACTIVE" | "NO_PREFERENCES" | undefined;
  readonly setupNudge?: SetupNudgeFact | undefined;
  readonly upcomingCalls?: readonly UpcomingCallFact[] | undefined;
};

export type BriefingFacts = FounderBriefingFacts | InvestorBriefingFacts;

export type BriefingItem = {
  /** Stable per fact, so a card already briefed today can be recognised. */
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly href: string;
  /**
   * The setup reminder's card also offers "Later", which puts reminders
   * off for a few days (the server's policy says how many).
   */
  readonly later?: true | undefined;
  /** A visible call to action on the card, when the title alone does not say where it leads. */
  readonly cta?: string | undefined;
  /**
   * What keeps investors from finding them (the marketplace readiness the
   * answer to "what should I do next?" leads with), shown on the Q page as
   * it opens (owner 2026-10-30, MVP item 7).
   */
  readonly discovery?: true | undefined;
};

export type Briefing = {
  /** One short line above the cards. */
  readonly line: string;
  /** What Q says when voice is on: the line and the first few titles. */
  readonly spoken: string;
  readonly items: readonly BriefingItem[];
};

/** A briefing, not a feed. */
export const MAX_BRIEFING_ITEMS = 5;
const MAX_RELATIONSHIP_ITEMS = 3;
const SPOKEN_ITEMS = 3;

function names(list: readonly string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  if (list.length === 2) return `${list[0] ?? ""} and ${list[1] ?? ""}`;
  return `${list[0] ?? ""}, ${list[1] ?? ""} and ${String(list.length - 2)} more`;
}

function conversationHref(conversationId: string): string {
  return `/home?c=${encodeURIComponent(conversationId)}`;
}

function approvalItems(approvals: readonly ApprovalFact[] | undefined) {
  const open = (approvals ?? []).filter((a) => a.conversationId !== null);
  const first = open[0];
  if (first === undefined || first.conversationId === null) return [];
  return [
    {
      id: `approval:${first.approvalId}`,
      title:
        open.length === 1
          ? "Waiting for your approval"
          : `${String(open.length)} things wait for your approval`,
      description: first.summary,
      href: conversationHref(first.conversationId),
    },
  ];
}

function isNews(fact: RelationshipFact, since: string): boolean {
  const at = Date.parse(fact.stateSince);
  const from = Date.parse(since);
  return !Number.isNaN(at) && !Number.isNaN(from) && at >= from;
}

const callDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** Never "book a first meeting" over a call that is booked or unknown (R1). */
function connectedLine(fact: RelationshipFact): string {
  const calls = fact.calls;
  if (calls?.status === "UNAVAILABLE") {
    return "Your calls couldn't be read just now.";
  }
  if (calls?.status === "OK" && calls.nextAt !== null) {
    return `Your call is booked for ${callDay.format(new Date(calls.nextAt))} UTC.`;
  }
  return "A first meeting is the natural next step.";
}

function relationshipItems(facts: BriefingFacts): BriefingItem[] {
  const recent = (facts.relationships ?? [])
    .filter((fact) => isNews(fact, facts.since))
    .sort((a, b) => Date.parse(b.stateSince) - Date.parse(a.stateSince));
  const items: BriefingItem[] = [];
  for (const fact of recent) {
    const id = `relationship:${fact.relationshipId}:${fact.state}`;
    if (fact.state === "CONNECTED") {
      items.push({
        id,
        title: `You're connected with ${fact.counterpartName}`,
        description: connectedLine(fact),
        href: fact.href,
      });
    } else if (fact.state === "PASSED" && facts.role === "FOUNDER") {
      // Only news to the founder: the investor made that decision. The
      // reason is on the relationship page, only if they shared it.
      items.push({
        id,
        title: `${fact.counterpartName} has decided not to proceed for now`,
        description: "Your conversation stays where it is.",
        href: fact.href,
      });
    } else if (fact.state === "DECLINED" && facts.role === "INVESTOR") {
      // Only news to the investor: the founder made that decision.
      items.push({
        id,
        title: `${fact.counterpartName} didn't take it forward`,
        description: "Nothing is needed from you.",
        href: fact.href,
      });
    } else if (
      fact.state === "INTEREST_EXPRESSED" &&
      facts.role === "FOUNDER" &&
      facts.interest === undefined
    ) {
      // The interest inbox did not answer; the relationship says as much.
      items.push({
        id,
        title: `${fact.counterpartName} expressed interest`,
        description: "Accept to connect, or decline.",
        href: fact.href,
      });
    }
  }
  return items.slice(0, MAX_RELATIONSHIP_ITEMS);
}

function interestItems(interest: readonly InterestFact[] | undefined) {
  const waiting = interest ?? [];
  const first = waiting[0];
  if (first === undefined) return [];
  return [
    {
      id: `interest:${waiting.map((i) => i.interestId).join(",")}`,
      title:
        waiting.length === 1
          ? `${first.investorName} expressed interest`
          : `${String(waiting.length)} investors expressed interest`,
      description:
        waiting.length === 1
          ? "Accept to connect, or decline."
          : names(waiting.map((i) => i.investorName)),
      href: "/company/interest",
    },
  ];
}

/**
 * The way back into setup from Home (live typed run 2026-10-28, D6): "3
 * steps before investors can find you" showed, and nothing on the page
 * said how to continue; the person needed the URL. While the setup is
 * still open (the nudge says so), the card is the way back to Q; once it
 * is finished, it leads to the first outstanding requirement as before.
 */
export function readinessItems(
  gaps: readonly ReadinessGapFact[] | undefined,
  setupOpen: boolean,
): BriefingItem[] {
  const outstanding = gaps ?? [];
  const first = outstanding[0];
  if (first === undefined) {
    // Production re-test 2026-10-28: right after "I'll continue this later"
    // the readiness read had not answered within its budget, so no gaps
    // were known and Home showed no way back into setup (it appeared on the
    // next load). An open setup is its own reason for the card.
    return setupOpen
      ? [
          {
            id: "setup:open",
            title: "Your company setup is still open",
            description: "Q picks up where you left off.",
            href: "/onboarding/founder?from=home",
            cta: "Finish setup with Q",
            discovery: true,
          },
        ]
      : [];
  }
  return [
    {
      id: `readiness:${outstanding.map((g) => g.requirement).join(",")}`,
      title:
        outstanding.length === 1
          ? "One step before investors can find you"
          : `${String(outstanding.length)} steps before investors can find you`,
      description: first.description,
      href: setupOpen ? "/onboarding/founder?from=home" : first.href,
      cta: setupOpen ? "Finish setup with Q" : "Continue",
      discovery: true,
    },
  ];
}

/** Whether the setup is still open, as the server's nudge says. */
export function setupStillOpen(nudge: SetupNudgeFact | undefined): boolean {
  return nudge !== undefined && nudge.doneCount < nudge.requiredCount;
}

function pitchItems(facts: InvestorBriefingFacts): BriefingItem[] {
  // "Not yet acted on" needs the relationships read: without it, nothing
  // is claimed about which pitches are new to them.
  if (facts.relationships === undefined) return [];
  const touched = new Set(facts.relationships.map((r) => r.counterpartId));
  const fresh = (facts.pitches ?? []).filter((p) => !touched.has(p.companyId));
  const first = fresh[0];
  if (first === undefined) return [];
  // Live 2026-10-31 (Halvmåne Partners): "12 pitches that match your
  // mandate · Karoo Gridworks, Kivu Traceworks…", both outside their
  // declared regions. Only pitches not known to be outside are said to
  // be in them, and none is said to match the whole mandate.
  const outside = fresh.filter((p) => p.outsideRegions === true);
  const inside = fresh.filter((p) => p.outsideRegions !== true);
  const head = inside[0];
  if (
    facts.pitchesOutsideRegions !== true &&
    outside.length > 0 &&
    head !== undefined
  ) {
    return [
      {
        id: `pitches:${[...inside, ...outside].map((p) => p.companyId).join(",")}`,
        title:
          inside.length === 1
            ? `A pitch from ${head.name}, in your regions`
            : `${String(inside.length)} pitches in your regions`,
        // Live 2026-10-31 (Nordlicht): "10 more are outside your regions"
        // counted the first page of the slate read here, while the feed
        // held ~38. No count this read cannot stand behind.
        description: `${names(inside.map((p) => p.name))}. Pitches outside your regions follow in Discover.`,
        href: "/discover",
      },
    ];
  }
  return [
    {
      id: `pitches:${fresh.map((p) => p.companyId).join(",")}`,
      // Investor lane 2026-10-30: "12 pitches that match your mandate"
      // when none was in their regions. Outside their regions is said.
      title:
        facts.pitchesOutsideRegions === true
          ? fresh.length === 1
            ? `A pitch from ${first.name}, outside your regions`
            : `${String(fresh.length)} pitches outside your regions`
          : fresh.length === 1
            ? `A pitch from ${first.name}`
            : `${String(fresh.length)} pitches that match your mandate`,
      description:
        facts.pitchesOutsideRegions === true
          ? `None in your regions has a pitch yet; showing ${names(fresh.map((p) => p.name))}.`
          : fresh.length === 1
            ? "Matches your mandate. You haven't acted on it yet."
            : names(fresh.map((p) => p.name)),
      href: "/discover",
    },
  ];
}

function mandateItems(facts: InvestorBriefingFacts): BriefingItem[] {
  switch (facts.mandate) {
    case "NOT_ACTIVE":
      return [
        {
          id: "mandate:not-active",
          title: "Your mandate isn't active",
          description: "Companies are ranked against an active mandate.",
          href: "/profile",
        },
      ];
    case "NO_PREFERENCES":
      return [
        {
          id: "mandate:no-preferences",
          title: "Your mandate has no preferences yet",
          description: "Add stage, sector or geography to sharpen your feed.",
          href: "/profile",
        },
      ];
    case "ACTIVE":
    case undefined:
      return [];
  }
}

/**
 * One quiet card: how far along, how long the rest takes, and the way back
 * in. Never a list of what is missing, never urgent words.
 */
export function setupNudgeItems(
  nudge: SetupNudgeFact | undefined,
): BriefingItem[] {
  if (nudge === undefined || nudge.doneCount >= nudge.requiredCount) return [];
  const minutes =
    nudge.minutesLeft === 1
      ? "about a minute left"
      : `about ${String(nudge.minutesLeft)} minutes left`;
  return [
    {
      id: `setup-nudge:${nudge.day}`,
      title: `Setup: ${String(nudge.doneCount)} of ${String(nudge.requiredCount)} done — ${minutes}`,
      description:
        nudge.journeyType === "investor"
          ? "Finish your mandate when you're ready; your feed sharpens with it."
          : "Finish your company setup when you're ready; Q picks up where you left off.",
      href: `/onboarding/${nudge.journeyType}?from=home`,
      later: true,
    },
  ];
}

/**
 * The briefing, or null when there is nothing to say. What needs them
 * comes first, then what changed, then what is worth a look.
 */
const MAX_REHEARSAL_ITEMS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "within a day", "tomorrow", "in 3 days": no clock time a server could misplace. */
function whenWords(startsAt: string, since: string): string {
  const now = Date.parse(since) + 7 * DAY_MS;
  const days = (Date.parse(startsAt) - now) / DAY_MS;
  if (days < 1) return "within a day";
  if (days < 2) return "tomorrow";
  return `in ${String(Math.floor(days))} days`;
}

/** REHEARSE: suggest rehearsing each call coming up this week. */
export function rehearsalItems(facts: BriefingFacts): BriefingItem[] {
  return (facts.upcomingCalls ?? [])
    .slice(0, MAX_REHEARSAL_ITEMS)
    .map((call) => ({
      id: `rehearse:${call.meetingId}`,
      title: `Rehearse your call with ${call.counterpartName}`,
      description: `It's ${whenWords(call.startsAt, facts.since)}. Q plays them so you can practise first.`,
      href: `/rehearsals/meeting/${encodeURIComponent(call.meetingId)}`,
    }));
}

export function composeBriefing(facts: BriefingFacts): Briefing | null {
  const needs: BriefingItem[] = [...approvalItems(facts.approvals)];
  const changed: BriefingItem[] = [];
  const worth: BriefingItem[] = [...rehearsalItems(facts)];
  if (facts.role === "FOUNDER") {
    needs.push(...interestItems(facts.interest));
    changed.push(...relationshipItems(facts));
    worth.push(
      ...setupNudgeItems(facts.setupNudge),
      ...readinessItems(
        facts.readinessGaps,
        facts.setupOpen === true || setupStillOpen(facts.setupNudge),
      ),
    );
  } else {
    changed.push(...relationshipItems(facts));
    worth.push(
      ...setupNudgeItems(facts.setupNudge),
      ...pitchItems(facts),
      ...mandateItems(facts),
    );
  }
  const items = [...needs, ...changed, ...worth].slice(0, MAX_BRIEFING_ITEMS);
  if (items.length === 0) return null;
  const line =
    needs.length > 0
      ? needs.length === 1
        ? "One thing needs you."
        : "A few things need you."
      : changed.length > 0
        ? "Here's what changed this week."
        : "Worth a look.";
  const spoken = [
    line,
    ...items.slice(0, SPOKEN_ITEMS).map((item) => `${item.title}.`),
  ].join(" ");
  return { line, spoken, items };
}
