import { z } from "zod";

import {
  Q_CLIENT_ACTION_TOOLS,
  Q_INSTANT_ACTION_TOOLS,
  type ModelMessage,
  type QNavigateDestination,
  type QResultBlock,
  type QScreenContext,
  type QScreenRoute,
} from "@capital-q/contracts";
import type { QCapabilityManifest } from "@capital-q/q-runtime";
import type { ActorContext } from "@capital-q/security";

export type { QCapabilityManifest };

/**
 * What Q can do in this conversation, and what it has already done, as
 * facts built by code (CQ-QX-008; founder live, 2026-09-26).
 *
 * Q said "I can't navigate you" while navigation worked, said "This
 * conversation is ended" when nothing ended, and said a mandate PDF it had
 * made one turn earlier "is not currently available". The model knew
 * neither what the run could do nor what earlier turns produced: history
 * carries text, and the cards and proposals ride beside it. Here both
 * become trusted notes: a manifest from what is actually registered for
 * this run, and receipts read back from the owning records, current status
 * included. Nothing here reads what a sentence meant.
 */

/** The owning records, read as the person: current status, or null. */
export type QReceiptPort = {
  readonly artifact: (
    actor: ActorContext,
    artifactId: string,
  ) => Promise<{ readonly status: string } | null>;
  readonly action: (
    actor: ActorContext,
    proposalId: string,
  ) => Promise<{
    readonly status: string;
    /**
     * Where work the approval started stands now, in plain words, from its
     * own records (an errand: "Q is looking after Nixo: waiting for them
     * to accept"). Absent for a change that is simply saved.
     */
    readonly progress?: string | undefined;
  } | null>;
};

export type QReceipt =
  | {
      readonly kind: "DOCUMENT";
      readonly id: string;
      readonly type: string;
      readonly title: string;
      readonly status: string;
    }
  | {
      readonly kind: "ACTION";
      readonly id: string;
      readonly actionType: string;
      readonly summary: string;
      readonly status: string;
      readonly progress?: string | undefined;
    };

const RECEIPTS_MAX = 12;

/**
 * The provider name of the q-tools tool that approves the one waiting
 * change (`proposal.pending.approve`). It decides nothing new, so it is
 * named beside the changes it approves rather than as a change of its own.
 * q-tools is not a runtime dependency of this package, hence the literal.
 */
export const APPROVE_PENDING_TOOL = "approve_pending_proposal";

/**
 * What a change's status lets Q say, in the person's terms. The statuses
 * are the plain ones q-api reads from the Approval Engine; anything else
 * is shown as given and claims nothing.
 */
const CHANGE_STATUS_MEANS: Readonly<Record<string, string>> = {
  PENDING:
    "not saved yet, waiting for their approval: nothing has changed, so what it would do is not how things are",
  SAVING: "approved, still being saved",
  SAVED: "saved",
  NOT_SAVED: "approved but it did not go through, so it is not saved",
  DECLINED:
    "declined: nothing changed, so what it would have done is not how things are",
  EXPIRED:
    "lapsed before a decision: nothing changed, so what it would have done is not how things are",
};

/**
 * Every document card and action proposal in this conversation, newest
 * last, each with its CURRENT status from its own record. One the record
 * no longer shows this person (gone, or not theirs) is left out, never
 * guessed.
 */
export async function collectReceipts(
  history: readonly { readonly blocks?: readonly QResultBlock[] | undefined }[],
  port: QReceiptPort,
  actor: ActorContext,
): Promise<readonly QReceipt[]> {
  const seen = new Set<string>();
  const found: QResultBlock[] = [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    for (const block of history[index]?.blocks ?? []) {
      const id =
        block.kind === "ARTIFACT_REFERENCE"
          ? `d:${block.artifactId}`
          : block.kind === "ACTION_PROPOSAL"
            ? `a:${block.proposal.proposalId}`
            : null;
      if (id === null || seen.has(id)) continue;
      seen.add(id);
      found.push(block);
    }
    if (found.length >= RECEIPTS_MAX) break;
  }
  const receipts: QReceipt[] = [];
  for (const block of found.slice(0, RECEIPTS_MAX).reverse()) {
    if (block.kind === "ARTIFACT_REFERENCE") {
      const record = await port
        .artifact(actor, block.artifactId)
        .catch(() => null);
      if (record === null) continue;
      receipts.push({
        kind: "DOCUMENT",
        id: block.artifactId,
        type: block.type,
        title: block.title,
        status: record.status,
      });
    } else if (block.kind === "ACTION_PROPOSAL") {
      const record = await port
        .action(actor, block.proposal.proposalId)
        .catch(() => null);
      if (record === null) continue;
      receipts.push({
        kind: "ACTION",
        id: block.proposal.proposalId,
        actionType: block.proposal.actionType,
        summary: block.proposal.summary,
        status: record.status,
        ...(record.progress === undefined ? {} : { progress: record.progress }),
      });
    }
  }
  return receipts;
}

