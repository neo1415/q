/**
 * @capital-q/q-specialists
 *
 * Owns: the bounded Q specialist contract (CQ-Q-020 §7-§11) and the
 * Company Intelligence specialist — deterministic assembly over canonical
 * structured state, authorised Q Knowledge and authorised hybrid
 * retrieval, one governed model call through the Model Gateway, and
 * structured institutional findings whose citations resolve to references
 * the server supplied.
 *
 * Does not own: the run lifecycle (q-runtime), orchestration
 * (q-orchestrator), the Context Firewall (q-firewall), prompts (q-core),
 * models or providers (model-gateway), tools (q-tools), knowledge or
 * retrieval (q-knowledge), or any database.
 *
 *   Company Intelligence ≠ InvestIQ
 *   Company Intelligence ≠ matching ≠ recommendation ≠ investor fit
 *   Company Intelligence ≠ the canonical Company domain
 *   a specialist ≠ an agent a person talks to
 *
 * There is no provider SDK, no SQL, no HTTP client, no write and no
 * scoring anywhere in this package, and a person never learns it ran. Its
 * one outward-facing read — bounded public-web research — goes through the
 * Tool Registry like every other read (CQ-Q-RESEARCH-001).
 */

export {
  Q_SPECIALIST_BLOCKED_REASONS,
  specialistVersionId,
  type QSpecialist,
  type QSpecialistBlockedReason,
  type QSpecialistExecutionContext,
  type QSpecialistFinding,
  type QSpecialistProbe,
} from "./contracts.js";

export {
  assembleCompanyContext,
  COMPANY_CONTEXT_MAX_FACTS,
  knowledgeToFact,
  labelAt,
  passageToFact,
  publicSourceToFact,
  type AssembledCompanyContext,
  type CompanyContextInput,
  type LabelledFact,
} from "./company/assembly.js";
export type {
  CompanyContradictionFinding,
  CompanyDimensionCoverage,
  CompanyFinding,
  CompanyIntelligenceFocus,
  CompanyIntelligenceRequest,
  CompanyIntelligenceResult,
  CompanyIntelligenceTelemetry,
  CompanyMaterialChangeFinding,
} from "./company/contracts.js";
export {
  contradictionFindings,
  coverageByDimension,
  deterministicFindings,
  informationConfidence,
  institutionalNotes,
  materialChangeFindings,
  type DeterministicInput,
} from "./company/deterministic.js";
export {
  asksAboutChange,
  asksAboutGaps,
  dimensionForKnowledgeKey,
  focusFromQuestion,
} from "./company/dimensions.js";
export {
  COMPANY_KNOWLEDGE_LIMIT,
  COMPANY_PASSAGE_LIMIT,
  createKnowledgeCompanyPort,
  createRetrievalEvidencePort,
  createToolCanonicalPort,
  createToolResearchPort,
} from "./company/adapters.js";
export type {
  CompanyCanonicalPort,
  CompanyEvidencePort,
  CompanyKnowledgePort,
  CompanyResearchPort,
  CompanyResearchRead,
  PublicWebComparisonNote,
  PublicWebSource,
} from "./company/ports.js";
export {
  COMPANY_INTELLIGENCE_ID,
  COMPANY_INTELLIGENCE_VERSION,
  citePublicSources,
  createCompanyIntelligenceSpecialist,
  type CompanyIntelligenceDependencies,
} from "./company/specialist.js";
export {
  assertsAbsence,
  assertsForbiddenClaim,
  boundedTruthClass,
  validateModelFindings,
  type FindingValidation,
  type ValidationInput,
} from "./company/validation.js";

export {
  answerSteps,
  asksWhatIsOnBoard,
  boardItemFromWords,
  mentionsOwnBoard,
  nameInAsk,
  withoutBoardSave,
  createSpecialistQAnswer,
  type BoardKeeper,
  type SpecialistQAnswer,
  type SpecialistQAnswerDependencies,
  type QVisibilityNotebook,
} from "./answer.js";

export const PACKAGE_NAME = "@capital-q/q-specialists" as const;

// Recommendation explanations in Q's voice (CQ-REC-007 C). The facts come
// from the recommendation model; this only phrases them.
export {
  createRecommendationNarrator,
  groundingFailure,
  NARRATION_UNAVAILABLE_REASONS,
  type NarratableFactor,
  type NarrationUnavailableReason,
  type RecommendationNarration,
  type RecommendationNarrationRequest,
  type RecommendationNarrator,
  type RecommendationNarratorDependencies,
} from "./recommendation/narrator.js";
// MATCH block (ADR 0052): Q's view beside a computed fit.
export {
  createFitQViewer,
  fitQViewGroundingFailure,
  type FitQViewer,
  type FitQViewerDependencies,
  type FitQViewRequest,
} from "./recommendation/fit-q-view.js";

export {
  applyRevisedBodies,
  composeInvestmentBrief,
  inventsFigures,
  type ComposedInvestmentBrief,
} from "./company/investment-brief.js";

export {
  composePitchDeck,
  type ComposedPitchDeck,
} from "./company/pitch-deck.js";

