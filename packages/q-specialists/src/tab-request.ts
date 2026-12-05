import type {
  DeckSectionCode,
  QRecordPage,
  QRecordTab,
  QResultBlock,
  QScreenContext,
} from "@capital-q/contracts";

import { plausibleName } from "./plausible-name.js";
import { selfCorrected, shortcutWords, withoutLeadIn } from "./page-request.js";

/**
 * N2 (founder 2026-10-10): everything a page can do, Q home can do. A tab
 * or sub-tab of a page, asked for by its own name, read by code before any
 * model -- "open their team tab", "go to diligence", "show the calls tab",
 * "open Nixo's pitch deck", "the traction section of the deck".
 *
 * Only a closed list of tabs (`QRecordTab`) and deck sections is ever
 * produced; the words are matched, never passed through. Who the ask is
 * about -- a name, or the company on screen when none is said -- is the
 * caller's to resolve and authorise (open_page's own authorize step): this
 * file decides nothing about access.
 */

export type TabAsk = {
  readonly tab: QRecordTab;
  /** One section of Q's read of the deck ("the traction section of the deck"). */
  readonly subTab: DeckSectionCode | null;
  /**
   * The record as said ("Nixo"); null for a pronoun or no one -- the
   * company or investor on screen.
   */
  readonly name: string | null;
  /** The deck itself was asked for: it opens in its viewer at once. */
  readonly viewer: boolean;
  /**
   * Lane ov 2026-10-16: one section of the profile's Overview ("show me
   * Harbourline's market", "go to the go-to-market section"), by its key in
   * the founder profile's section list. Absent: none asked.
   */
  readonly section?: string | undefined;
};

const TAB_WORDS: readonly (readonly [QRecordTab, string])[] = [
  ["dataroom", "data\\s*room|diligence\\s+room"],
  ["deck", "(?:pitch\\s+)?deck"],
  ["elevator", "elevator(?:\\s+pitch)?"],
  ["team", "team"],
  ["diligence", "diligence"],
  ["calls", "calls?|call\\s+log"],
  ["messages", "messages|chat|conversation"],
  ["overview", "overview"],
];

const ANY_TAB = TAB_WORDS.map(([, words]) => `(?:${words})`).join("|");

const SECTION_WORDS: readonly (readonly [DeckSectionCode, string])[] = [
  ["VALUE_PROPOSITION", "value\\s+prop(?:osition)?"],
  ["GO_TO_MARKET", "go[\\s-]*to[\\s-]*market|gtm"],
  ["BUSINESS_MODEL", "business\\s+model"],
  ["COMPETITION", "competition|competitors|competitive\\s+landscape"],
  ["FINANCIALS", "financials?"],
  ["THE_ASK", "(?:the\\s+)?ask"],
  ["FOUNDERS", "founders?"],
  ["TRACTION", "traction"],
  ["PROBLEM", "problem"],
  ["SOLUTION", "solution"],
  ["MARKET", "market(?:\\s+size)?"],
  ["TEAM", "team"],
];
const ANY_SECTION = SECTION_WORDS.map(([, words]) => `(?:${words})`).join("|");

/**
 * Lane ov 2026-10-16: the profile Overview's sections, by the words people
 * use, keyed by the section's key in `FOUNDER_PROFILE_SECTIONS`
 * (@capital-q/founder-onboarding, the one versioned list; a web test
 * holds these keys equal to it). Longer phrases first: "why now" before
 * "now", "go-to-market" before "market". Words are matched, never passed
 * through.
 */