const SCREEN_NAMES: Readonly<Record<QNavigateDestination, string>> = {
  HOME: "Home",
  PROFILE: "their profile",
  CAPITAL: "Capital",
  DISCOVER: "Discover",
  COMPANY_VISIBILITY: "their company's visibility settings",
  RELATIONSHIPS: "their relationships",
  SETTINGS: "Settings",
  VERIFICATION: "their company's verification",
  PITCH: "their pitch (video and deck)",
  COMPANY_INTEREST: "their company's incoming interest",
  SAVED: "their Saved list",
  PASSED: "their Passed list",
  INVESTORS: "Investors",
  SEARCH: "Search",
  GATEWAY: "their GateQ gateway",
  MEMORY: "what Q remembers about them",
  USAGE: "what Q used for them this month",
  NEW_PITCH: "a new pitch video",
  REHEARSALS: "Rehearsals",
  DOCUMENTS: "their documents and brand kit",
  DAILY: "The Q Daily",
  YOUR_COMPANIES: "Your companies on Discover",
  WORK: "Q's work",
  RESULTS: "Results",
  EXPLORE: "Explore",
  PEOPLE_SEARCH: "Search",
  WORK_NEEDS: "Work (Needs you)",
  WORK_PROGRESS: "Work (In progress)",
  WORK_DONE: "Work (Done)",
  WORK_TEAM: "Work (Team)",
  WORK_COST: "Work (Cost)",
  OWN_DATA_ROOM: "their data room",
  OWN_DECK: "their pitch deck",
  GATEQ_INBOX: "their GateQ inbox",
  GATEQ_FIND: "GateQ Find",
  GATEQ_CLAIM: "GateQ Claim",
  GATEQ_APPLICATIONS: "their GateQ applications",
  SAVED_COMPARE: "Compare",
  REVIEWS: "Human review",
  TOP_INVESTORS: "their top three investors",
  CAPITAL_RAISE: "Capital (Raise & rounds)",
  CAPITAL_READINESS: "Capital (Readiness)",
  CAPITAL_ACTION_PLAN: "Capital (Action plan)",
  CAPITAL_PLAN: "Capital (12-month plan)",
  CAPITAL_INVESTORS: "Capital (Investors)",
  CRM_PIPELINE: "CRM (Pipeline)",
  Q_PITCH: "Q Pitch",
  BOARD: "Work (Board)",
  MANDATE: "your mandate",
  ANALYTICS: "your analytics",
  ORGANISATION: "your organisation",
  ORGANISATION_MEMBERS: "your organisation's members",
  ORGANISATION_ROLES: "your organisation's roles",
  ORGANISATION_PLAN: "your organisation's plan",
  ORGANISATION_IMPORT: "your organisation's import",
  ORGANISATION_ACTIVITY: "your organisation's activity log",
  PIPELINE_IMPORT: "the pipeline import",
};

