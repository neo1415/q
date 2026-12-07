import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  APP_ACTIONS,
  PERSON_ACTIONS,
  qCapabilityId,
} from "@capital-q/app-actions";
import {
  Q_CAPABILITIES,
  Q_CONTROL_CATALOG,
  Q_CONTROL_KIND_ACTS,
} from "@capital-q/q-tools";

import {
  collectControls,
  generatedFiles,
  kindActs,
  REPO_ROOT,
} from "../../../scripts/capability-parity/lib.mjs";

/**
 * R20/R33 parity: every HTTP route a person's action reaches, in the
 * application API and the Q API, and every page of the web app, is either
 * something Q can do (a capability id in the registry) or exempt with the
 * reason it is not. A new route or page that is neither fails here, so a
 * feature cannot ship that Q silently cannot do.
 *
 * Routes are read from the source (the `app.<method>(<path>` call sites),
 * so this runs without composing either service. The key is
 * `<app>/<file> <METHOD> <path expression>` exactly as written.
 *
 * An exemption is a stated reason why a route is not a person's action
 * (transport, webhook, public or anonymous surface, reference data, the Q
 * conversation itself) or cannot be a tool (a file download, a consent).
 * There is no backlog: a person's action without a Q capability fails.
 */

type Coverage = { readonly capability: string } | { readonly exempt: string };

const cap = (capability: string): Coverage => ({ capability });
const exempt = (reason: string): Coverage => ({ exempt: reason });

const HEALTH = exempt("liveness/readiness probe; not a person's action");
const ONBOARDING_SETUP = exempt(
  "account and organisation setup happens once, inside onboarding (the ADR 0016 loop and its own tools)",
);
const REFERENCE = exempt(
  "reference data the forms read (taxonomy); Q reads taxonomy through its own tools",
);
const Q_TRANSPORT = exempt(
  "the Q conversation's own transport (runs, messages, events, voice): Q is the one using it",
);
const WEBHOOK = exempt(
  "provider webhook or OAuth callback: called by Google/Cloudflare/Postmark, never by a person",
);
const PUBLIC = exempt(
  "public or anonymous surface (Q Card by handle/code, GateQ applicant): no signed-in Q session",
);
const PLAYER = exempt(
  "the video player's own signed playback, captions and (ADR 0047) signed download link: bytes go browser <-> CDN; Q reads transcripts with get_pitch_moment and sets downloads with set_pitch_sharing",
);
const DOWNLOAD = exempt(
  "a document's render or file download (PDF/PPTX, slides, a version), linked from its card; Q lists documents (list_my_documents) and the card carries the downloads",
);

// ADMIN block
const OPERATIONS_CONSOLE = exempt(
  "Capital Q's operations console (ADR 0033): platform operators only, step-up for writes; never Q's to act on, never a tenant's",
);
// end ADMIN block
const PUBLIC_SITE = exempt(
  "the public website's published pages (pricing, FAQ, legal, landing): anonymous, read-only, no Q session",
);

