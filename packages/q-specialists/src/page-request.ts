import type {
  QAnswerCardsBlock,
  QNavigateDestination,
  QSettingsSection,
} from "@capital-q/contracts";
import { asksForDrawing, isDrawingObject } from "@capital-q/q-core/speech";
import type { QConversationMessage } from "@capital-q/q-runtime";

/**
 * "Take me to the explore page", read by code (voice-cards, Zino live
 * 2026-10-08: the turn reader filed it under Discover, twice).
 *
 * A request to open a page is answered here, before any model, when the
 * page it names is one Capital Q has: the words after the verb are looked
 * up in one table of every page and tab, with the names people use for
 * them. A named page Capital Q does not have is said plainly ("I can't
 * open that yet"), never approximated by a neighbour. Anything else (a
 * record by its name, a question) is not a page request and goes to the
 * normal path, where Q's tools find the record.
 *
 * "The third company on the list" is resolved here too, against the cards
 * Q put on screen last, never against what a model remembers.
 */

export type PageTarget =
  | { readonly kind: "DESTINATION"; readonly destination: QNavigateDestination }
  | { readonly kind: "SETTINGS"; readonly section: QSettingsSection };

/**
 * N1 (owner 2026-11-04): how the request asks for the page. GO: "take me
 * to", "open", "go to" -- the person asked to move, and moves. SHOW: "show
 * me", "pull up", "I want to see" -- they asked to see what is there, so
 * where Q can say it (ANSWERED_IN_PLACE) it is said here and the page is
 * offered, not opened.
 */
export type PageMode = "GO" | "SHOW";

export type PageRequest =
  | {
      readonly kind: "PAGE";
      readonly target: PageTarget;
      readonly mode: PageMode;
    }
  | { readonly kind: "UNKNOWN"; readonly named: string };

const d = (destination: QNavigateDestination): PageTarget => ({
  kind: "DESTINATION",
  destination,
});
const s = (section: QSettingsSection): PageTarget => ({
  kind: "SETTINGS",
  section,
});

/**
 * Every page and tab, by the names people use (normalised: lower case, no
 * article, no "page"/"tab"/"screen"). One table: tests assert that every
 * navigable destination has at least one name here.
 */
