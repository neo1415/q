import { z } from "zod";

import { QLanguagePreferenceSchema } from "./conduct.js";
import { QUiActIntentSchema } from "./ui-act.js";
import { UuidSchema } from "../common/ids.js";
import { StageCodeSchema } from "../http/companies.js";
import { DeckSectionCodeSchema } from "../http/deck.js";
import {
  DISCOVER_FILTER_LIST_MAX,
  DiscoverRaiseFilterSchema,
} from "../http/discover-filters.js";
import { TaxonomyCanonicalCodeSchema } from "../http/taxonomy.js";
import { QEvidenceRefsSchema } from "./evidence-ref.js";
import type { QManifestTab } from "./screen-manifest.js";
import type { QVoiceChoice, QVoiceDestination } from "./voice.js";

/**
 * A known Capital Q UI action Q may suggest (doc 12 §70-71).
 *
 * Q proposes navigation; the client decides whether and how to perform it,
 * under the same permission checks the person would face clicking the same
 * thing. Every intent is a closed shape with identifier or enum parameters
 * only -- except OPEN_WEBSITE's validated http(s) URL, bounded below to the
 * person's own declared site. There is no general OPEN_URL, no RUN_SCRIPT,
 * no SET_HTML and no CALL_API, and a string that looks like JavaScript
 * inside a text field is text.
 *
 * Intents refer to companies rather than to a generic subject because these
 * are the screens that exist. Investor and relationship surfaces gain their
 * own intents when those screens do -- additively.
 */
export const Q_UI_INTENT_KINDS = [
  "OPEN_COMPANY",
  "SHOW_COMPARISON",
  "FOCUS_SECTION",
  "SHOW_EVIDENCE",
  "NAVIGATE",
  "SET_THEME",
  "RELOAD_PAGE",
  "OPEN_WEBSITE",
  "SET_Q_MOTION",
  "SET_VOICE",
  "SET_LANGUAGE",
  "SIGN_OUT",
  "OPEN_RECORD_PAGE",
  "OPEN_SETUP",
  "OPEN_SETTINGS",
  "SHOW_IN_Q_ROOM",
  "SHOW_CALENDAR_CONNECT",
  "DOCUMENT_ACT",
  "CARDS",
  // Q Workspace W1.5: Q opens or collapses the workspace panes.
  "LAYOUT_SET",
] as const;

export type QUiIntentKind = (typeof Q_UI_INTENT_KINDS)[number];

export const QUiIntentKindSchema = z.enum(Q_UI_INTENT_KINDS);

/**
 * Sections of the company surface a client knows how to focus. Bounded to
 * what the information architecture defines today (doc 17); a section name
 * is never free text.
 */
export const Q_UI_COMPANY_SECTIONS = [
  "OVERVIEW",
  "TEAM",
  "PITCH",
  "FINANCIALS",
  "CAPITAL_OBJECTIVE",
  "EVIDENCE",
  "DOCUMENTS",
] as const;

export type QUiCompanySection = (typeof Q_UI_COMPANY_SECTIONS)[number];

export const QUiCompanySectionSchema = z.enum(Q_UI_COMPANY_SECTIONS);

/** Companies in one comparison view. Matches the comparison block bound. */
export const Q_COMPARISON_SUBJECTS_MIN = 2;
export const Q_COMPARISON_SUBJECTS_MAX = 6;

export const QOpenCompanyIntentSchema = z
  .object({ kind: z.literal("OPEN_COMPANY"), companyId: UuidSchema })
  .strict();

export const QShowComparisonIntentSchema = z
  .object({
    kind: z.literal("SHOW_COMPARISON"),
    companyIds: z
      .array(UuidSchema)
      .min(Q_COMPARISON_SUBJECTS_MIN)
      .max(Q_COMPARISON_SUBJECTS_MAX),
  })
  .strict();

export const QFocusSectionIntentSchema = z
  .object({
    kind: z.literal("FOCUS_SECTION"),
    companyId: UuidSchema,
    section: QUiCompanySectionSchema,
  })
  .strict();

export const QShowEvidenceIntentSchema = z
  .object({
    kind: z.literal("SHOW_EVIDENCE"),
    evidenceRefs: QEvidenceRefsSchema.min(1),
  })
  .strict();

/**
 * Where a typed request may take the person (CQ-QACT-001): the platform's
 * own top-level surfaces, by name. A subset of the spoken destinations, so
 * a typed "take me to Discover" and a spoken one go to the same place
 * through the same route map; the setup and form hand-offs are the
 * interview's own and are not offered here. Never a path, never a URL.
 */
