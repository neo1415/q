# Web logic to bearer APIs: audit (4 Dec 2026)

Owner goal (4 Dec 2026): a native mobile client must do everything through the bearer-token APIs (`apps/api` `/v1` and `apps/q-api` `/v1`), never through the Next.js app. This audit classifies the web's own server code by what a phone would lose if it skipped the web. Background: [`2026-12-04-flutter-mobile-feasibility.md`](2026-12-04-flutter-mobile-feasibility.md).

Read from code at `e9e98c761` (branch `mobile-endpoints`). Scope: every Next route handler (`apps/web/app/**/route.ts`, 47 files) and every `"use server"` module in `apps/web` (88 files). Page loaders (server components) are out of scope; see "Beyond this scope" at the end.

## Classes

- **THIN**: validates input and makes one or a few calls to api/q-api with the person's token. It adds no rule or composition a client could not reproduce trivially. Parallel independent reads, wording of refusals and shape filtering count as thin.
- **LOGIC**: composes several reads, applies a product rule, derives data, calls a provider or holds state. A phone would have to re-implement it.
- **WEB-ONLY**: genuinely browser-only (cookies, Supabase browser session, CSP, redirects, public share assets). The table says what a phone uses instead.

Priority for LOGIC weights the mobile MVP (sign-in, Discover, company profile, Q chat with streaming, voice, push, interest/save/pass, approvals): **P0** blocks every screen; **P1** MVP screen; **P2** MVP-adjacent; **P3** later or web-only audience.

## Headline

| Scope                       | THIN    | LOGIC  | WEB-ONLY | Total   |
| --------------------------- | ------- | ------ | -------- | ------- |
| Route handlers              | 37      | 2      | 8        | 47      |
| `"use server"` modules      | 73      | 11     | 4        | 88      |
| Server-only helper (shared) |         | 1      |          | 1       |
| **All**                     | **110** | **14** | **12**   | **136** |

- `askQAction` (`features/q/actions.ts`) is **THIN**, verified: it validates and makes one `createQRun` call. The stale-conversation rule already lives in q-api (`ifConversationUnavailable`).
- Every `app/api/q-*` route is **THIN**: each relays to one q-api path under the person's token (`q-ask` through `askQAction`). The voice relays (`q-voice-live`, `q-voice-duplex`) and `q-stream` only re-validate against the shared contracts. A phone calls the q-api paths directly.
- The one LOGIC item every screen needs was the **own context** (`features/q/context.ts`: founder or investor, journey, setup state). **Moved in this batch** (below), with Work's `preparedAction`. Counts above are before the batch; after it, 12 LOGIC remain.

## Moved in this batch

