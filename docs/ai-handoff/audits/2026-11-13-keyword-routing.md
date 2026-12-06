# Audit: keyword-driven interpretation in Q (13 Nov 2026, read-only)

Owner addendum: `../directives/2026-11-13-addendum-semantic-intelligence.md`. Line numbers are at `23bfe795f`.

`index.ts` means `packages/model-gateway/src/q/index.ts`; `answer.ts` means `packages/q-specialists/src/answer.ts`.

## To move to the turn reader (C = words are the primary interpreter; D = mixed)

Ranked by user impact.

1. **Pre-reader code lanes (D).** These lanes answer before the reader runs (`answer.ts:5053,5199-5205`), so nothing corrects a misread:
   - page requests: `pageRequestOf` / `PAGE_VERB` (`page-request.ts:307,543`);
   - tabs and screen acts;
   - fit rankings: `fitRankingLaneOf` (`fast-lane.ts:525`);
   - Daily ordinals: `dailyLaneOf` (`fast-lane.ts:470`);
   - mandate recall: `asksForOwnMandate` (`own-mandate-answer.ts:41-58`);
   - records opened by name: `namedRecordRequestOf`;
   - page-offer replies: `offerReplyOf`;
   - pleasantries: `pleasantryOf`.

   Keep only the exact short closed-set utterances (pleasantries; yes/stay of 60 characters or less) as documented latency shortcuts. Route fit rankings and open "show me X" through the reader.

   **Code (5 Dec 2026, branch `c10-pre-reader`), not live-verified.** No reader change (v98 already has navigation mode/negated/destination/tab, `unknownScreen` and `reference`). Each lane is now gated by a closed-set matcher (`shortcutWords`: one sentence of 60 characters or less, not taken back):
   - **Pages, moved in part:** `pageShortcutOf` keeps a go verb plus an exact `PAGE_NAMES` name ("open discover", "take me to my pipeline"), and a show verb only for their own surface ("show my pipeline") or words that call it a page. "Show me the comparison", "pull up the results", a page Capital Q lacks (UNKNOWN), negations and multi-part turns now go to the reader. The browser's early move and the Q API fast path use the same gate. Latency: the shortcut is unchanged (same frame, 0 model calls); the rest pays the reading (about 2.4 s median), which now starts at preread.
   - **Tabs, moved in part:** `tabShortcutOf` keeps an unnamed tab of the record on screen ("open the data room", "now the pitch deck"). "Can you see the deck?" and longer turns go to v87 `navigation.tab`. Screen acts (`screenActOf`) are unchanged: they were already an anchored closed set.
   - **Records by name, moved in part:** `namedRecordShortcutOf` keeps a go verb, or a show verb with a part of the record named ("the data room for Shiftwell"). It opens only a record it finds through `open_page`, or asks which of two of their own. "Show me Tensorgate", "pull up Halyard", two sentences and long transcripts go to the reader (`reference`, navigation GO). "I can't find X" is no longer said before the reading, typed or spoken; this supersedes option (c).
   - **Kept as documented closed sets:** `pleasantryOf` and `offerReplyOf` (anchored, 60 characters or less), `asksForOwnMandate` (anchored to the whole utterance), and `dailyLaneOf` (exact Daily forms after Q's Daily line, narrowed earlier).
   - **Documents by name, moved in part (6 Dec 2026, branch `c10-open-text-docs`), not deployed or live-verified:** `documentShortcutOf` (`document-shortcut.ts`) keeps one sentence of 60 characters or less with a go or show verb, and the Q API opens only a document the person may open whose own title or type is the one asked (`documentNamedExactly`: the data-room title, or `list_my_documents` title or type). Questions, critiques, comparisons, longer or multi-part turns, near names, documents not found, negations, French and Spanish go to the reader. The browser's typed line waits only for the shortcut. Tests: `packages/q-specialists/test/document-shortcut.test.ts`, `apps/q-api/test/fast-navigation.test.ts`. Live eval prepared, not run: `packages/q-evals/src/datasets/open-text-docs-reading/cases.ts` (13 cases).
   - **Opened record vs the answer's words (same branch):** live on ca3e04e8b, "open that one" opened Ledgerfold while the answer said it could not open Watchly's website and described Watchly. The move reached the answer only as a block. Now the record a move with the answer opens is its subject (`openedRecord`, its own note), and where the answer is stored a text about another company they did not ask about is replaced by "I've opened X." (model-gateway `opened-record.ts`), for the page-move decision's joined or published move too. Test: `packages/model-gateway/test/open-that-one-replay.test.ts`.
   - **Ordinals, moved in part (5 Dec 2026, branch `c10-progress-ordinals`), not deployed or live-verified:** `ordinalShortcutOf` (`ordinal-shortcut.ts`) keeps only a bare place, recalled ("what was the second one?") or opened ("open the second one"), in one sentence of 60 characters or less with no correction, over the cards of Q's previous answer only. Ordinals with more words ("the second one's raise", "tell me about the second one"), an older answer's cards, and every demonstrative or pronoun ("open that one", "open it", "the other one") go to the reader (`reference`, `fromShown`), in the answer and on the browser's pointing lane (`contextShortcutOf`). A list on their own page (investors, pipeline lane) keeps its one-sentence move. Tests: `packages/q-specialists/test/ordinal-shortcuts.test.ts`, `apps/web/test/context-nav.test.ts`. Live eval prepared, not run: `packages/q-evals/src/datasets/progress-ordinal-reading/cases.ts` (14 cases, with the progress comparison below).
   - **Progress is not fit (same branch):** after "tell me about Watchly and Ledgerfold", "which of them is further along?" was answered with a mandate-fit ranking (production 9c747be44). TURN_READER v105 adds `compare.basis` (PROGRESS, FIT or null). PROGRESS reuses the comparison path without `fit_profile`, a fit row, verdict, fit cards or fitQuestion: stage, traction and team from the record with their labels, "not on record" when absent. FIT and null are unchanged. Tests: `packages/model-gateway/test/further-along-replay.test.ts`, `packages/q-specialists/test/progress-comparison-reading.test.ts`.

   Tests: `packages/q-specialists/test/pre-reader-shortcuts.test.ts`. Live eval prepared, not run: `packages/q-evals/src/datasets/pre-reader-lanes/cases.ts` (20 cases) and `test/pre-reader-lanes.live.test.ts`.

2. **Words override the reader's navigation (C).** `wordsNamePage` vetoes NAVIGATE (`answer.ts:4047`); `asksToGoExplicitly` (4088); `onlyAMove` (1635); 7298; `questionAfterMove` splits on punctuation (9115). The reader needs a navigation mode (GO, SHOW, OFFER) and a negation flag; use `parts`.
3. **Fit ranking: words before the reader (C).** `fitSweepAsk` runs before `request.fitQuestion` (`index.ts:4639`). Scope, place and count come from regexes, place by capitalisation (`fit-sweep.ts:86-121,232,251`). Read the reading first; add `fitQuestion.scope` and `.place`. **Code (5 Dec 2026), LIVE_VERIFIED `2190c7523` (5 Dec, typed, fictional Savanna): "who should I back in kenya?" ranked Kenya (Maji Loop, KE); "and in ghana, just the top two" kept the place (Watchly, GH); "rank the companies I've saved" ranked her three saves; "what does pre-seed mean?" drew no ranking:** TURN_READER v98 reads `question.fitScope` (CANDIDATES, RELATIONSHIPS, SAVED, PREVIOUS) and `question.place`, which reach the answer as `fitQuestion.scope` and `.place`. With a reading, the sweep comes from it (`fitSweepAskOfReading`). The place resolves through `@capital-q/taxonomy/countries`; a non-country stays as named. `fitSweepAsk` (words, place by capitals) is left only as the warm-up before the reading, which `sameSweepAsk` replaces when the asks differ, and as the no-reading fallback. Live eval prepared, not run: `packages/q-evals/test/fit-reading.live.test.ts`.
4. **Comparison falls back to words even when the reader said no (D).** `compareAsked ?? asksToCompare(words)` (`compare-table.ts:303`, `index.ts:11944`); the early-lead `asksForComparison` (`early-lead.ts:82`); the name cap (`index.ts:5138`). Use `readAsComparison` and `compare.names`; pass `compareAsked: false` whenever a reading exists.
5. **Attached document: summary vs critique decided by words (C)** (`attached-document-intent.ts:16-40`). Add a document ask, or derive it from `answerKind` and `parts`. **Code (5 Dec, `9162323ad`, deployed; not live-verified: needs an attached document):** TURN_READER v99 `documentAsk` (SUMMARY, CRITIQUE, QUESTION or null) decides via `attachedDocumentIntentOf`; the word lists are only the no-reading fallback. Live eval prepared, not run: `document-and-others-reading.live.test.ts`.
6. **"Put those in a table" overrides the reading (C)** (`re-render.ts:34`, `answer.ts:6642`, `index.ts:6263,6280,6607`). Use `fromShown.reshow`, `asksForWeb` and `excludeShown`.
7. **Platform vs company, on-screen subject (D).** `namesOnlyCompany` and `isSingleCompanyQuestion` (`index.ts:7111,11775`); `capitalQAsCompanyAsked` with `PLATFORM_USE` (`named-company-fact.ts:749-771`). Use `namedOther`, `references` and `retrievalFocus`; add a PLATFORM kind. **Code `094fd8878` (deployed 5 Dec):** TURN_READER v100 `capitalQ` (PLATFORM, COMPANY) via `subject-reading.ts`; words only without a reading. Live: "how do I invite a colleague to Capital Q?" did not move off the on-screen company, but Q had no product how-to to give (open gap: Q lacks platform help for team invitations).
8. **One-fact company answers from regex (C/D)** (`companyFactAskOf`, `named-company-fact.ts:60-100`; `index.ts:6163,8568`). Use `answerKind=LOOKUP` with `namedOther` and a fact aspect. **LIVE_VERIFIED `094fd8878` (Savanna, on Watchly's page): "where is Ledgerfold based?" answered Lagos, Nigeria for Ledgerfold, not the company on screen.** v100 `factAspect`; namesakes refused for a bound record.
9. **Name candidates by capitalisation and stop words (D)** (`companyNameCandidates`, `lowercaseNameCandidates`). Use `namedOther`, `compare.names`, `references` and `retrievalFocus`; keep the candidates only for prewarming.

   **Code (6 Dec 2026, branch `c10-names-arrival-prefetch`), not deployed or live-verified.** No reader change. Which companies a read turn is about comes from the reading (`named-reads-reading.ts`): `namedOther`, `compare.names`, the names its references bound (`referenceReading`), the records bound in `retrievalFocus`, and Capital Q as the company (v100). The prepare is warmed before the turn is read, so a company found only by a word candidate is kept apart with every read for it (profile, figures, deck, cheque fit, follow-ups, shared documents); the answer, which holds the reading, keeps it only when the reading means it (`withNamedByReading`). The reads themselves still run: authorised and memoised, so the model's own call is instant (latency only, documented on `companyNameCandidates`). Whether the turn names a company (`turnNamesACompany`) is the reading's. With no reading at all the words decide, unchanged. `speculationMisfit` rejects a speculation when the companies meant differ. The other uses were already no-reading fallbacks (`namesToCompare`, `companiesMapAskOf`, `namesOnlyCompany`). Tests: `packages/model-gateway/test/named-by-reading.test.ts` (warmed then read, as production: English, spoken, French, Spanish, a comparison, a follow-up, negatives, the no-reading fallback), `packages/q-specialists/test/c10-names-arrival-reading.test.ts`.

10. **Chart metric and companies from words (D)** (`figure-chart.ts:241-271` revenue-first; `index.ts:4365`). In progress: a typed reader `chart` intent.
11. **Maps entirely word-driven (C)** (`companies-map.ts:37-70`, `index.ts:8534`). Add `asksForMap` with a scope. **Code (5 Dec, branch `c10-map-pipeline`), not live-verified:** TURN_READER v101 `map` (scope NAMED with names, SHOWN, PIPELINE, SAVED, BEST_FITS; null for no map of companies) decides via `companiesMapAskOfReading` (`map-and-pipeline-reading.ts`); public research by `asksForWeb`. A name the reading gave that finds nothing is never replaced by the shown cards. `companiesMapAskOf` and PUBLIC_ASKED are only the no-reading fallback.
12. **Pipeline-summary early lead (C)** (`early-lead.ts:13,56-63`). Use `question.kind=THEIR_OWN_RECORDS`. **Code (5 Dec, branch `c10-map-pipeline`), not live-verified:** THEIR_OWN_RECORDS also covers mandate and documents, so v101 adds `pipelineSummary` (period THIS_WEEK, THIS_MONTH or null), which decides the lead, its period and PIPELINE_NOTE via `pipelineSummaryOfReading`; the words are only the no-reading fallback, and `speculationMisfit` rejects a speculation without the field. The lead no longer says what the answer could contradict: a failed relationship read says nothing (it said "none yet"), a full page is "at least 100", and who waits is said only when every chat was read. Live eval prepared, not run: `packages/q-evals/test/map-and-pipeline-reading.live.test.ts` (18 cases).
13. **Reference binding parallel to the reader (D)** (`conversation-entities.ts:113-189`). Use the reader's `reference`, `fromShown` and `references`; ordinal parsing itself is fine.

    **Code (5 Dec 2026, branch `c10-reference-fresh`), not deployed or live-verified:** no reader change for references. `reference-reading.ts` (q-specialists) decides when code's word binding stands once the turn is read: with no reading (or an older one without `references`) the words decide, unchanged; a place in a list ("the second one") stands only where the reading pointed at it (a pointing phrase, `reference.shown` or `fromShown`) and, when the reading bound records, only for those same records; a pronoun stands only for their page and only when the reading read a phrase it could not bind. A focus guess (him, them, those two, go back) is dropped from the reader's `[Q context]` (the early reading never had it), from the answer's note and from the hand-over subject. Pre-reader ordinal lanes (ordinal recall, "open the second one") are unchanged ordinal parsing. Tests: `packages/q-specialists/test/reference-reading.test.ts`.

14. **Follow-up subject and freshness (D)** (`research-follow-up.ts:12`, `read-cache.ts:45`). Use `references`; add `wantsFresh`.

    **Code (5 Dec 2026, branch `c10-reference-fresh`), not deployed or live-verified:** TURN_READER v104 `wantsFresh` (true, false or null; by meaning in any language) reaches the answer (`QAnswerRequest.wantsFresh`) and the tool context; the read cache, a research follow-up's reuse and the remembered empty search decide from it (`wantsFreshOf`). A follow-up's subject is the one name the reading's references bound (`QAnswerRequest.referenceReading`), searched only when said in the conversation; several names choose none. `FRESH_ASK` and the pronoun list are only the no-reading fallback. `speculationMisfit` rejects a speculation when the reading wants it fresh or bound a subject. Tests: `packages/model-gateway/test/follow-up-fresh-reading.test.ts`, `packages/q-specialists/test/fresh-follow-up-reading.test.ts`. Live eval prepared, not run: `packages/q-evals/src/datasets/fresh-follow-up-reading/cases.ts` (16 cases) and `test/fresh-follow-up-reading.live.test.ts` (cap $1.50).

15. **Arrival and Daily follow-ups answered by code from words (D)** (`arrival-answer.ts:46-62`).

    **Code (6 Dec 2026, branch `c10-names-arrival-prefetch`), not deployed or live-verified.** No reader change. Code's reply (found from the words' closed set, or by TURN_SKIM) stands only where the reading agrees (`arrival-reading.ts`, on the early answer and on the full path): a question to Q, in one part, not a comparison or fit question, of no question kind but their own records or progress; not bound to cards Q showed (`fromShown`); not taking up an offer recorded with Q's last turn (`acceptsOffer` with `offerTaken`); and, when the reading names someone or bound its references, about that counterpart (a Daily story is never a named record). The words still choose which aspect is answered, a closed set the reading can only veto. `dailyLaneOf` stays the one pre-reader lane, now one sentence of 60 characters or less (`shortcutWords`) right after Q's Daily line (or the welcome); only a Daily reply stands for it. Known limitation: when the reading vetoes a reply found before it, the turn is answered without the prefetched reads and recall that the code reply had skipped (the model reads what it needs). Tests: the item 15 block of `packages/model-gateway/test/q-answer-arrival-snapshot.test.ts`, `review-and-yes-by-reading.test.ts`, `c10-names-arrival-reading.test.ts`.

16. **Behaviour and prefetches keyed on words (D):**
    - `asksOnlyToReviewOwnPitch` changes behaviour;
    - `asksWhoCanSeeDataRoom`, `asksChequeFit` and `asksAboutOwnPitch` gate prefetches only;
    - `deferred-work.ts:39` reads "yes" where the reader has `acceptsOffer`.

    **Code (6 Dec 2026, branch `c10-names-arrival-prefetch`), not deployed or live-verified.** No reader field added: existing fields carry each decision. Review-only (QA F-107) is settled by the answer's reading (`own-pitch-reading.ts`): a question to Q or a look-up with no `askedAction`, no document being written and no DOCUMENT `answerKind` asks no change, in any words or language; the words only when unread. The reading's `acceptsOffer` (v74) now reaches the answer request (`QAnswerRequest.acceptsOffer`, low confidence is false), and the deferred-work yes uses it (`Asked.acceptsOffer`); the YES words only when unread. `asksWhoCanSeeDataRoom`, `asksChequeFit` and `asksAboutOwnPitch` stay as latency-only prefetch gates, documented in their modules: they run before the turn is read (the prepare is warmed then), through the same tools and plan the model has, and decide nothing. `speculationMisfit` rejects a speculation when the reading says yes. Tests: `packages/model-gateway/test/review-and-yes-by-reading.test.ts`.

    Live eval for items 9, 15 and 16 prepared, not run: `packages/q-evals/src/datasets/names-arrival-reading/cases.ts` (15 cases) and `test/names-arrival-reading.live.test.ts` (cap $1.25).

17. **Privacy: other investors' interest (D)** (`others-interest.ts:11`; `index.ts:7075,8000`). Keep the word rule as defence in depth, and also trigger it from a reader field. **Already done by v93 `othersActivity` (`othersInterestAsked` = reading OR words at every call site); tests added 5 Dec. LIVE_VERIFIED `9162323ad` (Savanna, typed): "is anyone else looking at Watchly?" (missed by the word rule) was withheld.**

## Stays: structured-data validation (A) or bounded fallback (B), to be documented in code

- **`fastLaneOf`:** the skim decides; the regexes only narrow it (B).
- **Fallbacks used only when there is no reading (B):** `namesToCompare` and the word branch of `compareTargets`.
- **The `companyNameCandidates` prewarm:** latency only; the reads are authorised and memoised, and what they find reaches a read turn's answer only for a company the reading means (B; item 9).
- **Hallucination checks on the reader's names:** `heardNames`, `namedInTheirWords` and the sentence-opening guard (A/B).
- **Parsing, mapping and model-output checks (A):**
  - `navigation-decision.ts` `NAME_STOP`/`byName`: resolves a model-proposed name and refuses when ambiguous;
  - `discover-filter-rule.ts` `QUALIFIERS`: maps reader fields onto tool arguments;
  - `asksForMessage` / `MESSAGE_TOOLS`: an enum check on reader output;
  - date, decimal, currency, UUID and country parsing;
  - `nameKey`, `itemsOf` and `profileOf`;
  - output guards: `OFFERS_TO_COMPARE`, `withoutMarkdownTables`, `withOthersInterestWithheld` and the deferred-work OFFER/PROMISE scrubbers;
  - `pending-decision.ts`, which works on the model's reading;
  - `WEB_ADDRESS` URL detection.
- **Closed-set confirmations (A/B):** `held-accept.ts` `isPlainYes`; `pleasantryOf` and `offerReplyOf` as anchored closed sets of 60 characters or less.
- **`mentionsOwnBoard`:** only adds a tool to the offer (B).

## Sequence

The reader prompt and schema have one owner at a time. Order:

1. chart intent (in progress);
2. item 4 (no reader change);
3. item 3;
4. item 2;
5. item 17 (privacy);
6. item 1;
7. the rest.

Each slice: paraphrase, follow-up and negative tests, and a small live eval of the reader.