const ROUTE_COVERAGE: Readonly<Record<string, Coverage>> = {
  // ---- apps/api ---------------------------------------------------------
  'api/app.ts GET "/health/live"': HEALTH,
  'api/app.ts GET "/health/ready"': HEALTH,

  // The work board (owner 2026-10-23): read by Q's my_board (LIST); its
  // writes are declared actions (board.item.*), generated routes.
  "api/http/board.ts GET BOARD_PATH": cap("tool.my_board"),

  "api/http/capital-objectives.ts GET base": cap("tool.get_capital_objective"),
  "api/http/capital-objectives.ts GET `${base}${CAPITAL_OBJECTIVE_CURRENT_SEGMENT}`":
    cap("tool.get_capital_objective"),
  "api/http/capital-objectives.ts GET byId": cap("tool.get_capital_objective"),

  // BIZ-008 meetings, reminders, notifications.
  "api/http/schedule.ts GET RELATIONSHIP_MEETINGS_PATH":
    cap("tool.list_schedule"),
  "api/http/schedule.ts POST RELATIONSHIP_MEETING_SLOTS_PATH": cap(
    "tool.find_meeting_times",
  ),
  // The CRM week: the person's own busy times, the same read as free times.
  "api/http/schedule.ts POST RELATIONSHIP_MEETING_AVAILABILITY_PATH": cap(
    "tool.find_meeting_times",
  ),
  "api/http/schedule.ts GET MEETING_BRIEF_PATH": cap("tool.list_schedule"),
  "api/http/schedule.ts GET REMINDERS_PATH": cap("tool.list_schedule"),
  "api/http/schedule.ts GET NOTIFICATIONS_PATH": exempt(
    "the notices panel's own feed of what already happened (a reminder due, an invite, a brief ready); Q reads the calls and reminders behind them with list_schedule",
  ),
  "api/http/schedule.ts POST NOTIFICATIONS_READ_PATH": exempt(
    "the read marker the notices panel records as notices are seen; not something a person asks for",
  ),
  // AUTO (ADR 0030): Web Push and notification settings.
  "api/http/push.ts GET PUSH_KEY_PATH": exempt(
    "the browser's own push subscription handshake (the public VAPID key); a device setting, not something Q does",
  ),
  "api/http/push.ts PUT PUSH_SUBSCRIPTION_PATH": exempt(
    "subscribing this device to pushes needs the browser's own permission prompt; only the person's tap can do it",
  ),
  "api/http/push.ts POST PUSH_SUBSCRIPTION_REMOVE_PATH": exempt(
    "unsubscribing this device from pushes is the browser's own device setting",
  ),
  "api/http/push.ts GET NOTIFICATION_SETTINGS_PATH": exempt(
    "the notification settings switches, shown in Settings and the notices panel",
  ),
  "api/http/push.ts POST PUSH_DEVICES_PATH": exempt(
    "the installed app registering its own push token after the operating system's permission prompt; only the device can do it",
  ),
  "api/http/push.ts DELETE PUSH_DEVICE_PATH": exempt(
    "the installed app unregistering its own push token on sign-out; a device setting, not something Q does",
  ),

  // R34 relationship chat.
  "api/http/chat.ts GET RELATIONSHIP_MESSAGES_PATH": cap("tool.list_messages"),
  "api/http/chat.ts POST RELATIONSHIP_MESSAGES_READ_PATH": exempt(
    "the read receipt the chat screen records as messages come into view; not something a person asks for",
  ),
  "api/http/chat.ts GET RELATIONSHIP_MESSAGE_ATTACHMENT_PATH": exempt(
    "a shared file's download to the browser from the chat; Q names shared files through list_messages",
  ),
  "api/http/chat.ts GET CHAT_UNREAD_PATH": exempt(
    "the unread badge the app shell polls; Q reads the messages themselves with list_messages",
  ),
  "api/http/companies.ts POST COMPANIES_PATH": ONBOARDING_SETUP,
  "api/http/companies.ts GET `${COMPANIES_PATH}/:companyId`":
    cap("tool.get_company"),
  "api/http/companies.ts GET `${COMPANIES_PATH}/:companyId${COMPANY_MARKETPLACE_READINESS_SEGMENT}`":
    cap("tool.read_my_record"),
  "api/http/companies.ts POST `${COMPANIES_PATH}/:companyId${COMPANY_MARKETPLACE_READINESS_ASSESS_SEGMENT}`":
    cap("tool.reassess_marketplace_readiness"),
  "api/http/companies.ts GET `${COMPANIES_PATH}/:companyId${COMPANY_NETWORK_PREVIEW_SEGMENT}`":
    cap("tool.read_my_record"),

  // A company's profile from Discover (2026-10-02; ADR 0041): Q reads a
  // company with get_company; the photo and the deck are file reads.
  "api/http/company-profile.ts GET `${base}${COMPANY_PROFILE_SEGMENT}`":
    cap("tool.get_company"),
  "api/http/company-profile.ts GET `${base}${COMPANY_PROFILE_PHOTO_SEGMENT}`":
    exempt(
      "the avatar's image: a redirect to a short-lived signed photo URL, bytes browser <-> storage; Q names the company instead",
    ),
  "api/http/company-profile.ts GET `${base}${COMPANY_PROFILE_LOGO_SEGMENT}`":
    exempt(
      "the avatar's logo when there is no photo: the image URL from the company's own website; Q names the company instead",
    ),
  "api/http/company-profile.ts GET `${base}${COMPANY_PROFILE_DECK_DOWNLOAD_SEGMENT}`":
    DOWNLOAD,

  // Overnight A3-A7: the profile's Data room and Pitch deck tabs, read by Q
  // with its own read tools; opening a file is a signed read.
  "api/http/company-material.ts GET `${base}${COMPANY_DATA_ROOM_SEGMENT}`": cap(
    "tool.read_company_data_room",
  ),
  "api/http/company-material.ts GET `${base}${COMPANY_DATA_ROOM_OPEN_SEGMENT}`":
    DOWNLOAD,
  "api/http/company-material.ts GET `${base}${COMPANY_DECK_SEGMENT}`": cap(
    "tool.read_company_deck",
  ),
  "api/http/company-material.ts GET `${base}${COMPANY_DECK_OPEN_SEGMENT}`":
    DOWNLOAD,
  "api/http/company-material.ts GET `${base}${COMPANY_FOUNDER_SEGMENT}`":
    cap("tool.get_company"),
  // Mobile page loaders (5 Dec 2026): the founders in one read, and the
  // reader's own standing beside the profile; Q reads both with get_company.
  "api/http/company-material.ts GET `${base}${COMPANY_FOUNDERS_SEGMENT}`":
    cap("tool.get_company"),
  "api/http/company-profile-viewer.ts GET `${COMPANIES_PATH}/:companyId${COMPANY_PROFILE_VIEWER_SEGMENT}`":
    cap("tool.get_company"),
  // Investor promises (2026-10-07): each screen read is a Q tool too.
  "api/http/company-material.ts GET `${base}${COMPANY_ASSUMPTIONS_SEGMENT}`":
    cap("tool.company_assumptions"),
  // Founder documents (2026-10-08): the requests inbox and who can see each
  // document are read_my kinds; an investor's own questions and the
  // answers ride on the assumptions board.
  "api/http/company-material.ts GET `${base}${COMPANY_REQUESTS_SEGMENT}`":
    cap("tool.read_my"),
  "api/http/company-material.ts GET `${base}${COMPANY_QUESTIONS_SEGMENT}`": cap(
    "tool.company_assumptions",
  ),
  "api/http/company-material.ts GET DOCUMENT_ACCESS_PATH": cap("tool.read_my"),
  "api/http/company-material.ts GET FOLDER_ACCESS_PATH": cap("tool.read_my"),
  // ownroom-2 (2026-10-21): the owner's room as one investor sees it, a
  // read_my kind like who can see each document.
  "api/http/company-material.ts GET `${base}${COMPANY_DATA_ROOM_PREVIEW_SEGMENT}`":
    cap("tool.read_my"),
  "api/http/gateq.ts GET GATEQ_INVESTOR_GATES_PATH": cap(
    "tool.find_prospective_investors",
  ),
  "q-api/http/investor-promises.ts GET FIT_COMPARE_PATH":
    cap("tool.fit_compare"),
  "q-api/http/investor-promises.ts GET FIT_THESIS_PATH": cap(
    "tool.thesis_reading",
  ),

  "api/http/company-team.ts GET `${base}${COMPANY_TEAM_ME_SUFFIX}`": cap(
    "tool.read_my_record",
  ),
  "api/http/company-team.ts GET `${base}${COMPANY_FOUNDER_PROFILE_ME_SUFFIX}`":
    cap("tool.read_my_record"),
  "api/http/company-team.ts GET `${base}${COMPANY_TEAM_FACTS_SUFFIX}`": cap(
    "tool.read_my_record",
  ),

  // E: Explore browses the same eligible slate as Discover.
  "api/http/explore.ts GET DISCOVERY_EXPLORE_PATH": cap("navigate.DISCOVER"),
  "api/http/explore.ts GET DISCOVERY_EXPLORE_RELATED_PATH":
    cap("navigate.DISCOVER"),
  "api/http/explore.ts GET DISCOVERY_EXPLORE_SEARCH_PATH": cap(
    "tool.search_companies",
  ),
  "api/http/discovery.ts GET DISCOVERY_COMPANIES_PATH": cap(
    "tool.discovery_slate",
  ),
  "api/http/discovery.ts GET DISCOVERY_INVESTORS_PATH": cap(
    "tool.find_prospective_investors",
  ),
  // Founders' videos (ADR 0021): browsed on Discover's second tab.
  "api/http/discovery.ts GET DISCOVERY_INVESTOR_PATH": cap(
    "offer.connection_request",
  ),
  // The investor's published Q Card, read on their page (brief 2).
  "api/http/discovery.ts GET DISCOVERY_INVESTOR_CARD_PATH": cap(
    "offer.connection_request",
  ),
  "api/http/discovery.ts GET DISCOVERY_INVESTOR_PHOTO_PATH": exempt(
    "the avatar's image on a Q investor reference: a redirect to a short-lived signed logo URL, bytes browser <-> storage; Q names the investor instead",
  ),
  // The Discover row of their own companies' pitches (2026-10-02).
  "api/http/discovery.ts GET DISCOVERY_YOUR_COMPANIES_PATH":
    cap("navigate.DISCOVER"),
  "api/http/discovery.ts GET DISCOVERY_NETWORK_PITCHES_PATH":
    cap("navigate.DISCOVER"),

  "api/http/documents.ts GET sessionById": cap("offer.document_upload"),
  "api/http/documents.ts GET DOCUMENTS_PATH": cap(
    "tool.list_uploaded_documents",
  ),
  // P3: the owner's own file from the documents page (a download).
  "api/http/documents.ts GET `${DOCUMENTS_PATH}/:documentId${DOCUMENT_FILE_SEGMENT}`":
    DOWNLOAD,
  "api/http/documents.ts GET `${DOCUMENTS_PATH}/:documentId`": cap(
    "tool.list_uploaded_documents",
  ),

  "api/http/gateq-apply.ts POST GATEQ_APPLY_START_PATH": PUBLIC,
  "api/http/gateq-apply.ts GET GATEQ_APPLY_SESSION_PATH": PUBLIC,
  "api/http/gateq-apply.ts POST GATEQ_APPLY_TURN_PATH": PUBLIC,
  "api/http/gateq-apply.ts POST GATEQ_APPLY_INTERVIEW_OPEN_PATH": PUBLIC,
  "api/http/gateq-apply.ts POST GATEQ_APPLY_SUBMIT_PATH": PUBLIC,
  // F1: the GateQ form, the same anonymous applicant surface.
  "api/http/gateq-apply.ts POST GATEQ_APPLY_ANSWERS_PATH": PUBLIC,
  // GateQ slice 1: the applicant's contact, its code, their own transcript
  // and the pre-submit coverage check; the same anonymous applicant surface.
  "api/http/gateq-apply.ts POST GATEQ_APPLY_CONTACT_PATH": PUBLIC,
  "api/http/gateq-apply.ts POST GATEQ_APPLY_CONTACT_CONFIRM_PATH": PUBLIC,
  "api/http/gateq-apply.ts GET GATEQ_APPLY_TRANSCRIPT_PATH": PUBLIC,
  "api/http/gateq-apply.ts GET GATEQ_APPLY_COVERAGE_PATH": PUBLIC,
  // C3: the applicant's own video interview session (guest credential) and
  // the provider's bridge (per-session bearer), no signed-in actor.
  "api/http/gateq-video.ts GET GATEQ_APPLY_VIDEO_PATH": PUBLIC,
  "api/http/gateq-video.ts POST GATEQ_APPLY_VIDEO_PATH": PUBLIC,
  "api/http/gateq-video.ts POST GATEQ_APPLY_VIDEO_END_PATH": PUBLIC,
  "api/http/gateq-video.ts POST GATEQ_VIDEO_BRIDGE_PATH": WEBHOOK,
  // G3: the provider's room events (joined, left, ended), signed by a
  // per-session token in the path; the room's clock, not a person.
  "api/http/gateq-video.ts POST `${GATEQ_VIDEO_EVENTS_PATH}/:token`": WEBHOOK,
  // Directive 2026-11-14 item 4: the applicant's voice-only interview
  // (guest credential) and the speech provider's think bridge (per-line
  // bearer), no signed-in actor.
  "api/http/gateq-voice.ts GET GATEQ_APPLY_VOICE_PATH": PUBLIC,
  "api/http/gateq-voice.ts POST GATEQ_APPLY_VOICE_PATH": PUBLIC,
  "api/http/gateq-voice.ts POST GATEQ_APPLY_VOICE_END_PATH": PUBLIC,
  "api/http/gateq-voice.ts POST `${GATEQ_VOICE_BRIDGE_PATH}/chat/completions`":
    WEBHOOK,
  // B12: the applicant's interview modes, by the same guest credential.
  "api/http/gateq-interview-options.ts GET GATEQ_APPLY_INTERVIEW_MODES_PATH":
    PUBLIC,
  // B12: a draft's interview options, read on the Gateway page, where Q
  // offers it; the change is the app action gateway.interview_options.set.
  "api/http/gateq-interview-options.ts GET GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH":
    cap("offer.gateway_mandate"),
  ...Object.fromEntries(
    [
      "POST GATEQ_GATEWAYS_PATH",
      "GET GATEQ_GATEWAYS_PATH",
      "GET GATEQ_GATEWAY_PATH",
      "GET GATEQ_GATEWAY_VERSIONS_PATH",
      "POST GATEQ_GATEWAY_VERSIONS_PATH",
      "PUT GATEQ_GATEWAY_VERSION_PATH",
      "POST GATEQ_GATEWAY_PUBLISH_PATH",
      "POST GATEQ_GATEWAY_QUALIFY_PATH",
      "GET GATEQ_GATEWAY_APPEARANCE_PATH",
    ].map((route) => [
      `api/http/gateq.ts ${route}`,
      exempt(
        "GateQ gateway administration is opened from the Gateway page with one press; a Q tool for editing its rules comes later",
      ),
    ]),
  ),
  "api/http/gateq.ts GET GATEQ_PUBLIC_GATEWAY_PATH": PUBLIC,
  // Mobile page loaders item 15: the GateQ pages' reads. Their own gateway
  // and its rules are read where Q offers the mandate (the Gateway page);
  // the applicant's own form start is the GateQ form's, as its list is.
  "api/http/gateq-own-reads.ts GET GATEQ_OWN_GATEWAY_PATH": cap(
    "offer.gateway_mandate",
  ),
  "api/http/gateq-own-reads.ts GET GATEQ_OWN_GATEWAY_POLICY_PATH": cap(
    "offer.gateway_mandate",
  ),
  "api/http/gateq-own-reads.ts GET GATEQ_PUBLIC_GATEWAY_ME_PATH": exempt(
    "the signed-in founder's own GateQ form start (prefill, documents, whether they applied), read on the gateway's page",
  ),
  // Brand from website: the open gateway's stored logo bytes, anonymous.
  "api/http/gateq.ts GET GATEQ_PUBLIC_GATEWAY_LOGO_PATH": PUBLIC,
  // The same bytes for the gateway's own people while it is paused.
  "api/http/gateq.ts GET GATEQ_GATEWAY_APPEARANCE_LOGO_PATH": exempt(
    "the image the Gate tab's settings preview draws for the gateway's own people; an <img> source, not an action, and Q brands the gateway through gateway.appearance.set",
  ),
  "api/http/gateq.ts POST GATEQ_APPLY_MATERIALS_PATH": exempt(
    "the founder ticking their own documents in the GateQ form, at the moment they press Send; consent belongs on that screen",
  ),
  // GateQ resume (14 Nov): the founder's own draft document ticks, saved and
  // read back so they survive a new browser. Carries the application's guest
  // credential, which no Q session holds; sharing still happens only at Send.
  "api/http/gateq.ts GET GATEQ_APPLY_MATERIALS_SELECTION_PATH": exempt(
    "a signed-in founder reading back their own draft document ticks on the GateQ form; it carries the application's guest credential, which no Q session holds",
  ),
  "api/http/gateq.ts PUT GATEQ_APPLY_MATERIALS_SELECTION_PATH": exempt(
    "a signed-in founder saving their own draft document ticks on the GateQ form; nothing is shared until Send, and it carries the guest credential no Q session holds",
  ),
  "api/http/gateq.ts POST GATEQ_APPLY_ACCOUNT_START_PATH": exempt(
    "a signed-in founder starting, or reopening their own unsent, GateQ application on the gateway screen; it returns the guest credential the form then uses, which no Q session holds",
  ),
  "api/http/gateq.ts POST GATEQ_APPLY_CONTACT_ACCOUNT_PATH": exempt(
    "a signed-in founder confirming their own contact on the GateQ application screen; it carries the applicant's guest credential, which no Q session holds",
  ),
  "api/http/gateq.ts GET GATEQ_GATEWAY_APPLICATIONS_PATH": exempt(
    "the organisation reading applications submitted to its own gateway, on its gateway page",
  ),
  // F4: the GateQ inbox. Q reads it through its triage tool.
  "api/http/gateq.ts GET GATEQ_INBOX_PATH": cap("tool.gateq_inbox_triage"),
  "api/http/gateq.ts GET GATEQ_INBOX_ITEM_PATH": cap("tool.gateq_inbox_triage"),
  "api/http/gateq.ts GET COMPANY_CLAIMABLE_PATH": cap("offer.find_my_startup"),
  // P14: the claim's work-email code, and the claims waiting on a company.
  "api/http/gateq.ts POST COMPANY_CLAIM_CONFIRM_PATH": exempt(
    "a one-time code from the claimant's own inbox, typed on the claim screen; Q never holds it",
  ),
  "api/http/gateq.ts GET COMPANY_CLAIM_REQUESTS_PATH": exempt(
    "a company's admins reading who claimed their company, on Settings → Team",
  ),
  "api/http/gateq.ts GET GATEQ_MY_APPLICATIONS_PATH": exempt(
    "the founder's own GateQ applications and the investors' answers, listed on their GateQ page",
  ),
  "api/http/gateq.ts GET GATEQ_INBOX_PACK_PATH": exempt(
    "a zip file the investor downloads to their own device; Q has no device to save it to",
  ),

  // Capital Q's own operators; never Q's to act on, never a tenant's.
  // T1 (admin design 2026-11-19): the console overview's own figures.
  "api/http/admin.ts GET ADMIN_CONSOLE_OVERVIEW_PATH": exempt(
    "operators' console overview (overview.read); the API refuses everyone else and no Q tool reads it",
  ),
  "api/http/admin.ts GET ADMIN_OVERVIEW_PATH": exempt(
    "Capital Q's admin console: platform operators only, not a person's own action",
  ),
  "api/http/admin.ts GET ADMIN_ATTRIBUTION_PATH": exempt(
    "Capital Q's attribution and fee ledger: platform operators only",
  ),
  // Mobile (2026-12-04): the same ledger as a CSV file (was the web's).
  "api/http/admin.ts GET ADMIN_ATTRIBUTION_EXPORT_PATH": exempt(
    "Capital Q's attribution ledger as a CSV file: platform operators only",
  ),
  "api/http/admin.ts GET ADMIN_DISPUTES_PATH": exempt(
    "disputed commitments for Capital Q's operators: platform operators only",
  ),
  "api/http/admin.ts GET ADMIN_PAUSED_PATH": exempt(
    "accounts Q paused, for Capital Q's operators: platform operators only",
  ),
  "api/http/admin.ts POST ADMIN_REINSTATE_PATH": exempt(
    "an operator lifting a pause Q put on an account: a person's decision, never Q's",
  ),

  // ADMIN block (ADR 0033): the operations console. Operators only;
  // Q holds no console authority.
  // BILLING block (ADR 0034)
  "api/http/billing.ts GET BILLING_PLAN_PATH": cap("tool.get_my_plan"),
  "api/http/billing.ts GET BILLING_PLANS_PATH": cap("tool.get_my_plan"),
  "api/http/billing.ts POST BILLING_CHECKOUT_PATH": exempt(
    "buying a plan happens on the payment provider's own hosted page, by a person; Q never pays (it reads the plan with get_my_plan)",
  ),
  "api/http/billing.ts POST BILLING_PORTAL_PATH": exempt(
    "the payment provider's hosted billing portal, opened by a person; Q never manages payment",
  ),
  "api/http/billing.ts POST BILLING_STRIPE_WEBHOOK_PATH": WEBHOOK,
  "api/http/admin-billing.ts GET ADMIN_BILLING_ACCOUNT_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts POST ADMIN_BILLING_ASSIGN_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts POST ADMIN_BILLING_OVERRIDE_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts GET ADMIN_BILLING_FEES_PATH": OPERATIONS_CONSOLE,
  // P5 block: brand theming. The colour the app is painted in is read by
  // the shell itself; changing it is the console's alone.
  "api/http/brand-theme.ts GET BRAND_THEME_PATH": exempt(
    "the app shell's own paint (the brand colour in effect for the tenant), read on every page; not a person's action",
  ),
  "api/http/brand-theme.ts GET ADMIN_BRAND_THEME_PATH": OPERATIONS_CONSOLE,
  "api/http/brand-theme.ts POST ADMIN_BRAND_THEME_PATH": OPERATIONS_CONSOLE,
  // Decision 107: the site content editor is the console's; the public
  // reads of published pages are anonymous.
  "api/http/site-content.ts GET SITE_PAGE_PATH": PUBLIC_SITE,
  "api/http/site-content.ts GET SITE_LANDING_PATH": PUBLIC_SITE,
  "api/http/site-content.ts GET SITE_IMAGE_PATH": PUBLIC_SITE,
  "api/http/site-content.ts GET ADMIN_SITE_PAGES_PATH": OPERATIONS_CONSOLE,
  "api/http/site-content.ts GET ADMIN_SITE_PAGE_PATH": OPERATIONS_CONSOLE,
  "api/http/site-content.ts GET ADMIN_SITE_PAGE_VERSION_PATH":
    OPERATIONS_CONSOLE,
  "api/http/site-content.ts PUT ADMIN_SITE_PAGE_DRAFT_PATH": OPERATIONS_CONSOLE,
  "api/http/site-content.ts POST ADMIN_SITE_PAGE_PUBLISH_PATH":
    OPERATIONS_CONSOLE,
  "api/http/site-content.ts POST ADMIN_SITE_PAGE_UNPUBLISH_PATH":
    OPERATIONS_CONSOLE,
  "api/http/site-content.ts POST ADMIN_SITE_PAGE_RESTORE_PATH":
    OPERATIONS_CONSOLE,
  "api/http/site-content.ts POST ADMIN_SITE_SETTINGS_PATH": OPERATIONS_CONSOLE,
  // end P5 block
  // ETIQUETTE block (ADR 0050). Saving and removing their own guide are
  // declared app actions (set_my_speaking_guide, remove_my_speaking_guide).
  "api/http/etiquette.ts GET ME_ETIQUETTE_GUIDE_PATH": exempt(
    "the person reading their own speaking guide and which house guide applies, in Settings; Q already follows it whenever it speaks for them",
  ),
  // Decision 112: saving a version is the app action
  // organisation.etiquette_guide.save (offer.organisation_speaking_guide).
  "api/http/etiquette.ts GET ORGANISATION_ETIQUETTE_GUIDE_PATH": exempt(
    "a member reading the organisation's own speaking guide and its versions on How Q speaks for us; Q already follows it whenever it speaks for them",
  ),
  "api/http/etiquette.ts GET ADMIN_ETIQUETTE_GUIDE_PATH": OPERATIONS_CONSOLE,
  "api/http/etiquette.ts POST ADMIN_ETIQUETTE_GUIDE_PATH": OPERATIONS_CONSOLE,
  "api/http/etiquette.ts POST ADMIN_ETIQUETTE_GUIDE_ACTIVE_PATH":
    OPERATIONS_CONSOLE,
  // end ETIQUETTE block
  // Platform model cost per tenant and person: the operators' console.
  "api/http/admin-billing.ts GET ADMIN_BILLING_USAGE_PATH": OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts GET ADMIN_BILLING_FEES_EXPORT_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts POST ADMIN_BILLING_FEES_ACCRUE_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin-billing.ts POST ADMIN_BILLING_FEE_RATE_PATH":
    OPERATIONS_CONSOLE,
  // end BILLING block
  "api/http/admin.ts GET ADMIN_ME_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_STEP_UP_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_ACCOUNTS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_ACCOUNT_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_ACCOUNT_SUSPENSION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_ORGANISATIONS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_ORGANISATION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_ORGANISATION_SUSPENSION_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_VERIFICATION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_VERIFICATION_DECISION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_SAFETY_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_SAFETY_REVIEW_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_BREAK_GLASS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_BREAK_GLASS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_BREAK_GLASS_DECISION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_BREAK_GLASS_CHAT_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_Q_MONITOR_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_Q_ERRORS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_Q_RUN_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_AUDIT_PATH": OPERATIONS_CONSOLE,
  // Decision 109: audited bulk exports (CSV, JSON, Excel).
  "api/http/admin.ts GET ADMIN_EXPORT_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_NAMES_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_FLAGS_PATH": OPERATIONS_CONSOLE,
  // Q Workspace §8: the analytics privacy settings, an operator's switch.
  "api/http/admin.ts GET ANALYTICS_SETTINGS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts PUT ANALYTICS_SETTINGS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_FLAG_PATH": OPERATIONS_CONSOLE,
  // P14: claims on unclaimed companies, and public company profiles.
  "api/http/admin.ts GET ADMIN_COMPANY_CLAIMS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_COMPANY_CLAIM_DECISION_PATH":
    OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_COMPANY_CLAIM_EVIDENCE_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_COMPANY_PUBLISH_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_EMAIL_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_TEAM_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_TEAM_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts DELETE ADMIN_TEAM_MEMBER_PATH": OPERATIONS_CONSOLE,
  "api/http/results.ts GET RESULTS_PATH": cap("tool.get_my_results"),
  "api/http/results.ts GET RESULTS_REPORT_PATH": cap(
    "tool.get_my_results_report",
  ),
  // end ADMIN block

  // ADMIN-3 block
  "api/http/admin.ts GET ADMIN_REVIEWS_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts POST ADMIN_REVIEW_DECISION_PATH": OPERATIONS_CONSOLE,
  "api/http/admin.ts GET ADMIN_KYB_DOCUMENT_PATH": OPERATIONS_CONSOLE,
  "api/http/reviews-kyb.ts GET REVIEWS_PATH": exempt(
    "the person's own review cases, read on their Reviews page; Q's side is propose_human_review",
  ),
  "api/http/reviews-kyb.ts GET KYB_PATH": exempt(
    "the organisation's own KYB submission, read on the Verification page",
  ),
  // end ADMIN-3 block

  // Spec 6.6.14: money is stated and confirmed by a person on each side;
  // Q never states, confirms or withdraws a commitment on anyone's behalf.
  "api/http/commitments.ts GET NETWORK_RELATIONSHIP_COMMITMENTS_PATH": exempt(
    "a party reading its relationship's commitment, shown on the relationship itself",
  ),
  "api/http/commitments.ts POST NETWORK_RELATIONSHIP_COMMITMENTS_PATH": exempt(
    "money is recorded by a person on one side (spec 6.6.14); never a Q action",
  ),
  "api/http/commitments.ts POST NETWORK_COMMITMENT_CONFIRM_PATH": exempt(
    "consequential financial facts need human confirmation by the other side (spec 6.6.14); never a Q action",
  ),
  "api/http/commitments.ts POST NETWORK_COMMITMENT_ADOPT_PATH": exempt(
    "a party adopting money Q heard in a call as their own statement (spec 6.6.14); never a Q action",
  ),
  "api/http/commitments.ts POST NETWORK_COMMITMENT_DISPUTE_PATH": exempt(
    "a party disputing money Q heard in a call; their own judgement, never a Q action",
  ),
  "api/http/commitments.ts POST NETWORK_COMMITMENT_WITHDRAW_PATH": exempt(
    "a party withdrawing its relationship's commitment is their own decision; never a Q action",
  ),
  // 2026-10-04: the Capital page's book, read by read_my("capital").
  "api/http/commitments.ts GET COMPANY_CAPITAL_LEDGER_PATH":
    cap("tool.read_my"),
  // P8: a round's correction history, read with the same capital capability.
  "api/http/commitments.ts GET COMPANY_CAPITAL_ROUND_HISTORY_PATH":
    cap("tool.read_my"),
  "api/http/commitments.ts GET NETWORK_MY_COMMITMENTS_PATH":
    cap("tool.read_my"),
  // 2026-10-08: deal close reads. The stage strip is what Q reads with
  // relationship_deal_status; a report PDF and the audit CSV are files.
  "api/http/deal-close.ts GET NETWORK_RELATIONSHIP_DEAL_PATH": cap(
    "tool.relationship_deal_status",
  ),
  "api/http/deal-close.ts GET NETWORK_RELATIONSHIP_REPORT_PDF_PATH": DOWNLOAD,
  "api/http/deal-close.ts GET NETWORK_RELATIONSHIP_AUDIT_EXPORT_PATH": DOWNLOAD,
  "api/http/commitments.ts GET NETWORK_COMPANY_FUNDRAISING_PATH": exempt(
    "the founder's raise in money, shown on Capital; a Q read tool comes later",
  ),
  // Mobile (2026-12-04): the same raise as a CSV file (was the web's
  // capital/export), downloaded from Capital.
  "api/http/commitments.ts GET COMPANY_FUNDRAISING_EXPORT_PATH": exempt(
    "the founder's raise as a CSV file for their books, downloaded from Capital; the same fundraising view as above",
  ),

  "api/http/integrations.ts GET GOOGLE_INTEGRATION_PATH": cap(
    "offer.gmail_connect",
  ),
  "api/http/integrations.ts GET GOOGLE_OAUTH_CALLBACK_PATH": WEBHOOK,
  "api/http/integrations.ts GET GOOGLE_RELATIONSHIP_MAIL_PATH": cap(
    "tool.read_relationship_email",
  ),
  "api/http/integrations.ts POST GOOGLE_GMAIL_PUSH_PATH": WEBHOOK,
  // Inbound email: Postmark's delivery, and the person's own Q address
  // (list_my_inbound_emails names it; a new one is offered in Settings).
  "api/http/inbound-email.ts POST INBOUND_EMAIL_POSTMARK_PATH": WEBHOOK,
  "api/http/inbound-email.ts GET INBOUND_EMAIL_ADDRESS_PATH": cap(
    "tool.list_my_inbound_emails",
  ),

  "api/http/investor-mandates.ts GET base": cap("tool.get_investor_mandate"),
  "api/http/investor-mandates.ts GET byId": cap("tool.get_investor_mandate"),

  "api/http/investors.ts POST INVESTORS_PATH": ONBOARDING_SETUP,
  "api/http/investors.ts GET INVESTORS_CURRENT_PATH": cap(
    "tool.read_my_record",
  ),
  "api/http/investors.ts GET byId": cap("tool.read_my_record"),
  "api/http/investors.ts GET `${byId}${INVESTOR_NETWORK_PREVIEW_SEGMENT}`": cap(
    "tool.read_my_record",
  ),
  "api/http/investors.ts GET `${byId}${INVESTOR_REPRESENTATIVE_ME_SUFFIX}`":
    cap("tool.read_my_record"),

  // Decision 107: download my data, delete my account.
  "api/http/data-rights.ts GET DATA_RIGHTS_PATH": cap(
    "tool.request_my_data_download",
  ),
  "api/http/data-rights.ts POST DATA_EXPORTS_PATH": cap(
    "tool.request_my_data_download",
  ),
  "api/http/data-rights.ts POST DATA_EXPORT_LINK_PATH": DOWNLOAD,
  "api/http/data-rights.ts POST ACCOUNT_DELETION_PATH": exempt(
    "deleting the account needs the person's own fresh re-authentication and typed words on the page (decision 107); Q explains and links, never executes",
  ),
  "api/http/data-rights.ts POST ACCOUNT_DELETION_CANCEL_PATH": exempt(
    "cancelling the person's own scheduled deletion, on the page that scheduled it (decision 107)",
  ),
  "api/http/me.ts GET ME_PROFILE_PATH": exempt(
    "the person's own profile is in every Q run's context already (CQ-QX-007)",
  ),
  "api/http/me.ts GET ME_PATH": exempt(
    "the app shell's session read; Q already acts as the signed-in person",
  ),

  "api/http/media-webhooks.ts POST CLOUDFLARE_STREAM_WEBHOOK_PATH": WEBHOOK,
  "api/http/profile-images.ts GET subjectPath": cap(
    "offer.profile_photo_upload",
  ),
  "api/http/media.ts GET pitch": cap("tool.get_pitch_moment"),
  "api/http/media.ts GET `${COMPANIES_PATH}/:companyId/media`": cap(
    "tool.get_pitch_moment",
  ),
  "api/http/media.ts POST `${pitch}/:mediaAssetId${MEDIA_SYNC_SUFFIX}`": PLAYER,
  "api/http/media.ts POST `${pitch}/:mediaAssetId${MEDIA_PLAYBACK_SUFFIX}`":
    PLAYER,
  "api/http/media.ts GET `${pitch}/:mediaAssetId${MEDIA_DOWNLOAD_SUFFIX}`":
    PLAYER,
  "api/http/media.ts GET `${pitch}/:mediaAssetId${MEDIA_TRANSCRIPT_SUFFIX}`":
    cap("tool.get_pitch_moment"),
  "api/http/media.ts GET `${pitch}/:mediaAssetId${MEDIA_CAPTIONS_VTT_SUFFIX}`":
    PLAYER,

  "api/http/network-interests.ts GET NETWORK_COMPANY_INTEREST_PATH": cap(
    "tool.get_relationship",
  ),
  "api/http/network-interests.ts GET NETWORK_COMPANY_RELATIONSHIP_PATH": cap(
    "tool.get_relationship",
  ),
  "api/http/network-interests.ts GET NETWORK_INVESTOR_RELATIONSHIP_PATH": cap(
    "tool.get_relationship",
  ),
  "api/http/network-interests.ts GET NETWORK_INVESTOR_PIPELINE_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  "api/http/network-interests.ts GET NETWORK_COMPANY_PIPELINE_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  // CRM saved views (2026-10-15): both sides' list read, shown on the
  // pipeline Q opens; writes are app actions (offer.crm_saved_views).
  "api/http/network-interests.ts GET listPath": cap("navigate.RELATIONSHIPS"),
  // CRM S3 private notes: the read, shown on the relationship record Q
  // opens. Q itself never reads notes (they are not Q context); adding
  // one is an app action (offer.crm_notes).
  "api/http/network-interests.ts GET notesPath": cap("navigate.RELATIONSHIPS"),
  // Decision 106 gaps: Q reads the side's own fields through get_relationship.
  "api/http/network-interests.ts GET detailsPath": cap("tool.get_relationship"),
  // Decision 106, gap 7: the organisation's private prospects (its import page).
  "api/http/network-interests.ts GET prospectsPath": cap(
    "navigate.RELATIONSHIPS",
  ),
  "api/http/network-interests.ts GET `${NETWORK_INVESTOR_PIPELINE_PATH}/export`":
    DOWNLOAD,
  "api/http/network-interests.ts GET `${NETWORK_COMPANY_PIPELINE_PATH}/export`":
    DOWNLOAD,
  "api/http/network-interests.ts GET NETWORK_INVESTOR_RELATIONSHIPS_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  "api/http/network-interests.ts GET NETWORK_COMPANY_RELATIONSHIPS_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  // Post-meeting outcomes (2026-10-02): the Pass dialog's reason list is
  // reference data; the current pass is read on the relationship page.
  "api/http/network-interests.ts GET NETWORK_PASS_REASONS_PATH": REFERENCE,
  // R1: the Relationship Brief Q reads through get_relationship, and the
  // list's briefs are the relationships screen's cards.
  "api/http/network-interests.ts GET NETWORK_RELATIONSHIP_BRIEF_PATH": cap(
    "tool.get_relationship",
  ),
  "api/http/network-interests.ts GET NETWORK_RELATIONSHIP_BRIEFS_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  // Mobile (2026-12-04): the list's cards, composed from the briefs,
  // reminders and network profiles above; the relationships screen's.
  "api/http/relationship-digests.ts GET NETWORK_RELATIONSHIP_DIGESTS_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  // Mobile (5 Dec 2026): the Overview's Needs you queue and each
  // relationship's own next step, composed from the reads above; the
  // relationships screen's.
  "api/http/relationship-needs-you.ts GET NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH":
    cap("navigate.RELATIONSHIPS"),
  // Mobile (5 Dec 2026): one relationship's record from either side,
  // composed from the per-party fold and the reads above; Q reads the
  // same relationship through get_relationship.
  "api/http/relationship-record.ts GET NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH":
    cap("tool.get_relationship"),
  "api/http/relationship-record.ts GET NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH":
    cap("tool.get_relationship"),
  // Mobile page loaders item 10: the profile's onboarding answers, composed
  // from the onboarding, mandate, objective and taxonomy reads as the person;
  // Q reads the same answers through get_onboarding_state.
  "api/http/profile-answers.ts GET ME_PROFILE_ANSWERS_PATH": cap(
    "tool.get_onboarding_state",
  ),
  // CRM record: the GateQ applications on one relationship, shown on the
  // relationship page; Q reaches the same submissions through the inbox.
  "api/http/network-interests.ts GET NETWORK_RELATIONSHIP_GATEQ_APPLICATIONS_PATH":
    cap("navigate.RELATIONSHIPS"),
  // Diligence (2026-10-02): the area Q acts in through diligence_documents;
  // a download is the person's own browser fetching a signed URL.
  "api/http/network-interests.ts GET NETWORK_RELATIONSHIP_DILIGENCE_PATH": cap(
    "tool.diligence_documents",
  ),
  "api/http/network-interests.ts GET NETWORK_DILIGENCE_DOWNLOAD_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  "api/http/network-interests.ts GET NETWORK_RELATIONSHIP_PASS_PATH": cap(
    "navigate.RELATIONSHIPS",
  ),
  "api/http/network-interests.ts GET NETWORK_COMPANY_INCOMING_INTEREST_PATH":
    cap("tool.list_incoming_interest"),
  // ADR 0023: founders' Connection Requests and the investor's inbox. The
  // accept/decline loop is the "POST path" entry below.
  "api/http/network-interests.ts GET NETWORK_INVESTOR_CONNECTION_PATH": cap(
    "offer.connection_request",
  ),
  "api/http/network-interests.ts GET NETWORK_CONNECTION_REQUESTS_PATH": cap(
    "offer.connection_request_answer",
  ),

  "api/http/onboarding.ts POST sessions": exempt(
    "an onboarding session starts when the onboarding screen opens; the loop's tools act within it",
  ),
  "api/http/onboarding.ts GET `${sessions}${ONBOARDING_CURRENT_SEGMENT}`": cap(
    "tool.get_onboarding_state",
  ),
  "api/http/onboarding.ts GET byId": cap("tool.get_onboarding_state"),
  "api/http/onboarding.ts GET `${byId}${ONBOARDING_COVERAGE_SEGMENT}`": cap(
    "tool.get_onboarding_state",
  ),
  // Setup reminders (founder directive 2026-09-27): Home's card claims
  // today's reminder; "Later" / "stop" are Q's own tool too.
  "api/http/onboarding.ts GET `${nudgePath}${ONBOARDING_NUDGE_BRIEFING_SEGMENT}`":
    exempt(
      "Home reads whether today's setup reminder is due; Q is told of the same reminder in its own answer",
    ),
  "api/http/onboarding.ts POST `${nudgePath}${ONBOARDING_NUDGE_BRIEFING_SEGMENT}`":
    exempt(
      "Home's briefing reads today's setup reminder for its card; Q is told of the same reminder in its own answer",
    ),
  "api/http/onboarding.ts POST `${byId}${ONBOARDING_BACK_SEGMENT}`": exempt(
    "the form's Back button (screen position, not a change); in the Q loop the person just says what to revisit",
  ),
  "api/http/onboarding.ts POST `${byId}${ONBOARDING_SAY_SEGMENT}`": Q_TRANSPORT,
  "api/http/onboarding.ts GET `${byId}${ONBOARDING_TURNS_SEGMENT}`":
    Q_TRANSPORT,
  "api/http/onboarding.ts POST `${byId}${ONBOARDING_TURNS_SEGMENT}`":
    Q_TRANSPORT,
  // The same thread with each line's step, for Q's interviewer only.
  "api/http/onboarding.ts GET `${byId}${ONBOARDING_TURN_STEPS_SEGMENT}`":
    Q_TRANSPORT,

  "api/http/organisations.ts POST ORGANISATIONS_PATH": ONBOARDING_SETUP,
  "api/http/organisations.ts GET ORGANISATIONS_PATH": ONBOARDING_SETUP,
  "api/http/organisations.ts GET `${ORGANISATIONS_PATH}/:organisationId`":
    ONBOARDING_SETUP,
  "api/http/organisations.ts PATCH `${ORGANISATIONS_PATH}/:organisationId`":
    ONBOARDING_SETUP,
  "api/http/organisations.ts POST `${ORGANISATIONS_PATH}/:organisationId/activate`":
    ONBOARDING_SETUP,

  // G1/G2: the team's reads (its changes are declared team.* actions).
  "api/http/team.ts GET TEAM_PATH": cap("tool.read_my"),
  "api/http/team.ts GET MY_ORGANISATIONS_PATH": exempt(
    "the switcher's own list of the person's companies and firms; switching is the existing activate route, and Q reads the team itself with read_my(team)",
  ),
  "api/http/team.ts GET MY_INVITATIONS_PATH": exempt(
    "the invitee's own pending invitations, shown where they land with Accept and Decline (the team.invitation.* actions); Q offers joining, never takes it",
  ),
  "api/http/team.ts GET INVITATION_PREVIEW_PATH": PUBLIC,
  // Organisation administration reads (owner/admin backend).
  "api/http/organisation-admin.ts GET ME_CAPABILITIES_PATH": exempt(
    "the web's own gating read: which controls to show; every action is still enforced on the server, and Q already runs under the same capabilities",
  ),
  "api/http/organisation-admin.ts GET ORGANISATION_ACTIVITY_PATH": exempt(
    "an admin's accountability view of the organisation (organisation.activity.view); not a person's action, and giving Q a reader over other members' activity is not decided",
  ),
  "api/http/organisation-admin.ts GET ORGANISATION_MEMBER_SUMMARY_PATH": exempt(
    "an admin's view of one member (organisation.activity.view); not a person's action, and giving Q a reader over other members' activity is not decided",
  ),

  "api/http/q-cards.ts GET cardPath": cap("tool.get_q_card"),
  "api/http/q-cards.ts GET `${PUBLIC_HANDLES_PATH}/:handle`": PUBLIC,
  "api/http/q-cards.ts GET `${PUBLIC_CARD_CODES_PATH}/:code`": PUBLIC,

  // Q Workspace §8 A1: the page's batched engagement beacon (what was on
  // screen, for how long); the person's own visibility and their company's
  // engagement are read_my "engagement", and the visibility is set by the
  // declared action engagement.viewing_privacy.set.
  "api/http/engagement.ts POST ENGAGEMENT_EVENTS_PATH": exempt(
    "observations the page reports (what was on screen and for how long), batched; never an action a person asks for",
  ),
  "api/http/engagement.ts GET VIEWING_PRIVACY_PATH": cap("tool.read_my"),
  "api/http/engagement.ts GET COMPANY_ENGAGEMENT_PATH": cap("tool.read_my"),
  "api/http/engagement.ts GET MY_ENGAGEMENT_PATH": cap("tool.read_my"),
  // Who viewed an investor: the investor's aggregate is read_my
  // "engagement"; the view itself is an observation like the ingest above.
  "api/http/engagement.ts GET MY_INVESTOR_VIEWING_PATH": cap("tool.read_my"),
  "api/http/engagement.ts POST INVESTOR_VIEWS_PATH": exempt(
    "Analytics observation: a founder's view of an investor's profile, reported by the page itself. Q never reports a view on anyone's behalf.",
  ),
  "api/http/recommendation-interactions.ts POST DISCOVERY_INTERACTIONS_PATH":
    exempt(
      "observations the feed reports (impressions, watch milestones); never an action a person asks for",
    ),
  "api/http/recommendation-interactions.ts GET DISCOVERY_SAVED_PATH": cap(
    "tool.discovery_slate",
  ),
  // Founder report 2026-10-02: the Passed list and Undo pass (doc 19 §68).
  // Not yet a Q destination or tool: the turn reader's destinations are
  // HARDEN's (v24); Q's own list_my_relationships already reads passes.
  "api/http/recommendation-interactions.ts GET DISCOVERY_PASSED_PATH": exempt(
    "the Passed screen's own list; Q reads passes through its relationship tools, a Q destination waits for a turn-reader version",
  ),

  "api/http/taxonomy.ts POST `${TAXONOMY_PATH}${TAXONOMY_CANDIDATES_SEGMENT}`":
    REFERENCE,
  "api/http/taxonomy.ts GET vocabularies": REFERENCE,
  "api/http/taxonomy.ts GET `${vocabularies}/:vocabularyCode${TAXONOMY_NODES_SEGMENT}`":
    REFERENCE,
  "api/http/taxonomy.ts GET `${TAXONOMY_PATH}${TAXONOMY_NODES_SEGMENT}/:nodeId`":
    REFERENCE,

  "api/http/verification.ts GET `${base}${COMPANY_VERIFICATION_SEGMENT}`": cap(
    "tool.read_my_record",
  ),
  "api/http/verification.ts GET VERIFICATION_PROVIDERS_PATH": exempt(
    "deployment status for the screen (which verification providers are connected); no person's data, nothing to act on",
  ),

  "api/http/visibility.ts GET COMPANY_VISIBILITY_STATE_PATH": cap(
    "tool.get_disclosure_state",
  ),
  "api/http/visibility.ts GET COMPANY_AUDIENCE_PREVIEW_PATH": cap(
    "tool.read_my_record",
  ),

  // ---- apps/q-api -------------------------------------------------------
  'q-api/app.ts GET "/health/live"': HEALTH,
  'q-api/app.ts GET "/health/ready"': HEALTH,
  "q-api/http/errands.ts GET Q_RELATIONSHIP_ERRANDS_PATH": exempt(
    "the person reading their own errands on a relationship, shown on the relationship itself",
  ),
  // AUTO (ADR 0030): the "Q is working on" panel's own controls.
  "q-api/http/work.ts GET Q_WORK_PATH": cap("tool.list_q_work"),
  // Lead 2026-10-03: what Q used for them; Q opens it (navigate USAGE).
  "q-api/http/usage.ts GET Q_USAGE_PATH": cap("navigate.USAGE"),
  // The console's System health (incident 19 Nov 2026): q-api's own pool,
  // counts and ages, for platform operators holding overview.read.
  "q-api/http/ops-pool.ts GET Q_API_OPS_POOL_PATH": exempt(
    "operators' console health reading (overview.read); a 404 for everyone else, no Q tool reads it",
  ),
  "q-api/http/work.ts GET Q_WORK_ITEM_PATH": cap("tool.list_q_work"),
  "q-api/http/work.ts DELETE Q_WORK_ITEM_PATH": cap("tool.stop_q_work"),
  "q-api/http/work.ts DELETE Q_WORK_LANE_PATH": cap("tool.stop_q_work"),
  "q-api/http/work.ts POST Q_WORK_LANE_ANSWER_PATH": cap("tool.answer_q_work"),
  "q-api/http/work.ts GET Q_WORK_LANE_REPORT_PATH": DOWNLOAD,
  // WORKFORCE (founder brief J5): the workforce page's record of Q's agents.
  "q-api/http/workforce.ts GET Q_WORKFORCE_JOBS_PATH": exempt(
    "the workforce page's audit-style record of Q's own agents (jobs, runs, grades); Q reports the same work in conversation through list_q_work",
  ),
  "q-api/http/workforce.ts GET Q_WORKFORCE_OVERVIEW_PATH": exempt(
    "the workforce page's team and month spend against the person's limit; Q reports its usage in conversation through its usage tools",
  ),
  "q-api/http/briefing-command.ts POST Q_BRIEFING_COMMAND_PATH": exempt(
    "the arrival briefing's reading of the person's own words into card verbs for their own screen; it changes nothing (the card sequence runs and checks each verb), so it is the Q conversation's transport, not an action",
  ),
  "q-api/http/workforce.ts POST Q_WORKFORCE_DRAFT_RETRY_PATH": exempt(
    "a held card's own 'Ask Q to try again' (button, or the person's words read into the card's typed verb in the arrival briefing); it only rewrites and offers an approval card, which the Approval Engine decides",
  ),
  "q-api/http/workforce.ts GET Q_WORKFORCE_JOB_PATH": exempt(
    "one job's agent record (runs, hand-offs, drafts, grades, timeline) for the workforce page; Q reports its work through list_q_work",
  ),
  // Situation-first planning (S5): the plan card Q put in the conversation.
  "q-api/http/workforce.ts GET Q_PLAN_PATH": exempt(
    "the plan card's own read of a plan Q wrote for the person; Q asks for, writes and talks about plans in conversation (the turn reader's planAsk)",
  ),
  "q-api/http/workforce.ts POST Q_PLAN_DECIDE_PATH": exempt(
    "the plan card's Execute / Put on my board / Change it on a plan Q wrote; in conversation the person directs the plan in their own words (directsWork) and Execute is its own approval card",
  ),
  "q-api/http/workforce.ts GET Q_WORKFORCE_JOB_LIVE_PATH": exempt(
    "the conversation card's own read of where a document Q is making stands (stage, steps done, the filed document); it changes nothing, and Q reports its work through list_q_work",
  ),
  "q-api/http/work.ts PUT Q_PRESENCE_PATH": cap("tool.set_away"),
  // WORK-58: Q's work page.
  "q-api/http/work.ts GET Q_WORK_SUGGESTIONS_PATH": cap("navigate.WORK"),
  "q-api/http/work.ts GET Q_WORK_DONE_PATH": cap("tool.list_q_work"),
  "q-api/http/work.ts GET Q_WORK_SINCE_PATH": cap("tool.list_q_work"),
  "q-api/http/errands.ts DELETE Q_ERRAND_PATH": cap("tool.stop_q_work"),
  // DAILY block: The Q Daily.
  "q-api/http/daily.ts GET Q_DAILY_PATH": cap("tool.get_q_daily"),
  "q-api/http/daily.ts GET Q_DAILY_EDITION_PATH": cap("tool.get_q_daily"),
  "q-api/http/daily.ts GET Q_DAILY_EDITION_PDF_PATH": DOWNLOAD,
  "q-api/http/daily.ts GET Q_DAILY_PREFERENCES_PATH": cap("tool.get_q_daily"),
  "q-api/http/daily.ts PUT Q_DAILY_PREFERENCES_PATH": cap(
    "tool.set_q_daily_preferences",
  ),
  "q-api/http/daily.ts POST Q_DAILY_REQUESTS_PATH": cap("tool.request_q_daily"),
  "q-api/http/standing.ts GET Q_STANDING_PATH": exempt(
    "the person reading their own Q personality and whether their account is paused; shown in Settings and on arrival",
  ),
  "q-api/http/standing.ts PUT Q_STANDING_PERSONALITY_PATH": cap(
    "tool.set_q_personality",
  ),
  "q-api/http/standing.ts PUT Q_STANDING_LANGUAGE_PATH": cap(
    "tool.set_q_language",
  ),
  // RECOVERY B1: the same reader as Q's what_needs_me.
  "q-api/http/q-attention.ts GET Q_ATTENTION_PATH": cap("tool.what_needs_me"),
  "q-api/http/q-arrival-snapshot.ts GET Q_ARRIVAL_SNAPSHOT_PATH":
    cap("tool.what_needs_me"),
  // Mobile phase 2: the whole arrival briefing, assembled from the same
  // readers (what needs the person first), read by POST for its device memory.
  "q-api/http/q-arrival-briefing.ts POST Q_ARRIVAL_BRIEFING_PATH":
    cap("tool.what_needs_me"),
  // Mobile phase 3: a Q room card, filled from the pages' own reads.
  "q-api/http/q-room-card.ts GET Q_ROOM_CARD_PATH": exempt(
    "the card Q brings into its own room, filled by code from page reads already classified here (profile, data room, deck, chat, work, readiness, GateQ inbox) under the person's token; Q already reads each through its own read tool",
  ),
  // Mobile (2026-12-04): the search palette, from page reads as the person.
  "q-api/http/q-search-palette.ts GET Q_SEARCH_PALETTE_PATH": exempt(
    "the search palette (names among people the person already sees, a Q Card by its whole @handle, network videos), composed from reads already classified here under the person's token; the /search page is exempt the same way and Q links public Q Cards directly",
  ),
  // Mobile page loaders item 12: Explore's search, composed from reads
  // already classified here (the index, own relationships, Discover).
  "q-api/http/q-explore-search.ts GET Q_EXPLORE_SEARCH_PATH": cap(
    "tool.search_companies",
  ),
  // Mobile phase 2: who the person acts as, the first read a phone makes.
  "q-api/http/q-me-context.ts GET Q_ME_CONTEXT_PATH": exempt(
    "the person's own acting context (their company, firm or none) and setup state, which every Q turn already resolves from the verified token before it answers; read here so a phone routes its first screen",
  ),
  // Mobile phase 3: a run's own outcome, folded with its approval card.
  "q-api/http/q-run-prepared.ts GET `${Q_RUNS_PATH}/:runId${Q_RUN_PREPARED_SUFFIX}`":
    exempt(
      "the person's own run and its waiting approval, both already read by the run and approval routes; folded here so Work and a phone ask once",
    ),
  // Mobile: a reply Q drafted, read without deciding its approval.
  "q-api/http/q-run-prepared.ts GET `${Q_RUNS_PATH}/:runId${Q_RUN_REPLY_DRAFT_SUFFIX}`":
    exempt(
      "the person's own run, approval queue and one approval's bound content, all already read by the run and approval routes; folded here so the conversation's Draft a reply and a phone ask once (it decides nothing)",
    ),
  // Owner 14 Nov 2026: the account digest every Q turn already reads.
  "q-api/http/q-account-digest.ts GET Q_ACCOUNT_DIGEST_PATH": exempt(
    "the person's own account digest, which every Q turn is already given before it answers; read here only for the resume opening",
  ),
  // BILLING-2 block (ADR 0036)
  "q-api/http/readiness-blueprint.ts POST Q_READINESS_BLUEPRINTS_PATH": exempt(
    "the plan-gated Readiness Blueprint (Pro), built by code from the free diagnosis Q already reads with read_my plan; the sequencing is the page's, the steps are Q's read",
  ),
  // Q.03/Q.04/Q.01: the founder's own readiness, plan and questions.
  "api/http/readiness.ts GET READINESS_PATH": cap("tool.read_my"),
  // A8: the founder's figures that disagree; Q finds and settles the same
  // readings through its declared action's tool (company.figure.settle).
  "api/http/figure-contradictions.ts GET COMPANY_FIGURE_CONTRADICTIONS_PATH":
    cap("tool.propose_settle_company_figures"),
  // ADR 0083: the founder's figures to share; Q finds the same figure and
  // prepares the card through company.figure.publish's tool.
  "api/http/figure-publications.ts GET COMPANY_FIGURE_PUBLICATIONS_PATH": cap(
    "tool.propose_publish_company_figure",
  ),
  "api/http/figure-publications.ts GET COMPANY_PUBLISHED_FIGURES_PATH": exempt(
    "an investor reading the figures a company chose to show them, on the company's deck tab; Q reads the same network-visible figures in its company sections",
  ),
  // end BILLING-2 block
  // MEET-HOST (ADR 0037): Recall's live events, signed per meeting.
  "q-api/http/meeting-host.ts POST MEETING_HOST_WEBHOOK_PATH": WEBHOOK,
  "q-api/http/rehearsals.ts POST Q_REHEARSALS_PATH": exempt(
    "the rehearsal screen's own start; Q takes them there with open_page INVESTOR_REHEARSAL, and the rehearsal itself is Q playing the investor",
  ),
  "q-api/http/rehearsals.ts GET Q_INVESTOR_REHEARSALS_PATH": exempt(
    "the founder reading their own past rehearsals, shown on the rehearsal screen",
  ),
  "q-api/http/rehearsals.ts GET Q_REHEARSAL_PATH": exempt(
    "the founder reading their own rehearsal, shown on the rehearsal screen",
  ),
  "q-api/http/rehearsals.ts POST Q_REHEARSAL_TURNS_PATH": exempt(
    "the founder answering the investor Q plays; the turn is already Q",
  ),
  "q-api/http/rehearsals.ts POST Q_REHEARSAL_FINISH_PATH": exempt(
    "the founder ending their rehearsal for Q's coaching; the scoring is already Q",
  ),
  // REHEARSE block
  "q-api/http/rehearsals.ts GET Q_REHEARSALS_PATH": exempt(
    "the person's own rehearsal history, shown on the Rehearsals page Q opens with navigate REHEARSALS",
  ),
  "q-api/http/rehearsals.ts GET Q_REHEARSAL_PARTNERS_PATH": exempt(
    "who the person can rehearse with and their upcoming calls, shown on the Rehearsals page Q opens with navigate REHEARSALS",
  ),
  "q-api/http/rehearsals.ts GET Q_REHEARSAL_PERSONA_PATH": exempt(
    "the lobby's reading of the person Q will play; Q opens the lobby with open_page",
  ),
  "q-api/http/rehearsals.ts GET Q_REHEARSAL_MEETING_PATH": exempt(
    "which person a booked call is with, for the rehearsal suggested when the call was booked",
  ),
  "q-api/http/rehearsals.ts POST Q_REHEARSAL_SCREEN_PATH": exempt(
    "a frame of the screen the person shares in the rehearsal room; only the person can share their screen",
  ),
  // ADR 0066: the video rehearsal room's own transport. The founder starts
  // and ends their own call; the bridge is called by Tavus, never a person.
  "q-api/http/rehearsal-video.ts GET Q_REHEARSAL_VIDEO_INTERVIEWERS_PATH":
    exempt(
      "the stock interviewers a founder can pick, shown in the rehearsal lobby",
    ),
  "q-api/http/rehearsal-video.ts GET Q_REHEARSAL_VIDEO_PATH": exempt(
    "the founder reading their own video rehearsal's state, shown in the rehearsal room",
  ),
  "q-api/http/rehearsal-video.ts POST Q_REHEARSAL_VIDEO_PATH": Q_TRANSPORT,
  "q-api/http/rehearsal-video.ts POST Q_REHEARSAL_VIDEO_END_PATH": Q_TRANSPORT,
  "q-api/http/rehearsal-video.ts POST `${Q_REHEARSAL_VIDEO_BRIDGE_BASE_PATH}/chat/completions`":
    WEBHOOK,
  // G3: the provider's room events, signed by a per-session path token.
  "q-api/http/rehearsal-video.ts POST `${Q_REHEARSAL_VIDEO_EVENTS_BASE_PATH}/:token`":
    WEBHOOK,
  // end REHEARSE block
  // G4: Tavus asks the meeting face for its next line; a per-session
  // bearer, and the host runtime decides every word (no person acts).
  "q-api/http/meeting-face.ts POST `${Q_MEETING_FACE_BRIDGE_BASE_PATH}/chat/completions`":
    WEBHOOK,
  // Lane 6 camera mode: the page the hosted bot shows as its camera, its
  // private room join and its voice stream; read by the bot under a
  // per-meeting secret, never a person's action.
  "q-api/http/meeting-face.ts GET Q_MEETING_FACE_PAGE_PATH": exempt(
    "the meeting bot's camera page (machine reader, per-meeting secret)",
  ),
  "q-api/http/meeting-face.ts GET `${Q_MEETING_FACE_PAGE_PATH}/room`": exempt(
    "the meeting bot's camera page joining its private face room",
  ),
  "q-api/http/meeting-face.ts GET `${Q_MEETING_FACE_PAGE_PATH}/voice`": exempt(
    "the meeting bot's camera page streaming Q's voice",
  ),
  "q-api/http/meeting-assistant.ts GET Q_MEETING_ASSISTANT_PATH": exempt(
    "the organiser reading whether Q is in their call and its notes; shown on the meeting itself",
  ),
  "q-api/http/meeting-assistant.ts POST Q_MEETING_ASSISTANT_PATH": exempt(
    "the organiser's own click bringing Q to their call: a paid bot joins, so never a Q action without that click",
  ),
  "q-api/http/meeting-assistant.ts DELETE Q_MEETING_ASSISTANT_PATH": exempt(
    "the organiser taking Q back out of their call",
  ),
  "q-api/http/memory.ts GET Q_MEMORY_PATH": exempt(
    "the person's own view of what Q remembers; Q reads memory on every run, not as a tool",
  ),
  "q-api/http/memory.ts POST Q_MEMORY_FORGET_PATH": exempt(
    "the person correcting Q's memory of them; never a Q action",
  ),
  "q-api/http/memory.ts GET Q_MEMORY_LEARNING_PATH": exempt(
    "the person's own consent state for preference learning; Q reads it on every run, not as a tool",
  ),
  "q-api/http/memory.ts POST Q_MEMORY_LEARNING_PATH": cap(
    "tool.set_preference_learning",
  ),
  "q-api/http/profile-findings.ts GET Q_PROFILE_FINDINGS_PATH": cap(
    "tool.read_my_record",
  ),
  "q-api/http/q-approvals.ts GET Q_APPROVALS_PATH": cap(
    "tool.list_pending_approvals",
  ),
  "q-api/http/q-approvals.ts GET approvalPath": exempt(
    "one approval's card read; Q reads the same status through its receipts and list_pending_approvals",
  ),
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_APPROVE_SUFFIX}`":
    cap("tool.approve_pending_proposal"),
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_REJECT_SUFFIX}`":
    cap("tool.decline_pending_proposal"),
  "q-api/http/q-approvals.ts GET `${approvalPath}${Q_APPROVAL_EMAIL_DRAFT_SUFFIX}`":
    cap("tool.propose_email"),
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_EMAIL_DRAFT_SUFFIX}`":
    exempt(
      "the person's own edit of a draft's words on its card; asked to Q, Q prepares a new draft (propose_email) for its own approval",
    ),
  // Live 2026-10-28: the chat reply's draft, read and edited as the email's.
  "q-api/http/q-approvals.ts GET `${approvalPath}${Q_APPROVAL_CHAT_DRAFT_SUFFIX}`":
    cap("tool.propose_chat_message"),
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_CHAT_DRAFT_SUFFIX}`":
    exempt(
      "the person's own edit of a draft's words on its card; asked to Q, Q prepares a new draft (propose_chat_message) for its own approval",
    ),
  "q-api/http/q-artifacts.ts GET Q_ARTIFACTS_PATH": cap(
    "tool.list_my_documents",
  ),
  // voiceq-63: one document as its viewer shows it.
  "q-api/http/q-artifacts.ts GET artifactPath": cap("tool.read_my_document"),
  "q-api/http/q-artifacts.ts GET `${artifactPath}${Q_ARTIFACT_SLIDES_SUFFIX}`":
    DOWNLOAD,
  "q-api/http/q-artifacts.ts GET `${artifactPath}${Q_ARTIFACT_EXPORT_SUFFIX}/:format`":
    DOWNLOAD,
  "q-api/http/q-artifacts.ts GET `${artifactPath}${Q_ARTIFACT_VERSIONS_SUFFIX}/:version`":
    DOWNLOAD,
  // Q room W5 (R8): the room's own progress line while Q makes a document;
  // Q hears the same stages on its own run (the silence ladder).
  "q-api/http/q-artifacts.ts GET `${artifactPath}${Q_ARTIFACT_PROGRESS_SUFFIX}`":
    cap("tool.read_my_document"),
  // The drop target writes the same edit as edit_my_document USE_PICTURE.
  "q-api/http/q-artifacts.ts POST `${artifactPath}${Q_ARTIFACT_PLACEHOLDERS_SUFFIX}`":
    cap("tool.edit_my_document"),
  // DOCS block: the document studio.
  "q-api/http/q-documents.ts GET Q_BRAND_KIT_PATH": cap("tool.get_brand_kit"),
  "q-api/http/q-documents.ts POST Q_BRAND_KIT_PATH": cap("offer.confirm_brand"),
  "q-api/http/q-documents.ts POST `${Q_BRAND_KIT_PATH}${Q_BRAND_KIT_SUGGEST_SUFFIX}`":
    cap("tool.suggest_brand_kit"),
  "q-api/http/q-documents.ts POST `${Q_BRAND_KIT_PATH}${Q_BRAND_KIT_CONFIRM_SUFFIX}`":
    cap("offer.confirm_brand"),
  "q-api/http/q-documents.ts GET `${Q_BRAND_KIT_PATH}${Q_BRAND_KIT_LOGO_SUFFIX}`":
    DOWNLOAD,
  "q-api/http/q-documents.ts POST Q_ANSWER_EXPORTS_PATH": cap(
    "document.ANSWER_EXPORT",
  ),
  "q-api/http/q-conversations.ts GET Q_CONVERSATIONS_PATH": Q_TRANSPORT,
  "q-api/http/q-conversations.ts GET conversationPath": Q_TRANSPORT,
  "q-api/http/q-conversations.ts POST `${conversationPath}${Q_CONVERSATION_ARCHIVE_SUFFIX}`":
    exempt(
      "a conversation is ended from the chats list; Q never ends or clears its own conversation (conversation receipts rule)",
    ),
  "q-api/http/q-conversations.ts POST `${conversationPath}/messages/:messageId${Q_CONVERSATION_MESSAGE_HIDE_SUFFIX}`":
    exempt(
      "the person hides one of their own lines from Q in the conversation view; Q does not decide what it may read back (founder live 2026-10-01)",
    ),
  "q-api/http/q-events.ts GET eventsPath": Q_TRANSPORT,
  "q-api/http/q-mcp.ts POST Q_MCP_PATH": exempt(
    "the MCP connector surface: an external client calling Q's tools, not a person's action",
  ),
  // RECOVERY-2026-10 (C2): the screen's receipts of Q's own UI acts.
  "q-api/http/ui-act-receipts.ts POST Q_UI_ACT_RECEIPTS_PATH": Q_TRANSPORT,
  // RECOVERY-2026-10 (C): where a finished sentence goes, read by code.
  "q-api/http/fast-navigation.ts POST Q_FAST_NAVIGATION_PATH": Q_TRANSPORT,
  // Lane 7: the context tie-break; reads which candidates the person may
  // open and picks one. Changes nothing.
  "q-api/http/fast-navigation.ts POST Q_NAVIGATION_CHOOSE_PATH": Q_TRANSPORT,
  // Q Story ending: which prepared answer a spoken question means. Reads
  // public product copy; changes nothing.
  "q-api/http/q-pitch-qa.ts POST Q_PITCH_QA_MATCH_PATH": Q_TRANSPORT,
  "q-api/http/q-runs.ts POST Q_RUNS_PATH": Q_TRANSPORT,
  "q-api/http/q-runs.ts GET runPath": Q_TRANSPORT,
  "q-api/http/q-runs.ts POST `${runPath}${Q_RUN_MESSAGES_SUFFIX}`": Q_TRANSPORT,
  "q-api/http/q-runs.ts POST `${runPath}${Q_RUN_CANCEL_SUFFIX}`": Q_TRANSPORT,
  // MATCH block (ADR 0052): fit with the reader's own mandate.
  "q-api/http/fit.ts GET UNICORN_POTENTIAL_COMPANY_PATH":
    cap("tool.fit_profile"),
  "q-api/http/fit.ts GET FIT_COMPANIES_PATH": cap("tool.fit_profile"),
  "q-api/http/fit.ts GET FIT_COMPANY_PATH": cap("tool.fit_profile"),
  "q-api/http/fit.ts GET FIT_Q_VIEW_PATH": cap("tool.fit_profile"),
  "q-api/http/fit.ts GET FIT_TOP_PATH": cap("tool.fit_top_candidates"),
  "q-api/http/recommendation-explanations.ts GET DISCOVERY_EXPLANATION_PATH":
    cap("tool.recommendation_explanation"),
  "q-api/voice/interview-route.ts POST dependencies.path": Q_TRANSPORT,
  "q-api/voice/routes.ts GET Q_VOICE_ONBOARDING_STEER_PATH": Q_TRANSPORT,
  "q-api/voice/routes.ts GET Q_VOICE_TURN_PATH": Q_TRANSPORT,
  "q-api/voice/routes.ts POST Q_VOICE_SCREEN_PATH": Q_TRANSPORT,
  "q-api/voice/routes.ts POST Q_VOICE_SPEECH_PATH": Q_TRANSPORT,
  "q-api/voice/routes.ts POST Q_VOICE_SPEAK_RELAY_PATH": Q_TRANSPORT,
  "q-api/voice/routes.ts POST Q_VOICE_SESSIONS_PATH": Q_TRANSPORT,
  // RECOVERY A12: a card's focus and its voice verdict on the standard line.
  "q-api/voice/routes.ts POST Q_VOICE_CARD_PATH": Q_TRANSPORT,
  // RECOVERY V: the GPT-Live line (session, delegation, usage, end).
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_SESSIONS_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_DELEGATIONS_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_CANCEL_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_USAGE_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_END_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_TRANSCRIPT_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts GET Q_VOICE_LIVE_PREVIEW_PATH": Q_TRANSPORT,
  "q-api/voice/live/routes.ts GET Q_VOICE_LIVE_AVAILABLE_PATH": Q_TRANSPORT,
  // DUPLEX: the full-duplex line's tool relay, usage report and end.
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_TOOL_PATH": Q_TRANSPORT,
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_USAGE_PATH": Q_TRANSPORT,
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_END_PATH": Q_TRANSPORT,
  // I1 (2026-10-05): a dropped line rejoins on a fresh call, same voice.
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_REJOIN_PATH": Q_TRANSPORT,
  // Q room R7: the line's waiting lines (silence ladder), read by its owner.
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_NARRATION_PATH":
    Q_TRANSPORT,
  // VOICE-BRAIN (2026-10-08): the person's finished turn (the server runs
  // Q for it) and what the voice said (the line's transcript).
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_HEARD_PATH": Q_TRANSPORT,
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_SAID_PATH": Q_TRANSPORT,
  // RECOVERY-2026-10 (A4, A8): a voice turn's terminal outcome, and the
  // server's sideband attach to the realtime call -- the line's transport.
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_OUTCOME_PATH": Q_TRANSPORT,
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_ATTACH_PATH": Q_TRANSPORT,
  "q-api/voice/think.ts POST dependencies.path": Q_TRANSPORT,
  "q-api/voice/think.ts POST `${dependencies.path}/chat/completions`":
    Q_TRANSPORT,
};