/** Where the person is, in their terms (R21). */
const SCREEN_ROUTE_NAMES: Readonly<Record<QScreenRoute, string | null>> = {
  HOME: "Home (Q's own page)",
  DISCOVER: "Discover (the feed)",
  CAPITAL: "Capital (their raise)",
  PROFILE: "their profile",
  COMPANY_VISIBILITY: "their company's visibility settings",
  COMPANY_INTEREST: "their company's incoming interest",
  COMPANY: "a company's page",
  PITCH: "their pitch",
  RELATIONSHIPS: "their relationships",
  RELATIONSHIP_COMPANY: "their relationship with a company",
  RELATIONSHIP_INVESTOR: "their relationship with an investor",
  VERIFICATION: "verification",
  ONBOARDING: "their setup",
  DAILY: "The Q Daily (today's edition)",
  DOCUMENTS: "their documents",
  WORK: "Q's work page (what Q is doing and what needs them)",
  OTHER: null,
};

/**
 * Where the person is as they ask (R21), from the screen the run carries
 * through the Context Firewall: the route, and only entities it bound.
 */
/**
 * Words that point instead of naming (founder report 2026-10-01: on a
 * company's page "get me a meeting with this person" was met with "which
 * person?", and "handle this for me" with a menu of everything). What is
 * on their screen is known; a person points at what is in front of them.
 * Trusted guidance about reference, never a list the code matches.
 */
export const POINTING_LINE =
  "When they point instead of naming (this, this one, them, here, this person, this company, it), they mean what the conversation is about, and when it names nothing, what their screen shows: a company's person is its founder, an investor organisation's person is its team. Me, my, I and myself always mean themselves, never what is on their screen. Never ask which one they mean when the conversation or the screen answers it. When they hand it over without saying what to do (handle this, take care of it), take the next step its state calls for (read the relationship when there is one) and prepare it for their approval; ask only when two different next steps are equally likely, naming both.";

/**
 * "Here" is the screen (founder live 2026-10-01: "summarize everything
 * here" on The Q Daily was answered from an older dictation in the
 * conversation). Guidance about reference, never a word list.
 */
export const HERE_LINE =
  '"Here", "this page", "everything here" and "what I\'m looking at" mean what this screen shows now, never earlier conversation text.';
export const DAILY_HERE_LINE =
  'On The Q Daily, "this", "here" and "everything here" mean today\'s edition on their screen: read it with get_q_daily and answer from it.';

/**
 * The notes' own vocabulary is not the person's. Live, in one week about
 * 2% of Q's answers (10 of 554) told the person what "the authorised
 * context" or "authorised facts" did or did not include.
 */
export const PLAIN_KNOWING_LINE =
  "HOW YOU SAY WHAT YOU KNOW: the words in these notes (authorised context, facts supplied, scope, tools, firewall) are Capital Q's, never the person's; never say them. Say plainly what you know, what Capital Q's records don't hold (\"Capital Q's records don't have their ARR\") and what you will do about it; when public sources were checked, say what they report, by whom and when, first: missing from Capital Q's records is never \"nothing is known\". Never ask them for an id, a record or a field name, and never say what a tool needs: a name is enough -- find it yourself in their relationships or with search_companies, misheard names included, and act. Who waits for whom is as their own standing says it: when they ask to accept something that is their own interest still waiting for the other side, say plainly that the other side hasn't answered yet, then offer in one line to look after it (wait for the accept, then message and book a call, for their approval) or to send a nudge.";

/**
 * Never "no record" or "can't" without looking (HARDEN, ADR 0040 with QA,
 * 2026-10-02: gaps were patched one by one; Q told people things did not
 * exist that did). Code logs every "can't" it can see as q.parity_gap.
 */
export const CHECK_BEFORE_CANT_LINE =
  "CHECK BEFORE NO OR CAN'T: before saying something of theirs does not exist, look at WHAT EXISTS in the facts and read it with read_my or a list or read tool you hold; before saying you can't do something, look for the tool that does it in the list below. Say you can't only when no tool here does it, plainly in one sentence, and never claim a record is missing that WHAT EXISTS counts. A company, person or record that is not in these facts is unknown here, never \"not there\": call the tool with the name as they said it and let the tool resolve it.";

/**
 * voiceq-63 (founder 2026-10-04: "understand badly-phrased requests like
 * ChatGPT"): the answer reads loose words the way the turn reader now does
 * (TURN_READER v42 MESSY WORDS), and asks at most one short question.
 */
