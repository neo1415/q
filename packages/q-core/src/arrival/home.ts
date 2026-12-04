import type {
  HomeArrival,
  HomeBlock,
  HomeBlockPart,
  HomeDeckFact,
  HomeGreetingFacts,
  HomeKnown,
  HomeSetupFacts,
  HomeStarter,
  KybDto,
  OnboardingNudgeView,
} from "@capital-q/contracts";

import {
  readHomeBriefingFacts,
  withinBudget,
  type HomeBriefingReads,
} from "./home-briefing.js";
import type { ArrivalOwnContext } from "./own-context.js";
import { ownJourneyOf, type JourneyView } from "./own-context-resolve.js";
import { verifyNudgeState } from "./verify.js";

/**
 * Home's block (moved from the web's page loader, page loaders item 1, 5
 * Dec 2026): who is arriving, the facts the greeting is chosen from, the
 * starters, and Q's briefing facts. Every read is injected by the caller
 * under the person's own token, and each owner authorises it again. A
 * read that fails or runs past its budget is UNKNOWN or absent: the
 * greeting is meant to be there at once, and nothing is claimed that a
 * read did not support. No wording here and no model.
 */

type Journey = "founder" | "investor";

type SlatePage = {
  readonly items: readonly unknown[];
  readonly notes: readonly string[];
  readonly nextCursor: string | null;
};

/** An unfinished setup's session, as the ordinary onboarding read has it. */
export type HomeSetupSession = {
  readonly session: {
    readonly id: string;
    readonly status: string;
    readonly lastActivityAt: string;
  };
  readonly progress: {
    readonly eligibleSteps: readonly {
      readonly stepKey: string;
      readonly status: string;
    }[];
  };
};

export type HomeTurn = {
  readonly role: "Q" | "PERSON";
  readonly text: string;
  readonly createdAt: string;
};

export type HomeReads = HomeBriefingReads & {
  readonly context: () => Promise<ArrivalOwnContext>;
  /** Both journeys' current sessions; null when they could not be asked. */
  readonly journeys: () => Promise<readonly JourneyView[] | null>;
  /** The name on the account from sign-up (the verified token's). */
  readonly signupName: () => string | null;
  /** The profile's own name (null: none yet). */
  readonly profileName: () => Promise<string | null>;
  /** An investor's first Discover page (one company). */
  readonly companySlatePeek: () => Promise<SlatePage>;
  /** A founder's first Discover page (one investor). */
  readonly investorSlatePeek: () => Promise<SlatePage>;
  readonly pitch: (companyId: string) => Promise<{ readonly pitch: unknown }>;
  /** Q's documents for the company (Q API). */
  readonly artifacts: (companyId: string) => Promise<{
    readonly items: readonly {
      readonly artifactId: string;
      readonly type: string;
      readonly status: string;
    }[];
  }>;
  readonly documents: (companyId: string) => Promise<{
    readonly documents: readonly {
      readonly documentType: string;
      readonly status: string;
    }[];
  }>;
  readonly setupSession: (journey: Journey) => Promise<HomeSetupSession>;
  readonly interviewTurns: (sessionId: string) => Promise<{
    readonly items: readonly HomeTurn[];
  }>;
  readonly kyb: () => Promise<KybDto>;
};

/**
 * The empty-page notes that say the slate itself is empty. Only these let
 * a client say "nothing matches".
 */
const EMPTY_SLATE_NOTES: ReadonlySet<string> = new Set([
  "NO_DISCOVERABLE_COUNTERPARTS",
  "NONE_PASS_HARD_RULES",
  "NONE_MATCH_MANDATE",
  "NONE_WITH_PLAYABLE_PITCH",
]);

/**
 * Whether a first Discover page shows the slate holds anything. An empty
 * page is not an empty slate: it is empty while a slate is rebuilt, and a
 * one-item page whose company was withheld at read time is empty with a
 * cursor to more (live 18 Nov 2026). "NO" only when the reader said why
 * it is empty.
 */
export function slateFact(page: SlatePage | undefined): HomeKnown {
  if (page === undefined) return "UNKNOWN";
  if (page.items.length > 0) return "YES";
  if (page.nextCursor !== null) return "UNKNOWN";
  return page.notes.some((note) => EMPTY_SLATE_NOTES.has(note))
    ? "NO"
    : "UNKNOWN";
}

