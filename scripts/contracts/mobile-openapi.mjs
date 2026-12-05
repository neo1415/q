#!/usr/bin/env node
// Mobile groundwork (2026-12-04; Flutter feasibility audit gap 4): an
// OpenAPI 3.1 document for the endpoints a native app needs, generated from
// the Zod contracts in @capital-q/contracts -- the single source. Nothing
// here restates a field: paths come from the contracts' path constants and
// bodies from their schemas, through Zod's own JSON Schema output.
//
// A schema Zod cannot represent (a transform on a response, a Date, a
// custom check) makes the generator throw, naming the component: it is
// never dropped or loosened to `{}` silently.
//
//   node scripts/contracts/mobile-openapi.mjs             # out/contracts/mobile-openapi.json (gitignored)
//   node scripts/contracts/mobile-openapi.mjs --snapshot  # docs/api/mobile-openapi.json (committed)
//   node scripts/contracts/mobile-openapi.mjs --out <dir>
//
// Needs the contracts package built
// (pnpm exec turbo run build --filter=@capital-q/contracts). The committed
// snapshot is compared by scripts/contracts/mobile-openapi.test.ts, so a
// contract change that alters the mobile surface fails until the snapshot
// is regenerated on purpose.

import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
export const SNAPSHOT_PATH = join(REPO_ROOT, "docs/api/mobile-openapi.json");
export const DEFAULT_OUT_DIR = join(REPO_ROOT, "out/contracts");

/** `/v1/x/:id` -> `/v1/x/{id}` (OpenAPI path templating). */
export function openApiPath(expressPath) {
  return expressPath.replace(/:([A-Za-z][A-Za-z0-9_]*)/gu, "{$1}");
}

async function load(root) {
  // The same zod copy the contracts are built against.
  const require = createRequire(join(root, "packages/contracts/package.json"));
  const zod = await import(pathToFileURL(require.resolve("zod")).href);
  const contracts = await import(
    pathToFileURL(join(root, "packages/contracts/dist/index.js")).href
  );
  return { zod, contracts };
}

function need(contracts, name) {
  const value = contracts[name];
  if (value === undefined) {
    throw new Error(
      `mobile-openapi: @capital-q/contracts has no export ${name}`,
    );
  }
  return value;
}

const BEARER = [{ bearerAuth: [] }];
const ref = (id) => ({ $ref: `#/components/schemas/${id}` });
const json = (id) => ({ "application/json": { schema: ref(id) } });

function uuidParam(name, description) {
  return {
    name,
    in: "path",
    required: true,
    description,
    schema: { type: "string", format: "uuid" },
  };
}

/**
 * Every operation: where it lives (api or q-api), its method and path (from
 * the contracts), and the components its body and answers use. Request
 * bodies and query parameters are the schema's INPUT (defaults optional);
 * responses are its OUTPUT.
 */