export const MESSY_WORDS_LINE =
  "THEIR WORDS MAY BE MESSY (typed fast, misheard by speech recognition, fragments, pidgin or mixed languages): answer what they most plausibly mean, using this conversation and their screen; a name that sounds like one in this conversation is that one. Ask one short question only when two readings would lead to different actions and nothing here decides; never ask them to rephrase or repeat. Answer in the language they used.";

/**
 * Live, production 32a829646: on Discover, with no feed records listed for
 * the turn and no cards shown yet, Q stated as fact "the current Discover
 * feed has no companies showing" while it held about twenty. Naming the
 * page is not reading it; what Q has shown in this conversation is not what
 * the page holds. Unknown stays unknown.
 */
export const SCREEN_CONTENTS_LINE =
  "Where they are names the page, not what it holds. What is on it is only what ON THEIR SCREEN lists in the facts (a record that could not be read for them is left out), and what you have shown them is only what this conversation's record holds: neither is a reading of their feed, lists or pipeline. Never say a page, feed or list of theirs is empty or shows nothing unless something read this turn says so; when it matters, read it with the tool that lists it.";

export function screenLines(
  screen: QScreenContext | undefined,
  now: Date = new Date(),
): string[] {
  if (screen === undefined) return [];
  const name = SCREEN_ROUTE_NAMES[screen.route];
  const shown = [
    ...(screen.companyId === undefined
      ? []
      : [`the company ${screen.companyId}`]),
    ...(screen.investorOrganisationId === undefined
      ? []
      : [`the investor organisation ${screen.investorOrganisationId}`]),
    ...(screen.documentId === undefined
      ? []
      : [
          screen.documentPage === undefined
            ? `their document ${screen.documentId} open`
            : `their document ${screen.documentId} open in the Q room at page ${String(screen.documentPage)} (this page means page ${String(screen.documentPage)}; work it with control_document, read it with read_document_pages)`,
        ]),
    ...(screen.artifactId === undefined
      ? []
      : [
          screen.artifactSlide === undefined
            ? `the document Q made for them ${screen.artifactId}, open (its text is under ON THEIR SCREEN when it could be read; otherwise read it with read_my_document)`
            : `the document Q made for them ${screen.artifactId}, open in the Q room on slide ${String(screen.artifactSlide)}${screen.artifactVersion === undefined ? "" : `, version ${String(screen.artifactVersion)}`} (this slide means slide ${String(screen.artifactSlide)}; change it with edit_my_document${screen.artifactVersion === undefined ? "" : ` naming version ${String(screen.artifactVersion)}`}, page it with control_document; read it with read_my_document)`,
        ]),
  ];
  return [
    `WHERE THEY ARE NOW (Capital Q, from their screen as they asked): ${
      name === null ? "a Capital Q screen without a name here" : `on ${name}`
    }${shown.length === 0 ? "" : `, showing ${shown.join(" and ")}`}. You know what screen they are on: when they ask where they are or what they are looking at, say it plainly (for example "You're on your profile."); never say you cannot see their screen.`,
    SCREEN_CONTENTS_LINE,
    ...(shown.length === 0 ? [] : [POINTING_LINE]),
    // Q room R1: the whole page, read back for them, is a fact.
    ...(screen.manifest === undefined
      ? []
      : [
          'Everything on the page they are on, including below the fold and any open window, is under ON THEIR SCREEN in the facts: answer "what\'s on my screen", "in this window" or "further down" from it, and never say you can only see part of the page.',
        ]),
    ...(name === null ? [] : [HERE_LINE]),
    ...(screen.workspace === undefined ? [] : [WORKSPACE_PANE_LINE]),
    ...(screen.route === "DAILY" ? [DAILY_HERE_LINE] : []),
    ...localTimeLines(screen.timeZone, now),
  ];
}

/**
 * Their date and time (live test 2026-09-28 #2): the model otherwise has no
 * idea what "tomorrow" is. The instant a time names is still resolved by
 * code from the tool's structured `when`; this line only lets Q talk about
 * days sensibly.
 */