export const Q_NAVIGATE_DESTINATIONS = [
  "HOME",
  "PROFILE",
  "CAPITAL",
  "DISCOVER",
  "COMPANY_VISIBILITY",
  "RELATIONSHIPS",
  // R33: every page a person can open from the app's own navigation.
  "SETTINGS",
  "VERIFICATION",
  "PITCH",
  "COMPANY_INTEREST",
  // R30 #7: the Saved list (/discover/saved).
  "SAVED",
  // Founder direction 2026-09-30: "Q can take me anywhere".
  "INVESTORS",
  "SEARCH",
  "GATEWAY",
  "MEMORY",
  // Lead 2026-10-03: Settings → Usage, what Q used for them this month.
  "USAGE",
  "NEW_PITCH",
  // REHEARSE: the Rehearsals page (people to rehearse with, history).
  "REHEARSALS",
  // DOCS: their documents and brand kit.
  "DOCUMENTS",
  // DAILY: The Q Daily, their newspaper and its archive.
  "DAILY",
  // Results (admin spec §5): what their activity produced, with reports.
  "RESULTS",
  // QA 2026-10-02: the Passed list (/discover/passed).
  "PASSED",
  // follow-55: Discover's "Your companies" tab (/discover?tab=yours).
  "YOUR_COMPANIES",
  // WORK-58: Q's work page (what Q suggests, runs, needs and finished).
  "WORK",
  // voice-cards: every remaining page and tab, by its own name.
  "EXPLORE",
  "PEOPLE_SEARCH",
  "WORK_NEEDS",
  "WORK_PROGRESS",
  "WORK_DONE",
  "WORK_TEAM",
  "WORK_COST",
  // Owner 2026-10-15: a founder's own data room and deck.
  "OWN_DATA_ROOM",
  "OWN_DECK",
  "GATEQ_INBOX",
  "GATEQ_FIND",
  "GATEQ_CLAIM",
  "GATEQ_APPLICATIONS",
  "SAVED_COMPARE",
  "REVIEWS",
  "TOP_INVESTORS",
  // capital-tabs (2026-10-08): a founder's Capital page, by its tabs
  // (CAPITAL itself opens Overview).
  "CAPITAL_RAISE",
  "CAPITAL_READINESS",
  "CAPITAL_ACTION_PLAN",
  "CAPITAL_PLAN",
  "CAPITAL_INVESTORS",
  // Lane ov 2026-10-16: the CRM's Pipeline tab ("open the pipeline").
  "CRM_PIPELINE",
  // Q Pitch v6 (owner 2026-10-16): Q presents Capital Q itself, a guided
  // tour on the person's own workspace (track by their side).
  "Q_PITCH",
  // Work-board lane (2026-10-23): their own work board (/board), a Work
  // tab ("open my board").
  "BOARD",
  // Sweep 2026-10-29: the investor's mandate, by its own name.
  "MANDATE",
  // Q Workspace batch 2: Analytics (/analytics), founders and investors.
  "ANALYTICS",
  // Q-NAV (decisions 109 and 110): the organisation admin and its
  // sections, and the CRM's pipeline import. Who may be offered each is
  // the capability registry's (q-tools), by the sidebar's own rule.
  "ORGANISATION",
  "ORGANISATION_MEMBERS",
  "ORGANISATION_ROLES",
  "ORGANISATION_PLAN",
  "ORGANISATION_IMPORT",
  "ORGANISATION_ACTIVITY",
  "PIPELINE_IMPORT",
] as const satisfies readonly QVoiceDestination[];

export type QNavigateDestination = (typeof Q_NAVIGATE_DESTINATIONS)[number];

export const QNavigateDestinationSchema = z.enum(Q_NAVIGATE_DESTINATIONS);

/**
 * Q Workspace W3.1 (DECISIONS 71): where exactly on a page a move lands.
 * Additive and optional on NAVIGATE and OPEN_RECORD_PAGE: a move without
 * it lands where it always did. Every field is an identifier or a closed
 * value, never a path, a selector or text; the browser follows only the
 * ids its own route map and the page's own registered sections know, and
 * the page authorises every id server-side, as it does for a typed URL.
 *
 * Wire note: the intent schemas are strict, so a browser bundle older than
 * this field drops a frame that carries it (counted, the record re-read;
 * A5). Producers add `target` only where the workspace flag says the
 * browser has it, and `withoutNavigateTarget` gives the legacy shape.
 */
export const Q_NAVIGATE_POSITIONS = ["top", "section", "latest"] as const;
export const QNavigatePositionSchema = z.enum(Q_NAVIGATE_POSITIONS);
export type QNavigatePosition = z.infer<typeof QNavigatePositionSchema>;

/** A page's tab, by the key its own tab list uses ("looks-for", "dataroom"). */
export const QNavigateTabKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,31}$/u);

/**
 * A section of a page, by its `QSection` id (the screen manifest's section
 * slug; the W2 site map lists them). The page carries it as
 * `data-q-section` and answers `#section-<id>`.
 */
export const QNavigateSectionIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,39}$/u);

/**
 * Lane ov 2026-10-16: one section of a company profile's Overview (the
 * founder profile's standard sections, `FOUNDER_PROFILE_SECTIONS` in
 * @capital-q/founder-onboarding), by its key. An identifier, never text:
 * the list itself is versioned there, so the contract bounds the shape and
 * the browser follows only keys its own copy of the list has.
 */
export const QProfileSectionKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,47}$/u);

/** A deck's slides are numbered from 1; the bound is a sanity limit. */
export const Q_NAVIGATE_SLIDE_MAX = 500;

const QNavigateTargetDetailShape = {
  /** The page's tab to open (a page's own tab key). */
  tab: QNavigateTabKeySchema.optional(),
  /** A document to open in the page's viewer (data room, Documents). */
  documentId: UuidSchema.optional(),
  /** A deck slide to open the viewer at, 1-based. */
  slide: z.number().int().min(1).max(Q_NAVIGATE_SLIDE_MAX).optional(),
  /** A conversation thread on the page (the relationship's thread). */
  threadId: UuidSchema.optional(),
  /** One message in the thread to scroll to and mark. */
  messageId: UuidSchema.optional(),
  /** One section of the page to scroll to and mark. */
  sectionId: QNavigateSectionIdSchema.optional(),
  /**
   * A part within the page's tab (`?sub=`): a company Overview section by
   * its key ("raise", "financials") or a deck section by its code in
   * lower case ("use_of_funds"). The page follows only keys its own list
   * has. On a record page it stands in for the intent's own `section` /
   * `subTab`, never beside them.
   */
  sub: QProfileSectionKeySchema.optional(),
  /** One item on the page (a Board item) to scroll to and mark. */
  itemId: UuidSchema.optional(),
  /** Where the page lands: its top, the section, or the latest entry. */
  position: QNavigatePositionSchema.optional(),
} as const;

function sectionPositionNamesSection(target: {
  readonly position?: QNavigatePosition | undefined;
  readonly sectionId?: string | undefined;
}): boolean {
  return target.position !== "section" || target.sectionId !== undefined;
}

export const QNavigateTargetDetailSchema = z
  .object(QNavigateTargetDetailShape)
  .strict()
  .refine(sectionPositionNamesSection, {
    message: "position section names its section",
    path: ["sectionId"],
  });
export type QNavigateTargetDetail = z.infer<typeof QNavigateTargetDetailSchema>;

export const QNavigateIntentSchema = z
  .object({
    kind: z.literal("NAVIGATE"),
    destination: QNavigateDestinationSchema,
    /** W3.1: the exact place on the destination; absent = its top. */
    target: QNavigateTargetDetailSchema.optional(),
  })
  .strict();