export const PROFILE_SECTION_WORDS: readonly (readonly [string, string])[] = [
  [
    "why_us_why_now",
    "why\\s+us\\??(?:[\\s,]+why\\s+now\\??)?|why\\s+now\\??|timing",
  ],
  [
    "go_to_market",
    "go[\\s-]*to[\\s-]*market(?:\\s+strategy)?|gtm|distribution",
  ],
  [
    "opportunity",
    "opportunity(?:\\s+(?:and|&)\\s+economics)?|economics|unit\\s+economics|market(?:\\s+size)?|traction|value\\s+prop(?:osition)?",
  ],
  ["business_model", "business\\s+model|revenue\\s+model|pricing"],
  ["how_it_works", "how\\s+it\\s+works|product"],
  ["competition", "competitive\\s+landscape|competition|competitors"],
  ["moats", "moats?|advantages?|defensibility|unfair\\s+advantage"],
  ["roadmap", "roadmap|milestones"],
  ["vision", "(?:our\\s+)?vision|mission"],
  ["problem", "(?:the\\s+)?problem"],
  ["solution", "solution"],
  ["team", "(?:our\\s+)?team|founders?"],
  ["ask", "(?:our\\s+|the\\s+)?ask|use\\s+of\\s+funds|raise"],
  ["closing", "closing(?:\\s+statement)?"],
];
const ANY_PROFILE_SECTION = PROFILE_SECTION_WORDS.map(
  ([, words]) => `(?:${words})`,
).join("|");

function profileSectionOf(word: string): string | null {
  for (const [key, words] of PROFILE_SECTION_WORDS) {
    if (new RegExp(`^(?:${words})$`, "iu").test(word.trim())) return key;
  }
  return null;
}

/**
 * The verbs that go to a place. "draft", "make", "create", "build" are not
 * among them, so "draft a deck" is never "open the deck".
 */
