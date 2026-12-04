import type {
  HomeBlock,
  HomeBriefingFacts,
  HomeGreetingFacts,
  HomeStarter,
  QOwnContext,
} from "@capital-q/contracts";

import { FOUNDER_VOCABULARY } from "@/features/founder-onboarding/conversation-adapter";
import { INVESTOR_VOCABULARY } from "@/features/investor-onboarding/conversation-adapter";
import { progressLinesOf } from "@/features/onboarding-conversation/conversation";
import type { OwnContext } from "@/features/q/context";
import type { QStarter } from "@/features/q/q-starter-list";
import { relationshipHref } from "@/features/relationships/relationship-words";
import { verifyNudgeTitle } from "@/features/verification/verify-state";

import type { BriefingFacts } from "./briefing";
import type { ReturningFacts } from "./returning";

/**
 * Home's block from the Q API (page loaders item 1), in the web's own
 * words and paths. The facts and codes are the Q API's; where each card
 * and starter leads, and what it says, stay here. Pure.
 */

/** The block's context as the web's pages hold it. */
export function ownContextOf(context: QOwnContext): OwnContext {
  if (context.kind !== "NONE") return context;
  return context.unavailable === true
    ? { kind: "NONE", unavailable: true }
    : { kind: "NONE" };
}

/** Where each readiness step is done. */
function readinessHref(requirement: string, companyId: string): string {
  switch (requirement) {
    case "DISCOVERY_VISIBILITY_CONFIRMED":
      return "/company/visibility";
    case "FOUNDER_IDENTITY_VERIFIED":
    case "ORGANISATION_VERIFIED":
      return "/verification";
    default:
      return `/company/${encodeURIComponent(companyId)}`;
  }
}

/** The briefing's facts with the web's paths (composeBriefing's input). */
export function briefingFactsOf(
  facts: HomeBriefingFacts,
  context: OwnContext,
): BriefingFacts {
  const relationships = facts.relationships?.map((fact) => ({
    relationshipId: fact.relationshipId,
    counterpartName: fact.counterpart.name,
    counterpartId: fact.counterpart.id,
    href: relationshipHref(fact),
    state: fact.state,
    stateSince: fact.stateSince,
    ...(fact.calls === undefined ? {} : { calls: fact.calls }),
  }));
  if (facts.role === "INVESTOR") {
    return { ...facts, relationships };
  }
  const companyId = context.kind === "FOUNDER" ? context.companyId : "";
  return {
    ...facts,
    relationships,
    readinessGaps: facts.readinessGaps?.map((gap) => ({
      requirement: gap.requirement,
      description: gap.description,
      href: readinessHref(gap.requirement, companyId),
    })),
  };
}

/**
 * The greeting's facts as the welcome reads them. `briefingGiven`: Home
 * has a briefing, so today's setup reminder is its card, not the welcome's.
 */
export function returningFactsOf(
  block: HomeBlock,
  greeting: HomeGreetingFacts,
  briefingGiven: boolean,
): ReturningFacts {
  const setup = greeting.setup;
  const vocabulary =
    block.unfinished === "investor" ? INVESTOR_VOCABULARY : FOUNDER_VOCABULARY;
  return {
    context: ownContextOf(block.context),
    unfinished: block.unfinished,
    name: greeting.name,
    feed: greeting.feed,
    pitch: greeting.pitch,
    deck: greeting.deck,
    setup:
      setup === undefined
        ? undefined
        : {
            covered: progressLinesOf(setup.steps, null, vocabulary)
              .filter((line) => line.total > 0 && line.done === line.total)
              .map((line) => line.label),
            pending: setup.pending,
          },
    setupReminder: !greeting.setupReminder
      ? undefined
      : briefingGiven
        ? "BRIEFING"
        : "WELCOME",
  };
}

/** Home's starters, in the web's words. */
export function homeStartersOf(starters: readonly HomeStarter[]): QStarter[] {
  return starters.map((starter): QStarter => {
    switch (starter.kind) {
      case "RESUME_SETUP":
        return {
          id: "resume-setup",
          label: "Finish setup with Q",
          icon: "setup",
          kind: "GO",
          href: `/onboarding/${starter.journey}?from=home`,
        };
      case "VERIFY":
        // The verification item, here rather than over the page's top
        // line (client 2026-11-05: the top was cluttered).
        return {
          id: "verify",
          label: verifyNudgeTitle(starter.organisationName),
          icon: "verify",
          kind: "GO",
          href: "/verification",
        };
      case "PERSONA":
        // The same two ways in as the persona cards (PERSONAS).
        return starter.journey === "founder"
          ? {
              id: "persona-founder",
              label: "Raising capital",
              icon: "persona",
              kind: "GO",
              href: "/onboarding/founder",
            }
          : {
              id: "persona-investor",
              label: "Investing",
              icon: "persona",
              kind: "GO",
              href: "/onboarding/investor",
            };
    }
  });
}