/**
 * Client actions (R20/R33, founder live test 2026-09-27 #4): things the
 * app itself does in the person's browser, which Q now does when asked
 * instead of saying it cannot. Each comes only from a typed tool whose
 * authorize step allowed it for this run; the browser performs it through
 * the same code its own controls use.
 */
export const Q_THEME_CHOICES = ["light", "dark", "system"] as const;
export const QThemeChoiceSchema = z.enum(Q_THEME_CHOICES);
export type QThemeChoice = z.infer<typeof QThemeChoiceSchema>;

export const QSetThemeIntentSchema = z
  .object({ kind: z.literal("SET_THEME"), theme: QThemeChoiceSchema })
  .strict();

export const QReloadPageIntentSchema = z
  .object({ kind: z.literal("RELOAD_PAGE") })
  .strict();

export const Q_WEBSITE_URL_MAX_LENGTH = 2048;

/**
 * An http(s) URL, absolute, with no credentials in it. The one shape a
 * website Q opens may take; anything else (javascript:, data:, a relative
 * path, user:pass@host) fails here, on the server and again in the browser.
 */
export const QWebsiteUrlSchema = z
  .string()
  .trim()
  .max(Q_WEBSITE_URL_MAX_LENGTH)
  .refine((raw) => {
    try {
      const url = new URL(raw);
      return (
        (url.protocol === "https:" || url.protocol === "http:") &&
        url.hostname.length > 0 &&
        url.username === "" &&
        url.password === ""
      );
    } catch {
      return false;
    }
  }, "an absolute http(s) URL without credentials");

/**
 * Open a website in a new tab (opened with noopener and noreferrer).
 * Deliberately not a general OPEN_URL: the tool that produces it allows
 * only the person's own declared website (from their own company or
 * investor record) or an address they gave in their own words this turn.
 */
export const QOpenWebsiteIntentSchema = z
  .object({ kind: z.literal("OPEN_WEBSITE"), url: QWebsiteUrlSchema })
  .strict();

/** R33: Q's motion on this device, as the Settings control sets it. */
export const Q_MOTION_CHOICES = ["full", "calm", "off"] as const;
export const QMotionChoiceSchema = z.enum(Q_MOTION_CHOICES);
export type QMotionChoice = z.infer<typeof QMotionChoiceSchema>;

export const QSetQMotionIntentSchema = z
  .object({ kind: z.literal("SET_Q_MOTION"), motion: QMotionChoiceSchema })
  .strict();

/**
 * R33: which voice Q speaks in on this device, as the Settings control
 * sets it. The same two values as `Q_VOICE_CHOICES` (voice.ts), restated
 * because voice.ts reads this module's schemas at load time.
 */
/**
 * Multilingual Q: the language the person just chose by telling Q, already
 * saved by the server (set_q_language). The screen switches language and
 * direction at once, without a reload; Settings and every later reply read
 * the same saved choice.
 */
export const QSetLanguageIntentSchema = z
  .object({
    kind: z.literal("SET_LANGUAGE"),
    language: QLanguagePreferenceSchema,
  })
  .strict();
export type QSetLanguageIntent = z.infer<typeof QSetLanguageIntentSchema>;

export const QSetVoiceIntentSchema = z
  .object({
    kind: z.literal("SET_VOICE"),
    voice: z.enum(["FEMALE", "MALE"] satisfies readonly QVoiceChoice[]),
  })
  .strict();

/**
 * R33: sign out of this browser, through the same server action the Sign
 * out button submits (this session only; other devices keep theirs).
 */
export const QSignOutIntentSchema = z
  .object({ kind: z.literal("SIGN_OUT") })
  .strict();

/**
 * R33: open one record's own page by id: a company, or the person's
 * relationship with a company or an investor organisation. The browser
 * builds the path from its fixed route map; the page authorises the read
 * server-side, as it does for a typed URL.
 */
export const Q_RECORD_PAGES = [
  "COMPANY",
  "RELATIONSHIP_COMPANY",
  "RELATIONSHIP_INVESTOR",
  // The chat itself (founder report 2026-09-30: "open the chat for me").
  "RELATIONSHIP_COMPANY_MESSAGES",
  "RELATIONSHIP_INVESTOR_MESSAGES",
  // An investor organisation's own page (/investors/<id>).
  "INVESTOR",
  // A founder's rehearsal with that investor, played by Q (the Investor Twin).
  "INVESTOR_REHEARSAL",
  // REHEARSE: an investor's rehearsal with a company they are connected to.
  "COMPANY_REHEARSAL",
  // A rehearsal with a researched external person, organisation or agency
  // (the identity card's "Rehearse with them"); the id is its
  // externalPersonId. No account or relationship is needed.
  "EXTERNAL_REHEARSAL",
  // follow-55 (Zino, live 2026-10-04: "open the questions for…" opened the
  // Documents list): one of their own documents, by its artifact id, in
  // the shell's document viewer.
  "DOCUMENT",
  // follow-55: one company's item in Discover's "Your companies" tab, its
  // pitch when the company shares it with them.
  "COMPANY_PITCH",
  // R0 (Zino live 2026-10-06: "open the certificate of incorporation"):
  // one document in a company's data room, by its document id, opened in
  // the viewer where they are; `companyId` names the company.
  "DATA_ROOM_DOCUMENT",
  // Q room R2: a company profile's own tabs, by deep link.
  "COMPANY_ELEVATOR",
  "COMPANY_DATA_ROOM",
  "COMPANY_DECK",
  "COMPANY_TEAM",
  // Q room R2: one of Q's work items (its delegation), one capital round,
  // one GateQ application in the investor's inbox.
  "WORK_ITEM",
  "CAPITAL_ROUND",
  "GATEQ_APPLICATION",
  // P4: one Q Daily edition, at the exact story or section (`anchor`).
  // The id is the edition id; the Daily home is never the target when the
  // story is known.
  "DAILY_EDITION",
] as const;
export const QRecordPageSchema = z.enum(Q_RECORD_PAGES);
export type QRecordPage = z.infer<typeof QRecordPageSchema>;