function localTimeLines(timeZone: string | undefined, now: Date): string[] {
  if (timeZone === undefined) return [];
  try {
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(now);
    return [
      `THEIR LOCAL TIME NOW (Capital Q, from their device): ${local} (${timeZone}). When they name a day or time for a call or reminder, pass it as said in the tool's when (day or date, and HH:MM); Capital Q converts it in their time zone. Never ask them to confirm a date they already made clear, such as "2 PM tomorrow".`,
    ];
  } catch {
    return [];
  }
}

const DOCUMENT_NAMES: Readonly<Record<string, string>> = {
  PITCH_DECK: "a pitch deck",
  INVESTMENT_BRIEF: "an investment brief",
  OWN_MANDATE: "a document of their own mandate",
  ANSWER_EXPORT: "an answer you already gave, as a document",
  Q_REPORT:
    "any other written piece as a document (an assessment, analysis, summary or plan)",
};

/**
 * The manifest and the receipts, as one trusted note. Tools are named by
 * what the model is actually offered this turn.
 */
/**
 * The capability note's budget (founder 2026-10-06 authorised raising it):
 * 5,000 characters cut the browser-actions line once ~100 tools were
 * listed ahead of it, and Q said it could not navigate or scroll.
 */
export const CAPABILITY_NOTE_MAX_CHARS = 7_000;

/** Said whenever navigation or page control is offered (always: core). */
/**
 * Batch 14 (owner live 8 Nov: "I've opened Clinicrest." and then the answer
 * "Want me to open Clinicrest's profile…?"): in the Q Workspace the page
 * pane is moved by Capital Q's own decision, often while the answer is
 * still being written, so the answer never offers a move of its own.
 */
export const WORKSPACE_PANE_LINE =
  "THE PAGE PANE (Q Workspace): Capital Q moves the page beside this conversation itself, from what they say; when they want to see a place, it is opened for them while you answer, and Capital Q tells them so. Never offer to open, show or take them to a page, tab or record, and never end by asking whether to open one: answer what they asked.";

export const NAVIGATION_LINE =
  "- You CAN navigate and work the page: open_page takes them to any Capital Q screen and control_screen scrolls, goes back, shows a section or works the page they are on. Never say you cannot navigate, open pages or scroll; call the tool.";

/**
 * Q room W3 (R3, R6): the document open in the Q room is worked by asking,
 * and a long web answer's PDF offer is answered on the screen.
 */
export const DOCUMENT_LINE =
  "- A document open in the Q room: control_document pages it (next, previous, go to page N), reads it aloud (READ_ALOUD, then read that page from read_document_pages: its plain gist, word for word only if asked), summarises it (SUMMARISE, then short lines each ending (p. N), from its pages only), downloads it if allowed, or closes it. After a long web or news answer the screen offers it as a PDF; when they say yes to that, the screen makes it: say in a few words that it is on its way, never write it out again.";

/**
 * Founder 2026-10-06: "what are you doing?" answered in prose and no cards
 * appeared. Code reads the question (never the model): Capital Q opens
 * their Work page, where the cards waiting for their approval are, and Q
 * says in a few sentences what it is working on.
 */
const Q_WORK_QUESTION =
  /\bwhat\s+(?:are|r)\s+(?:you|u|q)\s+(?:doing|working\s+on|up\s+to|busy\s+with)\b|\bwhat(?:'s|\s+is)\s+q\s+(?:doing|working\s+on|up\s+to)\b|\bwhat\s+have\s+you\s+been\s+(?:doing|working\s+on)\b|\bwhat(?:'s|\s+is)\s+waiting\s+(?:for|on)\s+me\b|\bwhat\s+needs\s+my\s+approval\b/iu;

export function asksAboutQWork(text: string): boolean {
  return Q_WORK_QUESTION.test(text.slice(0, 500));
}

export const Q_WORK_LINE =
  "THEY ASKED WHAT YOU ARE DOING: Capital Q is opening their Work page with this answer, where every card waiting for their approval is shown to approve or decline. Answer in two or three short sentences from OWN DAY: what you are working on for them now, and how many cards wait for their approval (say they are on the Work page). Never list every card in prose, and never say you cannot show them.";