/** The receipt a tapped answer is acknowledged with ends so. */
const TAP_ACKNOWLEDGEMENT_END = ". Noted.";

/** Whether a line of Q's is the receipt code wrote for a tapped answer. */
export function isTapAcknowledgement(text: string): boolean {
  return text.trim().endsWith(TAP_ACKNOWLEDGEMENT_END);
}

/**
 * The question Q asked last and is still waiting on, verbatim; null when
 * the person has moved on since, Q had not asked anything, or Q's last
 * line only acknowledged a tapped answer (QA F-129).
 */
export function pendingQuestion(
  turns: readonly HomeTurn[],
  lastActivityAt: string,
): string | null {
  const last = turns.at(-1);
  if (last === undefined || last.role !== "Q") {
    return null;
  }
  const said = Date.parse(last.createdAt);
  const moved = Date.parse(lastActivityAt);
  if (Number.isNaN(said) || Number.isNaN(moved) || said < moved) {
    return null;
  }
  const text = last.text.trim();
  return text.length === 0 || isTapAcknowledgement(text) ? null : text;
}

/**
 * The journey this person started and has not finished: their own (the
 * first they started), while it is still active. A stray second session,
 * opened by a redirect, is not their setup.
 */
export function unfinishedJourneyOf(
  views: readonly JourneyView[] | null,
): Journey | null {
  if (views === null) return null;
  const own = ownJourneyOf(views);
  return own !== null && ownJourneyOf(views, ["ACTIVE"]) === own ? own : null;
}

/**
 * First time or back. Anyone with a company, an investor organisation or
 * a setup left part-way is back; with neither, new; when Capital Q could
 * not be asked, not known.
 */
export function homeArrivalOf(
  context: ArrivalOwnContext,
  unfinished: Journey | null,
): HomeArrival {
  if (context.kind !== "NONE" || unfinished !== null) return "RETURNING";
  return context.unavailable === true ? "UNKNOWN" : "FIRST_TIME";
}

function known(value: boolean | undefined): HomeKnown {
  return value === undefined ? "UNKNOWN" : value ? "YES" : "NO";
}

async function feedFact(
  reads: HomeReads,
  context: ArrivalOwnContext,
): Promise<HomeKnown> {
  if (context.kind === "INVESTOR") {
    return slateFact(await withinBudget(reads.companySlatePeek));
  }
  if (context.kind === "FOUNDER") {
    return slateFact(await withinBudget(reads.investorSlatePeek));
  }
  return "UNKNOWN";
}

async function pitchFact(
  reads: HomeReads,
  context: ArrivalOwnContext,
): Promise<HomeKnown> {
  if (context.kind !== "FOUNDER") return "UNKNOWN";
  const view = await withinBudget(() => reads.pitch(context.companyId));
  return known(view === undefined ? undefined : view.pitch !== null);
}

async function deckFact(
  reads: HomeReads,
  context: ArrivalOwnContext,
): Promise<HomeDeckFact> {
  if (context.kind !== "FOUNDER") return { kind: "UNKNOWN" };
  const [artifacts, documents] = await Promise.all([
    withinBudget(() => reads.artifacts(context.companyId)),
    withinBudget(() => reads.documents(context.companyId)),
  ]);
  const prepared = artifacts?.items.find(
    (item) => item.type === "PITCH_DECK" && item.status === "READY",
  );
  if (prepared !== undefined) {
    return { kind: "PREPARED", artifactId: prepared.artifactId };
  }
  const uploaded = documents?.documents.some(
    (document) =>
      document.documentType === "PITCH_DECK" && document.status === "ACTIVE",
  );
  if (uploaded === true) return { kind: "UPLOADED" };
  // "No deck" only when both places answered and neither holds one.
  return artifacts !== undefined && documents !== undefined
    ? { kind: "NONE" }
    : { kind: "UNKNOWN" };
}

