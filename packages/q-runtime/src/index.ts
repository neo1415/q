/**
 * @capital-q/q-runtime
 *
 * Owns: the durable spine of a Q interaction — conversations, conversation
 * messages, runs, append-only run events (schema `q_runtime`) — plus the
 * deterministic run lifecycle policy, cancellation semantics, ownership
 * checks, idempotent creation and the application services the Q API
 * composes.
 *
 * Does not own: orchestration (CQ-Q-003), the Context Firewall (CQ-Q-004),
 * models (CQ-Q-005), prompts (CQ-Q-006), tools (CQ-Q-007), approvals
 * (CQ-Q-008), the stream transport (CQ-Q-009), retrieval, or Q knowledge.
 * Nothing here reasons, and nothing here can reach a model.
 *
 *   Q conversation ≠ Q institutional memory
 *   Q message      ≠ canonical company truth
 *   Q run          ≠ Q Knowledge Object
 *   Q run event    ≠ domain event ≠ audit event
 *   run accepted   ≠ analysis completed
 *
 * Server-side only.
 */

export {
  Q_CONVERSATION_CONTEXT_TYPES,
  QConversationContextTypeSchema,
  toQMessage,
  toQRunHandle,
  toQRunSummary,
  toQStreamEvent,
  type NewQConversation,
  type NewQConversationMessage,
  type NewQRun,
  type NewQRunEvent,
  type QConversation,
  type QConversationContextType,
  type QConversationDigest,
  type QConversationMessage,
  type QRunEventRecord,
  type QRunRecord,
} from "./contracts/index.js";

export {
  CONVERSATION_LEDGER_BUILDER_VERSION,
  CONVERSATION_SUMMARY_GATE_VERSION,
  EMPTY_CONVERSATION_LEDGER,
  LEDGER_ENTITIES_MAX,
  LEDGER_ENTITY_KINDS,
  LEDGER_LISTS_MAX,
  LEDGER_VIAS,
  OPEN_THREADS_MAX,
  QConversationLedgerSchema,
  QLedgerEntitySchema,
  QLedgerListSchema,
  QLedgerRefSchema,
  QOpenThreadSchema,
  QOpenThreadsSchema,
  type QConversationLedger,
  type QConversationState,
  type QConversationSummaryRevision,
  type QLedgerEntity,
  type QLedgerEntityKind,
  type QLedgerList,
  type QLedgerVia,
  type QOpenThread,
  type QRetrievalFocus,
} from "./contracts/conversation-state.js";
export {
  gateConversationSummary,
  SUMMARY_MAX_CHARS,
  type SummaryGateOutcome,
} from "./domain/conversation-summary-gate.js";
export {
  planSummarySupersession,
  SUMMARY_CORRECTION_GATE_VERSION,
  supersedeConversationSummary,
  type SummarySupersession,
  type SummarySupersessionDependencies,
  type SummarySupersessionOutcome,
} from "./application/summary-supersession.js";

export {
  QConversationArchivedError,
  QConversationNotFoundError,
  QMessageCreationConflictError,
  QRunAlreadyTerminalError,
  QRunCreationConflictError,
  QRunNotAcceptingMessagesError,
  QRunNotFoundError,
  QRunTransitionError,
  QRunVersionConflictError,
  QSubjectNotFoundError,
  QSubjectUnsupportedError,
} from "./domain/errors.js";
export {
  acceptsMessages,
  allowedTransitionsFrom,
  assertTransition,
  canTransition,
  consequenceClassFor,
  decideCancellation,
  INITIAL_Q_RUN_STATUS,
  Q_RUN_TRANSITIONS,
  type QCancellationDecision,
} from "./domain/lifecycle.js";
export {
  hashAppendQRunMessageRequest,
  hashCreateQRunRequest,
  hashMessageIdempotencyKey,
  hashRunIdempotencyKey,
} from "./domain/idempotency.js";
export {
  UTTERANCE_REF_PATTERN,
  withoutSupersededUtterances,
} from "./domain/utterances.js";
export {
  ownsActorScope,
  ownsConversation,
  ownsOnboarding,
  type OwnActorScopeKind,
  type OwnScopeAccess,
  type OwnScopeOptions,
} from "./domain/own-scopes.js";
export { withoutNonSpeechTags } from "./domain/non-speech.js";
export {
  closestByName,
  comparable,
  distance,
  nameSkeleton,
} from "./domain/names.js";
export {
  createCapitalObjectiveQSubjectResolver,
  createCompanyQSubjectResolver,
  createDocumentQSubjectResolver,
  createInvestorOrganisationQSubjectResolver,
  createOrganisationQSubjectResolver,
  createQSubjectResolverRegistry,
  createRelationshipQSubjectResolver,
  createSelfUserQSubjectResolver,
  type QRelationshipPartiesPort,
  type QSubjectResolver,
  type QSubjectResolverRegistry,
  type QSubjectViewPort,
  type ResolvedQSubject,
} from "./domain/subjects.js";

