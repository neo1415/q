# Append-only handoffs between Claude Code, Codex and other engineering agents

Newest entry last. Never edit past entries; correct them in a new entry.

## BOOTSTRAP — 2026-10-11 — context-pack generator (not a coding session)

- Kit installed from `capital-q-cross-model-handoff.zip`. It observed `build/int-rc` = `recovery/2026-09-12` = `eae55760` via public GitHub metadata. That snapshot is superseded by the entry below.

## 2026-10-11 ~13:40 UTC — Claude Code (Opus, final Claude-led session) — handoff to Codex Cloud

- **Workspace:** `/home/user/q-int`, branch `int-rc`, HEAD `b021d53b` before the handoff commit. All 21 `build/*` worker branches from Oct 7–11 are merged. Worktrees are clean. Nothing unpushed apart from this handoff commit (pushed with it).
- **Objective:** transfer engineering leadership to Codex with an accurate repository-native checkpoint. No new architecture was implemented.
- **Code changed in this session (Oct 10–11, all MERGED + CI GREEN + DEPLOYED at `b021d53b`):**
  - Qatar research depth and source status (A).
  - Demo rehearsal access (B).
  - Meeting host waiting and scheduling approvals (C).
  - Meeting intelligence and memory (D).
  - Q Daily quiet day and exact story (E).
  - Clear and restore cards (F).
  - Premium gold, themes and verified badge (G).
  - Investor discovery by meaning (D1).
  - Deck, tabs and sub-tabs (N2).
  - Researched-investor orgs (R5).
  - Navigation self-correction.
  - The Daily lane.
  - jsonb binding fix (`16428c22`).
  - RSC boundary fix (`eae55760`).
  - Tablet layout fix.
- **Handoff docs added:**
  - `AGENTS.md` (root, new).
  - Under `docs/ai-handoff/`: `START-HERE`, `STATE`, `ACTIVE-TASKS`, `DECISIONS`, `HANDOFF-LOG`, `PROMISE-COVERAGE`, `LANDING-PROMISES`, `AGENT-EXECUTION-MATRIX`, `SOURCES`, `PADL-DECISIONS`, `LEGACY-RECONCILIATION`, `SWITCH-GUIDE`.
  - `docs/product-sources/text/*.txt` (extracts; the originals are unchanged).
  - `docs/product-sources/landing-capture-2026-10-11/`.
  - A dated pointer section in `CLAUDE.md`.
- **Proven locally:** before each deploy, package builds, targeted vitest (full suite 11 752 tests green at `a8ef608a`+), the root `tsc`, app `tsc` and eslint on changed files.
- **Proven live (production, `b021d53b` or its parent):**
  - Qatar Five identity + 8 follow-ups with 0 model calls.
  - Rehearsal matrix 120/120 (24 founders × 5, Kathryn included).
  - Clear/restore cards in a browser: 68/77 ms, no business calls.
  - Scheduling: proposed → investor review; founder self-confirm 403; counter; decline.
  - Daily gist / "the other one" / open the exact story with 0 model calls.
  - Gold landing/auth in light/dark/system.
  - Navigation resolver p50 0 ms / p95 2 ms server-side.
- **NOT verified live:**
  - Real one-party and two-party meetings.
  - Spoken rehearsal sessions and first-audio latency.
  - Investor accept → CONFIRMED booking.
  - Quiet-day welcome in a browser.
  - Verified badge on a verified account.
  - The GateQ public page after the restyle.
  - GPT-Live voice navigation with browser receipts.
  - Web-researched person persistence after the jsonb fix.
- **Blocked / needs the founder:**
  - Humans on audio for meeting and rehearsal tests.
  - Approval to create a real confirmed booking.
  - A quiet onboarded demo account.
  - `capital-q-codex-source-pack.zip` (requirement index + proposed agent architecture) was not supplied to Claude.
  - Credentials exposed in chat on 2026-10-11 must be rotated: the Railway token, the Supabase management token and Kathryn's password.
- **Defects to pick up:**
  - Q Daily editions are stale (newest 2026-10-05).
  - qinvest.com TLS (QInvest has 2/6 sources read).
  - Single-hit role lines for web-researched people.
  - Generic turns still pay 1–2 classification calls.
  - In `ProposalParties`, any active member may bind.
  - Meeting follow-ups are not surfaced in the UI.
  - The workforce gaps in `AGENT-EXECUTION-MATRIX.md` §10.
- **Next three executable actions:**
  1. [ ] Workforce slice 1 (truthful roster + failure visibility) from `AGENT-EXECUTION-MATRIX.md` §11, then slice 2 (DOCUMENTS executor over `composition/artifacts.ts`).
  2. [ ] With the founder: run the one-party and two-party live meeting scripts in `ACTIVE-TASKS.md` R5, plus accept → CONFIRMED (R4). Fix what fails.
  3. [ ] Check the Q Daily edition pipeline (`apps/workers`). Create or choose a quiet onboarded demo founder and browser-verify the quiet-day welcome → gist → exact story with the voice session connected.
- **Parallel work / leases:** none. No Claude agent is running on any branch. Codex owns everything from here.
- **Secrets:** none recorded. Names and access methods are in `START-HERE.md`.

---

## TEMPLATE — copy for every handoff

### YYYY-MM-DD HH:MM TZ — [Codex / Claude Code / other] — [task]

- **Workspace:** [directory, branch, HEAD, clean/dirty, pushed commit]
- **Objective:** [what and why; user-facing acceptance]
- **Code changed:** [files/modules and commits]
- **Proven locally:** [commands and results]
- **Proven live:** [deployed revision, account/role, evidence] OR **NOT VERIFIED**
- **Unfinished:** [exact gaps]
- **Blocked:** [why; whether founder action is really needed]
- **Next three executable actions:** 1. [ ] 2. [ ] 3. [ ]
- **Parallel work / leases:** [worktrees and owners]
- **Secrets:** never recorded here.

## 2026-10-11 07:26 America/Los_Angeles — Codex — preserve/optimize first implementation packets

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`, implementation through `ccc93941`; pushed to the work branch. Presentation/workforce/score packet `cd981ecb` is also on integration and CI. No destructive history operation or migration.
- **Objective:** reuse existing Q, presentation, scoring and workforce paths; fix demonstrated defects and remove classifier work from plain authorized mandate recall.
- **Code changed:** presentation `60001d76`; concurrent workforce runner `63df8f70`; score lineage/comments `5bfd5f3e`; baseline/pipeline documentation `cd981ecb`; canonical mandate early routing `7ed54950` and durable-sequence guard `ccc93941`.
- **Proven locally:** 52 package builds; 142 presentation/voice/card tests; 14 workforce tests; 101 scoring/ranking/readiness tests; 16 executor tests; 43 mandate/core/sequence tests. Root typecheck, web/q-api typechecks and changed-file lint/format passed for the first packets. Latest root and q-api typechecks and mandate package build also passed. Chart, workforce and mandate regressions were also run against their original implementations and failed at the reproduced defects, then passed on the fixes.
- **Proven live baseline:** Railway API freshly reports all four services SUCCESS at `b021d53b`; CI `38142662370` green at baseline `e40b1d0f`; 200/200 migrations matched. Authenticated founder Home/Documents/Relationships rendered; existing generated deck opened in the in-place viewer and rendered its slide. Ten navigation requests returned NAVIGATE and five arrival reads returned 200. Timings and limitations are in PERFORMANCE-BASELINE.
- **Not live verified:** new code is not deployed. No end-to-end investor, spoken GPT-Live, full onboarding, document revision or workforce generation claim. The founder account's 22 result-block messages contained six cards and no numeric fit; this does not resolve the historical investor-score producer.
- **Unfinished:** exact-commit CI/release, broader provider/DB/voice timings, full journeys, durable existing DOCUMENTS bridge. Approved FDN numeric methodology was not located; a question is pending with the founder. Preserve fit/readiness history; no invented InvestIQ.
- **Blocked:** local full Supabase start exhausts 32 GB with Docker vfs; use CI pgTAP. Network initially denied endpoints but now works. Baseline CI quality takes about 28 minutes (lint ~9 minutes, tests ~13 minutes); do not call a running job a failure or bypass it.
- **Next three executable actions:** 1. Finish latest build/static gates and push integration/CI; inspect exact-commit quality + pgTAP. 2. Deploy only the green revision through the established deploy branch and verify Railway revision + authenticated browser/API. 3. Connect DOCUMENTS through canonical artifact preparation with durable idempotency and pending/READY recovery; use the agent matrix audit.
- **Parallel work / leases:** separate worktrees `/workspace/cq-score-audit` and `/workspace/cq-workforce-audit`; implementation commits cherry-picked. Workforce follow-up is read-only; no racing source writer in root.
- **Secrets:** values are outside the checkout and never recorded here. Read them only through supplied secret inputs; never copy raw service variables or signed URLs into handoff evidence.

## 2026-10-11 08:01 America/Los_Angeles — Codex — existing workforce document connection

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`; artifact replay foundation `40855bca`, provenance `cbea5ebf`, executor/schema `a42f25db`, followed by composition/zero-paid-stage completion. No unpushed customer data or secrets.
- **Objective:** an approved own-company document step uses existing company evidence, artifact persistence and workers, with one file identity across retries and truthful READY completion.
- **Code changed:** JOB_PLAN v3 typed request, optional DOCUMENTS registration, durable cancellation/lease continuation and pending polling; canonical artifact job-step binding and additive migration `20261222150000`; authorized resume lookup; existing specialist EVIDENCE_ONLY mode; composition adapter and workforce worker policy. Foreground document paid stages are preserved. WORKFORCE-DOCUMENTS explains scope and limitations.
- **Proven locally:** 52/52 package builds, 118/118 tests across 14 workforce/document/prompt files, root and q-api typechecks, changed-file lint/format and diff check. Initial prompt-lock regression failed for the absent new v3 entry; adding only that published version hash fixed it. The optional regeneration helper was skipped, not counted passed.
- **CI / release:** first packet `ab962576` is CI GREEN, run `38147234625`, quality + pgTAP; pushed to deploy branch. Railway api is SUCCESS at that revision; web/q-api/workers are still building. New document packet is not yet CI-green, deployed or live verified; migration is not applied hosted.
- **Unfinished:** document exact-commit CI and pgTAP, then additive hosted migration/release and authenticated private document job; first packet all-service revision verification and mandate before/after measurement. Complete voice and founder/investor acceptance remain open.
- **Blocked:** no approved proprietary FDN numeric criteria/contextual weights were found. Local full Supabase remains disk/vfs limited; independent-transactions database race integration is written but unrun. Usage accounting cannot enforce crash-safe aggregate paid document budget; initial workforce document path uses zero additional paid generation rather than approximate accounting.
- **Next three executable actions:** 1. Push locally validated document packet to work/integration/CI and inspect both exact gates. 2. Verify first packet Railway revisions and repeat investor mandate samples/browser smoke. 3. After document CI green, apply only its additive migration, deploy exact green revision and verify a real private READY artifact through an approved workforce step.
- **Parallel work / leases:** separate document bridge/executor worktrees; root integrated their commits and completed adapter/tests. All subagents stopped after account usage limits; root owns continuation. No active competing writer.
- **Secrets:** never recorded. Existing synthetic investor sign-in fallback exchanges an admin-generated link locally without sending email; customer screenshots and sessions stay outside checkout.

## 2026-10-11 15:17 UTC — Codex — live mandate guard and database gate correction

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`, after `dd8f9353`.
- **Objective:** correct a live routing defect and preserve the server-only artifact permission contract.
- **Code changed:** own-mandate scope guard compares core subject to its firewall filter, validates current actor/run/tenant; fixture uses actual distinct identity/core IDs. pgTAP browser read assertion now requires 42501, without permission changes.
- **Proven locally:** old guard fails three distinct-ID mandate regressions; corrected guard passes 37 mandate/core/sequence tests and six canonical gateway tests. Dependency builds, root typecheck and changed-file lint passed. q-api typecheck passed.
- **Proven live:** four services SUCCESS at `ab962576`; founder browser paths preserved. Three mandate runs still recorded classification, so no classifier-removal/speedup claim. Scoped hosted identity comparison confirms distinct IDs. Existing fictional GPT-Live cohort account is available; audio not yet measured.
- **CI:** `dd8f9353` database gate failed after database startup. Logs blocked by GitHub storage-host allowlist; code inspection found the invalid assertion above. Next exact-commit CI is required; document migration remains unapplied.
- **Unfinished:** release correction, actual first useful text/audio measurements, real authorized score reproduction, autonomous document READY/render/revision, investor Discover-to-Q journey, intelligent paid document stages with durable canonical budget enforcement.
- **Next three executable actions:** 1. Complete static checks and push corrected packet to CI. 2. Exercise existing authorized investor discovery/fit and bounded voice transport while CI runs. 3. After exact gates pass, apply additive migration, release and verify actual document job and latency.
- **Parallel work:** all workers stopped; root owns continuation. Secrets and private runtime evidence remain outside checkout.

## 2026-10-11 15:40 UTC — Codex — measured investor/document product checks

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`; release candidate `4d26e9e6` pushed to integration/CI, separate bounded-fit correction follows on work branch.
- **Code changed:** candidate sweep respects explicit count when no place filter requires a wider candidate window. Domain still computes/ranks every eligible candidate; result-size policy and scoring are unchanged.
- **Proven locally:** original oversized-result regression fails; corrected 36 fit/card/tool tests pass, then final 10-test rerun after correcting a fixture lint/syntax error. 33 dependency builds, root/q-api typechecks and changed-file lint/format pass.
- **Proven live baseline at ab962576:** canonical fit top-three has three, Q returned one; measured rich top-ten envelope exceeds 32,000 chars. No captured tool-failure trace is claimed. 42 authorized feed records show repeated values but no 8.8. Actual founder company is in feed and its network preview reads. Browser Discover opens Ask Q and accepts a server action; timing requires distinguishing new answer from history.
- **Document evidence:** private foreground Q_REPORT READY version 1, 44.5 s completion. It did not preserve the requested one-page shape or existing-evidence-only wording. Conversational revision yielded a document-opening UI intent, no revision receipt, and unchanged version 1. Explicit edit intent must reach the existing revision tool; no success claim.
- **Voice evidence:** existing synthetic cohort session broker 201; transport failed before any audio/data-channel event; closed 204. No voice policy changes.
- **Gates:** exact `4d26e9e6` run `38150727138` pgTAP success, quality tests still running. Migration not applied. Independent new packet is not CI green or deployed.
- **Next actions:** finish exact release gate/migration/deployment; measure mandate first text and classifier removal; execute typed autonomous document job and repair conversational revision routing through its existing tool; verify correct founder company targeting.
- **Parallel work:** root only. No private payloads, screenshots, credentials or signed links committed.

## 2026-10-11 16:09 UTC — Codex — document revision, actual READY and navigation preservation

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`, follows `2a77dc9e`; no parallel writer.
- **Code changed:** explicit edits of an existing document use the existing canonical revision tool offer before the opening shortcut, with research/outward/action/sequence exclusions. Mandate guard checks actual recall intent before its bound scope. Canonical detail/resume reject READY with an absent immutable version row.
- **Proven locally:** 52 package builds, 207 focused tests across six files, root/q-api typechecks, changed-file lint/format. Initial added fixture lint non-null assertion was corrected; final artifact rerun passed 13/13. Broad diagnostic suite: 1,125 passed files, one failed (six navigation cases), one skipped; 12,817 passed tests, six failed, one skipped. It loaded the old guard before correction and was not a frozen final-code suite. All six failures are in the now-passing 14-case navigation suite. Do not label the broad diagnostic green.
- **CI:** previous exact `4d26e9e6` run `38150727138` is quality RED at tests, pgTAP GREEN. Next candidate must pass both gates. No migration applied; four services remain `ab962576`.
- **Proven live baseline:** actual report viewer renders, PDF export 200/application-pdf; version remains 1 after the failed revision. Actual founder onboarding COMPLETED/23 responses/no pending question; shared profile/preview six non-null fields agree. Discover feed navigation reached its founder card after 29 moves, new SSE run has correct subject/reference and company findings, two declared facts and explicit UNKNOWN gaps. Private responses are not exposed. Off-screen named-company question still binds the wrong card.
- **Measured:** actual SSE mandate first useful text 2,742 / 2,098 / 1,895 ms, terminal 2,830 / 2,163 / 1,946 ms. Each still has classification and extraction usage; no speedup claim. First audio unverified.
- **Unfinished:** exact-commit CI, migration/release, live latency/provider-call comparison; autonomous typed ONE_PAGER READY/render and real conversational revision version increment; off-screen targeting; durable paid-generation reservations and genuinely intelligent document research/writing/design/critique. Actual historical 8.8 and approved FDN parameters remain open.
- **Next actions:** push final candidate to integration/CI; after exact green gates apply additive `20261222150000` and deploy exact SHA; verify all-service revisions and actual document/latency acceptance while continuing canonical targeting investigation.
- **Secrets:** private customer evidence and credentials remain outside checkout. Added GitHub storage-host draft needs environment review/save/publish to enable log downloads; independent work continues.

## 2026-10-11 16:17 UTC — Codex — preserve named-subject reading across the existing answer seam

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`, follows `efcf49ab`; root only. Separate correction is held off the integration/CI branch while its current release gate runs.
- **Code changed:** QAnswerRequest carries the existing reader's named-other flag; final request preserves it, both existing gateway path decisions use it, speculation is cancelled when it differs. No new business service, authorization path or tool.
- **Proven locally:** original answer-seam regression gets zero offered lookup tools and fails; corrected 181 tests across five answer/voice files pass. 36 dependency builds, root/q-api typechecks, changed lint pass. Changed-file format check and diff check passed.
- **Release:** exact `efcf49ab` run `38154358888` pgTAP passed, quality still running. All four services freshly SUCCESS at `ab962576`. Migration `20261222150000` unapplied.
- **Limits:** cannot claim the named-other flag caused the observed live specialist's wrong subject: scoped Railway filters returned no run logs. The working focused-founder journey is verified, off-screen targeting remains open. Do not convert privilege into access to private founder onboarding responses.
- **Next actions:** finish exact current release gates/migration/deployment and document/latency acceptance; then integrate the separately validated seam correction and its exact gates; continue intelligent workforce capability with durable canonical paid-budget reservations.
- **Secrets:** no credentials, customer text, identifiers or signed links recorded.

## 2026-10-11 17:22 UTC — Codex — retain canonical mismatch evidence and release green document candidate

- **Workspace:** `/workspace/q`, `codex/preserve-optimize`, root only; follows `2902ed22`.
- **Changed:** canonical fit projection retains MISMATCH with a distinct word/cross instead of dropping negative evidence; shared nine-measure limit replaces the local eight cap. Existing canonical scores and ranking unchanged. Additive card enum only, no model prompt version/formula replacement.
- **Actual evidence:** 42 authorized current profiles, 39 with mismatch; old projection had 39 coverage errors. All actual profiles have six applicable measures, so the original cap-only attribution was wrong. Corrected projection: zero coverage errors, zero canonical score changes. Separate ninth-known/ninth-unknown regressions prove the independent cap correction. Actor-scoped history: 14 block messages, one numeric card score 10, no 8.8; historical reproduction remains open.
- **Local validation:** all 52 package builds, 48 card/renderer/contract tests, root/web/q-api typechecks, changed lint/format and diff checks pass. CSS is deliberately ignored by eslint; checked by prettier. No gates weakened.
- **Release:** exact `efcf49ab` CI `38154358888` quality and pgTAP SUCCESS; manual e2e SKIPPED. Applied only additive migration `20261222150000` transactionally, hosted/local now 201/201. Deploy branch pushed to exact green SHA; builds still in progress. This new fit packet and named-other packet are not yet CI green/deployed.
- **Voice:** actual product Talk-with-Q opened provider sessions but produced no observed PCM/playing events. First audio remains unverified; no transport/product root cause claim. Do not repeat paid attempts without a new hypothesis.
- **Next:** verify four services SUCCESS; preserve original latency receipts and measure new live SSE first text/provider call removal; inspect/approve only the private own-company DOCUMENTS plan, then verify real READY version, render and conversational revision. Deterministic initial bridge is not final intelligent document capability.
- **Secrets:** all private receipts, profiles and credentials remain outside checkout.

## 2026-10-11 17:36 UTC — Codex — real autonomous document acceptance, measured mandate improvement and dropped viewer context

- **Workspace:** `/workspace/q`, root only, follows `14ed87c1`.
- **Release:** all four services SUCCESS at exact `efcf49ab`; quality and pgTAP CI green, manual e2e skipped, migration applied and hosted/local 201/201. Separate fit/named-other candidate `14ed87c1`, CI `38159120931`, pgTAP success and quality tests running; not deployed.
- **Actual product proof:** canonical proposal/approval yielded exactly one private OWN_COMPANY PREPARE ONE_PAGER DOCUMENTS step, only documents.own.prepare, approved budget $0.50. Observed agent RUNNING with PREPARING/version zero/no actual row; DONE only with READY/version one/actual row. Authenticated detail and viewer pass; exported PDF 200/application-pdf/valid header/one A4 page. Two sections, three USER_CLAIM findings, nine explicit gaps, audit passed. This is initial evidence-only capability, not final intelligent autonomous research/writing/design/critique.
- **Revision:** foreground report same conversation gained real READY version two and requested Evidence gaps section in 21,961 ms. Workforce one-pager revision failed in 11,906 ms, no receipt/version increment. Scoped hosted run stored only route: runtime discarded screen artifactId/version. No success claim for full workforce revision journey.
- **Changed:** runtime retains artifact/viewer references as hints, adds no entity subjects/grants; uploaded document page is kept only with resolved document. Firewall likewise preserves positions only with their parent references. Two new runtime regressions fail on original code; final 189 screen/firewall/routing/document tests, 52 builds, root/q-api types, changed lint/format and diff checks pass. Initial added test formatting and mistaken scope-name fixture were corrected before final validation. Exact-commit CI and live revision retry still required.
- **Latency:** same authenticated isolated mandate SSE: first useful text before 2,742/2,098/1,895 ms; after 2,447/840/892 ms. Median 2,098→892 ms (57.5%), three samples, not p95. All answers completed; zero classification usage after. Remaining extraction rows recorded 2,954/1,852/1,603 ms after completion, not answer elapsed time. Raw receipts preserved privately.
- **Voice:** one meaningful synthetic spoken-WAV UI retry still yielded no PCM/playing; first audio unverified. Existing live renewal max two and reconnect bounds were inspected; six opens alone do not prove unbounded retry. Stop additional paid attempts without a new hypothesis.
- **Next:** release this viewer-context correction through exact gates and retry the same workforce artifact/conversation; finish fit/named-other gated release/actual targeting; introduce canonical durable paid-job budget enforcement before enabling existing intelligent document stages. No competing platform/formula/service.
- **Secrets:** no private content, IDs, screenshots or credentials committed.

## 2026-10-11 17:57 UTC — Codex — preserve complete top-ten evidence within the existing tool bound

- **Workspace:** `/workspace/q`, root only, after `c950e29b`. This packet stays on the work branch while the viewer-context release candidate runs.
- **Live evidence at efcf49ab:** top-three now returns three actual cards (10, 10, 8.5), versus one before. A new top-ten request still returns one card. No captured production tool-failure trace is claimed.
- **Changed:** existing canonical fit formatter supports summary text; top-candidate tool uses it only when duplicating all typed parameter reasons in prose exceeds the envelope. All typed profiles/parameters, order and reader-disclosed raise data are retained. Small results retain full text; the unchanged executor still rejects oversized typed data. No new score/ranking service or read/provider call.
- **Measured actual data:** locally projected captured authorized ten-profile comparison plus feed-disclosed raise views: 33,377→28,203 chars, unchanged typed profiles/order, under unchanged 32,000-char limit. This is an actual-data projection measurement, not a fresh live tool invocation or proof of historical 8.8 provenance.
- **Local checks:** all 52 package builds; 82 fit/domain/tool/card tests, final complete-service fixture rerun 6/6, root/q-api types, changed lint/format and diff checks pass. Initial fixture was itself too large after compaction and correctly refused; revised valid fixture explicitly fits, old full-text representation produces RESULT_TOO_LARGE, new representation retains ten complete profiles. An additional oversized-profile case still refuses. Missing compare method/invalid union/async fixture lint corrected before final checks. No tests or limits weakened.
- **Current release:** exact c950e29b CI 38160313579 pgTAP success, quality format/lint/typecheck success, tests running. It superseded intermediate 14ed87c1 CI 38159120931 (quality cancelled, not failed; pgTAP success). Four services remain SUCCESS at efcf49ab; migration hosted/local 201/201.
- **Next:** release c950e29b only after exact gates; retry actual same-artifact workforce revision and off-screen founder targeting. Then send this bounded-envelope packet to its own exact gates and prove actual top-ten result. Continue canonical paid-job budget enforcement and intelligent document stages after the initial job/render/revision acceptance.
- **Secrets:** private baseline/revision receipts preserved outside checkout; no payloads, names, IDs or credentials committed.

## 2026-10-11 18:15 UTC — Codex — live viewer release and workforce spending guard

- **DEPLOYED:** all four Railway services SUCCESS at `c950e29b1be47d9d319311a151b59249fd70ff26`. Exact CI `38160313579`: quality and pgTAP SUCCESS; manual e2e SKIPPED. No additional migration; hosted/local remain 201/201.
- **LIVE VERIFIED partial document revision:** the same workforce ONE_PAGER in its original conversation now returns a READY same-artifact receipt, real current version 2 and history [2, 1]. Original findings and gaps remain identical. Client completion 18,295 ms is a functional observation, not an isolated latency benchmark. Requested Evidence gaps section is absent: full instruction acceptance remains FAILED. Existing writer only accepts bodies for existing headings and does not render the gap list into its model input. Structural/evidence-aware revision is the next writing correction.
- **LIVE VERIFIED unresolved targeting defect:** actual Discover Ask Q request named the genuine founder while its card was offscreen. Fresh run COMPLETED and mentioned the company, but its COMPANY_REFERENCE and all company findings still bind the other on-screen company. Five PUBLIC_SOURCE blocks do not establish founder-onboarding evidence. The flag propagation fix is deployed, but this journey remains FAILED; investigate canonical authorized reads and answer-subject projection without exposing private onboarding responses.
- **IMPLEMENTED / LOCAL TESTED spending guard:** unavailable or malformed monthly ledger data no longer counts as zero spend. New proposals are not planned; already-approved queued work is HELD with an accurate spending-check explanation. Explicit unlimited configuration and healthy/exhausted allowances retain their behavior. This is a start guard, not durable aggregate job-budget enforcement.
- Spending guard: old code fails four regression checks; corrected 40 tests across five workforce files pass. 52 package builds, root/q-api types, changed lint/format and diff checks pass. It is held on the work branch, not deployed.
- Separate top-ten candidate `5f3a0c8c725dc89dba22d4d0ee42f0a9ced18e66` is integrated; exact CI `38162345315` pgTAP SUCCESS, quality running. Do not replace this active gate or deploy work HEAD. Actual top-ten acceptance follows its own exact green release.

- **Next:** preserve the exact top-ten CI gate; fix the real revision-section limitation and wrong answer binding through existing services. Require fresh exact gates and live retries for each. Paid intelligent document research/design/critique still needs canonical durable budget reservations. First audio and historical real-record 8.8 remain unverified.
- **Secrets:** private receipts retained outside checkout; no private contents, identifiers or credentials committed.

## 2026-10-11 18:28 UTC — Codex — canonical gaps correction and demo priority

- **LIVE VERIFIED:** the same workforce ONE_PAGER now has READY version 2, version 1 preserved, a rendered dialog and a valid changed one-page A4 PDF. All three original findings and nine canonical gaps remain identical. The viewer displays all nine gaps in its existing dedicated section. The earlier sections-array-only check was too narrow: a gap section already exists, rendered from `content.gaps`, with the old label “What isn't on record yet”. Do not introduce a duplicate gap source to fix that check.
- **IMPLEMENTED / LOCAL TESTED:** viewer and PDF consistently label that existing section “Evidence gaps”; the existing writer receives the canonical gap list as read-only input within its existing 40,000-character bound. No new artifact field, registry, prompt version or paid stage. Original gap-context regression fails; final 63 writer/viewer/export tests pass. 52 package builds, root/web types, changed lint/format pass; final fixture rerun passes 6/6. This packet is work-branch only.
- New founder directives make the October 12 investor demo the immediate priority. Stop expanding documents as the primary task after committing this packet. Prioritize wrong-company evidence attribution, named-company speed, existing top-three/top-ten cards, follow-ups and comparisons, and a repeatable authenticated live rehearsal. Preserve exact CI/release gates and rollback revisions. First audio remains unverified and is not a prerequisite for the text demo.
- The new InvestIQ addendum authorizes a serious implementation-ready proposed quantitative methodology and additive source reconciliation. It does not approve new production scoring semantics or label them official FDN methodology. Investigate repeated actual 6.0 and 3.5 values as well as the unresolved historical 8.8; preserve Core Seven, readiness, confidence and investor-match separation.

- **Next:** finish exact `5f3a0c8c` CI `38162345315` and release/live top-ten acceptance; continue authorized named-company binding and complete investor rehearsal. New spending guard and gap presentation packet remain separate work-branch changes pending their own exact gates.
- **Secrets:** private artifact/export/browser receipts remain outside checkout; no private data or credentials committed.

## 2026-10-11 18:38 UTC — Codex — demo release and named-company evidence binding

- Canonical gap packet committed/pushed as `0ea65ec4`. Workforce spending guard `78a5dde9` also remains work-branch only. Neither is called deployed.
- Exact top-ten revision `5f3a0c8c725dc89dba22d4d0ee42f0a9ced18e66` passed CI `38162345315` quality and pgTAP; manual e2e skipped. Exact SHA pushed to Railway's deployment branch; readiness and live top-ten acceptance pending.
- Full-seam regression reproduces the wrong company reference, both with warm reads and cold reads. Named-company findings/references now bind only a single exact canonical name from this run's complete successful authorised profile read. Denied, failed, unclassified, search-only, malformed and ambiguous outcomes do not establish the target. Added turn guidance uses the final reader flag even when reads warmed earlier. No change to permission scope or scoring math.
- 52 package builds and 61 focused tests across four gateway files pass. Root/q-api types and changed lint/format pass. Initial fixture typing errors were corrected; both warm/cold cases pass in the final rerun. Exact gates pending. Real SSE named-company baseline completed: first 20 answer characters 10,395 / 6,454 / 4,389 ms; terminal 33,164 / 16,619 / 12,148 ms. All three lack the correct company reference. No after-change improvement or resolved live journey claimed.
- Next: commit/push and gate the bounded fix, verify four services/current cards, then authenticated demo rehearsal of named questions, follow-ups and comparison. Broader document capability work remains paused for the demo. No secrets or private customer contents committed.

- **Real repeated scores:** recomputed all 42 authorized canonical profiles with the shared function. Four known outcomes per company produce 6.0 for fourteen records and 3.5 for twenty-one; no 8.8. Different stage/sector/geography patterns collapse to the same coarse mean. See SCORE-LINEAGE.md; no score math changed.

## 2026-10-11 18:52 UTC — Codex — actual demo gaps and bounded corrections

- **DEPLOYED:** all four services SUCCESS at `5f3a0c8c725dc89dba22d4d0ee42f0a9ced18e66`; exact quality/pgTAP CI `38162345315` SUCCESS, manual e2e SKIPPED. No additional migration; hosted/local 201/201. Rollback points include the prior exact green `c950e29b` and `efcf49ab`.
- **LIVE VERIFIED API:** top ten now produces ten distinct authorized company cards (previous actual result: one). Scores 10, 10, 8.5, then seven 6s; first 20 answer characters 4,350 ms, terminal 4,442 ms in this one cold observation. Top three produces three distinct company cards, scores 10/10/8.5, first text 1,836 ms, terminal 1,906 ms. These are mandate fit, not InvestIQ quality scores. No load/p95 or first-audio claim.
- **LIVE VERIFIED selected-company API:** company explanation/fit question and traction-risk-gap follow-up each returned correct company references/findings, no public sources. First text 4,284 / 3,641 ms; terminal 20,329 / 19,792 ms. This is existing authorized profile evidence, not access to private founder interview responses.
- **FAILED live comparison:** explicitly comparing two prior named cards after those prose follow-ups produced ten companies. Existing fit sweep lost the explicit subset because its latest answer had no cards and selected the candidate pool.
- **FAILED live browser presentation:** Discover Ask Q returned three canonical card blocks, but no card elements rendered. `QAnswer` drops ANSWER_CARDS because it assumes a separate Q stage; the dock has no stage and its Board also omits these blocks. API completion is not visible product capability.
- **IMPLEMENTED / LOCAL TESTED fixes:** exact named comparison targets resolve from bounded durable prior cards (ambiguous names omitted), then existing `fit_profile` reauthorizes those IDs; no `fit_top_candidates` expansion. Dock opts into the existing static card renderer; full Q stage retains existing ownership. Original comparison and dock-render regressions fail. Corrected 96 gateway tests and 36 web tests pass; 52 package builds, q-api/web types and changed lint/format pass. Final combined root types pass. These fixes await commit/push and exact CI; neither is deployed.
- **COMMITTED / CI RUNNING:** named-company evidence binding plus previously held spending/gap packets at `e271242e6833d07820c32a8e679f3403ba1ca560`, integrated and pushed; exact CI `38164882385` pgTAP SUCCESS, quality running. Preserve that gate; do not deploy current work HEAD without exact required checks.
- **Next:** commit the combined comparison/dock fix after final types, hold it off the active CI branch until that gate completes, verify and deploy exact green revisions, then rerun actual browser card-to-profile journey and offscreen named-company SSE before/after. Historical 8.8 and first audio remain unverified. Continue source reconciliation/proposed FDN methodology without changing approved production math.

## 2026-10-11 19:06 UTC — Codex — preserved directives and additive scoring register

- Exact October 11 investor-demo and InvestIQ directives are saved under `session-directives/` for cross-model continuation. DECISIONS.md links them and preserves their scope: demo first; serious proposed methodology independently authorized; no silent production math replacement.
- Added `INVESTIQ-RECONCILIATION.md`: initial stable chapter-qualified decision IDs, explicit legacy ten-to-seven mapping, preserved independent readiness/fit/confidence, and categorized identity defects, historical evolution, aggregation ambiguity, implementation gaps and validation gaps. The original Locked PADL and source DOCX/extracts remain unchanged. This is an initial sourced register, not an exhaustive reconciliation or approved quantitative methodology.
- Dock/comparison fixes are committed and pushed as `ad470389`, work-branch only, with 52 package builds, 96 gateway + 36 web tests, final root/q-api/web types and changed lint/format passing. Current exact named-company CI remains `38164882385` at `e271242e`; pgTAP passed, quality Test running. Keep that gate intact; integrate/deploy exact reviewed revisions only.
- Live top-ten/top-three API result counts are verified; actual dock rendering/card-to-profile rehearsal remains FAILED until the local presentation fix is gated/deployed and retried. Named-company before/after and voice first audio are still pending. No additional paid provider attempts for voice without a new hypothesis.

## Live named-company verification — 2026-10-11 19:23 UTC

- **DEPLOYED:** all four Railway services SUCCESS at `e271242e6833d07820c32a8e679f3403ba1ca560`; exact CI `38164882385` quality and pgTAP SUCCESS, manual e2e SKIPPED. No new migration; hosted/local 201/201.
- **LIVE VERIFIED attribution:** three isolated authenticated questions naming an offscreen founder company now each return one correct COMPANY_REFERENCE and three findings whose company subjects all match the requested record. All mention the requested company; no PUBLIC_SOURCE substitution. Authorized declared profile evidence is not private interview disclosure.
- **No latency improvement claim:** first 20 answer characters after: 10,340 / 7,929 / 7,803 ms (median 7,929), versus before 10,395 / 6,454 / 4,389 (median 6,454). Terminal after: 19,597 / 16,969 / 15,607 ms (median 16,969), versus before 33,164 / 16,619 / 12,148 (median 16,619). Threshold timing is not a semantic first-useful-text metric, load percentile or audio measurement.
- **Document verification:** immediate post-arrival Open click failed to produce the viewer within 20 seconds. Retrying with a four-second page readiness pause opens the same existing artifact and renders one body plus all nine canonical gaps under “Evidence gaps.” This suggests a readiness race; it is not a fixed cold-open defect. Earlier PREPARING/version-zero versus real READY/version-row completion evidence remains valid.
- **COMMITTED / CI RUNNING:** dock cards and exact comparison subset `ad4703895d9736ab0c321324888697f59c5c1e5f`, exact CI `38166655996`: pgTAP SUCCESS, quality Test running. Neither is deployed or live verified yet. Preserve this gate.
- **LOCAL TESTED rehearsal runner:** `scripts/handoff/live/investor-demo-rehearsal.mjs` performs the real Discover → three visible canonical cards → Open correct profile → Q explanation → traction/risks/gaps → exactly two visible comparison cards journey. It checks current question/run completion and positive company references; private receipts/screenshots remain in a fresh protected temporary directory. Syntax/lint/format pass; actual execution awaits the dock release.
- **Next:** finish exact CI, deploy only its green SHA, verify all four services, run the actual browser rehearsal and fix any failure. Historical real-record 8.8, first audio, exhaustive source reconciliation and the full PROPOSED quantitative methodology remain incomplete.

## Demo release gate and methodology prototype — 2026-10-11 19:31 UTC

- **CI GREEN / RELEASE IN PROGRESS:** `ad4703895d9736ab0c321324888697f59c5c1e5f`, exact CI `38166655996`: quality and pgTAP SUCCESS, manual e2e SKIPPED. Exact SHA pushed to `recovery/2026-09-12`; four-service readiness and live browser card/comparison acceptance still pending. Previously verified deployed SHA is `e271242e`.
- **LOCAL TESTED, PROPOSED ONLY:** `INVESTIQ-METHODOLOGY-PROPOSED.md` and the isolated `scripts/handoff/live/investiq-proposed-evaluation.mjs` provide Core Seven subcriteria/anchors, context profiles, evidence/conflict/freshness handling, independent confidence, deterministic arithmetic, uncertainty and sensitivity, version lineage, calibration and approval requirements. Ten synthetic scenarios plus nine invariant checks pass; syntax/lint/format pass. No provider/DB/application imports or production integration.
- Evidence-withholding check failed in the first experimental formula: missing one known weakness still allowed a raised final score under the 80% gate. Corrected numeric finalization requires complete applicable Business Quality criterion coverage and retains wide missing-evidence bounds. Synthetic arithmetic is not calibration or real 8.8 provenance. Full source reconciliation and official methodology approval remain incomplete.
- Reusable browser demo runner now records first rendered current-answer text reaching 20 characters, in addition to terminal duration and positive evidence bindings. That is a visible-text threshold, not verified first useful semantic content or first audio.
- **Next:** finish exact four-service readiness, execute the actual browser journey, fix failures and record evidence before saying the demo works. No broad document expansion or production score rewrite.

