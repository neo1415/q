import {
  QOpenRecordPageIntentSchema,
  type QClientActionIntent,
  type QRecordPage,
  type QUiIntent,
} from "@capital-q/contracts";
import {
  MANAGER_SCREENS,
  ORGANISATION_SCREENS,
  screenEligible,
} from "@capital-q/q-tools";

import { openingLine, spokenRecordName } from "./references.js";
import {
  type NamedRecordFacet,
  type NamedRecordRequest,
  asksForRecordShortcut,
  cannotOpenPartLine,
  compactName,
  matchOwnCounterpart,
  misheardOwnCounterpart,
  namedRecordShortcutOf,
  notFoundLine,
  ownCounterpartWithin,
  pagesFor,
  plausibleName,
  whichOneLine,
} from "./named-record-request.js";
import { documentShortcutOf } from "./document-shortcut.js";
import { documentAskOf, type DocumentAsk } from "./instant-request.js";
import {
  offeredFirst,
  pageRequestOf,
  pageShortcutOf,
  takenBack,
} from "./page-request.js";
import { tabAskOf, type TabAsk } from "./tab-request.js";

/**
 * RECOVERY-2026-10 (C, founder 2026-10-09: "stupid fast"): where the
 * person's words go, read by code alone, with no model -- the same two
 * readers the answer uses (a page by its name, a record by its name), so
 * the screen can move the moment the sentence ends while Q's answer is
 * still being composed. The answer path runs the same functions, so the
 * two can never disagree about the target.
 */

export type OpenRecordIntent = Extract<
  QClientActionIntent,
  { kind: "OPEN_RECORD_PAGE" }
>;

/** A record by its name: opened, asked about, or not such a request. */
export type NamedRecordResolution =
  | {
      readonly kind: "OPEN";
      readonly intent: OpenRecordIntent;
      readonly page: QRecordPage;
      readonly said: string;
      readonly own: boolean;
      /** The record as Q says it ("Nixo"), for what is said after. */
      readonly name: string;
    }
  | { readonly kind: "ASK"; readonly said: string; readonly log: string }
  | null;

const FACET_OF_TAB: Readonly<Record<TabAsk["tab"], NamedRecordFacet>> = {
  overview: "PAGE",
  elevator: "ELEVATOR",
  dataroom: "DATA_ROOM",
  deck: "DECK",
  team: "TEAM",
  messages: "CHAT",
  calls: "RELATIONSHIP",
  diligence: "RELATIONSHIP",
  deal: "RELATIONSHIP",
};

/**
 * The record pages a tab is on, for their side, in the order tried (v87:
 * the reading names the tab by meaning; the pages follow from it, as for
 * a tab said by name): a company's tabs on its profile, messages on the
 * relationship's thread, calls, deal and diligence on the relationship.
 */
export function pagesForTab(
  tab: TabAsk["tab"],
  side: "INVESTOR" | "FOUNDER",
): readonly QRecordPage[] {
  return pagesFor(FACET_OF_TAB[tab], side);
}

/**
 * N2: the tab (and deck section) a request names, on a page that has it.
 * The page was authorised by open_page; the tab only selects a view of it,
 * so one the page lacks is simply not added (the contract says which).
 */
export function withTabs(
  intent: OpenRecordIntent,
  ask: Pick<TabAsk, "tab" | "subTab" | "viewer" | "section">,
): OpenRecordIntent {
  const candidate = QOpenRecordPageIntentSchema.safeParse({
    ...intent,
    tab: ask.tab,
    ...(ask.subTab === null ? {} : { subTab: ask.subTab }),
    ...(ask.section === undefined ? {} : { section: ask.section }),
    ...(ask.viewer ? { viewer: "OPEN" } : {}),
  });
  return candidate.success ? candidate.data : intent;
}

/**
 * The record a navigation request names, resolved against their own
 * relationships first (never guessing between two), opened through
 * `open` -- open_page's own authorize step -- or one truthful line.
 */