export function capabilityNote(
  manifest: QCapabilityManifest | undefined,
  offeredTools: readonly {
    readonly name: string;
    readonly description: string;
    /** READ_ONLY reads; anything else prepares a change for approval. */
    readonly classification?: string | undefined;
  }[],
  receipts: readonly QReceipt[],
  screen?: QScreenContext,
): ModelMessage {
  const lines: string[] = [
    ...screenLines(screen),
    MESSY_WORDS_LINE,
    PLAIN_KNOWING_LINE,
    CHECK_BEFORE_CANT_LINE,
    "WHAT YOU CAN DO IN THIS CONVERSATION (Capital Q, authoritative; you can do nothing else):",
  ];
  const named = (tools: typeof offeredTools): string =>
    tools
      .map(
        (tool) =>
          `${tool.name} (${tool.description.split(/(?<=\.)\s/)[0]?.slice(0, 140) ?? ""})`,
      )
      .join("; ");
  // A change-preparing tool listed as a read told the model it could only
  // read, and "edit my profile" was declined (R20).
  // The app's own actions in their browser (theme, reload, their website)
  // happen at once when called, never "for approval" (R20/R33).
  const isClientAction = (tool: (typeof offeredTools)[number]) =>
    (Q_CLIENT_ACTION_TOOLS as readonly string[]).includes(tool.name);
  const clientActions = offeredTools.filter(isClientAction);
  // R33: their own reversible decisions (Save, Pass, declining a waiting
  // change) are recorded when called, never "for approval".
  const isInstant = (tool: (typeof offeredTools)[number]) =>
    (Q_INSTANT_ACTION_TOOLS as readonly string[]).includes(tool.name);
  const instant = offeredTools.filter(isInstant);
  const reads = offeredTools.filter(
    (tool) =>
      !isClientAction(tool) &&
      !isInstant(tool) &&
      (tool.classification ?? "READ_ONLY") === "READ_ONLY",
  );
  const changes = offeredTools.filter(
    (tool) =>
      !isClientAction(tool) &&
      !isInstant(tool) &&
      (tool.classification ?? "READ_ONLY") !== "READ_ONLY" &&
      tool.name !== APPROVE_PENDING_TOOL,
  );
  const canApprove = offeredTools.some(
    (tool) => tool.name === APPROVE_PENDING_TOOL,
  );
  // Founder 2026-10-06 ("Q says it cannot navigate pages or scroll"): the
  // browser's own actions come first, so no budget below ever cuts them,
  // and the never-say-can't line is code's, not the model's to infer.
  if (clientActions.length > 0) {
    lines.push(
      `- Do these in their browser at once when they ask, by calling the tool (it happens as your answer arrives; say it in a few words): ${named(clientActions)}.`,
    );
  }
  if (
    offeredTools.some(
      (tool) => tool.name === "open_page" || tool.name === "control_screen",
    )
  ) {
    lines.push(NAVIGATION_LINE);
  }
  if (offeredTools.some((tool) => tool.name === "control_document")) {
    lines.push(DOCUMENT_LINE);
  }
  if (reads.length > 0) {
    lines.push(`- Read and look things up with these tools: ${named(reads)}.`);
  }
  if (changes.length > 0) {
    lines.push(
      `- Prepare these changes when they ask, for their approval (nothing changes until they approve; until a status or tool result says saved, it is not saved yet): ${named(changes)}.`,
    );
  }
  if (instant.length > 0) {
    lines.push(
      `- Do these for them at once when they clearly ask, by calling the tool (it is recorded when called and they can undo it on the page; report only what its result says): ${named(instant)}.`,
    );
  }
  if (manifest?.offers !== undefined && manifest.offers.length > 0) {
    lines.push(
      `- These they do themselves on a screen (a sign-in, a consent or a file from their device), so offer to take them there and never say you did them: ${manifest.offers
        .map((offer) => `${offer.does} (${SCREEN_NAMES[offer.destination]})`)
        .join("; ")}.`,
    );
  }
  if (manifest !== undefined && manifest.navigate.length > 0) {
    lines.push(
      `- Capital Q opens these screens when they ask to be taken there, including when they leave the choice to you: ${manifest.navigate
        .map((d) => SCREEN_NAMES[d])
        .join(", ")}.`,
      "- Capital Q has no other screens. When they ask for a screen or page it does not have, say plainly that it doesn't exist in Capital Q and offer the nearest of the screens above by name; never say you took them anywhere.",
    );
  }
  if (manifest !== undefined && manifest.documents.length > 0) {
    lines.push(
      `- Capital Q prepares ${manifest.documents
        .map((d) => DOCUMENT_NAMES[d] ?? d.toLowerCase().replace(/_/g, " "))
        .join(
          ", ",
        )} when they ask, and files it as their private document with a PDF download on its card.${
        manifest.documents.includes("Q_REPORT")
          ? " Any written answer can be a document: never say you cannot make a PDF or a document."
          : ""
      }`,
    );
  }
  if (manifest?.visibilityChange === true) {
    lines.push(
      "- Capital Q prepares a change to who can see their company, for their approval.",
    );
  }
  lines.push(
    "- You cannot end, clear or start a conversation: they start a new one with New chat in their chats list. You cannot send messages, schedule, pay or change records beyond the above.",
    "- Say something was done, opened, prepared, saved, sent or ended ONLY when a tool result in this turn or a record below says so. Otherwise say plainly what you can do instead.",
    // Live 2026-09-27: "the authorised conversation record states…". The
    // person needs the status, not where it was read from.
    // QA run 581a8862: a declined card's audience was said as the deck's.
    "- A change that is not saved changed nothing: never describe what a pending, declined or lapsed change would do as how things are now. How a record is now comes only from a tool result about that record; if you have none, say you would check rather than guess.",
    "- About a change, state its status in a few plain words (saved; or not saved yet and how to approve it) and never explain it with Capital Q's internal terms: records, authorisation, context, supplied or the conversation record. One change has one status: never call the same change both waiting for approval and done.",
  );
  if (canApprove) {
    lines.push(
      `- When they clearly approve a change below whose status is PENDING, in whatever words, approve it with ${APPROVE_PENDING_TOOL} and its id; if they want it different first, prepare the new version instead, which needs its own approval. Without that tool's SAVED result it is not saved yet: they can also tap Approve on its card.`,
    );
  }
  if (receipts.length > 0) {
    lines.push(
      "WHAT YOU HAVE ALREADY PRODUCED IN THIS CONVERSATION (Capital Q's records, current status):",
      ...receipts.map((receipt) =>
        receipt.kind === "DOCUMENT"
          ? `- Document "${receipt.title.slice(0, 160)}" (${receipt.type}), status ${receipt.status}: it is the card shown with your earlier reply${receipt.status === "READY" ? ", and its PDF downloads from that card" : ""}.`
          : `- Change you prepared (id ${receipt.id}): ${receipt.summary.slice(0, 200)} (${receipt.actionType}), status ${receipt.status}${CHANGE_STATUS_MEANS[receipt.status] === undefined ? "" : `: ${CHANGE_STATUS_MEANS[receipt.status] ?? ""}`}.`,
      ),
    );
  }
  return {
    role: "SYSTEM",
    content: lines.join("\n").slice(0, CAPABILITY_NOTE_MAX_CHARS),
  };
}