/**
 * N2: the tabs of a record's page Q can select, a closed subset of the
 * screen manifest's tabs (`QManifestTabSchema`). Company profile tabs and
 * the relationship page's tabs; never free text.
 */
export const Q_COMPANY_PROFILE_TABS = [
  "overview",
  // Lane ov 2026-10-16: the profile's Diligence tab (questions, evidence,
  // risks); a relationship page has its own "diligence" tab too.
  "diligence",
  "elevator",
  "dataroom",
  "deck",
  "team",
] as const satisfies readonly QManifestTab[];
export const Q_RELATIONSHIP_TABS = [
  "messages",
  "calls",
  "diligence",
  // Q Workspace batch 3: the Deal tab (/relationships/.../deal).
  "deal",
] as const satisfies readonly QManifestTab[];
/** Both lists, each tab once ("diligence" is on both pages). */
export const Q_RECORD_TABS = [
  "overview",
  "diligence",
  "elevator",
  "dataroom",
  "deck",
  "team",
  "messages",
  "calls",
  "deal",
] as const satisfies readonly (
  (typeof Q_COMPANY_PROFILE_TABS)[number] | (typeof Q_RELATIONSHIP_TABS)[number]
)[];
export const QRecordTabSchema = z.enum(Q_RECORD_TABS);
export type QRecordTab = z.infer<typeof QRecordTabSchema>;

const COMPANY_PROFILE_PAGES: ReadonlySet<string> = new Set([
  "COMPANY",
  "COMPANY_ELEVATOR",
  "COMPANY_DATA_ROOM",
  "COMPANY_DECK",
  "COMPANY_TEAM",
]);
const RELATIONSHIP_PAGES: ReadonlySet<string> = new Set([
  "RELATIONSHIP_COMPANY",
  "RELATIONSHIP_INVESTOR",
  "RELATIONSHIP_COMPANY_MESSAGES",
  "RELATIONSHIP_INVESTOR_MESSAGES",
]);

const RECORD_TAB_PAGES: ReadonlySet<string> = new Set([
  ...COMPANY_PROFILE_PAGES,
  ...RELATIONSHIP_PAGES,
]);

/** Whether a tab belongs to a record page (a company's tab on a relationship is not one). */
export function recordPageHasTab(page: QRecordPage, tab: QRecordTab): boolean {
  if (COMPANY_PROFILE_PAGES.has(page)) {
    return (Q_COMPANY_PROFILE_TABS as readonly string[]).includes(tab);
  }
  if (RELATIONSHIP_PAGES.has(page)) {
    return (Q_RELATIONSHIP_TABS as readonly string[]).includes(tab);
  }
  return false;
}

/** An element id inside a Q Daily edition page (story or section). */
export const QDailyAnchorSchema = z
  .string()
  .regex(/^(?:story|section)-[A-Za-z0-9_-]{1,64}$/u);

export const QOpenRecordPageIntentSchema = z
  .object({
    kind: z.literal("OPEN_RECORD_PAGE"),
    page: QRecordPageSchema,
    id: UuidSchema,
    /** DATA_ROOM_DOCUMENT: the company whose data room holds it. */
    companyId: UuidSchema.optional(),
    /** DATA_ROOM_DOCUMENT: its title, as the data room lists it. */
    title: z.string().trim().min(1).max(200).optional(),
    /** N2: the page's tab to select ("open their team tab"). */
    tab: QRecordTabSchema.optional(),
    /** N2: a section of the pitch deck's read (a deck sub-tab). */
    subTab: DeckSectionCodeSchema.optional(),
    /** Lane ov: one section of the profile's Overview (the overview tab only). */
    section: QProfileSectionKeySchema.optional(),
    /** N2: open the deck in its viewer at once (the deck tab only). */
    viewer: z.literal("OPEN").optional(),
    /**
     * P4: DAILY_EDITION only -- the element id of the story or section in
     * the edition ("story-<id>", "section-<CODE>"); the page scrolls to
     * it and marks it.
     */
    anchor: QDailyAnchorSchema.optional(),
    /**
     * W3.1: the exact place on the record's page. The record's tab stays
     * `tab` (above); `target.tab` is for pages whose tabs are not record
     * tabs (an investor's page: "looks-for", "gate").
     */
    target: QNavigateTargetDetailSchema.optional(),
  })
  .strict()
  .refine(
    (intent) =>
      intent.target?.tab === undefined ||
      (intent.tab === undefined && !RECORD_TAB_PAGES.has(intent.page)),
    {
      message: "a record page's tab is `tab`, not `target.tab`",
      path: ["target", "tab"],
    },
  )
  .refine(
    (intent) =>
      intent.target?.sub === undefined ||
      (intent.section === undefined && intent.subTab === undefined),
    {
      message:
        "a part of the tab is `target.sub` or the intent's own, not both",
      path: ["target", "sub"],
    },
  )
  .refine(
    (intent) => intent.anchor === undefined || intent.page === "DAILY_EDITION",
    { message: "an anchor belongs to a Daily edition", path: ["anchor"] },
  )
  .refine(
    (intent) =>
      intent.page !== "DATA_ROOM_DOCUMENT" || intent.companyId !== undefined,
    { message: "a data-room document names its company", path: ["companyId"] },
  )
  .refine(
    (intent) =>
      intent.tab === undefined || recordPageHasTab(intent.page, intent.tab),
    { message: "that tab is not one of this page's", path: ["tab"] },
  )
  .refine(
    (intent) =>
      (intent.subTab === undefined && intent.viewer === undefined) ||
      intent.tab === "deck" ||
      (intent.tab === undefined && intent.page === "COMPANY_DECK"),
    {
      message: "a sub-tab and the viewer belong to the deck tab",
      path: ["subTab"],
    },
  )
  .refine(
    (intent) =>
      intent.section === undefined ||
      intent.tab === "overview" ||
      (intent.tab === undefined && intent.page === "COMPANY"),
    {
      message: "a profile section belongs to the overview tab",
      path: ["section"],
    },
  );