export async function resolveNamedRecord(input: {
  readonly text: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly counterpartNames: () => Promise<readonly string[]>;
  readonly open: (
    page: QRecordPage,
    name: string,
  ) => Promise<OpenRecordIntent | null>;
}): Promise<NamedRecordResolution> {
  // Audit 2026-11-13 item 1: only the closed-set shortcut is resolved here,
  // before any reading (namedRecordShortcutOf); "show me X", a longer
  // turn, a second sentence wait for the reading (its reference and
  // navigation intent). A tab of a named record is a part: it counts.
  if (!asksForRecordShortcut(input.text)) return null;
  // N2: "open Nixo's team tab" names a tab; the record is still Nixo.
  const tabAsk = tabAskOf(input.text);
  const namedTab = tabAsk?.name == null ? null : tabAsk;
  const asked: NamedRecordRequest | null =
    namedTab?.name == null
      ? namedRecordShortcutOf(input.text)
      : {
          name: namedTab.name,
          facet: FACET_OF_TAB[namedTab.tab],
          explicit: true,
        };
  if (asked === null) return null;
  const names = await input
    .counterpartNames()
    .catch(() => [] as readonly string[]);
  const direct = matchOwnCounterpart(asked.name, names);
  // Their own counterpart written inside the words (a transcript's spacing,
  // repeats and fillers around it) is that one record.
  const within =
    direct.kind === "NONE" ? ownCounterpartWithin(asked.name, names) : null;
  // R3: misheard by speech recognition ("TensorFlow" for their Tensorgate):
  // their own set only, high confidence only (else Q's answer asks).
  const misheard =
    direct.kind === "NONE" && within === null
      ? misheardOwnCounterpart(asked.name, names)
      : null;
  const found = within ?? misheard;
  const match = found === null ? direct : { kind: "ONE" as const, name: found };
  if (match.kind === "SEVERAL") {
    return { kind: "ASK", said: whichOneLine(match.names), log: "SEVERAL" };
  }
  // A lower-case name read from a company's part counts only when it is
  // one of their own (named-record-request.ts `ownOnly`); otherwise Q.
  if (asked.ownOnly === true && match.kind !== "ONE") return null;
  // Not one of theirs and not plainly a name: Q answers, nothing is quoted.
  if (
    match.kind === "NONE" &&
    (!asked.explicit || !plausibleName(asked.name))
  ) {
    return null;
  }
  const name = match.kind === "ONE" ? match.name : asked.name;
  // Acceptance 2026-11-04 (J6): "Ledgerline's pitch video" opened their
  // Ledgerfold, because only their own relationships were compared and
  // Ledgerfold is close by letters. A close own name is a guess at what
  // was meant; the name as said, when it reaches a different record they
  // may open (open_page's own name match, exact first), is what was meant.
  // Their name's leading words ("Halyard" for Halyard Security) are not a
  // guess.
  const guessed =
    match.kind === "ONE" &&
    !leadingWordsOf(asked.name, match.name) &&
    plausibleName(asked.name);
  for (const page of pagesFor(asked.facet, input.side)) {
    // Speed (batch 8): the guess and the name as said are opened together.
    const [intent, said] = await Promise.all([
      input.open(page, name).catch(() => null),
      guessed
        ? input.open(page, asked.name).catch(() => null)
        : Promise.resolve(null),
    ]);
    if (guessed) {
      if (said !== null && said.id !== intent?.id) {
        return {
          kind: "OPEN",
          intent: namedTab === null ? said : withTabs(said, namedTab),
          page,
          said: openingLine(page, asked.name),
          own: false,
          name: spokenRecordName(asked.name),
        };
      }
    }
    if (intent === null) continue;
    return {
      kind: "OPEN",
      intent: namedTab === null ? intent : withTabs(intent, namedTab),
      page,
      said: openingLine(page, name),
      own: match.kind === "ONE",
      name: spokenRecordName(name),
    };
  }
  return match.kind === "ONE"
    ? {
        kind: "ASK",
        said: cannotOpenPartLine(asked, name),
        log: "PART_UNAVAILABLE",
      }
    : {
        kind: "ASK",
        said: notFoundLine(asked, match.near),
        log: "NOT_FOUND",
      };
}

/** Whether the said name is the record's name or its leading words. */
function leadingWordsOf(said: string, recorded: string): boolean {
  const saidKey = compactName(said);
  const words = recorded
    .replace(/\([^)]*\)/gu, " ")
    .split(/\s+/u)
    .filter((word) => word.length > 0);
  for (let count = 1; count <= words.length; count += 1) {
    if (compactName(words.slice(0, count).join(" ")) === saidKey) return true;
  }
  return false;
}