/** Where an unfinished setup stands: its steps, and Q's waiting question. */
async function setupFacts(
  reads: HomeReads,
  journey: Journey,
): Promise<HomeSetupFacts | undefined> {
  const view = await withinBudget(() => reads.setupSession(journey));
  if (view === undefined || view.session.status !== "ACTIVE") {
    return undefined;
  }
  const thread = await withinBudget(() =>
    reads.interviewTurns(view.session.id),
  );
  return {
    steps: view.progress.eligibleSteps.map((step) => ({
      stepKey: step.stepKey,
      status: step.status,
    })),
    pending:
      thread === undefined
        ? null
        : pendingQuestion(thread.items, view.session.lastActivityAt),
  };
}

export type HomeInput = {
  readonly parts: readonly HomeBlockPart[];
  readonly now: Date;
  /** The context and journey reads' budget (default 6 s). */
  readonly identityBudgetMs?: number | undefined;
};

/** The context and setup reads: the arrival's own per-source budget. */
const IDENTITY_BUDGET_MS = 6_000;

/** Home's block for the person whose reads these are. */
export async function readHome(
  reads: HomeReads,
  input: HomeInput,
): Promise<HomeBlock> {
  const budget = input.identityBudgetMs ?? IDENTITY_BUDGET_MS;
  const [read, views] = await Promise.all([
    withinBudget(reads.context, budget),
    withinBudget(reads.journeys, budget),
  ]);
  const context: ArrivalOwnContext = read ?? {
    kind: "NONE",
    unavailable: true,
  };
  const unfinished = unfinishedJourneyOf(views ?? null);
  const arrival = homeArrivalOf(context, unfinished);
  const greet = input.parts.includes("GREETING");
  const brief = input.parts.includes("BRIEFING");
  // Today's setup reminder, read once (never claimed) and shared by the
  // greeting and the briefing so the two never disagree.
  let nudge: Promise<OnboardingNudgeView | null> | null = null;
  const nudgeOnce = () =>
    (nudge ??= withinBudget(reads.setupNudge).then((one) => one ?? null));
  const shared: HomeReads = {
    ...reads,
    setupNudge: nudgeOnce,
    unfinishedSetup: () => Promise.resolve(unfinished),
  };
  const returning = arrival === "RETURNING";
  const [greeting, kyb, briefing] = await Promise.all([
    greet && returning
      ? greetingFacts(shared, context, unfinished)
      : Promise.resolve(undefined),
    greet && returning ? withinBudget(reads.kyb) : Promise.resolve(undefined),
    brief
      ? readHomeBriefingFacts(context, shared, input.now).catch(() => null)
      : Promise.resolve(undefined),
  ]);
  const starters: HomeStarter[] = [];
  if (greet && returning) {
    if (unfinished !== null) {
      starters.push({ kind: "RESUME_SETUP", journey: unfinished });
    }
    const state = kyb === undefined ? null : verifyNudgeState(kyb);
    if (kyb !== undefined && state !== null) {
      starters.push({
        kind: "VERIFY",
        state,
        organisationName: kyb.organisationName,
      });
    }
  } else if (greet && arrival === "FIRST_TIME") {
    // The one question that decides everything after it, both answers.
    starters.push(
      { kind: "PERSONA", journey: "founder" },
      { kind: "PERSONA", journey: "investor" },
    );
  }
  return {
    context,
    arrival,
    unfinished,
    signupName: reads.signupName(),
    ...(greeting === undefined ? {} : { greeting }),
    starters,
    ...(briefing === undefined ? {} : { briefing }),
  };
}

async function greetingFacts(
  reads: HomeReads,
  context: ArrivalOwnContext,
  unfinished: Journey | null,
): Promise<HomeGreetingFacts> {
  const [name, feed, pitch, deck, setup, reminder] = await Promise.all([
    withinBudget(reads.profileName),
    feedFact(reads, context),
    pitchFact(reads, context),
    deckFact(reads, context),
    unfinished === null
      ? Promise.resolve(undefined)
      : setupFacts(reads, unfinished),
    unfinished === null ? Promise.resolve(null) : reads.setupNudge(),
  ]);
  return {
    // The name they gave at sign-up, until the profile holds one of its
    // own: a person who never passed through the first-run welcome was
    // greeted as a stranger by a product that knew what to call them.
    name: name ?? reads.signupName(),
    feed,
    pitch,
    deck,
    ...(setup === undefined ? {} : { setup }),
    setupReminder: reminder !== null,
  };
}