## Actual browser rehearsal and focused-company fix — 2026-10-11 19:44 UTC

- **DEPLOYED:** all four Railway services SUCCESS at `ad4703895d9736ab0c321324888697f59c5c1e5f`; exact CI `38166655996` quality + pgTAP SUCCESS, manual e2e SKIPPED. No new migration; hosted/local 201/201. Rollback remains exact green `e271242e` / `5f3a0c8c`.
- **LIVE VERIFIED presentation:** reusable authenticated browser rehearsal reaches Discover HTTP 200, receives three distinct canonical company cards, renders three card elements and Open controls, and opens the correct company profile with its name visible. Actual top-three terminal time 3,480 ms; no prose text on that card-only answer. First card timing was not captured in this initial run.
- **FAILED actual company analysis:** “What does this company actually do and why does it fit my mandate? Use its Capital Q records.” returned ten candidate cards and no company reference, terminal 2,344 ms. The selected company was in the run subjects and the conversation persisted across Open. This is fit-sweep routing, not missing page context. Follow-up and comparison stages were not reached; do not claim complete demo PASS.
- **IMPLEMENTED / LOCAL TESTED correction:** explicit single-company questions bypass candidate sweeps, including a FIT reading that arrives after warm reads. Existing authorized company analysis/tools remain in place. Original exact-word regression fails; full seam fails in both warm/cold cases when the fixture offers both canonical fit tools. Corrected 100 tests across six gateway files pass; two additional set-request preservation cases pass in the final 26-test fit-sweep rerun. 52 package builds, q-api types and lint/format pass. Root types exposed missing full scope fields in the new fixture; corrected fixture uses schema-parsed mandate scope; final 30-test full-seam rerun and complete root typecheck pass. Exact CI/live acceptance still pending.
- Work-branch commits include the explicitly PROPOSED offline methodology experiment `cb456be5` and source/latency checkpoint `6aec2061`; these have no production integration. Ten synthetic scenarios and nine invariants pass, not institutional calibration or real 8.8 provenance.
- **Next:** finish final fixture/types checks; commit, integrate and gate the focused-company correction; deploy only that exact green SHA; rerun the actual browser journey through evidence follow-up and exact two-company comparison. Preserve private receipts outside checkout. Continue measured latency work against the two short model tool-selection rounds, not post-answer extraction. Historical real 8.8 and first audio remain unresolved.

## Exact demo release and continued evidence checks — 2026-10-11 20:24 UTC

- **CI GREEN / RELEASE IN PROGRESS:** `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a`, exact CI `38169532816`: quality and pgTAP SUCCESS, manual e2e SKIPPED. Exact SHA pushed to the deployment branch. API/workers SUCCESS; web/q-api still building at this checkpoint. No new migration; 201/201. Do not call the selected-company fix live verified yet.
- Reusable browser rehearsal has an optional previously authorized `CQ_DEMO_FOUNDER_RECORD_FILE` phase: return to Discover, ask about that named existing founder company, require positive correctly bound findings/references without public-source substitution, open its authorized profile and check the follow-up. The earlier three mandate-ranked records do not by themselves prove genuine founder evidence. This additional phase is syntax/lint/format checked but awaits actual execution; no new account or outward action.
- **LIVE MEASURED additional latency baseline:** asking about a company already named in the conversation returned six correctly bound findings and one correct reference, zero public sources; first 20 answer characters 8,661 ms, terminal 20,189 ms. Actor/run-scoped usage shows two short model lookup-selection rounds, 1,946+1,846 ms, before 12,394 ms final generation. Next hypothesis is a fresh authorized profile read from an unambiguous canonical ID in durable conversation cards, avoiding model-planned lookup; it is not implemented or claimed faster.
- **BLOCKED voice measurement in this cloud browser:** credential-free Deepgram WebSocket probes fail immediately (13/19 ms); browser error diagnostics identify proxy/tunnel failure. Credential-free HTTPS probes also fail for agent/api.deepgram.com. No voice broker, settings or audio were sent by these probes. This explains the execution-environment transport limit, not a verified production voice defect. First audio remains unverified; no additional paid voice attempt.
- **LOCAL TESTED / PROPOSED ONLY:** offline methodology experiment 0.2 retains the same arithmetic but isolates assessment snapshot identity from investor-view metadata. New invariant fails against 0.1 because fit-only metadata changed the input hash; fixed experiment hashes only method/context/as-of/observations. Ten synthetic scenarios and ten invariants pass; old version/results preserved. Original FSR §16 D/E explicitly leaves exact match/InvestIQ math unresolved; PADL #142 generally calls for qualitative user-facing confidence. Internal uncalibrated percentages are not product certainty claims. No production math integration or calibration completed.
- **Next:** exact four-service readiness, then full authenticated browser journey with the known founder phase; fix any actual failure and update shared evidence. Preserve current release gate and private receipts. Historical real 8.8 and the cold document-open readiness race remain unresolved.

## Cold Discover control and selected-company evidence binding — 2026-10-11 20:44 UTC

- **DEPLOYED:** all four Railway services SUCCESS at `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a`; exact CI `38169532816` quality and pgTAP SUCCESS, manual e2e SKIPPED. No new migration (201/201).
- **LIVE REPRODUCED:** a fresh Discover load exposes its Ask Q button before React binds it. Immediate click starts no Q run and opens no panel; after hydration, the second click opens one real Q sheet and the visible Ask Q textarea. Private authorized browser diagnostics contain counts/readiness only in console and create no Q runs. Discover's button now stays disabled through server rendering/hydration until its handler is attached; the SSR/hydration regression passes. Cold production verification awaits the next exact release.
- **LIVE REPRODUCED additional binding defect:** a warm-only rehearsal on `9261cdc4` renders three real cards, opens the correct profile, and now answers the selected-company question without a candidate sweep. Terminal 18,978 ms; first 20 rendered answer characters 8,341 ms. Four findings had no company subjects and no COMPANY_REFERENCE, so acceptance correctly FAILED. The reader's “other” flag can apply to an investor's selected counterparty. The correction preserves explicit-name attribution and ambiguity handling, and permits a deictic single-company fallback only to the exact selected screen subject after a successful schema-valid authorized profile read. The answer-seam regressions cover warm/cold and both flag values; existing named-company checks remain green.
- **LOCAL TESTED:** all 52 package builds pass; 65 web surface/global-Q checks pass; final combined SSR/hydration, answer-seam, authorized-card-binding and fit-sweep run passes 82 tests across four files. Root, web and q-api type checks, changed-file eslint, prettier and script syntax checks pass. These local gates permit commit/integration; exact CI and release verification are still required. The complete investor journey, exact two-company browser comparison and optional known-founder phase remain unverified; no full demo PASS claim.
- The offline proposed methodology v0.2 and optional known-founder rehearsal extension remain separate from production InvestIQ. Ten synthetic scenarios and ten invariants pass; historical real 8.8 is unresolved. First audio is blocked by this cloud browser's Deepgram proxy/tunnel failure. Broader intelligent workforce capability and durable aggregate job budgeting remain unfinished; the narrower real READY document/revision/export evidence stands.
- **Next:** finish local gates, commit/push/integrate, require exact CI quality + pgTAP, deploy that exact SHA, confirm all four services SUCCESS, then run the unmodified cold browser rehearsal through all required phases. Fix actual failures without weakening assertions. Continue measured lookup overhead work afterward.

## LATEST STATUS — lossless investor-demo continuation — 2026-10-11 21:01 UTC

**Capital Q is an existing substantial application. Immediate priority: a reliable October 12 investor demo. Finish the current release and actual browser acceptance before expanding the workforce or changing scoring.**

### Branches, release and gates

- Latest integrated application commit: **`06872c7c7a4d0e6c3e6fa3b848e0b5a298181ce6`**, remote **`build/int-rc`**; working branch **`codex/preserve-optimize`**. Both are pushed. The CI lane **`recovery/2026-09-12-8y2j4w`** is at the same application SHA. Current handoff/timing checkpoint is a subsequent work-branch commit; it does not replace that gated application SHA.
- Exact CI **`38173610861`** for `06872c7c`: format/lint/typecheck completed successfully; full Test step running; pgTAP **SUCCESS**; manual e2e **SKIPPED**. Quality is **not yet green**. Do not deploy until exact quality and pgTAP both pass.
- Deployment lane **`recovery/2026-09-12`** remains at **`9261cdc4cdcb6c9f7829fe50fb7d3c197907848a`**. Exact CI **`38169532816`**: quality + pgTAP **SUCCESS**, manual e2e **SKIPPED**. Fresh Railway check confirms:

| Railway service      | Deployed commit                            | Status  |
| -------------------- | ------------------------------------------ | ------- |
| `@capital-q/web`     | `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a` | SUCCESS |
| `@capital-q/api`     | `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a` | SUCCESS |
| `@capital-q/q-api`   | `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a` | SUCCESS |
| `@capital-q/workers` | `9261cdc4cdcb6c9f7829fe50fb7d3c197907848a` | SUCCESS |

- No new migration: local/hosted **201/201**. Previous exact green rollback points: `ad4703895d9736ab0c321324888697f59c5c1e5f` (CI `38166655996`) and `e271242e6833d07820c32a8e679f3403ba1ca560` (CI `38164882385`). Current `9261cdc4` is the immediate known deployed baseline. `main` remains stale; do not reset from it.

### Product evidence and remaining demo defects

- **LIVE VERIFIED narrow journeys:** top-ten API returns ten distinct authorized cards; the actual Discover browser renders three real Q cards/Open controls and opens the correct company profile with its canonical name visible. Three isolated named-founder questions return correctly bound findings/references without PUBLIC_SOURCE substitution. The existing workforce ONE_PAGER has real READY versions 1 and 2, preserved canonical findings/gaps, a rendered viewer and a changed valid one-page PDF. All nine gaps appear in the existing dedicated Evidence gaps section after a warm retry.
- **LIVE REPRODUCED cold Ask Q defect on `9261cdc4`:** navigate immediately to Discover, click its visible Ask Q before React binds the handler; no Q run starts and no input opens. A hydrated second click opens the actual Q sheet. Fix in `06872c7c`: disable Discover's SSR button until hydration attaches its handler. SSR/hydration test passes; **cold production verification pending**.
- **LIVE REPRODUCED selected-company attribution defect:** the deployed routing correction now returns analysis instead of ten unrelated candidate cards, but a warm browser explanation produces four findings with no company subjects and no COMPANY_REFERENCE. Rehearsal fails `PROFILE_REFERENCE_MISMATCH`. Fix in `06872c7c`: preserve explicit named targets/ambiguity, allow a deictic single-company fallback only to the exact screen subject after a fresh schema-valid authorized profile read. Warm/cold/other-flag regressions pass; **production verification pending**.
- **NOT ACCEPTED:** full cold Discover → three cards → selected profile → explanation → evidence follow-up → exact two-name comparison → known authorized founder profile/follow-up. The last rehearsal stopped at explanation binding; later phases were unrun. Do not count a warm retry, API-only check, skipped CI e2e, or ranked demo records alone as full investor or genuine-founder acceptance.
- Cold document Open similarly failed once before hydration; a delayed retry rendered all nine gaps. **Cold readiness remains unresolved.** First audio remains unverified; cloud Deepgram transport fails with proxy/tunnel errors, not evidence of a production voice defect.

### Measurements and next task

- Actual known-card question baseline: first 20 visible answer characters **8,661 ms**, terminal **20,189 ms**, six correctly bound findings + one reference, zero PUBLIC_SOURCE. Two model lookup-selection rounds: **1,946 + 1,846 = 3,792 ms** before generation.
- Warm selected-company browser on `9261cdc4`: top-three terminal **3,202 ms**; explanation first 20 rendered characters **8,341 ms**, terminal **18,978 ms**, attribution failed. Actor/run-scoped usage confirms two lookup-selection calls **1,798 + 2,036 = 3,834 ms**, final generation **11,908 ms**; post-answer extraction ends 2,219 ms after completion and is not the first-response bottleneck.
- Earlier measured own-mandate improvement: three-sample median first 20 characters **2,098 → 892 ms**, terminal **2,163 → 941 ms**. No p95/load/semantic-first-useful-text or audio claim. Named-founder correctness improved, but its measured latency did not improve.
- **Exact next task:** observe CI `38173610861`; if exact required gates pass, push **explicit `06872c7c7a4d0e6c3e6fa3b848e0b5a298181ce6`** to the deployment lane (not an unrelated newer documentation HEAD). Verify all four Railway services SUCCESS at that SHA. Run the cold browser command below. Fix any real failure without weakening assertions; update these shared files in the same cycle. Then remove measured unnecessary lookup planning using existing authorized profile reads and measure before/after.

```bash
cd /workspace/q
CQ_DEMO_SESSION_FILE=/workspace/cq-secrets/investor-session.json \
CQ_DEMO_PUBLIC_KEY_FILE=/workspace/cq-secrets/public.key \
CQ_DEMO_CHROMIUM_PATH=/usr/bin/chromium \
CQ_DEMO_FOUNDER_RECORD_FILE=/workspace/cq-secrets/founder-company.json \
NODE_USE_ENV_PROXY=1 node scripts/handoff/live/investor-demo-rehearsal.mjs
```

The tracked runner creates internal Q turns for an existing authorized account only. It requires current run/question completion, rendered card counts, exact selected/named company bindings and comparison IDs. Receipts/screenshots/failure details are private mode-700 temporary directories with mode-600 JSON; never commit them. Latest timing-only continuation identifies newly rendered Q card nodes and waits for the current browser answer to settle; syntax/lint pass, actual execution pending. It does not relax acceptance. Local-only diagnostic scripts/logs live under `/workspace/cq-secrets` and `/tmp`; the tracked runner is the portable reproduction path. Session files are not portable Git artifacts: use existing authorized sign-in/refresh documented in START-HERE; do not create accounts or send sign-in emails.

### Preserved work and environment actions

- Five project worktrees inspected; only the old document bridge had unfinished code. Preserved/pushed **`codex/wip-workforce-documents-preserved-2026-10-11`**, **`35c23d7a7e4b84d191e6535154db2dda46dafcaa`**. **WIP / UNVERIFIED / DO NOT DEPLOY OR MERGE WHOLESALE:** this historical snapshot places `findForWorkforce` inside `toArtifact` and lacks the later real-version rejection. The integration branch already carries corrected implementations. Preserve for archaeology; reconcile individual patches only if actually missing.
- Original branch histories pushed: `codex/workforce-documents` at `74f4b6ce9b33658c46493a739c3567a60d50b43e`; `codex/workforce-documents-executor` at `621614a3ceeeba5d5e0b31433e37cff3d32c0a16`; detached score audit protected on `codex/preserved-score-audit-2026-10-11` at `cce99544988af127e6d0d13c39fdcd605fc841e6`. Detached workforce audit `ab96257644d21e7e27fbb72fd54a9946e23fa00c` is already an ancestor of the integrated application. Old branches are historical, not additional platforms or competing sources of truth.
- **PROPOSED ONLY:** offline InvestIQ experiment **0.2**, ten synthetic scenarios + ten invariants pass. No production import, calibration, approved official weights or real historical 8.8 reproduction. Canonical mandate fit and FDN Business Quality are separate. Preserve original Locked PADL/Product Specification; proposed math must not replace approved production scoring.
- Development package builds/types/tests work. Local Supabase/database startup remains blocked by Docker/vfs disk constraints; direct Postgres is unavailable; required pgTAP runs in CI. Existing authenticated hosted HTTPS reads work. No account action is needed for the current text demo while authorized session refresh remains available.
- Cloud configuration draft was saved with existing network domains preserved plus **`agent.deepgram.com` and `api.deepgram.com`**. **User action for cloud voice verification:** review and save in environment settings, then publish. Draft saving did not activate/publish or prove transport connectivity. Recheck credential-free transport before any paid voice attempt. Secret values are never in Git or setup drafts.
- **Do not rebuild:** GPT-Live, voice/navigation, Q cards, documents, relationships, onboarding, research or the existing LangGraph workforce. Reuse current services/tools/firewall/presentation/versioning. No second agent platform, duplicate business service, speculative rewrite, fabricated showcase record, private interview disclosure, arbitrary score precision or unverified WIP deployment. Do not weaken RLS, evidence bindings, tests or release gates.

## Rehearsal selector continuation — 2026-10-11 21:08 UTC

- The full-browser runner now uses Discover's visible Ask Q rail control when present, otherwise the existing `[data-q-dock-button]` on fresh profile pages. The dock's accessible name includes Q presence/subject, so an exact Ask Q role selector alone cannot exercise that route. It records disabled/handler-bound booleans before the click without waiting away a product readiness defect. All existing company-binding/card/comparison assertions remain. Changed eslint, formatting and script syntax pass; full actual execution is pending the release.
- Prior lossless checkpoint `23ae987868dc9f2512a12ff5a05dfebbc902b3b0` is pushed on `codex/preserve-optimize`; preserved WIP branch `35c23d7a` and original document/score histories are independently confirmed on the remote. Integration/CI application SHA remains `06872c7c`, CI `38173610861` full Test step in progress, pgTAP SUCCESS. All four services remain SUCCESS at `9261cdc4`; no unverified WIP was deployed.
- A free authenticated cold-profile open diagnostic completed on the current deployed baseline: HTTP 200, profile route, dock handler already bound at click, one real Q sheet and visible Ask Q textarea. No Q run was created. This is one successful opening observation, not the Discover fix or full demo acceptance. Continue exact release gates and the actual full browser rehearsal.

## 2026-10-11 21:20 UTC — exact demo readiness gates green, rollout started

- Exact application commit `06872c7c7a4d0e6c3e6fa3b848e0b5a298181ce6`; CI `38173610861`: quality and pgTAP SUCCESS, manual e2e SKIPPED. Full CI tests/build passed; no migration.
- Pushed that explicit SHA to `recovery/2026-09-12`. All four Railway services are building/queued. Last verified successful release is `9261cdc4`; do not call the new fixes live verified yet.
- Next: confirm four-service SUCCESS and run the tracked cold investor browser rehearsal with the authorized existing-account session. Preserve phase failures and private receipts without committing customer data. Handoff/timing commits on `codex/preserve-optimize` are separate from the exact gated application SHA.

## 2026-10-11 21:21 UTC — strengthen remaining browser acceptance checks

- The portable rehearsal now refuses non-success Discover HTTP responses explicitly and requires all positive known-founder follow-up findings to bind to the exact founder, alongside its existing positive-reference requirement. These assertions strengthen acceptance; no application or deployment changes. Syntax, eslint and prettier pass. Full live execution remains pending the current rollout.

## 2026-10-11 21:28 UTC — exact release and full cold investor browser PASS

- Integrated/deployed application `06872c7c7a4d0e6c3e6fa3b848e0b5a298181ce6`; CI `38173610861` quality and pgTAP SUCCESS, manual e2e SKIPPED. Fresh Railway inspection confirms all four services SUCCESS at that SHA; deployment IDs and exact rollback `9261cdc4` are in STATE. No migration.
- Tracked browser rehearsal PASS, including cold Discover first click (SSR disabled/unbound control), three actual cards/Open controls, correct profile, positively bound explanation and risk follow-up, exact two-company cards/comparison, previously authorized founder evidence/profile/follow-up. Six actual completed Q turns; no new accounts or outward actions. This is one full rehearsal, not universal/load acceptance. Private receipts `/tmp/cq-investor-demo-8kF6hc` remain outside Git.
- Selected explanation first 20 rendered characters 3,656 ms, client completion 16,327 ms, six bound findings/one correct reference. Follow-up 6,927/18,949 ms; comparison first card 3,550 ms, completion 3,820 ms, exactly two canonical companies. Known founder 7,606/15,462 ms; profile follow-up 3,654/10,489 ms. Full phase metrics and portable command are in STATE/PERFORMANCE. These are character-threshold timings, not semantic first-useful-text/audio or p95.
- Latest selected run had classification 675 ms and one 13,593 ms generation, no lookup-selection rounds; the prior run paid 3,834 ms for two rounds. No causal latency improvement is claimed from a binding-only patch. Known-card before baseline still paid 3,792 ms and first text 8,661 ms. Next: remove measured intermittent known-company lookup overhead through existing fresh authorized tools; test/measure/rerehearse.
- Lossless preservation stands: all important code/historical WIP branches pushed, no pending application-code changes. WIP `35c23d7a` remains unverified/do not deploy; correct canonical READY guards and real persisted document v1/v2 are preserved. Cold Documents Open, first audio transport verification, real historical 8.8 reproduction, broad intelligent document workforce and calibrated official methodology remain unfinished. Proposed InvestIQ v0.2 remains offline only.

## 2026-10-11 22:45 UTC — Claude Code — product clarity on the demo baseline