/**
 * W3.1: one target as a whole -- a page (a named destination or a record
 * page) plus where on it -- the shape the navigation decision (W4) returns
 * and the site map (W2) describes. `navigateTargetToIntent` turns it into
 * the NAVIGATE or OPEN_RECORD_PAGE a browser follows; `intentToNavigateTarget`
 * reads it back. A record page needs its `recordId`.
 */
export const QNavigateTargetSchema = z
  .object({
    page: z.union([QNavigateDestinationSchema, QRecordPageSchema]),
    /** The record's id, for a record page (company, relationship, ...). */
    recordId: UuidSchema.optional(),
    /** DATA_ROOM_DOCUMENT: the company whose data room holds it. */
    companyId: UuidSchema.optional(),
    ...QNavigateTargetDetailShape,
  })
  .strict()
  .refine(sectionPositionNamesSection, {
    message: "position section names its section",
    path: ["sectionId"],
  })
  .refine(
    (target) =>
      QRecordPageSchema.safeParse(target.page).success ===
      (target.recordId !== undefined),
    {
      message: "a record page, and only one, names its record",
      path: ["recordId"],
    },
  );
export type QNavigateTarget = z.infer<typeof QNavigateTargetSchema>;

type QNavigateTargetIntent =
  | z.infer<typeof QNavigateIntentSchema>
  | z.infer<typeof QOpenRecordPageIntentSchema>;

function detailOf(
  fields: Partial<Record<keyof typeof QNavigateTargetDetailShape, unknown>>,
): QNavigateTargetDetail | undefined {
  const detail: Record<string, unknown> = {};
  for (const key of Object.keys(QNavigateTargetDetailShape)) {
    const value = fields[key as keyof typeof QNavigateTargetDetailShape];
    if (value !== undefined) detail[key] = value;
  }
  if (Object.keys(detail).length === 0) return undefined;
  return QNavigateTargetDetailSchema.parse(detail);
}

/**
 * The intent a browser follows for a target, validated (throws on a target
 * the intent schemas refuse, e.g. a record tab its page does not have). A
 * record page's own tab (company, relationship) becomes the intent's `tab`.
 */
export function navigateTargetToIntent(
  target: QNavigateTarget,
): QNavigateTargetIntent {
  const parsed = QNavigateTargetSchema.parse(target);
  const { page, recordId, companyId, ...rest } = parsed;
  const record = QRecordPageSchema.safeParse(page);
  if (!record.success) {
    const destination = QNavigateDestinationSchema.parse(page);
    const detail = detailOf(rest);
    return QNavigateIntentSchema.parse({
      kind: "NAVIGATE",
      destination,
      ...(detail === undefined ? {} : { target: detail }),
    });
  }
  const recordTab =
    rest.tab !== undefined && RECORD_TAB_PAGES.has(record.data)
      ? rest.tab
      : undefined;
  const detail = detailOf(
    recordTab === undefined ? rest : { ...rest, tab: undefined },
  );
  return QOpenRecordPageIntentSchema.parse({
    kind: "OPEN_RECORD_PAGE",
    page: record.data,
    id: recordId,
    ...(companyId === undefined ? {} : { companyId }),
    ...(recordTab === undefined ? {} : { tab: recordTab }),
    ...(detail === undefined ? {} : { target: detail }),
  });
}

/**
 * The target an intent names (the inverse of `navigateTargetToIntent` for
 * the target fields; the deck sub-tab, viewer, profile section and Daily
 * anchor stay on the intent).
 */
export function intentToNavigateTarget(
  intent: QNavigateTargetIntent,
): QNavigateTarget {
  if (intent.kind === "NAVIGATE") {
    return { page: intent.destination, ...intent.target };
  }
  return {
    page: intent.page,
    recordId: intent.id,
    ...(intent.companyId === undefined ? {} : { companyId: intent.companyId }),
    ...intent.target,
    ...(intent.tab === undefined ? {} : { tab: intent.tab }),
  };
}

/**
 * The same intent without the W3.1 `target`: the shape a browser bundle
 * from before W3.1 accepts (it lands on the page, as before).
 */
export function withoutNavigateTarget<T extends QNavigateTargetIntent>(
  intent: T,
): T {
  if (intent.target === undefined) return intent;
  const { target: _target, ...legacy } = intent;
  return legacy as T;
}

/**
 * Setup reminders (founder directive 2026-09-27): take the person back to
 * their own unfinished setup. The journey comes from their own record on
 * the server, never from a model; the browser maps it to its fixed route.
 */
export const QOpenSetupIntentSchema = z
  .object({
    kind: z.literal("OPEN_SETUP"),
    journey: z.enum(["founder", "investor"]),
  })
  .strict();

/**
 * Q room R2: one section of Settings, or one of its own pages, by name
 * ("open my notification settings"). A closed list; the browser maps it to
 * its fixed route map.
 */
export const Q_SETTINGS_SECTIONS = [
  "account",
  "team",
  "appearance",
  "q",
  "speaking",
  "notifications",
  "connections",
  "billing",
  "privacy",
  "usage",
  "memory",
  "plan",
] as const;
export const QSettingsSectionSchema = z.enum(Q_SETTINGS_SECTIONS);
export type QSettingsSection = z.infer<typeof QSettingsSectionSchema>;

export const QOpenSettingsIntentSchema = z
  .object({
    kind: z.literal("OPEN_SETTINGS"),
    section: QSettingsSectionSchema,
  })
  .strict();
export type QOpenSettingsIntent = z.infer<typeof QOpenSettingsIntentSchema>;

/**
 * Q room R4: what Q can bring into the room as a card while it talks. The
 * model picks only the kind and the record id; the card's content is read
 * by the screen through the page's own reads, as the person, so a card is
 * never model-authored UI. SOURCES is the public sources this answer read
 * (no id): news and web results as cards.
 */