export type { QRuntimeDependencies } from "./application/dependencies.js";
export {
  CONVERSATION_STATE_CACHE_MAX,
  CONVERSATION_STATE_CACHE_MAX_AGE_MS,
  createConversationStateCache,
  type QConversationStateCache,
  type QConversationStateCacheEntry,
  type QConversationStateKey,
} from "./application/conversation-state-cache.js";
export type {
  QConversationMessageRepository,
  QConversationRepository,
  QConversationStateRepository,
  QConversationSearch,
  QPastTurn,
  QPastTurnSearch,
  QMessageCreationRequestStore,
  QRunCreationRequestStore,
  QRunEventRepository,
  QRunMoveChain,
  QRunRepository,
  QRunTransition,
  QRuntimeRepositories,
} from "./application/ports.js";
export {
  appendRunEvent,
  appendRunEventAtomic,
  type QRunEventInput,
} from "./application/run-events.js";
export type {
  CreateQRunCommand,
  CreateQRunResult,
  CreateQQuietRunResult,
} from "./application/create-run.js";
export type { GetQRunQuery, GetQRunResult } from "./application/get-run.js";
export {
  conversationTitle,
  toQConversationSummary,
  type ArchiveQConversationCommand,
  type GetQConversationQuery,
  type GetQConversationResult,
  type ListQConversationsQuery,
  type ListQConversationsResult,
} from "./application/conversations.js";
export type {
  AppendQRunMessageCommand,
  AppendQRunMessageResult,
} from "./application/append-message.js";
export type {
  CancelQRunCommand,
  CancelQRunResult,
} from "./application/cancel-run.js";
export {
  createQRuntimeService,
  type QRuntimeService,
  type QRuntimeServiceOptions,
} from "./application/service.js";

export {
  createUnconfiguredQActions,
  createUnconfiguredQAnswer,
  createUnconfiguredQRetrieval,
  createUnconfiguredQTools,
  neverPause,
  QSpeculationCancelledError,
  type QAnswerSpeculation,
  type ContextFirewallDecision,
  type ContextFirewallPort,
  type ContextFirewallRequest,
  type QAnswerOutcome,
  type QRecordedOffer,
  type QOpenResolution,
  type QResolutionCounterparty,
  type QAnswerPort,
  type QPrereadInput,
  type QAnswerRequest,
  type QChartIntent,
  type QConversationFetch,
  type QCapabilityManifest,
  type QResearchDirective,
  type QQuestionSequenceStep,
  type QCancelInput,
  type QOrchestrationInput,
  type QOrchestrationSubjectContext,
  type QOrchestrator,
  type QPausePolicy,
  type QResumeInput,
  type QRetrievalOutcome,
  type QRetrievalPort,
  type QRetrievalRequest,
  type QActionExecuteContext,
  type QActionExecuteOutcome,
  type QActionPort,
  type QActionPrepareContext,
  type QActionPrepareOutcome,
  type QOfferedTool,
  type QToolCallOutcome,
  type QToolCallStatusOutcome,
  type QToolExecutionContext,
  type QToolFocus,
  type QToolPort,
  type QToolProposal,
  type QToolResult,
} from "./application/orchestration.js";
export {
  createQOrchestrationRuntime,
  runRef,
  type QLifecycleOutcome,
  type QOrchestrationRuntime,
  type QRunRef,
} from "./application/orchestration-runtime.js";
export {
  QOrchestrationVersionError,
  QRunAlreadyStartedError,
  QRunNotResumableError,
} from "./domain/orchestration-errors.js";

export {
  boundConversationSearch,
  createPostgresQRuntimeRepositories,
} from "./infrastructure/postgres-q-runtime-repositories.js";
export { createPostgresQRunEventNotifier } from "./infrastructure/postgres-run-event-notifier.js";
export {
  coalesceDeltas,
  createInProcessQLiveDeltaBus,
  createInProcessQRunEventNotifier,
  createQRunStreamService,
  projectPublicStreamEvent,
  Q_RUN_EVENTS_CHANNEL,
  QRunEventNoticeSchema,
  type QLiveDelta,
  type QLiveDeltaBus,
  type QLiveDeltaListener,
  type QRunEventListener,
  type QRunEventNotice,
  type QRunEventNotifier,
  type QRunEventPublisher,
  type QRunStreamDependencies,
  type QRunStreamItem,
  type QRunStreamOpenInput,
  type QRunStreamOptions,
  type QRunStreamService,
  type QRunStreamStats,
} from "./application/stream.js";

export const PACKAGE_NAME = "@capital-q/q-runtime" as const;
export {
  createOrphanedRunSweep,
  ORPHAN_ENGINE_WINDOW_MS,
  type OrphanedRunSweepDependencies,
  type OrphanedRunSweepResult,
} from "./application/orphaned-runs.js";
export {
  createRunEngineHeartbeat,
  ENGINE_HEARTBEAT_INTERVAL_MS,
  RUN_STALL_AFTER_MS,
  type RunEngineHeartbeat,
} from "./application/engine-heartbeat.js";
export {
  createRunProgress,
  type RunProgress,
} from "./application/run-progress.js";
// ETIQUETTE block (ADR 0050): a person's own business etiquette guide.
export {
  createPostgresEtiquetteGuideStore,
  type EtiquetteGuideOwner,
  type PersonalEtiquetteGuide,
  type PersonalEtiquetteGuideStore,
  type PersonalEtiquetteSourceKind,
  type SavePersonalEtiquetteGuide,
} from "./infrastructure/postgres-etiquette-guides.js";
// Decision 112: an organisation's own guide ("How Q speaks for us").
export {
  createPostgresOrganisationEtiquetteStore,
  type OrganisationEtiquetteGuide,
  type OrganisationEtiquetteOwner,
  type OrganisationEtiquetteStore,
  type OrganisationEtiquetteVersion,
} from "./infrastructure/postgres-organisation-etiquette.js";
// Mobile (4 Dec 2026): a first-stage report's next steps, the person's own.
export {
  createPostgresWorkReportSteps,
  type WorkReportOwner,
  type WorkReportStepStore,
} from "./infrastructure/postgres-work-report-steps.js";