export {
  createBriefReviser,
  type BriefReviser,
} from "./company/brief-reviser.js";

export type { ArtifactPreparationPort } from "./company/artifact-port.js";
export {
  retrievedSources,
  type ArtifactSourceRef as ArtifactCompositionSource,
} from "./company/artifact-port.js";
export {
  latestArtifactIn,
  prepareOrReviseArtifact,
  type ArtifactPreparationOutcome,
  type ArtifactPreparation,
} from "./company/prepare-artifact.js";
export { createToolOwnMandatePort } from "./own-mandate-port.js";
export {
  createToolOwnRecordsPort,
  type QOwnRecordsPort,
} from "./own-records-port.js";
export {
  resolveOwnRecord,
  type OwnRecordMatch,
  type OwnRecordNames,
} from "./company/own-names.js";
export {
  composeOwnMandateDocument,
  type MandateLabels,
  OWN_MANDATE_ARTIFACT_TYPE,
  type OwnMandateDocument,
} from "./own-mandate-document.js";

export {
  illustrateDeck,
  type StockPhoto,
  type StockPhotoPort,
} from "./company/deck-photos.js";

// DOCS block: one answer as a document, for the per-answer PDF control.
export {
  ANSWER_DOCUMENT_ARTIFACT_TYPE,
  composeAnswerDocument,
  type AnswerDocument,
} from "./answer-document.js";

// DOCS block: the document studio's steps.
export {
  applyPolish,
  auditDocument,
  brandDeck,
  createDeckPolisher,
  designDeck,
  fitPolish,
  keepOnlyGroundedVisuals,
  refineCharts,
  runDocumentStudio,
  ungroundedFigures,
  type DeckPolisher,
  type DocumentStudioInput,
  type StudioBrand,
} from "./company/document-studio.js";

// Q room W5 (R8): the document pipeline.
export {
  inCompanyVoice,
  splitStatement,
  statFigure,
  TAGLINE_WORDS_MAX,
  taglineOf,
  writeDeckSlides,
} from "./company/deck-writer.js";
export { visibleStageOf } from "./company/prepare-artifact.js";
export {
  applyDocumentEdit,
  editInstruction,
  fillInstruction,
  fillPlaceholder,
  groundingOf,
  type ComposedDocument,
  type DocumentEditOutcome,
} from "./company/document-edits.js";
export type { DocumentPipelinePort } from "./company/artifact-port.js";
export {
  addGapPlaceholders,
  applyFixes,
  chooseLayouts,
  composeGeneralDocument,
  creditInNotes,
  DOCUMENT_KINDS,
  FIX_ROUNDS_MAX,
  GENERATED_IMAGES_MAX,
  markOwnPictureSpaces,
  reviewDocument,
  runDocumentPipeline,
  SLIDE_BODY_WORDS_MAX,
  type DocumentCritic,
  type DocumentFix,
  type DocumentKind,
  type DocumentPipelineInput,
  type DocumentPipelineResult,
  type DocumentReview,
  type OwnPicturePort,
} from "./company/document-pipeline.js";
// Deck wave 8: firm figures after the polish, the founder's own raise and
// team, and never an empty slide.
export {
  fillOwnSlides,
  formatAmount,
  neverEmptySlides,
  placeholderDetail,
  promoteFirmFigures,
  type OwnDeckFacts,
  type OwnDeckFigure,
} from "./company/deck-figures.js";
// Deck quality: the founder's own deck from their own records.
export {
  shapeOwnDeck,
  useOfFunds,
  withKickers,
  type ShapedDeck,
} from "./company/deck-shape.js";
export {
  createDeckPageRenderer,
  createVisionDocumentCritic,
  fixesFrom,
  type DeckPageRenderer,
  type DocumentCriticRun,
} from "./company/document-critic.js";