export const Q_ROOM_OBJECTS = [
  "COMPANY_PROFILE",
  "DATA_ROOM",
  "PITCH_DECK",
  "CHAT_WITH_COMPANY",
  "CHAT_WITH_INVESTOR",
  "WORK_PLAN",
  "CAPITAL_ROUND",
  "GATEQ_APPLICATION",
  "SOURCES",
  /**
   * Q room W5 (R8): a document Q made for them (a deck, one-pager or
   * memo), by its artifact id: the deck surface with page thumbnails,
   * placeholders marked, and the floating Upload button.
   */
  "Q_DOCUMENT",
  /**
   * Q.03/Q.04/Q.01 (2026-10-07): a founder's own readiness (what could
   * stop the raise, pillars in words), their action plan, and the
   * questions Q still wants answered. Founder-private; the id is their own
   * company's, resolved by the server, never the model.
   */
  "READINESS",
  "ACTION_PLAN",
  "FOLLOW_UPS",
  /**
   * Investor promises (2026-10-07). ASSUMPTIONS / EVIDENCE_BOARD: one
   * company's claims as this investor may see them (Q.07), by the
   * company's id. THESIS: the investor's own "how Q reads your thesis"
   * (Q.02); SAVED_COMPARISON: their saved companies side by side (Q.10);
   * INVESTOR_FIT: for a founder, investors by their published criteria
   * and gates (Q.05). The last three are the actor's own, resolved by the
   * server (the id is their own organisation's).
   */
  "ASSUMPTIONS",
  "EVIDENCE_BOARD",
  "THESIS",
  "SAVED_COMPARISON",
  "INVESTOR_FIT",
  /**
   * Overdeliver (2026-10-07). READINESS_BLUEPRINT: a founder's own
   * 3/6/12-month plan (Q.04; plan-gated, founder-private; the id is their
   * own company's, server-resolved). INVESTOR_LOOKS_FOR: for a founder, one
   * investor's public profile and published gate criteria with the
   * founder's own standing on each, and "Draft my application" (Q.05; the
   * id is the investor organisation's; never the private mandate).
   */
  "READINESS_BLUEPRINT",
  "INVESTOR_LOOKS_FOR",
  /**
   * Founder documents (2026-10-08). INVESTOR_REQUESTS: what investors
   * asked the founder's company for (documents and questions, each with
   * its state). DOCUMENT_ACCESS: who can see each of the company's
   * documents. Both are the founder's own company's, server-resolved (the
   * id is their own company's).
   */
  "INVESTOR_REQUESTS",
  "DOCUMENT_ACCESS",
] as const;
export const QRoomObjectSchema = z.enum(Q_ROOM_OBJECTS);
export type QRoomObject = z.infer<typeof QRoomObjectSchema>;

export const QShowInQRoomIntentSchema = z
  .object({
    kind: z.literal("SHOW_IN_Q_ROOM"),
    object: QRoomObjectSchema,
    /** The record; absent only for SOURCES. */
    id: UuidSchema.optional(),
    /**
     * The record's name as its own service gave it (never the model's
     * words), so the room can tell when the subject comes back.
     */
    title: z.string().trim().min(1).max(120),
  })
  .strict();
export type QShowInQRoomIntent = z.infer<typeof QShowInQRoomIntentSchema>;

/**
 * Q room R5: their Google Calendar is not connected, so Q says so, still
 * suggests times (from working hours in their zone, never checked against
 * any calendar), and offers the connect card right in the room. The card
 * runs the existing Google connect flow and comes back to the same page.
 * Display only: the times are suggestions; nothing is booked from here.
 */
export const QShowCalendarConnectIntentSchema = z
  .object({
    kind: z.literal("SHOW_CALENDAR_CONNECT"),
    reason: z.enum(["NOT_CONNECTED", "REVOKED"]),
    /** Who the call is with, as the relationship's own service named them. */
    counterpartName: z.string().trim().min(1).max(120).optional(),
    timeZone: z.string().max(64).nullable(),
    suggested: z
      .array(
        z
          .object({
            startsAt: z.string().max(40),
            endsAt: z.string().max(40),
            local: z.string().max(80),
          })
          .strict(),
      )
      .max(3),
  })
  .strict();
export type QShowCalendarConnectIntent = z.infer<
  typeof QShowCalendarConnectIntentSchema
>;

/**
 * Discover filters, set by asking ("show me only fintech in Nigeria";
 * lead-owned contract change, ux/discover-filters). Replaces the reader's
 * filters on their own screen, exactly as the filter sheet does. Sectors
 * travel as taxonomy canonical codes, because a model knows "fintech" and
 * not a node id; the browser resolves them against the vocabulary it lists
 * and drops what it cannot resolve. Narrowing a feed changes nothing
 * server-side and is undone from the same control.
 */
export const QSetDiscoverFiltersIntentSchema = z
  .object({
    kind: z.literal("SET_DISCOVER_FILTERS"),
    sectorCodes: z
      .array(TaxonomyCanonicalCodeSchema)
      .max(DISCOVER_FILTER_LIST_MAX),
    stageCodes: z.array(StageCodeSchema).max(DISCOVER_FILTER_LIST_MAX),
    countryCodes: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(DISCOVER_FILTER_LIST_MAX),
    raise: DiscoverRaiseFilterSchema.nullable(),
    raiseDisclosedOnly: z.boolean(),
    verifiedOnly: z.boolean(),
    hasPitch: z.boolean(),
  })
  .strict();
export type QSetDiscoverFiltersIntent = z.infer<
  typeof QSetDiscoverFiltersIntentSchema
>;

/**
 * Q working the screen the person is on (founder report 2026-09-30: "it
 * would be nice if it could even scroll for me... take me anywhere"):
 * scroll, go back, bring a section of the page into view, or open one of
 * the page's own dialogs. Every target is a fixed name the page defines;
 * a name the page does not have does nothing.
 */