| Old (web)                                                                                                                                               | New                                                                                                                                                                                                                                                | Notes                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `features/q/context.ts`: founder/investor lookups, absence rule, `ownJourneyOf`, `resolveOnboardingState` (and its copy in q-api's arrival composition) | Rule: `@capital-q/q-core/arrival` (`resolveOwnContextFrom`, `onboardingStateOf`, `ownJourneyOf`, `journeyOf`). Route: q-api `GET /v1/q/me/context` (`QMeContextSchema`). Client: `getMeContext`. Absence classifier: api-client `isAbsenceProblem` | One rule for web pages, the arrival briefing and a phone. The web keeps its direct per-request reads (no extra q-api hop on every page) but applies the shared rule; behaviour unchanged (its 14 own-context tests pass unchanged). In the mobile OpenAPI snapshot. |
| `features/work/work-page-actions.ts` `preparedAction`: run status plus pending approvals folded into WORKING / APPROVAL / ANSWER / FAILED               | Rule: q-core `preparedOf`. Route: q-api `GET /v1/q/runs/:runId/prepared` (`QRunPreparedSchema`), reading q-api's own run and approval routes in process under the caller's token. Client: `getQRunPrepared`                                        | The web action is a thin caller; it keeps only its own words for an answer without text. In the mobile OpenAPI snapshot.                                                                                                                                            |

## Route handlers (`apps/web/app/**/route.ts`)

| File                                               | Class    | What it does                                                           | Target / phone uses                                              | Pri |
| -------------------------------------------------- | -------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------- | --- |
| `(app)/admin/attribution.csv`                      | LOGIC    | Builds the attribution CSV from `getAdminAttribution`                  | api `GET /v1/admin/attribution/export` (CSV); admin stays on web | P3  |
| `(app)/admin/billing/fees.csv`                     | THIN     | Passes api's fee-ledger CSV through                                    | api                                                              |     |
| `(app)/admin/claims/[requestId]/evidence`          | THIN     | Passes claim evidence file through                                     | api                                                              |     |
| `(app)/admin/content/image/[documentId]`           | THIN     | Admin check, then document file                                        | api                                                              |     |
| `(app)/admin/export/[dataset]`                     | THIN     | Passes an admin export through                                         | api                                                              |     |
| `(app)/capital/export`                             | LOGIC    | Builds the raise CSV (investors, amounts, buckets) for the own company | api `GET /v1/companies/:id/fundraising/export`                   | P3  |
| `(app)/company`                                    | WEB-ONLY | Redirects to the own company or setup                                  | Phone: `GET /v1/q/me/context`, its own navigation                |     |
| `(app)/gateq/logo/[gatewayId]`                     | THIN     | Gateway logo bytes                                                     | api                                                              |     |
| `(app)/gateq/pack/[gatewayId]/[applicationId]`     | THIN     | GateQ pack download                                                    | api                                                              |     |
| `(app)/mandate`                                    | WEB-ONLY | Redirects to the mandate or setup                                      | Phone: `GET /v1/q/me/context`                                    |     |
| `(app)/profile/q-card/qr`                          | WEB-ONLY | Renders the Q Card URL as a QR SVG                                     | Phone renders a QR natively from `getQCard`                      |     |
| `(app)/relationships/deal/[id]/audit`              | THIN     | Passes the audit export through                                        | api                                                              |     |
| `(app)/relationships/deal/[id]/reports/[reportId]` | THIN     | Passes the report PDF through                                          | api                                                              |     |
| `(app)/relationships/export`                       | THIN     | Picks the company or investor pipeline export by own context           | api, with `/v1/q/me/context`                                     |     |
| `(app)/results/report`                             | THIN     | Passes the results report through                                      | api                                                              |     |
| `api/company-logo/[companyId]`                     | THIN     | Logo bytes, or the no-picture placeholder                              | api (signed URLs: feasibility gap 5)                             |     |
| `api/company-photo/[companyId]`                    | THIN     | Photo bytes or placeholder                                             | api                                                              |     |
| `api/csp-report`                                   | WEB-ONLY | Logs CSP violations                                                    | none                                                             |     |
| `api/engagement`                                   | THIN     | Records an engagement batch                                            | api                                                              |     |
| `api/investor-photo/[investorOrganisationId]`      | THIN     | Investor photo bytes or placeholder                                    | api                                                              |     |
| `api/onboarding-say/[sessionId]`                   | THIN     | Relays onboarding "say" SSE                                            | api `POST …/sessions/:id/say`                                    |     |
| `api/pitch-captions/[companyId]/[mediaAssetId]`    | THIN     | Relays captions                                                        | api                                                              |     |
| `api/q-arrival`                                    | THIN     | Arrival briefing (since 4 Dec)                                         | q-api `POST /v1/q/arrival/briefing`                              |     |
| `api/q-artifact/[artifactId]/[format]`             | THIN     | Relays artifact detail/exports; browser-navigation refusals            | q-api artifacts                                                  |     |
| `api/q-artifact/recent`                            | THIN     | Recent artifacts                                                       | q-api                                                            |     |
| `api/q-ask`                                        | THIN     | Calls `askQAction` (one `createQRun`)                                  | q-api `POST /v1/q/runs`                                          |     |
| `api/q-brand-kit/logo`                             | THIN     | Brand-kit logo                                                         | q-api                                                            |     |
| `api/q-choose`                                     | THIN     | Navigation choice                                                      | q-api                                                            |     |
| `api/q-daily/[editionId]/pdf`                      | THIN     | Daily edition PDF                                                      | q-api                                                            |     |
| `api/q-navigate`                                   | THIN     | Fast navigation                                                        | q-api                                                            |     |
| `api/q-pitch-qa`                                   | THIN     | Pitch Q&A match                                                        | q-api                                                            |     |
| `api/q-room`                                       | THIN     | Q room read                                                            | q-api                                                            |     |
| `api/q-speech`                                     | THIN     | TTS audio relay                                                        | q-api `Q_VOICE_SPEECH_PATH`                                      |     |
| `api/q-stream/v1/q/runs/[runId]/events`            | THIN     | SSE relay of run events                                                | q-api `GET /v1/q/runs/:id/events`                                |     |
| `api/q-ui-acts`                                    | THIN     | UI act receipts                                                        | q-api                                                            |     |
| `api/q-voice-duplex/[voiceSessionId]/[relay]`      | THIN     | Contract-checked relay of duplex voice calls                           | q-api duplex paths                                               |     |
| `api/q-voice-live/[...path]`                       | THIN     | Contract-checked relay of live voice calls                             | q-api `/v1/q/voice/live/*`                                       |     |
| `api/q-voice-narration/[voiceSessionId]`           | THIN     | Narration poll                                                         | q-api                                                            |     |
| `api/q-work-live/[jobId]`                          | THIN     | Workforce job live state                                               | q-api                                                            |     |
| `api/q-work-report/[delegationId]/[laneId]`        | THIN     | Work report PDF                                                        | q-api                                                            |     |
| `auth/callback`                                    | WEB-ONLY | Supabase code exchange into cookies; second-step redirect              | `supabase_flutter` deep link                                     |     |
| `c/[code]`                                         | THIN     | Resolves a card short code, redirects                                  | api `resolveCardCode`                                            |     |
| `g/[publicId]/logo`                                | THIN     | Public gateway logo                                                    | api                                                              |     |
| `site-image/[documentId]`                          | THIN     | Public site image                                                      | api                                                              |     |
| `u/[handle]/card.pdf`                              | WEB-ONLY | Renders the public card as PDF (pdf-lib)                               | Phone shares the public URL                                      |     |
| `u/[handle]/card.png`                              | WEB-ONLY | Renders the public card image                                          | Phone shares the public URL                                      |     |
| `u/[handle]/vcard`                                 | WEB-ONLY | Builds a vCard from the public card                                    | Phone shares the URL, or builds a contact natively               |     |

## `"use server"` modules (`apps/web/src`)

LOGIC and WEB-ONLY first, then THIN.

| File (`apps/web/src/…`)                                                      | Class    | What it does                                                                                                                 | Target API and path                                                                                    | Pri |
| ---------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --- |
| `features/q/room/room-actions.ts`                                            | LOGIC    | Q room cards: ~20 reads (readiness, deck, data room, fit compare, gates, GateQ inbox…) turned into card views                | q-api `GET /v1/q/room/cards/:object/:id` (composition in q-core, card view contract)                   | P1  |
| `features/discover/feed/mandate-actions.ts`                                  | LOGIC    | "Start Discover with my mandate so far": if no ACTIVE mandate, activates the single DRAFT                                    | app action `investor.mandate.start_discover` in `packages/app-actions` (consequential write, ADR 0040) | P1  |
| `features/chat/reply-draft-actions.ts`                                       | LOGIC    | Q reply draft: asks Q, then extracts the prepared chat text from the run or its pending approval (and rejects that approval) | q-api `GET /v1/q/runs/:runId/reply-draft`; the approval rejection needs design (side effect on read)   | P2  |
| `features/work/work-page-actions.ts` (moved, see above)                      | LOGIC    | `preparedAction`: run status plus pending approvals, folded into WORKING / APPROVAL / ANSWER / FAILED                        | q-api `GET /v1/q/runs/:runId/prepared`                                                                 | P2  |
| `features/relationships/relationships-actions.ts` (+ `relationship-data.ts`) | LOGIC    | Relationship digests: list plus briefs, ledger, commitments, reminders, unread; next step and order                          | api `GET /v1/relationships/digests` (composition in the relationships package)                         | P2  |
| `features/work/report-actions.ts`                                            | LOGIC    | Work report step: checks `stepBlocked`, sends the chat message, stops the lane on PASS                                       | app action `work.report.step` (consequential)                                                          | P2  |
| `features/search/search-actions.ts`                                          | LOGIC    | Search palette: name matches, network pitches, public card fields, connect link by own context                               | q-api or api `GET /v1/search/palette?q=`                                                               | P3  |
| `features/profile/founder-background-actions.ts`                             | LOGIC    | Founder background: profile write plus membership title upsert keeping existing fields                                       | app action on the founder profile                                                                      | P3  |
| `features/gateq/gateway-actions.ts`                                          | LOGIC    | Opens a gateway: find or create, draft and publish a default version; publish an extracted policy                            | api app action `gateq.gateway.open`                                                                    | P3  |
| `features/gateq/page/gateq-actions.ts`                                       | LOGIC    | `saveInterviewOptionsAction`: copies the live policy into a draft, sets options, publishes. The other 21 exports are thin    | api app action (whole sequence server-side)                                                            | P3  |
| `features/gateq/apply-actions.ts`                                            | LOGIC    | Public application start: per-visitor rate limit kept in the web process (state); the rest is thin                           | the limit belongs in api's application start                                                           | P3  |
| `auth/actions.ts`                                                            | WEB-ONLY | Supabase sign-in, sign-up, magic link, reset and sign-out through cookies                                                    | Phone: `supabase_flutter` (plus Sign in with Apple, gap 2)                                             |     |
| `auth/two-step-actions.ts`                                                   | WEB-ONLY | Supabase MFA enrol/verify/unenrol                                                                                            | Phone: Supabase MFA SDK                                                                                |     |
| `features/welcome/workspace-actions.ts`                                      | WEB-ONLY | Switches organisation (team action), remembers the choice in a cookie                                                        | Phone: team switch route; local storage                                                                |     |
| `features/workspace/workspace-actions.ts`                                    | WEB-ONLY | Stores a workspace preference in Supabase user metadata                                                                      | Phone: Supabase `updateUser`                                                                           |     |

THIN (73): each export validates input and makes one (rarely two or three independent) api/q-api call under the person's token. Some need the own context first; a phone reads it from `GET /v1/q/me/context`.

- **Discover, profile, interest:** `discover/feed/feed-actions.ts`, `discover/feed/playback-source.ts`, `explore/explore-actions.ts`, `network/interest-actions.ts`, `network/connection-actions.ts`, `company/explanation-action.ts`, `company/profile-actions.ts`, `company/material/material-actions.ts`, `company/visibility-actions.ts`, `investor/visibility-actions.ts`, `fit/fit-actions.ts`, `engagement/investor-view-actions.ts`, `engagement/visibility-actions.ts`.
- **Q and approvals:** `q/actions.ts` (incl. `askQAction`), `q/plan-actions.ts`, `q/account-digest-action.ts`, `q/room/deck-actions.ts`, `q/room/reference-names.ts`, `briefing/arrival-actions.ts`, `daily/daily-actions.ts`, `settings/memory-actions.ts`, `settings/personality-actions.ts`, `settings/language-actions.ts`.
- **Voice:** `voice/actions.ts`, `onboarding-conversation/voice-steer-action.ts`.
- **Chat and work:** `chat/chat-actions.ts`, `work/held-actions.ts`, `work/work-actions.ts` (incl. push subscribe), `work/workforce-actions.ts`, `schedule/schedule-actions.ts`, `schedule/meeting-q-actions.ts`, `integrations/integration-actions.ts`.
- **Relationships:** `relationships/commitment-actions.ts`, `deal-actions.ts`, `diligence-actions.ts`, `errand-actions.ts`, `outcome-actions.ts`, `pipeline-import-actions.ts`, `pipeline-view-actions.ts`, `relationship-notes-actions.ts`, `assumptions/assumption-actions.ts`.
- **Onboarding and profile:** `onboarding-kit/api-actions.ts`, `onboarding-kit/material-actions.ts`, `onboarding-conversation/thread-actions.ts`, `investor-onboarding/investor-material-actions.ts`, `profile/answer-actions.ts`, `profile/profile-actions.ts`, `profile/profile-image-actions.ts`, `q-card/q-card-actions.ts`, `home/setup-nudge-actions.ts`, `verification/verification-actions.ts`, `reviews/review-actions.ts`.
- **Documents, capital, pitch:** `documents/actions.ts`, `documents/deck-sharing-actions.ts`, `documents/library-actions.ts`, `documents/requests/request-actions.ts`, `capital/capital-actions.ts`, `pitch/pitch-actions.ts`, `rehearsal/rehearsal-actions.ts`, `q-pitch/rehearsal-actions.ts`.
- **Team, settings, GateQ:** `team/team-actions.ts`, `organisation/activity-actions.ts`, `etiquette/etiquette-actions.ts`, `billing/billing-actions.ts` (hide on iOS), `settings/data-rights-actions.ts` (its deletion code uses the Supabase client: a phone uses the SDK), `gateq/materials-actions.ts`, `board/board-actions.ts`.
- **Admin (stays on the web):** `admin/admin-actions.ts`, `admin/billing-console-actions.ts`, `admin/console-actions.ts`, `brand-theme/brand-actions.ts`, `site-content/editor/content-actions.ts`.

## Remaining LOGIC, in priority order

1. P1 `q/room/room-actions.ts`: Q room cards (Q chat on a phone shows them).
2. P1 `discover/feed/mandate-actions.ts`: start Discover with the draft mandate. Until it moves, a phone can apply the rule itself over the existing routes (list ACTIVE, else activate the single DRAFT). Moving it means a new app action, which adds a Q tool, its eval phrasings and a capability-matrix change.
3. P2 `relationships/relationships-actions.ts` with `relationship-data.ts`: relationship digests.
4. P2 `chat/reply-draft-actions.ts`: Q reply draft (the approval rejection inside a read needs a design decision first). It can build on `GET /v1/q/runs/:runId/prepared`.
5. P2 `work/report-actions.ts`: work report steps.
6. P3 `search/search-actions.ts`, `profile/founder-background-actions.ts`, `gateq/gateway-actions.ts`, `gateq/page/gateq-actions.ts` (interview options), `gateq/apply-actions.ts` (visitor limit), `capital/export`, `admin/attribution.csv`.

## Beyond this scope

Server components also compose data for their pages (for example the company profile and Discover pages, and the Home layout's notices). A phone needs those compositions too. They were not classified here; audit them next, page by page, for the MVP screens.