export const PAGE_NAMES: Readonly<Record<string, PageTarget>> = {
  // Home / Q
  home: d("HOME"),
  homepage: d("HOME"),
  "home page": d("HOME"),
  q: d("HOME"),
  "q room": d("HOME"),
  "ask q": d("HOME"),
  // Work-board lane (2026-10-23): their own work board, a Work tab.
  board: d("BOARD"),
  "work board": d("BOARD"),
  // Profile
  profile: d("PROFILE"),
  "q card": d("PROFILE"),
  // Capital
  capital: d("CAPITAL"),
  raise: d("CAPITAL"),
  fundraise: d("CAPITAL"),
  fundraising: d("CAPITAL"),
  // Capital's tabs (capital-tabs 2026-10-08). "Plan" alone stays the
  // subscription (Settings); a dated plan is the Blueprint.
  "capital overview": d("CAPITAL"),
  "raise overview": d("CAPITAL"),
  "raise and rounds": d("CAPITAL_RAISE"),
  "raise & rounds": d("CAPITAL_RAISE"),
  rounds: d("CAPITAL_RAISE"),
  "capital rounds": d("CAPITAL_RAISE"),
  "funding rounds": d("CAPITAL_RAISE"),
  "current round": d("CAPITAL_RAISE"),
  commitments: d("CAPITAL_RAISE"),
  "capital commitments": d("CAPITAL_RAISE"),
  "round terms": d("CAPITAL_RAISE"),
  readiness: d("CAPITAL_READINESS"),
  "capital readiness": d("CAPITAL_READINESS"),
  "investor readiness": d("CAPITAL_READINESS"),
  "raise readiness": d("CAPITAL_READINESS"),
  "readiness pillars": d("CAPITAL_READINESS"),
  "what could stop my raise": d("CAPITAL_READINESS"),
  "action plan": d("CAPITAL_ACTION_PLAN"),
  "capital action plan": d("CAPITAL_ACTION_PLAN"),
  "action board": d("CAPITAL_ACTION_PLAN"),
  "plan board": d("CAPITAL_ACTION_PLAN"),
  "action plan board": d("CAPITAL_ACTION_PLAN"),
  "12 month plan": d("CAPITAL_PLAN"),
  "twelve month plan": d("CAPITAL_PLAN"),
  "6 month plan": d("CAPITAL_PLAN"),
  "3 month plan": d("CAPITAL_PLAN"),
  "3 6 12 month plan": d("CAPITAL_PLAN"),
  "capital 12 month plan": d("CAPITAL_PLAN"),
  blueprint: d("CAPITAL_PLAN"),
  "readiness blueprint": d("CAPITAL_PLAN"),
  "fundraising plan": d("CAPITAL_PLAN"),
  "capital investors": d("CAPITAL_INVESTORS"),
  "capital relationships": d("CAPITAL_INVESTORS"),
  // Discover
  discover: d("DISCOVER"),
  discovery: d("DISCOVER"),
  feed: d("DISCOVER"),
  "for you": d("DISCOVER"),
  "deal feed": d("DISCOVER"),
  recommendations: d("DISCOVER"),
  // Explore (never Discover)
  explore: d("EXPLORE"),
  explorer: d("EXPLORE"),
  browse: d("EXPLORE"),
  "pitch grid": d("EXPLORE"),
  "all pitches": d("EXPLORE"),
  pitches: d("EXPLORE"),
  "browse pitches": d("EXPLORE"),
  // Search
  search: d("SEARCH"),
  "people search": d("PEOPLE_SEARCH"),
  "search people": d("PEOPLE_SEARCH"),
  "find people": d("PEOPLE_SEARCH"),
  "find a person": d("PEOPLE_SEARCH"),
  "handle search": d("PEOPLE_SEARCH"),
  // Relationships
  relationships: d("RELATIONSHIPS"),
  hub: d("RELATIONSHIPS"),
  "relationship hub": d("RELATIONSHIPS"),
  "investment hub": d("RELATIONSHIPS"),
  "fundraising hub": d("RELATIONSHIPS"),
  relationship: d("RELATIONSHIPS"),
  deals: d("RELATIONSHIPS"),
  // Lane ov 2026-10-16 (owner: "Q does not know where the CRM is"): the
  // CRM is the Hub, by its three tabs. Overview is the CRM's front page,
  // Pipeline its record list, Capital the old Capital page.
  crm: d("RELATIONSHIPS"),
  "crm overview": d("RELATIONSHIPS"),
  "crm home": d("RELATIONSHIPS"),
  "crm dashboard": d("RELATIONSHIPS"),
  pipeline: d("CRM_PIPELINE"),
  // Coordinator 2026-10-24: a founder's "fundraising pipeline" is their
  // investor relationships pipeline, never the Capital page.
  "fundraising pipeline": d("CRM_PIPELINE"),
  "investor pipeline": d("CRM_PIPELINE"),
  "crm pipeline": d("CRM_PIPELINE"),
  "deal pipeline": d("CRM_PIPELINE"),
  "pipeline board": d("CRM_PIPELINE"),
  "pipeline list": d("CRM_PIPELINE"),
  "crm records": d("CRM_PIPELINE"),
  // Q Pitch v6: the tour by its page's name ("open Q Pitch"). Asking Q to
  // pitch or explain Capital Q is read by meaning (TURN_READER v53).
  "q pitch": d("Q_PITCH"),
  "q pitch tour": d("Q_PITCH"),
  "capital q tour": d("Q_PITCH"),
  "crm capital": d("CAPITAL"),
  // Settings and its sections
  settings: d("SETTINGS"),
  setting: d("SETTINGS"),
  preferences: d("SETTINGS"),
  account: s("account"),
  "account settings": s("account"),
  appearance: s("appearance"),
  theme: s("appearance"),
  "theme settings": s("appearance"),
  notifications: s("notifications"),
  "notification settings": s("notifications"),
  connections: s("connections"),
  "connected accounts": s("connections"),
  integrations: s("connections"),
  billing: s("billing"),
  plan: s("plan"),
  "my plan": s("plan"),
  subscription: s("plan"),
  pricing: s("plan"),
  privacy: s("privacy"),
  "privacy settings": s("privacy"),
  "voice settings": s("speaking"),
  speaking: s("speaking"),
  "q settings": s("q"),
  "team settings": s("team"),
  "settings team": s("team"),
  "my team": s("team"),
  memory: d("MEMORY"),
  memories: d("MEMORY"),
  "q memory": d("MEMORY"),
  "what you remember": d("MEMORY"),
  usage: d("USAGE"),
  "q usage": d("USAGE"),
  // A company's own screens
  verification: d("VERIFICATION"),
  visibility: d("COMPANY_VISIBILITY"),
  "visibility settings": d("COMPANY_VISIBILITY"),
  "company visibility": d("COMPANY_VISIBILITY"),
  pitch: d("PITCH"),
  "pitch and media": d("PITCH"),
  "pitch & media": d("PITCH"),
  media: d("PITCH"),
  "pitch video": d("PITCH"),
  "new pitch": d("NEW_PITCH"),
  "new pitch video": d("NEW_PITCH"),
  "add a pitch": d("NEW_PITCH"),
  "upload a pitch": d("NEW_PITCH"),
  "investor interest": d("COMPANY_INTEREST"),
  "incoming interest": d("COMPANY_INTEREST"),
  "company interest": d("COMPANY_INTEREST"),
  // Discover's lists
  saved: d("SAVED"),
  "saved companies": d("SAVED"),
  saves: d("SAVED"),
  shortlist: d("SAVED"),
  passed: d("PASSED"),
  "passed companies": d("PASSED"),
  passes: d("PASSED"),
  "your companies": d("YOUR_COMPANIES"),
  "my companies": d("YOUR_COMPANIES"),
  portfolio: d("YOUR_COMPANIES"),
  compare: d("SAVED_COMPARE"),
  comparison: d("SAVED_COMPARE"),
  "compare saved": d("SAVED_COMPARE"),
  // Investors
  investors: d("INVESTORS"),
  "company requests": d("INVESTORS"),
  "top investors": d("TOP_INVESTORS"),
  "top three investors": d("TOP_INVESTORS"),
  "top 3 investors": d("TOP_INVESTORS"),
  "best investors": d("TOP_INVESTORS"),
  // GateQ and its tabs
  gateq: d("GATEWAY"),
  "gate q": d("GATEWAY"),
  "gate queue": d("GATEWAY"),
  gate: d("GATEWAY"),
  gateway: d("GATEWAY"),
  "gateq inbox": d("GATEQ_INBOX"),
  "gate inbox": d("GATEQ_INBOX"),
  "gateq find": d("GATEQ_FIND"),
  "gateq claim": d("GATEQ_CLAIM"),
  applications: d("GATEQ_APPLICATIONS"),
  "gateq applications": d("GATEQ_APPLICATIONS"),
  // Documents, rehearsals, the Daily, results, reviews
  documents: d("DOCUMENTS"),
  docs: d("DOCUMENTS"),
  files: d("DOCUMENTS"),
  "brand kit": d("DOCUMENTS"),
  // Owner 2026-10-15: a founder's own data room and deck. Only with
  // "my"/"our": a bare "the data room" is the tab of the record on screen.
  "my data room": d("OWN_DATA_ROOM"),
  "our data room": d("OWN_DATA_ROOM"),
  "my dataroom": d("OWN_DATA_ROOM"),
  "my deck": d("OWN_DECK"),
  "our deck": d("OWN_DECK"),
  "my pitch deck": d("OWN_DECK"),
  "our pitch deck": d("OWN_DECK"),
  rehearsals: d("REHEARSALS"),
  rehearsal: d("REHEARSALS"),
  rehearse: d("REHEARSALS"),
  daily: d("DAILY"),
  "q daily": d("DAILY"),
  newspaper: d("DAILY"),
  news: d("DAILY"),
  results: d("RESULTS"),
  reports: d("RESULTS"),
  reviews: d("REVIEWS"),
  "human review": d("REVIEWS"),
  "human reviews": d("REVIEWS"),
  // Work and its tabs
  work: d("WORK"),
  "q work": d("WORK"),
  "q's work": d("WORK"),
  tasks: d("WORK"),
  "needs you": d("WORK_NEEDS"),
  "work needs you": d("WORK_NEEDS"),
  approvals: d("WORK_NEEDS"),
  "in progress": d("WORK_PROGRESS"),
  "work in progress": d("WORK_PROGRESS"),
  "work progress": d("WORK_PROGRESS"),
  "work done": d("WORK_DONE"),
  "done work": d("WORK_DONE"),
  "work team": d("WORK_TEAM"),
  "q team": d("WORK_TEAM"),
  "q's team": d("WORK_TEAM"),
  "work cost": d("WORK_COST"),
  "work costs": d("WORK_COST"),
  // Sweep 2026-10-29 ("take me to my mandate" reached a model and landed on
  // Settings after 18 s): an investor's mandate, by its own name.
  mandate: d("MANDATE"),
  mandates: d("MANDATE"),
  "investment mandate": d("MANDATE"),
  "fund mandate": d("MANDATE"),
  // Q Workspace batch 2: Analytics, both sides.
  analytics: d("ANALYTICS"),
  "my analytics": d("ANALYTICS"),
  "engagement analytics": d("ANALYTICS"),
  "mandate settings": d("MANDATE"),
  // Q-NAV (decisions 109 and 110): the organisation admin and its
  // sections, and the CRM's pipeline import (the sidebar's "Import
  // pipeline"). Who may be taken there is the capability registry's.
  organisation: d("ORGANISATION"),
  organization: d("ORGANISATION"),
  org: d("ORGANISATION"),
  "organisation settings": d("ORGANISATION"),
  "organization settings": d("ORGANISATION"),
  "org settings": d("ORGANISATION"),
  "organisation admin": d("ORGANISATION"),
  "organization admin": d("ORGANISATION"),
  "organisation details": d("ORGANISATION"),
  "organisation general": d("ORGANISATION"),
  "general organisation settings": d("ORGANISATION"),
  members: d("ORGANISATION_MEMBERS"),
  "organisation members": d("ORGANISATION_MEMBERS"),
  "organization members": d("ORGANISATION_MEMBERS"),
  "members and usage": d("ORGANISATION_MEMBERS"),
  roles: d("ORGANISATION_ROLES"),
  "organisation roles": d("ORGANISATION_ROLES"),
  "organization roles": d("ORGANISATION_ROLES"),
  "roles and permissions": d("ORGANISATION_ROLES"),
  "organisation plan": d("ORGANISATION_PLAN"),
  "organization plan": d("ORGANISATION_PLAN"),
  "organisation billing": d("ORGANISATION_PLAN"),
  "organization billing": d("ORGANISATION_PLAN"),
  "plan and billing": d("ORGANISATION_PLAN"),
  "organisation import": d("ORGANISATION_IMPORT"),
  "organization import": d("ORGANISATION_IMPORT"),
  "activity log": d("ORGANISATION_ACTIVITY"),
  "organisation activity": d("ORGANISATION_ACTIVITY"),
  "organization activity": d("ORGANISATION_ACTIVITY"),
  "organisation activity log": d("ORGANISATION_ACTIVITY"),
  import: d("PIPELINE_IMPORT"),
  "import pipeline": d("PIPELINE_IMPORT"),
  "pipeline import": d("PIPELINE_IMPORT"),
  "crm import": d("PIPELINE_IMPORT"),
  "import page": d("PIPELINE_IMPORT"),
};