function operations(c) {
  const runPath = `${need(c, "Q_RUNS_PATH")}/:runId`;
  const idempotencyKey = {
    name: need(c, "IDEMPOTENCY_KEY_HEADER"),
    in: "header",
    required: true,
    description:
      "A fresh key per logical action; a retry with the same key returns the original result.",
    schema: { type: "string", minLength: 1, maxLength: 200 },
  };
  const companyId = uuidParam("companyId", "The canonical company.");
  return [
    // ---- q-api: Q runs and their event stream -------------------------
    {
      service: "q-api",
      method: "post",
      path: need(c, "Q_RUNS_PATH"),
      operationId: "createQRun",
      summary: "Ask Q: start a run (accepted, not yet answered).",
      parameters: [idempotencyKey],
      request: ["CreateQRunRequest", "CreateQRunRequestSchema"],
      responses: {
        202: ["QRunHandle", "CreateQRunResponseSchema", "Accepted."],
      },
    },
    {
      service: "q-api",
      method: "get",
      path: runPath,
      operationId: "getQRun",
      summary: "A run's current summary.",
      parameters: [uuidParam("runId", "The run.")],
      responses: { 200: ["QRunSummary", "QRunSummarySchema", "The run."] },
    },
    {
      service: "q-api",
      method: "post",
      path: `${runPath}${need(c, "Q_RUN_MESSAGES_SUFFIX")}`,
      operationId: "appendQRunMessage",
      summary: "Add the person's next message to a run.",
      parameters: [uuidParam("runId", "The run."), idempotencyKey],
      request: ["AppendQRunMessageRequest", "AppendQRunMessageRequestSchema"],
      responses: {
        200: [
          "AppendQRunMessageResponse",
          "AppendQRunMessageResponseSchema",
          "Replayed: the message as first stored.",
        ],
        201: [
          "AppendQRunMessageResponse",
          "AppendQRunMessageResponseSchema",
          "Stored.",
        ],
      },
    },
    {
      service: "q-api",
      method: "post",
      path: `${runPath}${need(c, "Q_RUN_CANCEL_SUFFIX")}`,
      operationId: "cancelQRun",
      summary: "Cancel a run.",
      parameters: [uuidParam("runId", "The run.")],
      responses: { 200: ["QRunSummary", "QRunSummarySchema", "The run."] },
    },
    {
      service: "q-api",
      method: "get",
      path: `${runPath}${need(c, "Q_RUN_EVENTS_SUFFIX")}`,
      operationId: "streamQRunEvents",
      summary: "The run's events as Server-Sent Events (resumable).",
      parameters: [
        uuidParam("runId", "The run."),
        {
          name: need(c, "LAST_EVENT_ID_HEADER"),
          in: "header",
          required: false,
          description:
            "The last durable sequence processed; the stream resumes after it. 0 or absent: from the beginning.",
          schema: { type: "string", pattern: "^(0|[1-9][0-9]{0,9})$" },
        },
      ],
      sse: "QStreamEvent",
      sseSchema: "QStreamEventSchema",
    },
    // ---- q-api: navigation, choices, UI act receipts ------------------
    {
      service: "q-api",
      method: "post",
      path: need(c, "Q_FAST_NAVIGATION_PATH"),
      operationId: "resolveQNavigation",
      summary:
        "Resolve a spoken or typed 'take me to...' without a model turn.",
      request: ["QFastNavigationRequest", "QFastNavigationRequestSchema"],
      responses: {
        200: [
          "QFastNavigationResponse",
          "QFastNavigationResponseSchema",
          "Where to go, or what to ask.",
        ],
      },
    },
    {
      service: "q-api",
      method: "post",
      path: need(c, "Q_NAVIGATION_CHOOSE_PATH"),
      operationId: "chooseQNavigation",
      summary: "Pick one of the places Q offered.",
      request: ["QNavigationChooseRequest", "QNavigationChooseRequestSchema"],
      responses: {
        200: [
          "QNavigationChooseResponse",
          "QNavigationChooseResponseSchema",
          "The chosen place.",
        ],
      },
    },
    {
      service: "q-api",
      method: "post",
      path: need(c, "Q_UI_ACT_RECEIPTS_PATH"),
      operationId: "reportQUiActReceipts",
      summary: "Report what the screen did with Q's UI acts and navigations.",
      request: ["QUiActReceiptsRequest", "QUiActReceiptsRequestSchema"],
      responses: {
        200: [
          "QUiActReceiptsResponse",
          "QUiActReceiptsResponseSchema",
          "Accepted count.",
        ],
      },
    },
    {
      service: "q-api",
      method: "post",
      path: need(c, "Q_VOICE_SPEECH_PATH"),
      operationId: "createQSpeech",
      summary: "Hear Q say a short line (text in, audio out; no session).",
      request: ["CreateQSpeechRequest", "CreateQSpeechRequestSchema"],
      audio: need(c, "Q_SPEECH_MEDIA_TYPE"),
    },
    // ---- api: Discover, cards, profile ---------------------------------
    {
      service: "api",
      method: "get",
      path: need(c, "DISCOVERY_COMPANIES_PATH"),
      operationId: "listDiscoveryCompanies",
      summary: "The investor's Discover feed: a cursor page of the slate.",
      parameters: [
        {
          name: "limit",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1 },
        },
        {
          name: "cursor",
          in: "query",
          required: false,
          description: "Opaque; from the previous page. Never an offset.",
          schema: { type: "string" },
        },
      ],
      query: ["DiscoverFiltersQuery", "DiscoverFiltersQuerySchema"],
      responses: {
        200: [
          "DiscoveryCompanySlate",
          "DiscoveryCompanySlateDtoSchema",
          "One page.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: `${need(c, "Q_CARDS_PATH")}/:subjectType/:subjectId`,
      operationId: "getQCard",
      summary: "A person's or organisation's Q Card.",
      parameters: [
        {
          name: "subjectType",
          in: "path",
          required: true,
          schemaFrom: "QCardSubjectTypeSchema",
        },
        uuidParam("subjectId", "The card's subject."),
      ],
      responses: { 200: ["QCard", "QCardDtoSchema", "The card."] },
    },
    {
      service: "api",
      method: "get",
      path: `${need(c, "COMPANIES_PATH")}/:companyId${need(c, "COMPANY_PROFILE_SEGMENT")}`,
      operationId: "getCompanyProfile",
      summary: "A company's profile, as this viewer may see it.",
      parameters: [companyId],
      responses: {
        200: ["CompanyProfile", "CompanyProfileDtoSchema", "The profile."],
      },
    },
    {
      service: "api",
      method: "get",
      path: `${need(c, "COMPANIES_PATH")}/:companyId${need(c, "COMPANY_PROFILE_VIEWER_SEGMENT")}`,
      operationId: "getCompanyProfileViewer",
      summary:
        "The reader's own standing with a company, beside its profile: own interest, the relationship, where questions go, diligence titles, calls, sector labels and arrival values. Not-found exactly where the profile is; an unreadable part is named in `unavailable`.",
      parameters: [companyId],
      responses: {
        200: [
          "CompanyProfileViewer",
          "CompanyProfileViewerDtoSchema",
          "The viewer facts.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: `${need(c, "COMPANIES_PATH")}/:companyId${need(c, "COMPANY_FOUNDERS_SEGMENT")}`,
      operationId: "listCompanyFounders",
      summary:
        "The company's first founders as people (the profile's Team tab), only those the reader may open, each with its position.",
      parameters: [companyId],
      responses: {
        200: [
          "CompanyFounderList",
          "CompanyFounderListDtoSchema",
          "The founders.",
        ],
      },
    },
    // ---- api: relationships and interest -------------------------------
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_INVESTOR_RELATIONSHIPS_PATH"),
      operationId: "listInvestorRelationships",
      summary: "The investor organisation's own relationships.",
      responses: {
        200: ["RelationshipList", "RelationshipListDtoSchema", "The list."],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_COMPANY_RELATIONSHIPS_PATH"),
      operationId: "listCompanyRelationships",
      summary: "A company's own relationships.",
      parameters: [companyId],
      responses: {
        200: ["RelationshipList", "RelationshipListDtoSchema", "The list."],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_COMPANY_INTEREST_PATH"),
      operationId: "getCompanyInterest",
      summary: "The caller's investor organisation's interest in a company.",
      parameters: [companyId],
      responses: {
        200: [
          "CompanyInterestStatus",
          "CompanyInterestStatusDtoSchema",
          "The interest, or null.",
        ],
      },
    },
    {
      service: "api",
      method: "post",
      path: need(c, "NETWORK_COMPANY_EXPRESS_INTEREST_PATH"),
      operationId: "expressInterest",
      summary: "Express interest in a company (server-confirmed; not a match).",
      parameters: [companyId, idempotencyKey],
      request: ["ExpressInterestRequest", "ExpressInterestRequestSchema"],
      responses: {
        200: [
          "ExpressInterestResult",
          "ExpressInterestResultDtoSchema",
          "Replayed.",
        ],
        201: [
          "ExpressInterestResult",
          "ExpressInterestResultDtoSchema",
          "Expressed.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_RELATIONSHIP_DIGESTS_PATH"),
      operationId: "listRelationshipDigests",
      summary:
        "The Relationships list cards' facts for rows of the caller's own list: counterpart, last message, next call, next reminder, diligence. Unreadable parts are null.",
      parameters: [
        {
          name: "ids",
          in: "query",
          required: true,
          description:
            "Comma-separated relationship ids from the caller's own list (at most 20); others are left out.",
          schema: { type: "string" },
        },
        {
          name: "companyId",
          in: "query",
          required: false,
          description:
            "A founder's own company; absent: the caller's investor organisation.",
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        200: [
          "RelationshipDigestList",
          "RelationshipDigestListSchema",
          "The cards, in the order of the caller's own list.",
        ],
      },
    },
    // ---- api: the Relationships pipeline, Needs you and next steps -------
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_INVESTOR_PIPELINE_PATH"),
      operationId: "queryInvestorPipeline",
      summary:
        "The caller's investor organisation's pipeline, a page at a time. sort=suitability ranks each page by Suitability with their own mandate (unknown last, ties in the API's order) and pages by the API's cursor; a Unicorn Potential view (unicorn, unicorn-scored, unicorn-40/60/80, unicorn-insufficient) ranks the whole pipeline (up to 10 pages read) and pages it by its own opaque cursor. Scores are the Q API's for this reader; unicornAvailable says whether any Unicorn Potential was sent (premium). Pass nextCursor back as given.",
      parameters: [
        {
          name: "q",
          in: "query",
          required: false,
          description: "Search text (at most 120 characters).",
          schema: { type: "string", maxLength: 120 },
        },
        {
          name: "state",
          in: "query",
          required: false,
          description: "Only relationships in this state.",
          schema: { type: "string" },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          description:
            "recent (default), oldest, name, name-desc, suitability, or a Unicorn Potential view.",
          schema: {
            type: "string",
            enum: [
              "recent",
              "oldest",
              "name",
              "name-desc",
              ...need(c, "RANKED_PIPELINE_SORTS"),
            ],
          },
        },
        {
          name: "cursor",
          in: "query",
          required: false,
          description: "The previous page's nextCursor, unchanged.",
          schema: { type: "string", maxLength: 1024 },
        },
        {
          name: "pageSize",
          in: "query",
          required: false,
          description: "1 to 50 (a Unicorn view always pages by 50).",
          schema: { type: "integer", minimum: 1, maximum: 50 },
        },
      ],
      responses: {
        200: [
          "RelationshipPipeline",
          "RelationshipPipelineDtoSchema",
          "One page, in the order asked.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_RELATIONSHIPS_NEEDS_YOU_PATH"),
      operationId: "getRelationshipNeedsYou",
      summary:
        "What needs the caller on Relationships: every relationship of their own list with its one next step (codes; the client words them) and when it last moved, the counts by state, and (unless parts=steps) the Needs you queue, newest first: notices folded per relationship and kind, due reminders, their own steps, a founder's deck reading to check, an investor's investments with no amount recorded. unavailable: the notices could not be read.",
      parameters: [
        {
          name: "companyId",
          in: "query",
          required: false,
          description:
            "A founder's own company; absent: the caller's investor organisation.",
          schema: { type: "string", format: "uuid" },
        },
        {
          name: "parts",
          in: "query",
          required: false,
          description: "all (default) or steps (no queue).",
          schema: { type: "string", enum: ["all", "steps"] },
        },
      ],
      responses: {
        200: [
          "RelationshipNeedsYou",
          "RelationshipNeedsYouDtoSchema",
          "The steps, the counts and the queue.",
        ],
      },
    },
    // ---- api: one relationship's record, from either side ----------------
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_COMPANY_RELATIONSHIP_RECORD_PATH"),
      operationId: "getInvestorSideRelationshipRecord",
      summary:
        "The caller's investor organisation's record with one company: the company as the network shows it, where they stand, the own interest, the playable pitch, and (as the state calls for) messages, calls, diligence, the brief, the pass or the commitments. Unreadable parts are null. A company they may not see is a 404, the same as none.",
      parameters: [companyId],
      responses: {
        200: [
          "InvestorSideRelationshipRecord",
          "InvestorSideRelationshipRecordSchema",
          "The record.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_INVESTOR_RELATIONSHIP_RECORD_PATH"),
      operationId: "getCompanySideRelationshipRecord",
      summary:
        "A founder's own company's record with one investor organisation: the name they may know them by, the pending interest, the investor as Discover shows them, where they stand and (as the state calls for) messages, calls, diligence, the brief, the pass or the commitments. Unreadable parts are null. A company not theirs, or an investor nothing names to them, is a 404.",
      parameters: [
        uuidParam("investorOrganisationId", "The investor organisation."),
        {
          name: "companyId",
          in: "query",
          required: true,
          description: "The founder's own company.",
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        200: [
          "CompanySideRelationshipRecord",
          "CompanySideRelationshipRecordSchema",
          "The record.",
        ],
      },
    },
    // ---- q-api: the person's own work -------------------------------------
    {
      service: "q-api",
      method: "get",
      path: need(c, "Q_WORK_PATH"),
      operationId: "listQWork",
      summary:
        "The person's own Q work, newest first (at most 20). With counterpartId: only the jobs with a lane for that company or investor organisation, each with only those lanes.",
      parameters: [
        {
          name: "counterpartId",
          in: "query",
          required: false,
          description: "A company or investor organisation, by canonical id.",
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        200: ["QWorkList", "QWorkListDtoSchema", "The work."],
      },
    },
    // ---- api: Discover with the mandate so far ---------------------------
    {
      service: "api",
      method: "post",
      path: `${need(c, "INVESTORS_PATH")}/:investorOrganisationId${need(c, "INVESTOR_MANDATES_SUFFIX")}${need(c, "INVESTOR_MANDATE_START_DISCOVER_SUFFIX")}`,
      operationId: "startDiscoverWithMandate",
      summary:
        "Switch Discover on with the mandate so far: the one draft becomes active when none is; otherwise the outcome says why nothing changed.",
      parameters: [
        uuidParam(
          "investorOrganisationId",
          "The caller's own investor organisation (from GET /v1/q/me/context).",
        ),
        idempotencyKey,
      ],
      request: [
        "StartDiscoverWithMandateRequest",
        "StartDiscoverWithMandateRequestSchema",
      ],
      responses: {
        200: [
          "StartDiscoverWithMandateResult",
          "StartDiscoverWithMandateResponseSchema",
          "The outcome, and the mandate Discover uses.",
        ],
      },
    },
    // ---- api: a first-stage report's next step ----------------------------
    {
      service: "api",
      method: "post",
      path: need(c, "Q_WORK_LANE_REPORT_STEPS_PATH"),
      operationId: "sendQWorkReportStep",
      summary:
        "Send one of a first-stage report's next steps (a call, the open questions, or a polite pass) to the founder, on the person's own yes; the relationship is read from their own report. A pass also stops Q's work on that founder. A blocked step is a 409 with the reason; another person's report is a 404.",
      parameters: [
        uuidParam("delegationId", "The caller's own delegation."),
        uuidParam("laneId", "The lane the report is on."),
        idempotencyKey,
      ],
      request: ["QWorkReportStepRequest", "QWorkReportStepRequestSchema"],
      responses: {
        200: [
          "QWorkReportStepResult",
          "QWorkReportStepResultSchema",
          "Sent; and for a pass, whether Q's work was stopped.",
        ],
      },
    },
    // ---- api: the raise as a CSV file ------------------------------------
    {
      service: "api",
      method: "get",
      path: need(c, "COMPANY_FUNDRAISING_EXPORT_PATH"),
      operationId: "exportCompanyFundraising",
      summary:
        "The founder's own raise as a CSV file (investor, amount, currency, level, confirmed or soft). Another company's id is a 404.",
      parameters: [companyId],
      csv: true,
    },
    // ---- api: native push devices --------------------------------------
    {
      service: "api",
      method: "post",
      path: need(c, "PUSH_DEVICES_PATH"),
      operationId: "registerPushDevice",
      summary: "Register or refresh this install's push token.",
      request: ["PushDeviceRegisterRequest", "PushDeviceRegisterRequestSchema"],
      responses: {
        200: ["PushDevice", "PushDeviceDtoSchema", "Already registered."],
        201: ["PushDevice", "PushDeviceDtoSchema", "Registered."],
      },
    },
    {
      service: "api",
      method: "delete",
      path: need(c, "PUSH_DEVICE_PATH"),
      operationId: "unregisterPushDevice",
      summary: "Unregister one of the person's own devices.",
      parameters: [uuidParam("deviceId", "The device.")],
      responses: { 204: [null, null, "Unregistered."] },
    },
    // ---- q-api: who the person acts as (the first read) ----------------
    {
      service: "q-api",
      method: "get",
      path: need(c, "Q_ME_CONTEXT_PATH"),
      operationId: "getMeContext",
      summary:
        "Who the signed-in person acts as (founder's company, investor's organisation or none), their journey, where their setup stands, and where they go on arrival (from the device's own facts in the query).",
      query: ["QMeContextQuery", "QMeContextQuerySchema"],
      responses: {
        200: ["QMeContext", "QMeContextSchema", "Their own context."],
      },
    },
    // ---- api: the sign-up name onto the profile, once --------------------
    {
      service: "api",
      method: "post",
      path: need(c, "ME_SIGNUP_NAME_PATH"),
      operationId: "adoptSignupName",
      summary:
        "Put the name typed at sign-up on the person's own profile, only when it has none; never overwrites, so a repeat changes nothing.",
      request: ["AdoptSignupNameRequest", "AdoptSignupNameRequestSchema"],
      responses: {
        200: [
          "AdoptSignupNameResponse",
          "AdoptSignupNameResponseSchema",
          "The profile's name now, and whether this call wrote it.",
        ],
      },
    },
    {
      service: "q-api",
      method: "get",
      path: `${runPath}${need(c, "Q_RUN_PREPARED_SUFFIX")}`,
      operationId: "getQRunPrepared",
      summary:
        "What a run Q was asked to prepare has come to: working, an approval to decide, Q's answer, or failed.",
      parameters: [uuidParam("runId", "The run.")],
      responses: {
        200: ["QRunPrepared", "QRunPreparedSchema", "Where the run stands."],
      },
    },
    {
      service: "q-api",
      method: "get",
      path: `${runPath}${need(c, "Q_RUN_REPLY_DRAFT_SUFFIX")}`,
      operationId: "getQRunReplyDraft",
      summary:
        "A reply Q was asked to draft: working, ready (the message body, and the waiting approval holding Q's prepared copy, which the client declines through the approval rejection route), or failed. Reads only.",
      parameters: [uuidParam("runId", "The run.")],
      responses: {
        200: [
          "QRunReplyDraft",
          "QRunReplyDraftSchema",
          "Where the draft stands.",
        ],
      },
    },
    // ---- q-api: a Q room card (what Q brings into the room) -------------
    {
      service: "q-api",
      method: "get",
      path: need(c, "Q_ROOM_CARD_PATH"),
      operationId: "getRoomCard",
      summary:
        "One Q room card, filled from the pages' own reads as the person. A card they may not see is a 404. A null href means the record's own page.",
      parameters: [
        {
          name: "object",
          in: "path",
          required: true,
          schemaFrom: "QRoomObjectSchema",
        },
        uuidParam("id", "The record the card shows."),
      ],
      query: ["QRoomCardQuery", "QRoomCardQuerySchema"],
      responses: {
        200: ["QRoomCardView", "QRoomCardViewSchema", "The card."],
      },
    },
    // ---- q-api: the search palette ---------------------------------------
    {
      service: "q-api",
      method: "get",
      path: need(c, "Q_SEARCH_PALETTE_PATH"),
      operationId: "getSearchPalette",
      summary:
        "Search as the person: names only among people they already see (their relationships and, for a founder, Discover's investors), a Q Card by its whole @handle in their audience, and network videos disclosure shows them. Codes and data; the client words them.",
      query: ["QSearchPaletteQuery", "QSearchPaletteQuerySchema"],
      responses: {
        200: [
          "QSearchPaletteResult",
          "QSearchPaletteResultSchema",
          "EMPTY, NAMES, CARD or NO_CARD.",
        ],
      },
    },
    // ---- api: an invitation link's preview (mobile loaders item 13) ----
    {
      service: "api",
      method: "get",
      path: need(c, "INVITATION_PREVIEW_PATH"),
      operationId: "previewInvitation",
      summary:
        "What an invitation link invites to (signed in or not; the token in a header). invitationId and expiresAt are present only when the signed-in caller is the person it was sent to (verified email), it is pending and they are not already in. Unknown token: 404.",
      parameters: [
        {
          name: need(c, "INVITATION_TOKEN_HEADER"),
          in: "header",
          required: true,
          description: "The invitation link's token.",
          schema: { type: "string" },
        },
      ],
      responses: {
        200: [
          "InvitationPreviewWithOwn",
          "InvitationPreviewWithOwnDtoSchema",
          "The preview.",
        ],
      },
    },
    // ---- q-api: Explore's search (mobile loaders item 12) -------------
    {
      service: "q-api",
      method: "get",
      path: need(c, "Q_EXPLORE_SEARCH_PATH"),
      operationId: "getExploreSearch",
      summary:
        "Explore's search as the person: removable chips read from the query (stages, industry sectors, countries; no model), the index's companies and pitches after disclosure, and names matched only among their own relationships and, for a founder, Discover's investors; related searches from the results' declared facts. Codes and data; the client words them.",
      query: ["QExploreSearchQuery", "QExploreSearchQuerySchema"],
      responses: {
        200: [
          "QExploreSearchResult",
          "QExploreSearchResultSchema",
          "The results.",
        ],
      },
    },
    // ---- api: the profile's onboarding answers (mobile loaders item 10) -
    {
      service: "api",
      method: "get",
      path: need(c, "ME_PROFILE_ANSWERS_PATH"),
      operationId: "getProfileAnswers",
      summary:
        "What the person answered in onboarding for the side they act for (resolved on the server): their latest session, taxonomy labels in one batch, an investor's active mandate (over the answers it began from) and a founder's current capital objective (the raise). An unreadable part is named in `unavailable`. Grouping and wording are the client's.",
      responses: {
        200: [
          "ProfileAnswers",
          "ProfileAnswersDtoSchema",
          "READ, NONE or UNAVAILABLE.",
        ],
      },
    },
    // ---- api: an investor's company requests (mobile loaders item 9) ---
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_CONNECTION_REQUESTS_PATH"),
      operationId: "listConnectionRequests",
      summary:
        "The active investor organisation's inbox of founders' Connection Requests, newest first, each with overtakenByMatch: still unanswered while the two are already matched another way (nothing left to answer). False when the relationships cannot be read. Fit stays q-api GET /v1/fit/companies?ids=.",
      responses: {
        200: [
          "IncomingConnectionRequestInbox",
          "IncomingConnectionRequestInboxDtoSchema",
          "The inbox.",
        ],
      },
    },
    // ---- api: verification standing (mobile loaders item 11) ----------
    {
      service: "api",
      method: "get",
      path: need(c, "KYB_PATH"),
      operationId: "getKyb",
      summary:
        "The caller's own and their active organisation's verification standing, with the server's nudge (where the reminder stands, null when nothing is asked), optional (the person's own check is only offered) and parts (what the form still asks for). Codes only.",
      responses: {
        200: ["KybView", "KybViewDtoSchema", "The standing."],
      },
    },
    // ---- api: the investor's book (mobile loaders item 14) -------------
    {
      service: "api",
      method: "get",
      path: need(c, "NETWORK_MY_COMMITMENTS_PATH"),
      operationId: "getMyCommitments",
      summary:
        "The investor's own commitments across companies with their per-currency totals (never converted). With include=unrecorded, also the INVESTED companies with no commitment of theirs at all (an amount not known, never a zero); null when their relationships could not be read.",
      parameters: [
        {
          name: "include",
          in: "query",
          required: false,
          description: "unrecorded: add the invested companies with none.",
          schema: { type: "string", enum: ["unrecorded"] },
        },
      ],
      responses: {
        200: ["MyCommitments", "MyCommitmentsDtoSchema", "The book."],
      },
    },
    // ---- api: GateQ page reads (mobile loaders item 15) ----------------
    {
      service: "api",
      method: "get",
      path: need(c, "GATEQ_OWN_GATEWAY_PATH"),
      operationId: "getOwnGateway",
      summary:
        "The caller's investor organisation (from the verified actor) and its gateway: an open one first, else the first (a paused one is still theirs to reopen), else null. 404 when they act for no investor organisation.",
      responses: {
        200: ["OwnGateway", "OwnGatewayDtoSchema", "Their gateway."],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "GATEQ_OWN_GATEWAY_POLICY_PATH"),
      operationId: "getOwnGatewayPolicy",
      summary:
        "Their gateway as GET /v1/gateq/own-gateway picks it, its policy (null when none or unreadable) and their ACTIVE mandate written out in plain words for the rules editor (null when none). Nothing is drafted or published.",
      responses: {
        200: [
          "OwnGatewayPolicy",
          "OwnGatewayPolicyDtoSchema",
          "The gateway, its policy and the mandate in words.",
        ],
      },
    },
    {
      service: "api",
      method: "get",
      path: need(c, "GATEQ_PUBLIC_GATEWAY_ME_PATH"),
      operationId: "getGatewayApplicantMe",
      summary:
        "What the signed-in person's GateQ form starts from at this gateway: a founder's company prefill and documents they could share (codes; the client words the type), and their own application here within the server's one-application window. Only the caller's own data; an unknown, unpublished or disabled gateway is the public read's same 404. The contact email is the client's own signed-in email.",
      parameters: [
        {
          name: "publicId",
          in: "path",
          required: true,
          description: "The gateway's public id.",
          schema: { type: "string" },
        },
      ],
      responses: {
        200: [
          "GatewayApplicantMe",
          "GatewayApplicantMeDtoSchema",
          "The form's start and whether they applied.",
        ],
      },
    },
  ];
}

/** Zod -> JSON Schema for one registry; throws naming what failed. */
function schemasFor(zod, entries, io) {
  const registry = zod.registry();
  for (const [id, schema] of entries) registry.add(schema, { id });
  try {
    return zod.toJSONSchema(registry, {
      io,
      target: "draft-2020-12",
      unrepresentable: "throw",
      reused: "ref",
      uri: (id) => `#/components/schemas/${id}`,
    }).schemas;
  } catch (error) {
    // Find which one, so the message names it.
    for (const [id, schema] of entries) {
      try {
        zod.toJSONSchema(schema, { io, unrepresentable: "throw" });
      } catch (inner) {
        throw new Error(
          `mobile-openapi: ${id} (${io}) cannot be represented as JSON Schema: ${inner instanceof Error ? inner.message : String(inner)}`,
          { cause: inner },
        );
      }
    }
    throw error;
  }
}

/**
 * Zod puts sub-schemas used more than once in a `__shared` entry's $defs and
 * points at them as `<uri>__shared#/$defs/schemaN`, which is not a valid
 * reference inside one OpenAPI document. Each becomes its own component
 * (`InputShared3`, `OutputShared7`: input and output differ, so the
 * prefixes keep them apart) and every reference is rewritten to it.
 */
function flattenShared(schemas, prefix) {
  const { __shared: shared, ...named } = schemas;
  const defs = shared?.$defs ?? {};
  const rename = (name) => `${prefix}Shared${name.replace(/^schema/u, "")}`;
  const rewrite = (value) => {
    if (Array.isArray(value)) return value.map(rewrite);
    if (value === null || typeof value !== "object") return value;
    const out = {};
    for (const [key, inner] of Object.entries(value)) {
      if (key === "$schema" || key === "$id") continue;
      if (key === "$ref" && typeof inner === "string") {
        const match = /^#\/components\/schemas\/__shared#\/\$defs\/(.+)$/u.exec(
          inner,
        );
        out[key] =
          match?.[1] === undefined
            ? inner
            : `#/components/schemas/${rename(match[1])}`;
        if (inner.includes("__shared") && match === null) {
          throw new Error(`mobile-openapi: unexpected reference ${inner}`);
        }
        continue;
      }
      out[key] = rewrite(inner);
    }
    return out;
  };
  const out = {};
  for (const [id, schema] of Object.entries(named)) out[id] = rewrite(schema);
  for (const [name, schema] of Object.entries(defs)) {
    out[rename(name)] = rewrite(schema);
  }
  return out;
}

export async function buildMobileOpenApi(root = REPO_ROOT) {
  const { zod, contracts: c } = await load(root);
  const ops = operations(c);

  const inputs = new Map();
  const outputs = new Map();
  const add = (map, pair) => {
    const [id, exportName] = pair;
    const schema = need(c, exportName);
    const existing = map.get(id);
    if (existing !== undefined && existing !== schema) {
      throw new Error(`mobile-openapi: component ${id} names two schemas`);
    }
    map.set(id, schema);
  };
  for (const op of ops) {
    if (op.request) add(inputs, op.request);
    if (op.query) add(inputs, op.query);
    for (const [, id, exportName] of Object.entries(op.responses ?? {}).map(
      ([status, value]) => [status, ...value],
    )) {
      if (id !== null) add(outputs, [id, exportName]);
    }
    if (op.sse) add(outputs, [op.sse, op.sseSchema]);
  }
  add(outputs, ["ProblemDetails", "ProblemDetailsSchema"]);
  for (const id of inputs.keys()) {
    if (outputs.has(id)) {
      throw new Error(`mobile-openapi: ${id} is both a request and a response`);
    }
  }

  const inputSchemas = flattenShared(
    schemasFor(zod, [...inputs], "input"),
    "Input",
  );
  const outputSchemas = flattenShared(
    schemasFor(zod, [...outputs], "output"),
    "Output",
  );
  const components = Object.fromEntries(
    Object.entries({ ...inputSchemas, ...outputSchemas }).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    ),
  );

  const problemContent = {
    [need(c, "PROBLEM_CONTENT_TYPE")]: { schema: ref("ProblemDetails") },
  };
  const servers = {
    api: [
      {
        url: "{apiOrigin}",
        description: "Capital Q API (apps/api)",
        variables: { apiOrigin: { default: "https://api.example.invalid" } },
      },
    ],
    "q-api": [
      {
        url: "{qApiOrigin}",
        description: "Capital Q Q API (apps/q-api)",
        variables: {
          qApiOrigin: { default: "https://q-api.example.invalid" },
        },
      },
    ],
  };

  const paths = {};
  for (const op of ops) {
    const path = openApiPath(op.path);
    const item = (paths[path] ??= { servers: servers[op.service] });
    if (item.servers !== servers[op.service]) {
      throw new Error(`mobile-openapi: ${path} is served by two services`);
    }
    const parameters = (op.parameters ?? []).map((parameter) => {
      if (parameter.schemaFrom === undefined) return parameter;
      const { schemaFrom, ...rest } = parameter;
      const schema = zod.toJSONSchema(need(c, schemaFrom), {
        io: "input",
        unrepresentable: "throw",
      });
      delete schema.$schema;
      return { ...rest, schema };
    });
    if (op.query) {
      const [id] = op.query;
      const schema = inputSchemas[id];
      if (schema?.type !== "object" || schema.properties === undefined) {
        throw new Error(`mobile-openapi: query ${id} is not a flat object`);
      }
      const required = new Set(schema.required ?? []);
      for (const [name, property] of Object.entries(schema.properties)) {
        parameters.push({
          name,
          in: "query",
          required: required.has(name),
          schema: property,
        });
      }
    }
    const responses = {};
    if (op.sse) {
      responses[200] = {
        description:
          "Server-Sent Events. Each event's `event:` is the QStreamEvent `type`, `data:` its JSON, and `id:` the durable sequence (durable events only). Heartbeats are SSE comments.",
        content: {
          [need(c, "Q_SSE_CONTENT_TYPE")]: {
            schema: { type: "string" },
            "x-sse-event-data": ref(op.sse),
          },
        },
      };
    }
    if (op.audio) {
      responses[200] = {
        description: "The audio.",
        content: {
          [op.audio]: {
            schema: { type: "string", contentMediaType: op.audio },
          },
        },
      };
    }
    if (op.csv) {
      responses[200] = {
        description: "The CSV file: every cell quoted, formulas neutralised.",
        content: {
          [need(c, "CSV_CONTENT_TYPE")]: { schema: { type: "string" } },
        },
      };
    }
    for (const [status, [id, , description]] of Object.entries(
      op.responses ?? {},
    )) {
      responses[status] =
        id === null ? { description } : { description, content: json(id) };
    }
    responses.default = {
      description: "RFC 9457 problem details.",
      content: problemContent,
    };
    item[op.method] = {
      operationId: op.operationId,
      summary: op.summary,
      tags: [op.service],
      security: BEARER,
      ...(parameters.length === 0 ? {} : { parameters }),
      ...(op.request
        ? { requestBody: { required: true, content: json(op.request[0]) } }
        : {}),
      responses,
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Capital Q mobile API",
      version: "1",
      description:
        "Generated from @capital-q/contracts by scripts/contracts/mobile-openapi.mjs. Do not edit by hand. Bearer tokens are Supabase Auth access tokens; every route authorises on the server.",
    },
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    tags: [
      { name: "api", description: "apps/api" },
      { name: "q-api", description: "apps/q-api" },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
      schemas: components,
    },
  };
}

export function renderMobileOpenApi(document) {
  return `${JSON.stringify(document, null, 2)}\n`;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const file = args.includes("--snapshot")
    ? SNAPSHOT_PATH
    : join(
        outIndex === -1 ? DEFAULT_OUT_DIR : resolve(args[outIndex + 1] ?? ""),
        "mobile-openapi.json",
      );
  const text = renderMobileOpenApi(await buildMobileOpenApi());
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`mobile-openapi: wrote ${file}`);
}