/** The part of `approve_pending_proposal`'s result a status line reads. */
const ApprovalResultSchema = z.object({
  outcome: z.string(),
  proposal: z.object({ status: z.string() }).nullable(),
});

/**
 * What Capital Q says after the person approved a change by conversation,
 * from the tool's result and nothing else (live 2026-09-27 #1, #2): the
 * analyst never claims an action, so the status is code's to say, plainly.
 * Null for outcomes that approved nothing and need the model's question
 * (none waiting, several waiting, a different one named).
 */
export function approvalStatusLine(data: unknown): string | null {
  const read = ApprovalResultSchema.safeParse(data);
  if (!read.success) return null;
  const { outcome, proposal } = read.data;
  switch (outcome) {
    case "SAVED":
      return "Saved.";
    case "SAVING":
      return "Approved. It's being saved now.";
    case "NOT_SAVED":
      return "Approved, but it didn't go through, so it's not saved. You can try again from its card.";
    case "CHANGED":
      return "Not saved: that change is no longer exactly what you were shown, so I didn't approve it. Ask me to prepare it again.";
    case "EXPIRED":
      return "Not saved: that approval has lapsed. Ask me to prepare it again.";
    case "CARD_ONLY":
      return "Not approved yet: this one involves money, terms or sharing a private document, so it needs your tap on Approve on its card.";
    case "ALREADY_DECIDED":
      switch (proposal?.status ?? "") {
        case "SAVED":
          return "Already saved.";
        case "SAVING":
          return "Already approved. It's being saved now.";
        case "DECLINED":
          return "Not saved: you declined that one. Ask me to prepare it again if you want it.";
        case "EXPIRED":
          return "Not saved: that approval has lapsed. Ask me to prepare it again.";
        case "NOT_SAVED":
          return "Not saved: that one didn't go through. You can try again from its card.";
        default:
          return null;
      }
    default:
      return null;
  }
}

