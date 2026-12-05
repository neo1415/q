/**
 * The arrival briefing's composition (mobile phase 2, owner decision
 * 4 Dec 2026: the Q API assembles it). Pure: every read is injected by
 * the caller under the person's own token, so what is said first, the
 * order of the decisions and the wording rules are one source for the
 * web, a phone and Q's voice.
 */
export { decideArrival } from "./arrival-decision.js";
export {
  attentionFromReads,
  attentionFromSnapshot,
  sourceOfNotice,
  type AttentionReads,
} from "./attention.js";
export { deckReviewHref, pendingDeckSections } from "./deck.js";
export {
  decisionGroups,
  decisionTitle,
  draftChain,
  draftsForApproval,
  heldDecisions,
  HELD_WORDS,
  isChatSend,
  relationshipOf,
  type Decision,
  type DecisionGroup,
  type HeldDecision,
} from "./decision-queue.js";
export { founderStartOf } from "./founder-start.js";
export {
  ARRIVAL_MATCHES_MAX,
  FIT_IS_NOT_QUALITY,
  matchOpinion,
  newMatchesFor,
} from "./matches.js";
export {
  homeArrivalOf,
  isTapAcknowledgement,
  pendingQuestion,
  readHome,
  slateFact,
  unfinishedJourneyOf,
  type HomeInput,
  type HomeReads,
  type HomeSetupSession,
  type HomeTurn,
} from "./home.js";
export {
  HOME_READ_BUDGET_MS,
  HOME_SLATE_BUDGET_MS,
  readHomeBriefingFacts,
  withinBudget,
  type HomeBriefingReads,
} from "./home-briefing.js";
export { groupNotices, type NoticeDay, type NoticeGroup } from "./notices.js";
export {
  companyFromMemberships,
  type ArrivalOwnContext,
} from "./own-context.js";
export {
  composeOwnContext,
  CONTEXT_RETRY_AFTER_MS,
  founderContextLookup,
  investorContextLookup,
  journeyOf,
  lookupOnce,
  onboardingStateOf,
  ownJourneyOf,
  resolveOwnContextFrom,
  type ContextLookup,
  type JourneyView,
  type OwnContextReads,
} from "./own-context-resolve.js";
export { readPlan } from "./plan.js";
export { preparedOf } from "./prepared.js";
export {
  replyDraftBodyOf,
  replyDraftOf,
  type ReplyDraftReads,
} from "./reply-draft.js";
export {
  ARRIVAL_READ_TIMEOUT_MS,
  CARDS_MAX,
  readArrival,
  shownOf,
  type ArrivalReadInput,
  type ArrivalReads,
} from "./read.js";
export {
  kybView,
  personVerificationOptional,
  verifyNudgeState,
  verifyParts,
  type VerifyParts,
} from "./verify.js";