/** Every web page (app/**\/page.tsx), by route. */
const PAGE_COVERAGE: Readonly<Record<string, Coverage>> = {
  "/": exempt("the signed-out landing page"),
  "/auth/check-email": exempt("signed-out authentication"),
  "/auth/forgot-password": exempt("signed-out authentication"),
  "/auth/sign-in": exempt("signed-out authentication"),
  "/auth/sign-up": exempt("signed-out authentication"),
  "/auth/update-password": exempt(
    "password entry in the auth provider's own flow; a password never passes through Q",
  ),
  "/auth/two-step": exempt(
    "the authenticator code at sign-in; a session owing it reaches no Q surface",
  ),
  "/settings/security": exempt(
    "two-step verification setup: a secret and codes Q must never see or operate",
  ),
  "/dev/q-presence": exempt("development-only page"),
  "/dev/ui": exempt("development-only page"),
  // Q Workspace W1 (ADR 0077): the shell harness for screenshots.
  "/dev/workspace": exempt("development-only page"),
  "/dev/workspace/blocks": exempt("development-only page"),
  "/dev/daily": exempt("development-only page"),
  "/dev/profile": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/console-nav": exempt("development-only page"),
  "/dev/crm": exempt("development-only page"),
  "/dev/pipeline-import": exempt("development-only page"),
  "/dev/work-review": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/discovery-review": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/account-review": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/org-review": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/presence": exempt("development-only page"),
  "/dev/work": exempt("development-only page"),
  "/dev/briefing": exempt("development-only page"),
  "/dev/q-nav": exempt("development-only page"),
  "/dev/instant-nav": exempt("development-only page (instant-nav harness)"),
  "/dev/q-story": exempt("development-only page (Q Story storyboard)"),
  "/dev/story": exempt(
    "Q Story recording harness; 404 in production unless explicitly enabled",
  ),
  "/dev/story/[page]": exempt(
    "Q Story recording harness; 404 in production unless explicitly enabled",
  ),
  "/dev/instant-nav/company/[id]": exempt(
    "development-only page (instant-nav harness)",
  ),
  "/dev/instant-nav/work": exempt(
    "development-only page (instant-nav harness)",
  ),
  "/dev/instant-nav/investors/[id]": exempt(
    "development-only page (instant-nav harness)",
  ),
  "/dev/voice-preview": exempt("development-only page (local env + flag)"),
  "/dev/q-nav/work": exempt("development-only page"),
  // Q Workspace W3: the deep-links harness (e2e/deep-links.spec.ts).
  "/dev/deep-links": exempt("development-only page (deep-links harness)"),
  "/dev/deep-links/board": exempt("development-only page"),
  "/dev/deep-links/thread": exempt("development-only page"),
  "/dev/deep-links/sections": exempt("development-only page"),
  "/dev/deep-links/dataroom": exempt("development-only page"),
  "/dev/workforce": exempt("development-only page"),
  "/dev/deal-close": exempt("development-only page"),
  "/dev/gateq-v2": exempt("development-only page"),
  "/dev/gateq-review": exempt(
    "development-only page (design review, fictional data)",
  ),
  "/dev/canvas": exempt("development-only page"),
  "/dev/founder-docs": exempt("development-only page"),
  "/dev/relationships": exempt("development-only page"),
  "/dev/brand-preview": exempt("development-only page"),
  "/dev/q-cards": exempt("development-only page"),
  "/dev/q-card-identity": exempt("development-only page"),
  "/dev/q-room": exempt("development-only page"),
  // Owner audit 2026-11-15, Phase 4: the voice room over a simulated line.
  "/dev/voice-room": exempt("development-only page"),
  "/dev/q-attach": exempt("development-only page (lane 8 attachments)"),
  "/dev/results": exempt("development-only page"),
  "/dev/rehearsal-video": exempt("development-only page"),
  "/dev/rehearsals": exempt("development-only page"),
  "/dev/gateq": exempt("development-only page"),
  "/dev/match": exempt("development-only page"),
  "/dev/team": exempt("development-only page"),
  "/u/[handle]": PUBLIC,
  // GateQ: a gateway's public page and the embed another site frames.
  "/g/[publicId]": PUBLIC,
  "/g/[publicId]/embed": PUBLIC,
  // ADMIN block
  "/admin/accounts": OPERATIONS_CONSOLE,
  "/admin/brand": OPERATIONS_CONSOLE,
  "/admin/content": OPERATIONS_CONSOLE,
  "/admin/content/[slug]": OPERATIONS_CONSOLE,
  "/pricing": PUBLIC_SITE,
  "/faq": PUBLIC_SITE,
  "/legal/[slug]": PUBLIC_SITE,
  "/dev/site-content": exempt("development-only page"),
  "/dev/site-content/landing": exempt("development-only page"),
  "/dev/site-content/public/[slug]": exempt("development-only page"),
  "/admin/etiquette": OPERATIONS_CONSOLE,
  "/admin/accounts/[userId]": OPERATIONS_CONSOLE,
  "/admin/organisations": OPERATIONS_CONSOLE,
  "/admin/organisations/[organisationId]": OPERATIONS_CONSOLE,
  "/admin/queue": OPERATIONS_CONSOLE,
  "/admin/verification": OPERATIONS_CONSOLE,
  "/admin/safety": OPERATIONS_CONSOLE,
  "/admin/safety/break-glass/[requestId]": OPERATIONS_CONSOLE,
  "/admin/q": OPERATIONS_CONSOLE,
  "/admin/q/runs/[runId]": OPERATIONS_CONSOLE,
  "/admin/audit": OPERATIONS_CONSOLE,
  "/admin/flags": OPERATIONS_CONSOLE,
  "/admin/analytics": OPERATIONS_CONSOLE,
  "/admin/claims": OPERATIONS_CONSOLE,
  "/admin/billing": OPERATIONS_CONSOLE,
  "/admin/email": OPERATIONS_CONSOLE,
  "/admin/team": OPERATIONS_CONSOLE,
  "/results": cap("navigate.RESULTS"),
  // ADMIN-3 block
  "/admin/reviews": OPERATIONS_CONSOLE,
  "/reviews": cap("tool.propose_human_review"),
  // end ADMIN-3 block
  // end ADMIN block
  "/admin": exempt(
    "Capital Q's admin console: platform operators only, never a place Q sends anyone",
  ),
  "/gateway": cap("navigate.GATEWAY"),
  // F2: GateQ's own page; /gateway now redirects to its "Your gate" tab.
  "/gateq": cap("navigate.GATEWAY"),
  "/onboarding/founder": exempt(
    "the founder interview: Q's own onboarding loop (voice INTERVIEW_FOUNDER)",
  ),
  "/onboarding/investor": exempt(
    "the investor interview: Q's own onboarding loop (voice INTERVIEW_INVESTOR)",
  ),
  "/welcome": exempt("the first-run welcome shown once after sign-up"),
  "/paused": exempt(
    "what an account Q paused sees until an operator reinstates it; nothing to do there",
  ),
  "/connected/google": exempt(
    "where Google returns the connect window: it tells the room how it went and closes (Q offers the connect card)",
  ),
  "/home": cap("navigate.HOME"),
  "/profile": cap("navigate.PROFILE"),
  "/capital": cap("navigate.CAPITAL"),
  "/discover": cap("navigate.DISCOVER"),
  "/explore": cap("navigate.DISCOVER"),
  "/dev/explore": exempt("development-only page"),
  "/dev/discover": exempt("development-only page"),
  "/discover/saved": cap("navigate.SAVED"),
  // Your companies (2026-10-02): reached from Discover's row.
  "/discover/yours": cap("navigate.DISCOVER"),
  "/discover/passed": exempt(
    "the Passed list (doc 19 §68): its one action, Undo pass, is unpass_company by name from any page; opening the list itself needs a navigate destination in the turn reader, whose versions HARDEN owns",
  ),
  "/company/visibility": cap("navigate.COMPANY_VISIBILITY"),
  "/company/interest": cap("navigate.COMPANY_INTEREST"),
  // Founder docs (2026-10-15): "open my data room / deck" lands here.
  "/company/data-room": cap("navigate.OWN_DATA_ROOM"),
  "/relationships": cap("navigate.RELATIONSHIPS"),
  // Decision 106: import a CRM file; Q's side is import_my_pipeline.
  "/relationships/import": cap("tool.import_my_pipeline"),
  // CRM (2026-10-15): the alias of the Hub; it only redirects there.
  "/crm": cap("navigate.RELATIONSHIPS"),
  "/settings": cap("navigate.SETTINGS"),
  "/settings/plan": cap("tool.get_my_plan"),
  // AUTO (ADR 0030): Q's work; Q reads the same with list_q_work.
  "/work": cap("navigate.WORK"),
  // The work board (owner 2026-10-23): a Work tab; Q reads it with my_board.
  "/board": cap("tool.my_board"),
  // Q Workspace §8 A3/A4: the same records as read_my "engagement".
  "/analytics": cap("tool.read_my"),
  "/work/[delegationId]": cap("tool.list_q_work"),
  "/work/[delegationId]/report/[laneId]": DOWNLOAD,
  // DOCS: their documents and brand kit.
  "/documents": cap("navigate.DOCUMENTS"),
  "/documents/unavailable": exempt(
    "where a document link opened in the browser lands when it isn't there; it only shows not-found",
  ),
  // DAILY block: The Q Daily (navigate.DAILY; an edition via get_q_daily).
  "/daily": cap("navigate.DAILY"),
  "/daily/[editionId]": cap("tool.get_q_daily"),
  "/settings/team": cap("tool.read_my"),
  // The organisation admin (decisions 109 and 110): the same screens Q
  // already reads or operates elsewhere, read-only for members; no
  // NAVIGATE destination yet, so Q reaches each by the site map route.
  "/organisation": cap("tool.read_my"),
  "/organisation/members": cap("tool.read_my"),
  "/organisation/roles": cap("tool.read_my"),
  "/organisation/plan": cap("tool.get_my_plan"),
  "/organisation/import": exempt(
    "points to the CRM's import page (/relationships/import), where Q's import tools act",
  ),
  "/organisation/activity": exempt(
    "admins' and owners' activity feed (organisation.activity.view, decided by the API); no Q tool reads it, by design",
  ),
  "/organisation/connections": exempt(
    "the organisation admin's not-built section: it says only that nothing is here yet",
  ),
  "/organisation/data": exempt(
    "the organisation admin's not-built section: it says only that nothing is here yet",
  ),
  "/organisation/privacy": exempt(
    "the organisation admin's not-built section: it says only that nothing is here yet",
  ),
  "/organisation/speaking": exempt(
    "the organisation admin's not-built section: it says only that nothing is here yet",
  ),
  "/organisation/brand": exempt(
    "the organisation admin's not-built section: it says only that nothing is here yet",
  ),
  // Organisation administration (2026-10-21): admins' and owners' reads
  // of the accountability record. The API refuses anyone without
  // organisation.activity.view; Q has no read of the feed by design, so a
  // member cannot reach it through Q either.
  "/settings/activity": exempt(
    "admins' and owners' activity feed (organisation.activity.view, decided by the API); no Q tool reads it, by design",
  ),
  "/settings/team/[userId]": exempt(
    "one member's page for admins and owners (organisation.activity.view, decided by the API); reached from Team, no Q tool reads it, by design",
  ),
  "/join/[token]": cap("offer.team_join"),
  "/settings/memory": cap("navigate.MEMORY"),
  "/settings/data": cap("tool.request_my_data_download"),
  "/settings/usage": cap("navigate.USAGE"),
  "/settings/billing": cap("tool.get_my_plan"),
  // meetfix-57: the reconnect link in Q's answers and notices; it only
  // redirects to Settings (navigate.SETTINGS), where Q already takes them.
  "/settings/reconnect/google": cap("navigate.SETTINGS"),
  "/verification": cap("navigate.VERIFICATION"),
  "/pitch": cap("navigate.PITCH"),
  // One video's page and a new video's, both opened from Pitch & media (ADR 0022).
  "/pitch/new": cap("navigate.PITCH"),
  // ADR 0023: investors for a founder, founders' requests for an investor.
  "/investors": cap("offer.connection_request"),
  "/investors/top": cap("tool.fit_top_candidates"),
  // Q.10: 2-4 picked from Saved, side by side.
  "/discover/saved/compare": cap("tool.fit_compare"),
  // Founder design 2026-09-28: a Q Card by its whole @handle.
  "/find": exempt("the old address of Search; it only redirects"),
  // D6: /company and /mandate are route handlers now (a 307 before any
  // HTML; React #419, live 2026-10-29), not pages.
  "/search": exempt(
    "search by @handle and founders' videos; the People tab opens public Q Cards and Q links them directly",
  ),
  "/investors/[investorOrganisationId]": cap("offer.connection_request"),
  "/investors/[investorOrganisationId]/rehearse": exempt(
    "the old address of a founder's rehearsal with an investor; it only redirects",
  ),
  // REHEARSE block
  "/q-pitch": exempt(
    "Q Pitch tour entry (owner request 15 Oct), flag-gated; the sidebar opens it and Q narrates the tour itself",
  ),
  "/q-pitch/capital-q": exempt(
    "Capital Q's own pitch page, opened only by the Q Pitch founder track while Q narrates it",
  ),
  "/rehearsals": cap("navigate.REHEARSALS"),
  "/rehearsals/investor/[investorOrganisationId]": cap("tool.open_page"),
  "/rehearsals/company/[companyId]": cap("tool.open_page"),
  "/rehearsals/person/[externalPersonId]": cap("tool.open_page"),
  "/rehearsals/meeting/[meetingId]": exempt(
    "the rehearsal suggested when a call was booked; it resolves to the lobby Q opens with open_page",
  ),
  "/rehearsals/live/[rehearsalId]": exempt(
    "the person joins their rehearsal video room from the lobby after choosing to start it",
  ),
  "/rehearsals/r/[rehearsalId]": exempt(
    "the person's own review of one rehearsal, reached from the room and Rehearsals",
  ),
  // end REHEARSE block
  "/pitch/[mediaAssetId]": cap("navigate.PITCH"),
  "/company/[companyId]": cap("tool.open_page"),
  // Overnight A7: a founder as a person, from the Team tab.
  "/company/[companyId]/founder/[position]": cap("tool.open_page"),
  "/relationships/company/[companyId]": cap("tool.open_page"),
  "/relationships/investor/[investorOrganisationId]": cap("tool.open_page"),
  "/relationships/company/[companyId]/messages": cap("tool.open_page"),
  "/relationships/investor/[investorOrganisationId]/messages":
    cap("tool.open_page"),
  // 2026-10-04: a relationship's Diligence and Calls tabs, reached from the
  // relationship page Q opens; Q shares and asks through diligence_documents
  // and books through the schedule tools.
  "/relationships/company/[companyId]/diligence": cap("tool.open_page"),
  "/relationships/investor/[investorOrganisationId]/diligence":
    cap("tool.open_page"),
  "/relationships/company/[companyId]/calls": cap("tool.open_page"),
  "/relationships/investor/[investorOrganisationId]/calls":
    cap("tool.open_page"),
  // The record's deal and close (2026-10-20): the same deal tools as the card.
  "/relationships/company/[companyId]/deal": cap("tool.open_page"),
  "/relationships/investor/[investorOrganisationId]/deal":
    cap("tool.open_page"),
};