const GO_VERB =
  /^(?:(?:hey|ok|okay)\s+q[,\s]+)?(?:(?:can|could|would|will)\s+you\s+|please\s+|q[,\s]+)*(?:take\s+me\s+(?:back\s+)?(?:to|into)|bring\s+me\s+to|go\s+(?:back\s+)?to|navigate\s+to|switch\s+to|jump\s+to|head\s+to|open(?:\s+up)?|pull\s+up|bring\s+up|show(?:\s+me)?|let\s+me\s+see|view|(?:i\s+(?:want|need|would\s+like|'d\s+like)\s+to\s+)?(?:see|view|go\s+to|open|look\s+at))\s+(.+)$/iu;

/** A pronoun or a generic noun in place of a name: the record on screen. */
const NOT_A_RECORD =
  /^(?:it|its|their|theirs|his|her|hers|them|this|that|the|this\s+(?:company|investor|one|page)|that\s+(?:company|investor|one|page)|the\s+(?:company|investor)|(?:this|that|the)\s+(?:company|investor)['’]s)$/iu;

function tidy(text: string): string {
  return text
    .replace(/[’]/gu, "'")
    .replace(/\s+/gu, " ")
    .replace(/\s+(?:please|for me|now|again|here)$/iu, "")
    .replace(/[.!?]+$/u, "")
    .trim();
}

/** The one record a possessive or "for X" names, or null (pronoun, no one). */
function ownerOf(raw: string | undefined): string | null | undefined {
  if (raw === undefined) return null;
  const said = tidy(raw)
    .replace(/^(?:the|a|an)\s+/iu, "")
    .replace(/'s$/iu, "")
    .trim();
  if (said.length === 0 || NOT_A_RECORD.test(said)) return null;
  // "my" and "our" are the person's own prepared work, not a company's tab.
  if (/^(?:my|our)\b/iu.test(said)) return undefined;
  return plausibleName(said) ? said : undefined;
}

function tabOf(word: string): QRecordTab | null {
  for (const [tab, words] of TAB_WORDS) {
    if (new RegExp(`^(?:${words})$`, "iu").test(word.trim())) return tab;
  }
  return null;
}

function sectionOf(word: string): DeckSectionCode | null {
  for (const [section, words] of SECTION_WORDS) {
    if (new RegExp(`^(?:${words})$`, "iu").test(word.trim())) return section;
  }
  return null;
}

const SUFFIX = "(?:\\s+(?:tab|page|section|view))?";

const THEIR_DOCUMENTS =
  /^(?:their|its|this\s+company'?s|the\s+company'?s|that\s+company'?s)\s+(?:documents?|docs|files)$/iu;

function fromObject(rawObject: string): TabAsk | null {
  const object = tidy(rawObject);
  // Indefinite: "a deck", "some team", "my deck" are not a record's tab.
  if (/^(?:a|an|some|another|my|our)\s/iu.test(object)) return null;

  // Owner 2026-10-15: "open their documents" on a company's page is its
  // Data room tab. Only with a word pointing at the record on screen: "the
  // documents" and "my documents" stay the person's own Documents page.
  if (THEIR_DOCUMENTS.test(object)) {
    return { tab: "dataroom", subTab: null, name: null, viewer: false };
  }

  // One section of the deck: "the traction section of the deck", "the ask
  // in Nixo's deck", "the deck's market section".
  const section =
    new RegExp(
      `^(?:the\\s+)?(${ANY_SECTION})\\s+(?:slide|section|part|page)s?\\s+(?:of|in|from|on)\\s+(.+)$`,
      "iu",
    ).exec(object) ??
    new RegExp(
      `^(?:the\\s+)?(${ANY_SECTION})\\s+(?:of|in|from|on)\\s+(.+?['’]s\\s+(?:pitch\\s+)?deck|(?:the|their|its)\\s+(?:pitch\\s+)?deck)$`,
      "iu",
    ).exec(object);
  if (section !== null) {
    const sub = sectionOf(section[1] ?? "");
    const deck = tidy(section[2] ?? "");
    const owned = /^(.+?)'s\s+(?:pitch\s+)?deck$/iu.exec(deck);
    const plain = /^(?:(?:the|their|its)\s+)?(?:pitch\s+)?deck$/iu.test(deck);
    const name = ownerOf(owned?.[1]);
    if (sub === null || name === undefined || (owned === null && !plain)) {
      return null;
    }
    return { tab: "deck", subTab: sub, name, viewer: false };
  }
  const possessive = new RegExp(
    `^(?:the\\s+)?(?:pitch\\s+)?deck'?s?\\s+(${ANY_SECTION})${SUFFIX}$`,
    "iu",
  ).exec(object);
  if (possessive !== null) {
    const sub = sectionOf(possessive[1] ?? "");
    return sub === null
      ? null
      : { tab: "deck", subTab: sub, name: null, viewer: false };
  }

  // "Nixo's team tab", "Nixo's pitch deck".
  const owned = new RegExp(`^(.+?)'s\\s+(${ANY_TAB})${SUFFIX}$`, "iu").exec(
    object,
  );
  if (owned !== null) {
    const tab = tabOf(owned[2] ?? "");
    const name = ownerOf(owned[1]);
    if (tab === null || name === undefined) return null;
    return { tab, subTab: null, name, viewer: tab === "deck" };
  }
  // Lane S 2026-10-15 (audit: "show me their documents" was read as a
  // record named "their documents"): with a pronoun, a company's documents
  // are its data room, the record on screen. "my documents" is their own
  // Documents page and "the documents" says whose for neither.
  if (/^(?:their|its)\s+(?:documents?|docs|files)$/iu.test(object)) {
    return { tab: "dataroom", subTab: null, name: null, viewer: false };
  }
  // "the team tab", "diligence", "the deck for Nixo", "the data room of Nixo".
  const plain = new RegExp(
    `^(?:(?:the|their|its|his|her)\\s+)?(${ANY_TAB})${SUFFIX}(?:\\s+(?:for|of|at|with|from)\\s+(.+))?$`,
    "iu",
  ).exec(object);
  if (plain !== null) {
    const tab = tabOf(plain[1] ?? "");
    const name = ownerOf(plain[2]);
    if (tab === null || name === undefined) return null;
    return { tab, subTab: null, name, viewer: tab === "deck" };
  }
  return profileSectionAsk(object);
}

/**
 * Lane ov: a section of the profile's Overview. Only with a word that
 * makes it a place: "the go-to-market section", "Harbourline's market",
 * "the market section for Harbourline". A bare "the market" is a topic,
 * left to Q.
 */
function profileSectionAsk(object: string): TabAsk | null {
  const sectioned = new RegExp(
    `^(?:(?:the|their|its)\\s+)?(${ANY_PROFILE_SECTION})\\s+(?:section|part)(?:\\s+(?:for|of|at|on|in)\\s+(.+?))?(?:\\s+(?:of|on|in)\\s+(?:the|their|its)\\s+overview)?$`,
    "iu",
  ).exec(object);
  if (sectioned !== null) {
    const section = profileSectionOf(sectioned[1] ?? "");
    const name = ownerOf(sectioned[2]);
    if (section === null || name === undefined) return null;
    return { tab: "overview", subTab: null, name, viewer: false, section };
  }
  const owned = new RegExp(
    `^(.+?)'s\\s+(${ANY_PROFILE_SECTION})(?:\\s+(?:section|part))?$`,
    "iu",
  ).exec(object);
  if (owned !== null) {
    const section = profileSectionOf(owned[2] ?? "");
    const name = ownerOf(owned[1]);
    if (section === null || name === undefined) return null;
    return { tab: "overview", subTab: null, name, viewer: false, section };
  }
  return null;
}

/**
 * The tab (or deck section) a navigation request names, or null when the
 * words are not one. The last sentence that asks to go somewhere decides,
 * as for a record by its name (named-record-request.ts).
 */
export function tabAskOf(text: string): TabAsk | null {
  const sentences = selfCorrected(text)
    .split(/(?<=[.!?])\s+/u)
    .map((sentence) => withoutLeadIn(sentence).replace(/[.!?]+$/u, ""))
    .filter((sentence) => sentence.length > 0 && sentence.length <= 160);
  for (const sentence of [...sentences].reverse()) {
    const object = GO_VERB.exec(sentence)?.[1]?.trim();
    if (object === undefined || object.length === 0) continue;
    const found = fromObject(object);
    if (found !== null) return found;
  }
  // Owner 2026-10-17/20: "now the pitch deck", "and the data room" -- one
  // short sentence that is only a tab of the record on screen, with no
  // verb. Read by code, so the move needs no turn reading (it was read as
  // "make a deck", and every reading cost ~1.2 s before the tab moved).
  // Only the record's own tabs, never a name: whose tab is the screen's.
  if (sentences.length === 1) {
    const bare = BARE_TAB.exec(sentences[0] ?? "");
    const tab = bare === null ? null : tabOf(bare[1] ?? "");
    if (tab !== null) {
      return { tab, subTab: null, name: null, viewer: tab === "deck" };
    }
  }
  return null;
}

/** "Can you see the deck?" asks what Q can see, not to be taken there. */
const ASKS_WHAT_Q_SEES =
  /^(?:can|could|do|did)\s+you\s+(?:see|view|look\s+at)\b/iu;

/**
 * Audit 2026-11-13 item 1: the tab shortcut acted on before the turn
 * reader, for latency only (owner 2026-10-17/20: "open the data room", "now
 * the pitch deck" took 1.6-2 s behind a reading). One short sentence
 * (page-request.ts shortcutWords) naming a tab of the record on screen,
 * with no record named and no question about what Q sees. A named record's
 * tab is the record shortcut's (named-record-request.ts); anything else is
 * read (TURN_READER v87 navigation.tab).
 */
export function tabShortcutOf(text: string): TabAsk | null {
  const said = shortcutWords(text);
  if (said === null || ASKS_WHAT_Q_SEES.test(said)) return null;
  const ask = tabAskOf(said);
  return ask === null || ask.name !== null ? null : ask;
}

/**
 * A bare tab: "the pitch deck", "their data room", "the team tab". Not
 * messages or calls ("the conversation", "the call" are topics), and never
 * with an article that makes it a new thing ("a deck").
 */
const BARE_TAB =
  /^(?:the|their|its)\s+(data\s*room|diligence\s+room|(?:pitch\s+)?deck|elevator(?:\s+pitch)?|team|diligence|overview)(?:\s+tab)?(?:\s+(?:please|again))?$/iu;

const COMPANY_TAB_PAGE: Readonly<
  Record<"overview" | "elevator" | "dataroom" | "deck" | "team", QRecordPage>
> = {
  overview: "COMPANY",
  elevator: "COMPANY_ELEVATOR",
  dataroom: "COMPANY_DATA_ROOM",
  deck: "COMPANY_DECK",
  team: "COMPANY_TEAM",
};

/**
 * The record page a tab ask means when no name was said: the company or
 * investor organisation the screen shows. A request, never authority --
 * the caller opens it through open_page, which refuses what the person
 * could not open by hand. Null: nothing on screen has that tab.
 */
export function screenTabTarget(
  screen: QScreenContext | undefined,
  ask: Pick<TabAsk, "tab">,
): { readonly page: QRecordPage; readonly id: string } | null {
  if (screen === undefined) return null;
  const companyRoute =
    screen.route === "COMPANY" ||
    screen.route === "RELATIONSHIP_COMPANY" ||
    screen.route === "PITCH";
  // Lane ov 2026-10-16: on a company's profile, "the diligence tab" is the
  // profile's own Diligence tab; on a relationship page, the relationship's.
  if (
    ask.tab === "diligence" &&
    screen.route === "COMPANY" &&
    screen.companyId !== undefined
  ) {
    return { page: "COMPANY", id: screen.companyId };
  }
  if (
    ask.tab === "calls" ||
    ask.tab === "diligence" ||
    ask.tab === "messages" ||
    ask.tab === "deal"
  ) {
    if (companyRoute && screen.companyId !== undefined) {
      return {
        page:
          ask.tab === "messages"
            ? "RELATIONSHIP_COMPANY_MESSAGES"
            : "RELATIONSHIP_COMPANY",
        id: screen.companyId,
      };
    }
    return screen.route === "RELATIONSHIP_INVESTOR" &&
      screen.investorOrganisationId !== undefined
      ? {
          page:
            ask.tab === "messages"
              ? "RELATIONSHIP_INVESTOR_MESSAGES"
              : "RELATIONSHIP_INVESTOR",
          id: screen.investorOrganisationId,
        }
      : null;
  }
  return companyRoute && screen.companyId !== undefined
    ? { page: COMPANY_TAB_PAGE[ask.tab], id: screen.companyId }
    : null;
}

/** Where Q says it is going: "the team tab", "diligence", "the deck". */
export function tabPlace(ask: TabAsk): string {
  if (ask.subTab !== null) return "that part of the deck";
  if (ask.section !== undefined) return "that section of the overview";
  switch (ask.tab) {
    case "overview":
      return "the overview";
    case "elevator":
      return "the elevator pitch";
    case "dataroom":
      return "the data room";
    case "deck":
      return "the pitch deck";
    case "team":
      return "the team tab";
    case "messages":
      return "the chat";
    case "calls":
      return "the calls tab";
    case "diligence":
      return "diligence";
    case "deal":
      return "the deal tab";
  }
}

/**
 * The record Q last opened in this conversation, read as the screen it
 * put them on: "open Tensorgate's pitch deck", then "open their team tab"
 * means Tensorgate even when the client sent no screen (live 2026-10-10,
 * a text turn). A position, never authority: the tab is still opened
 * through open_page, which refuses what they could not open by hand.
 */
export function lastOpenedScreen(
  history: readonly {
    readonly role: string;
    readonly blocks?: readonly QResultBlock[] | undefined;
  }[],
): QScreenContext | undefined {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const message = history[i];
    if (message === undefined || message.role !== "Q") continue;
    for (const block of message.blocks ?? []) {
      if (
        block.kind !== "UI_INTENT" ||
        block.intent.kind !== "OPEN_RECORD_PAGE"
      ) {
        continue;
      }
      const { page, id } = block.intent;
      if (
        page === "COMPANY" ||
        page === "COMPANY_DECK" ||
        page === "COMPANY_TEAM" ||
        page === "COMPANY_ELEVATOR" ||
        page === "COMPANY_DATA_ROOM" ||
        page === "COMPANY_PITCH"
      ) {
        return { route: "COMPANY", companyId: id };
      }
      if (
        page === "RELATIONSHIP_COMPANY" ||
        page === "RELATIONSHIP_COMPANY_MESSAGES"
      ) {
        return { route: "RELATIONSHIP_COMPANY", companyId: id };
      }
      // v87: an investor organisation's own tabs are its relationship's
      // ("open Savanna", then "and the calls?"); open_page still decides.
      if (
        page === "RELATIONSHIP_INVESTOR" ||
        page === "RELATIONSHIP_INVESTOR_MESSAGES" ||
        page === "INVESTOR"
      ) {
        return {
          route: "RELATIONSHIP_INVESTOR",
          investorOrganisationId: id,
        };
      }
    }
  }
  return undefined;
}