// DOCS block: generated illustrations.
export {
  illustrateWithGenerated,
  illustrationPrompt,
  ILLUSTRATIONS_PER_DECK,
  type IllustrationPort,
} from "./company/deck-illustrations.js";
export {
  approvesByWords,
  decidePending,
  followsUpCard,
  preparedAgain,
  PREPARE_AGAIN_OFFER,
  startPendingDecision,
  type PendingDecisionStart,
  declinesByWords,
  isReplyToCard,
  readyLine,
  restatesCard,
  statusLine,
  whichToDecideLine,
  askForChangeLine,
  WHICH_TO_APPROVE,
  WHICH_TO_DECLINE,
  type DecisionReading,
  type PendingTurnReading,
  type PendingDecisionContext,
  type PendingDecisionOutcome,
  type PendingDecisionPort,
  type PendingDecisionStatus,
} from "./pending-decision.js";
export {
  actOnHandOver,
  createToolHandOverPort,
  handOverSubjectOf,
  HAND_OVER_CALL_PURPOSE,
  type HandOverOutcome,
  type HandOverSubject,
  type QHandOverPort,
} from "./hand-over.js";
export {
  callPrepLine,
  callPrepUnresolvedLine,
  isCallPrepUnresolved,
  type CallPrep,
  type CallPrepUnresolved,
  type QCallPrepPort,
} from "./call-prep.js";
export { orderCheckLine, referenceLeadOf } from "./list-order.js";
export {
  createToolTeamJobPort,
  earlierRequestGoal,
  priorAnswerOf,
  teamJobBlocks,
  ownWorkSummary,
  teamJobLine,
  type QTeamJobPort,
  type TeamJobAudience,
  type TeamJobOutcome,
  type TeamJobPriorAnswer,
} from "./team-job.js";
export {
  actOnDelegation,
  createToolDelegationPort,
  DELEGATION_CANDIDATE,
  DELEGATION_TOOL,
  delegationLine,
  type DelegationContext,
  type QDelegationPort,
} from "./delegation.js";
export {
  createToolProfileGapsPort,
  type ProfileGapReader,
  type ProfileGapReading,
  type ProfileGapSource,
  type QProfileGapsPort,
} from "./profile-gaps.js";
export {
  appActionOf,
  createToolAppActionPort,
  pendingAppActionStore,
  TurnAppActionSchema,
  type PendingAppAction,
  type PendingAppActionStore,
  type QAppActionPort,
  type QAppActionPrepared,
  type QAppActionRedirect,
  type TurnAppAction,
} from "./app-action-turn.js";
export {
  createPlanOfferLine,
  createToolReadinessLead,
} from "./readiness-lead.js";
export {
  discoveryActiveIn,
  readCoreSnapshot,
  type ConversationCoreScope,
  type ConversationCoreSnapshot,
  type ConversationCoreStore,
} from "./conversation-core.js";
export {
  focusFromHistory,
  listsFromHistory,
  listsFromManifest,
  referenceAskOf,
  resolutionNote,
  resolveReference,
  type ConversationEntity,
  type ReferenceAsk,
  type ResolvedReference,
} from "./conversation-entities.js";

export {
  createToolOpenRecordPort,
  openTarget,
  referenceNote,
  rehearseWithPersonCard,
  rehearsalNameOf,
  repeatedAction,
  shownItems,
  type LastAction,
  type OpenTarget,
  type PersonCardRehearsal,
  type QOpenRecordPort,
  type ShownItem,
} from "./references.js";
export {
  counterpartNavigationRecords,
  createOpenRecordNavigationResolver,
  recordPageForRoute,
} from "./page-moves.js";
// RECOVERY-2026-10 (C): navigation read by code at the end of the utterance.
export {
  resolveFastNavigation,
  resolveNamedRecord,
  withTabs,
  type FastNavigation,
  type NamedRecordResolution,
  type OpenRecordIntent,
} from "./fast-navigation.js";
export {
  namedRecordRequestOf,
  namedRecordShortcutOf,
} from "./named-record-request.js";
// Lane 7: close, back, scroll, a control and a document by name, by code.
export {
  consequentialLabel,
  documentAskOf,
  instantRequestOf,
  type DocumentAsk,
  type InstantPageAct,
  type InstantRequest,
} from "./instant-request.js";
export {
  documentNamedExactly,
  documentShortcutOf,
} from "./document-shortcut.js";
export {
  contextAskOf,
  type ContextAsk,
  type ContextPart,
  type ContextPointer,
} from "./context-request.js";
export {
  PROFILE_SECTION_WORDS,
  screenTabTarget,
  tabAskOf,
  tabPlace,
  type TabAsk,
} from "./tab-request.js";
export {
  deckSectionSpeech,
  deckSpeech,
  type DeckSpeech,
} from "./deck-speech.js";

export {
  knownEntityLaneOf,
  lastShownEntityId,
  type KnownEntityMatch,
  type KnownEntityMatcher,
  type PreparedFollowUpPort,
} from "./fast-lane.js";
export { pipelineSummaryLine, type PipelineRow } from "./pipeline-summary.js";
export {
  teamInviteAskOfReading,
  teamInviteAskOfWords,
  type TeamInviteAsk,
} from "./team-invite-help.js";

// Situation-first planning (2026-10-28): the situation dossier, read as the asker.
export * from "./situation/index.js";
export {
  createNamedCompanyPort,
  type NamedCompanyRecord,
  type QNamedCompanyPort,
} from "./named-company.js";
export {
  bindHeardName,
  createToolNameCandidatesPort,
  nameReadings,
  type NameCandidate,
  type QNameCandidatesPort,
} from "./name-candidates.js";
// Situation-first planning (S5, S6): the answer's port to the plan job.
export {
  offeredPlanAccepted,
  offeredPlanChoice,
  planAskRoutes,
  PLAN_OFFER_OPTIONS,
  PLAN_OFFER_QUESTION,
  PLAN_OFFER_RUN,
  PLAN_OFFER_SUMMARY,
  PLAN_OFFER_WHOLE,
  PLAN_OFFER_WITHOUT_CARD,
  PLAN_READ_CLOSE,
  readPlanChoice,
  type QPlanAskReading,
  type QPlanJobPort,
  type QPlanReadPart,
  type QPlanRunOutcome,
  type QPlanStartOutcome,
} from "./plan-job-port.js";
