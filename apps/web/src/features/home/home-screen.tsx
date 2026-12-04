import { loadWebServerConfig } from "@capital-q/config/web";

import type { OwnContext } from "@/features/q/context";
import type { QSurfaceContext } from "@/features/q/q-conversation";
import type { QStarter } from "@/features/q/q-starters";
import { warmArrivalSnapshot } from "@/features/briefing/arrival-warm";

import { firstName, returningGreeting } from "./returning";
import { composeBriefing, type Briefing } from "./briefing";
import { readHomeBlock } from "./home-block-server";
import {
  briefingFactsOf,
  homeStartersOf,
  ownContextOf,
  returningFactsOf,
} from "./home-block-view";
import { serverUiLanguage } from "@/features/i18n/server";

/**
 * Home is Q (QX-001 §4; doc 17 §60-§63; acceptance A and K).
 *
 * Not a dashboard with a chatbot in the corner, and not a dashboard at
 * all. Home is the same living Q a new person meets at first run: its
 * presence at the head of the workspace, Q's welcome said beneath it with
 * a few small choices, then the conversation and the composer. Typing,
 * talking, research, the documents Q makes and the history of what was
 * said all happen here, in this one surface.
 *
 * What used to sit underneath -- "Finish setting up", "Visibility &
 * Discovery", the choice of side under a heading -- is now what Q offers
 * in its welcome, so a returning person meets one greeting that knows
 * where they are, instead of a page of sections around a chat box.
 *
 * Whether this build can reach Q is a server-side fact, resolved here and
 * passed down as a boolean — the browser is told what is available, never
 * where. Nothing on this screen comes from a fixture.
 */

function surfaceContext(context: OwnContext): QSurfaceContext {
  switch (context.kind) {
    case "FOUNDER":
      return {
        companyId: context.companyId,
        scope: "founder_private",
        label: context.label ?? undefined,
        // Only what Q can actually answer from what is on record. A
        // shortcut that produces a shrug is worse than one fewer chip.
        suggestions: [
          "How is my raise going?",
          "What should I fix before investors see this?",
          "What did my deck say about our customers?",
          "Review my company",
        ],
      };
    case "INVESTOR":
      return {
        investorOrganisationId: context.investorOrganisationId,
        scope: "investor_private",
        label: context.label ?? undefined,
        suggestions: [
          "What is my mandate?",
          "What are my hard exclusions?",
          "What should I look at?",
        ],
      };
    case "NONE":
      return {
        scope: "unset",
        suggestions: [
          "What can you help me with?",
          "Who are you?",
          "How do I get started?",
        ],
      };
  }
}

/** The empty home's one line, with their first name when known. */
function mindLine(name: string | null): string {
  return name === null
    ? "What's on your mind today?"
    : `What's on your mind today, ${name}?`;
}

/** First-run words, the same ones the arrival welcome uses for its choice. */
const FIRST_RUN_QUESTION = "Are you here to raise capital, or to invest it?";

/** What Home's Q opens with, read on the server (shared with the Q Workspace pane). */
export type HomeQ = {
  readonly qConnected: boolean;
  readonly surface: QSurfaceContext;
  readonly greeting: string | undefined;
  readonly starters: readonly QStarter[];
  readonly welcomeLine: string | undefined;
  readonly welcomeLead: string | undefined;
  readonly briefing: Promise<Briefing | null> | undefined;
  readonly returning: boolean;
};

export async function resolveHomeQ(
  conversationId: string | null,
): Promise<HomeQ> {
  const qConnected = loadWebServerConfig().qApiBaseUrl !== undefined;
  // Speed lane 2026-10-20: the snapshot Q greets from is built while this
  // page renders and hydrates, not first asked for after hydration.
  if (qConnected) warmArrivalSnapshot();
  // Page loaders item 1 (5 Dec 2026): who is arriving, the greeting's
  // facts, the starters and Q's briefing facts are the Q API's (Home's
  // block on the arrival briefing), so a phone is told the same; this page
  // only says them. Q's welcome, once, and only before a conversation: an
  // open conversation is what they came to Home for, and it is not greeted
  // over. The briefing (R35) is asked for at once and not awaited: the
  // page and Q render first, and it streams in when its reads answer.
  const greet = conversationId === null;
  const briefingRead =
    qConnected && greet ? readHomeBlock(["BRIEFING"]) : undefined;
  const [language, block] = await Promise.all([
    serverUiLanguage(),
    qConnected ? readHomeBlock(greet ? ["GREETING"] : []) : null,
  ]);
  // The Q API not answering is not "nobody": nothing is said as if known.
  const context: OwnContext =
    block === null
      ? qConnected
        ? { kind: "NONE", unavailable: true }
        : { kind: "NONE" }
      : ownContextOf(block.context);
  const arrival = block?.arrival ?? (qConnected ? "UNKNOWN" : "FIRST_TIME");

  let welcomeLine: string | undefined = undefined;
  let welcomeLead: string | undefined = undefined;
  // Client 2026-11-05 ("our Q screen should look like ChatGPT"): the empty
  // home is one greeting line, the composer, and at most three starters --
  // what genuinely waits on the person first (finish setup, verify), then
  // the suggested questions. Q's spoken welcome is unchanged.
  let greeting: string | undefined = undefined;
  const starters: QStarter[] =
    block === null ? [] : homeStartersOf(block.starters);
  let briefing: Promise<Briefing | null> | undefined = undefined;
  if (greet && block !== null) {
    if (arrival === "RETURNING") {
      briefing =
        context.kind === "NONE" || briefingRead === undefined
          ? undefined
          : briefingRead.then((read) =>
              read?.briefing === undefined || read.briefing === null
                ? null
                : composeBriefing(briefingFactsOf(read.briefing, context)),
            );
      if (block.greeting !== undefined) {
        // Today's setup reminder is given on one surface only: the
        // briefing's card where there is a briefing, this welcome otherwise.
        const facts = returningFactsOf(
          block,
          block.greeting,
          briefing !== undefined,
        );
        const spoken = returningGreeting(facts, language);
        welcomeLine = spoken.spoken;
        welcomeLead = spoken.headline;
        greeting = mindLine(firstName(facts.name));
      }
    } else if (arrival === "FIRST_TIME") {
      const name = firstName(block.signupName);
      welcomeLine = `${name === null ? "Hi, I'm Q." : `Hi ${name}, I'm Q.`} ${FIRST_RUN_QUESTION}`;
      // The one question that decides everything after it, with both
      // answers as the starters (the block's PERSONA starters).
      greeting = FIRST_RUN_QUESTION;
    }
  }

  return {
    qConnected,
    surface: surfaceContext(context),
    greeting,
    starters,
    welcomeLine,
    welcomeLead,
    briefing,
    returning: arrival === "RETURNING",
  };
}