const PROPOSAL_STATUS_WORDS: Readonly<Record<string, string>> = {
  PENDING: "is waiting for your approval, not saved yet",
  SAVING: "is approved and being saved now",
  SAVED: "is saved",
  NOT_SAVED: "was approved but didn't go through, so nothing changed",
  DECLINED: "was declined, so nothing changed",
  EXPIRED: "lapsed before a decision, so nothing changed",
};

/**
 * A card's title as the subject of a sentence: quoted, because a title is
 * often a sentence itself (live 2026-10-02: "Q looks after Nixo for you is
 * saved").
 */
function named(summary: string): string {
  return `"${summary.trim().replace(/[.\s]+$/u, "")}"`;
}

/**
 * What Capital Q says when an answer is about whether a change is saved,
 * approved or waiting (COMPANY_ANALYST v15 `proposalStatus`; QA open item
 * b, live 2026-10-01: "yes, go ahead" with nothing waiting was answered
 * "The reminder has been saved"). Built from the receipts' CURRENT
 * statuses, read from the Approval Engine's records; the model's own
 * status sentences are removed as actionTalk. The waiting ones first,
 * because those are what the person can act on; otherwise the latest
 * change; and with none, that nothing is waiting or saved here.
 */
/**
 * The waiting card, said after a turn that went somewhere else (live
 * 2026-10-29: a bare "yes" answered Q's other offer, opened Settings, and
 * the card still waiting went unmentioned). The engine's own status line,
 * only when something is PENDING; null otherwise, so nothing is said when
 * nothing waits.
 */
export function waitingCardLine(receipts: readonly QReceipt[]): string | null {
  const waiting = receipts.some(
    (receipt) => receipt.kind === "ACTION" && receipt.status === "PENDING",
  );
  return waiting ? proposalStatusLine(receipts) : null;
}

export function proposalStatusLine(receipts: readonly QReceipt[]): string {
  const actions = receipts.filter(
    (receipt): receipt is Extract<QReceipt, { kind: "ACTION" }> =>
      receipt.kind === "ACTION",
  );
  const pending = actions.filter((action) => action.status === "PENDING");
  const only = pending.length === 1 ? pending[0] : undefined;
  // Work an approval started, where it stands now (an errand), first.
  const running = actions.filter(
    (action) => action.status !== "PENDING" && action.progress !== undefined,
  );
  const progress = running.map((action) => action.progress ?? "");
  if (only !== undefined) {
    if (progress.length > 0) {
      return `${progress.join(" ")} ${named(only.summary)} is waiting for your approval, not saved yet.`;
    }
    return `${named(only.summary)} is waiting for your approval, not saved yet. Tap Approve on its card, or tell me to go ahead.`;
  }
  if (pending.length > 1) {
    const names = pending
      .slice(0, 4)
      .map((action) => named(action.summary))
      .join(", ");
    return `${String(pending.length)} changes are waiting for your approval, none saved yet: ${names}.`;
  }
  const latest = actions.at(-1);
  if (latest?.progress !== undefined) return latest.progress;
  if (latest === undefined) {
    return "Nothing is waiting for your approval in this conversation, and nothing has been saved here.";
  }
  const words = PROPOSAL_STATUS_WORDS[latest.status];
  return words === undefined
    ? `${named(latest.summary)}: ${latest.status.toLowerCase()}.`
    : `${named(latest.summary)} ${words}.`;
}