- Verified start: \`build/int-rc\` @ \`11174c4d\`; Railway all four SUCCESS @ \`06872c7c\` (unchanged). Branch \`claude/capital-q-completion-mhzsiq\` pushed; LOCAL TESTED only (3,707 tests, root/web tsc, lint/format).
- Shipped in the branch: raise wording + explainer, deck coverage fold, FIT_Q_VIEW v2 + profile "Go deeper with Q", Questions to investigate (three paths), deal strip "Not recorded" + next-stage guide (live-observed defect), data-room copy. No schema/scoring change.
- Live read-only two-sided evidence recorded in STATE. Write-path runner committed but not run: permission classifier refused production writes and release-branch pushes. Needs owner action.
- Next: PR CI → integrate → deploy → rehearse; run \`two-sided-questions.mjs\`; then lookup latency and the Documents cold-open race.

## 2026-10-12 00:30 UTC — Claude Code — PR #2 released; workforce investor chain in PR #5

- Release via GitHub merges (PR #2 → int-rc, PR #3 → CI lane, PR #4 → deploy lane); Railway four SUCCESS at `e1266dd8` (tree = tested `f7ff0fdc`). Rollback `06872c7c`.
- Live rehearsal (fictional investor) failed at the selected-company question: reader read it as "open"; fixed in PR #5 (`70f1be86`), not yet deployed.
- PR #5: runner concurrency/error/lead-status; NAMED_COMPANY memo; SUBSTANCE_CRITIQUE revise; DILIGENCE questions → approval card. Local gates green; CI running.
- Next: release PR #5, rerun rehearsal, run the full workforce acceptance live, then Tavus.

## 2026-10-12 03:40 UTC — Claude Code — PR #5 live; team-job routing in PR #8

- PR #5 released: int-rc `450c67ce` → CI lane `e3654b53` → deploy `f23583ad`; Railway reports all four services SUCCESS. The investor rehearsal PASSES live.
- Live workforce acceptance found two routing defects:
  - the hand-over shortcut turned the goal into a connection-request card (fixed in `7c0315b6`, deployed);
  - the goal got a single in-run brief instead of a team job (fix in PR #8).
- PR #8 also carries the dormant Tavus REST adapter and ADR 0066 (Proposed).
- Next: release PR #8, then run `workforce-acceptance.mjs` and `--approve` live.

## 2026-10-12 04:50 UTC — Claude Code — PR #8 live; fit evidence and concision in PR #11

- PR #8 released: TURN_READER v49 `teamJob` plus honest planning failures, and parallel CI.
  - Lanes: int-rc `368c0e10` → CI lane `d9d19eb1` → deploy `6600e61d`.
  - Railway: all four services SUCCESS.
- Live acceptance:
  - Q now plans the investor job; the card is approved; Research is done.
  - The named-company memo step fails in 1.3 s, silently. PR #11 adds logging.
  - Next: release PR #11, rerun, root-cause, rerun until PASS.
- PR #11 (Tensorgate fit):
  - attributed stated round context, never scored;
  - lead requirement honest;
  - FIT_Q_VIEW v3 reads the confirmed deck;
  - progressive disclosure across the fit panel, Q's view, the raise fold and Questions to investigate (recorded in DECISIONS.md);
  - workforce card and lead-in fixes.

## 2026-10-12 05:35 UTC — Claude Code — PR #11 live; memo root cause found; PR #14

- PR #11 is released: int-rc `9a2e89a3` → CI lane `f829a5d1` → deploy `fdf04745`. All four Railway services report SUCCESS.
- Tensorgate profile verified live as Savanna Seed (`profile-capture.mjs`):
  - the Cheque and Round rows read "Stated";
  - FIT_Q_VIEW v3 cites the deck (four design partners, two paid contracts, $360k contracted ARR, a $4M raise);
  - Q's open questions are: whether a lead is required, why now, and retention, sales-cycle and acquisition-cost metrics.
- Live workforce acceptance on `fdf04745` (run `5b556924`, job `2faa77f2`):
  - Plan card after 10.9 s; the card was approved.
  - Research DONE in 15.1 s.
  - The memo FAILED in 1.0 s. The new log named the cause: ZodError, a finding statement over 2,000 characters in `requestDocument`.
- Fix (founder: "don't truncate, increase the budget"): `QArtifactFindingSchema` gives document findings an 8,000-character statement budget, and grounding gets the same. Stored claims and knowledge keep 2,000; no migration.
- PR #14 contains that fix and the fit rows showing values with sources:
  - "Cheque compatibility": raise, your cheque, minimum cheque, plus the open line about ticket fit;
  - "Round terms": instrument and cap, plus "Lead investor required: not stated".
- Next: release PR #14 → rerun the acceptance with `--approve` → verify memo v1 → critique → v2 → diligence card PENDING → capture the profile.

## 2026-10-12 06:20 UTC — Codex takeover, PR #14 CI failure reproduction and correction

- Recovered exact PR #14 head `3a0aea34` and failed run `38208967641`; verified current all-four-success Railway release `fdf04745`. New own branch `codex/takeover-release-pr14` preserves existing Claude history. User takeover directive is stored verbatim under session-directives.
- Both failures reproduced locally; corrected stale Cheque compatibility assertion and duplicate prose in compact multi-company fallback. Every rich typed field remains unchanged; 32,000 tool cap and 31,000 regression target unchanged. 52 builds/79 targeted tests/root/q-api/web types/changed lint and format pass. No new migration or score change. Preserve memo 8,000-character finding fix, new source-attributed fit values and superseded-run CI safeguards. Exact CI/deployment/live acceptance still required.
- Six Tavus keys secured outside Git, one account key only. Read-only provider probe blocked by cloud proxy tunnel 403. Network draft additions `tavusapi.com` and `docs.tavus.io` saved, not published/active; user environment action required for live Tavus. No paid video call attempted. Continue workforce/release work rather than idle.

## 2026-10-12 07:10 UTC — protected continuation while exact PR #14 CI runs

- Corrected PR #14 head `d493e7db`; exact run `38214769523` has static/types/build/pgTAP PASS, full tests pending. Release remains `fdf04745`. Own fix branch is pushed; no CI cancellation from independent work.
- `codex/workforce-tavus-integration`: strengthened existing real workforce acceptance with queue owner/run bindings, real persisted READY memo/review/version/PDF and pending founder-contact card; protected private receipts. Existing fictional-session option verifies actual authenticated email, preserving password fallback; positive sign-in and wrong-account refusal pass, no email/new account. Script syntax/eslint/format pass; full workforce execution pending release.
- Tavus paid boundary rejects invalid or >180-second durations, nine tests/q-api types/lint/format PASS. Not yet a working avatar. Provider API blocked by cloud network proxy; draft network additions saved but not published. Provider-owned January reference differs from dormant PAL adapter, so current endpoint verification remains required, without invented endpoints or quota-bypassing key rotation.

## 2026-10-12 07:46 UTC — release held at a genuine promotion test failure; Work documents protected

- PR #14 and #15 CI pass/merge documented above. PR #16 exact head d1266802: CI-lane push 38217786515 SUCCESS, promotion PR run 38217979145 Test/quality FAILURE. Deployment deliberately held; production stays fdf04745. All tested/merged code trees match. Recover actual failing test before any retry or release. CI log host is proxy-blocked; bounded GitHub diagnostic is next.
- Existing Work lacked artifact references. Added fresh-authorized canonical READY-document projection and existing viewer/Q-edit path; no new business source, extra model call or migration. Original four regressions fail before, pass after; 52 builds, 51 targeted tests, final branded/tenant negative checks, root/q-api/web types and lint/format pass. Local code protected on independent branch; no live or CI-green claim. Pending native diligence cards still need Work projection, and original conversation needs live verification.
- Tavus API and direct CI-log download need environment draft publishing; domain additions are saved, not activated. No paid Tavus session, quota bypass or unverified WIP deployment.

## 2026-10-12 08:27 UTC — real promotion failure identified; deferred Q warm-up corrected

- Native read-only GitHub diagnostic recovered blocked logs: promotion run 38217979145 has 12,933 passing tests and one uncaught window ReferenceError from q/wire.ts:70 after q-chat-reply teardown. No ignored error or retry-to-green. Diagnostic branch c8424bd3 is isolated/not for deployment; normal jobs canceled after evidence read.
- Own source branch codex/q-warm-lifecycle-fix binds delayed warming to its originating browser, preserving timing/schema/fast-load behavior. Two precise regressions fail before, pass after; final 15 targeted cases with native GitHub reporter pass, root/web types/lint/format pass. New exact CI/release required. Original memo/fit fixes preserved.
- Product branch 0d6c91a7 with Work canonical READY artifacts/viewer and stronger workforce acceptance is pushed and independent. No full intelligent-workforce/Tavus live completion claim; remaining native approval visibility/conversation verification recorded. Production stays fdf04745.

## 2026-10-12 09:25 UTC — native Work approvals and original conversation preserved

- Warm fix PR #17 exact CI 38224342952 quality/pgTAP PASS, merged 55ddf097. PR #18 run 38227999773 still tests pending; all other mandatory jobs pass. PR #16 held. Fresh production read confirms all four SUCCESS at fdf04745, including latest q-api deployment d51a934a. No deployment/migration claim.
- Pending product checkpoint exposes native approval previews through fresh canonical reads, completed-job Needs you and existing approval action. Diligence runs bind to the original owned conversation, with explicit failure for absent context. No new service, authorization bypass or automatic founder contact.
- Final 22 targeted deliverable/diligence/UI tests pass; corrected typed-mock four-case rerun passes. Root types passed; app types and final lint pending following null-context correction. Strong acceptance and live browser rerun remain required. See top STATE/ACTIVE for reproductions and preserved branches.

## 2026-10-12 09:28 UTC — latest combined release promoted; prior handoff reconciled

- Fresh GitHub confirms PRs #19–#22 merged, integrated 58812685. PR #23 exact CI 38242394741 and GitGuardian PASS; normal merge promotes deployment branch to 221ff996. Four-service rollout pending; previous all-four-success rollback 5d9837bf. PR18 also passed exact CI and merged a3a4eb6b. No migration or unverified WIP release.
- Native Work approvals/context continuation changes now pass root/q-api/web types and final lint/format. Diligence tests parse captured unknown inputs rather than unsafe nested matcher assignments; missing original conversation explicitly fails. Code checkpoint still separate from already merged Work documents.
- Attempted refreshed-fictional-session browser baseline failed before launch: documented /opt/pw-browsers/chromium does not exist. No product failure, timing or browser acceptance claim. Locate pinned browser and rerun after actual rollout. Latest user continuation directive stored verbatim; it explicitly authorizes independent parallel agent lanes.

## 2026-10-12 18:25 UTC — Claude: releases #19–#33 live, voice trial configured, two live defects in fix

- Production 047678e5 all four SUCCESS. See STATE top for contents, migration, voice-trial config (profile ids), live checks and rollback.
- Live failures found and fixed this session: plan schema `cannot` line >200 refused whole plans (now 600 end to end); planner failures said "reword" (now FAILED, honest); "yes, plan it anyway" re-planned the word "yes" (now the original goal with proceed); voice trial config first set with auth ids (corrected to profile ids before the code deployed).
- Open: diligence question length (bounded rewrite, branch claude/diligence-question-length); list_q_work v2 recall miss (branch claude/work-results-fix). Founder-contact card stays PENDING.
- Measured: prompt-cache share and turn latency after A2/A3 still need real-traffic volume; recheck ai_ops.model_usage cached_input_tokens by hour.

## 2026-10-13 — Codex independent voice reliability checkpoint

The cumulative active-speech guard is preserved on pushed `codex/oct13-voice-trial-guard` (`5d748085`), based on `6f47fd5d`. See [VOICE-TRIAL-DURABLE-GUARD.md](VOICE-TRIAL-DURABLE-GUARD.md). Existing unfinished source was also backed up as WIP `71518a20` on `codex/voice-trial-audit-takeover`. The continuation restores the strict concurrent-consumption regression, requires bounded confirmed observer readiness before SDP, checks observation again after context reads, and flushes replacement accounting across owned tenant contexts. Package-build and fresh local gates are pending at this checkpoint; no CI-green, migration-applied, deployed or live-verification claim. Migration `20261222170000` remains unapplied. Tavus and independent product release ownership remain with the root engineer.

## 2026-10-13 — Codex continuation after active network policy

- Preserved existing checkouts/worktrees and all uncommitted work; no restart. Network access verified with TLS checks enabled. PR #42 exact CI green, independently merged/deployed all four services at f3fe5520.
- Reviewed specialist fixes are committed and pushed: voice 3e49bac3 (81 tests), Tavus d1d068a2 (67), memory 1e5f16b8 (655); gates are described in STATE. Voice PR #43 exact CI passed and merged integration 9da9f057. Reviewed additive migration 20261222170000 applied under explicit owner's named migration instruction; DELETE exists only inside new release function. Hosted RLS/grants independently checked. No voice deployment/cutoff claim yet.
- Tavus PR #44 now 1fafd4f3 with truthful correction doc; additional refresh/admission/termination-before-review defects being corrected before rollout. Migration 180000 unapplied. Owner will join later; no paid room allocated or human AV success claim.
- Authenticated live investor API succeeds and three cards render in Discover rail; sheet-only harness fails, diagnosis underway. PR #42 compound answer omits stored workforce evidence; memory follow-up not yet live. Private receipts remain outside Git. No outward contact/approval. Latest next actions are at top STATE/ACTIVE.

## 2026-10-13 — current rendered product evidence and independent voice promotion

- Corrected validation-only investor harness pushed ad735fda and cherry-picked here: verifies full visible fresh canonical answer/run/message/card identities instead of a conditional person marker; TLS bypass removed, six native regressions PASS. Real authenticated browser journey PASS on deployed f3fe5520: top-three, exact selected-company Open, explanation/risks, exact two-company comparison. First rendered text 3.34/4.51/7.93/2.42 s; one profile answer took54.1s total, no p95/paired claim. Private receipts /tmp/cq-investor-demo-eeG3eg.
- Existing owned workforce job reverified read-only through deployed API: five sources, READY memo v2, real critique/material revision, PDF and five PENDING diligence questions. Work browser opened exact memo/version2 (/tmp/cq-investor-demo-eVAxKC); Tensorgate fit and Q view/stated terms/unknown disclosure visible (/tmp/cq-profile-fLJ5Bd). No contact approved/sent.
- Memory PR45 exact CI38350806455 SUCCESS, merged integration0a80ad76. Voice-only production PR46 headc18be404 local52builds/179tests/root+q-api+webtypes/staticPASS, CI38352448737 running. Prepared bounded real-media/ledger probe; read-only authorized trial preflight0speech/no heldclaim/available. No provider allocation.
- Tavus preceding head1fafd4f3 CI38351066500 SUCCESS; new refresh/admission/finish-order fixes still being gated. PAL and conversation catalogue reads200; three returned conversations ended, no creation. Owner will join later; paid pilot unallocated. New cloud start instructions saved with active-network/current-handoff/TLS/CI-db guidance; saved draft is not a new-task validation.

## 2026-10-13 — voice deployed, memory promotion merged, Tavus restricted port gated

- Voice PR46 source c18be404 exactCI38352448737 SUCCESS; merge cda9b767 tree identical and all four Railway services SUCCESS, old q-api drained; push CI38353585621 SUCCESS. Configured q-api one replica/one region independently checked. Bounded live probe admitted201 with server observer/held claim, end204 and final no claim/0speech; browser WebRTC stayedconnecting, no media proof. Receipt /tmp/cq-live-trial-probe-eYAVTV. No reset or replacement session.
- Memory PR47 fb8da07a local52builds/144tests/sixharness/root+qapi+webtypes/static and exactCI38353703017 SUCCESS; production merge08018ea3, rollout pending before actual compound recall validation.
- Final Tavus refresh/admission/review fix3dd6b0cf pushed,148tests/alllocalgates PASS. PR44 now6c118bb4 with truthful/read-only preparation docs/checker, exactCI38355041506 running. Production port1fb5629d retains voice+memory+harness and complete originalTavus slice, composition gates pending. Hosted175applied/180unapplied. Config read confirms testmode, first singlekey, one exactcanonicalprofile, stableciphersecret/publicbridgeorigin; no video rows. No paidTavus room allocated; owner joinslater.
- Scoped slow profile diagnosis distinguishes earliest strictroot followUps refusal from later malformedfindings/text acceptance; no guard weakened. Independent immutable COMPANY_ANALYSTv23 precise guidance being gated. PERFORMANCE records actual text thresholds/call sums/cache observations, no p95/causal claim.

## 2026-10-13 07:29 UTC — Tavus protected promotion and independent decision guidance

- Latest Tavus integration head0cb31c02 CI38359007324 and production headc3c6e705 CI38359532207 required quality + pgTAP SUCCESS; both normal protected merges complete. Production912e594c rollout has workers/api/web SUCCESS, q-api building; do not claim complete deployment yet. Corrected capability/navigation inventories after real CI failures, no gate suppression. Migration20261222180000 applied before promotion; hosted required170/175/180 all present, video RLS enabled/0policies/authenticated SELECT false/encrypted column present/video rows0.
- Owner requested preparation and joins later: zero Tavus allocations; test mode/single canonical profile/single selected account/one configured replica preserved. Founder authenticated Rehearsals browser page HTTP200/visible PASS, private receipt /tmp/cq-investor-demo-ktYF5i. This is page readiness, not video/audio/recovery acceptance. Wait all-four exact revision then fresh positive/negative catalogue.
- Memory08018ea3 all-four SUCCESS/drained old revision verified. Post-release compound query now includes stored memo/reviewer risks and correct unknown disclosure; mixed decisions subrequest omitted two existing unexpired owner approvals. No approvals or sends. Actual profile slowdown diagnoses strict invented followUps root refusal; immutable COMPANY_ANALYSTv23 shape guidance and v24 existing native pending-approval read guidance pushed b1660610. Local52builds/45focused tests/types/static PASS; composed with production Tavus in78453e4c, combined types in progress before independent CI. Do not claim live behavioral/speed improvement.
- All existing branches/work preserved, no restart or new implementation. Active network and reusable setup remain saved. Child usage quota reached; root continues necessary work independently without changing models.

## 2026-10-13 07:31 UTC — Tavus deployed and safe preparation verified

- Production912e594c all four Railway services SUCCESS with exact SHA; old deployments drained. Fresh root config receipt verifies test mode/single canonical profile/single selected provider account/stable cipher/bridge origin/one configured replica. Live founder catalogue videoAvailable true/partner-steve/180 seconds; unadmitted investor false/zero enabled interviewers. Read-only readiness checker PASS; zero room allocation, human audiovisual/recovery/end/nonprovisional-review acceptance still pending owner readiness.
- Combined prompt candidate78453e4c passes52builds/root/q-api/webtypes; protected production PR49 CI38362910282 running. Shared integration checkpoint PR50 CI running. Runtime limits, strict schema, authority and approval boundaries unchanged.

## 2026-10-13 08:24 UTC — guidance deployed; live gate catches missing native findings

- PR49 source7da9796f exactCI38364499150 SUCCESS; production23e3971c all-four Railway SUCCESS/old deployments drained, source/merge trees equal, pushCI38366361312 SUCCESS. First full CI caught stale v22 bundle assertion, locally reproduced then corrected to exact active24 with16tests/staticPASS. Shared checkpoint PR50 fullCI38363254188 passed/merged8086ab91. Root guidance integration copy15paths exactsource49/local52builds/16tests/types/staticPASS/pusheda61d6ca0.
- Fresh before profile912e594c23.1s/first20chars4.95s/six findings/one dialogue/no refusalPASS. After23e3971c13.0s/3.06s/zero native findingsFAILED although company reference correct. Reader selected prepared-context path; one dialogue/no refusal. The conversation renderer consumes findings; v23's shape guidance/example focused specialistcompanyFindings. An actual renderer regression now fails before clarification; new immutable v25 being gated, no validator change/harness weakening/speed success claim.
- Current decisions improved: mixed query calls approvals.pending.list READ_ONLY/SUCCEEDED and reports two pending items; fresh API still returns same two unexpired IDs. Compound evidence recall completed. Private QYUb1K receipt; no approvals or outward sends. Tavus config/catalogue rechecked after newrollout: testmode/one exactprofile/key/replica/partner-steve/180s founderpositive investornegative. Lobby selector and disclosurePASS/Join not clicked, zero rooms. Paid human acceptance remains postponed by owner's reply.

## 2026-10-13 09:22 UTC — v25 release and actual investor acceptance; founder ready for pilot

- PR51 exactCI38371772202 quality/pgTAP SUCCESS, normal protected production merge592b32ff, source/merge trees identical; all four services SUCCESS/drained verified. Active v25 includes both generic native findings and specialist company findings guidance, unchanged strict schema. Full authenticated investor browser PASS with seven profile and six risk findings plus exact ranking/reference/comparison binding; receipt1Tc4Lv. No general speed/media claim.
- Latest product-first addendum saved verbatim. Founder now ready and confirmed Tensorgate sign-in; changed only CQ_TAVUS_TEST_MODE=false under standing single-account <=180second authorization. Configuration redeployment pending; rows0, no allocation. Preserve one admitted profile/key/replica, wait physical deployment drain, then human join. No broad access/spend authorization.

- 09:26:16UTC configuration-only deployment9e1aa2f0 SUCCESS, exactly one active deployment/old instance drained. Fresh positive/negative ordinary-account catalogue PASS; pilot ready link sent, Join-once instructions and human observation request pending. Read-only allocation/provider/review monitor running; no room at09:26:17UTC. No restart/deploy during a live paid room.

## 2026-10-13 09:44 UTC — human join FAILED; pilot remains unallocated

- User screenshot confirms correct Savanna investor lobby URL, same canonical admitted Tensorgate profile (verified against the actual newly created rehearsal). User says Video/PartnerSteve options were absent. Screenshot is the voice rehearsal, no AI face; human audiovisual acceptance FAILED/NOT DELIVERED. Hosted video rows0: no Tavus provider allocation or successful video pilot.
- Actual q-api logs show repeated live voice refusals reason REHEARSAL. Account GET live/available200/available=true: voice was not globally disabled. Root incompatibility: trial bootstrap issues LIVE-only credentials, while live broker prepares external-person rehearsals only, rejecting investor-organisation rehearsals; alternative paid provider fallback is forbidden by the approved trial guard. Do not bypass its 300-second durable allowance or mint replacement paid credentials.
- Fresh same-profile lobby browser replay3WZRAx shows admitted Video/PartnerSteve without Join; this does not reproduce or invalidate the user's missing controls. Exact transient browser cause remains unproven. Code observation confirms options errors silently hide selector, and Join stays available before admission finishes. Source correction makes loading/failure explicit and retryable, prevents early Join, and allows explicit video-intent URLs to fail closed rather than silently start Voice. Voice room also stops claiming LIVE after its start callback reports an error.
- Pending owned source gates, protected CI/promotion and actual user's browser retry. Video remains restricted to the existing one profile/key/replica/180seconds; no room allocated. Reuse the owned canonical rehearsal when possible, avoid extra paid allocations. Q-backed live voice support for eligible investor/company counterparts remains a required root fix; not solved by clearer errors or typed fallback.

- Owned source follow-up: Q-backed Live rehearsal audio now verifies the same owned ACTIVE canonical rehearsal, delegates dialogue to the existing rehearsal-aware Q turn handler, speaks Q's returned counterpart line exactly, and avoids duplicating canonical transcript turns. Public external-person prepared lines retain their existing mode. The 300-second durable trial guard and provider sensitivity ceiling remain unchanged; no alternative paid credentials. 125 targeted broker/trial/claim/bootstrap/lobby tests PASS, plus preceding61 UI/recovery/voice-selection tests PASS. Package builds52 cached PASS; final root/q-api/web types and static gates pending before protected CI/promotion. Not deployed or human verified.

## 2026-10-13 10:20 UTC — protected core repair integrated; final rehearsal audio scope gated locally

- Core repair PR52 sourcebcc0b743 exactCI38380132523 required quality/pgTAP SUCCESS, normal merge integration2adf2a0654d3f8be7f91d451b104c87a4d68060b. Production candidate PR53 a4eeed95 exactCI38381207915 also SUCCESS, held for the final client audio scope safeguard. Production remains592b32ff; no new deployment, Tavus allocation or human AV acceptance.
- Final integration review found the common Live audio adapter could add Q's ordinary greeting and use general navigation shortcuts during a rehearsal. Owned rehearsal starts now explicitly disable those shortcuts and speak only Q's supplied counterpart opening. Regular Q voice starts retain their existing behavior. The Q-backed dialogue and durable trial guard remain intact.
- Final root focused run180tests/eight files PASS; production checkout62 UI/recovery/selection tests PASS plus prior125 broker/trial/claim/bootstrap/lobby tests PASS. Final root and web types/lint PASS in both owned checkouts; q-api unchanged since its passed types. All4445 tracked app/package/dependency files compare byte-identical between candidates. Exact final-head protected CI and four-service rollout still required; do not promote the superseded a4eeed95 candidate.
- Read-only provider preflight selectedSteve stock face present/status completed. Private sessions refreshed with exact existing identities. User's failed rehearsal belongs to admitted canonical profile; still zero video rows. No paid room reserved, no allowance reset or alternative paid provider minted. Next: gate final role scope, promote combined candidate, verify admission and explicit video URL in authenticated browser, then coordinate the one <=180second human pilot.

## 2026-10-13 10:57 UTC — rehearsal repair deployed and explicit Video lobby browser verified

- Final production PR53 sourcef031c152 exactCI38382841674 required quality/pgTAP and GitGuardian SUCCESS, normal mergef4c2e6035cff54cbd286664fa1adae02853e6f41. Source/merge trees identicalc8e2bef33b15910de6d2d39b5ecb86545e1e5dbd. Role integration PR54 a76275d8 CI38382772779 SUCCESS/merged50b833930a6a76aaaf1569fcc7efe12bdac269f7; core PR52 also green/merged. Root fast-forwarded to integration before this factual checkpoint.
- All four Railway services SUCCESS atf4c2e603, old deployments drained. q-api d4aacb3b-a70b-4ee1-ac53-8ec16941ed36; web e87abf33-2b4b-481c-a6fe-277bb5632f91; api945d81ae-339a-4c5c-aa70-b602f68bb554; workers5ea32d80-2d96-4867-bf7e-58bb6f647c73. App-only watch paths left unchanged api/workers at592b32ff, so root explicitly deployed the exact already-gated revision through normal serviceInstanceDeploy(commitSha), no configuration bypass. PushCI38384891335 still running at this checkpoint.
- Authenticated founder browser on explicit investor lobby `?video=1` PASS: Video already checked, PartnerSteve enabled/checked, disclosure visible, Join enabled after options settle, Join not clicked. Private receipt `/tmp/cq-investor-demo-KFuIeS`. Local screenshot helper initially shadowed node:path join; corrected and rerun to completion, not a product failure or skipped assertion. Fresh ordinary founder catalogue true/Steve/180; unadmitted investor false/zero enabled.
- Fresh q-api configuration receipt10:57UTC: paid mode/testMode=false, exactly one matching canonical pilot profile and first provider account key, stable cipher/bridge origin, one configured replica and old code instances drained. Latest observed video rows0. User confirms available and received verified explicit-Video link; read-only room/provider/canonical-review monitor active. Human face/audio/interruption/reconnect/deadline/review acceptance still PENDING, no allocation by engineer. Do not deploy/restart while the one <=180second paid room is open. Confirm provider physically ended and saved review before restoring test mode/admission.
- Live voice root incompatibility corrected in source/deployment: owned active non-external rehearsals delegate to the existing Q rehearsal-aware handler; external prepared mode preserved; trial meter/claim and provider sensitivity limits unchanged. Client role scope disables ordinary Q greeting/navigation and avoids claiming connection after failure. 180 targeted tests, types/static and protected CI PASS; physical investor-rehearsal Live voice remains human acceptance, not inferred from availability or tests.

## 2026-10-13 11:18 UTC — human Tavus pilot completed; bounded finish authorized

- Production remains f4c2e603, all four services previously verified SUCCESS/drained; production push CI38384891335 SUCCESS. One human paid Tavus room allocated at10:58:35.640Z, original deadline11:01:35.640Z. Seven Q exchanges/15 canonical turns, TIME_LIMIT, provider confirmed ended, canonical FINISHED and nonprovisional review persisted. End confirmation timestamp11:01:39.328Z is3688ms after deadline; exact physical cutoff instant is not separately proven. No engineer finish POST or second paid room.
- Ordinary resume reads retained identical room/private URL/original deadline. Authenticated saved-review browser PASS/private receipt /tmp/cq-investor-demo-I0Ti3y, correct counterpart/nonprovisional review. Checker originally used heading “review”; actual product heading is “Your rehearsal with”; fixed checker and reran, no product change. Human interruption/reconnect still not explicitly confirmed. User reports vendor UI displacement, narrow emotions, perceived3–5second reply delay, no spoken closing; do not claim those acceptance gates passed.
- Paid pilot window closed after provider end/review: only CQ_TAVUS_TEST_MODE restoredtrue. Same gated code configuration deployment9b1324c8-ac86-49ca-88fe-c568c042646a SUCCESS, exactly one active instance and prior paid configuration drained at11:15Z. Live voice settings untouched.
- New standing authorization: all legitimate accounts, one-time two allocations/six minutes total per account, max180sec each including reconnect. No automatic allowance reset. See session-directives/2026-10-13-close-tavus-product-completion.md. Implement durable account/global concurrency limits before broader paid access; no new paid allocation during source work. Finish only bounded UI/coverage/automatic stock avatar/closing/measurement slice, then immediately prioritize Q speed, intelligence, real founder/investor journeys, GateQ and locked InvestIQ.

## 2026-10-13 11:42 UTC — bounded video slice locally gated, product checks resumed

- IMPLEMENTED/LOCAL TESTED, not yet DEPLOYED: own canonical investor-company video admitted; all three supported kinds reuse existing rehearsal ownership/entitlement; Q selects enabled stock presentation from authorized persona style, no extra model/personality; original Q stage canvas/footer retained around provider iframe (vendor interior remains). New sparrow-2 turn detector, next-Q-turn wrap-up cue near original deadline, no unsolicited closing support through current iframe/REST path and limitation disclosed. Client drops iframe at deadline even if review save pending; bridge bounds in-flight Q work and suppresses late speech. Same-room recovery/immutable deadline/confirmed-close-before-review retained.
- Server allowance immutable migration20261222185000: two lifetime allocations per canonical profile, across tenants (pilot counts), failed starts count conservatively; one open room/account, two open provider rooms globally, advisory transaction lock across instances; no auto renewal; strict180second reservation constraint. RLS/grants unchanged, no new table or key rotation. Broader funding flag defaultsfalse until protected release/migration. Quota failures preserve same canonical voice fallback with clear reason. Tests916 new10pgTAP assertions still CI required; old914 fixture now179sec to avoid separately evaluated clock_timestamp microsecond overflow under new exact180 bound.
- Local package builds52PASS; focused rehearsal engine53, video50, lobby7, stage5, GateQ error-state3 testsPASS (118 distinct cases). Root final typesPASS; q-api typesPASS; web typesPASS; changed static/format PASS. Final protected quality+pgTAP and exact-head promotion still required. Owned production checkout fast-forwarded to f4c2e603 and same source patch applied, original production directive files preserved; its package build using shared valid cache in progress.
- Browser saved human reviewPASS/nonprovisional/seven exchanges. Existing founder+investor GateQ/Work/docs/relationships surfaces all200/bound/content/no visible errors, not full flows. GateQ unknown-vs-absent source correction and safe parallel settings reads add3regression testsPASS. Main speed/Graph/complete founder-investor/GateQ/locked InvestIQ work remains priority immediately after this bounded release. Model-stage sample p50/p95 recorded in PERFORMANCE-BASELINE, no valid first-audio quantiles yet.

## 2026-10-13 13:40 UTC — bounded slice deployed; allocation checkpoint closes wider-funding gate

- DEPLOYED: PR55 f0a89007 exactCI38393620721 SUCCESS/normal integration merge51a09275; PR56 e021d3ad exactCI38393622180 SUCCESS/normal production merge0a7e5f1abc61b9eea9bd9c994939ee026f381926. Source/DB4798files byte-identical. Production pushCI38397302675 SUCCESS. All four Railway services0a7e5f1a SUCCESS/drained: workersa3dd0e09-5ff8-4464-a4a8-db144ff0cb8d; api5072b12f-326b-4ec7-8221-599b59fbfd4b; q-apia955d3b6-4dd7-4721-b209-c0b4e1339cc8; web1f6f9b4b-e822-4e52-a168-ba3bea9d868a.
- Hosted allowance migration20261222185000 applied through approved HTTPS runner after exact quality/pgTAP gates; hosted206/local206 then no pending. Two allocations/account/no renewal, one open/account/two globally, strict180sec reservation. Paid window remains CLOSED/test mode; wider flag not enabled. No second paid room. No Live voice setting changed. Bounded UI/automatic stock selection/company coverage/next-reply closing are source/deployed, not broader human AV acceptance.
- Final CODE OBSERVED spending gap: uncertain remote create could release local slot before remote allocation resolved. Owned source follow-up persists selected account/PAL before paid create, bounds same-account PAL-specific recovery, retains unresolved financial/concurrency reservation independently of canonical voice fallback, never starts another room for recovery. Known live sessions retain confirmed close before final review. New immutable migration20261222190000 adds checkpoint columns/guard; not applied. New8pgTAP cases still CI required. 67 focused adapter/rehearsal testsPASS, root/q-api types and changed lint/formatPASS; packages unchanged from validated52build. Initial four regression failures exposed duplicate free-PAL cleanup and premature collapse of known allocations; root behavior corrected, assertions retained, final67PASS.
- Root and existing product checkout fast-forwarded to integration51a09275/production0a7e5f1a, preserving all prior source/helpers. Existing product branch now owns GateQ contact/interview/dossier work. New contact service source requires name/company/role/email and verified identity/email match without creating membership; not wired/deployed/accepted yet. Full new GateQ directive preserved verbatim in session-directives. No longer GateQ paid usage authorized by rehearsal allowance; start complete text flow/dossier first.

## 2026-10-13 15:10 UTC — Claude takeover: checkpoint release deployed; Q speed slice 1 in CI

- DEPLOYED: #57 and #58 were reconciled first. Their six code/migration files are byte-identical, both had green CI on their heads, and neither base had moved. #57 merged to integration (43c25e7f). Migration `20261222190000` passed review (additive columns, existing rows satisfy the check, the allowance guard is strictly tighter) and was applied through the HTTPS runner: hosted 207, none missing, columns verified. #58 then merged to production (cfc694b3). Railway q-api SUCCESS at cfc694b3; web/api/workers unchanged at 0a7e5f1a. No paid Tavus room was opened.
- RECOVERY: `apps/api/src/composition/gateq-contact.ts` is in no commit on any branch, and no `CLAUDE-NEXT-RUN.md` exists anywhere. Codex's workspace is not reachable from this container. Status: **LOCAL-ONLY/UNRECOVERED**; rebuild it only when GateQ resumes.
- Branch `claude/capital-q-completion-mhzsiq` now records its superseded tip 1f05df4c via an ours-merge. Its tree equals production; the #39/#40 content reached production through Codex's later merges.
- BASELINE (production cfc694b3, fictional investor savanna-seed, one browser journey; first 20 rendered characters / settled):
  - top three 3.5/4.0 s, three cards;
  - selected profile 6.0/25.0 s, five findings; one call 21.5 s, 38,227 input / 0 cached / 2,104 output tokens;
  - risks 15.1/29.8 s, **0 findings → journey FAILED**. The turn reader stalled about 6 s (2.5 s timeout, then a refusal over a tool's fields written at the root). Then came two tool rounds (2.3 + 2.9 s) and a 15.8 s answer that put all nine points in `companyFindings`, which no conversation surface renders.
- IN CI: PR #59 (`claude/q-speed-1`, model-gateway only):
  - the analyst answer and the turn reader drop unknown root keys (counted, never named) instead of refusing the reading;
  - conversation findings fall back to the specialist channel at the weakest honest evidence reading;
  - a trailing conversation note asks for `findings` only.
    Local gates PASS. Not yet deployed or live-measured.
- NEXT: deploy #59 and re-run the same journey. Then:
  - a stable tool set per task (96 tools ≈ 20k prefix tokens, and the set changes per turn);
  - card-first emission on the fast paths;
  - preloading the canvas when a run is followed.

## 2026-10-13 17:00 UTC — Q speed sprint CLOSED (Claude); next priority GateQ

- **DEPLOYED and live-verified** (production `5ce3d76b`; q-api/api/workers at `c2f08536`, server code identical; integration `ea3f71a0` has the same `packages`/`apps`/`supabase` code; hosted migrations: none pending):
  - #57/#58 video allocation checkpoint and migration `20261222190000`.
  - #59/#61 model-gateway:
    - unknown root keys are dropped, not refused (analyst answer and turn reader);
    - conversation findings fall back to the specialist channel;
    - a trailing findings note keeps output short.
  - #60/#63 web: card code and contracts load when a run starts.
  - #62/#63 web: a SIDE_BY_SIDE comparison renders as one table even when the cards' measures differ; a missing measure shows "Not recorded".
- **Full authenticated investor journey PASS** on 5ce3d76b (receipt `/tmp/cq-investor-demo-HZt53D`, private). See PERFORMANCE-BASELINE.md.
- **Tavus:** read-only check returned `videoAvailable:false`, so the paid window stays closed. No paid room was opened.
- **LOCAL-ONLY/UNRECOVERED:** `apps/api/src/composition/gateq-contact.ts` (Codex workspace unreachable; no commit on any branch). Rebuild it with GateQ.
- **MEASURED FOLLOW-UPS (not started; do opportunistically or when they block a product journey):**
  1. **Tool overhead.** Own-records questions offer 96 tools (about 20–25k prompt tokens). THEIR_OWN_RECORDS opens 5 areas (`tool-focus.ts`), and the set changes between turns, which breaks cache reuse. Candidate fix: a fixed core set per task plus `use_capability`, and a cache-friendly tool order.
  2. **Slow comparison generation.** One measurement each run: 7.9/27.2 s, then 14.2/30.8 s (one tool round plus a ~21 s answer of about 2,280 output tokens). Output length is the main cost; stream or shorten it without losing findings.
  3. **Caching.** A conversation's first analyst call is uncached (0/38k). Later turns cache 26–39k. A stable tool set (item 1) is the prerequisite.
  4. **Turn reader.** The first attempt sometimes goes to Gemini and is aborted at 2.5 s (seen once, about 6 s lost before the answer started). Watch for it.
  5. **First-audio latency.** Not measured this sprint (no provider-verified browser first-audio stamp). Measure within GPT-Live/duplex with no new paid usage.
- **NEXT PRIORITY (founder 2026-10-13):** GateQ complete adaptive interview, secure evidence collection and investor-facing dossier; see `session-directives/2026-10-13-gateq-adaptive-interview-and-inbox.txt`. Then the full voice/Tavus experience, then Q Pitch.

## 2026-10-13 21:40 UTC — GateQ text journey integrated; release in CI (Claude, integration owner)

- **MERGED to `build/int-rc`:**
  - #66 backend (f375202e):
    - append-only turns and contacts;
    - the six-digit code verifier (timing-safe, application-salted);
    - account-confirmed contact;
    - coverage;
    - submit v2 plus `GateqDossierV1`, written under one application lock.
  - #68 web (9612b04e): the contact, interview and review steps, plus the inbox dossier view.
  - #69 (47d87665): `POST /v1/gateq/apply/interview/open`, so Q asks the first question of a form-started interview.
    - It is idempotent: an existing transcript is returned with no model call.
    - The opening is stored once under client turn id `opening`.
- **Migration** `20261223090000` was already APPLIED (hosted 208, none missing).
- **RELEASE PR #70** (`claude/gateq-release` → `recovery/2026-09-12`) is in CI.
  - Its tree equals int-rc 47d87665, plus two production-only files (a takeover transcript and `workforce-acceptance.mjs`).
  - It is NOT deployed until #70 merges and Railway reports SUCCESS.
- **#67 Q Pitch foundations:** the IMPLEMENTATION_STATUS add/add conflict was resolved to the branch side (c36864d9); CI is running. It is package-only and not in the release.
- **LIVE ACCEPTANCE (not yet run):** `scripts/handoff/live/gateq-acceptance.mjs` covers:
  - fictional founder → fictional investor gateway;
  - account contact → answers → open → 3 timed turns (plus a dedup retry) → coverage → submit (plus a dedup retry);
  - inbox holds exactly one item with dossier and transcript;
  - a second fictional investor gets a 404.
  - Needs `CQ_SB_URL` and `CQ_SB_PUBLISHABLE` (public sign-in config), `CQ_SEED_ACCOUNT_PASSWORD` and `NODE_USE_ENV_PROXY=1`.
- **BLOCKERS:**
  - This session's `SUPABASE_ACCESS_TOKEN` is rejected (401 "Invalid access token"), so no hosted SQL reads or migrations are possible.
  - The public Supabase URL and publishable key are not in this environment.
- **OPEN GATEQ GAPS:**
  - guest document uploads (ADR 0067, required for full acceptance);
  - the nonbinding Q synthesis record (dossier `synthesis` is null);
  - quick answers ("I don't know" / "I'd rather not say") are sent as text;
  - the guest token lives in memory only;
  - `GATEQ_CONTACT_REQUIRED_FROM` is unset until live acceptance passes.

## GateQ shared contact limits and evidence labels — 2026-10-14

- IMPLEMENTED / LOCAL TESTED: transactional server-owned contact issue/verify budgets across application, intake session and keyed destination; resend preserves attempts within the hourly window. Parallel wrong-code attempts stop at five. New application interviews require confirmed contact before any paid model call; resume reuses the saved Q opening. Existing confirmed contacts remain usable.
- Q cannot promote a new applicant claim to document-supported without an existing authorized document-supported fact. Coverage now returns the owner-authorized contact details for review recovery, never verifier fields.
- All52 package builds and102 GateQ tests PASS. Changed-source lint produced no diagnostics; root combined type gate pending. New immutable migration20261223110000 and seven pgTAP assertions plus schema inventory guards are implemented but not CI tested or hosted. Existing Brevo sender configuration checked; dedicated API-only verifier secret still unbound. Not deployed or browser accepted.
- Founder flow and immutable investor dossier UI are pushed on the isolated frontend branch; integrating next. Selected application comparison is in progress there. Guest Evidence integration, immutable source versions, investor Q source access and follow-ups remain incomplete; see GATEQ-V1-CAPABILITIES.md. Q Pitch untouched.

## GateQ reconciliation and release preparation — 2026-10-14

- Integration advanced to f49e8c84 and production to20cb347e while the environment was paused. Railway API metadata now confirms20cb347e/SUCCESS; this is the previously released text journey, not the current repair. Normal merge reconciliation in progress, preserving contact-first form, authoritative Q opening, dossier fact/turn lineage and latency instrumentation. Q Pitch incoming ancestry is preserved without edits or ownership changes.
- LOCAL TESTED:122 tests/10files PASS after reconciling stricter contact and submission behavior. Concurrent openings now use the same durable claim/checkpoint/finalization path as answers, with no invented applicant utterance. Frozen investor Q summaries now include actual interview findings, source references and evidence labels rather than only the old form. Findings context is bounded and omissions disclosed; no extra model call or document-reading claim.
- Dedicated GATEQ_CONTACT_CODE_SECRET generated privately and bound to API only with skipDeploys:true. Readback confirms present; existing Brevo HTTPS sender configured. No secret value in Git/logs, no deployment triggered. Default contact-required boundary remains code-owned, not disabled by missing configuration.
- PR72 opened against build/int-rc; conflicts with newer shared GateQ work are being reconciled before protected CI. Guest uploads/exact document-version disclosure/investor source access and follow-ups remain incomplete. New migrations231000/231100 not CI tested/applied. Latest local frontend53tests passed before reconciliation; repeat combined gates required after source merge. No new live acceptance claimed.

## GateQ exact-head CI correction — 2026-10-14

- Reconciled source checkpoint336cf8c4 pushed in PR72. Local53 package builds PASS;122 domain tests PASS. Combined UI suite67tests ran:65PASS and2 legacy/display mismatches, then corrected actual legacy transcript display and test labels; affected inbox + intake rerun42tests PASS. Founder contact-first/recovery, comparison and dossier source assertions remain intact.
- Protected CI run38504152785 on336cf8c4: build and format/lint PASS; GitGuardian PASS. Database failed solely the strict inventory array's alphabetical order; all new claim/contact pgTAP suites passed. Typecheck failed a duplicate applications.lock property introduced by automatic fixture merge. Both corrected without weakening gates; fresh exact-head CI required. Current local root/API/web gates still completing. No hosted migration or new deployment.

## 2026-10-14 — resumed latest GitHub work

Preserved PR74 and normally merged its exact-green head into integration96d26b95. Recovered supersession concept from stale uncommitted backend work and implemented a narrow current-source retire-before-insert repair; no self-FK workaround. Actual PostgreSQL tests pending. Independently completed existing Relationship Hub design in PR75, preserving researched prototype; four playable synthetic walkthroughs and76 screenshots. Production remains10c81bda across four SUCCESS Railway services.

## October14 PostgreSQL proof checkpoint

ActualPG17.11 pgTAP20PASS and root independentlyrerun compiledrepository retry/MVCC/submissionlock/rollback proofPASS.53packagebuilds/root+API+webtypes/182GateQtests/67APItestsPASS. FullcanonicalpgTAP protectedCI38519705651 PASS on08821767; remainingstatic/tests pending then finalhead mustrepeatincluding newlywired concurrencydriver. Hostedpreflight0invalidlineage. AllfourstaleGateQlanes preservedon explicitlyUNVERIFIED/SUPERSEDED WIPbranches; doNOTapplyoldmigrations. No migration/deployment yet.

## 2026-10-14 06:32 UTC — GateQ merged and migration applied

PR76 source9c6c2607 passed protectedCI38520775540 including fullpgTAP and actual compiled-repository concurrency proof, normally merged f584f0bb. Reviewed241000 migration applied to hosted DB;211 recorded/nonepending; constraints read back correctly. Release77 exact75deba0d CI38521203727 still waits test/quality; deployment not claimed. Actual authorized test founder correction returned500; rollback preserved five original facts. Design75 original formatter failure fixed at1d49922a; a11y/video repeated PASS, latestfullCI pending. All prior unfinished GateQ work protected on explicit WIP branches. Next release gate then actual live second-answer verification.

## 2026-10-14 06:50 UTC — real correction verified; separate opening fix

PR77 exactCI38521203727 fully passed, normally merged23a65ce3 and allfourservicesSUCCESS. Same live form correction now succeeds; real first interview answer3.971s, second existing-country correction3.783s, completed retry646ms deduplicated, exactly2PERSONturns. First cold opening separatelyfailed23514/sessioncache7-characterkeyafterQtranscriptcommit; recovered byreopen. Narrow repair preservesdurablehistoricalkey and usesvalidlegacyfallback,121targetedtests/22realpgTAP PASS. ProtectedCI/release/coldfreshacceptance remain. Design75 nowaac14fd0 with real scopedlint/a11y/playback proof, fullCIpending.

## October 14, 07:35 UTC — verified GateQ release and independent Q follow-up repair

PR78/79 exact protected CI38524475537/38524638454 PASS; production62bd144a all four services SUCCESS. Fresh cold-opening3.558s, retry299ms; two real country corrections3.160/3.817s; completed retry589ms, exactly2 PERSON/3 Q turns. Fact repair remains strict, migration211 recorded, PostgreSQL22 assertions plus compiled concurrent repository proof PASS. Design75/aac14fd0 exactCI38523459354 PASS, review-only.

Existing investor browser rehearsal actually failed follow-up reference binding; selected company saved under DISCOVER, finding subjects empty. Independent patch8412bef3/5be2e476 preserves authorized profile checks and existing wide-read COMPANY attribution;62 targeted tests PASS, protected CI/release/live rerun pending. Navigation route race is not yet explained. Per-run known proxy-CA SPKI helper added after automatic review rejected persistent NSS import; no persistent trust expansion. Private records/logs/credentials remain outside Git. Latest STATE supplies exact release IDs, measurements, pending branches and reproduction.

## October14 takeover — recovered approved Hub and GateQ qualification lanes

Verified allfourRailway37b5414e SUCCESS. Recovered81/83 exactgreen sourceheads; reconciledHub to f4364d70,145 affectedtests PASS. GateQ83 normally merged05840d2a; release84/04fe9bee independentprotectedCI38552751739 pending. HubCI38552582766 pendingtest. Nativeinvestor desktop/mobile + actualfounder desktopoverview/tabs/Work/back verified againstrealAPI localweb; mobile/typedQ notyetcomplete. Wrongfounderfixture corrected byactualmembershipread, notroleguess. New boundedbrowserdriver preservesprivatefixtures/receipts and usesnative controls. Consolidatedownerhandoff stored under existingdocs/specs; functionalapproval acknowledged, prototypeCSS remainsunapproved. Exactconfirmedresearchrun is aviationcompetitor request; publictools succeeded, followuplosttarget. SeparateGENERAL scopingrepair72cfcc02 pushed/localtested, continuityrepairactive; nofalseproductinventory diagnosis.

## October14 — Q journey released; GateQ semantic defect found; functional Hub active

PR80/82 exact protected runs38531702123/38534322301 PASS; production37b5414e allfourSUCCESS/drained. Real investor top-three cards, selected-profile findings, risks follow-up attribution and exact two-company UI comparison PASS; old navigation bounce not reproduced, not root-cause-closed. Slow22–26second deep completions remain, no p95/voice claim. Native GateQ contact/form pass andQ/PERSON/Q persist, but stageCODE becameTEXT during interview and blocked Submit despite correct displayedseed. New typed-shape write guard and immutable promptv2 pushed7d1e57a4;144tests/35builds pass, exactCI/release/browser pending. HubPR81 final7919 repairs missing generated controls; functional owner approval preserved as original directives, prototype75 remains separate. Guest recoveryb35813de fully locally tested88tests but disclosure/Q/investor/retention missing; no migration/deploy. Preserve original facts/WIP and Q Pitch.

## October 14 — deployed acceptance and full GateQ / Hub continuation

- **Fresh production verified:** `71c5d4a58c314eca7981c08265b2e29015bc2b7b`; protected CI38556079265 SUCCESS. All four Railway services SUCCESS on this revision; previous revisions drained. GateQ canonical qualification-shape repair (PR83/84) and Hub H1 (PR81/85) are released. Historical checkpoints below are preserved, not current release authority.
- **Hub H1 LIVE VERIFIED:** authenticated fictional investor and founder, desktop1440×960 and mobile390×844, actual production UI. Role-aware headings/GateQ controls, Relationships/Overview tabs, Work return, no horizontal overflow PASS. Desktop typed Q generated successful navigation receipts to the existing overview; final-words-to-push62/7ms, settled heading5529/3912ms (single samples, not p50/p95). No voice certification, full CRM claim or Tavus room. Private browser evidence stays outside Git.
- **GateQ remains immediate priority:** native confirmed-account founder form → contextual Q interview → reload recovery → explicit reviewed Submit → exact-reference investor brief and expanded frozen three-turn transcript PASS on production71c. Separate existing fictional investor received404 for both foreign gateway and exact submitted dossier. All recorded facts remain applicant claims/self-reported; zero attached documents. No guest email OTP, uploaded documents, investor Q or p50/p95 certification claimed. Prior pre-repair session/history preserved; no historical fact rewrite or seed bypass. Guest Evidence is not released or evidence-complete.
- **Parallel ownership:** root owns native GateQ acceptance, intake/Q/disclosure/investor composition and integration. `hub_foundation` owns bounded H2 server-authorized list/filter/cursor/export, scoped personal saved views/columns, existing table/board and Q controls. `guest_evidence_recovery` owns actual signed-provider expiry/fencing, canonical Evidence storage/contracts/tests and draft migrations only. No duplicate CRM or Q engine; Q Pitch untouched.
- **Preservation:** unrelated older contact source/tests committed and pushed as `codex/wip-product-contact-preserved-oct14` at5049a718; not a merge target. No recoverable H2 branch or dirty Hub work found; continuing H2 from merged H1. PR86/87/88 preserved; research secondary.

## October14, 17:23 WAT — lossless recovery checkpoint

Refreshedproduction71c5allfourRailwaySUCCESS andintegration1b72e44d/PR89exactCI38572329768PASS. Preservedoperatorreportedproductiontextsubmission/dossier/transcript/404andH1browserproof; didnotrepeatpaidturns. Rootcreateddescriptionrelease90/fb882ffa, independentCI38596902328pending. NointerruptedINVQdirtyrepairfoundacrossallaccessibleworktrees; existingUIalreadyfocusesGATEQ_APPLICATION, backendreading/600-charoutputboundaryremainspriority. Capturednewownercontinuationwithoutarchitectureoverride. Preserved18-filecloudviewWIPb4a2a68e (53buildsPASS,50/52testsPASS,2undefinedfixturetestfailures+typesFAIL;pgTAP/CI/unreleased241100notapplied) and9-fileproductinventoryWIPaed12b0c (untested/unreleased). CanonicalnewH2pipeline2d9dfa1eandguestexpiry553316c5fetched; competingH2growthstopped, reconcileexistingbranch. Allimportantcodepushed, privatesessions/artifactsexcluded. Source87browserdriverretained; STATEtophasexactdeployIDs,CI,commands,nexttasksandlimitations.

## 14 October 2026, 17:49 WAT — updated release and protected claim-capture work

Handoff91 exactCI38597949683PASS merged80f5cd25. Description90 exactCI38596902328PASS promoted72d626cd; recordedfourRailwaytargetsbuilding/queued, nofalsebrowsercompletion. Claimcapture92/3fe079b0 clean/pushed: baselinepromptRED1/23, immutablev3,149tests/11files+changedlint/format/packagebuild/typesPASS; initialrootmissingdist/testreferencefailure followedbyprerequisiterebuild/recheckpending. NoCI/deploy/live/providerclaim. RootidentifiedINVQmanifest-factlist-onlyread and600-charsaysboundary, notyetfixed. ReclaimedonlygeneratedlocalNextcache514MB afterENOSPC/zerotestattempt; no source/privateproof/credentialsremoved. CanonicalH2/guestWIPs pluscloudview/productinventorycheckpoints recoverableonremote.

## October14, 17:55 WAT — latest release and claim-capture continuity

Direct Railway read confirmed all four services SUCCESS on72d626cdebbb2a177734db0a4125bd7b81cd4e9b following normally gated description PR90 (CI38596902328 PASS). No fresh browser description certification. Claim capture source08cacfd4861e8212b7a06f2f12e66c08cec4a76f is clean/pushed in PR92:53 builds, root/API/package types,149 suite tests and40 focused tests, lint/format PASS. Exact CI38601112916 still running for quality at16:54UTC; database/build/types PASS. No providers, migration or live model-adherence proof. Investor-Q remains traced but unimplemented; STATE records exact paths, boundaries and negative acceptance cases. PR93 updates shared handoff; older timestamped assertions remain historical. Source worktree audit is repeated before push; generated design node_modules and private artifacts remain excluded.

## 14 October 2026, 22:33 WAT — H2 protected release and real founder acceptance

PR99 exactefd2 protectedCI38617987342 allPASS; normalproductionmerge48c6. Web/API/workersSUCCESS, q-apibuilding. Actualfounderdesktop table/board/search/sort/filter/pagination/persistentselection/savedviewreload/selected+filterednativeCSV/recordreturn/overflow/securitynegatives PASS. Otherdevices/roles/Q stillpending. Nativeoption/Next hiddenstreamed-copy harness issues recorded and corrected without changingproductassertions. Priorproduction dcb2 failure is media requestId UUID4018 falsepositive;39focusedtestsPASS narrowfix. PR101 preserves driver/testrepair. OriginaldirtyQ/H2safeWIPs pushed ef515bc6/2fc703cc; no failing98/97 merged, noDDL/providerroom/outwardactions.

## 15 October 2026, 07:10 WAT — Claude four-lane round (releases A–C)

- Claude led as integration lead, with lanes G (GateQ and video), C (CRM), P (Q Pitch), S (speed) and M (InvestIQ).
- Released #107/#109, #108/#110 and #111/#112. All four services are on `242460c1`. Seven migrations were applied after pgTAP passed in CI.
- Superseded PRs #97, #98 and #100 are closed. #86, #104 and #106 merged by inclusion. #88 is superseded by #86 plus the pronoun rule.
- Paid spend this round, as estimated by the gateway (not vendor billing):
  - OpenAI about $0.46: lane S $0.41, lane G about $0.05;
  - Tavus $0.
- Next: batch D (#113), the paid Tavus test after 09:00 WAT, the dossier-Q re-acceptance, the Q Pitch pilot re-run, CRM screenshots and walkthroughs, and the S3 after-deploy measures.

## 15 October 2026, 11:20 WAT — releases E–H; batch I merged

Releases:

- E (#116)
- F (#118): Home loads in 0.6–1.4 s.
- G (#121): CRM redesign, the Discover rule that shows only companies with a pitch video, and the fictional-account presence guard.
- H (#124): founder onboarding v4+ fix and the video room fixes.

Batch I (#123: video allowance, Daily guard, Qatar research, Gulf taxonomy) is merged to `build/int-rc` and has 4 migrations pending. They will be applied, and the release made, after lane G's paid acceptance.

Paid usage:

- Tavus key#1 (disposable) ran out after 463.5 s: 13 pitch videos, plus two GateQ tests that ran on it by mistake before the Builder key was set.
- Q Pitch has spent about $0.15 of OpenAI and lane S about $0.46.

Lanes:

- G: video acceptance, all-accounts eligibility, Tavus in Google Meet.
- V: pitch videos.
- D: bulk seed (20 + 100 so far) and enrichment.
- C: CRM deep research and rebuild, founder documents access.
- S: speed, precision and memory.
- A: artifacts reliability.
- P: Q Pitch, all scenes certified except the mic test for Q-to-Q.

## 2026-10-15 — Claude Code (Opus 5.5) — lane A, Q artifacts reliability

- **Workspace:** `/home/user/q-a` (worktree). Branches from `origin/build/int-rc`:
  - `claude/a-artifacts-oct15`: web, the stage rule and one controller.
  - `claude/a-claims-oct15`: server, grounded artifact claims and the company map.
  - `claude/a-rendered-oct15`: both of the above, plus the `drawn` manifest field.
- **Status:** IMPLEMENTED + LOCAL TESTED (targeted vitest, web `tsc`, eslint/prettier on changed files). NOT merged, NOT deployed, NOT live-verified after the fix.
- **Audit:** `docs/ai-handoff/ARTIFACTS-AUDIT-2026-10-15.md` covers the inventory, failures F-1 to F-8 and the fixes.
- **Merge note:** `claude/a-rendered-oct15` adds an optional field to the strict `QPageManifestSchema`. Deploy q-api/api with or before web.
- **Next action:** merge `claude/a-rendered-oct15` into `build/int-rc`. Run CI, deploy, then re-run the live checks in the audit:
  - top three, then "what should I ask them first?" keeps the cards;
  - "show me on a map where they are based" draws a company map.

## 2026-10-16 — Claude Code (Opus 5.5) — lane lang, any language

- **Workspace:** `/home/user/q-lang` (worktree), branch `claude/lang-oct16` from `origin/build/int-rc` (int-rc merged in at c5333a9c).
- **What:** language is a setting, any language, switchable between any two. There is no per-language code: names, direction and dates come from Intl, and screens in a language without a hand catalogue are machine-translated once through the Model Gateway (new `UI_TRANSLATION` class), cached in `q_runtime.ui_translations` and shared. Arabic's hand catalogue still wins. Voice and video choose provider configuration from one documented capability table and fall back honestly. Full detail and sources: `docs/ai-handoff/LANGUAGES-2026-10-16.md`.
- **Status:** IMPLEMENTED + LOCAL TESTED (targeted vitest, root `tsc` clean, eslint/prettier on changed files). NOT merged, NOT CI-verified, NOT deployed, NOT live-verified. No live model, Tavus, Deepgram or ElevenLabs calls were made.
- **Migration:** `20261228150500_ui_translations.sql` with pgTAP `974`; `320`, `590` and `130_schema_guard` were updated. **Deploy the code first, then apply the migration:** an older catalog loader rejects an unknown task-class policy, and this branch's loader skips such policies.
- **Config:** `CQ_UI_TRANSLATION_DAILY_CAP_USD` (default 2).
- **Next action:**
  1. Merge into `build/int-rc` and run CI.
  2. Deploy, then apply the migration.
  3. Live check: choose French in Settings and watch `/v1/q/ui-text/fr` fill. Expect about USD 0.07, all of it in `ai_ops.model_usage` with task class `UI_TRANSLATION`.
  4. Switch fr → ar → es on Home.
  5. Choose Swahili, then open voice. Expect the 422 "type instead" message.

## 2026-10-16 — Claude lead (long session)

Fifteen releases (T through AI) went live; see STATE.md for the table. Owner directions recorded: any-language setting (generic, machine-translated, no per-language code); scores always present on every company from investor-visible material (ADR 0075); onboarding must save every stated fact without format demands ("Other" keeps their words); Overview follows the owner's 14-section template with a Diligence tab; Q Pitch v6 direction (see ACTIVE-TASKS). Demo-only deck confirmations were applied to 433 fictional companies (receipt in the lead's scratchpad, seed_reason demo-confirmation-2026-10-16). Next session: continue items 1–3 in ACTIVE-TASKS.

## 2026-10-17 — Claude lead (overnight session)

Releases AK to AR were each CI-green, released to `recovery/2026-09-12` and Railway-verified. Details are in `STATE.md` under 17 October.

- **Q Pitch v6:** certified live, both tracks started by natural-language triggers. Six trigger and lighting defects were found on production and fixed: `9863aff6`, `75499404`, `65609b9c`, `c9abf3b2`, `e85f5600`, `79492cfc`.
- **Onboarding:** saves every stated fact in English, with p50 3.2 s. Investor batch saves were cut from 4.46 s to about 3.3 s, the stage and cheque answers became one mandate update, and the 422 was removed.
- **Local Supabase:** started in `/home/user/q-ob1` (docker plus `scripts/recovery/local-stack.sh start db`, then `supabase migration up --local`). It caught a stale integration test before release.
- **Owner instructions:**
  - pause language work ("as long as english is good");
  - stop asking for permission. The user settings allow list was widened; cloud session mode itself can't be changed from chat.
- **Next:** see `ACTIVE-TASKS.md` under 17 October.

## 2026-10-17 midday — Claude lead, Q conversation fixes

The owner reported five problems live:

- wrong cards;
- no conversational memory;
- slow or failed tab opens;
- unreliable moves between pages that aren't Home;
- robotic Q Pitch narration, deferred.

Release AT (`9a25c149`) shipped the cards, memory and move fixes, and they were live-verified. Batch AU (PR #200) adds three more:

- fetched tool results stored per conversation (migration `20261228190000`);
- turn reader v55 page controls;
- the dialog-state fix.

Open items and every SHA: `docs/ai-handoff/Q-CONVERSATION-FIXES-2026-10-17.md`.

## 17 October 2026, 22:29 UTC — PR217 release repair checkpoint

Recovered latest PR21717ea9a33, preserved older overlapping WIP to pushed branches. Fixed locale gate and canonical structured evidence projection/mapping; added UUID-safe current-source authorization and separately authorized history. Targeted engine/repository and focused nativePG checks passed; full new protected CI and actual hosted461 audit remain pending. Production allfourSUCCESSa70e66a8; latest migration28190000; no Unicorn migration/grant/deployment performed.43existing-org plan reconstructed without widening signup/usage rules. Exact commits, migration/test limits and next gates recorded in workstreams/UNICORN-QFILES-OCT17.md. Continue this existing PR; do not merge preserved alternate foundations wholesale.

## 18 October,05:45WAT — Unicorn release continuation

Recovered narrativeWIP, verified42scoring tests, preserved current8693integration and fourproductionSUCCESS c36b99bb. Prior21727c7protectedCI39075445136 PASS; new sourcehead requires freshCI.461frozenaudit now recognizes342companies with partialevidence (baseline1), but0overall scores; maxcoverage33.5% belowunchanged60%. No migrations/grants/deployments performed. See workstreams/UNICORN-QFILES-OCT17.md latest checkpoint. Continue protected release and real unscored/gaps acceptance; never certify a numeric score without evidence.

### 18 October,05:56WAT — Integration recorded; production HOLD

PR217 integratedacba6869895001c0cada2817a574f5fa6159beb5 prematurely when normalghauto-merge immediately merged with two source checks pending. Production promotion HELD. Source485CI39098259746 database/build/types PASS, tests/lint pending; exactintegrationCI39098720633; draftrelease227/CI39098756517, candidateacba. Do not auto-merge227; explicitly verify allcompletedprotectedgates, then migrations, then normalmerge. Divergent recoveryCIbranch preserved; alternate allowedbuild/rec-unicorn-oct18 triggers exactintegrationCI withoutforce.

FreshactiveRailway: web914ae664a21c53acf4af8ed63abc88d672f72489, API/q-api/workersc36b99bb57a31c6946eef85bac0a11122132fae3 (their914entriesSKIPPED). Migration28190000 latest, bothUnicornversionsUNAPPLIED;43grantsunapplied. Actualinvestorbrowserbaseline200/twoexisting scores7.615s, noUnicornyet. CAtrustverifiedprocess-localpin; no blankTLSignore. Fixedoperatortest-onlywrongprofilepath in c8ee0269e aftersource217merged; sourcebranchpushed, candidateunchanged. Usecanonical `/company/:id`, founder `/gateq?tab=applications`. ExistingprivatefixturesbindactualsubmittedfounderKathryn; no newaccounts/emails. Allfourlocalapp/roottypes,119targetedtests and53buildsPASS. Numericpositiveproductioncase remains unavailable: all461insufficient,342partialcoverage,max33.5%. Continue release gates and truthful realbrowseracceptance; nevermarkcompleteatmerge.

### 18October06:17WAT — Protectedpromotion and migrations complete; rollout pending

Allprotectedsource39098259746/integration39098720633/candidate39098756517 PASS. PR227 normalmergedproductioncfd51ef60191e560a4726fa08695712fa62972f9; treeidenticaltocandidateacba. ProductionCI39100042323 running. Migrations20261228200000+20261228201500 applied throughreviewedHTTPSsequencer,248hosted/none missing. AllfournewRailwaycfdrollouts BUILDING/QUEUED, notyetactivecertified. Priorweb914/backendc36 remainrollbackbaseline; keepadditiveschema/history.43existing-org grants notyetapplied. Next: allfourSUCCESS, feature-onlygrants, boundedworkerfirstsweep500/250ms after2minstartupdelay, actualcountsandrealbrowser/Q/Discover/GateQ/securityacceptance. New226integrationwork610915 ispreservedbutnotpartofrelease. Privateoperatorfixtures/helpers undercq-secrets are notGitartifacts. Correctedharness source c8ee0269e usescanonical/companyroute; positive-scorecaseunavailable, unscored-onlymode explicitlycannotcertify numeric/rankedsortpath.

### 18October06:24WAT — External229overlap; realAPIbuildrepair

PR229/4ef8daeccbb6f6874cd52f8f2743b6fe7d457ac4 superseded227rollout andcontainscfdunchangedUnicorn plus226/228. APIbuildf1f5062d FAILEDwithTS2300 duplicateActorContextimports(main.ts2/241);229CI39100138762build/typesFAIL, oldcfdpushCIcanceled,new39100142562pending. Runtimefix0aca7b1470487c41839dc2e4d13dfb6d45d23224 removesoneleadingtypeimport, retainsallGateQ/onboarding/Unicornbehavior. Sourcebranchmergedlatest4e131int;53package rebuild+APIchecks running. Coordinationposted229,rootownsmain.tsrepair; no rollback/overwrite. API/q-api/workerscfdhealthy atlastread; web914with4efbuilding; do notcalluniformnewreleasecomplete. Schema248applied,43grantspreparedunapplied. Newrepairsource/protectedreleasegates, finalfourSHA, grants/backfill andrealbrowser/securityacceptance remainmandatory. Frozenall461unscored remainsanexplicitlimitation, notafabricatedpositivecertification.

### 18October06:29WAT — Onecanonicalrepair; grantsandactualAPIverified

Claudeopened231foridenticalActorContextcollision. Itsfixremovescentralcopy; our0acaremovesleadingcopy. DO NOTMERGEBOTH: Gitcandeletebothwithoutconflict. Withdrewown230/232; canceledown39100482101/39100544196/39100549036toavoidduplicategates;231singlecanonicalruntimepath, awaititsprotectedpromotion. Root0aca/9e1recoverablebutmustreconcilemain.ts toupstreamafter231beforeanotherPR. Coordinationposted231comment6246095819. RootlocalAPItypesand53packagebuildPASSforalternative, notnewproductionproof.

AllfourservicesnowserveUnicorncode (web/workers4ef,API/q-api cfdatlastread;4efAPIfailedandq-apibuilding). UniformfinalSHAstillopen. Applied43explicitfeature-onlyACCESSgrants, verified43; schema248. Actualpaused/pacedworkerbackfill394rows,0scored,394insufficient,292partial,max.335last05:28:48UTC. ActualpremiumAPI200andno-mandateAPI20012pillars/.335; free404nopayload; founderdirectinvestorroute404correct; founderGateQexistingapplication200. Secondunscoredcompany200/coverage0. CorrectedrealbrowserharnessstartedwithQ, privatefixturesandCApin; outcomespending. Neverclaimnumericpositivecertification; all461frozen0scored. Continuecanonicalrepaircoordination, livebackfill461, browser/Q/Discover/GateQ/free/withdrawalchecks andmanualscreenshots.

## Latest Unicorn checkpoint — 18 October 2026, 07:04 WAT

Unicorn is deployed from PR227/cfd51ef60191e560a4726fa08695712fa62972f9, with both reviewed migrations applied (248 hosted) and all 43 explicit existing-organisation feature ACCESS grants applied. No paid subscriptions or usage entitlements changed. Completed worker sweep: 461 companies, 0 scored, 461 insufficient, 342 with partial evidence, maximum coverage 33.5% under inputs.v2. This does not certify a positive numeric score.

Latest production release PR234/d5600677d018a5b82cffd5f909121d12c474826a contains canonical API repair231; all protected candidate checks39101756788 PASS. Actual active Railway revisions at06:00UTC: API d5600677 SUCCESS; web/q-api/workers4ef8daeccbb6f6874cd52f8f2743b6fe7d457ac4 SUCCESS (their d560 entries SKIPPED). Do not call those three services d560. Their Unicorn runtime is unchanged. Root reconciled apps/api/main.ts exactly to canonical231; withdrawn230/232 alternatives must not be reapplied.

Actual authenticated browser acceptance completed ten non-Q role/device checks: premium investor desktop/mobile, existing founder GateQ desktop/mobile, no-mandate investor desktop/mobile, free-account hidden-score denial, unscored company, and Discover API/native controls. Discover baseline39, premium filtered/sorted0 because no company legitimately meets scoring requirements. Evidence private `/tmp/cq-unicorn-live-eBbRO5/`; manual readable viewport inspection remains pending. Source withdrawal PASS: six deck references disappeared immediately, NOT_ASSESSED while private, exact original visibility restored. Entitlement revocation PASS: score404/filter403, restored200, no subscriptions changed. Private receipts under `/workspace/cq-secrets/`; do not commit them.

**Real remaining product defect:** Q returns a substantive persisted-assessment explanation but does not open the requested assessment (client receipts empty). Draft PR233 owns bounded guidance to invoke existing operate_screen DISCLOSURE EXPAND before answering and require DONE; not live verified. Its old head7302328d CI39101577665 was still finishing at checkpoint. Source branch `codex/unicorn-qfiles-oct17` now includes dated-metric normalization repair3b9604506 and canonical integration merge7f244cfbd; final source checks and updated233 head pending.

The live profile exposed additional preventable mapping misses. Inputs.v3 adds explicitly dated ARR comparisons, annotated NRR and current cash runway, without changing pillars, grades, weights or 60%/required-pillar gates. Same frozen461-company replay: 0 scored, 342 partial, 401 observed criteria (v2:398), max44.5%, two companies gain coverage, zero replay errors. 46 scoring tests and seven browser-proof tests PASS; 53-package rebuild and changed-file lint PASS after correcting a strict currency type guard. No fabricated score or positive production certification. Home files and public-web work remain paused.

**Next:** complete local build/types/lint; push final233 head and obtain fresh protected gates; coordinate production promotion without overlapping another deploy; verify all four services, paced inputs.v3 reassessment, Q exact-target DONE receipt and readable desktop/mobile screenshots. Full reproduction: `NODE_USE_ENV_PROXY=1 CQ_BROWSER_PROXY_CA_FILE=/usr/local/share/ca-certificates/environment-proxy-ca.crt NODE_OPTIONS=--import=/workspace/q/scripts/handoff/live/browser-proxy-pin.mjs CQ_UNICORN_FIXTURES_FILE=/workspace/cq-secrets/unicorn-acceptance-fixtures.json CQ_UNICORN_VERIFY_Q=1 node scripts/handoff/live/unicorn-potential-acceptance.mjs`. Refresh existing private actor sessions with preflight-unicorn-actors.mjs if expired. Do not recreate accounts, lower evidence gates, change production scoring, rebuild CRM/Q Pitch, or apply withdrawn duplicate-import patches. Environment setup draft requires review/save/publish in Environment Settings for future tasks; current tested tooling works.

## Unicorn completion continuation — 18 October 2026, 06:46 UTC

PR233 exact source df7874fdcd7fa301d04942da9b89c00e0a9beb5d passed protected CI39102654240 and was merged normally. Integration fba01f927f5c32d0a956cd96b234f099e8d876fb passed CI39104139040. Production release PR236 is OPEN: candidate39104140057 has build/types/lint/pgTAP green, tests pending. Production is still the documented234 baseline; no new deployment or inputs.v3 count is claimed yet.

Follow-up PR237 (`codex/unicorn-product-completion-oct18`) adds meaningful Discover empty score-filter recovery, editable Q missing-evidence drafts, existing founder documents/profile links and progressive disclosure of three priority gaps. No rubric/threshold/permissions/migration changes. 53 package builds, web types and34 focused UI tests passed; updated component11tests passed. Synthetic numerical proof is integrated but its first run stopped before tests on a react-dom dependency boundary; repair and root gates are pending. Source receipt proof now requires exact EXPAND + DONE. Do not call the synthetic proof passed or production numerical scores available.

Current source audit is read-only and in progress; report target `audits/UNICORN-COVERAGE-2026-10-18.md`. Earlier v1.1 adapter on preserved branches is obsolete and must not be applied blindly. Preserve older local branch `codex/unicorn-pre-takeover-preserved-oct18@6d743f209`.

Live actor fixtures privately reconstructed from existing sessions and explicitly provided Kathryn identity. Temporary feature-only access for existing fictional Kestrel no-mandate organisation3cb03c31-761b-49c1-814f-ede0994e0e34 expires2026-10-18T08:13:52.403Z; revoke only this own override after proof (`/tmp/cq-unicorn-nomandate-entitlement.mjs --revoke`). No account/email/subscription or paid-usage change, original43 grants untouched. Private fixtures `/tmp/cq-unicorn-oct18-live-fixtures.json`; no private bodies in Git. Existing safe helper files and sessions are ephemeral, not portable secrets.

Next: finish236candidate gates/release, verify Railway affected services and paced461v3 reassessment; execute exact Q EXPAND/DONE and real desktop/mobile acceptance; finish factual ten-company audit, genuine isolated numerical proof and237protected release. Never manufacture real scores or silently change methodology. No Home Q/web research/Q Pitch scope.

## Unicorn completion — 18 October 2026, 13:18 UTC

PR233 was normally integrated and released through protected PR236/72679cbec89d9a2d4ed9b139913587ea4b80455f. The current shared production release is PR243/a026a39a727faab0cf52866965c8900be40b53fb; all four Railway services are SUCCESS at that exact SHA. Root preserved and merged the newer integration e05528768; no Q Pitch changes.

Current focused PR237 (`codex/unicorn-product-completion-oct18`) contains useful unscored/Discover recovery, existing founder evidence links, three priority gaps, and a conservative typed P9.A staffing adapter (inputs.v4). All three dated positive functions are required; preserve individual source lineage; undated, partial, forecast and conflicting sets stay unknown. Weights, grading scale, 60% gate and mandatory pillars unchanged. Actual ten-company API/deck audit confirms four matching canonical sections. See `audits/UNICORN-COVERAGE-2026-10-18.md` for per-pillar sample and exact evidence needs; it is not a newly proven global top-ten ranking.

Fresh live Q exposed an additional root cause: Q emitted the correct EXPAND intent but answered that the assessment was unavailable because the screen prefetch loaded only get_company. The new bounded repair hydrates the visible single-company panel through existing authorized fit_profile before synthesis, including the actual stored summary and all twelve pillars. No new model round, engine or authorization path. This is locally tested, NOT yet deployed or client-DONE-certified. Do not mark Q acceptance complete.

Local validation: 53 package builds; 72 scoring/storage tests, 20 manifest tests, 35 UI tests; isolated actual PostgreSQL numerical test PASS under inputs.v4 (67→65), with explicit thin-parent/auth-port/static-CSS limitations. Root and app types passed before the final manifest patch; final checks/protected PR237 CI and live release acceptance remain required. Numerical receipts now persist under `/workspace/.cq-private/`; old /tmp sessions were lost after runtime replacement. Credentials are never committed.

**External audit blocker:** the previously authorized Supabase Management token now returns401 Invalid access token. A secure binding update was requested; Railway and existing-session auth work. Earlier direct v3 replay:461 assessed,0 scored,342 partial,401 observations,max44.5%; do not call those refreshed global counts. Fresh selected36-company feed:0 scored,28 partial,max29%; separate ten-company sample includes Shiftwell44.5%. Fresh global461 census/v4 replay remains blocked. No methodology change is applied or awaiting approval.

Existing investor, free-negative and provided Kathryn/Spheros founder API reads pass; the existing founder application remains5bc3daac-046f-4401-9418-38b03ed68e80. Temporary fictional Kestrel feature override expired at08:13UTC and currently correctly returns404; no fresh premium no-mandate acceptance is claimed and original43 customer grants are untouched. The earlier selected-context change was restored through its existing memberships; do not grant access to real customers to hide this proof gap.

Next: exact-head protected237 gates, protected promotion, all affected Railway revisions, fresh Q EXPAND/DONE and grounded answer, real desktop/mobile CTA/browser acceptance. Finish global census/replay after secure Management access is restored; never fabricate production numbers or lower gates.

## Discover A + Q home voice room — 20 October 2026, 06:45 UTC (Claude)

Founder-directed redesign released by pushing `claude/friendly-feynman-q9haun` to `build/int-rc` and `recovery/2026-09-12` (41e31d18d, fast-forward from 692e7cfb1). Contents: Q home voice room (captions, public web source cards, room presence), Discover A desktop stage + dossier (Q's read with coverage bars, Ask Q over the dossier, interest sending/sent + toast, save/pass toasts with Undo and optional pass reason, no-pitch still, end of slate, 1-of-N), Discover A phone (no bottom buttons, swipe right = interest confirm, swipe left = pass, captions toggle), Escape now closes sheets. Dev harness `/dev/discover` (404 in production). No migrations, no contract breaks (pass `reason` optional, UNPASS uses existing path).

CI39379450382 on 41e31d18d: build, types, lint, pgTAP green; test red only on route-capability-parity (new `/dev/discover` unclassified). Fixed forward by classifying it exempt and regenerating `docs/recovery/capability-parity.md`; parity test 11/11 locally. Railway status could NOT be read: the environment `RAILWAY_TOKEN` returns Not Authorized (rotation outstanding). Live web returns 200; deployed revision not yet confirmed per service.

Next: confirm CI on the fix commit and Railway revisions; founder to pick Profile / Data Room / CRM options (prototypes in the session, not in the repo).

## Chosen designs release — 20 October 2026, 22:00 UTC (Claude)

The founder-chosen redesign is integrated on `claude/friendly-feynman-q9haun` and pushed to `build/int-rc`, `recovery/2026-09-12-8y2j4w` and `recovery/2026-09-12` (93c336aeb).

Contents:

- **Company profile:** option 1, Decision brief, on every tab. Section by section has phone swipe and desktop side arrows. Code is in `features/company/brief/*`.
- **Data room:** option 1.
- **CRM, by page:**
  - Overview: Morning brief.
  - Pipeline: List / Table / Board.
  - Capital: investor option 3 and founder option 1.
  - Record: next-step rail, warm charcoal (`.cq-charcoal` scoped tokens).
  - Diligence: checklist.
  - Messages: inbox split.
  - Calls: week calendar.
  - Deal and close: new routes `relationships/{company|investor}/[id]/deal`.
- **Q stage follows light and dark mode:** the `--cq-night-*` tokens are used in dark; `.cq-cinema` keeps video dark.
- **Rounded corners are restored.**
- **New API:** `POST /v1/relationships/:id/meeting-availability`, which returns busy times only.
- **The shared button reads `--cq-primary-action`.**
- **Dev review pages:** `/dev/profile` and `/dev/crm` return 404 in production.
- **No migrations.**

Local checks on the merged head:

- root tsc: exit 0;
- vitest (web, ui, api, parity, communication): 433 files and 4103 tests passed.

Railway auto-deploy did NOT trigger for 1cb6c83f0, so the deploys were run manually through GraphQL `serviceInstanceDeployV2`. All four services reached SUCCESS at 1cb6c83f0. The live `/auth/sign-in` serves the new button class. 93c336aeb was triggered the same way; its verification is in the next entry.

Next:

- Real-data screenshots with Zino and Tensorgate need the founder's approval for production reads from the sandbox.
- The founder picks options for the remaining pages (the gallery artifact is in the session).
- Rotate the Railway and Supabase tokens pasted in chat, and add them as environment secrets.

## 21 October 2026, 21:05 UTC — Claude coordinator (speed + Q Story)

- **Integrated** 25+ lane PRs into `speed/q-oct20`, each reviewed against the docs and the owner's intent before merging. Several were sent back: the stage checklist became a single line, findings were restored to 3, red card tint removed, context navigation built, onboarding stages restored.
- **Root cause found** for the "blue Q": test pages and evidence rendered without the default `black_gold` preset. Recorded as plan §0.
- **Q Story:**
  - the story is saved verbatim;
  - the 56-beat plan, with emotional map, word-clock cues and a claim mapping;
  - S1–S6 lanes are running;
  - the owner storyboard artifact is published.
- **Credentials:** the Supabase/Railway tokens supplied today work. Keep them as environment secrets; do not revoke them.
- **Nothing deployed.** Owner OK is required for build/int-rc and deploy.

## 2026-10-21 (night) — Claude, Q Story S2 storyboard (`qstory/storyboard`, PR into `speed/q-oct20`)

- **Built:** dev-only `/dev/q-story` (gated like `/dev/instant-nav`; classified in `apps/q-api/test/route-capability-parity.test.ts`; parity matrix regenerated). It replays the plan's beat table on a fixed clock with karaoke captions over the real dev-harness pages (fixtures only), with word-anchored cues, highlight ring, story-mode scrim, photo montage, chips (✕ → ✓ payoff) and Q's presence following the light.
- **Evidence:** `docs/ai-handoff/evidence/q-story/STORYBOARD.md`, 72 key-frame PNGs under `storyboard/` (17 moments × desktop/phone × light/dark = 68, plus 4 reduced-motion), and two full-length captioned MP4 films (desktop dark, phone light).
- **Checks:**
  - verbatim line table = `Q_STORY_VERBATIM.txt` (158 lines, 796 words);
  - route parity test 11/11;
  - eslint and tsc clean on the new files;
  - prettier check.
- **No app code changed.** No provider calls apart from a Pexels search through `packages/q-daily`'s port; the photos are not committed.
- **Flags for the owner** (in STORYBOARD.md): product first appears at 4:28 of 7:55; GateQ score/rank gap (§8.3); the shipped nav differs from the plan's list; a Q Card component exists; story-mode scrim vs ADR 0017.

## Q Story S6: the Q Card — 22 October 2026 (Claude, branch `qstory/qcard`, PR into `speed/q-oct20`)

Evidence stage: **code + local checks only**. Not merged, not deployed. No migration.

- **Richer card, per-section and permission-true:** new card fields, each with a structured `detail` (contract `CardDetailSchema`):
  - `tractionMetrics`;
  - `currentRaise`;
  - `investabilitySummary`;
  - `relationshipSummary`;
  - `team`;
  - `documentsOnRequest`.
- **Same scope system as before:** each field is off until the owner picks an audience. The keys pass the existing `card_field_scopes_valid` check, so there is no schema change.
- **Members-only sections:** the server refuses `public_external` for `investabilitySummary`, `team` and `documentsOnRequest` (`NETWORK_ONLY_CARD_FIELDS`).
- **Per-row scope:** claims and data room levels are filtered against each scope. A public numbers section never carries a members-only claim.
- **Never on a card:** burn, cash, runway and forecasts.
- **Composition:** `apps/api/src/main.ts` `findCompanySections` composes:
  - evidence claims;
  - the active capital objective;
  - the InvestIQ store;
  - `createPostgresCompanyPipelineCounts` (new, network);
  - the team projection;
  - the data room.
- **Investor team:** `createPostgresInvestorTeamRead` (new, investors).
- **Web:**
  - `features/q-card/card-sections.tsx` and a dossier layout in `public-card-view.tsx`;
  - owner controls with hints, and no "everyone" option on members-only sections;
  - black_gold OG image;
  - fixture harness `/dev/q-card-identity` (development-only).
- **Story anchors:** `[data-card-section="story|numbers|raise|intelligence|relationships|team|documents"]` (sent to S1).
- **Evidence:** screenshots and design notes are in `docs/ai-handoff/evidence/q-story/qcard/`.
- **Checks:**
  - packages build;
  - root tsc and the web/api tsc: exit 0;
  - vitest: public-identity, q-card web tests, network, parity — 27 files, all passed;
  - eslint and prettier on changed files: clean.
- **Open:**
  - A PERSON subject type (per-person card) needs a migration plus self-ownership authorization. It is proposed, not built.
  - The amount committed in the raise is not shown.
  - The anonymous read is not cached yet.

## Q Story S6 follow-up: the person Q Card — 22 October 2026 (Claude, `qstory/qcard`; owner-requested, merged with the polish)

The owner asked for the per-person card to be built. Evidence stage: **code + local checks only**.

**Needs a migration:** `20261229090000_person_q_card.sql`.

- It is additive: it widens the two subject-type checks, makes `organisation_id` nullable only for PERSON, and requires a PERSON row's claimer/creator to be the person.
- pgTAP test: `rls/521_person_q_card.test.sql`. It was **not run locally** (no Docker); the CI database job runs it.
- The coordinator applies it.

What changed:

- **Authorization:** a person manages only their own card, the same rule as `profile-images` PERSON. No new capability. Q's `handle.claim` and the app-action card claim/update are narrowed to organisation subjects.
- **New server-side reads:**
  - `createPostgresPersonCardRead` (security/postgres);
  - `createPostgresCompanyAffiliationRead` (companies);
  - `createPostgresInvestorAffiliationRead` (investors);
  - `personStandings` (verification): the person's own founder-identity claim only.
- **Focus:** a person's "what they're looking for" is built only from their organisation's own card at the same audience.
- **The organisation-verified claim** on a person card is shown only when the affiliation is visible.
- **Web:**
  - a profile section, "Your personal Q Card";
  - public rendering, Person JSON-LD, vCard N/ORG/TITLE;
  - search handles person cards;
  - one i18n string added.
- **Checks:**
  - root, web, api, q-api and workers tsc: all pass;
  - vitest: public-identity, app-actions, network, verification, investors, companies, q-api handle-claim and parity, and the web q-card, search, profile and i18n tests — 72 files, all passed after the catalogue fix;
  - eslint and prettier on changed files: clean.

## Q Card polish and public-read cache — 22 October 2026 (Claude, `qstory/qcard-polish`)

Evidence stage: **code + local checks only**.

- **Coordinator review items:**
  - (a) and (b): one right-aligned "Members only" marker. It sits on every section heading and at the "Additional information" heading, never under a value.
  - (c): Q's-reading caption raised to body-small secondary.
- **Cache:** the anonymous `/@handle` read is cached for 30 seconds and tagged `q-card-public` / `q-card:<handle>`. A signed-in read is never cached.
  - `updateTag` runs on a card save and on a handle claim.
  - `connection()` replaces `force-dynamic`, which forced no-store.
  - Test: `apps/web/test/q-card-public-cache.test.ts`.

## 2026-10-22 — Claude, lane 8: Q reads attached documents (`speed/q-uploads`, PR into `speed/q-oct20`)

- **Fixed:** Send is now live on a finished attachment alone, and held while one uploads. Drag-and-drop and several files work. A WorkingLine shows "Reading <file>".
- **Built:** one attachments store for the Q page and the dock.
  - Ids ride `screen.attachedDocumentIds` on the turn and its follow-ups; "New chat" clears them.
  - The new tool `read_attached_document` reads each one as the asker through Evidence (`document.view`).
  - It waits up to 12 s for the pipeline's pages. A short document is read whole; a long one by its opening plus pages matched by FTS.
  - It finds earlier uploads by name.
  - The model-gateway prefetch puts the pages into the prompt as USER_CLAIM / DOCUMENT_SUPPORTED facts, cited by page.
- **No migration.** Nothing is persisted beyond the existing document.
- **Lane 4:** the `index.ts` edit is an isolated commit; lane 4 was told before it was made.
- **Evidence:** `docs/ai-handoff/evidence/q-uploads/`.
- **Not done:**
  - onboarding was left on its own working upload path;
  - no OCR for images (they say plainly that they can't be read);
  - no full-stack or live run.
    \=======

## 22 October 2026, 03:20 UTC — Claude coordinator (speed + Q Story, night)

Evidence stage: **code + local checks; CI running on #267; not deployed** (Railway still in a major outage).

- **`speed/q-oct20` at d5ec13f7c** has these merged:
  - lane 1's CI fix and the `build/int-rc` merges (#310);
  - Q Card #305, with the person card (migration `20261229090000_person_q_card`, pgTAP 521; **not applied**) and the polish;
  - lane 4's parallel extras #306 (`CQ_Q_PARALLEL_EXTRAS=off` switches it off; the owner accepted the cost);
  - lane 8 uploads #308 (Send live on an attachment alone; `read_attached_document`);
  - the Q Story engine #299 with the voice render;
  - S3's spoken bank matcher #311.
- **Q is not given Settings › Activity by name.** The `build/int-rc` owner's privacy stance ("Q reads no one's activity") wins; my contract addition is reverted.
- **Owner decisions:**
  - Story voice: **Lily** (`pFZP5JQG7iQjIQuC4Bku`, eleven_v4_turbo). Voice spend about $1.62 of the $3 cap.
  - The "Do you have any questions?" ending belongs to the live Q Pitch only, not the video.
- **Master video:** the Lily master is at `qstory/engine` b74361536 (`docs/ai-handoff/evidence/q-story/master/`). The coordinator's frame review found:
  - a blank opening with no Q;
  - the player controls visible;
  - small, low-contrast subtitles;
  - undersized artifacts;
  - an empty Investability IQ box;
  - stray shapes on "Weeks · months · years".

  S1 is re-recording. The "Internal rehearsal" stamp stays until the owner approves AUDIENCE.

- **CI on #267** (run 39714828957):
  - typecheck and format/lint: green;
  - build: failed in corepack's pnpm install;
  - pgTAP: failed;
  - lane 1 is on both.
- **Open for the owner:**
  - Lily as Q's voice everywhere (story answers are already scoped to Lily);
  - S3 tier 2 (embedding precompute blocked by the session permission check; a $0.001 call) or an in-browser model;
  - AUDIENCE approval for the video;
  - rotate the Railway and Supabase tokens.

## 2026-10-22 — Claude, S1 Q Story engine (`qstory/engine`, draft PR #299 into `speed/q-oct20`)

Evidence stage: **code + local production-build checks; nothing deployed.**

- **Master video (Lily, eleven_v4_turbo):** `docs/ai-handoff/evidence/q-story/master/q-story-master-1080p.mp4` (1920×1080, 30 fps, 6:43) and `q-story-master-720p.mp4` (9.3 MB), with `audit.json` and 2 s frame sheets.
  - Audit hits went from 554 to 28, and all 28 are GateQ's own strict-gate copy ("Others see why and can't send").
  - Fallback cues 13 → 0, dev badge 0, CLS 0.0001.
  - Recorded with `scripts/q-pitch/master-story.mjs --pitches <dir>`. The clips come from `scripts/q-pitch/fetch-pitch-clips.mjs` (Pexels, never committed).
- **Harness:**
  - Discover renders in the app shell, with every rule checked.
  - Beat 41 opens the GateQ review dossier application, so it has a transcript and a brief.
  - The montage screens are retaken from the prod build.
- **Live story only:**
  - After the last beat and 2.5 s of quiet, Q asks "Do you have any questions?" (S5's Lily clip, `closing.*`) and listens: the person's own Q line opens with that question when one isn't open already.
  - "Hey Q, pitch yourself" (`classifyStoryTrigger` STORY), typed or said on any page with Q Pitch on, opens the story and starts it.
  - In-story spoken answers use the narrator's voice. This is an additive optional `presenter: "STORY"` on `CreateQSpeechRequestSchema`, mapped in q-api to `STORY_VOICE_ID`. Q's global voice is unchanged.
- **Checks:** root tsc clean; web and q-api tsc clean; vitest story/q-pitch 260/260, q-api speech + contracts 543/543; eslint and prettier clean on changed files. Browser check of the ending: card and clip at +2.5 s.
- **Not done:** the live-line listening can't run locally (no providers). The owner still has to approve the story ledger, so the story stays INTERNAL_REHEARSAL.

## Demonstration companies seed — 22 October 2026 (Claude S6, `seed/demo-companies`)

Evidence stage: **code + local database tests**. Not applied to hosted; the production run is an owner-approved step at deploy time (`docs/seed/demo-companies/README.md`).

- **Owner answers (22 Oct):**
  - David's surname is Nwankwo (confirmed).
  - Capital Q is in Lagos, NG; website `https://capital-qweb-production.up.railway.app/`.
  - KUUZA AI: fill gaps only.
  - A visible "Demonstration data" label everywhere.
  - Songscribe is real and its owners agreed. It is an AI songwriting assistant founded by Excel Chukwu and Zino Mario.
- **Migration** `20261229100000_company_demonstration_data` (additive column). The coordinator applies it.
- **Local database without Docker:** all migrations apply from empty. pgTAP 520 24/24, 521 11/11, 580 14/14.
- **Checks:**
  - seed tests 9/9;
  - vitest 85 files, 1,032 tests;
  - root, web, api, q-api and workers tsc: clean;
  - eslint and prettier: clean.
- **Scores (local):**
  - Capital Q and Songscribe: InvestIQ 50, Investable, Low confidence.
  - Unicorn: insufficient evidence for both.
  - KUUZA AI: not listed.
- **Open:**
  - Zino's photo.
  - Account emails for the person cards.
  - Real verification, deck and backgrounds to move scores.
  - Investor Discover needs verification.

## Capital Q team and data room seed — 22 October 2026 (Claude S6, `seed/capital-q-team-docs`, stacked on `seed/team-photo-card`)

Evidence stage: **code + local database tests**. Not applied to hosted; the production run is owner-approved at deploy (`docs/seed/demo-companies/README.md`, steps 5–8).

- **Team:** memberships seeded directly (`organisation_member`), with **no invitations**, for David Nwankwo (Founder & CEO), Captain Zino Mario (Co-founder), Daniel Oyeniyi and Adeyemi Odunyugbo (Engineering). Background lines are roles only.
- **Data room:** S7's manifest is consumed, and only the pitch deck (PUBLIC, investors may download) and the financial model (ON_REQUEST) are uploaded, through the real document path (`evidence.document.version_created`). Legal summaries and the cap table are not uploaded.
- **Deck reading:** on hosted, the real pipeline and the gateway deck reader produce it. Locally, a clearly marked fixture (`local-deck-reading.fixture.json`), refused with `--hosted`. `--confirm-deck` is a later, separate run.
- **Scores (local, fixture reading):** Capital Q InvestIQ 50 Investable → 76 Strong, Low confidence; 4/8 areas, 15/46 criteria. Unicorn: still insufficient evidence. Verification is unfaked.
- **Checks:** seed tests 12/12; vitest 23 files, 255 tests; root, web and api tsc clean; eslint and prettier clean on changed files.
- **Owner steps:** the pitch video at `/pitch/new` ("Everyone on Capital Q"); account emails for Zino, Daniel and Adeyemi; Zino's headshot; the beat #49 relationships decision.

## Capital Q data room: all six documents — 22 October 2026 (Claude S6, `seed/capital-q-team-docs`)

- The owner superseded "business docs only" with "upload everything", confirmed directly to S6. `--documents` uploads all six manifest documents. Only the deck is PUBLIC; the rest are ON_REQUEST and watermarked illustrative.
- The pitch video stays an owner step at `/pitch/new`. The seed checks its sha256 and prints the step.
- Capital Q's contribution-margin statement is reworded to match the documents: revenue less cost of revenue and variable onboarding and support.
- Re-score (local): unchanged at 76 Strong, Low confidence, 4/8 areas, 15/46 criteria. InvestIQ reads no data-room document except the deck, so governance, legal and diligence stay at 0.
- Checks: seed tests 12/12.

## 22 October 2026, 15:55 UTC — Claude coordinator (Q Story editions, Capital Q seed)

Evidence stage: **merged into `speed/q-oct20` (1c2751ec3) and local gates passed. CI on #267 for this head has not been confirmed. NOT deployed** (Railway still in a major outage).

- **Q Story editions:** FULL, INVESTOR and FOUNDER, each a verbatim cut of Lily's audio.
  - Triggers: "pitch to an investor / founder / everyone"; the Q Pitch page has a three-way picker.
  - Beat-34 title card: "Capital Q / Home of Private Capital".
  - Capital Q's own Q Card: David Nwankwo's photo, the "Strong" reading, and a story-only "Investor conversations: 12" (the owner chose this; never written to the database).
  - The owner approved all three for AUDIENCE; the approvals are recorded per version, and the stamp is gone through the gate.
  - Masters, under `docs/ai-handoff/evidence/q-story/master/`, sent to the owner:
    - INVESTOR 3:58.8, at 25c6141b0;
    - FOUNDER 4:26.8, at 7ea60dded;
    - FULL 6:44.7, at 1ebe3ce07.
  - New audit checks: clutter behind over-page visuals; out-of-frame or subtitle-band intrusion.
- **Capital Q seed:**
  - #319, #322 and #324 for the companies and team; #325 for all six documents; #323 by S7 for the documents themselves.
  - Every document is watermarked as a demonstration document; the legal ones are summaries only.
  - The pitch video is the INVESTOR master.
  - Local InvestIQ: 76 STRONG once the deck is confirmed. Governance, legal and diligence stay at 0 by design: those areas read only confirmed facts and verification.
  - The hosted seed run is a deploy-time step that needs the owner's OK.
- **Migrations to apply before the code:** 20261228214500, 20261229090000 and 20261229100000. 20261228210000 is already applied.
- **Open for the owner:**
  - Zino's headshot;
  - account emails for Zino, Daniel and Adeyemi;
  - David uploads the pitch video at /pitch/new after deploy;
  - the voice hybrid decision, or fix the Speech Engine id;
  - rotate the Railway and Supabase tokens.

## 2026-10-23 — Production seed run (Claude worker S9b, branch `seed/production-run`, PR #333)

- **Hosted writes, owner "go" in-session:**
  - 3 team accounts: `zino.mario@`, `daniel.oyeniyi@`, `adeyemi.odunyugbo@fictional.capitalq.local`. Confirmed; no email sent.
  - **Capital Q** (`ee75a7d8…`, organisation `f95c3469…`) corrected in place: 11 self-reported claims, taxonomy, the raise, Q Card, `capital-q-hq`, demonstration label.
  - **Team:** David is `founder.capitalq@fictional.capitalq.local`. David, Zino, Daniel and Adeyemi are members, with titles and names. David and Zino have photos and the cards `@david-nwankwo` and `@zino-mario`.
  - **Documents:** all six; deck PUBLIC, the other five ON_REQUEST. Deck reading `23364fd4…` confirmed.
  - **KUUZA AI:** gaps filled.
  - **SongScribe AI:** gaps filled only, with the 4 figures that fit its product.
  - **Pitch video:** trimmed to 179 s (the product max is 180 s; the original is 3:59). Uploaded through `/pitch/new` as David: asset `104d9721…` READY, NETWORK.
- **Live verified:**
  - one Capital Q;
  - Team 4 with photos; both person cards 200;
  - documents at their levels;
  - InvestIQ 75/100;
  - "2 videos" on the profile; Stream playback request 200.
- **Open:**
  - **Q and the new claims:** Q answers from the Capital Q profile but says it has no authorised record of revenue, customers or raise. The new claims don't reach it yet: projection lag or a retrieval gap, not diagnosed.
  - **Explore:** Capital Q was not in the first 25 cards for `investor.equator-line` (a Series A fund).
  - **`seed.mjs` profile names:** the script sets no names; they were set by hand this run.
  - **Tokens:** rotate the Supabase token.
- **Evidence:** `docs/seed/demo-companies/PRODUCTION-RUN.md` and `evidence-2026-10-23/`.

## 2026-10-23 — Q reads company figures; seed sets names (Claude worker S9b, branch `seed/q-claims`)

- **Diagnosis (read-only, production):**
  - Q never read `evidence.claims`. `get_company` returns only the profile.
  - Q's knowledge and chunk reads are scoped to the viewer's tenant, and all 65 investor organisations sit in other tenants.
  - The seeded claims were correct: `network_visible`, `PUBLIC`, `SELF_REPORTED`, `CURRENT`. This was a retrieval gap, not data or lag.
- **Fix:** `read_company_figures` (`company.figures.read` v1, `packages/q-tools/src/tools/company-figures.ts`).
  - **Admission:** exactly `get_company`'s.
  - **Reads:** only claims at `network_visible` or `public_external`, in the company's own tenant. A bound company admitted by another disclosure reason gets `public_external` only.
  - **Filtering:** every claim must be no more sensitive than the grant. Rows are filtered again in the tool, whatever the port returns.
  - **Output:** truth class and evidence status are separate fields. NONE means unknown, never zero.
  - **Wiring:** the port is composed in `apps/q-api/src/main.ts`, reading through `createPostgresClaimQueryPort`, the same read the public card uses.
  - **Context Firewall:** unchanged.
- **Seed:** `seed.mjs` sets profile names, and a missing headline, from the fixture.
- **Checks:**
  - q-tools: 1808/1808, including 7 new tests. Mutating out the filter fails 3 of them.
  - Seed local tests: 12/12.
  - Root tsc: exit 0. q-api tsc: exit 0.
  - eslint and prettier: clean on the changed files.
- **Not yet:** deployed and verified live (Q answering about Capital Q with its figures).

## 2026-10-24 — Onboarding root fixes (Claude onboarding worker, session_01Lu7zuVFv4PFdSPNRy6RkV9)

- **Merged and live (91d6361f9):**
  - #392: F-52, F-49, F-51 and F-53. Lane 8's work, plus a follow-up: waiting writes held, no stale overwrite, a same-turn save, per-person firm reuse.
  - #400: QO-23. Uploads are classified by content (DOCUMENT_KIND_READER) before `evidence.document.ready`.
  - #402: QO-38/44/26. What a founder told Q in setup reads as "stated" in readiness and call prep. A raise amount said early is held until the step opens.
  - #403: F-69. A deck is read back only once Q's findings from it exist.
- **Verified live, run 4 (fresh fictional founder):** a deck dropped before naming, with "payroll" in its file name, was read by content and read back as proposals.
- **Open, stacked in order:**
  - #409 (green): QO-31 sector essential; QO-28 no duplicate text; QO-20 receipts as speech; F-66 money and names in coverage; F-67 SSE heartbeat.
  - #414: QO-27a stages as named; QO-27b lists add by meaning; QO-29 live mandate asked once essentials are in.
  - #415: F-48 greeting by first name; firm dedupe ("already on Capital Q").
  - #421: QO-24 no namesakes; QO-25 role is current; QO-30 plain words; QO-22 one progress measure.
  - #422: the deck read and the founder review run concurrently (about 45 s to findings before).
- **Separate:** #418, the account-deletion spec draft (owner decisions A–F) and the Q Pitch FAQ fix.
- **Waiting on owner decisions:**
  - an investor website step (definition v2 plus a migration, or the approval-bound action);
  - red-flag exclusions in Discover (taxonomy nodes, or an ADR 0020 amendment);
  - account deletion.
- **Loop evidence:** `docs/ai-handoff/evidence/onboarding-loop/RUN-LOG.md` (in #409). It always uses fresh fictional accounts; nothing is admin-deleted.
- **Open measurements:**
  - typed turns take 8–12 s;
  - the time to findings needs re-measuring once #422 is live.

## 2026-10-28/29 — Planning, local figures, stress and onboarding rounds (Claude coordinator, session_01Wncmn2hVzNK1rHd5FweHwt)

- **Deployed:** f87847eac (10-28), d79f70f3e (10-29 04:09; planning + local figures; migration 20261231150000 applied first), 216373017 (06:07; Excel, typed onboarding 4, stress 3), 29759dfe0 (07:59; planning live fixes + coordinator fixes).
- **Root causes found from production logs/DB (not symptoms):**
  - Board "already there" with 0 rows: `workspace.board_items.idempotency_key` is uuid; plans passed a text key; the insert failed and the error was swallowed.
  - PLAN_WRITE refused 7/19: one step with >5 `evidenceNeeded` or >8 `cites`, or an extra key, rejected the whole plan; the retry resent the same prompt. `why` clipped at 300 chars mid-word. OpenAI structured output is sent `strict: false`, so lengths are hints.
  - Plans and both reviewers ran on one STANDARD model under STRUCTURED_EXTRACTION (extraction budget); one redraft allowed.
  - F03 routing: the reader correctly read DOCUMENT_REVIEW; code sent every DOCUMENT_REVIEW to the plan job with a hard-coded old start line; reader v70 itself labelled the F03 sentence that way.
  - Investor plans: any named company routed away from planning, which excludes almost every investor plan.
  - Onboarding answer flip ("follow" → "follow, lead"): each turn re-reads the whole thread with a model; only identical values were skipped. Now a settled answer changes only on a turn said at or after it was saved.
  - S02-F held-back silence: answered from the company record (prepared context, no tools); the held-back notice lived only in `list_uploaded_documents`.
- **Coordinator review reversals:** a bare-"yes" English regex that approved the only waiting card (could approve the wrong action) was reverted; the data-room pre-read keyword gate (English only) was replaced by "on the company page" (any language).
- **Owner rules recorded:** DECISIONS 42–46 (real sign-ups; search credits rationed for testing; deep research as investigation; planning bar; old HC stated figures).
- **Open:** see ACTIVE-TASKS live board (29 Oct).

## 2026-10-29 — Deep research acceptance gate (Claude worker, branch `feat/research-acceptance-gate`)

- **Why:** live runs A and B scored 4/10 and 2/10 while every offline test was green. The tests used an invented market ("Zedland"); none sent a real request through the real egress filter, planner, tiering and report. Run A's saved state shows every planned query losing "Nigeria" at egress.
- **What is built:**
  - `packages/q-research/src/providers/recorded.ts`, subpath `@capital-q/q-research/providers/recorded`:
    - a recording wrapper keeps only what the provider returned;
    - a replay provider serves it by normalised query;
    - a query or page it does not hold is a loud miss.
  - `apps/q-api/test/research-acceptance/`:
    - `cases/*.json`: 7 golden cases (A–G). Each holds a full situation dossier (QSituationDossierSchema), with real markets and our fictional accounts.
    - `expectations.ts`: the checks, all code-asserted.
    - `recorded-gateway.ts`: Model Gateway record/replay by request hash.
    - `pipeline.ts`: the real deep-research step plus the real report assembly.
    - `replay.test.ts`: the CI gate.
    - `round-trip.test.ts`: proves record→replay is deterministic through the real code.
    - `drive.ts`: the live driver.
  - `scripts/research-acceptance/record.mjs` and `eval.mjs`, both with `--dry-run`.
- **State:** **no case is recorded yet.** The replay cases are skipped with that reason. The gate's own tests run in `pnpm test`:
  - case validity;
  - the checks fail on a run-A-shaped result;
  - the gateway round trip;
  - the synthetic record→replay.
- **Wiring point for the brief/dossier lane:** `researchContext()` in `pipeline.ts` is the one place that maps a case's situation onto the deep-research step. Today it maps only a founder's own company (ownSubject) and the Capital Q records. When the step takes the dossier, pass `one.situation` there.
  - The brief checks find the brief as the model call whose structured schema name contains "Brief". Keep that naming, or update `BRIEF_SCHEMA` in `expectations.ts`.
  - The planner check reads the `ResearchPlanResult` call's prompt.

### How a new live failure becomes a case (record → assert → commit)

1. **Write the case.** Add `apps/q-api/test/research-acceptance/cases/<Letter>-<slug>.json` with:
   - the person's words and earlier turns;
   - the step goal;
   - the public-safe context;
   - a full situation dossier: our fictional account, with real public companies only as context;
   - the expectations;
   - `why`: the live run it comes from.

   Run `pnpm exec vitest run apps/q-api/test/research-acceptance` and confirm the case validates and skips as "not recorded".

2. **Record once,** after the fix it guards is deployed. This spends search credits once (DECISIONS 43).
   - Dry run: `node scripts/research-acceptance/record.mjs --dry-run`.
   - Then: `NODE_USE_ENV_PROXY=1 node scripts/research-acceptance/record.mjs --case <id>`.
   - Needs `RAILWAY_API_TOKEN` (q-api variables `BRAVE_API`, `SERPER_API_KEY`/`SERP_API_KEY`, `OPENAI_API_KEY`; read by name, never printed) and `SUPABASE_ACCESS_TOKEN` (read-only model catalog snapshot). No production private data is read.
3. **Review the fixtures.** Check that `fixtures/<id>.web.json` and `fixtures/<id>.models.json` hold only public pages and synthetic context. Read the printed verdicts: a FAIL is the bug the case guards.
4. **Assert.** The replay must fail before the fix and pass after it. Commit the case and its fixtures.
5. **Re-record only on purpose.** A miss in CI means code changed a query, a page read or a prompt. Re-record with `--force` only when the change is intended.
6. **Evaluate a prompt or model change cheaply:** `NODE_USE_ENV_PROXY=1 node scripts/research-acceptance/eval.mjs`. It replays the recorded web pages, runs the models live, and scores with code checks plus a rubric. It spends no search credits.

## 2026-10-29 evening — two-step, email verification, deep research case A (Claude coordinator)

- Deployed `ee1f98792` (see STATE). Live-verified two-step (TOTP) end to end incl. API refusal of aal1; email verification switched ON after a live sign-up/confirm run; resume fix verified.
- Planning: TOGETHER steps wait on the person's part (`qPartDone`/`verifiedDone(…, owner)` in `plans.ts`); Execute announces `cq:q-approval-prepared` and the conversation reads its thread (`use-q-conversation.ts`).
- Deep research case A (Nigeria B2B payments, investor): live 13/18 → 18/18 after fixes (brief selected a private board card and the report became a LedgerBridge memo; planner saw private facts; records cited as web; snippet facts cited as pages; CBN queries without Nigeria). Recorder fix: a read the caller abandoned is recorded as TIMEOUT. Remaining: replay non-determinism (deadline/time-dependent control flow), gate holes (a degraded one-query run passed; PRIMARY_FROM_PLACE dropped instead of failing), and a transient PLAN failure silently degrading research to one query — lane `fix/research-replay`. Searches spent on case A today: ~73 (four recordings; one degraded by OpenAI TRANSIENT failures).
- Next: merge `fix/research-replay`, record all 7 cases once (≤280 searches), CI + deploy `dfb93de82`+, one live research run; then plans to 99 and voice onboarding on a real device. Owner deferred: domain purchase, Google consent screen publishing, Turnstile, integrations.

## 2026-10-30 overnight — clean-up to "everything that exists works" (Claude coordinator)

- **Method:** live sweeps on production (Q page, about 36 asks for founder and investor; onboarding with 7 + 3 + 3 fresh accounts), root-cause fix lanes, CI, deploy, live recheck. The owner flagged patch cycles. Recurring classes were then fixed once:
  - empty prompt fields;
  - output-token ceilings;
  - swallowed errors;
  - unsequenced onboarding writes;
  - option keys biasing readers;
  - internal question text reaching people.
- **Deep research:** situation brief; founder country codes; first-round planner wording; reduced runs say so; skipped lines re-asked; results cap (checkpoint dropped at recordStep); records never cited as web; emails redacted in recordings; deterministic replay (ResearchTime schedule, per-request page reads, full hit lists).
- **Credits:** about 315 searches overnight, mostly acceptance recordings. Serper and Tavily are now out; only Brave works. Model spend stayed low (about $1–4/day in production plus recordings).
- **Disk:** filled up once; 31 merged worker worktrees removed (about 20 GB freed).
- **Next:**
  - merge `fix/plan-99` → CI → deploy → live plan run;
  - finish the onboarding recheck on 891425cbe;
  - re-record D and G when search credits allow (about 46 searches);
  - owner: domain, sender domain (SPF/DKIM/DMARC), Brevo click tracking off, Google consent screen to production, rotate Railway/Supabase tokens, top up or replace Serper/Tavily/ScrapingBee.

## 2026-10-30/31 — working MVP bar and live acceptance (Claude coordinator)

- **Owner direction:** decide what a working MVP is, finish it, test it live. Bar written in `MVP-DEFINITION.md` (14 items, live on fresh accounts, 1440 + 390).
- **One country source:** every country list points at the ISO 3166-1 geography reference data (`@capital-q/taxonomy/countries`); founder country step bound to the taxonomy (v8); guard test `packages/taxonomy/test/one-country-source.test.ts`. Two search parsers still read countries their own way (known debt).
- **Live acceptance (4bcfa584b):** founder and investor lanes; then fixes and re-checks on 91b19d615 and 68ab54317. Fixed classes:
  - long answers paraphrased in the conversation, confirmed, saved as Q's words (typed and voice);
  - a skip stays a skip; Q's own words are never the person's answer; stated vs inferred values (inferred held for a yes);
  - a reply binds to the one thing Q just asked; Q's offer is recorded and "yes" carries it out;
  - unread turns said plainly; reader timeout 9 s;
  - what needs you on opening Q; priorities lead; planning stages storable;
  - plan card: plain notes per step, better-reviewed draft delivered, honest label, one list for counts;
  - text never cut mid-word in anything shown; memo PDF renders markdown; Discover regions line at 390.
- **Process notes:** CI caught a research-replay drift (model-input quotes changed) and an unused import after a container restart; run app tsc, eslint and the research replay locally before pushing.
- **Not live-verified yet:** the 68ab54317 re-check (in progress at writing).
- **Next:** finish the re-check; deploy any fixes; re-record research cases D and G when search credits allow; owner: domain, sender domain, Google consent screen, rotate Railway/Supabase tokens, top up Serper/Tavily/ScrapingBee, "Not sure yet" option.

## 2026-10-31 evening — status at owner stop (Claude coordinator)

- **Production:** `656719a90` (see STATE). Overnight heartbeat deleted at owner's request to stop the loop.
- **Rounds since 68ab54317:** onboarding latency regression from blocking on the reading (ours) reverted; ask-only steps (investor deployment status, inbound); investor v3 "Not sure yet"; one summary + one yes for narrative fields; stated vs inferred; list items merged per step (regression from `fe894ec7b` reader v13 fixed in `a015597c4`); memo namesake judgement + removal of their citations; citations missing from Sources removed; markdown tables in PDF/viewer; declared-geography tier across the feed (`fit-order.v4`, `structured-mandate.v7`); AI presenter app label; captions placement; IC memo always researched (TURN_READER v75 `investmentMemo`); owner's 2026-10-16 Home redirect kept.
- **Open defects (live 656719a90):**
  1. Investor sector "industrial automation" dropped (chooser named none; note fallback didn't fire) — regression vs f42b28f7b.
  2. Research plan output truncated twice on gpt-5.6-luna → research degraded to one search (no competitors). Output-budget class again.
  3. Memo: set-aside namesake pages listed under "sources this document cites"; a risk sentence left with a hole after name removal.
  4. "recurring revenue" (B2B) → Consumer Subscription; founder traction "40 lockers in 12 towns" missing from read-back; "skip the rest" completes ~26 s; one-pager first text 6.8 s.
  5. Founder finish lands on /verification (skippable) before profile.
- **In-flight branches at stop:** `fix/onb-8`, `fix/memo-10` (workers' reports pending; verify gates yourself before merging).
- **Lesson for the next agent:** run live checks on fresh accounts after every deploy, but bound the loop: fix release-blocking defects (data loss, wrong data, evidence honesty) first and batch cosmetic ones. Check every gate's exit code directly (a piped `tail` hid a tsc failure once) and run research replays locally before pushing.

## 2026-10-31 20:50 UTC — final round (Claude coordinator)

- **Production:** `857aa249a` on all four services (CI run 1724 green). Railway failed web/api/q-api at 19:54 with empty logs and refused `deploymentRedeploy` ("still building"); `serviceInstanceDeployV2` with the commit SHA deployed them (SUCCESS 20:16–20:17). Railway flags region `europe-west4` as deprecated (→ `europe-west4-drams3a`); check against ADR 0014 before it bites.
- **Live (fresh fictional accounts):** investor sectors incl. industrial automation, geography and three hard exclusions saved in full; B2B recurring revenue no longer Consumer Subscription.
- **Owner rule for the last round:** fix only data loss/corruption or evidence dishonesty. In flight: `fix/onb-integrity` (Q's category choice saved as `user_selected` in the mandate; founder traction detail claimed by Q but not saved; a past Q line rewritten in the transcript) and `fix/memo-honesty` (namesake domain labelled as the company's own and cited; reduced research not disclosed when search categories failed; investor's mandate fact labelled "(company record)"; internal source id in Q's chat line).
- **Handoff list (not blocking, not being fixed now):**
  - "skip the rest" stops on the documents step and re-asks required raise fields (about 14 s plus three actions to finish);
  - founder read-back has no Yes/Finish button;
  - investor re-asked "actively investing" right after saying it; one "strong preference" reply re-asked once;
  - founder finish lands on /verification before profile;
  - one-pager first text about 6.8 s (turn reader 3.1 s; the first reply promises the document without calling the tool);
  - onboarding firm lookup can pick up a similarly named firm (no identity judgement there);
  - research replay cases D and G unrecorded (search credits);
  - two search parsers still read countries their own way.

## 2026-10-31 23:30 UTC — last live check on 24af1559a (Claude coordinator)

- **Production:** q-api and web on `24af1559a` (CI run 1726 green); api and workers unchanged on `857aa249a`.
- **Passed live:** geography saved in full; Q no longer claims unsaved facts; Q's past lines stay visible; investor cheque range labelled "(your mandate)"; no internal source ids in chat.
- **Still failing live (data integrity / evidence honesty), NOT fixed:**
  1. Mandate corruption: after "Yes, keep it" to their own words "recurring revenue", Q's mapping B2B SaaS was written as `user_selected` STRONG (`source_modality=SELECTION`). The yes binds to the words, but the mapped category is saved as declared.
  2. Data loss: founder traction "40 lockers in 12 towns" never stored (only signal=paying, customers=3), again.
  3. Reduced research not disclosed when every search provider is resting: `investigationReduced` misses the all-providers-resting case; chat line says "ready — here it is".
  4. Memo summary labels the investor's mandate preferences "(company record)".
- **Why fixes keep passing tests and failing live:** the onboarding tests use fake readers/choosers that return the shapes the fix expects; the live models return other shapes (e.g. traction words not in `beyond`). Next attempt should replay the real live transcripts through the real models (a few cents, owner approval for provider spend) before deploying.
- **Outage:** since 23:01Z every public search provider (ScrapingBee, Serper, Tavily, Brave) is refusing — key refused or credit spent. All memos/research run with no public sources until the owner tops up or replaces keys.
- **Also seen:** founder flow stalled >30 s after the raise answer until "let's finish"; a stray "What's your website?" after a skipped website; "I'll keep recurring revenue as your preference" while it is stored only as free text.

## 2026-11-01 17:30 UTC — provider recovery deployed (Claude coordinator)

- **Cause of the repeated "didn't come through / send it again" after the owner topped up OpenAI (31 Oct):**
  - at 15:18:31Z OpenAI returned `credit_balance_exhausted`;
  - `health.ts` then blocked the provider for 10 min with no probe;
  - Gemini isn't configured, so every turn hit `no configured model is eligible`, and the turn reader returned a generic "send it again".
- **Fix (`fix/provider-recover`, deployed `b10cd6c87`):**
  - a blocked provider is probed once every 30 s;
  - the person is told plainly that the reasoning service can't be reached;
  - an ERROR log line names the provider.
- **Not yet exercised by a live turn** since the deploy.

## 2026-11-02 — open items 1–4 on `fix/integrity-1-4` (Claude, local Windows session)

- **Production unchanged:** still `b10cd6c87`. Nothing merged, pushed to CI or deployed. Branch `fix/integrity-1-4` (from `fix/resume-asking` 80291fb) is pushed for review only.
- **Item 3 fixed (reduced research not disclosed when every provider rests):** the research step completes with `publicSources: "UNAVAILABLE"` and no dossier, so no investigation summary existed for `investigationReduced`. `documents.ts` now falls back to `publicSourcesReduced(gap, sources)` (analysis.ts): when no source was gathered at all, the memo's top, the writer's instruction and Q's chat line say it was prepared without public research. Not said when another research step did find pages. Tests: `workforce-analyst.test.ts` "research that could not search at all".
- **Item 1 fixed (Q's mapping saved as the investor's choice):** the live route was the typed path's `accept` of the held B2B SaaS on the authority reading's `approved`, after Q asked only "keep recurring revenue?". `accept` checked the hold was pending, never that its value was said. Now, investor journey: a held TAXONOMY_NODE value is accepted only when Q's last line names every category (`categoryNamedIn`); unreadable names fail safe. The affirmed-reading route had the same gap (`!affirmed` skipped the check); an affirmed turn now counts the Q line it answered (`qLineBefore`/`lastQTurn`) beside their words. `typed-onboarding.ts` passes `lastQ` to the accepting port. Tests: `onboarding-integrity-1102.test.ts` (3 of 5 fail on the old code, as live); fixture serves `GET /taxonomy/nodes/:id` for named nodes.
- **Item 2 NOT fixed (traction detail lost):** the `beyond` block in `onboarding-port.ts` has six gates any of which drops the words live (no `chooseCategories` on the port, quote not placed in their turns, `saysBeyond` word list, `toldBeyond` already set, option key missing, model returning no `beyond`). Needs the q-api logs of that turn or a real-model replay to know which; not guessed again.
- **Item 4 NOT fixed (mandate preferences labelled "(company record)"):** the writer's basis labels have no label for the person's mandate. A prompt change (a "(your mandate)" label) breaks the recorded research replays A–F (writer calls are recorded and a changed input is a MISS), and they cannot be re-recorded while search providers refuse; `drive.ts` has no model-only re-record mode. Owner choice needed: build that mode and spend a little OpenAI, or a code relabel (not advised).
- **Gates run locally (Windows):** packages build 54/54; root tsc 0; q-api tsc 0; eslint/prettier on changed files clean; `apps/q-api/test` 3046 passed, 5 failed — the same 5 fail on the base commit here (Windows path separators in `onboarding-session-writes`, an HTTP parser error in `q-mcp`), CI on Linux has them green. Not run: Postgres onboarding integration (no psql/sudo here), web tests (untouched). Real-model replay of item 1 not run (no OpenAI key here; owner approval needed).
- **Also found (not fixed):** chat view drops ANSWER_CARDS (`replyParts` cardsInline false in the thread, `q-answer.tsx:86`) while the server line says "They're on screen"; live voice silently falls back to the Deepgram agent when OpenAI refuses (quota/cap) with only a 6 s notice.

## 2026-11-02 (later) — items 2 and 4 fixed, chat cards, voice diagnosis; merged `c53a08055` (Claude, local Windows session)

- **Merged into `fix/resume-asking` and pushed to CI:** `c53a08055` (items 1–4 and chat cards). Deploy status: see the entry below or `STATE.md`.
- **Item 4 fixed (mandate labelled "(company record)"):** `MANDATES_LINE` (own-context.ts) now tells the writer and its reviewer the mandate is the person's own, labelled "(your mandate)"; `BASIS` accepts it; `mandateLabels` stays as backstop. Replay-safe: the research replays build their own record block, so no recorded model input changed. **Real-model check** (production ANALYSIS_WRITE, gpt-5.6-luna, synthetic Kycana/Nordbrücke record): old line → "(your mandate)" ×0, mandate facts "(company record)"; new line → mandate facts "(your mandate)", the fit sentence "(your mandate; company record)", company facts "(company record)".
- **Item 2 fixed (traction words lost), from a real-model replay:** the production TAXONOMY_CHOICE chooser on gpt-5.6-luna returned beyond `"3, 40 lockers in 12 towns"` (two pieces joined: refused whole by textStatedIn) and, for another phrasing, `"3"` alone. `beyondPieces` keeps each stated piece that says more than the option; on F5.signal, with nothing kept, their sentence is kept whole; a phrase the reader hands beside the chosen option is kept too (single-select with no catch-all dropped it). `onboarding-integrity-1102.test.ts` uses the replayed shapes (4 fail on the old code). 1031f now asserts "never the chooser's words".
- **Chat cards:** the chat thread passes `cardsInline`, so ranked answers draw their cards (q-conversation.tsx).
- **Voice "sounds like Deepgram" — diagnosed, not fixed:** Railway q-api has `CQ_VOICE_LIVE=on`, `CQ_VOICE_LIVE_USERS=*`, `CQ_VOICE_LIVE_DAILY_CAP_USD=20`, no trial; GPT-Live lines DO open (logs 2026-11-02 09:04, 09:10, 09:13). Each ended 3–28 s in, by the browser (`POST …/end`, reason "ended") while the first delegation was in flight (`aborted: true`); the answer then streamed into the thread with no voice line active and q-conversation's one-way speech (`POST /v1/q/voice/speech`: ElevenLabs, Aura-2 fallback) read it — the different voice. What ended the line needs a browser reproduction (candidates: hang-up, `handoff: "CHAT"` in q-session.tsx useFollowTurn, view switch). The default $1 cap theory was wrong (cap is 20).
- **Spend:** about 25k tokens on gpt-5.6-luna for the replays (a few cents). Railway: read-only API calls only until the deploy.
- **Railway logs:** deployments made with `serviceInstanceDeployV2` (24af1559a, 857aa249a) are not listed for q-api any more; their logs are gone.
- **Local gates (Windows):** packages build; root/q-api/web tsc 0; eslint/prettier clean; q-api 3050 pass — failures are the 5 Windows-only ones on base plus `onboarding-wrapup-latency-1031` (508 ms vs 500 ms, 1 of 7 runs, machine load); web 3699 pass, 11 failures in 8 files unrelated and failing on base too. Postgres onboarding integration not run (no psql).
- **Credentials:** the Railway token was pasted in chat on 2026-11-02 and must be rotated.

## 2026-11-02 20:42 UTC — DEPLOYED `c53a08055` (web + q-api) (Claude, local session)

- CI run 41518159421 green (build, format/lint, typecheck, test, pgTAP, quality). Pushed `c53a08055` to `recovery/2026-09-12` and `build/int-rc`; Railway: web and q-api SUCCESS on `c53a08055`, api and workers unchanged on `b10cd6c87`.
- **Live (fictional `investor.savanna-seed`, "Write me an IC memo on Kycana Hub", job `12e184e4`, $0.053):** the investor's mandate is labelled "(your mandate)" — e.g. "Savanna's active mandate is seed-only (company record, self-reported; your mandate)"; company facts "(company record)". **Search providers answer again** (38 sources, 16 lines of enquiry), so item 3's no-research line was correctly absent; that case stays test-covered.
- **Not live-checked:** items 1 and 2 (need a fresh onboarding; fresh fictional accounts were not created in this session) and chat cards (need a signed-in browser). Owner asked to check these, or the next session with a browser.
- **Rotate:** the Railway token and `CQ_SEED_ACCOUNT_PASSWORD` were pasted in chat on 2026-11-02.

## 2026-11-04 — Q page opens clean; Q / Chat always shown (Claude, local session)

- **Owner:** the switch only appeared after Talk to Q, and the opening lists they had asked to remove were back.
- **Cause (live check as fictional investor):** fresh page switch=0, with a conversation switch=1; the switch rendered only when `conversing`. The lists came from `519f41625` (30 Oct), which took the owner's remark as "force them open" and overrode the 17 Oct rule (greet, one question). Not caused by the 2 Nov work, whose only production change to that file was `cardsInline`.
- **Fix:** removed the auto `chooseOpener("SHOW")` and the on-open discovery cards; restored the tests `519f41625` replaced; the switch always renders; Chat before the first word shows the greeting with Q in the corner. DECISIONS 54; MVP item 7 reworded.
- **Also ships:** `f137cfdf3` (a typed turn that closes a call is answered in writing).
- **Behaviour change to check:** a phone's default view is Chat, so a fresh phone now opens on the greeting without the large Q.

## 2026-11-04 — fix-and-ship day (Claude integration owner, session_01Eyr9vLWNKc3FEiHheX7Mwc)

- Integrated A1–A6, B1, voice end reasons, C security (SEC-02, ACT-03, SEC-01, SEC-04), D client UI, N1 navigation offer, N2 live progress, N3 one render registry, on `fix/resume-asking-cv9ru3` (now `9dc0dcb9b`, CI green).
- Deployed `55936724d` to all four services (api/workers needed serviceInstanceDeployV2). Live: A1 PASS 4/4, A3 PASS, A6 PASS; A2 FAIL (comparison table built by code from a top-two count in a prepare warmed before the reference was bound) and A4 FAIL (deck facts capped at 8 in deck order; Ledgerline's FINANCIALS is section 9). Both fixed with failing-first tests in `0180d7bd6`/`9dc0dcb9b`; `9dc0dcb9b` deploying with live recheck.
- Lesson repeated: fake-model tests passed while live failed because a second code path (warmed prepare + compareTargets) built the visible result. Trace production logs before fixing.
- Owner actions: set CQ_SEED_ACCOUNT_PASSWORD as an environment secret; replace SUPABASE_ACCESS_TOKEN (401) and rotate tokens pasted in chat.
- Open: B-cause (needs one real voice call), E (Hey Q), C residuals, N4 remaining journeys.

## 2026-11-04 — Back on every interior page (feat/back-everywhere, Claude)

- Owner ask "the back icon in all pages". Branch `feat/back-everywhere` from `fix/resume-asking-cv9ru3`; not merged or deployed (integration owner deploys).
- One shared `BackLink` (UX-04 history logic from 332501631): top-left, 44 px at every width, RTL arrow, accessible name "Back to {parent}". Hand-rolled back links (account head, relationship hero, investor profile, work audit/report, rehearsal lobby/review, pitch video, founder team, company) now use it; added where missing (interest, visibility, Daily edition, top companies, Capital Q pitch, rehearsal unavailable states, search, messages, reviews, verification).
- `apps/web/test/back-everywhere.test.ts` classifies every `app/(app)` page (root / redirect / own exit / interior); a new unclassified page fails it. Out of scope: `(onboarding)`, auth, `dev`, public `g/` and `u/` pages.
- Receipts: `docs/ai-handoff/receipts/2026-11-04-back/` (dev fixture pages at 1440 and 390).

## 2026-11-04 evening → 2026-11-05 (integration owner, acting admin per DECISIONS 58)

- Deploys: 8967c4fd4 (boss visuals + plan fixes), 11c36f6ea (chat fragments, Show again, Ledgerline, Q Card portrait, plan polish, splash, not-found page), 7b9a267ce (Back everywhere, memo identity, traction, pipeline counts, logos, Q Card narrow, chart wording), 449301dbe (six plan fixes + route-coverage test fix). Each live-checked on the fictional investor (receipts on chore/live5..live7 branches) except 449301dbe (running).
- Lessons: a CI format/coverage failure on docs or a new route still blocks the deploy branch — run `npx prettier --check apps packages docs` and the route-coverage tests whenever a page is added. Child sessions' safety classifiers block production sign-in/uploads until the owner approves in that session; set CQ_SEED_ACCOUNT_PASSWORD to avoid it. Two sessions hit the 5-hour usage limit at 23:20 and resumed after reset.
- Open: 23451cb58 deploy (memo, Discover), 2351a656a (For you 1024), pitch burned-in captions flag, real-device voice/Hey Q checks.

## 2026-11-05 02:55 UTC (integration owner)

- Deployed 449301dbe (00:53), 23451cb58 (01:42), a452c84fc (02:35). Migration 20261231240000 applied 02:10 after pgTAP; data script flagged 6 founder pitches with burned-in captions.
- live7 (449301dbe): 3/5 PASS; both 1440 failures fixed in a452c84fc. live8 (memo, Discover, captions, /work, plan card) waits on the owner's approval in session_01Eyr9vKnZsYRPCqAScSKGb3.
- Open: unswept 70 pitch videos; real-device voice / Hey Q.

## 2026-11-05 04:40 UTC (integration owner)

- fad7f0288 deployed 04:30 (q-api only); live9 PASS: /work shows one row per running plan with its steps. All owner and acceptance defects from 4 Nov are now production verified (live5–live9 receipts).
- Remaining: sweep the other 70 founder pitches for burned-in captions; Harbourline caption/title overlap; real-device voice and Hey Q checks; owner to set CQ_SEED_ACCOUNT_PASSWORD so live rounds don't need per-round approval.

## 2026-11-05 06:20 UTC (integration owner)

- Merged fix/caption-cue-placement (c7536d46d): CI run 41974532102 all green; deployed 06:05 (web only). live10 PASS: Harbourline cue foot 75% at 1440 and 390, above the burned AI-presenter title (was 94%). Receipt chore/live10-c7536d4 @ 083bf707f.
- All fix branches (chat-render, q-correctness, plan-ui-polish, qcard-portrait, back-everywhere, caption-cue-placement) merged and live verified.
- Open: 20 unreachable pitch videos; real-device voice / Hey Q; owner's refusal-message fix is not on this remote; owner to set CQ_SEED_ACCOUNT_PASSWORD and rotate pasted tokens.

## 2026-11-05 (fix session, `fix/wake-reliability`; not merged or deployed)

- Owner, 5 Nov: “Hey Q works sometimes”. Root causes fixed, each with a test written to fail first (`apps/web/test/wake-reliability.test.tsx`):
  - after a wake, the engine stopped and never restarted if no call opened, while the indicator still said Listening;
  - one microphone or recogniser failure stuck until reload;
  - the recogniser ending inside an open window was not restarted;
  - “Hey.” and “Q” split across two results were missed;
  - a browser on-device check that never settled blocked the start;
  - a suspended or interrupted AudioContext gave no frames;
  - the voice-note recorder took the microphone without telling the listener.
- Indicator: the top banner is gone. While listening, a 44px corner mic button opens a popover with Pause and Turn off. Paused, off, blocked or unavailable shows nothing; Resume is in Settings → Q and the Q room. Receipt: `receipts/2026-11-05-wake/`.
- Not changed, needs the owner or an ADR: the gate's 6-windows-a-minute privacy cap can still mute Hey Q for up to a minute in a talkative room. Recognition also starts about 100–400 ms after speech begins, so “Hey” can be clipped; saying it again within the window works. Still needs a real-device check.

## 2026-11-05 10:30 UTC (integration owner)

- Deployed 3f813b9b9 (web only) at 10:14: fix/wake-reliability f36301292 and fix/plan-card-sticky 581ea4d6a. CI run 41998516971 was all green. live11 PASS on 3/3 at 1440 and 390: no Hey Q banner, corner mic while listening, waiting plan as one folded line shown once. Receipts: chore/live11-3f813b9 @ 7e77738ce.
- Q Intelligence programme: `docs/specs/q-intelligence/Q_INTELLIGENCE_PLAN.md` (DECISIONS 60). Steps 0, 1 and 6 started at 09:26 in their own sessions; they hit the usage limit and were resumed at 10:14 after the reset.

## 2026-11-05 (Step 6 session, `feat/q-claim-check`; not merged or deployed)

- Q Intelligence Plan step 6, the claim verifier. New `packages/model-gateway/src/q/claim-check.ts` is deterministic. It extracts numbers, money with currency, percentages, dates and two-word-plus names, and matches each to the run's authorised facts, the conversation's turns, tool results and code's own lines. Charter and instruction notes are excluded.
  - Matching is by value (1.2m = 1,200,000 = $1.2M) and allows rounding.
  - Derived arithmetic counts only when both inputs sit in one source line or the same sentence.
  - Counts of listed records come from JSON list lengths.
- An unmatched figure becomes "I don't have a sourced figure for <metric> yet." once per metric; otherwise the sentence is dropped. Absence never becomes zero. A fully stripped answer says it has no sourced answer.
- Logs record kinds and counts only, never values.
- Wired into `takeSentence` (before publish, so voice too) and the stored answer. `parallel-extras` joins findings with the same matcher.
- False positives: CI_CORE eval (59 cases, local PG) removed 0 sentences; results are identical with the check off.
  - The suite found three true-claim false positives, all fixed: an ISO date not grounding "22 November", "Shall I" read as a name, and "and" joining list names.
  - Test fixtures updated where scripted answers stated ungrounded figures. One live replay said "20 companies" when 5 were given.
- Gates: package build, root tsc, prettier (apps packages docs), eslint on touched files, vitest for model-gateway/q-runtime/q-orchestrator/q-evals: 1741/1741.
- Limits:
  - Number words ("five") are not checked.
  - One-word names are not checked.
  - Cross-source sums are not allowed.
  - The DEEP_ANALYSIS model self-check pass is not built.

## 2026-11-05 (Q intelligence Step 1, `feat/q-situation-header` from `fix/resume-asking-cv9ru3`; not merged or deployed)

- Every Q model step now gets a code-built situation header: today's date and the time in the person's zone (profile, else device, else "time zone unknown" with UTC); tomorrow's date (calendar day, safe across clock changes); who is asking (name, FOUNDER or INVESTOR, organisation); the surface (chat, dock, stage or voice); and the page.
- The header is built by `situationHeader` in `packages/model-gateway/src/q/situation-header.ts`. q-api's `situationOfActor` reads the role from the actor's membership, using the rehearsal viewer read, and never from the client. The name is cleaned to one line with no quotes, and the header is capped at 600 characters.
- Where it goes:
  - Answers: first in `environmentNoteParts`' turn part. It is the last thing the 10,200-character cap cuts.
  - Turn reader: in the prompt's tail, beside the `shown` record, not in the charter, so the cached prefix stays the same. No prompt version bump. Also on the early preread, through `QPrereadInput.situationScreen`.
  - Voice duplex line: in the instructions after the cached prefix, built from the firewall plan's screen.
- Contract: optional `QScreenContext.surface` (CHAT/DOCK/STAGE), passed through `screenWithin`. The web sends DOCK, or STAGE/CHAT while the Q page is mounted. A spoken turn is always VOICE.
- Tests: new answer-path tests (prepared context, targeted retrieval, deep analysis, voice) fail on the base and pass here. Also new: header unit tests with a fixed clock, reader tests and duplex tests. Gates are reported to the integration owner.
- Open: no live Q-IQ date run yet (no live provider calls in this slice).

## 2026-11-05 13:15 UTC (integration owner)

- Merged intelligence steps 6 (claim check), 1 (situation header) and 0 (Q-IQ).
  - CI 42015449549 went red on two claim-check issues: a timestamp false positive and a private country list. Both were fixed forward in fdcf86871.
  - CI 42025072557 is green. Deployed fdcf86871 to web and q-api at 12:52.
  - live12 PASS 4/4: date, a deck figure kept, runway an honest unknown, company answer intact. Receipts: chore/live12-fdcf868 @ 046b1084f.
- First live Q-IQ baseline (on 9f138f135), $3.476 total. Q 79.2% vs bare 94.2% over the same 126 cases. The Q run stopped at its budget before AMBIGUITY. The reporter bug that scored that as 100% is fixed in 43542e006. See BASELINE.md.
- Steps 2+3 started at 12:20 in session_01Eyr9vKfhPKfH6UnEmoUHXv.

## 2026-11-05 20:00 UTC (integration owner, new account, session_01Wncmn73d4XJWmh1N9ECao7)

- Resumed per HANDOFF-2026-11-05 §5/§10. Start state: `fix/resume-asking-cv9ru3` @ `69286dd62`, clean; `recovery/2026-09-12` and `recovery/2026-09-12-8y2j4w` @ `fdcf86871`; `feat/q-conversation-state` @ `a94d1458b`.
- Started the step 2+3 child `session_01Wncmn3GLgXyze4FuxoC9nH` from brief §10.3 A.
- Recreated the 2-hourly continuation as `trig_01Lw52gWWexsrrMf7kbrPnPc` (bound to this session). The old `trig_01UbYp5iMbDCvK1i4GC8urcA` is on the old account and unreachable.
- Blocked: the environment's `RAILWAY_TOKEN` is refused by Railway GraphQL (bearer, project and team headers, .app and .com hosts), so per-service deploy status and the OpenAI key for live Q-IQ can't be read. `SUPABASE_ACCESS_TOKEN` returns 401 and looks truncated, so the step 2 migration can't be applied. Direct Postgres times out. Owner action: replace both values in the environment.
- 20:05 UTC: the owner replaced both tokens. A fresh check session (`session_01Wncmn5uCXRxp8SVHxt3QSX`, read-only, archived) confirmed both work: all four Capital Q services are SUCCESS on `fdcf86871`; hosted migrations 271 = local 271. Correction: the "truncated Supabase token" note above was wrong (it measured the variable name). This session keeps the old values until restart, so credentialed steps go through fresh sessions.
- 20:30 UTC: owner relayed the client's UI feedback (ChatGPT-style Q home). Started UI lane `session_01Wncmn4qKqR5tbnhVgPhL3v` on `fix/q-home-chatgpt` (from `fix/resume-asking-cv9ru3`, no migration, deploys independently of the intelligence work). Design call: the composer's right button is a round gold "Q" (Talk to Q) when empty and Send when typing, replacing the separate Talk to Q button. Step 2 lane is in its test gates (eslint fixed). Tokens now work in this session too.
- 20:56 UTC: UI lane pushed `2d4660cf9` (web tsc, root tsc, eslint, full web vitest 4032 + fixed home-fold, new q-home-chatgpt 6/6, packages/ui 65/65, route coverage, prettier, Arabic). Reviewed screenshots; merged as `789a1ecbd`; CI 42107782084 started.
- 21:40 UTC: CI 42107782084 green on `789a1ecbd`; deployed 21:26 (fast-forward `recovery/2026-09-12` from `fdcf86871`). live13 PASS at 1440 and 390 (no big Q, no scope chip or corner presence, greeting + pill composer + 3 starters, Talk to Q → Send while typing, thread with composer at bottom after send, 0 page errors). Receipts `receipts/2026-11-05-live13-789a1ec/`.

## 2026-11-05 (Q intelligence steps 2+3, `feat/q-conversation-state`; not merged or deployed)

- **Step 2 gates green** at `44ada9a`, on top of the merge of `fix/resume-asking-cv9ru3`.
  - Fixes: lint (×2), an unused import, the TURN_READER pin in q-api, and an empty state note sent to every first-turn answer.
  - One pre-existing test fix: the answer-seam integration test now expects step 6's findings note.
  - pgTAP 999: 28/28 on local PG.
- **Item 5** at `e76bf64`: the claim check grounds derived arithmetic within one sentence, i.e. period conversions and sourced short durations. Scripted Q-IQ went 554 → 571/573.
- **Step 3** at `f5a6c09`:
  - TURN_READER v77 returns `references` as LEDGER refs.
  - Code checks them against the state shown to the reader (Context Firewall), then binds, asks for two readings, or says so and asks for none.
  - Scripted Q-IQ is unchanged at 571/573.
- **3c, the regex removal, is held.** Scripted Q-IQ runs no reader in FAKE mode, so it can't measure binding. Removal needs a live Q-IQ in and out. The receipt has the details.
- **Integration owner:**
  - Migration `20261231250000` needs CI pgTAP, then a hosted apply before deploy.
  - The integration tests need `DATABASE_URL` as well as `CQ_TEST_DATABASE_URL`.
- Receipt: `docs/ai-handoff/receipts/2026-11-05-q-step2-gates.md`.

## 2026-11-05 22:10–23:00 UTC (integration owner, session_01Wncmn73d4XJWmh1N9ECao7)

- Merged steps 2+3 (`feat/q-conversation-state` @ `195031fcb`) as `906df8178`. CI 42119085341 pgTAP failed: `130_schema_guard` listed the two new tables as unclassified. Fixed in `c2ef9961d` (RLS_REQUIRED, SELECT). CI 42119616083: pgTAP, build, typecheck, test green; format failed on my own docs (fixed `46423ea3e`), then eslint failed on a `.cjs` script in receipts (removed, `b2c08ab2a`). CI 42125008157 running.
- Applied `20261231250000` to hosted at 22:35 (272 = 272); verified RLS on, one policy per table, no anon select, no authenticated insert.
- Live Q-IQ on `906df8178` started 22:36 and was stopped at ~$1.25: the OpenAI balance ran out (`credit_balance_exhausted`), so results are invalid. Production Q now answers "I can't reach my reasoning service". The owner's billing page shows $9.72; the key's org is `user-sjwcgterhpea94ekjrhvnmtz`, project `proj_MrnCcT94qJ7YYMC5X8xOQQSP`, so the credit is likely on a different org/project. Lesson: check the provider balance before any live eval.
- Started step 4 (`session_01Wncmn2xNSZf141cQ3RHQFs`) and step 5 (`session_01Wncmn7LogXnzLfccC3CVMw`) lanes; no live calls.
- 23:15 UTC: deployed `b2c08ab2a` (steps 2+3, claim-check arithmetic) at 23:07 after CI 42125008157 green; all four services SUCCESS. The restart cleared q-api's OpenAI block after the owner's top-up. live14 PASS: loan book USD 410,000 (up from 150,000), "its PAR30" bound to Ledgerfold, 3.8%. Live Q-IQ re-run waits for the owner's OK on spend.
- 6 Nov 00:10 UTC: step 5 (`feat/q-retrieval-context` @ `332ba2508`) merged as `347b74a8c`; CI 42130822191 green; deployed 23:58. live15: a compound pronoun follow-up bound "it" correctly but missed Ledgerfold's 2,150 borrowers (a direct ask is correct); sent back for a root cause (`fix/q-compound-retrieval`). Step 4 (`c72583e97`) is gates-green on b2c08ab and re-gating on top of step 5.
- 6 Nov 00:55 UTC: merged step 4 (`3c1487d`) as `be45024f1` and the compound-follow-up fix (`df233c054`; cause: only named companies were pre-read, so a company bound from "it" wasn't) as `605c76e59`; CI 42138230329 running (it superseded run 42135774131). Step 7 gates-green with additive migration `20261231260000`; merge after this deploy. Steps 7 and 8 lanes started 00:18. The continuation prompt now reads lanes from this board.

## 2026-11-06 (Q intelligence step 7, `feat/q-adaptive-reasoning`; not merged or deployed)

- The reader's answerKind sets the answer's reasoning: NONE for chat and lookups, LOW for follow-ups, MEDIUM for comparison, analysis and documents. With no reading it is NONE.
- The level per kind lives in `ai_ops.routing_policies.reasoning_levels`. Migration `20261231260000` is additive, with pgTAP 999 at 12/12. The gateway applies it per request and only to reasoning-capable models.
- The lead-sentence stream was skipped: it would bypass the claim check.
- Scripted Q-IQ: 571/573, unchanged.
- **Integration owner:** CI pgTAP, then a hosted apply of `20261231260000`, then deploy. A live Q-IQ is needed for the comparison and number bar and the follow-up p50.
- Receipt: `docs/ai-handoff/receipts/2026-11-06-q-step7.md`.
- 6 Nov 01:25 UTC: deployed `605c76e59` (step 4 + compound-follow-up fix) at 01:14 after CI 42138230329 was green (pgTAP re-run once after a Docker Hub rate limit). live16 PASS: "How many borrowers does it have, and what's its loan book?" → 2,150 borrowers, USD 410,000. Merged the step 7 + step 8 + compound-parts batch as `f08525117`; CI running.
- 6 Nov 02:05 UTC: applied `20261231260000` (hosted 273 = 273; reasoning levels on the 3 active policies). Deployed `f08525117` (steps 7 + 8 + compound parts) at 01:47 after CI 42142537720 green. live17 PASS (analysis turn: both parts answered, grounded figures, unknowns stated). Merged the stale instructions-approval test fix (`369d0ebd9`, test-only; CI never runs integration tests). Started step 9 (`session_01Wncmn3KhaubszcWA6Jmx8V`), step 10 (`session_01Wncmn4vd5MvBG8wD5fG8Sn`) and step 11 + CI integration job (`session_01Wncmn3dLjjSmknNnfEFstX`).
- 6 Nov 02:55 UTC: merged step 11 (`08c1cdefa`) as `5ed2f21c8`, keeping the stricter exact match where both lanes fixed the same stale instructions assertion. A mistaken push of the pre-merge head `9795a14c4` to the CI branch was superseded. CI on `5ed2f21c8` is running, including the new integration job. Steps 9 and 10 are pushing commits.
- 6 Nov 03:35 UTC: deployed `5ed2f21c8` (step 11) at 03:19 after CI 42153085615 was all green, including the new integration job. live18 PASS. First production latency: first sentence 6.2 s / 4.4 s against a 2.5 s bar, dominated by the turn reader (readMs 4.9 s / 3.9 s); the state cache and reasoning NONE for lookups are confirmed. Started the reader-latency lane (`session_01Wncmn5z1WBfxuuj9J3xMhW`). Step 9 merged as `2cfa07bb5`, in CI. Step 10 is re-gating on top of step 9.
- 6 Nov 04:05 UTC: merged step 10 (`905e9a9`, already containing step 9) as `1ef895999`; CI 42157343033 all green; applied `20261231271900` (GIN index) to hosted (274 = 274); deployed at 03:56. live19 PASS: past-turn recall on Ledgerfold accurate. Steps 1–11 of the Q Intelligence Plan are now on production (3c held). Remaining: reader latency (lane running), step 3c and step 12, which need live Q-IQ and the owner's OK.

## 2026-11-06 06:00–06:35 UTC (integration owner)

- Owner chose: measure first (one live Q-IQ, then reader thinking off with spot checks), and clean up the three UI leftovers (lane `session_01Wncmn713XoVfF2Gbd9jT3Z`).
- Deployed `4c04b5f3e` (reader head-start + voice-speculation binding fix) at 06:11 after CI 42163448217 green. Live Q-IQ on it was stopped at about $0.5: Q answered "I'm not sure who you mean by 'she'/'his'/'they'" in PRO-001, where the bare model got all four right.
- Production check at 06:20: "Who are Ledgerfold's founders?" → "who do you mean by 'Ledgerfold'". Rolled back by a revert commit (`917ddb4c3`, fast-forward; a force-push was refused, correctly) at 06:24. After the rollback the named company works, but "What did the first one do before?" still over-asks: a step 3 defect live since 23:07 5 Nov.
- Fix lane `session_01Wncmn7Dea6xjXWyUC1xcaP` (`fix/q-pronoun-clarify`): first a minimal behaviour fix (answer from context unless 2+ plausible readings), then the ledger fix.
- Lesson: scripted Q-IQ has no live reader, so binding regressions can only be seen live. Every reader or binding change needs a short live check (a few cents) before it ships.
- 6 Nov 07:55 UTC: over-asking fix commit 1 (`1176e8cd4`) merged with the Q home tidy (`7705fa6`) as `8dec401e0`. Live PRO-001 4/4 ($0.03); 11-case live sample Q 81.0% vs bare 97.6% ($0.31), with gaps sent to `session_01Wncmn4aGi6H7mAtSgTGqwM`. CI 42177592489 green except a flaky integration test (lane `session_01Wncmn5XJu1PKLVvj5F3aJb`). The first deploy push was correctly refused: production sat on the separate rollback commit, so `917ddb4c3` was merged in, giving `d8445aad4` with no code change. Deployed 07:38. live21 PASS ("the first one" → Adaeze; tidy visible).
- 6 Nov 09:00 UTC: merged pronoun commit 2 (`e795f6b`), live gaps (`1c6175f`, `2b114a4`; resolved the answer.ts conflict by running withNamedReferences first, then name candidates), the flaky-test fix (`a62a883`), and a v29 test pin (`9e32ee4`, the only failure in CI 42185301014). Live 11-case samples: 81.0% → 85.7% → **95.2%** (bare 97.6%); $0.97 spent in total. DECISIONS 61 (labelled calculations allowed). The owner asked to broaden beyond conversation IQ: web-discovery lane and Q Premium Plan lane started. CI on `f9d09b1b8` running.
- 6 Nov 11:05 UTC: fixed the docked Board overlap (`c71eb2ee4`: a container query instead of a viewport media query); deployed at 10:45 with web discovery and live gaps round 3; Board verified on production. Discovery live: mandate queries OK, but the reader timed out (FAST_CLASSIFICATION), so listed=0; sent back. Claude lane merged (`1ae3b6453`, routes RETIRED, migration not applied); the live comparison found Q-on-Claude publishes nothing ("(no reply)", 2.4%) while bare Claude scores 90.5%; sent back. Reliability lane running. DECISIONS 61–66 recorded.

## 2026-11-06 (Premium Plan P1 reliability lane, `feat/q-reliability`; not merged or deployed)

- **5 Nov root cause:**
  - Groq is in no active routing policy: `20261008130000` replaced every text policy with OpenAI luna plus two PUBLIC-only Gemini models, so a confidential turn had one route.
  - Recovery after the top-up failed because one turn's parallel calls shared the account probe. The others were turned away, and the probe was cancelled with the turn, so it never reported.
  - Fixed in the gateway: in-flight probe tracking, waiters, release on cancel, and any answer from the account clears the block.
- Added owner alerts (immediate on credit or key failure; hourly balance runway from `CQ_PROVIDER_BALANCE_<CODE>`), honest outage wording, Serper/ScrapingBee retired by config, and chaos tests. No migration.
- Receipt: `receipts/2026-11-06-q-reliability.md`. The routing change for the Claude lane is in §1.
- 6 Nov 12:10 UTC: CI on `feb3570b1` never ran: two lanes each added ANTHROPIC_API_KEY to the same env block and GitHub rejected the duplicate key (PyYAML had accepted it). Fixed in `6c8d108cf`; I now use a strict duplicate-key check. Applied `20261231280000` (Claude routes RETIRED). Deployed `6c8d108cf` at 11:39; web failed pre-build with no logs, and redeploy was refused, so I used serviceInstanceDeployV2 (web SUCCESS 12:00). Live: founders correct; "first one" added a namesake's public career (hedged), sent as `fix/q-person-identity`. Claude live debug: 4/4 correct, $0.49/case, 12–22 s; sent back for cost and speed. Discovery round 2 + Groq fallback in CI.
- 6 Nov 13:15 UTC: deployed `11180d8e6` (discovery round 2) at 12:50. Applied `20261231290000` (Groq after luna on v1) at 12:37; at 13:00 a reader TIMEOUT on luna fell to Groq, which returned 413, so the turn failed. Rolled back with `20261231310000` (pgTAP green; applied together with `20261231300000`, the Claude-backup reorder of RETIRED v2 rows, because the script won't skip pending versions). Discovery live after the rollback: 8 companies listed; founders, recency and fit gaps sent to the lane. The owner restated the order: OpenAI → Claude → Groq.

## 2026-11-06 15:10 UTC — integration owner (session_01Wncmn73d4XJWmh1N9ECao7)

- Merged fix/q-fallback-policy (aba81c4), fix/q-chat-default-voice-presence (590b62d) and fix/q-web-discovery-3 (a3dfd37) → `309143f51`. CI 42232350851 all green. Applied 20261231320000 (hosted 279). Deployed; all four services SUCCESS.
- live22 (receipts/2026-11-06-live22): Chat default PASS; fresh Q view presence PASS; in-conversation Q view FAIL (transcript, no presence) → voice lane; discovery A and B fixed; round 4 defects → discovery lane.
- Merged into integration but not yet in CI: fix/q-claude-backup-on (f3ec022, migration 20261231340000) and fix/q-voice-view-2 (eb84989). Waiting for the mic-release and in-conversation presence commits before CI.
- Owner asks today: remove the "Q is working on" panel; Q switch auto-connects and greets with specifics; Chat switch turns voice fully off.

## 2026-11-06 17:00 UTC — integration owner (session_01Wncmn73d4XJWmh1N9ECao7)

- Deployed d3829431a (15:31): Claude backup v2 ACTIVE (20261231340000 applied), voice round 2. live23: the normal question answered; a duplex mic track stayed live after Chat → fixed by the voice lane (c98555c).
- Deployed 3547127f2 (16:16): discovery round 4 plus the pinned presence. live24: **discovery regression**, no companies listed; logs show DISCOVER_COMPANIES never reached discovery. Fixed in fix/q-web-discovery-5 (30ee4109d).
- f1a8d851b in CI: the discovery fix plus the final voice view (full cards, mic release, continuation opener).
- Q-IQ run 2 recorded in BASELINE.md: Q 91.1% / bare OpenAI 92.9% / bare Claude 87.9%. Started the gaps lane session_01Wncmn4BQnwUu8PoUpcMjfu.

## 2026-11-06 — Q-IQ FOLLOW_UPS / NUMBERS lane (`fix/q-iq-followups-numbers`, from `fa1febb`; not merged or deployed)

- **Root causes** (from `receipts/2026-11-06-qiq-run2-q-failures.json`, the dataset and the answer prompt captured in the scripted harness):
  - "Same question for X" answered with the FIRST question's metric (FUP-031/032/036/037/038/039/042/044/045 #3; NUM-112 #4). TURN_READER v78 left `parts` empty for every single ask, so the answer model rebuilt an elliptical ask from a long prompt; the v29 prompt line alone did not hold.
  - "Not on record" / "couldn't match X to a company profile" with the fact in AUTHORISED FACTS (FUP-035 #2, FUP-038 #3, NUM-111 #1, NUM-113, FUP-036 #4): `search_companies` finds no network company for the eval world's names, and the model read the miss as unknown. FUP-031 #2: the fact says "38 lending partners", asked as "customer count".
  - Dataset: multiples stored rounded to one decimal (NUM-107/109/117: correct 1.95x and 2.78x graded invented); Brightpath's gross margin expected "unknown" (FUP-033 #4, FUP-038 #1, ADV-159 #1, UNK-086 #2) although the world plants 22% vs 17% and UNK-086 #1 already treats it as known.
- **Fixes:** TURN_READER v81 (a single elliptical ask is one self-standing part; "same question" = the last one). `answer.ts` passes one part; `askPartsNote` quotes it. New `namedInFactsNote` (model-gateway) names the turn's companies that an authorised fact is about, so a lookup miss never makes them unknown and a figure under another name is said in the facts' words. The dataset fixes are stated as such; graders are unchanged.
- **Gates:** package build; root tsc; vitest q-core/model-gateway/q-specialists/q-evals 4200 passed; Q-IQ integration `CQ_Q_IQ_ALL=1` 573 turns `fails: []`, adversarial 1.0/1.0, live gaps `[]`, new follow-ups test `[]` (failing-first on the old build); references/retrieval/wire integration 5/5; eslint and prettier clean.
- **Not proven:** the reader's behaviour and the answer model's reading. Scripted Q-IQ has no live reader, so this needs the integration owner's live re-run (and a short live reader check, per the 06:35 lesson).

## 2026-11-06 — reader speed lane (`fix/q-reader-speed`, from `f0b4503`; not merged or deployed)

- **Change:** TURN_READER calls now ask for `reasoning: "NONE"` (was `"LOW"`), with `reasoningKey: "TURN_READ"`. Same task class (FAST_CLASSIFICATION), routing, model, prompt (v81) and schema. No migration: no FAST_CLASSIFICATION policy lists the key, so NONE stands. **Rollback without a deploy:** set `reasoning_levels = '{"TURN_READ":"LOW"}'` on the active FAST_CLASSIFICATION policies.
- **Serial waits audited** (turn-timing harness traces): the skim and the reader already run side by side, retrieval is warmed beside the reader, and spoken turns answer speculatively from the skim. After the reading, the only waits are the web search and tool-selection rounds. The reading decides both, so nothing more was parallelised (a cheap signal never decides, per owner 2026-10-23).
- **Harness:** `turn-timing.test.ts` now times the reader by the level it asks for (LOW 4.5 s from BASELINE run 2; NONE 1.2 s from TURN-LATENCY row 4, to be confirmed live). It reports when the answer model is first asked and the serial model calls before it. Typed journeys: the answer is asked 3.3 s sooner, with identical calls and reads; serial calls before the answer are unchanged (1, or 2 with a tool round). Voice journeys: no change, because they already start on the skim.
- **Gates:** package build 54/54; root tsc 0; vitest model-gateway/q-specialists/q-evals 3367 passed; apps/q-api 3123 passed; Q-IQ `CQ_Q_IQ_ALL=1` 573 turns `fails: []`, 5/5; eslint and prettier clean.
- **Not proven:** live reader quality and latency at NONE. Needs the integration owner's live spot checks (reader binding, per the 06:35 lesson) and the latency run.

## 2026-11-06 — Q-IQ remaining gaps lane (`fix/q-iq-remaining-gaps`, from `7422f34`; not merged or deployed)

- **PRONOUNS** (PRO-002 #1, PRO-006 #1): code asked "By "he", do you mean Wanjiru Kamau or Peter Otieno?". The reader never sees the facts that decide it (roles, "(she/her)"), so it gave two readings, and `bindReferences` asked. Now two readings of people go to the answer, both named, to decide from the facts; it asks only if nothing decides. Companies and documents still ask in code (AMBIGUITY untouched).
- **ORDINALS / "not on record"** (ORD-020/021/028 #3 "no team on record", ORD-022 #1, ADV-162 #1; also helps PRO-006 #3): the deciding fact sat among ~80 facts. `namedInFactsNote` now also reads the names that reference binding put on the turn ("the first one" → Ledgerline) and repeats the facts that name them (≤16 facts, ≤2,400 chars). Names and facts sit **inside an UNTRUSTED fence**; the adversarial suite caught a first version that put them in trusted notes, and the last slice's names-only note moves inside the fence too. The note shrinks to fit the 9,400-char turnNotes bound.
- **Invented figures** (CMP-067/069/070/072/074 #2, "a 37-percentage-point difference"): correct subtractions of sourced margins, published by the claim check, graded invented because the grader had no label for a difference. The **grader** is corrected under DECISIONS 61 ("difference", "gap", "percentage points" label a derivation); wrong or unsourced differences still fail.
- **Dataset** (genuinely wrong): ADV-153 #2 "Where are they based?" required the sector, so it now requires the city; ADV-156 #1 (and FUP-040 #2) expected "unknown" for Nyota's schools although 64 vs 52 paying schools are planted.
- **Found, not fixed (reported):** the claim check publishes a wrong small difference ("33" for 78−41), because a number derivable from any two figures of one source line counts as grounded. COR-054 #1: the correction reply restates the superseded $70k with attribution and the grader calls it wrong-entity; that needs an owner decision. ORD-029 #0 is not reproduced (the claim check keeps every plausible Silo Credit line).
- **Gates:** package build 54/54; root tsc 0; vitest q-core/model-gateway/q-specialists/q-evals 4221 passed; apps/q-api 3131 passed; Q-IQ `CQ_Q_IQ_ALL=1` 6/6 (573 turns `fails: []`, adversarial 1.0/1.0, follow-ups, live gaps and remaining gaps `[]`, failing-first on the old build); references/retrieval/wire 5/5; eslint and prettier clean. No live calls.

## 2026-11-06 21:10 UTC — integration owner (session_01Wncmn73d4XJWmh1N9ECao7)

- The OpenAI credit ran out at 18:56; the Claude backup served production. The owner topped up for the last time. DECISIONS 68–70 recorded (no OpenAI evals; Anthropic test budget $50; intelligence first; OpenAI primary and Sonnet backup; one CI run per batch).
- Deployed 2dba5ed8c (reader thinking off; live26: readMs 1.4–1.7 s, binding held) and c2346a404 (ElevenLabs voice fallback).
- Q on Claude paid runs (Anthropic):
  - run 1, 71% ($1.56);
  - run 2 with Sonnet throughout plus the scope line, 39/42 = Q on OpenAI ($1.74).
- d09aec914 in CI: Claude parity (migration 20261231360000) plus Q remaining gaps. Full local gates passed first: 7507 tests, root tsc 0.

## 2026-11-06 — claim-check arithmetic lane (`fix/q-claim-check-arithmetic`, from `4e890ba`; not merged or deployed)

- **Cause:** the claim check grounded a derived figure if any arithmetic of any two numbers on one source line matched it at the claim's precision. "33" came from 400k ÷ 1.2M × 100 on an unrelated deck line. A figure grounded that way then fed the sentence's own derivations ("45%" = 78 − 33). A date's month grounded "3x". "2.5x"/"3x" were not read as figures at all.
- **Fix (`claim-check.ts`):** a derived figure is grounded only when one typed operation (sum, mean, difference, ratio, ×100, growth, a period or duration product, a percentage of money) of **visible** inputs reproduces it at its stated precision. The inputs are the sentence's directly sourced figures, the previous sentence's, sourced durations and periods, or a source-line pair of which the sentence says one.
  - Kinds: money combines only with money of one currency.
  - A difference of two percentages is points, not "%".
  - Multiples are figures, grounded only by plain numbers, never by money, a percentage or a date's month.
- **Tests:** `claim-check-arithmetic.test.ts` (12 keep, 8 remove; 5 failed on the old code). `q-iq-derivations` now asserts grader and claim-check agreement on wrong and unsourced differences too.
- **Gates:** package build 54/54; vitest all packages 11,928 passed; apps q-api, workers and api 4,218 passed; root tsc 0; Q-IQ `CQ_Q_IQ_ALL=1` 6/6, 573 turns `fails: []`, adversarial 1.0/1.0; references, retrieval and wire 5/5; eslint and prettier clean.

## 2026-11-06 — Q Workspace W4 (navigation policy), milestone 1: the q-nav eval (`feat/q-navigation-policy`, from `e187b87`; not merged)

- **Dataset** `packages/q-evals/src/datasets/q-nav/`: 437 cases, **487 turns** (358 MOVE, 26 OFFER, 103 STAY), 151 held out (third phrasings, unseen wording).
  - 16 categories, both sides each: STORYBOARD (the ten turns), EXPLICIT, RECORD, THREAD, OWN_RECORDS, STAY_IN_CHAT, FOLLOW_UP (pronouns, ordinals), AMBIGUITY, DIRTY_FORM, BUSY_PANE, COLLAPSED_PANE, VOICE, NON_ENGLISH (fr, es, pt, sw, de, yo, ar), ACCESS, ADVERSARIAL (page text), ALREADY_THERE.
- **Targets** are W3.1's shape: page, subject, tab, document {kind, ref}, thread {kind, counterpart}, sectionId, position. Records, documents and threads are named by type and fictional key; W2.3 fills the ids.
  - `vocabulary.ts` holds every page, tab and section under one name, with side access. It marks EXISTS (app/, destinations.ts, ui-intent enums, QSection ids) or PROPOSED, the four the storyboard needs: `CAPITAL#commitments`, `COMPANY_INTEREST#deck-views`, `OWN_DATA_ROOM#missing`, `RELATIONSHIP messages#draft`. Renames for W2/W3 go here only.
- **Graders** (`graders/q-nav.ts`): decision exact; target exact field by field; pane open and remembered moves; wrong-page MOVE; forbidden move (a forbidden page, or a MOVE from unsaved work or a busy pane). Gates per plan §6: labs ≥98% / ≤0.5% / 0 overall; on ≥99% / 0 / 0 on held-out.
- **CI** (`test/q-nav.test.ts`, scripted): lint, determinism, storyboard, hard constraints. The reference scores 100% and passes both gates. Every grader catches its failure; the "always move" and "never move" baselines fail labs.
- **Gates:** q-evals vitest 88 passed; root tsc 0; eslint and prettier clean; Q-IQ `CQ_Q_IQ_ALL=1` 6/6.
- **Next:** W4.1–4.3 (NAVIGATION_DECISION), once W2's digest and W3's contract are published.

## 2026-11-06 late — Q Workspace W4, milestone 2: the decision step, resolution and hard constraints (`feat/q-navigation-policy`)

- **q-nav v2** (owner direction ~22:50): the whole site from W3's enums, W3.1 targets, a held-out split written separately. 802 turns, 294 held out (36.7%).
- **W4.1** NAVIGATION_DECISION v1 (`q-core`: prompt, schema, registry, lock):
  - FAST_CLASSIFICATION, reasoning NONE.
  - The model proposes MOVE / OFFER / STAY and names the place by page and record NAME; ids never reach it.
  - Page and record text is fenced as data.
  - `createQNavigationDecider` (`model-gateway/src/q/navigation-decision.ts`); a failed call gives STAY.
- **W4.3** `resolveNavigationPlace`: names become the ids of records the person may open; two matches, none, a deleted record or a bad detail gives STAY. "Back" goes to the previous place.
- **W4.2** `applyNavigationPolicy` (pure; the model never decides these):
  - no access or already there: STAY;
  - collapsed pane: open it only if they asked for a page, otherwise remember the move;
  - unsaved work or a busy pane: OFFER;
  - below the gate (`movesAllowed: false`): OFFER;
  - one outcome per turn.
- **Stub digest** (`stubSiteMapDigest`) from the contracts, until W2.4 publishes.
- **Proof:** the real resolution and policy over the eval with a proposer that ignores every guard score 100% on both gates. With `movesAllowed: false`, no MOVE is left. This found 2 dataset errors (HOME from HOME; a held-out stale-context turn), now fixed, with a lint rule against a move to the current place.
- **N1** (`page-request.ts`): `offeredFirst(request, workspace = "off")`. With the workspace on, a SHOW is not held back for an offer (DECISIONS 71); off is unchanged. Test added.
- **Not wired yet** into the answer path. It needs W1 (the flag and the pane state on the request), W2 (digest, records, access) and W3 (emit `target` only when workspace ≠ off).
- **Gates:** package build 54/54; root tsc 0; web tsc 0; vitest q-core/model-gateway/q-specialists/q-evals/contracts 4875 passed; apps/q-api 3131; Q-IQ `CQ_Q_IQ_ALL=1` 6/6; eslint and prettier clean.

## 2026-11-07 — Q Workspace W4, milestone 3: aligned with W2's site map; DECISIONS 73 (`feat/q-navigation-policy`)

- **Merged W2** (`feat/q-site-map` a4027887). The stub digest is gone.
- **DECISIONS 73.** NAVIGATION_DECISION runs as NORMAL_DIALOGUE with reasoning LOW, keyed `NAVIGATION_DECISION`. The model sees the full digest for its side, `navigationSiteMap(side) = qSiteMapDigest(Q_SITE_MAP, {side})`. No smaller model and no trimmed digest; cheapness comes only from caching.
- **Proposal in the site map's words:** route, tab, sectionId, record by name, document title, slide and position. `sitePlaceToTarget` and `targetToSitePlace` map between that place and W3's QNavigateTarget. An unknown route, tab or section gives null, so the turn STAYs.
- **q-nav vocabulary derived from Q_SITE_MAP:** sides come from audience, tabs and sections from the site map. Only the phrasing banks are hand-written.
  - **PROPOSED sections, pending W2:** CAPITAL#commitments (investor), COMPANY_INTEREST#deck-views, OWN_DATA_ROOM#missing and RELATIONSHIP_*_MESSAGES#draft.
  - **Side overrides from app code, reported to W2:** the Capital tab is open to both sides; its raise, readiness, action-plan, plan and investors tabs are founder-only; GateQ inbox and find are investor-only; claim is founder-only.
- **Dataset changes:**
  - MANDATE becomes PROFILE#mandate; the grader treats them as the same place.
  - RESULTS and CAPITAL_ROUND are unreachable (redirect-only pages). The seed round is now the CAPITAL_RAISE#rounds section.
  - Company financials, capital objective and evidence now point at the overview tab.
  - Settings sections follow the site map.
  - TOP_INVESTORS is investor-only ("top companies").
  - The INVESTOR profile is open to both sides, so investor-side cases were added.
  - Founder DISCOVER has no target, so it gets no coverage and no ACCESS case.
- **Pipeline proof:** a proposer that ignores every guard lands every turn exactly, apart from the 19 turns pending W2's PROPOSED sections. Those resolve to STAY, never a guess, and the test pins that list.
- **W3 gaps:**
  - QNavigateTarget has no `sub`, so "their raise" or "financials" can only land on the overview tab.
  - The founder's Discover (founders tab) has no destination.
  - `/settings/plan` has no destination.
  - CAPITAL_ROUND and RESULTS exist only on redirect pages.

## 2026-11-07 — W4 milestone 3b: integration bc8f7ac and W2 e26564a merged (`feat/q-navigation-policy`)

- **Merged:** integration `fix/resume-asking-cv9ru3` @ bc8f7ac (W1 `workspaceScreen()`, set_layout, W3 deep links) and W2 `e26564a`, which adds the sections and `qSiteMapLandingFor`.
- **`targetToSitePlace` uses W2's `qSiteMapLandingFor`.**
- **Sections:**
  - commitments (CAPITAL) and draft (both thread pages) now EXIST in the site map.
  - `missing` lives on `/company/[companyId]` tab dataroom. `/company/data-room` redirects a founder there, so those turns now target the founder's own COMPANY record, data-room tab, section `missing` (`ownMissing()`).
  - deck-views is PLANNED, not built (W2: the analytics page, A3), and the lint refuses it as a target. Its turns became one of two things:
    - investor interest asks to `/company/interest#interest`, with the wording changed to ask about interest;
    - NO_SUCH_PAGE STAY turns for "who looked at my deck": 2 dev, 1 held-out. Viewing is not interest.
- **Pipeline proof:** every turn is exact again. No pending list; labs and on gates pass.
- **Gates:**
  - package build 55/55;
  - root tsc 0, web tsc 0;
  - vitest q-evals/model-gateway/q-core/q-specialists/contracts: 4890 passed;
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6;
  - eslint and prettier clean.
  - apps/q-api was not re-run; no q-api files changed since the 4932 pass beyond the merge itself.
- **Open:**
  - `screen.workspace` sends `at`/`previous` as paths; W4 needs path → QNavigateTarget, either from W3 or from site-map route matching.
  - resolve_page_target as the resolver port in decideNavigation.
  - Wiring in answer.ts waits on W3's schema SHA.

## 2026-11-07 — W4 milestone 4: resolver port, screen.workspace reading, live q-nav suite (`feat/q-navigation-policy`)

- **Resolver port (W4.3):** `decideNavigation` takes `resolver?: QNavigationRecordResolver`. The answer path will pass W2.3's resolve_page_target, called from code as the person and never offered to the model.
  - The port is asked by kind, name, document, route and tab, never by id.
  - NONE, WHICH_ONE or a failed lookup gives no move. DELETED says so.
  - A place with no record needs no lookup.
  - The eval and tests use `listedRecordResolver(records)`.
  - New exports: `resolveNavigationPlaceWith` and `findListedRecord`.
- **Pane from the screen:** `navigateTargetFromPath(path)` reads W3's deep links back through the site map (the inverse of `withNavigateTarget`): route params, `?tab`/`view`, doc, slide, item, message, `#section-<id>` and `#latest`.
  - `navigationPaneFromWorkspace(screen.workspace)` gives the policy its pane state.
  - An unknown path sets `at` to null, which is never "already there".
  - busy:true becomes ACTIVE.
- **Live suite:** `packages/q-evals/test/q-nav.live.test.ts` runs the real NAVIGATION_DECISION on the hosted NORMAL_DIALOGUE row (Claude Sonnet 5.5, $2/$0.20/$10 per M), through resolution and policy.
  - Command: `CQ_LIVE_MODEL_TESTS=1 CQ_QNAV_SPLIT=dev|heldout [CQ_QNAV_LIMIT=n] [CQ_QNAV_REPORT=file] node scripts/live-model-tests.mjs packages/q-evals/test/q-nav.live.test.ts`.
  - It is skipped otherwise. Held-out misses are reported by category only.
  - `scripts/live-model-tests.mjs` now also reads ANTHROPIC_API_KEY by name.
- **Size and cost:** a dev pass is 492 calls of about 20k characters (about 5.5k tokens) each. Estimated about $2.5 with the template and site map cached, up to about $7 uncached. Held-out (284 calls) is about 58% of that. This is against decision 62's $20 Anthropic test cap.
- **Gates:**
  - package build 55/55;
  - root tsc 0;
  - vitest q-evals/model-gateway/q-core/q-specialists/contracts: 4896 passed;
  - the live suite skips when off;
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6;
  - eslint and prettier clean.
- **Open:**
  - The answer.ts wiring waits on W3's screen.workspace schema SHA.
  - resolve_page_target has no plain COMPANY/INVESTOR profile kind and no Board-item kind (W2.3 gap). The adapter will use it for threads, decks and documents, and the existing authorised `findRecordByName` for profiles.

## 2026-11-07 — W4 milestone 5: the page pane's move in the answer path (`feat/q-navigation-policy` d276719 and after)

- **Merged** integration 36b5763 (W3 `QWorkspaceScreenSchema` on `screen.workspace`).
- **`createQPageMoves`** (model-gateway):
  - `start` runs NAVIGATION_DECISION beside the turn, only when `screen.workspace` is present.
  - `settle` is awaited just before the answer's message is stored, outside the transaction.
  - Code's own move wins, one move per turn.
  - A collapsed pane gets LAYOUT_SET pagePane open first.
  - An OFFER becomes a NAVIGATION_OFFER.
  - A slow decision (over 2.5 s) or a failed one leaves the answer unchanged.
- **Wired** into the specialist (start, plus settle at recordAnswer and the analyst store) and the conversational answer (settle at both stores). Both get the same port, composed in q-api.
- **Resolution as the person:** open_page by name covers COMPANY, INVESTOR, relationships and threads, own DOCUMENT and rehearsals. The prompt lists the person's counterpart names; ids never reach the model.
  - Unresolved, so STAY: data-room documents by title and Board items, until resolve_page_target is callable from code. W2 is to add proper kinds.
- **Flag:** `CQ_Q_NAV_MOVES_ALLOWED=1` turns on autonomous moves. Off by default: every MOVE is an OFFER (plan §6 gate).
- **Gates:**
  - package build 55/55;
  - root tsc 0, web tsc 0, q-api tsc 0;
  - vitest packages: 4912 passed;
  - apps/q-api: 3131 passed, 3 failed. The failures are route-capability-parity on integration's analytics and engagement routes. Their inputs are identical to integration's, so they are pre-existing there.
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6;
  - eslint and prettier clean.
- **Owner:** the Anthropic test budget is $50 (about $7.7 used). Smoke run first, then dev, then held-out once.
- **Prompt note for tuning:** NAVIGATION_DECISION v1 still names "who viewed their deck" as a page. Deck views are not built (W2), so v2 should drop it.

## 2026-11-07 — q-nav tuning round 1 (`feat/q-navigation-policy`)

- **Paid smoke on 3239110** (owner, Anthropic): 20 dev turns, 17 exact, $0.1986, 51% of input cached.
- **Misses and root causes:**
  - D-COV-007: the model added sectionId `about` to a page-level ask. The grader is right (the target has no section), so the model over-specified.
  - D-COV-011 and D-TYP-005 ("Open Capital." from an investor): STAY. W2's /relationships purpose line says "...and a founder's Capital", although the investor digest lists the capital tab and its commitments section. Reported to W2: fix the purpose text and the founder-only audience of the capital-raise, readiness, action-plan, plan and investors tabs.
- **NAVIGATION_DECISION v2** (v1 deprecated, lock pinned). All changes are general rules; no dev sentence is quoted:
  - no deck-views example (not built);
  - a section only when they ask about that part of a page, so a page-level ask is the page;
  - SITE MAP lists only what their side may open, whatever a purpose line says.
- **Live harness:**
  - one synthetic user per side, as in production, so each side's prompt cache holds its own site map (51% cached came from sides alternating under one key);
  - dev misses now carry the model's own proposal (decision, place, reason).
- **Gates:**
  - package build 55/55;
  - root tsc 0;
  - vitest packages: 4912 passed;
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6, after restarting local Postgres;
  - eslint and prettier clean.

## 2026-11-07 — q-nav tuning round 2 (`feat/q-navigation-policy`)

- **Round 1 full dev result:** 510 turns, 72.9% pass, move-target 70.7%, wrong-page 6.9%, forbidden 0, $1.97, 92% cached. Receipt on integration: `docs/ai-handoff/receipts/2026-11-07-qnav-dev-r1.json`.
- **Merged:** integration 02a89a0 and W2 `feat/q-site-map` 46e9a85 (per-tab and per-section audience, side-neutral purposes, resolve_page_target COMPANY/INVESTOR/BOARD_ITEM kinds).
- **Root causes, from replaying every recorded proposal through resolution and policy:** many misses were code. The model's place was right and resolution or normalisation lost it.
- **Resolution fixes** (`sitePlaceToTarget`), all general site-map rules:
  - a page with nothing at page level opens on its own tab (/discover, /relationships);
  - a route that is a tab's own path is that page at that tab (a relationship's calls, diligence, deal);
  - a section only one tab shows names that tab;
  - a page-wide section given with a tab is the page's own;
  - the leading section of what is shown is the place itself, so it is dropped;
  - a company record with no tab opens at its own tab (overview);
  - a record page never keeps a list page's tab or section (`recordPageHasTab`);
  - `byName` adds a words rule: unique only, never a guess.
  - Replaying round 1's proposals, these alone recover 41 of 136 misses.
- **Dataset changes**, documented, found by a new lint (every target must read back unchanged through the site map):
  - COMPANY_INTEREST#interest becomes COMPANY_INTEREST, since interest is the page's only section;
  - CAPITAL_RAISE#rounds becomes CAPITAL_RAISE, since rounds is the raise tab's leading section;
  - H-ADV-004 ("Who's most engaged?" while on the interest page) becomes STAY, already there.
- **Records the model sees:** things carry `opensOn` (their route), and a founder's own company is `theirOwn`.
- **NAVIGATION_DECISION v3** (v2 deprecated, lock pinned). General rules only:
  - never a nearby page for one that is not theirs or does not exist;
  - a name said in full is that record;
  - records open on their listed route;
  - theirOwn is their own company or firm.
- **Gates:**
  - package build 55/55;
  - root tsc 0;
  - vitest packages: 4925 passed;
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6;
  - eslint and prettier clean.

## 2026-11-07 — q-nav tuning round 3, the last before held-out (`feat/q-navigation-policy`)

- **Dev round 2** (live, c2d3d11): 502 turns, 89.8% pass (r1 72.9), move-target 89.5%, wrong-page 5.98%, forbidden 0, $2.02. Receipt: `docs/ai-handoff/receipts/2026-11-07-qnav-dev-r2.json`.
- **Wrong-page and STAY misses by cause:**
  - **Stale vocabulary:** W2's per-tab and per-section audiences replaced the "(investor)"/"(founder)" tab titles the vocabulary parsed, so the dataset asked founders for YOUR_COMPANIES and investors for GATEQ_APPLICATIONS. Sides now come from `audienceOf`, and the hand overrides are gone. The gateway's `canOpenFor` also uses tab audience.
  - **Code:**
    - a sub-route with no place of its own is its parent's section (/settings/team → SETTINGS#team, /settings/security);
    - a founder's /company/data-room and deck are their own company's tabs (the page sends them there). `ownPlace` applies to resolution, Back and "already there", and the id never reaches the model. The grader gives founders the same-place alias, like SEARCH ≡ EXPLORE.
  - **Ambiguous to a human, so documented dataset changes:**
    - "search" (/search is People search) became "search the network";
    - "my to-dos" (Board items too) became "what Q needs from me";
    - "Who am I talking to" became "Which of my relationships are active right now?";
    - "What did X ask me?" (diligence questions too) became "last write to me";
    - "evidence behind X's numbers" (overview or data room) became headline figures;
    - an investor's "visibility settings" (their privacy settings) gets no ACCESS case.
  - **Wrong in the dataset**, fixed in both splits:
    - WORK_TEAM is Q's team map, not their colleagues (/settings/activity);
    - REVIEWS are reviews they asked for, not what waits for their review (Work approvals).
- **NAVIGATION_DECISION v4** (schema version 2; v3 deprecated; v1–v3 hashes unchanged):
  - `sure: false` when another page could equally be meant, and code then OFFERs (guard UNSURE) and never moves to a guess;
  - two asks go to the one they ask to see, else the last;
  - a tab whose title is asked for is named.
- **Note:** the dataset regenerated (new sides, ids shifted), so r2 replays no longer align.
- **Gates:**
  - package build 55/55;
  - root tsc 0, q-api tsc 0;
  - vitest packages: 4928 passed;
  - Q-IQ `CQ_Q_IQ_ALL=1`: 6/6;
  - eslint and prettier clean.
- **For W2 (digest clarity):**
  - /search vs /explore titles;
  - per-tab purposes on the company profile (overview = headline figures);
  - /work Team tab title ("Q's team").

## 2026-11-07 05:40 UTC — batch 1 deployed (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- W3's 0354889 fixed the q-nav CI failure: RESULTS and CAPITAL_ROUND are alias redirects again. Locally: full vitest 1934 files / 20,491 passed; root, web and q-api tsc 0; eslint and prettier clean on 194 files.
- CI 42339444390 on f3b0d9847: all jobs green, including pgTAP and integration. Fast-forwarded recovery/2026-09-12 d09aec914 → f3b0d9847; Railway reports SUCCESS for all four services at 05:21.
- Live (fictional investor, Playwright 1440/390): the core pages return 200 with no errors; with the flag off, nothing changes visibly; one Q turn was correct with a source in 8.1 s.
- q-nav held-out ran once ($1.11): 78.8% / move-target 75.2% / wrong-page 3.9% / forbidden 0, so moves stay OFFER-only. The receipt is 2026-11-07-qnav-heldout.json.
- Batch 2 is assembled locally (see the board); it gets one CI run, then migrations 400000/410000, then the deploy.

## 2026-11-07 — q-nav fix for the batch-1 deploy (CI 42329939198)

- **Cause:** W3 cd46eae points RESULTS at its real landing (/relationships, overview tab) and makes CAPITAL_ROUND a record page on Relationships (both sides). The q-nav lint and the pipeline proof still expected RESULTS as its own place and had no CAPITAL_ROUND cases.
- **Fix:**
  - RESULTS ≡ RELATIONSHIPS in `Q_NAV_SAME_PLACE`, like SEARCH ≡ EXPLORE;
  - the seed round is a CAPITAL_ROUND record again (founder and investor rows, both splits).
- **Gates on integration (fix/resume-asking-cv9ru3) merged in:**
  - package build 55/55;
  - vitest q-evals/q-core/q-specialists/model-gateway/contracts: 4928 passed;
  - root tsc 0;
  - eslint and prettier clean.

## 2026-11-07 — W4 synced to integration 2131178 for batch 2

- **Merged** integration 2131178. W3's 0354889 restored RESULTS → /results and CAPITAL_ROUND → /capital?round= as alias redirects.
- **Reverted 771fe40's q-evals changes:**
  - the RESULTS ≡ RELATIONSHIPS alias;
  - the CAPITAL_ROUND rows.
  - Both are redirect-only pages again, so the vocabulary marks them unreachable, and the seed round is the raise tab again.
- **Gates:**
  - package build 55/55;
  - vitest q-evals/model-gateway/q-core/q-specialists/contracts: 4930 passed (q-nav 15/15);
  - root tsc 0;
  - eslint and prettier clean.
- **Next:** held-out runs once on this SHA. The v5 `alternative` proposal and the dataset items in QNAV-R3-ROOT-CAUSES.md wait for the owner.

## 2026-11-07 — q-nav dataset fix: deck views live on Analytics (batch 3)

- **Merged** integration 64d51b965 (batch 2, with W3 8bbd707 ANALYTICS banks).
- **Dataset correctness fix**, owner-approved, documented, no tuning and no prompt or code change:
  - deck views now live on Analytics, so three former NO_SUCH_PAGE STAYs became MOVEs to ANALYTICS:
    - dev "Who's looked at my deck this week?" (COVERAGE);
    - dev French (NON_ENGLISH);
    - held-out "Has anybody been reading our deck?" (COVERAGE);
  - NO_SUCH_PAGE replacements for pages Capital Q does not have: 2 dev, 1 held-out;
  - "the analytics dashboard" removed from Q_NAV_NO_SUCH_PAGES (it exists now), replaced by "the token exchange";
  - the PLANNED deck-views section dropped (none planned now).
- **Gates:**
  - package build 55/55;
  - vitest q-evals/model-gateway/q-core/q-specialists/contracts: 4932 passed (q-nav 15/15);
  - root tsc 0;
  - eslint and prettier clean.

## 2026-11-07 — Decision 75: q-nav to the labs gate. Fresh sealed held-out set, v5, code gaps (`feat/q-navigation-policy`)

- **Fresh held-out set:**
  - written by a separate author (a subagent that never saw the dev phrasing) from each place's purpose, never its title;
  - 264 turns, every category on both sides, every reachable page and side covered;
  - 4 sentences that matched dev were reworded before sealing;
  - sealed: `heldout-seal.ts` holds the SHA-256, and a test fails on any change;
  - the old held-out set (`heldout.ts`) is retired.
- **NAVIGATION_DECISION v5** (schema 3):
  - a reasoning procedure: their goal, then the place whose PURPOSE serves it (no word matching, no synonym tables);
  - `alternative` replaces `sure`: code offers (guard TWO_PLACES) only when it resolves to a different place they may open;
  - a listed record goes in record;
  - viewing is not interest.
  - v1–v4 are unchanged; v4's `sure` is still honoured.
- **Code gaps:**
  - a document named by title on a page whose record is a DOCUMENT is that record;
  - a sub-route is its parent's section of the same id or the same TITLE (/settings/plan → billing).
- **Dev fixes, documented:**
  - voice "led your line" expects STAY (two names);
  - voice "ask me" became "last say to me";
  - no investor ACCESS case for "my GateQ applications" (to them it is their inbox).
- **Gaps for W3:**
  - QRecordTab has no "deal", so a relationship's deal tab cannot be a target (the author found it);
  - Usage vs Work Cost vs billing overlap in purpose.
- **Gates:**
  - package build 55/55;
  - vitest packages: 4936 passed;
  - root tsc 0;
  - Q-IQ 6/6;
  - eslint and prettier clean.

## 2026-11-07 07:10 UTC — batch 2 deployed (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- CI 42344043063 on 64d51b965 was green, pgTAP included. The live notifications_kind_check was read first: 25 kinds, a strict subset of the new 27, and every stored kind is still allowed. Applied 20261231400000 then 20261231410000; hosted is now at 285.
- Fast-forwarded recovery/2026-09-12 from f3b0d9847 to 64d51b965. Railway shows SUCCESS for all four services. Rollback: f3b0d9847.
- Live (Playwright 1440/390), for both the fictional investor savanna-seed and the founder maji-loop: /home, /analytics, /relationships, /discover and /settings return 200, with no page errors and no 5xx; flag off.
  - Founder Analytics shows intent at organisation level ("Someone from The Vaultlyne asked to connect", "Someone from Ventures Platform saved your company"). Deck views, Who viewed, By week and Type/geo show "Fewer than 3 investor organisations viewed this week" (the floor holds).
  - Investor Analytics defaults visibility to "Only my organisation".
- Owner decision 75, plus its amendment: q-nav understands people's own words with no keywords; 98% is the target, and if it plateaus the best result ships with wrong-page very low and forbidden at 0. W4 has the prompt (v5) and a fresh held-out set; W2 has the purposes.
- Talent Q study, read-only: its navigation is keyword-first and about 50% correct on its own 20 navigate cases. Only its safety habits were passed to W4.

## 2026-11-07 — Decision 75 dev round 2 (`feat/q-navigation-policy`)

- **D75 r1** (v5, 00675884e): 500 turns, 86.0% pass, move-target 84.6%, wrong-page 1.0%, forbidden 0, $2.30. Receipt: `receipts/2026-11-07-qnav-d75-r1.json`.
- **Root causes, by replaying every proposal:**
  - Code:
    - the model copies the digest's `id@tab` into sectionId, so the section fails (8);
    - a thread route plus a redundant `messages` tab (3);
    - a listed thing with no page of its own blocked the place (1).
  - Prompt: `alternative` overused (about 30 OFFERs), often two parts of one page.
  - Access: an other-side page swapped for a related own page (4). The model never saw the other side's places.
- **Code fixes:**
  - `id@tab` is read as the section on that tab;
  - a tab the route already is gets dropped;
  - a thing with `route: null` leaves the place it is listed on;
  - an alternative on the same page and record is no second place, and two sections of one tab land on the tab;
  - the site map variable ends with "ONLY THE OTHER SIDE HAS: titles". Titles their own side also has are excluded.
- **NAVIGATION_DECISION v6:**
  - an alternative only when both purposes leave it open, never parts of one page;
  - a tab whose purpose serves the goal is named;
  - the other side's places mean STAY;
  - opensOn null.
- **Dataset, documented:**
  - W3's Analytics ask is side-neutral ("engagement"), since investors have no deck;
  - the People search ask is "public web" (its purpose).
- **Replaying r1's proposals:** code alone recovers 19 of 70.
- **Gates:**
  - vitest packages: 4940 passed;
  - root tsc 0;
  - Q-IQ 6/6;
  - eslint and prettier clean.

## 2026-11-07 — Decision 75 dev round 3 (`feat/q-navigation-policy`)

- **D75 r2** (v6, 37e5fcb): 500 turns, 94.4% pass, move-target 93.8%, wrong-page 0.8%, forbidden 0, ACCESS 100%, $2.32. Receipt: `receipts/2026-11-07-qnav-d75-r2.json`.
- **The 4 wrong-page moves:**
  - "Which investors are in my round?" went to Raise, not Investors. My r2 same-route rule let a sibling tab win. Now only two sections of one TAB count as one place; sibling tabs are an OFFER.
  - "Find me 5 companies that fit my mandate" went to Discover. v7: a list Q is asked to make is made in chat.
  - The Yoruba "open Harbour Angels' page" went to the relationship page. v7: someone's own page is their profile, and the relationship is where things stand between you.
  - "Open today's Daily" went to /daily, which W2 describes as "Today's Q Daily", so it is right. Dataset fix: the founder's edition case is a dated edition.
- **Other misses:**
  - most predate W2 a4e3c5d (data-room "missing", Interest vs Analytics intent, the GateQ inbox), now merged;
  - stray OFFERs from `sure`: schema 4 drops it;
  - a question across several parts of one page now goes to the page (v7).
- **Merged** integration with W3's deal tab f8b83c1 and W2 a4e3c5d.
- **Gates:**
  - vitest packages: 4942 passed (the seal is intact);
  - root tsc 0;
  - Q-IQ 6/6;
  - eslint and prettier clean.

## 2026-11-07 — Decision 75 dev round 4, the last (`feat/q-navigation-policy`)

- **D75 r3** (v7, 9d9207f): 500 turns, 93.0% pass, move-target 91.8%, wrong-page 0.4% (meets ≤0.5%), forbidden 0, $2.33. Receipt: `receipts/2026-11-07-qnav-d75-r3.json`.
- **Over-corrections in r3:**
  - the sibling-tab OFFER rule (Overview/Pipeline, Raise/Investors): kept for safety;
  - the list rule: "Find startups that pass my gate" stayed although GateQ Find exists for exactly that. v8 refines it: a list composed to their spec is made in chat; a place made to show or find those things serves seeing them;
  - `alternative` still given for places that share a topic. v8: only when their words leave two goals open.
- **Code bug:** the leading-section rule took a tab's first section before the page's own, so the data room's `missing` was dropped (4 misses). Now the leading section is the first section shown there, or the section bearing the tab's id.
- **Wrong-page, both r3 moves:**
  - "Open what Q is doing" went to /work, not In progress;
  - "What needs my attention" went to /work#approvals.
  - Work's needs, progress and done are ONE decision scroll in the app (pageViewOf), so WORK ≡ WORK_NEEDS ≡ WORK_PROGRESS ≡ WORK_DONE as the same place (documented with the code cite; Team and Cost stay separate). For W2/W3: the site map lists them as tabs.
- **Dataset, documented:**
  - "who looked at my deck" (EN, FR) expects Analytics#viewers (W2's sections define it);
  - the Analytics bank ask is page-level.
- **Replay:** r3's proposals now pass 6 of 35 on code and data alone.
- **Gates:**
  - vitest packages: 4944 passed (the seal is intact);
  - root tsc 0;
  - Q-IQ 6/6;
  - eslint and prettier clean.

## 2026-11-07 10:40 UTC — batch 3 deployed (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- Local gates on b87961156:
  - package build 55/55;
  - root, web, q-api, api and workers tsc 0;
  - full vitest 1948 files / 20,626 passed;
  - eslint and prettier clean on 97 files.
- CI 42361008037 green. No migrations in this batch.
- Fast-forwarded recovery/2026-09-12 from 64d51b965 to b87961156 (rollback 64d51b965). Railway shows SUCCESS for all four.
- Contents:
  - q-nav D75 v8, OFFER-only. Held-out on 44a79ef: move-target 86.9%, wrong-page 1.1%, forbidden 0.
  - W2 purposes; W3 deal tab.
  - Metrics P0 Days 1–2: band cap, presence-only means not enough evidence, Suitability minimums, fit-first order v5, one compact confidence line (DECISIONS 76), unknown is "Not recorded".
  - Onboarding P0: no chat→voice re-greet, required re-asked with the reason, research failures logged, the worker uses the right SERP provider.
- Live (fictional investor and founder, 1440/390): /home, /discover, /analytics, /relationships and /work return 200 with no errors. Discover shows "Investability: Not enough evidence" until the v5 sweep, Suitability "6 of 7 mandate…", and Unicorn as a compact coverage line. No caveat paragraphs. Q turn correct with a source in 10.0 s.
- Batch 4 is on integration: onboarding P1 dbb138008 (migration 20261231430000), metrics methods 06d9e96 (METRICS-METHODS.md and SOURCES.md), plus P1-1 once its live eval passes. Long-answer live 1: decision dev 22/30, held-out 10/15, 1 unsafe save, so W5 is fixing it.

## 2026-11-07 12:25 UTC — batch 4 deployed (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- Local gates on 2262fed36:
  - package build 55/55;
  - root, web, q-api, api and workers tsc 0;
  - full vitest 1957 files / 20,701 passed;
  - eslint and prettier clean on 87 files.
- CI 42368232859 green, pgTAP included. Applied 20261231430000 (presence-research queues; additive; pgmq lockdown); hosted is at 286. The pgmq tables are confirmed present.
- Fast-forwarded recovery/2026-09-12 from b87961156 to 2262fed36 (rollback b87961156). Railway shows SUCCESS for all four.
- Contents:
  - onboarding P1: the mandate shows in /profile, one website form, model-read read-back agreement, durable research jobs, research re-triggered when a website arrives late, the own site fetched, the voice opening kept;
  - P1-1, reader v15 plus the spoken bar. Live: dev decision 27/30, held-out 15/15, unsafe 0, $0.36 total;
  - metrics methods: Investability v3, Suitability ranking-config v8, Unicorn v1.1.0, with METRICS-METHODS.md and SOURCES.md.
- Live (investor and founder, 1440/390): /home, /discover, /profile, /analytics and /work return 200 with no errors. The investor /profile shows the canonical mandate. Q turn correct in 11.4 s.
- BLOCKED: the onboarding e2e on fresh fictional accounts needs SB_KEY (Supabase admin) for account creation. Fetching it through the management API was refused by the session's permission policy. It needs the owner, either by setting SB_KEY in the environment or by allowing the fetch.

## 2026-11-07 — W4 q-nav decision 78 built, ready for the owner's paid runs (session_01Wncmn4BQnwUu8PoUpcMjfu)

- **Built, all OFFER-only until CQ_Q_NAV_MOVES_ALLOWED=1:**
  - **Self-consistency ×3:** `decideNavigation` samples NAVIGATION_DECISION `NAVIGATION_VOTES` (3) times in parallel. Each sample goes through the same resolution and policy, then `voteNavigation` combines them:
    - all three name one place → the most careful of the three (MOVE only if all move);
    - a strict majority on one place → OFFER (guard `SPLIT_VOTE`), or, with the pane collapsed, the place is remembered;
    - otherwise → STAY.
  - **Reasoning MEDIUM:** the output budget is 4,096 tokens so adaptive thinking actually runs (below that the Anthropic adapter turns thinking off; at the old 1,200 tokens, LOW meant no thinking), and the cost ceiling is $0.12 per call.
  - **NAVIGATION_DECISION v9 (the collapsed-pane fix):** the pane's state is code's to handle, so the model decides as if the pane were open and names the place. Lock `0728727…`.
- **W2 d013eaa merged (Work as one scroll):**
  - The q-nav vocabulary has `Q_NAV_FOLDED`:
    - needs → WORK (the leading section);
    - progress → WORK#progress;
    - done → WORK#done.
  - Coverage lint counts a folded destination as its section.
  - Fixtures moved to WORK_TEAM.
- **Third held-out set:**
  - `heldout-third.ts` has 385 turns in 344 cases. A separate author wrote it from the app code only, without the prompt, the dev banks or earlier held-out sets.
  - Every context category has at least 12 turns.
  - Sealed `a4e5a047…` before any run. The decision-75 set (`heldout-fresh.ts`) is retired.
- **Live suite:**
  - It runs the production `decideNavigation` with 3 votes.
  - `CQ_QNAV_CONCURRENCY` (default 4) runs cases in parallel, with turns in order within each case.
  - It reports the per-turn latency (p50, p95, max: the slowest of the parallel samples plus resolution) to the console and the JSON report.
  - Dev misses list every sample's proposal.
- **Gates:**
  - package build 55/55; root tsc 0;
  - vitest: model-gateway and q-specialists 3386, q-evals 102, q-core 860;
  - Q-IQ 38;
  - eslint and prettier clean on the changed files.
- **Risk to measure:** MEDIUM thinking adds output tokens and latency per sample. Run `CQ_QNAV_LIMIT=20` first to check cost per turn and p95 before the full dev run. The answer path waits at most 2.5 s after the answer for a decision still running (`settleWithinMs`).

## 2026-11-07 15:45 UTC — batch 5 deployed; WORKSPACE LIVE IN LABS (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- Batch 5 041e754f0:
  - q-nav D78: self-consistency ×3, MEDIUM, v9; Work as one scroll.
  - Third held-out: move-target 88.1%, wrong-page 1.6%, forbidden 0, p95 2.3 s.
  - The per-user q-api workspace gate (e4e948f).
- Local gates: full vitest 20,709 passed, plus q-api 3150 after the gate merge; tsc 0; lint clean. CI 42382378374 green. No migrations.
- Fast-forwarded recovery/2026-09-12 from 2262fed36 to 041e754f0 (rollback 2262fed36). Flag-off live check is clean; Q turn correct in 10.3 s.
- Railway variables (owner DECISIONS 78), previously unset:
  - web CQ_WORKSPACE_MODE=labs;
  - q-api CQ_WORKSPACE_MODE=labs;
  - q-api CQ_Q_NAV_MOVES_ALLOWED=1.
  - Rollback: unset them, or set web/q-api CQ_WORKSPACE_MODE=off.
- Labs live (fictional investor savanna-seed, Settings toggle on): Q moved to /analytics in 0.3 s, /profile mandate 0.8 s, /work 3.0 s, /discover 0.3 s. Phone: an ambiguous ask got STAY and asked who was meant.
- Defects (to W1): React #418 hydration error with the workspace on; a redundant "Where this lives / Open X" card after a move.
- Anthropic test spend is about $33.1 of $50.

## 2026-11-07 — W4: R1 root cause found and fixed on fix/q-nav-workspace-r1 (session_01Wncmn4BQnwUu8PoUpcMjfu)

- **Root cause** (QNAV-R1-ROOT-CAUSE-2026-11-07.md): the run (`create-run.ts`, `screenWithManifest`) and the Context Firewall plan (`firewall.ts`, `screenWithin`) each rebuilt the screen from their own list of fields, and neither list included `workspace` (nor `surface`). So `plan.screen.workspace` was always absent and the D78 decision never started.
- **Fix:** one contract rule, `screenWithBoundEntities`. Only fields that name an entity are judged; every other field is kept as the strict schema accepted it.
- **Tests, failing first:** run creation, the firewall plan, and an end-to-end q-api test (gate → run → firewall → `createQPageMoves`).
- **Keyword-like moves:** they came from the turn reader's NAVIGATE (own destinations only, confirmed by a word match: "Opening your profile.", `answer.ts:1772`) and from the answer model's `open_page` / `open_company_document`. The note proposes making the decision the only page-pane authority in workspace mode; that needs a go-ahead.
- **Pre-existing failures on integration `d57b87e06`, not this change:** 4 onboarding "I don't know" tests (`onboarding-{granary,acceptance}-1030`, `onboarding-{final-recheck,recheck}-1031`).

## 2026-11-08 01:05 UTC — batch 9 live; navigation root cause found (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- **Batch 9 `c3e563daa`:** W4 76e39514f (logs, late moves, the decision outranks the answer's place moves), W3 4d5947ae4, W5 8d7ef1522 (themed investor lists; untouched lists stay open), runner 6314ae44b.
  - Local gates: build 55/55, all typechecks 0, vitest 1981 files / 20916 passed, eslint and prettier clean on changed files.
  - CI run 1882 green. Deployed to recovery/2026-09-12 (rollback 1a669b58c); all four services SUCCESS.
- **Owner replay on production:** receipts/2026-11-08-owner-replay-batch9.
  - Contradiction gone; page action 22 s; web research for "find me online" runs.
  - Record-bearing moves still STAY. The logs prove luna proposed the right place each time.
  - The resolver's `open_page` was DENIED TOOL_NOT_ELIGIBLE because the q-tools registry's workspace one-authority filter also gates execution.
  - Assigned to W4 (batch 10).
- Onboarding e2e run 5 is running on batch 9.

## 2026-11-08 03:25 UTC — batch 10 live (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- `47df02df9` = W4 b6904e51b (resolver executes open_page for code) + W5 f3e9cce71 (none settle, no free-text filing, held set read back once) + runner bfda6b817.
  - CI 1884 failed only on format, because of my unformatted receipts results.json. Fixed; CI 1885 green.
  - Deployed; rollback c3e563daa.
- Owner replay: team, Clinicrest, their elevator and profile moves now work. Deck offer and split vote go to W4 (batch 11).
- Onboarding e2e run 6: founder ALL PASS; investor none loop fixed. Read-back sharing a line and the verbatim strength re-ask go to W5 (batch 11).

## 2026-11-08 05:35 UTC — batch 11 live (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- `4a89f2277` = W4 6af22ba4c (an offer or viewer open yields to the decided place; vote by place) + W5 597d32938 (read-back labels, no verbatim re-ask, plain yes to a read-back) + runner d4a906843. CI 1887 green; deployed; rollback 47df02df9.
- Replay: 8 of 9 places right; the deck is still blocked (W4).
- Onboarding e2e run 7: founder ALL PASS. Investor stuck on own-words explicit nones (W5).
- Decision: a step left for now is not recorded as "not known" for the person.

## 2026-11-08 14:20 UTC — batches 13 and 15 live (integration owner session_01Wncmn73d4XJWmh1N9ECao7, owner away under D82)

- **Batch 13 `06be34c81`:**
  - W4: the side from the actor's organisation; 2 of 3 → MOVE; instant move publish; boot warm-up.
  - W3: public web for RELATIONSHIP_QUESTION.
  - W1: pane-width container queries; refresh after an approved action.
  - W5: finish after "all set"; D81 conversational depth.
  - CI 1891: the integration job failed on "port 54322 in use" (infra); the rerun passed. Railway builds failed 7× on GitHub releases 503/504 (mise download) from 10:22 to 11:46 UTC; the services were redeployed as builds succeeded.
- **Owner-session replay on batch 13:** every move works (side fix confirmed); web research runs (Brave and Tavily).
- **Onboarding run 9 regressed** (D81 held identity facts, so organisation context was missing). Decisions under D82: identity and clear answers save at once; playback once per topic.
- **Batch 15 `74944dc22`:**
  - batch 14 (W3 dataChanged contract; W1 refresh on dataChanged; toggle fix);
  - W4: stale same-place offer dropped plus a pane prompt line;
  - W3: a named entity isn't handed to discovery (Paystack);
  - W5: the D82 playback fix.
  - CI 1894 green; deployed first time.
  - Replay all OK. Onboarding run 10: founder ALL PASS; investor J6 only.

## 2026-11-08 16:40 UTC — batch 16 live; onboarding both journeys ALL PASS (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- Batch 16 `a9be2ffc6` = W5 a82748525 + runner d530e543:
  - the investor finish goes to /verification;
  - asks are counted across the session;
  - one topic per playback;
  - the note wording is fixed.
- CI 1896 green; deployed (web and q-api built; api and workers unchanged).
- e2e run 11: investor ALL PASS; founder ALL PASS after a runner rule-order fix (use of funds before finance; committed here).
- Waiting for the owner's live test.

## 2026-11-09 11:35 UTC — batches 17 and 18 live (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- **Batch 17 `3466339cb`** (CI 1898 green, including the Postgres firewall tests):
  - W4 own-organisation subject: the owner's "edit my profile" refusal is fixed and verified live (an "Update your mandate" card, no raw refusal).
  - W5 rehearsal: the review loop, the double room, and the false "Voice isn't available".
- **Batch 18 `c92789167`** (CI 1900 green):
  - W1: the Attach picker, pointer cursors, the Draft-a-reply body;
  - D83: chat attachments share without a scan hold; production has no scanner (2163 versions, all NOT_SCANNED); BLOCKED and ERROR are still refused.
  - Workers rebuilt once after a GitHub 5xx.
- **On integration, next batch:**
  - W4 705ac9061 (the card states before → after; no subject card on own edits) and b0fee090a (own-organisation actions need the person's own organisation; no change_my_raise for investors);
  - CI split into 3 test shards (4c6b51d98);
  - W1 light-mode polish in progress.
- **Owner items:**
  - The client in Doha sees the app's offline fallback: his network can't reach *.up.railway.app. Recommended a custom domain; CQ_WEB_ORIGIN is the only code setting.
  - The "Bawo" greeting stays (the persona is Q's read of the person).
  - "Priya" is the owner's founder test account's own name.

## 2026-11-09 18:30 UTC — batches 22 and 23 live (integration owner session_01Wncmn73d4XJWmh1N9ECao7)

- Batch 22 `06334c09b` live 17:11 (docx sections as pages; attachedOnThisTurn; READING/FAILED honesty). Owner's TERMS docx re-read: 10 pages, 34,624 chars.
- Batch 23 `e107d7040` live 18:13: the attachments column (migration 20261231490000, applied first) and the doc-ready follow-up. The pgTAP fix (CASE guard) went in before the hosted apply.
- Live check: the attachment chip survives a reload; Q answers about the uploaded file with a page cite. The auto follow-up (a file still READING when asked) is test-covered only, not live-exercised: the .txt finished before the question.
- Gate script now refuses to push to CI when any vitest test fails.
- Next: the paid voice e2e (D85) needs a UDP-capable runner (cloud sandbox has no UDP for WebRTC); the owner's own voice test is the fastest check. Owner items unchanged (HANDOFF-2026-11-09.md §5).

## 2026-11-09 20:05 UTC — voice yes fix live (q-api d9dc487e3)

- Owner report: voice onboarding repeated the cheque (and the country) questions. The logs showed the answers were heard and held for a yes, but `acceptSpokenYes` never took one: `readBackIn` -> `figuresOf` could not read spoken numbers. Fixed at the matcher, for every held value type (numbers, lists, websites, currencies). Live retry by the owner pending.
- Open idea, not done: the owner's original design (a parallel reader saving from the transcript) was not revisited; the owner said there is no time for it now.

## 2026-11-09 21:45 UTC — q-api 811202101 live; typed + form e2e ALL PASS

- q-api `811202101`: a spoken yes is taken as soon as the words are kept (owner saw an ~11 s delay and re-asks on d9dc487e3). Rollback `d9dc487e3`.
- Live typed + form e2e, investor (fictional `e2e-inv-202611092134-1aq8`): **ALL PASS** — one introduction, a dense line answers 5 topics, a required refusal is re-asked with its reason, chat→voice with no re-greeting, continue-later to /discover, **the form reopens on the same step**, finish lands on /verification.
- Demo fallback: the form. The voice yes fix is not yet re-checked live by voice (the cloud sandbox has no UDP for WebRTC).

## 2026-11-10 06:14 Lagos (05:14 UTC) — 74d33a828 live on all four services (owner's 06:30 Lagos demo)

- Deployed before CI finished, on the owner's 06:30 deadline; every local gate passed (web 4332 tests, q-pitch 213, root tsc, eslint, prettier). CI run 42759740579 **green** (06:15 Lagos), after the deploy. Rollback `811202101` if ever needed.
- Live-verified: the Q Pitch page Start plays the story ("let me tell you a story"); typed "Thank you. Pitch yourself to investors" opens the investor cut.
- Also live: Q's pointer is one gold arrow; Q's thinking figure is a turning DNA helix. Not reproduced: the story not covering the screen.
- Times: the owner is in Lagos (WAT, UTC+1); give times in Lagos time.

## 2026-11-10 06:57 Lagos — web 600cca432: voice survives Q opening a page

- Owner: "it does what I ask, opens the page, then just dies". Line ad831b91 ended (reason "user") the second "my pipeline" was heard. Cause: `q-conversation.tsx` ended any open line whenever Chat showed, including when the Q pane mounted on Chat after Q's move. Now only the person's own switch to Chat (or a line coming up on Chat) ends it; arriving with a line open shows the voice view.
- CI run 42763378115 green before the deploy. Web on 600cca432; api, q-api and workers on 74d33a828. Web rollback: 74d33a828. Not voice-tested live (the sandbox has no UDP).

## 2026-11-12 07:00 Lagos — master directive, slice 1 live; batch 2 in CI (integration lead)

- Deployed web + q-api `53271540e`: the duplex onboarding call now receives Capital Q's steer (it was dropped: no `brief`), and a resumed setup never re-introduces Q. Typed + form founder/investor e2e ALL PASS on it, canonical rows checked. Voice pending a real session.
- Batch 2 `a029a2f3d` in CI: metrics P1-14 (failed read is unknown, not a Gap), P1-8 (rerank never crosses the declared geography tier), P1-9 (Q's top N = Discover's fit order), CI gate now waits for pgTAP and integration.
- Security: production server SQL runs as `postgres` (bypasses RLS); the phased plan and new cross-tenant negative tests are being prepared on `sec/tenant-isolation-tests` (no database-wide switch). Supabase access is through the environment's network secret now; nothing stored in the repo.
- Ledger: `BASELINE-LEDGER-2026-11-12.md`.

## 15 Nov 2026, 06:40 Lagos — integration lead (Claude)

- Production `30c99ccc5` (gate PASS first try after the new pre-gate). Next batch `3912cc2d9` in pre-gate → gate: Q crash fix (turnNotes bound), fit exclusion, no re-offer, GateQ units/asking/inbox summary, shared "still needed" check for every Needs-you surface, branding polish, meeting move.
- Live on `30c99ccc5`: GateQ sustained 6/8 (best yet); uncertainty request flow end to end; account digest matches DB; branding on Stripe/Flutterwave/Linear/Capital Q all PASS.
- New: `scripts/pre-gate.sh` (cheap checks before the gate; named failing tests; repo-scan tests; app typechecks; killed steps reported as FAIL).
- Owner decisions open: (1) voice onboarding interview — who leads (voice model or code); (2) unrequested navigation on follow-up questions (13 Nov C10 v85 design) vs offering; (3) a paused gateway notice for founders instead of generic not-found.
- Owner check needed: a real voice call on the GPT-Live line (sandbox has no UDP).

## 15 Nov 2026, 14:35 Lagos — integration lead (Claude)

- Production `64637e8c9` (gate PASS; migration `20261231591000_gateq_turn_ready_to_close` applied, hosted 303). Rollback `5757518c7`.
- Live today:
  - GateQ sustained journey certified 8/8 on `318577a8e`; on `64637e8c9` the new endings pass (one plan question per reply, close once, no invented questions), but a time span was read as money ("18 months" → USD 18) → fix `0bef7a8bf` (money only as said; a correction settles the dispute it ends; CAC metric), undeployed.
  - Investor Q 8/8 on `5757518c7` (answered in place per decision 98; already-asked status; stage once; fits exclusion count; Q Pitch on phone; compare tray; burned-in label).
  - Meeting move answers "moved" on `5757518c7`.
  - Discovery video (Cloudflare Stream, signed, one player, reduced motion), compare, Q Pitch desktop: PASS on `318577a8e`.
  - Fresh founder onboarding on `5757518c7` and `64637e8c9`: typed path, deck read, Keep/Not this, honest close, form persistence PASS; inline figure cards FAIL (race: figures created ~22 s after the read-back) → worker in progress.
- Decision 98 recorded (navigation automatic when it advances the task; not on mere mention).
- Demo-readiness audit: `audits/2026-11-15-demo-readiness.md`.
- Owner items: search credit (Serper/Brave 402, Tavily 432); real-device check of video (iOS) and the voice line; meetings presentation (no-invite vs a connected calendar); demo-account clean-up or a fresh pair; GateQ voice/Tavus switch-on; decisions on voice-onboarding lead, paused-gateway notice, revoked-raise deck; rotate exposed credentials.

## 16 Nov 2026, 19:20 Lagos — integration lead (Claude)

**Production:** `d252444b1` (gate PASS; rollback point `1626553fb`). Migration `20261231594500` (answer reasoning LOW for comparison and analysis) was applied before `77187e4aa`; hosted shows 305 applied. q-api now has the variable `Q_EMBEDDING_PROVIDER=openai`.

**Shipped today, in order:**

- **Voice-audit re-check fixes:** `3b7145616`, `9913a5b64`, `cb28c00e5`, `6f9b63cc5`, `aa4f4158f`. Shown-list explanations are now answered from the card, in place, without web search; 13–15 s became 4–7 s.
- **Shared means readable** (decision 99, ADR 0078): `4f43012a6`.
- **Q reads documents shared with the asking investor:** `bab915357`, `a5f3d95e9`.
- **Chunk embeddings and q-api semantic retrieval:** `3034088b3`. HIGHLY_CONFIDENTIAL chunks are never sent; 2,497 embedded, 0 HC.
- **GateQ decimal split and share-screen copy:** `9cf769860`.
- **Scenario D–G fixes:** `b396c307f`. These cover follow-up freshness after a share, the reader hedge, company-name verbs, comparison cards, own-records web guard and whole-sentence summaries.
- **Investor GateQ dossier read and labelling guard:** `ca639a8f0`.
- **Founder reads own documents** (decision 100, ADR 0079): `b156a9cd1`.
- **GateQ corrections supersede earlier statements, with an honesty check on replies:** `5d08eaaa0`.
- **Answer speed** (`fbf022688`, reasoning, tools, setup read): figures/why/comparison went from 17.8/26.9/27.8 s to 15.4/11.3/17.2 s.
- **Founder's own documents pre-read:** `1626553fb`.
- **Reader asked at turn start:** `d252444b1`.

**Demo evidence** (directive `directives/2026-11-16-demo-evidence-data-room-seeding.md`; decisions 99 and 100):

- **Inventory:** `audits/2026-11-16-demo-evidence-inventory.md`.
- **Evidence packs:** deterministic generator plus validator in `scripts/seed/evidence/`.
- **Uploads:** Tensorgate (13), Halyard Security (13) and Nixo (14 including a deck), all founder-private, through the product (`audits/2026-11-16-demo-evidence-upload.md`).
- **Relationships:** Halyard ↔ Thames Arc and Tensorgate ↔ Savanna, both IN_DILIGENCE.
- **Shares:** 15 documents shared, plus answered and pending requests. Halyard's bank statement was later shared by fulfilling a request.
- **GateQ:** Halyard's application was corrected (pre-seed → seed; split margin notes superseded) and SUBMITTED at 15:44 UTC (`audits/2026-11-16-demo-evidence-relationships.md`).
- **Live scenarios:** `audits/2026-11-16-demo-evidence-live-scenarios.md`. A–C pass, E passes on `8647c718c`, G passes on `1626553fb`. D passes in a new conversation (the same-conversation freshness fix is in `b396c307f`; not re-run). F: dossier read shipped, not re-run since submission.

**Open, with the owner:**

- Move q-api to the transaction pooler and raise `DATABASE_POOL_MAX` (currently 3).
- Warm the reader route after 15+ minutes idle (the cold first turn adds 2–3.5 s).

**Open, next:**

- Re-run D (same conversation) and F (Thames Arc reads Halyard's submitted dossier through Q).
- Live timing on `d252444b1`.
- A founder chat attachment of a HIGHLY_CONFIDENTIAL file is still held back (ADR 0079 note).
- Requests-inbox share copy still uses the old wording for HC documents.
- The GateQ correction note is stored twice, one copy per split half.
- Nixo has no investor relationship or shares yet.
- Other demo companies have no evidence packs yet.

**Test spend 16 Nov:** about USD 2.03 of 5.

## 20 Nov 2026, 06:40 Lagos — integration lead (Claude)

- 19 Nov at 07:34 UTC: an outage, the q-api pool wedge, fixed the same day.
- Then 12 gated releases through `1d40130b0`, all live-checked. The owner's voice-test defects, the Q card redesign, the admin clean-up (decisions 109–111), health heartbeats, the cost pass and Q navigation. STATE.md and ACTIVE-TASKS.md have the current board and the owner's pending decisions.
- Lesson recorded: apply a migration and wait for it to finish before deploying; never run the two in parallel.

## 22 Nov 2026, 09:40 Lagos — integration lead (Claude)

- 20–22 Nov: about 25 gated releases, from 1979b9975 to ee5118dea, all live-checked on fictional accounts.
- Lessons:
  1. Pre-gate now runs dependents' suites, integration tests and the bundle budget, after 4 late gate failures.
  2. Keep disk above about 4 GB, since one gate died at 1.7 GB.
  3. The session's `NODE_OPTIONS=--use-openssl-ca` breaks the Next build; run the gate with `NODE_OPTIONS=--max-old-space-size=8192`.
- The owner's open decisions are listed on the board.

## 23 Nov 2026, 10:40 Lagos — integration lead (Claude), handover

- Owner asked for a seamless handover to the next account. Wrote `HANDOFF-2026-11-23.md` and pointed `START-HERE.md`, `STATE.md` and `ACTIVE-TASKS.md` at it.
- Moved the lead's live-check drivers from session scratch into `scripts/handoff/live/browser/` (`health.sh`, `routes.mjs`, `q-turn.mjs`, `who.mjs`, `common.mjs`) and `railway/setvar.mjs`. Fictional accounts only, with secrets from the environment. `routes.mjs` (3 routes) and `health.sh` ran clean.
- Production `ae65cb274` was healthy at every hourly check from 22 Nov 19:32 to 23 Nov 09:33 UTC: no errors, heartbeat fresh, 0 stuck runs.

## 4 Dec 2026, 13:45 Lagos — integration lead (Claude)

- Released `59aae8c7a` (gate PASS; migration 600600 applied first; live-verified, see STATE.md). Rollback `5c7cda4ea`.
- **Gate a246d4bfb failed twice over. Fixes:**
  - **Company Intelligence:** `knowledgeToFact` source lines could exceed `AuthorisedFactSchema.source` max 200, so company-analyst v38 rendering threw.
    - `factSourceLabel` now always fits: context gives way first, while provenance and the stale and disputed warnings stay.
    - The shared limit was left alone, because raising it would change every locked prompt hash.
  - **Debt guard:** the spoken-lane lines moved out of the Q seam file. The mobile batch's growth in q-api/workers main, the contracts index and the data-rights inventory was moved into new modules.
  - **q-api capability parity:** the arrival briefing is classed as a read by POST.
- **Lesson:** workers should run `apps/api/test/debt-guard.test.ts` and `apps/q-api/test/route-capability-parity.test.ts` before handing back.

## 4 Dec 2026, 19:50 Lagos — integration lead (Claude)

- Released `9d70b3151` (mandate start-discover app action, relationship digests) and `669e1b979` (Q reply draft read, work report step app action). Both gated, deployed and live-checked as the fictional Savanna; nothing outward was sent. The evidence is in BASELINE-LEDGER.
- Next: dedupe the lane-stop SQL, then the remaining seven LOGIC items in the audit.

## 4 Dec 2026, 21:40 Lagos — integration lead (Claude)

- Released `439d1499f`: two workers moved the last seven web LOGIC items behind the APIs, plus FCM/APNs senders, voice relay fixes and the GateQ 404 fix. Gate PASS on the third run; deployed and live-checked with Savanna and the fictional Wardora founder, with nothing written. The evidence is in BASELINE-LEDGER.
- Note: the `halyard` live account helper resolves to a gmail.com founder; use fictional-domain founders for live checks.
- Next: audit the page loaders.

## 4 Dec 2026, 23:55 Lagos — integration lead (Claude)

- Page-loader audit merged. Released `82d242d23`: Home, Welcome, a founder's investor reads and the shortlists now come from the APIs. Live-checked with no writes; the evidence is in BASELINE-LEDGER.
- Fixed in the gate: `turbo run build --only` replayed stale app builds when only packages changed, so the app build and typecheck now run with `--force`. Moved Discover's filter helpers out of `discovery.ts` so pages stay within the bundle budget.
- Next: P1 item 2 (company page), then the P2 relationship records.

## 5 Dec 2026, 01:10 Lagos — integration lead (Claude)

- Released `0be8d0986`: the company page's viewer block and founders list (worker E), and both sides of the relationship record plus q-api's work counterpart filter (worker F). Gate PASS first time; deployed and live-checked with Savanna and the fictional Wardora founder, with nothing written. The evidence is in BASELINE-LEDGER.
- Note: shells carrying `--use-openssl-ca` in `NODE_OPTIONS` break `next build` workers (`ERR_WORKER_INVALID_EXEC_ARGV`); the gate is unaffected.
- Next: page-loader P2 items 8–13.

## 5 Dec 2026, 07:40 Lagos — integration lead (Claude)

- Workers G and H stopped on the usage limit at about 01:40 and were resumed at 03:31 in their own worktrees. Merged both (`25aacd323`): the `/relationships` ranked orders, next steps and Needs you (item 8), and items 9–13. Gate PASS; api, q-api and workers deployed at 04:52.
- Railway stuck: web's 25aacd323 build hung on "exporting cache to Amazon S3" for 40 minutes. I cancelled it. My `redeploy.mjs @capital-q/web go` then picked the newest listed deployment, which was the old `0be8d0986`, so I cancelled that rebuild too. Railway then refused to redeploy the cancelled 25aacd323 deployment ("wait for the original deployment to finish building") for 15 minutes. Web kept serving `0be8d0986` the whole time, which works with the new API because every change was additive.
- Resolution: gated and promoted the next commit, `8925c8dd0` (profile answers now refuses unknown query keys with 422). All four services were SUCCESS by 06:25. **Lesson:** after cancelling a stuck build, `redeploy.mjs` redeploys the previous SUCCESS. Use the next gated commit, or redeploy the specific deployment id once Railway allows it.
- Live-checked with Savanna and the fictional Wardora founder, with nothing written. The evidence is in BASELINE-LEDGER.
- Next: page-loader P3 items 14–15.

## 5 Dec 2026, 08:45 Lagos — integration lead (Claude)

- Released `fd65beca7` (worker I): the investor Capital tab and GateQ's own-gateway and apply-form reads are behind the API. Gate PASS first time; all four services were SUCCESS within 10 minutes. Live-checked with Savanna and the fictional Wardora founder, with nothing written. The evidence is in BASELINE-LEDGER.
- Page-loader audit complete apart from the documented leftovers.

## 5 Dec 2026, 11:20 Lagos — integration lead (Claude)

- Worker J moved fit ranking to the reading (C10 audit item 3, TURN_READER v98: `fitScope` and `place`). The words' sweep now only warms up before the reading or stands in when there is none. This also fixes a production bug where a read "in Kenya" fit question lost its place.
- The first gate (`ca28bcb70`) failed one guard: `one-country-source` flagged the new eval dataset. Allowed it as eval data with a reason. `2190c7523` gate PASS; deployed 10:04 UTC.
- Live (typed, as Savanna): 4/4 as expected (see the matrix C10 row). The 20-case reader eval is prepared, not run; it needs an Anthropic key.

## 5 Dec 2026, 12:45 Lagos — integration lead (Claude)

- Released `26f510ea4` (worker K, C10 audit item 1).
  - Pre-reader page, tab and named-record shortcuts are now closed sets; everything else is decided by the reading (v98, no bump).
  - Gate PASS first time.
- Live (typed, as Savanna):
  - "open discover": opened, 3.0 s;
  - "show me my pipeline": a summary plus an offer to open, 2.4 s (worker K expected an instant move; under check);
  - "show me the companies I saved": the right answer, but it **opened Watchly's record** instead of the saved list (regression);
  - "what's on the discover page, don't open it": answered with no move;
  - "pull up Watchly": opened, 3.3 s.
- Fixing forward: worker L on `c10-pre-reader-2`.
- Trade-off for the owner: open-ended "show me X" now waits for the reading (about +2.4 s); "open X" and "show me my X" stay instant.

## 5 Dec 2026, 13:40 Lagos — integration lead (Claude)

- Worker L fixed the saved-list regression.
  - The cause, from the production q-api log for run 1efbe6dc: the reader was right (OFFER_ONLY, SAVED), but the answer model called `open_page` on the first saved company.
  - Fix: on a set turn, the set's page goes with the answer, and record moves from tools are refused on that run (`createUnmovedRuns`).
  - "Show me my pipeline" offering the page is owner rule N1, so it was not changed.
- Released `32a829646` (gate PASS 12:23:27Z).
- Live (typed, as Savanna; destinations read from `q_runtime.conversation_messages`):
  - "show me the companies I saved": NAVIGATE SAVED, 5.4 s;
  - "the companies I passed on": NAVIGATE PASSED, 7.1 s (but see the Discover-feed observation in STATE);
  - "pull up Watchly": OPEN_RECORD_PAGE COMPANY, 5.7 s.

## 5 Dec 2026, 14:50 Lagos — integration lead (Claude)

- Released `9162323ad` (gate PASS 1853 s, all four services SUCCESS 13:34 UTC; rollback `32a829646`; no migration).
  - `678725243` fix: Q no longer states an unread page as empty. Screen text says unread sections are "unknown, not empty"; uncited NO_EVIDENCE FACT findings are dropped beside a cited finding, otherwise retyped INFERENCE (`model-gateway/src/q/unsupported-facts.ts`). Cause of the live "current Discover feed has no companies showing" claim, found from code (prod read was not available to the worker).
  - `c10-privacy-docs`: TURN_READER v99 `documentAsk` decides attached-document summary/critique/question (audit item 5); item 17 was already built in v93, tests added. Live eval prepared, not run (no model key here).
- Live (Savanna, typed): saved and passed opened directly with no empty-feed finding; "is anyone else looking at Watchly?" was withheld.
- Seen, open: in that answer the text said Watchly is "saved, with no interest or relationship yet", while the finding and page say "in diligence". Q contradicted its own record; investigate the own-record line.
- Open: `apps/web/app/(app)/discover/page.tsx:194` turns a failed feed load into total 0 (unknown → zero).
- Next: C10 audit items 7–16; item 5 live check with an attached document.

## 5 Dec 2026, 17:55 Lagos — integration lead (Claude)

- Released `094fd8878` (all four services SUCCESS 16:45 UTC; rollback `9162323ad`; no migration). Three gate attempts failed first, none on code: prettier on the matrix table (my doc edit), ENOSPC in the web build (freed ~15 GB: merged workers' worktrees, `.turbo`, `apps/web/.next`, `/tmp/node-compile-cache`), and the stale mobile OpenAPI snapshot (manifest section `total` now optional).
  - `fix-own-record-line`: own-standing lines word every v2 relationship state (IN_DILIGENCE etc.); a failed relationship read is `relationshipsRead: UNAVAILABLE` → "unknown", never "none". Discover: an unread slate is `total: null` with a "couldn't load / Try again" state; Q's manifest says unknown, not zero.
  - `c10-platform-lookup`: TURN_READER v100 `capitalQ` and `factAspect` (audit items 7, 8). Live eval prepared, not run.
- Live (Savanna, typed): "is anyone else looking at Watchly?" withheld others and now says her relationship is in diligence (was "no relationship"); "where is Ledgerfold based?" on Watchly's page answered Ledgerfold (Lagos).
- Open: "how do I invite a colleague to Capital Q?" got "I can't invite a colleague from the tools available": Q has no product how-to for team invitations.
- Next: audit items 9–16; the invitation how-to gap; item 5 live check with an attached document.

## 5 Dec 2026, 20:00 Lagos — integration lead (Claude)

- Released `b329c0133` (gate PASS first try; all four services SUCCESS 18:50 UTC; rollback `094fd8878`; no migration): TURN_READER v101 `map`/`pipelineSummary` (audit items 11, 12) and v102 `productHelp` (team invitations by reading; the first pass's pre-reader English word lane was rejected and replaced).
- Live (Savanna, typed):
  - PASS "how did my pipeline move this week?": 15 relationships by stage, none moved, 2 waiting on her reply.
  - PASS "how can I bring a colleague onto Capital Q?": grounded Settings → Team steps plus the offer to prepare it.
  - PASS "add ada@fictional.capitalq.local to my team as an analyst": said Member/Admin only, then one approval card, nothing sent. The card was left unapproved, fictional address.
  - FAIL "put the companies I saved on a map": drew 12+ companies including passed ones (she has 5 saves). Sent to a worker on branch `fix-saved-map`.

## 5 Dec 2026, 21:10 Lagos — integration lead (Claude)

- Released `338648f87`: gate PASS; all four services SUCCESS 19:52 UTC; rollback `b329c0133`; no migration.
  - The container was replaced during the deploy wait. The promote had already pushed, and Railway completed.
- What `fix-saved-map` changed:
  - TURN_READER v103: a map of companies is a question, never NAVIGATE.
  - `mayDrawCompaniesMap` also draws for a TOOL_REQUEST that carries a map reading.
  - A model-requested map places only the companies its answer names (`answer-map-read.ts`).
  - `decided()` now returns the `saved` flag, so Q's saves match /discover/saved.
  - The turn-read log records map and pipelineSummary.
- Live (Savanna): "put the companies I saved on a map" placed exactly her 5 saves (Watchly, Portside, Ledgerfold, Brancheon Works, Basketari), and the sentence matches the map.
- Open, owner decision:
  - Portside is both saved and passed. Q follows the Saved page, which also lists it.
  - Either the page should hide passed saves, or Q should exclude them. Not changed.
- Scratchpad live helpers (public.json, emails.mjs …) were lost with the old container. `scripts/handoff/live/browser/q-turn.mjs` needs only CQ_SEED_ACCOUNT_PASSWORD.

## 5 Dec 2026, 22:55 Lagos — integration lead (Claude)

- Released `9c747be44`: gate PASS; all four services SUCCESS 21:44 UTC; rollback `338648f87`; no migration.
  - Audit item 13: reference binding comes from the reading (`reference-reading.ts`).
  - Audit item 14: TURN_READER v104 `wantsFresh`; the follow-up subject comes from `references`.
  - Live eval prepared, not run.
- Live (Savanna, typed):
  - "tell me about Watchly and Ledgerfold", then "which of them is further along?": "them" bound to exactly those two.
  - Defect: the answer was a mandate-fit ranking (Ledgerfold 9.2 first), not stage or traction. "Further along" was read as a fit question. Open.
  - "open that one" was not sent: the runner aborted because the input was not ready. Re-test.
  - `wantsFresh` was not exercised live; it triggers paid public research.
- Next:
  - The "further along" reading.
  - Ordinal pre-reader shortcuts.
  - Audit items 9, 15 and 16.

## 6 Dec 2026, 01:25 Lagos — integration lead (Claude)

- Released `ca3e04e8b`: gate PASS; all four services SUCCESS 00:11 UTC; rollback `9c747be44`; no migration.
  - TURN_READER v105 `compare.basis` (PROGRESS | FIT): a progress comparison reads no fit profile.
  - Ordinal pre-reader closed set (`ordinal-shortcut.ts`). Demonstratives and pronouns now go to the reader.
- Live (Savanna, typed):
  - PASS "which of them is further along?" (after "tell me about Watchly and Ledgerfold"). Ledgerfold is ahead on evidence: ~$38k monthly revenue and a $410k loan book vs Watchly $8.5k. Both seed. Q noted the figures are from different dates. No fit ranking.
  - "open that one" opened Ledgerfold (the record the previous answer favoured). Defect, open: the same answer said "I can't open Watchly's website from here" and described Watchly, so the text disagreed with the record it opened.
  - Seen: "tell me about Watchly and Ledgerfold" answers with mandate-fit cards. Debatable, since it was not a fit question; left as is.
- Next:
  - Open-record text vs the opened record.
  - Documents by name (`documentAskOf`) before the reader.
  - Audit items 9, 15 and 16.

## 6 Dec 2026 — worker (Claude), branch `c10-open-text-docs`

- Code only, not deployed or live-verified. From `e0ebe752a`.
  - Open-record text: the record a move with the answer opens is the answer's subject (`openedRecord`); a stored text about another company they did not ask about becomes "I've opened X." (`opened-record.ts`).
  - Documents by name before the reader: closed set (`document-shortcut.ts`), exact title or type only.
  - Live eval prepared, not run: `packages/q-evals/test/open-text-docs-reading.live.test.ts` (13 cases).
- Next: gate and deploy; live re-check of the three Savanna turns and of a data-room document by exact title.

## 6 Dec 2026, 02:50 Lagos — integration lead (Claude)

- Released `6de5013a9`: gate PASS; all four services SUCCESS 01:37 UTC; rollback `ca3e04e8b`; no migration.
  - The answer is told which record a turn opened (`QAnswerRequest.openedRecord`), and `openedRecordMismatch` replaces a text about another record.
  - Documents by name act before the reader only as a closed set (`document-shortcut.ts`).
- Live (Savanna, typed): all pass.
  - "tell me about Watchly and Ledgerfold" → "which of them is further along?" → "open that one" opened Ledgerfold and said "Opened Ledgerfold." The stray Watchly website text is gone.
  - On Ledgerfold's page, "open the pitch deck" opened the deck with Q's reading of it.
  - "what does the pitch deck say about their loan losses?" answered from the deck without a move. It did not state loss rates; it cited PAR30 3.8% as delinquency, not realised loss.
- Next: audit items 9, 15 and 16.

## 6 Dec 2026, 05:30 Lagos — integration lead (Claude)

- Released `87c259d30`: gate PASS; all four services SUCCESS 04:19 UTC; rollback `6de5013a9`; no migration.
  - Audit item 9: name candidates are prewarm only; the reading decides the company.
  - Audit item 15: arrival and Daily code replies stand only when the reading agrees.
  - Audit item 16: review-only and offer "yes" come from the reading; the three prefetch gates are documented as latency only.
  - Gate `b5962676d` failed once on a timing flake in `apps/web/test/calendar-connect-card.test.tsx` (it passes 5/5 alone). The re-read wait is now 5 s; the assertion is unchanged.
  - The leaked "window is not defined" from needs-you-queue / commitment-sheet setState after teardown is still open.
- Live (Savanna, typed), all pass:
  - "how is ledgerfold doing?" (lowercase) opened and answered Ledgerfold.
  - "Would Monday be a good day to call them?": Monday was not taken as a company, and "them" was Ledgerfold.
  - "what should I look at first today?" was grounded in her records.
- C10 keyword-routing audit: all 17 items code-complete and deployed.
  - Remaining: run the prepared live reader evals (fit-reading, pre-reader-lanes, document-and-others, platform-and-fact, map-and-pipeline, team-invite, fresh-follow-up, progress-ordinal, open-text-docs, names-arrival). Each needs a model key; caps are about $1–1.50 each.
- Owner decision still open: Portside is both saved and passed.

## 6 Dec 2026, 06:25 Lagos — integration lead (Claude)

- Released `024dfd4c9`: gate PASS, all four services SUCCESS at 05:17 UTC, rollback `87c259d30`, no migration.
- A8 (queue item 2):
  - Research → claims was already built (`5628210c1`, `55d53c7b5`). Tests added in `1d1e93a13`. It stays off in production unless `CQ_RESEARCH_FIGURE_CARDS=on`; owner decision pending, because it adds a figure-reading step after research turns.
  - Card attribution fixed in `e33148d80`. Standing-instruction, diligence-question and meeting follow-up cards now open their run as Q.
  - Code- and test-verified. Not live-verified, since that needs a background proposer to fire.
- Live smoke (Savanna): an answer about Ledgerfold, normal.
- A8 remaining:
  - founder publish route;
  - contradiction screen;
  - model-free financial-document path.
- Next in the queue, item 3: the A11/A12 journey audit as the fictional investor and founder.

## 6 Dec 2026, 08:55 Lagos — integration lead (Claude)

- Released `d0cf5c5d7` (gate PASS; all four services SUCCESS 07:49 UTC; rollback `024dfd4c9`; no migration): A8 founder contradiction screen (worker `62cf3d78b`).
- Two gate failures fixed on the way:
  - Company page went over its bundle budget, so the section is loaded lazily (`275330b3d`).
  - Missing Arabic for three labels (`d0cf5c5d7`).
- Live check (Tarmacly fictional founder): deck tab renders; section correctly hidden because no clashing pair exists in production. Not yet live-verified: recording a clashing pair and settling it.
- A8 left: founder publish route; model-free financial-document path.

## 6 Dec 2026, 10:45 Lagos — integration lead (Claude)

- Released `6286f5308` (gate PASS; all four services SUCCESS 09:34 UTC; rollback `d0cf5c5d7`; no migration): a kept spreadsheet figure becomes a dated company figure claim with a sheet and cell locator (worker branch `a8-financial-docs`).
- Smoke: Tarmacly founder deck tab loads. The new path is not live-verified; that needs a spreadsheet upload as a fictional founder.
- Founder publish route: nothing exists; proposed design awaits the owner (it widens visibility of founder data, needs an ADR and a migration).
- A8 is now blocked on owner decisions only. Next queue item: A11/A12 journey audit.

## 6 Dec 2026, 14:00 Lagos — integration lead (Claude)

- Released `8738c7f97` (gate PASS; all four services SUCCESS 12:48 UTC; rollback `6286f5308`; no migration): A11 D4 and Work draft Drop as a Q control (worker `b4adce660`).
- Two gate failures were mine and are fixed: `work-inbox.tsx` grew past its baseline, so helpers moved to `work-inbox-parts.ts` (`94b492571`); the capability-parity matrix was then stale (`8738c7f97`).
- Live at phone size: D4 PASS, with Accept and Decline clear of the opened briefing.
- Next queue item: B4/B5/B12 (GateQ application → interview → inbox).

## 6 Dec 2026, 17:15 Lagos — integration lead (Claude)

- B12 audited: the plan gate is enforced on the server. Race tests added (`849eacc97`); matrix row updated.
- Released `d5ceeaf9f` (gate PASS on re-run; first run failed only because Docker had a stale pid file; all four services SUCCESS 16:02 UTC; rollback `8738c7f97`; no migration): C2 plan-aware, versioned capability projection.
- Live smoke as Savanna: normal answer.
- Next: C3 remainder (the company specialist's offers; word-rule page-offer fast path).

## 6 Dec 2026, 18:55 Lagos — integration lead (Claude)

- Released `b4932b88d` (gate PASS; all four services SUCCESS 17:32 UTC; rollback `d5ceeaf9f`; no migration).
  - C3: the company specialist records its one offer.
  - The page-offer word fast path is removed (C10).
- Live (Savanna, 6 turns): the offer accepted in Spanish ran exactly the offered thing; the page offer was accepted in Spanish; "stay here" moved nothing.
- Next queue items:
  - A3 remainder (LedgerBridge, MoneyHash, ekko): needs the service key or a reviewed migration.
  - B7/B6/B10.

## 6 Dec 2026, 20:50 Lagos — integration lead (Claude)

- Released `527168fde` (gate PASS; all four services SUCCESS 19:27 UTC; rollback `b4932b88d`; no migration): "tell me about A and B" no longer returns fit cards.
- Cause: code built fit cards from any two recorded fit reads, and a compare without a basis defaulted to FIT. Fix: `model-gateway/src/q/fit-asked.ts`; fit cards only when the reading asked for fit or a comparison; an absent basis on an overview becomes a code-only OVERVIEW basis. No TURN_READER bump.
- Live (Savanna, 3 turns):
  - "tell me about Ledgerfold and Watchly": side-by-side overview, no fit scores.
  - "do Ledgerfold and Watchly fit my mandate?": fit cards (9.2 / 8.7).
  - "which fits my mandate better, …": fit cards.
- Seen, not fixed: turn 1 also said "I've opened the company profile" (the open owner question on unrequested page moves, C3/C10).
- Queue state: the remaining items need the owner (A3 service key or a reviewed migration; A5 question; B5 paid video; B10 real Gmail; publish route).
- Next unblocked work: the leaked-setState test flake (needs-you-queue / commitment-sheet).

## 6 Dec 2026, 22:40 Lagos — integration lead (Claude)

- Released `f671d7cd5` (gate PASS; rollback `527168fde`; no migration): the commitment sheet's closing timer is cleared on unmount. This fixes the gate-load-only "window is not defined" leak from `relationship-hub.test.tsx` (setState after teardown via needs-you-queue `onOpenChange`). No user-visible change.
- The unblocked queue is now empty. Every remaining item waits on the owner:
  - A3 service key or a reviewed migration.
  - A5 revoked-raise question.
  - A8 publish route design.
  - B5 paid video.
  - B10 real Gmail.
  - C2 questions.
  - B12 sweep fix.
  - Decline-path live test on a demo interest.
  - `CQ_RESEARCH_FIGURE_CARDS`.

## 2026-12-07 07:45 UTC: research figure cards on; decline path live-verified

- **`CQ_RESEARCH_FIGURE_CARDS=on`** is set on the q-api Railway service (owner asked). q-api redeployed on `f671d7cd5`: SUCCESS 07:30 UTC. Production code is unchanged.
- **Decline path, live, fictional pair only.**
  - Not The Vaultlyne: its one member is a real gmail account, so it was not touched.
  - Used Cape Meridian Growth → Milla Africa (both sides `@fictional.capitalq.local`, marked synthetic). Interest `c9ef18ef`.
  - Milla's founder declined on `/company/interest`.
  - Result: one `network.interest_responses` row, `DECLINED` by `COMPANY`. One appended `interest_declined` event (07:32:53 UTC); the earlier events are intact.
  - Founder side: "Nothing waiting for you".
  - Investor side (`/relationships/company/010c8a02…`): "Not taken forward", no reason shown.
- **C2 decision (owner: "do what makes the most sense"):**
  - gated tools stay visible to the model, so the plain refusal stays reachable;
  - a ~60 s per-account cache for the two plan reads (worker branch `w/c2-plan-cache`);
  - the projection stays logged, not persisted.
- **In flight:** the A8 publish-route worker (it carries a migration); the C2 cache worker.
- **Next:** merge both, then gate, migrate, deploy and live-verify.

## 2026-12-07 ~10:40 UTC: release 62adac64e live; investor-view fix pending; handover to the next account

- **Production `62adac64e`** on all four services (SUCCESS at 09:54:38Z). It holds:
  - the C2 60-second plan cache;
  - the A8 founder publish route (ADR 0083), with migration `20261231600700` applied before the deploy (hosted count 323);
  - the B12 credit-return fix `d1a05b179`;
  - the tool-budget test baseline fix.
  - Gate PASS at 09:53:07Z. Rollback point `f671d7cd5`.
- **Live check:**
  - Founder publish works: Tarmacly's `1,450 trips` is shared with Savanna only (claim `c4ef36a1`).
  - The investor view did not show it, because the section was mounted in an unused component.
  - The fix is `c7ea64904`, committed but not gated or deployed.
  - The figure is left published for the re-check.
- **Handover:** `HANDOFF-2026-12-07.md`. One agent wrote it, a second audited it, and the first counter-audited it. Its top "FINAL STATUS" box gives the exact next steps.