export const PAGE_VERB =
  /^(?:(?:hey|ok|okay)\s+q[,\s]+)?(?:(?:can|could|would|will)\s+you\s+|please\s+|q[,\s]+)*(?:take\s+me\s+(?:back\s+)?(?:to|into)|bring\s+me\s+to|go\s+(?:back\s+)?to|navigate\s+to|switch\s+to|jump\s+to|head\s+to|open(?:\s+up)?|pull\s+up|bring\s+up|show\s+me|show(?=\s+(?:my|our)\s)|let'?s\s+go\s+to|i\s+(?:want|need|would\s+like|'d\s+like)\s+to\s+(?:go\s+to|see|open))\s+(.+)$/iu;

/**
 * N1: the verb PAGE_VERB matched, read for whether it asks to see (SHOW)
 * rather than to go (GO). Only the verb the page reader already isolated
 * is read, never the rest of the sentence.
 */
const SHOW_VERB =
  /(?:^|\s)(?:show(?:\s+me)?|pull\s+up|bring\s+up|i\s+(?:want|need|would\s+like|'d\s+like)\s+to\s+see)\s*$/iu;

function modeOfVerb(verb: RegExpExecArray): PageMode {
  const object = verb[1] ?? "";
  const lead = verb[0].slice(0, verb[0].length - object.length);
  return SHOW_VERB.test(lead) ? "SHOW" : "GO";
}

/**
 * N1: the pages whose content Q can say in the conversation from the
 * person's own authorised reads (the answer's `destinationSummary`). A
 * SHOW request for one is answered here and the page is offered; any
 * other page still opens at once. The fast paths read the same set, so
 * the screen never moves early on a request Q will answer in place.
 */
export const ANSWERED_IN_PLACE: ReadonlySet<QNavigateDestination> = new Set([
  "CRM_PIPELINE",
  "RELATIONSHIPS",
]);

/**
 * The Q Workspace mode (plan §4: the `workspace` flag, off / labs / on,
 * under the CQ_WORKSPACE_MODE kill switch). W1 owns the flag; this policy
 * only reads it.
 */
export type WorkspaceMode = "off" | "labs" | "on";

/**
 * Whether a page request is answered in place first, with the page offered.
 *
 * DECISIONS 71 (owner, 6 Nov 2026) amends N1: in the Q Workspace Q may
 * move the page pane on its own, model-led (the NAVIGATION_DECISION step
 * decides MOVE / OFFER / STAY, with the hard constraints in code). So with
 * the workspace on (labs or on), a SHOW request is not held back for an
 * offer here. With it off -- today's app, the default -- N1 stands as it
 * was (plan §4: old paths stay until the new path is proven).
 */
export function offeredFirst(
  request: PageRequest | null,
  workspace: WorkspaceMode = "off",
): boolean {
  if (workspace !== "off") return false;
  return (
    request?.kind === "PAGE" &&
    request.mode === "SHOW" &&
    request.target.kind === "DESTINATION" &&
    ANSWERED_IN_PLACE.has(request.target.destination)
  );
}

/**
 * N1: whether any sentence plainly asks to GO somewhere ("take me to my
 * pipeline", "open it"), by the page reader's own verb. A move the turn
 * reader read without such a sentence ("where's my pipeline?") is
 * optional, so it is offered where Q can answer in place.
 */
export function asksToGoExplicitly(text: string): boolean {
  return text.split(/(?<=[.!?])\s+/u).some((sentence) => {
    const said = withoutLeadIn(selfCorrected(sentence)).replace(/[.!?]+$/u, "");
    const verb = PAGE_VERB.exec(said);
    return verb !== null && modeOfVerb(verb) === "GO";
  });
}

export type OfferReply = "OPEN" | "STAY";

const STAY_REPLY =
  /^(?:(?:no+|nope|nah)(?:\s+thanks?(?:\s+you)?)?[\s,]*)?(?:(?:i'?ll|let'?s|we'?ll|i'?d\s+rather|i\s+want\s+to|i'?d\s+like\s+to)\s+)?(?:stay(?:\s+(?:here|put|on\s+this\s+page|where\s+i\s+am))?|not\s+now|not\s+yet|keep\s+me\s+here|maybe\s+later|later)?(?:[\s,]*thanks?(?:\s+you)?)?$/iu;
const OPEN_REPLY =
  /^(?:(?:yes|yeah|yep|yup|sure|ok|okay|alright|please|definitely|absolutely|go\s+ahead|do\s+it|sounds\s+good)\b[\s,]*)*(?:(?:please\s+)?(?:open(?:\s+(?:it|that|it\s+up|that\s+up|them|there))?|take\s+me\s+(?:there|to\s+it)|go(?:\s+there)?|let'?s\s+go(?:\s+there)?|show\s+me|do\s+it|go\s+ahead)(?:\s+please)?)?$/iu;

/**
 * N1: a short reply to Q's offer to open a page -- "yes, open it", "sure",
 * "stay here", "no thanks". Null for anything else (a question, a new
 * request), which the answer handles as any other turn. Read only when
 * Q's last answer carries the offer. Navigation is harmless and
 * reversible, so this is a reply to an offer, never an approval: nothing
 * here reaches the Approval Engine. Audit 2026-11-13 item 1: kept before
 * the reader as a documented closed set (anchored, 60 characters or less).
 */
export function offerReplyOf(text: string): OfferReply | null {
  const said = text
    .trim()
    .toLowerCase()
    .replace(/[’]/gu, "'")
    .replace(/[.!?…]+/gu, " ")
    .replace(/\s+/gu, " ")
    .replace(/^(?:hey\s+q|ok\s+q|q)[,\s]+/u, "")
    .trim();
  if (said.length === 0 || said.length > 60) return null;
  if (STAY_REPLY.test(said)) return "STAY";
  if (OPEN_REPLY.test(said)) return "OPEN";
  return null;
}

/** Words that only frame a page's name. */
const FRAME = /\b(?:page|screen|tab|section|view|area)\b/giu;
const PAGE_WORD = /\b(?:page|screen|tab|section)\s*$/iu;

function normalise(object: string, keepOwner = false): string {
  const framed = object
    .toLowerCase()
    .replace(/[’]/gu, "'")
    .replace(/[^\p{L}\p{N}&' ]+/gu, " ")
    .replace(/\b(?:please|for me|now|again|then|real quick|quickly)\b/gu, " ")
    .replace(FRAME, " ")
    .replace(/\s+/gu, " ")
    .trim();
  // "your companies" is a page's own name; "my settings" is Settings.
  const bare = keepOwner
    ? framed.replace(/^(?:the|a|an)\s+/u, "")
    : framed
        .replace(/^(?:the|my|our|your|a|an)\s+/u, "")
        .replace(/^(?:the|my|our|your)\s+/u, "");
  return bare.replace(/\s+(?:the|a)$/u, "").trim();
}

const HOME =
  /^(?:(?:can|could)\s+you\s+)?(?:take\s+me|go|bring\s+me)\s+(?:back\s+)?home(?:\s+please)?$/iu;

/** "team on work" / "work's team" -> also "work team". */
function candidates(key: string): readonly string[] {
  const out = [key];
  const on = /^(.+?)\s+(?:on|in|of|under|from)\s+(?:the\s+|my\s+)?(.+)$/u.exec(
    key,
  );
  if (on?.[1] !== undefined && on[2] !== undefined) {
    out.push(`${on[2]} ${on[1]}`, on[1]);
  }
  const owned = /^(.+?)'s\s+(.+)$/u.exec(key);
  if (owned?.[1] !== undefined && owned[2] !== undefined) {
    out.push(`${owned[1]} ${owned[2]}`);
  }
  return out;
}

/** Words that take a request back or put it off: never acted on early. */
const TAKEN_BACK =
  /\b(?:no\s+wait|wait|don'?t|do\s+not|not\s+(?:now|yet)|never\s*mind|cancel|stop|actually|hold\s+on|instead|rather)\b/iu;

/**
 * RECOVERY-2026-10 (C7): the sentence takes its own request back ("open
 * discover... no wait"). Here, beside the page reader, so the browser and
 * the Q API read it with the same code.
 */
export function takenBack(text: string): boolean {
  const corrected = selfCorrected(text);
  return corrected.length === 0 || TAKEN_BACK.test(corrected);
}

/**
 * Where a self-correction turns ("..., no, actually ...", "... sorry, ...",
 * "..., I mean ..."): what follows the last one is the request.
 */
const CORRECTION =
  /(?:[\s,.;:!?\u2014\u2026-]+|^)(?:(?:no+|nope)(?:\s*[,.;:!?\u2014\u2026-][\s,.;:!?\u2014\u2026-]*|\s+(?=actually|sorry|i\s+mean))(?:(?:actually|sorry|i\s+mean[t]?)\b)?|actually|sorry|i\s+mean[t]?|(?:(?:no+|oh)[\s,]+)?wait(?=[\s,.;:!?\u2014\u2026-]+(?:open|go|take|show|bring|actually|i\s+mean)\b))\b[\s,.;:!?\u2014\u2026-]*/giu;
/** "Not Discover, Rehearsals" / "open not discover but rehearsals". */
const NOT_THIS =
  /^(?<lead>.*?)\bnot\s+(?:to\s+)?[^,;]+?(?:[,;]\s*|\s+but\s+)(?:but\s+)?(?:to\s+)?(?<rest>\S.*)$/iu;

/**
 * Founder acceptance (2026-10-10): "Open Discover, no, actually
 * Rehearsals" moved nowhere. A sentence that corrects itself asks for the
 * LAST place it names, never the first: the words after the last turn,
 * carrying the request's verb when they have none of their own ("Open
 * Rehearsals"). An empty string when nothing follows the turn (taken
 * back). Unchanged when it does not correct itself.
 */
export function selfCorrected(text: string): string {
  const said = text.trim();
  let last: { end: number; start: number } | null = null;
  for (const match of said.matchAll(CORRECTION)) {
    // A bare "no" turns the sentence only with a pause after it ("No
    // Limits Capital" is a name), and only after something was asked.
    if (match.index === 0 && match[0].trim().length === said.length) continue;
    last = { start: match.index, end: match.index + match[0].length };
  }
  let tail: string;
  if (last !== null && last.start > 0) {
    tail = said.slice(last.end);
  } else {
    const not = NOT_THIS.exec(withoutLeadIn(said));
    const lead = not?.groups?.["lead"]?.trim() ?? "";
    if (not === null || (lead.length > 0 && !PAGE_VERB.test(`${lead} x`))) {
      return said;
    }
    tail = not.groups?.["rest"] ?? "";
  }
  // Owner conversation 2026-10-24 (run 80da02af): "Yes. No, not Halyard.
  // Capital Q" kept "not Halyard" as the place, and Halyard was opened. A
  // leading "not X" names what they do not want; what follows it is the
  // correction.
  const request = withoutLeadIn(
    withoutLeadIn(tail.replace(/[.!?\u2026\s]+$/u, "")).replace(
      /^not\s+[^.,;!?]+(?:[.,;!?]+\s*|$)/iu,
      "",
    ),
  ).trim();
  if (request.length === 0) return "";
  // A take-back after the turn ("no, actually never mind") stays one.
  if (TAKEN_BACK.test(request)) return request;
  return PAGE_VERB.test(request) ? request : `Open ${request}`;
}

/**
 * Spoken lead-ins before the request itself ("Okay, open discover.", "Um,
 * so take me to Halyard"). RECOVERY-2026-10 (C, GPT-Live 2026-10-09): voice
 * transcripts nearly always start with one, and the readers below read the
 * request from its first word, so every such sentence was left unread.
 * Only interjections: "can you" / "please" / "hey Q" are read by PAGE_VERB.
 */
const LEAD_IN =
  /^(?:(?:okay|ok|alright|all\s+right|right|so|um+|uh+|erm*|hmm+|yeah|yes|well|now|and|great|cool|perfect|thanks|thank\s+you)\b[\s,.!?;:\-\u2014\u2026]*)+/iu;

/** The words with spoken lead-ins removed. */
export function withoutLeadIn(text: string): string {
  return text.trim().replace(LEAD_IN, "").trim();
}

const COMPANY_DOCUMENTS =
  /^(?:the\s+)?(?:documents?|docs|files)\s+(?:for|of|from|at)\s+(?:the\s+)?\p{Lu}/u;

/**
 * A request to open a page, or null when the words are not one (a record
 * by name, a question, anything else). UNKNOWN only when they named a
 * page ("... page") in plain lower-case words Capital Q has no page for:
 * a proper name ("the Tensorgate page") is a record, for the tools.
 */
export function pageRequestOf(text: string): PageRequest | null {
  const said = withoutLeadIn(selfCorrected(text)).replace(/[.!?]+$/u, "");
  if (said.length === 0 || said.length > 160) return null;
  if (HOME.test(said)) {
    return { kind: "PAGE", target: d("HOME"), mode: "GO" };
  }
  const verb = PAGE_VERB.exec(said);
  const object = verb?.[1]?.trim();
  if (verb === null || object === undefined || object.length === 0) {
    return null;
  }
  const mode = modeOfVerb(verb);
  // Owner 2026-10-15: "show me a map of where Tensorgate is" asks for a
  // drawing, answered where they are; it names no page to go to.
  if (isDrawingObject(object) || asksForDrawing(said)) return null;
  const key = normalise(object);
  if (key.length === 0) return null;
  // "the files of Tensorgate" is that company's data room, a record
  // (named-record-request.ts), not the person's own Documents page.
  if (COMPANY_DOCUMENTS.test(object)) return null;
  for (const candidate of [
    ...candidates(normalise(object, true)),
    ...candidates(key),
  ]) {
    const target = PAGE_NAMES[candidate];
    if (target !== undefined) return { kind: "PAGE", target, mode };
  }
  const bare = object.replace(PAGE_WORD, "").trim();
  // "show me that section", "open this page": a pointer back at what Q
  // just said (a Daily story, a card), never the name of a missing page
  // (live 2026-10-11: "there's no 'that' page").
  if (/^(?:that|this|it|these|those|the\s+same|same)$/iu.test(bare)) {
    return null;
  }
  if (
    PAGE_WORD.test(object) &&
    !/'s\b|\b(?:for|of|with|about|between)\b/iu.test(object) &&
    !/\p{Lu}/u.test(bare.replace(/^(?:The|My|Our|Your)\s+/u, "")) &&
    key.split(" ").length <= 3
  ) {
    return { kind: "UNKNOWN", named: key };
  }
  return null;
}

/** Spoken fillers, never a word of a name. */
const HESITATION =
  /(^|[\s,;:])(?:u+m+|u+h+m*|e+r+m*|h+m+|m{2,})(?=[\s,.;:!?\u2026]|$)[\s,]*/giu;

/**
 * A spoken transcript's hesitations removed: fillers ("um", "uh", "erm")
 * and the pauses written as "..." mid-sentence. A full stop stays a
 * sentence end; only a pause is joined.
 */
export function withoutHesitations(text: string): string {
  return text
    .replace(HESITATION, "$1")
    .replace(/\s*(?:\.{2,}|\u2026)\s*(?=\S)/gu, " ")
    .replace(/\s*(?:\.{2,}|\u2026)\s*$/u, "")
    .replace(/\s+([,.;:!?])/gu, "$1")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

/**
 * Audit 2026-11-13 item 1 (pre-reader code lanes): what code may act on
 * before the turn reader runs is a closed set of exact, short requests,
 * kept for latency only (the screen moves in the same frame, with no model
 * call). Anything longer, or a second sentence, waits for the reading,
 * which reads navigation by meaning (GO / CONTEXT / OFFER_ONLY / NONE,
 * negation, destination, tab, the record referenced).
 */
export const SHORTCUT_MAX_CHARS = 60;

/**
 * The request's own words, as the shortcuts read them: self-corrected,
 * spoken lead-ins and end punctuation removed. Null when it is not one
 * short sentence (SHORTCUT_MAX_CHARS) or it takes itself back.
 */
export function shortcutWords(text: string): string | null {
  if (takenBack(text)) return null;
  const said = withoutLeadIn(selfCorrected(text)).replace(/[.!?]+$/u, "");
  if (said.length === 0 || said.length > SHORTCUT_MAX_CHARS) return null;
  return /[.!?;]\s+\S/u.test(said) ? null : said;
}

/** GO or SHOW by the request's verb (PAGE_VERB); null when it has none. */
export function verbModeOf(said: string): PageMode | null {
  const verb = PAGE_VERB.exec(said);
  return verb === null ? null : modeOfVerb(verb);
}

/**
 * The closed-set page shortcut: a go verb ("take me to", "open", "go to")
 * and one exact name from PAGE_NAMES, in one short sentence ("open
 * discover", "take me to my pipeline"). A show verb counts only for one
 * of their own surfaces ("show my pipeline", QA 2026-10-24) or when the
 * words call it a page ("show me the saved page"): "show me the
 * comparison" or "pull up the results" can as well mean what Q just made,
 * so the reading decides. A page Capital Q lacks (UNKNOWN) is the
 * reading's too (its NAVIGATE unknownScreen). Null: not the shortcut; the
 * turn is read.
 */
export function pageShortcutOf(
  text: string,
): Extract<PageRequest, { kind: "PAGE" }> | null {
  const said = shortcutWords(text);
  if (said === null) return null;
  const asked = pageRequestOf(text);
  if (asked?.kind !== "PAGE") return null;
  if (asked.mode === "GO") return asked;
  const object = (PAGE_VERB.exec(said)?.[1] ?? "").replace(
    /\s+(?:please|now|again|for\s+me)$/iu,
    "",
  );
  return PAGE_WORD.test(object) || /^(?:my|our)\s/iu.test(object)
    ? asked
    : null;
}

/**
 * Whether any sentence asks to go somewhere ("open ...", "take me to ...").
 * The browser asks the Q API about a record only then (live 2026-10-09:
 * 204 of 216 reads in twelve minutes were transcript pieces asking for
 * nothing).
 */
export function asksToGo(text: string): boolean {
  return text.split(/(?<=[.!?])\s+/u).some((sentence) => {
    const said = withoutLeadIn(sentence).replace(/[.!?]+$/u, "");
    const object = PAGE_VERB.exec(said)?.[1];
    // A map or a chart asked for is drawn here, never a move.
    return (
      object !== undefined &&
      !isDrawingObject(object.trim()) &&
      !asksForDrawing(said)
    );
  });
}

/** A sentence that says no, or says what they already see. */
const NOT_A_MOVE =
  /\b(?:don'?t|do\s+not|not|never|no|can'?t|cannot|won'?t|i'?m\s+(?:on|in|at|looking\s+at)|i\s+am\s+(?:on|in|at|looking\s+at)|i\s+(?:can\s+)?see)\b/iu;

function escaped(words: string): string {
  return words.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * RECOVERY-2026-10 (C, live 2026-10-09 14:35-14:47): whether the person's
 * own words name this page in a sentence that asks for it. The turn
 * reader is a model: it moved "I can't really see anything, so..." and
 * "I'm on Tensorgate's page, but I..." to Discover, and "Is there a
 * Tensorgate rehearsal here I can open" to Relationships. A move it reads
 * is followed only when a sentence names that page (any name in
 * PAGE_NAMES, singular or plural) and neither says no nor says what they
 * already see.
 */
export function wordsNamePage(text: string, target: PageTarget): boolean {
  if (
    target.kind === "DESTINATION" &&
    target.destination === "Q_PITCH" &&
    asksForPitch(text)
  ) {
    return true;
  }
  const names = Object.entries(PAGE_NAMES)
    .filter(([, named]) =>
      target.kind === "SETTINGS"
        ? named.kind === "SETTINGS" ||
          (named.kind === "DESTINATION" && named.destination === "SETTINGS")
        : named.kind === "DESTINATION" &&
          named.destination === target.destination,
    )
    .map(([name]) => name.replace(/s$/u, ""))
    .filter((name) => name.length > 1);
  if (names.length === 0) return false;
  const named = new RegExp(
    `\\b(?:${names.map(escaped).join("|")})(?:s|es|'s)?\\b`,
    "iu",
  );
  const ownedBy = new RegExp(
    `(\\S+)\\s+(?:${names.map(escaped).join("|")})(?:s|es|'s)?\\b`,
    "iu",
  );
  // A self-correction names only its last place: the model's move to the
  // one taken back ("Open Discover, no, actually Rehearsals") is not made.
  return selfCorrected(text)
    .split(/(?<=[.!?])\s+|\s*[,;]\s*(?:but|so|and)\s+/u)
    .some(
      (sentence) =>
        named.test(sentence) &&
        !NOT_A_MOVE.test(sentence) &&
        !(target.kind === "DESTINATION" && pageOfAnother(sentence, ownedBy)),
    );
}

/** "it's", "that's", "let's": a stem whose 's is a verb, not a possessor. */
const CONTRACTED =
  /^(?:it|that|what|let|here|there|where|who|how|he|she|this)['’]s$/iu;

/**
 * F5 (owner live test, 7 Nov 2026): "take me tensorgates profile" moved to
 * the person's OWN profile, because the page word alone confirmed the
 * reader's own-destination move. The word that owns the page name says
 * whose page it is: a third person ("their", "his", "her", "its") or a
 * possessive ("Tensorgate's", "Tensor Gates'", and the spoken "tensorgates")
 * is someone else's page -- that subject's record, never the person's own
 * destination. "my", "our", "the" or a verb before it is theirs.
 */
function pageOfAnother(sentence: string, ownedBy: RegExp): boolean {
  const owner = ownedBy.exec(sentence)?.[1]?.toLowerCase();
  if (owner === undefined) return false;
  if (/^(?:their|his|her|its|theirs)$/u.test(owner)) return true;
  if (/['’]s$|s['’]$/u.test(owner)) return !CONTRACTED.test(owner);
  // Spoken or typed without the apostrophe: a name ending in s right
  // before the page word ("tensorgates profile").
  return (
    owner.length >= 5 &&
    owner.endsWith("s") &&
    /^\p{L}+$/u.test(owner) &&
    !/(?:ss|us|is)$/u.test(owner)
  );
}

// Q Pitch v6 (live 2026-10-17: "Can you pitch Capital Q to me?" was read as
// Q_PITCH by TURN_READER v53 but this gate held it, since the tour has no
// page name in those words). v53 reads the tour from meaning in any
// language, so the gate does too: a sentence that asks Q to pitch,
// present, explain or walk through Capital Q (or "this platform"), or asks
// what Q can do, in English, French, Spanish, Portuguese, German, Italian
// or Swahili. Negations and "I'm on..." still do not move.
const L = "(?<!\\p{L})";
const PITCH_VERB = new RegExp(
  `${L}(?:pitch|present|demo|introduc|explain|walk\\s+(?:me|us)\\s+through|take\\s+(?:me|us)\\s+through|show\\s+(?:me|us)\\s+around|tour|overview|tell\\s+(?:me|us)\\s+about|what(?:'s|\\s+is)|présent|expliqu|montre|visite|c'est\\s+quoi|qu'est-ce\\s+que|expl[ií]ca|muestra|enseña|qué\\s+es|apresent|mostra|o\\s+que\\s+é|präsentier|vorstell|stell\\S*\\s.*vor|erklär|zeig|was\\s+ist|spieg|cos(?:'|a\\s+)è|che\\s+cos|(?:ni|tu|m)?elez|(?:ni|tu)?tambulish|(?:ni|tu)?onyesh|ni\\s+nini)`,
  "iu",
);
const NAMES_CAPITAL_Q = new RegExp(
  `${L}(?:capital\\s*q|q\\s+pitch|this\\s+(?:platform|product|app)|cette\\s+plateforme|esta\\s+plataforma|diese\\s+plattform|questa\\s+piattaforma|jukwaa\\s+hili)(?!\\p{L})`,
  "iu",
);
const WHAT_CAN_YOU_DO = new RegExp(
  `${L}(?:what\\s+(?:can|do)\\s+you\\s+do|que\\s+(?:peux|sais)-tu\\s+faire|qu'est-ce\\s+que\\s+tu\\s+(?:peux|sais)\\s+faire|qué\\s+puedes\\s+hacer|o\\s+que\\s+(?:você\\s+pode|podes|consegues)\\s+fazer|was\\s+kannst\\s+du|cosa\\s+(?:puoi|sai)\\s+fare|unaweza\\s+kufanya\\s+nini)`,
  "iu",
);
const NOT_A_PITCH = new RegExp(
  `${L}(?:pas|nicht|kein\\p{L}*|não|nao|non|usi|sitaki)(?!\\p{L})`,
  "iu",
);

function asksForPitch(text: string): boolean {
  return selfCorrected(text)
    .split(/(?<=[.!?])\s+/u)
    .some(
      (sentence) =>
        ((PITCH_VERB.test(sentence) && NAMES_CAPITAL_Q.test(sentence)) ||
          WHAT_CAN_YOU_DO.test(sentence)) &&
        !NOT_A_MOVE.test(sentence) &&
        !NOT_A_PITCH.test(sentence),
    );
}

/** What Q says for a page Capital Q does not have. */
export function cannotOpenLine(named: string): string {
  const plain = named.replace(/[^\p{L}\p{N}\s'&-]/gu, "").slice(0, 60);
  return plain.length === 0
    ? "I can't open that yet."
    : `I can't open that yet: there's no "${plain}" page in Capital Q.`;
}

const ORDINALS: Readonly<Record<string, number>> = {
  first: 1,
  "1st": 1,
  one: 1,
  "1": 1,
  second: 2,
  "2nd": 2,
  two: 2,
  "2": 2,
  third: 3,
  "3rd": 3,
  three: 3,
  "3": 3,
  fourth: 4,
  "4th": 4,
  four: 4,
  "4": 4,
  fifth: 5,
  "5th": 5,
  five: 5,
  "5": 5,
  sixth: 6,
  "6th": 6,
  six: 6,
  "6": 6,
  seventh: 7,
  "7th": 7,
  seven: 7,
  "7": 7,
  eighth: 8,
  "8th": 8,
  eight: 8,
  "8": 8,
  ninth: 9,
  "9th": 9,
  nine: 9,
  "9": 9,
  tenth: 10,
  "10th": 10,
  ten: 10,
  "10": 10,
  last: -1,
};

const ORDINAL =
  /^(?:(?:can|could|would)\s+you\s+|please\s+)*(?:open(?:\s+up)?|show\s+me|take\s+me\s+to|go\s+to|pull\s+up|bring\s+up|tell\s+me\s+(?:more\s+)?about|what\s+about|more\s+(?:on|about))\s+(?:the\s+)?(?:(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|1st|2nd|3rd|[4-9]th|10th)\s+(?:one|company|startup|card|business|result|option|investor|fund|firm|relationship|deal|application|row|item|entry)|(?:company|card|one)\s+number\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})|number\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}))(?:\s+(?:on|in|from)\s+(?:the|this|that|your|my)\s+(?:list|screen|cards?|ranking|results|pipeline|page|inbox|table))?(?:\s+(?:please|for me))?$/iu;

/** The position a turn points at ("the third company"), 1-based; -1 is last. */
export function ordinalOf(text: string): number | null {
  const said = text
    .trim()
    .replace(/[.!?]+$/u, "")
    .replace(/[’]/gu, "'");
  const match = ORDINAL.exec(said);
  if (match === null) return null;
  const word = (match[1] ?? match[2] ?? match[3] ?? "").toLowerCase();
  return ORDINALS[word] ?? null;
}

/** The answer cards on screen now: the newest answer that carried cards. */
export function cardsOnScreen(
  history: readonly QConversationMessage[],
): QAnswerCardsBlock | null {
  for (const message of [...history].reverse()) {
    if (message.role !== "Q") continue;
    const block = (message.blocks ?? []).find(
      (one): one is QAnswerCardsBlock => one.kind === "ANSWER_CARDS",
    );
    if (block !== undefined) return block;
  }
  return null;
}

/** The card "the third company on the list" means, from the cards on screen. */
export function cardAt(
  block: QAnswerCardsBlock,
  position: number,
): QAnswerCardsBlock["cards"][number] | null {
  const index = position === -1 ? block.cards.length - 1 : position - 1;
  return block.cards[index] ?? null;
}