export type FastNavigation =
  | {
      /** Move now: the screen performs this before Q has answered. */
      readonly kind: "NAVIGATE";
      readonly intent: Extract<
        QUiIntent,
        { kind: "NAVIGATE" | "OPEN_SETTINGS" | "OPEN_RECORD_PAGE" }
      >;
    }
  /** Not confident (a name meaning several, nothing found): Q's answer asks. */
  | { readonly kind: "LEAVE_TO_Q" };

/**
 * The fast path's decision. Only a confident, single target moves the
 * screen early; anything taken back, ambiguous or unknown is left to Q's
 * answer, which reads the same words with the same functions and asks.
 */
export async function resolveFastNavigation(input: {
  readonly text: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly counterpartNames: () => Promise<readonly string[]>;
  readonly open: (
    page: QRecordPage,
    name: string,
  ) => Promise<OpenRecordIntent | null>;
  /**
   * Lane 7: a document by its name, opened only when exactly one document
   * the person may open matches (the tools' own authorize steps) and its
   * title or type is the one asked (documentNamedExactly); null for none,
   * several, a near name or one they may not open. Absent: not read here.
   */
  readonly openDocument?:
    ((ask: DocumentAsk) => Promise<OpenRecordIntent | null>) | undefined;
  /**
   * Q-NAV: the role their own membership holds in the organisation they
   * act for, read on the server. An organisation screen is opened by code
   * only when the capability registry would offer it (screenEligible);
   * otherwise, or when absent, the words are left to Q, which says why.
   */
  readonly organisationRole?:
    (() => Promise<"OWNER" | "ADMIN" | "MEMBER" | null>) | undefined;
}): Promise<FastNavigation> {
  const text = input.text.trim();
  if (text.length === 0 || text.length > 300 || takenBack(text)) {
    return { kind: "LEAVE_TO_Q" };
  }
  // Audit 2026-11-13 item 1: a page moves early only by the closed-set
  // shortcut; any other page request ("show me the comparison") is read.
  const page = pageShortcutOf(text);
  if (page === null && pageRequestOf(text) !== null) {
    return { kind: "LEAVE_TO_Q" };
  }
  // N1: "show me my pipeline page" is answered where they are, with the
  // page offered; the screen does not move before Q has said what is there.
  if (offeredFirst(page)) return { kind: "LEAVE_TO_Q" };
  if (
    page?.kind === "PAGE" &&
    page.target.kind === "DESTINATION" &&
    (ORGANISATION_SCREENS.has(page.target.destination) ||
      MANAGER_SCREENS.has(page.target.destination))
  ) {
    const role =
      input.organisationRole === undefined
        ? null
        : await input.organisationRole().catch(() => null);
    if (
      !screenEligible(page.target.destination, {
        company: false,
        ownInvestorOrganisation: false,
        organisationRole: role,
      })
    ) {
      return { kind: "LEAVE_TO_Q" };
    }
  }
  if (page !== null) {
    return page.target.kind === "SETTINGS"
      ? {
          kind: "NAVIGATE",
          intent: { kind: "OPEN_SETTINGS", section: page.target.section },
        }
      : {
          kind: "NAVIGATE",
          intent: { kind: "NAVIGATE", destination: page.target.destination },
        };
  }
  // A document by its name is read before a record by its name, so
  // "Halyard's term sheet" never opens Halyard's page instead. Anything
  // but one authorised match is Q's to ask about; nothing is said here.
  // Audit item 1: only the closed-set document shortcut opens before the
  // reading (document-shortcut.ts); any other document ask is read.
  if (documentShortcutOf(text) === null && documentAskOf(text) !== null) {
    return { kind: "LEAVE_TO_Q" };
  }
  const document = documentShortcutOf(text);
  if (document !== null) {
    const opened =
      input.openDocument === undefined
        ? null
        : await input.openDocument(document).catch(() => null);
    return opened === null
      ? { kind: "LEAVE_TO_Q" }
      : { kind: "NAVIGATE", intent: opened };
  }
  const record = await resolveNamedRecord(input);
  return record?.kind === "OPEN"
    ? { kind: "NAVIGATE", intent: record.intent }
    : { kind: "LEAVE_TO_Q" };
}