export const Q_SCREEN_ACTS = [
  "SCROLL_TOP",
  "SCROLL_BOTTOM",
  "PAGE_DOWN",
  "PAGE_UP",
  "GO_BACK",
  "SHOW_SECTION",
  "OPEN_BOOK_CALL",
  "OPEN_REMINDER",
  // Discover's feed, through its own controls (founder report 2026-09-30):
  // the next or previous company, and Pass or Save on the one on screen.
  "NEXT_ITEM",
  "PREVIOUS_ITEM",
  "PASS_CURRENT",
  "SAVE_CURRENT",
] as const;
export const QScreenActSchema = z.enum(Q_SCREEN_ACTS);
export type QScreenAct = z.infer<typeof QScreenActSchema>;

export const Q_SCREEN_SECTIONS = [
  "history",
  "commitment",
  "next",
  "context",
  "objective",
  "relationships",
  "share",
  "applications",
] as const;
export const QScreenSectionSchema = z.enum(Q_SCREEN_SECTIONS);

export const QScreenActIntentSchema = z
  .object({
    kind: z.literal("SCREEN_ACT"),
    act: QScreenActSchema,
    section: QScreenSectionSchema.optional(),
  })
  .strict();
export type QScreenActIntent = z.infer<typeof QScreenActIntentSchema>;

/**
 * Q room W3 (R3): the document open in the Q room, worked by asking --
 * "next page", "go to page 3", "read it to me", "summarise it",
 * "download it", "close it". Every act names a fixed control of the
 * viewer; a document that is not open makes it do nothing. Reading,
 * summarising and downloading are the viewer's own, under the same signed,
 * permission-checked read the Data room tab uses.
 */
export const Q_DOCUMENT_ACTS = [
  "NEXT_PAGE",
  "PREVIOUS_PAGE",
  "GO_TO_PAGE",
  "READ_ALOUD",
  "STOP_READING",
  "SUMMARISE",
  "DOWNLOAD",
  "CLOSE",
] as const;
export const QDocumentActSchema = z.enum(Q_DOCUMENT_ACTS);
export type QDocumentAct = z.infer<typeof QDocumentActSchema>;
export const Q_DOCUMENT_PAGE_MAX = 10_000;

export const QDocumentActIntentSchema = z
  .object({
    kind: z.literal("DOCUMENT_ACT"),
    act: QDocumentActSchema,
    /** GO_TO_PAGE (required), READ_ALOUD (optional): 1-based. */
    page: z.number().int().min(1).max(Q_DOCUMENT_PAGE_MAX).optional(),
  })
  .strict()
  .refine(
    (intent) => intent.act !== "GO_TO_PAGE" || intent.page !== undefined,
    {
      message: "GO_TO_PAGE names a page",
    },
  );
export type QDocumentActIntent = z.infer<typeof QDocumentActIntentSchema>;

/**
 * Founder P5: clearing the Q page's temporary cards, by voice or click.
 * PRESENTATION ONLY: it hides cards on this device for the session and
 * restores them; it never approves, rejects, deletes or cancels anything
 * and calls no business API. Categories are the card families the Q page
 * fills up with; `name` is a spoken card name ("TensorGate"), matched
 * against the cards on screen, never an identifier.
 */
export const Q_CARD_ACTIONS = [
  "HIDE_ALL",
  "HIDE_CATEGORY",
  "HIDE_ONE",
  "RESTORE_ALL",
  "RESTORE_ONE",
] as const;
export const QCardActionSchema = z.enum(Q_CARD_ACTIONS);
export type QCardAction = z.infer<typeof QCardActionSchema>;

export const Q_CARD_CATEGORIES = [
  "NEEDS_YOU",
  "CONNECTION",
  "SOURCE",
  "RECOMMENDATION",
  "ANSWER",
] as const;
export const QCardCategorySchema = z.enum(Q_CARD_CATEGORIES);
export type QCardCategory = z.infer<typeof QCardCategorySchema>;
export const Q_CARD_NAME_MAX = 120;

export const QCardsIntentSchema = z
  .object({
    kind: z.literal("CARDS"),
    action: QCardActionSchema,
    category: QCardCategorySchema.optional(),
    name: z.string().trim().min(1).max(Q_CARD_NAME_MAX).optional(),
  })
  .strict()
  .refine((i) => i.action !== "HIDE_CATEGORY" || i.category !== undefined, {
    message: "HIDE_CATEGORY names a category",
  })
  .refine(
    (i) =>
      (i.action !== "HIDE_ONE" && i.action !== "RESTORE_ONE") ||
      i.name !== undefined,
    { message: "HIDE_ONE and RESTORE_ONE name a card" },
  );
export type QCardsIntent = z.infer<typeof QCardsIntentSchema>;

/**
 * Q Workspace W1.5 (DECISIONS 71): Q opens or collapses the Q pane and
 * the page pane ("hide the pages", "close the chat"), typed or spoken.
 * Layout is not an action: no approval (plan §7, class NONE). Emitted
 * only where the workspace flag is not off; a browser bundle from before
 * it drops a frame that carries it (strict union).
 */
export const Q_WORKSPACE_PANE_STATES = ["open", "collapsed"] as const;
export const QWorkspacePaneStateSchema = z.enum(Q_WORKSPACE_PANE_STATES);
export type QWorkspacePaneState = z.infer<typeof QWorkspacePaneStateSchema>;

export const QLayoutSetIntentSchema = z
  .object({
    kind: z.literal("LAYOUT_SET"),
    qPane: QWorkspacePaneStateSchema.optional(),
    pagePane: QWorkspacePaneStateSchema.optional(),
  })
  .strict()
  .refine(
    (intent) => intent.qPane !== undefined || intent.pagePane !== undefined,
    {
      message: "LAYOUT_SET names at least one pane",
    },
  );
export type QLayoutSetIntent = z.infer<typeof QLayoutSetIntentSchema>;

export const QClientActionIntentSchema = z.discriminatedUnion("kind", [
  QScreenActIntentSchema,
  QSetDiscoverFiltersIntentSchema,
  QOpenRecordPageIntentSchema,
  QSetThemeIntentSchema,
  QReloadPageIntentSchema,
  QOpenWebsiteIntentSchema,
  QSetQMotionIntentSchema,
  QSetVoiceIntentSchema,
  QSetLanguageIntentSchema,
  QSignOutIntentSchema,
  QOpenSetupIntentSchema,
  QOpenSettingsIntentSchema,
  QShowInQRoomIntentSchema,
  QShowCalendarConnectIntentSchema,
  QDocumentActIntentSchema,
  QCardsIntentSchema,
  // RECOVERY-2026-10: universal application control (ui-act.ts).
  QUiActIntentSchema,
  // Q Workspace W1.5.
  QLayoutSetIntentSchema,
]);
export type QClientActionIntent = z.infer<typeof QClientActionIntentSchema>;