const APPS = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function files(dir: string, suffix: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, suffix);
    return name.endsWith(suffix) ? [path] : [];
  });
}

const ROUTE_CALL =
  /\b(?:app|server|instance|fastify|scope)\.(get|post|put|patch|delete)(?:<[^>]*>)?\(\s*([`'"][^`'"]+[`'"]|[A-Za-z_$][\w$.]*)/g;

/** Every route call site in the two services' HTTP sources. */
function routeKeys(): string[] {
  const keys: string[] = [];
  for (const [app, dirs] of [
    ["api", ["src/app.ts", "src/http"]],
    ["q-api", ["src/app.ts", "src/http", "src/voice"]],
  ] as const) {
    const root = join(APPS, app);
    for (const dir of dirs) {
      const path = join(root, dir);
      const sources = dir.endsWith(".ts") ? [path] : files(path, ".ts");
      for (const source of sources) {
        const text = readFileSync(source, "utf8");
        const file = relative(join(root, "src"), source).split("\\").join("/");
        for (const match of text.matchAll(ROUTE_CALL)) {
          const [, method, path] = match;
          if (method === undefined || path === undefined) continue;
          // `headers.get("content-type")` and the like are not routes.
          if (/^["']/.test(path) && !path.slice(1).startsWith("/")) continue;
          keys.push(`${app}/${file} ${method.toUpperCase()} ${path}`);
        }
      }
    }
  }
  return keys;
}

function pageRoutes(): string[] {
  const appDir = join(APPS, "web", "app");
  return files(appDir, "page.tsx").map((page) => {
    const route = relative(appDir, dirname(page))
      .split("\\")
      .join("/")
      .split("/")
      .filter((segment) => !/^\(.*\)$/.test(segment) && segment !== "")
      .join("/");
    return `/${route}`;
  });
}

const CAPABILITY_IDS = new Set(Q_CAPABILITIES.map((c) => c.id));

/**
 * ADR 0040: hand-written mutation routes may only shrink. A new action is
 * declared once in @capital-q/app-actions, which generates its route and
 * its Q tool; this count is the legacy that has not migrated yet.
 */
// P5 (2026-10-05): 92 counted the operations console's 15 writes, which
// ADR 0040 keeps exempt; they are now excluded by classification instead.
// 2026-10-20: 76 once reads by POST stopped counting as writes.
const LEGACY_MUTATION_ROUTES_MAX = 76;

/**
 * Q room W5 (R8): a picture dropped on a document's placeholder in the Q
 * room. The artifact context lives in q-api, where the action registry's
 * generated routes (apps/api) cannot reach it; the drop writes exactly the
 * edit `edit_my_document` USE_PICTURE writes (same instruction, so they
 * replay each other), so Q and the page already have one capability.
 * Named here rather than lifting the legacy ceiling; pending the lead's
 * decision on declaring q-api artifact actions in the registry.
 */
/**
 * Multilingual Q (lane ml, 2026-10-16): the person's language for Q, kept
 * on their q_runtime standing beside the personality. That context lives in
 * q-api, where the registry's generated routes (apps/api) cannot reach it;
 * Q and Settings already share one capability (set_q_language). Named here
 * rather than lifting the legacy ceiling; pending the lead's decision, as
 * the Q room drop below.
 */
const Q_STANDING_SETTINGS: ReadonlySet<string> = new Set([
  "q-api/http/standing.ts PUT Q_STANDING_LANGUAGE_PATH",
]);

/**
 * The person's own edit of a draft's words on its approval card (BIZ-007
 * email; live 2026-10-28 chat reply). Not an action of its own: the
 * revision voids the old approval and asks for a new one on exactly the
 * new words, through the Approval Engine's `revise`; asked to Q, Q
 * prepares a new draft (propose_email / propose_chat_message) for its own
 * approval. Never Q's to call, so never declarable as an app action.
 */
/**
 * Q Workspace §8 A1: what the page reports it showed (engagement), like the
 * feed's impressions. Not an action anyone asks for, so never a declared
 * action; the server resolves the viewer and the database their visibility.
 */
const ANALYTICS_OBSERVATIONS: ReadonlySet<string> = new Set([
  "api/http/engagement.ts POST ENGAGEMENT_EVENTS_PATH",
  "api/http/engagement.ts POST INVESTOR_VIEWS_PATH",
]);

/**
 * Mobile groundwork (2026-12-04): the installed app registers and drops its
 * own push token. Only the device holds the token (after the operating
 * system's permission prompt), so this is never Q's to call and never a
 * declarable app action, like the browser's Web Push subscription.
 */
const DEVICE_PUSH_TOKENS: ReadonlySet<string> = new Set([
  "api/http/push.ts POST PUSH_DEVICES_PATH",
  "api/http/push.ts DELETE PUSH_DEVICE_PATH",
]);

const DRAFT_WORD_EDITS: ReadonlySet<string> = new Set([
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_EMAIL_DRAFT_SUFFIX}`",
  "q-api/http/q-approvals.ts POST `${approvalPath}${Q_APPROVAL_CHAT_DRAFT_SUFFIX}`",
]);

/**
 * Decision 107 (GDPR/NDPA data rights): person-scoped routes served with
 * or without an organisation, so not generated from the action registry
 * (whose routes take an organisation's actor). The download request is
 * the same service as Q's request_my_data_download action; the link is a
 * file download; deletion and its cancel are the person's own legal act
 * with re-authentication, never Q's. Named here rather than lifting the
 * legacy ceiling.
 */
const DATA_RIGHTS_PERSON_ROUTES: ReadonlySet<string> = new Set([
  "api/http/data-rights.ts POST DATA_EXPORTS_PATH",
  "api/http/data-rights.ts POST DATA_EXPORT_LINK_PATH",
  "api/http/data-rights.ts POST ACCOUNT_DELETION_PATH",
  "api/http/data-rights.ts POST ACCOUNT_DELETION_CANCEL_PATH",
]);

const Q_ROOM_DOCUMENT_DROPS: ReadonlySet<string> = new Set([
  "q-api/http/q-artifacts.ts POST `${artifactPath}${Q_ARTIFACT_PLACEHOLDERS_SUFFIX}`",
]);

/**
 * DUPLEX (flag CQ_VOICE_REALTIME): the full-duplex line's own transport —
 * a relay of the model's tool calls into the Tool Registry, its usage
 * reports for the spend cap, and its end. Q transport, exempt under ADR
 * 0040 ("Exempt routes stay exempt ... Q transport"); not a person's
 * action, so never declarable as one. Named here one by one rather than
 * lifting the legacy ceiling; pending the lead's decision.
 */
/**
 * F1 (2026-10-06): the GateQ form's two writes. Both are authorised by an
 * applicant's guest credential that exists only in the founder's browser
 * memory (the embed is a third-party frame): no actor holds it, so neither
 * Q nor a declared action can ever carry it. Named one by one rather than
 * lifting the legacy ceiling; pending the lead's decision.
 */
const GATEQ_GUEST_NOT_ACTIONS: ReadonlySet<string> = new Set([
  "api/http/gateq-apply.ts POST GATEQ_APPLY_ANSWERS_PATH",
  "api/http/gateq.ts POST GATEQ_APPLY_MATERIALS_PATH",
  // GateQ slice 1: the applicant's contact and its one-time code, both
  // authorised by the guest credential only the founder's browser holds
  // (the account variant carries it too). Pending the lead's decision.
  "api/http/gateq-apply.ts POST GATEQ_APPLY_CONTACT_PATH",
  "api/http/gateq-apply.ts POST GATEQ_APPLY_CONTACT_CONFIRM_PATH",
  "api/http/gateq.ts POST GATEQ_APPLY_CONTACT_ACCOUNT_PATH",
  // Journey audit 14 Nov (D5): the signed-in twin of the applicant's start,
  // reopening their own unsent draft (guest credential returned).
  "api/http/gateq.ts POST GATEQ_APPLY_ACCOUNT_START_PATH",
  // GateQ resume (14 Nov): the draft document ticks (guest credential only).
  "api/http/gateq.ts PUT GATEQ_APPLY_MATERIALS_SELECTION_PATH",
  // C3: the applicant's video interview start/end (guest credential only)
  // and the provider's bridge (a per-session bearer, not a person).
  "api/http/gateq-video.ts POST GATEQ_APPLY_VIDEO_PATH",
  "api/http/gateq-video.ts POST GATEQ_APPLY_VIDEO_END_PATH",
  "api/http/gateq-video.ts POST GATEQ_VIDEO_BRIDGE_PATH",
  // G3: the provider's room events (a per-session path token, not a person).
  "api/http/gateq-video.ts POST `${GATEQ_VIDEO_EVENTS_PATH}/:token`",
  // The voice-only interview's start/end (guest credential only) and the
  // speech provider's think bridge (a per-line bearer, not a person).
  "api/http/gateq-voice.ts POST GATEQ_APPLY_VOICE_PATH",
  "api/http/gateq-voice.ts POST GATEQ_APPLY_VOICE_END_PATH",
  "api/http/gateq-voice.ts POST `${GATEQ_VOICE_BRIDGE_PATH}/chat/completions`",
  // Q's opening question for a form-started interview, under the same
  // guest credential. Pending the lead's decision.
  "api/http/gateq-apply.ts POST GATEQ_APPLY_INTERVIEW_OPEN_PATH",
  // P14: authorised by a one-time code only the claimant's inbox holds; no
  // actor carries it, so no declared action can. Pending the lead's decision.
  "api/http/gateq.ts POST COMPANY_CLAIM_CONFIRM_PATH",
]);

const Q_TRANSPORT_NOT_ACTIONS: ReadonlySet<string> = new Set([
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_TOOL_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_USAGE_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_END_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_REJOIN_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_NARRATION_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_HEARD_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_SAID_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_OUTCOME_PATH",
  "q-api/voice/duplex/routes.ts POST Q_VOICE_DUPLEX_ATTACH_PATH",
  "q-api/voice/routes.ts POST Q_VOICE_CARD_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_SESSIONS_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_DELEGATIONS_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_CANCEL_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_USAGE_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_END_PATH",
  "q-api/voice/live/routes.ts POST Q_VOICE_LIVE_TRANSCRIPT_PATH",
  // ADR 0066: the video rehearsal's start, end and the provider's turn
  // bridge are the room's transport, like the live voice session's.
  "q-api/http/rehearsal-video.ts POST Q_REHEARSAL_VIDEO_PATH",
  "q-api/http/rehearsal-video.ts POST Q_REHEARSAL_VIDEO_END_PATH",
  "q-api/http/rehearsal-video.ts POST `${Q_REHEARSAL_VIDEO_BRIDGE_BASE_PATH}/chat/completions`",
  // G3: the provider's room events drive the room's clock (its transport).
  "q-api/http/rehearsal-video.ts POST `${Q_REHEARSAL_VIDEO_EVENTS_BASE_PATH}/:token`",
  // G4: the meeting face's bridge is Q's call transport, not an action.
  "q-api/http/meeting-face.ts POST `${Q_MEETING_FACE_BRIDGE_BASE_PATH}/chat/completions`",
  // RECOVERY-2026-10 (C2): what came of Q's UI acts on the screen; the
  // conversation's own transport, never a person's action.
  "q-api/http/ui-act-receipts.ts POST Q_UI_ACT_RECEIPTS_PATH",
  // RECOVERY-2026-10 (C): a read by code of where the words go; changes nothing.
  "q-api/http/fast-navigation.ts POST Q_FAST_NAVIGATION_PATH",
  // Lane 7: which of the person's own authorised candidates their words
  // mean ("open that"); reads, changes nothing.
  "q-api/http/fast-navigation.ts POST Q_NAVIGATION_CHOOSE_PATH",
  // Q Story ending: which prepared answer a spoken question means; reads,
  // changes nothing.
  "q-api/http/q-pitch-qa.ts POST Q_PITCH_QA_MATCH_PATH",
]);

/**
 * Zino 2026-10-08: "Ask Q to try again" on a held message. The rewrite
 * runs inside the instruction engine and the reviewer, which live in
 * q-api, where the registry's generated routes (apps/api) cannot reach
 * them; it changes nothing outward (a pass becomes an approval card the
 * Approval Engine decides). Named here rather than lifting the legacy
 * ceiling; pending the lead's decision on declaring q-api actions.
 */
const HELD_RETRY: ReadonlySet<string> = new Set([
  // The person's own consent switch for preference learning (owner
  // directive 2026-10-16: learning only with consent). Q's twin is the
  // set_preference_learning tool; the route is the Settings switch.
  "q-api/http/memory.ts POST Q_MEMORY_LEARNING_PATH",
  "q-api/http/workforce.ts POST Q_WORKFORCE_DRAFT_RETRY_PATH",
  // A POST that only reads the person's words into verbs; changes nothing.
  "q-api/http/briefing-command.ts POST Q_BRIEFING_COMMAND_PATH",
]);

/** POST routes that only read (a search with a body), mapped to a read tool. */
const READS_BY_POST: ReadonlySet<string> = new Set([
  "api/http/schedule.ts POST RELATIONSHIP_MEETING_SLOTS_PATH",
  "api/http/schedule.ts POST RELATIONSHIP_MEETING_AVAILABILITY_PATH",
  // The device's seen and dismissed ids are too many for a query string.
  "q-api/http/q-arrival-briefing.ts POST Q_ARRIVAL_BRIEFING_PATH",
]);

/**
 * RECOVERY-2026-10 (C6): page controls get the same rule as routes. Every
 * control a page registers (a literal id, or a PageSection/SettingsCard)
 * is in the generated catalog operate_screen resolves against, with a Q
 * capability whose acts cover its kind; the catalog and the Capability
 * Parity Matrix on disk are current. A new control Q cannot operate --
 * or a stale row -- fails here.
 */
describe("every page control is something Q can operate (RECOVERY C6)", () => {
  // The repository root as the generator finds it, whatever the cwd.
  const ROOT = REPO_ROOT;

  it("the catalog lists exactly the controls registered in source", () => {
    const registered = collectControls(ROOT).map((control) => control.id);
    expect(registered.length).toBeGreaterThan(50);
    expect(Q_CONTROL_CATALOG.map((control) => control.id)).toEqual(registered);
  });

  it("every control has a Q capability whose acts cover its kind", () => {
    expect(CAPABILITY_IDS.has("tool.operate_screen")).toBe(true);
    const web = kindActs(ROOT);
    for (const control of Q_CONTROL_CATALOG) {
      const acts = Q_CONTROL_KIND_ACTS[control.kind];
      expect(acts.length, control.id).toBeGreaterThan(0);
      // The server refuses exactly what the screen cannot do, and no more.
      expect([...acts], control.id).toEqual(web[control.kind]);
    }
  });

  it("the catalog and the matrix on disk are what the generator writes", async () => {
    // The generator's own function: same order, same root, same format.
    const files = await generatedFiles(
      ROOT,
      [...APP_ACTIONS, ...PERSON_ACTIONS],
      qCapabilityId,
    );
    expect(
      readFileSync(files.catalog.file, "utf8"),
      "run node scripts/capability-parity/generate.mjs",
    ).toBe(files.catalog.text);
    expect(
      readFileSync(files.matrix.file, "utf8"),
      "run node scripts/capability-parity/generate.mjs",
    ).toBe(files.matrix.text);
  });
});

describe("every route and page is something Q can do, or exempt with a reason (R20/R33)", () => {
  it("every API route call site is classified", () => {
    const keys = routeKeys();
    expect(keys.length).toBeGreaterThan(100);
    expect(keys.filter((key) => ROUTE_COVERAGE[key] === undefined)).toEqual([]);
  });

  it("every classified route still exists", () => {
    const keys = new Set(routeKeys());
    expect(Object.keys(ROUTE_COVERAGE).filter((key) => !keys.has(key))).toEqual(
      [],
    );
  });

  it("every web page is classified, and every classified page exists", () => {
    const pages = pageRoutes();
    expect(pages.filter((page) => PAGE_COVERAGE[page] === undefined)).toEqual(
      [],
    );
    const real = new Set(pages);
    expect(
      Object.keys(PAGE_COVERAGE).filter((page) => !real.has(page)),
    ).toEqual([]);
  });

  it("nothing a person does is left as backlog", () => {
    const backlog = [
      ...Object.entries(ROUTE_COVERAGE),
      ...Object.entries(PAGE_COVERAGE),
    ].filter(
      ([, coverage]) =>
        "exempt" in coverage && /backlog/i.test(coverage.exempt),
    );
    expect(backlog.map(([key]) => key)).toEqual([]);
  });

  it("no new hand-written mutation route: declare it in the app's action registry (ADR 0040)", () => {
    const handWritten = routeKeys().filter(
      (key) =>
        / (POST|PUT|PATCH|DELETE) /.test(key) &&
        !Q_TRANSPORT_NOT_ACTIONS.has(key) &&
        !GATEQ_GUEST_NOT_ACTIONS.has(key) &&
        !Q_ROOM_DOCUMENT_DROPS.has(key) &&
        !DATA_RIGHTS_PERSON_ROUTES.has(key) &&
        !Q_STANDING_SETTINGS.has(key) &&
        !HELD_RETRY.has(key) &&
        !DRAFT_WORD_EDITS.has(key) &&
        !ANALYTICS_OBSERVATIONS.has(key) &&
        !DEVICE_PUSH_TOKENS.has(key) &&
        // A read by POST (a search with a body) changes nothing.
        !READS_BY_POST.has(key) &&
        // ADR 0040: the operations console stays exempt (never Q's to act
        // on), so its writes are not legacy waiting to migrate.
        ROUTE_COVERAGE[key] !== OPERATIONS_CONSOLE,
    );
    expect(
      handWritten.length,
      "declare the new action in @capital-q/app-actions: its route and Q tool are generated",
    ).toBeLessThanOrEqual(LEGACY_MUTATION_ROUTES_MAX);
  });

  it("every declared action is a route and a Q tool, from one declaration (ADR 0040)", () => {
    for (const action of [...APP_ACTIONS, ...PERSON_ACTIONS]) {
      expect(
        CAPABILITY_IDS.has(qCapabilityId(action) ?? ""),
        `${action.name}: no capability for its generated tool`,
      ).toBe(true);
    }
    const paths = APP_ACTIONS.flatMap((action) =>
      action.http === undefined ? [] : [action.http.path],
    );
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("a route that changes something maps to something Q does, never only a read (action parity 2026-10-02)", () => {
    const byId = new Map(Q_CAPABILITIES.map((c) => [c.id, c]));
    const readOnly = Object.entries(ROUTE_COVERAGE).filter(
      ([key, coverage]) => {
        if (!/ (POST|PUT|PATCH|DELETE) /.test(key)) return false;
        if (!("capability" in coverage)) return false;
        if (READS_BY_POST.has(key)) return false;
        const capability = byId.get(coverage.capability);
        // An offer takes them to the control with its reason; a document
        // hand makes the thing. A tool must act (Prepare -> Approve, or the
        // person's own instant action), except the onboarding loop's own.
        return (
          capability !== undefined &&
          capability.performedBy.kind === "TOOL" &&
          !capability.acts &&
          !capability.surfaces.includes("ONBOARDING")
        );
      },
    );
    expect(readOnly.map(([key]) => key)).toEqual([]);
  });

  it("every capability named is in the registry, and every exemption says why", () => {
    for (const [key, coverage] of [
      ...Object.entries(ROUTE_COVERAGE),
      ...Object.entries(PAGE_COVERAGE),
    ]) {
      if ("capability" in coverage) {
        expect(CAPABILITY_IDS.has(coverage.capability), key).toBe(true);
      } else {
        expect(coverage.exempt.length, key).toBeGreaterThan(20);
      }
    }
  });
});