/**
 * The model-facing names of the tools that produce a client action, so the
 * answer can tell a model these happen at once (not "for approval").
 */
export const Q_CLIENT_ACTION_TOOLS = [
  "set_theme",
  "reload_page",
  "open_website",
  "set_q_motion",
  "set_voice",
  "sign_out",
  "open_page",
  "control_screen",
  "continue_onboarding",
  "set_discover_filters",
  // Q room R4: a card in the Q room.
  "show",
  // Q room W3: the document open in the room.
  "control_document",
  // RECOVERY-2026-10: any registered control on the page (ui-act.ts).
  "operate_screen",
  // Q Workspace W1.5: the workspace's panes (LAYOUT_SET).
  "set_layout",
] as const;

/**
 * R33: the tools that change something of the person's own AT ONCE, at
 * their word, reversible from the page (Save, Unsave, Pass; declining a
 * waiting change). Not client actions (the server records them) and not
 * "for approval": the answer tells a model these happen when called.
 */
export const Q_INSTANT_ACTION_TOOLS = [
  // F4: the investor's own triage of their GateQ inbox, reversible there.
  "gateq_inbox_star",
  "gateq_inbox_archive",
  "gateq_inbox_label",
  "gateq_inbox_assign",
  "gateq_inbox_note",
  "gateq_reply_promise",
  // Decision 107: the person's own data download, for themselves only and
  // deleting nothing; deletion is never a Q action.
  "request_my_data_download",
  // F3: a saved startup search; never a mandate change.
  "save_startup_alert",
  "save_company",
  "unsave_company",
  "pass_company",
  // Undo pass (doc 19 §68), as the Passed list's button.
  "unpass_company",
  "decline_pending_proposal",
  "reassess_marketplace_readiness",
  "set_onboarding_reminders",
  // Lane ob1: their own answer to "may Q learn how you like to work?",
  // reversible in What Q remembers.
  "set_preference_learning",
  // A new version of their own private document; the earlier one is kept.
  "revise_my_document",
  // Q room W5: a typed edit of their own private draft, a new version.
  "edit_my_document",
  // The work board (owner 2026-10-23): their own items, revisioned with
  // their history kept; moved or removed back from the board itself.
  "my_board",
  // AUTO block (ADR 0030): inside an approved delegation, the person's own
  // word -- stop, a time they chose, away/back -- acts at once.
  "stop_q_work",
  // Recovery D6: stop one of Q's approved jobs (q.work.job.stop).
  "stop_q_job",
  "answer_q_work",
  "set_away",
  // DOCS: a suggestion filed for the person to confirm (applies nothing),
  // and their confirmed brand redrawn into a new version of their own
  // private document; the earlier one is kept.
  "suggest_brand_kit",
  "apply_my_brand",
  "illustrate_my_document",
  // XLSX-001: a spreadsheet of their data, filed as their own private
  // document (a new document; nothing shared or sent).
  "make_spreadsheet",
  // DAILY: how they receive The Q Daily, reversible in Settings.
  "set_q_daily_preferences",
  // Action parity (2026-10-02): the person's own word, as the control does.
  "request_q_daily",
  "dismiss_reminder",
  "set_notification_settings",
  "set_q_personality",
  "set_q_language",
  // Analytics (DECISIONS 72/74): their own viewing visibility, reversible.
  "set_viewing_privacy",
  // ADR 0050: their own speaking guide, versioned in Settings. (Removing it
  // deletes every version, so it is prepared for approval: RECOVERY-2026-10.)
  "set_my_speaking_guide",
  // meet-47: "Q, join this call" -- their word is the click; Q joins as
  // the same note-taker, with the same consent line, for both sides.
  "join_call",
  // Q.04/Q.01: ticking their own plan step (evidence still decides the
  // pillar), and answering or setting aside Q's question about their own
  // company through the interview's own commit.
  "mark_plan_step",
  "answer_q_question",
  "set_aside_q_question",
  // Deal close (2026-10-08): filing a report compiled from the record (a
  // new version; nothing changes on the record), and ticking their own
  // side's post-close checklist item.
  "relationship_report",
  "deal_checklist",
] as const;

/**
 * What a client-action tool returns once its authorize step allowed it:
 * the intent the answer carries to the screen, which the browser performs
 * as the answer arrives.
 */
export const QClientActionToolResultSchema = z
  .object({
    status: z.literal("SCREEN_WILL_DO_IT"),
    clientAction: QClientActionIntentSchema,
  })
  .strict();
export type QClientActionToolResult = z.infer<
  typeof QClientActionToolResultSchema
>;

export const QUiIntentSchema = z.discriminatedUnion("kind", [
  QOpenCompanyIntentSchema,
  QShowComparisonIntentSchema,
  QFocusSectionIntentSchema,
  QShowEvidenceIntentSchema,
  QNavigateIntentSchema,
  QSetThemeIntentSchema,
  QReloadPageIntentSchema,
  QOpenWebsiteIntentSchema,
  QSetQMotionIntentSchema,
  QSetVoiceIntentSchema,
  QSetLanguageIntentSchema,
  QSignOutIntentSchema,
  QOpenRecordPageIntentSchema,
  QOpenSetupIntentSchema,
  QSetDiscoverFiltersIntentSchema,
  QScreenActIntentSchema,
  QOpenSettingsIntentSchema,
  QShowInQRoomIntentSchema,
  QShowCalendarConnectIntentSchema,
  QDocumentActIntentSchema,
  QCardsIntentSchema,
  QUiActIntentSchema,
  QLayoutSetIntentSchema,
]);

export type QUiIntent = z.infer<typeof QUiIntentSchema>;
