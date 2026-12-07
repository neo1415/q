/**
 * @capital-q/q-tools
 *
 * Owns: the Capital Q-owned Tool Registry (doc 12 §33) — versioned,
 * source-controlled tool definitions with Zod input and output, risk
 * class, required capabilities, allowed purposes, approval and
 * idempotency semantics and an enabled/disabled status — the
 * deterministic execution pipeline (doc 12 §29; doc 15 §50-52), and the
 * V1 SAFE_READ tools over the owning contexts' public query ports:
 * GET_COMPANY, GET_CAPITAL_OBJECTIVE, GET_INVESTOR_MANDATE and
 * SEARCH_COMPANIES.
 *
 * Does not own: models or providers (the Model Gateway projects these
 * definitions), prompts, the Context Firewall (whose plan every tool
 * obeys), approvals (CQ-Q-008), retrieval, Q knowledge, or any write.
 * There is no SQL tool, no arbitrary HTTP tool and no shell; the only
 * outbound capability here is the bounded public-web research port
 * (CQ-Q-RESEARCH-001), whose queries are composed from allowed words and
 * whose reads are limited to URLs a search in the same run surfaced. An
 * approved MCP server's tool enters this registry only as a definition
 * of its own, with Capital Q's schemas and authorize step, through
 * @capital-q/q-connectors.
 *
 *   tool offered   ≠ tool authorised ≠ tool executed
 *   tool result    ≠ canonical truth ≠ instruction
 *   modality       ≠ authority        (one registry for text and, later, voice)
 *
 * Server-side only.
 */

export {
  allow,
  defineQTool,
  deny,
  NOT_AVAILABLE_MESSAGE,
  Q_TOOL_FAILURE_CODES,
  Q_TOOL_STATUSES,
  QToolArgumentError,
  type AnyQToolDefinition,
  type QToolAuthorization,
  type QToolDefinition,
  type QToolFailureCode,
  type QToolStatus,
} from "./definition.js";
export {
  actorWideScope,
  boundScopeFor,
  planScopeKinds,
  scopesOfKind,
} from "./plan.js";
export {
  ownsConversation,
  ownsOnboarding,
  type OwnConversationAccess,
} from "./own-conversation.js";
export type {
  InvestorFeedCompany,
  InvestorFeedDecision,
  CompanyCatalogCandidate,
  CompanyCatalogPort,
  InvestorFeedPort,
  ConversationProposal,
  PendingProposalContext,
  PendingProposalPort,
  QCardReadPort,
  ProfileChangePort,
  ProfileGapsPort,
  ResearchableFounderAnswer,
  ProposalPlainStatus,
  ApprovalInboxPort,
  EvidenceDocumentsPort,
  AttachedDocumentsPort,
  AttachedDocumentIdentity,
  OwnRecordKind,
  OwnRecordsPort,
  RecordChange,
  RecordChangePort,
  RelationshipMailPort,
  InboundEmailFacts,
  InboundEmailPort,
  InboundEmailSummary,
  DocumentRevisionPort,
  DocumentEditPort,
  OwnDocumentsPort,
  QToolPorts,
  ResearchReadingsPort,
  DiligenceFollowUp,
  ResearchReadingsSourceInput,
  PitchMomentPort,
  CompanyPitchTranscript,
  RelationshipIntelligencePort,
  OwnRelationship,
  OwnRelationships,
  EmailIntelligencePort,
  VisibilityIntelligencePort,
} from "./ports.js";
export {
  createClientActionTools,
  createOpenWebsiteTool,
  createReloadPageTool,
  createSetThemeTool,
  createSetQMotionTool,
  createSetLayoutTool,
  SetLayoutInputSchema,
  type SetLayoutInput,
  type WorkspaceReader,
  createSetVoiceTool,
  createSignOutTool,
  SET_Q_MOTION,
  SET_LAYOUT,
  SET_VOICE,
  SIGN_OUT,
  OPEN_PAGE,
  createOpenPageTool,
  createShowTool,
  ownRecord,
  SHOW,
  ShowInputSchema,
  type ShowInput,
  findRecordByName,
  matchCounterpart,
  namesOwnScreen,
  spokenNameScore,
  nameSimilarity,
  CONTROL_SCREEN,
  OPERATE_SCREEN,
  OperateScreenInputSchema,
  Q_CONTROL_KIND_ACTS,
  createOperateScreenTool,
  resolveControlTarget,
  type OperateScreenInput,
  type ScreenControlsReader,
  CONTROL_DOCUMENT,
  createControlDocumentTool,
  ControlScreenInputSchema,
  createControlScreenTool,
  SET_DISCOVER_FILTERS,
  SetDiscoverFiltersInputSchema,
  createSetDiscoverFiltersTool,
  type SetDiscoverFiltersInput,
  OPEN_WEBSITE,
  OpenWebsiteInputSchema,
  RELOAD_PAGE,
  SET_THEME,
  SetThemeInputSchema,
  siteHost,
} from "./tools/client-actions.js";
export {
  CONTINUE_ONBOARDING,
  ContinueOnboardingInputSchema,
  createContinueOnboardingTool,
  createOnboardingReminderTools,
  createSetOnboardingRemindersTool,
  SET_ONBOARDING_REMINDERS,
  SetOnboardingRemindersInputSchema,
  SetOnboardingRemindersOutputSchema,
  type OnboardingRemindersPort,
} from "./tools/onboarding-reminders.js";
export {
  createGetQCardTool,
  handleFrom,
  GET_Q_CARD,
  GetQCardInputSchema,
  GetQCardOutputSchema,
  type GetQCardOutput,
} from "./tools/q-card.js";
export {
  OWN_RECORD_KINDS,
  PROFILE_ANSWER_FIELDS,
  RESEARCHABLE_FOUNDER_ANSWERS,
  PROPOSAL_PLAIN_STATUSES,
  type ProfileAnswerField,
} from "./ports.js";
export {
  explicitlyApproves,
  mayStandAsApproval,
  readApprovalWords,
  readEditRequest,
  type ApprovalScope,
  type ApprovalWords,
} from "./approval-words.js";
export {
  APPROVE_PENDING_OUTCOMES,
  APPROVE_PENDING_PROPOSAL,
  ApprovePendingProposalInputSchema,
  ApprovePendingProposalOutputSchema,
  createApprovePendingProposalTool,
  type ApprovePendingProposalInput,
  type ApprovePendingProposalOutput,
  createDeclinePendingProposalTool,
  DECLINE_PENDING_OUTCOMES,
  DECLINE_PENDING_PROPOSAL,
  DeclinePendingProposalOutputSchema,
  type DeclinePendingProposalOutput,
} from "./tools/pending-proposal.js";
export {
  createListMyDocumentsTool,
  createReadMyDocumentTool,
  documentText,
  READ_MY_DOCUMENT,
  createListPendingApprovalsTool,
  createOwnWorkTools,
  createEditMyDocumentTool,
  EDIT_MY_DOCUMENT,
  EditMyDocumentInputSchema,
  EditMyDocumentOutputSchema,
  createReviseMyDocumentTool,
  LIST_MY_DOCUMENTS,
  REVISE_MY_DOCUMENT,
  ReviseMyDocumentInputSchema,
  ReviseMyDocumentOutputSchema,
  type ReviseMyDocumentInput,
  type ReviseMyDocumentOutput,
  LIST_PENDING_APPROVALS,
} from "./tools/own-work.js";
export {
  createListUploadedDocumentsTool,
  heldBackFromQ,
  ownDocumentQUse,
  createOwnRecordTools,
  createReadMyRecordTool,
  createReadRelationshipEmailTool,
  createReassessReadinessTool,
  LIST_UPLOADED_DOCUMENTS,
  READ_MY_RECORD,
  READ_RELATIONSHIP_EMAIL,
  REASSESS_READINESS,
} from "./tools/own-records.js";
export {
  CHEQUE_ANSWER_FIELDS,
  createProposeProfileAnswerTool,
  createRecordChangeTools,
  ProposeProfileAnswerInputSchema,
  ProposeRecordChangeOutputSchema,
  PROPOSE_PROFILE_ANSWER,
} from "./tools/record-changes.js";
export {
  createRelationshipTools,
  GET_RELATIONSHIP,
  GetRelationshipInputSchema,
  GetRelationshipOutputSchema,
  LIST_INCOMING_INTEREST,
  LIST_MY_RELATIONSHIPS,
  ListIncomingInterestOutputSchema,
  ListMyRelationshipsOutputSchema,
  type ListMyRelationshipsOutput,
  PROPOSE_EXPRESS_INTEREST,
  PROPOSE_INTEREST_ANSWER,
  ProposalOutputSchema,
  type GetRelationshipOutput,
} from "./tools/relationships.js";
// R34: relationship chat tools.
export {
  CHAT_MESSAGE_SEND,
  ChatProposalOutputSchema,
  ERRAND_START,
  type ErrandPlan,
  createChatTools,
  LIST_MESSAGES,
  ListMessagesInputSchema,
  ListMessagesOutputSchema,
  MEETING_CANCEL,
  MEETING_RESCHEDULE,
  MEETING_SCHEDULE,
  PROPOSE_CHAT_MESSAGE,
  PROPOSE_MEETING,
  PROPOSE_REMINDER,
  ProposeChatMessageInputSchema,
  REMINDER_CREATE,
  type ChatIntelligencePort,
  type ChatProposal,
  type ChatProposalOutput,
  type ListMessagesInput,
  type ListMessagesOutput,
  type ProposeChatMessageInput,
} from "./tools/chat.js";
// Founder direction 2026-09-29: errands, one approval for a plan.
export {
  createErrandTools,
  PROPOSE_ERRAND,
  ProposeErrandInputSchema,
  type ProposeErrandInput,
} from "./tools/errands.js";
// BIZ-008: meetings and reminders.
export {
  createScheduleTools,
  FIND_MEETING_TIMES,
  FindMeetingTimesInputSchema,
  FindMeetingTimesOutputSchema,
  LIST_SCHEDULE,
  DISMISS_REMINDER,
  PROPOSE_MEETING_CHANGE,
  ProposeMeetingChangeInputSchema,
  ProposeMeetingInputSchema,
  ProposeReminderInputSchema,
  type ProposeMeetingChangeInput,
  type ProposeMeetingInput,
  type ProposeReminderInput,
  type ScheduleIntelligencePort,
} from "./tools/schedule.js";
export {
  createProposeEmailTool,
  PROPOSE_EMAIL,
  ProposeEmailInputSchema,
  ProposeEmailOutputSchema,
  type ProposeEmailInput,
  type ProposeEmailOutput,
} from "./tools/email.js";
export {
  READ_MEETING_RECORD,
  MEETING_TRANSCRIPT_CHARS_MAX,
  ReadMeetingRecordInputSchema,
  ReadMeetingRecordOutputSchema,
  boundedTranscript,
  createReadMeetingRecordTool,
  meetingProposals,
  type MeetingRecordPort,
  type ReadMeetingRecordOutput,
} from "./tools/meeting-record.js";
export {
  GET_PITCH_MOMENT,
  GetPitchMomentInputSchema,
  GetPitchMomentOutputSchema,
  viewedPitchIn,
  type GetPitchMomentOutput,
} from "./tools/pitch-moment.js";
export {
  createReadCompanyPitchesTool,
  READ_COMPANY_PITCHES,
} from "./tools/pitch-transcripts.js";
export {
  createReadCompanyFiguresTool,
  READ_COMPANY_FIGURES,
  shapeCompanyFigures,
} from "./tools/company-figures.js";
export {
  GET_DISCLOSURE_STATE,
  GetDisclosureStateOutputSchema,
  type GetDisclosureStateOutput,
} from "./tools/visibility.js";
export {
  createQToolRegistry,
  inputJsonSchemaOf,
  Q_TURN_TOOLS_MAX,
  toolAreaOf,
  toOfferedTool,
  type QToolRecord,
  type QToolRegistry,
  type QToolVersionId,
} from "./registry.js";
export {
  createQToolExecutor,
  type QToolExecutorDependencies,
} from "./executor.js";
export {
  createGetCompanyTool,
  GET_COMPANY,
  GetCompanyInputSchema,
  GetCompanyOutputSchema,
  type GetCompanyInput,
  type GetCompanyOutput,
} from "./tools/get-company.js";
export {
  createGetCapitalObjectiveTool,
  GET_CAPITAL_OBJECTIVE,
  GetCapitalObjectiveInputSchema,
  GetCapitalObjectiveOutputSchema,
  type GetCapitalObjectiveInput,
  type GetCapitalObjectiveOutput,
} from "./tools/get-capital-objective.js";
export {
  createGetInvestorMandateTool,
  GET_INVESTOR_MANDATE,
  GetInvestorMandateInputSchema,
  GetInvestorMandateOutputSchema,
  type GetInvestorMandateInput,
  type GetInvestorMandateOutput,
} from "./tools/get-investor-mandate.js";
export {
  createSearchCompaniesTool,
  SEARCH_COMPANIES,
  SearchCompaniesInputSchema,
  SearchCompaniesOutputSchema,
  type SearchCompaniesInput,
  type SearchCompaniesOutput,
} from "./tools/search-companies.js";
export { createDefaultQTools, createQTools } from "./default-tools.js";
export {
  ATTENTION_ITEMS_PER_SOURCE,
  ATTENTION_SOURCE_DEADLINE_MS,
  attentionSourcesFromPorts,
  createAttentionReader,
  createReadAttentionTool,
  Q_ATTENTION_PATH,
  READ_ATTENTION,
  READ_ATTENTION_PROVIDER_NAME,
  ReadAttentionInputSchema,
  readAttention,
  type AttentionPort,
  type AttentionReadContext,
  type AttentionReader,
  type AttentionSourceReader,
  type AttentionSources,
  type DataRoomAnswer,
  type ReadAttentionInput,
} from "./tools/attention.js";
export {
  ACCOUNT_DIGEST_SECTION_DEADLINE_MS,
  createAccountDigestReader,
  dataRoomAnswerEvents,
  digestRelationships,
  digestWork,
  diligenceEvents,
  owedIn,
  recentEvents,
  relationshipOrder,
  upcomingMeetings,
  type AccountDigestGateqPort,
  type AccountDigestPorts,
  type AccountDigestReader,
} from "./tools/account-digest.js";

export {
  createDiscoverCompaniesTool,
  DISCOVER_COMPANIES,
  DiscoverCompaniesInputSchema,
  DiscoverCompaniesOutputSchema,
  type DiscoverCompaniesOutput,
} from "./tools/discover-companies.js";
export {
  createDiscoverySlateTool,
  DISCOVERY_SLATE,
  DiscoverySlateInputSchema,
  DiscoverySlateOutputSchema,
  type DiscoverySlateInput,
  type DiscoverySlateOutput,
} from "./tools/discovery-slate.js";

export {
  createFindProspectiveInvestorsTool,
  FIND_PROSPECTIVE_INVESTORS,
  FindProspectiveInvestorsInputSchema,
  FindProspectiveInvestorsOutputSchema,
  type FindProspectiveInvestorsInput,
  type FindProspectiveInvestorsOutput,
} from "./tools/find-prospective-investors.js";

export {
  createRecommendationExplanationTool,
  RECOMMENDATION_EXPLANATION,
  RecommendationExplanationInputSchema,
  RecommendationExplanationOutputSchema,
  type RecommendationExplanationInput,
  type RecommendationExplanationOutput,
} from "./tools/recommendation-explanation.js";

export {
  ACCEPT_ONBOARDING_RECOMMENDATIONS,
  AcceptOnboardingRecommendationsInputSchema,
  CORRECT_ONBOARDING_ANSWERS,
  CorrectOnboardingAnswersInputSchema,
  type CorrectOnboardingAnswersInput,
  createOnboardingTools,
  FINISH_ONBOARDING,
  FinishOnboardingOutputSchema,
  type FinishOnboardingOutput,
  GET_ONBOARDING_STATE,
  OnboardingRecommendResultSchema,
  RECOMMEND_ONBOARDING_ANSWERS,
  RecommendOnboardingAnswersInputSchema,
  RecommendOnboardingAnswersOutputSchema,
  type AcceptOnboardingRecommendationsInput,
  type OnboardingRecommendResult,
  type RecommendOnboardingAnswersInput,
  type RecommendOnboardingAnswersOutput,
  OnboardingRecordResultSchema,
  OnboardingStateSchema,
  OnboardingStepStateSchema,
  RECORD_ONBOARDING_ANSWERS,
  RecordOnboardingAnswersInputSchema,
  RecordOnboardingAnswersOutputSchema,
  SET_ASIDE_ONBOARDING_STEPS,
  CONFIRM_ONBOARDING_AS_STATED,
  ConfirmOnboardingAsStatedInputSchema,
  type ConfirmOnboardingAsStatedInput,
  SetAsideOnboardingStepsInputSchema,
  type SetAsideOnboardingStepsInput,
  type OnboardingRecordResult,
  type OnboardingState,
  type OnboardingStepState,
  type OnboardingToolPort,
  type RecordOnboardingAnswersInput,
  type RecordOnboardingAnswersOutput,
} from "./tools/onboarding.js";
export const PACKAGE_NAME = "@capital-q/q-tools" as const;
export {
  createExtractPublicWebTool,
  EXTRACT_PUBLIC_WEB,
  ExtractPublicWebInputSchema,
  ExtractPublicWebOutputSchema,
  type ExtractPublicWebInput,
  type ExtractPublicWebOutput,
} from "./tools/extract-public-web.js";
export {
  createLookupPublicProfileTool,
  LOOKUP_PUBLIC_PROFILE,
  LookupPublicProfileInputSchema,
  LookupPublicProfileOutputSchema,
  type LookupPublicProfileInput,
  type LookupPublicProfileOutput,
} from "./tools/lookup-public-profile.js";
export {
  createResearchPublicWebTool,
  RESEARCH_PUBLIC_WEB,
  ResearchPublicWebInputSchema,
  ResearchPublicWebOutputSchema,
  type ResearchPublicWebInput,
  type ResearchPublicWebOutput,
} from "./tools/research-public-web.js";

export {
  createNotePreferenceTool,
  NOTE_PREFERENCE,
  NotePreferenceInputSchema,
  NotePreferenceOutputSchema,
  type NotePreferenceInput,
  type NotePreferenceOutput,
  type PreferenceNotePort,
} from "./tools/note-preference.js";

export {
  APP_ACTION_GROUPS,
  eligibleCapabilities,
  HOME_Q_CAPABILITY_GROUPS,
  INVESTOR_SCREENS,
  MANAGER_SCREENS,
  managesOrganisation,
  screenEligible,
  ORGANISATION_SCREENS,
  Q_CAPABILITIES,
  Q_CAPABILITY_EXCLUSIONS,
  Q_CAPABILITY_GROUPS,
  type QCapability,
  type QCapabilityApproval,
  type QCapabilityGroup,
  type QCapabilityHand,
  type QCapabilityRunFacts,
  type QCapabilitySurface,
} from "./capabilities.js";
// AUTO block: Q's delegated work tools (ADR 0030).
export {
  ANSWER_Q_WORK,
  createQWorkTools,
  ANY_HOUR_QUESTION,
  LIST_Q_WORK,
  PROPOSE_Q_OUTREACH,
  PROPOSE_STAND_IN,
  PROPOSE_STANDING_INSTRUCTION,
  ProposeQOutreachInputSchema,
  ProposeStandInInputSchema,
  ProposeStandingInstructionInputSchema,
  SET_AWAY,
  STOP_Q_WORK,
  type QWorkIntelligencePort,
  type QWorkJobResult,
  type QWorkTeamJob,
  type QWorkProposal,
} from "./tools/q-work.js";
// end AUTO block

// ADMIN block
export {
  createGetMyResultsReportTool,
  createGetMyResultsTool,
  createResultsTools,
  GET_MY_RESULTS,
  GET_MY_RESULTS_REPORT,
  resultsReportLinks,
  summariseResults,
  type ResultsToolPort,
} from "./tools/results.js";
// end ADMIN block
// DOCS block: the document studio's tools.
export {
  APPLY_MY_BRAND,
  AUDIT_MY_DOCUMENT,
  createDocumentStudioTools,
  GET_BRAND_KIT,
  ILLUSTRATE_MY_DOCUMENT,
  SUGGEST_BRAND_KIT,
  type DocumentStudioPort,
} from "./tools/documents.js";

// XLSX-001: a spreadsheet of their data, built by code.
export {
  createMakeSpreadsheetTool,
  MAKE_SPREADSHEET,
  MakeSpreadsheetInputSchema,
  MakeSpreadsheetOutputSchema,
  SPREADSHEET_ARTIFACT_TYPE,
  SPREADSHEET_FAILED_LINE,
  SPREADSHEET_NOTHING_LINE,
  SPREADSHEET_NOTHING_LINES,
  SPREADSHEET_SOURCES,
  type MakeSpreadsheetInput,
  type MakeSpreadsheetOutput,
  type ShownAnswer,
  type SpreadsheetPort,
} from "./tools/spreadsheet.js";
export {
  buildComparisonCardsSheet,
  buildComparisonSheet,
  buildFiguresSheet,
  buildPipelineSheet,
  buildRankedSheet,
  buildShownSheet,
  buildTableSheet,
  PIPELINE_FIT_COLUMNS,
  spreadsheetReceipt,
  spreadsheetSections,
  TABULAR_BLOCK_KINDS,
  tabularBlocks,
  type BuiltSpreadsheet,
  type PipelineFit,
  type PipelineFitJoin,
  type SheetChoice,
  type TabularBlock,
  type UnfilledColumn,
} from "./tools/spreadsheet-build.js";
export {
  buildOwnFinancialModelSheet,
  decimalOfMinor,
  MODEL_MONTHS_DEFAULT,
  ownModelNothingLine,
  type ModelAssumptions,
  type OwnFinancialFigure,
} from "./tools/spreadsheet-model.js";

// DAILY block: The Q Daily tools.
export {
  createGetQDailyTool,
  createQDailyTools,
  createSetQDailyPreferencesTool,
  GET_Q_DAILY,
  GetQDailyOutputSchema,
  SET_Q_DAILY_PREFERENCES,
  SetQDailyPreferencesInputSchema,
  REQUEST_Q_DAILY,
  createRequestQDailyTool,
  type QDailyToolPort,
} from "./tools/daily.js";
// Action parity (2026-10-02): a founder's Connection Request by name.
export {
  createProposeConnectionRequestTool,
  PROPOSE_CONNECTION_REQUEST,
  ProposeConnectionRequestInputSchema,
} from "./tools/connection-request-send.js";
// ADR 0040 (Proposed): Q tools generated from the app's action registry.
export {
  appActionKey,
  AppToolOutputSchema,
  createAppActionTools,
  createReadMyTool,
  READ_MY,
  ReadMyInputSchema,
  ReadMyOutputSchema,
  referenceCandidates,
  unmatchedWords,
  closestDocument,
  type AppApprovalPort,
  type AppToolOutput,
} from "./tools/app-actions.js";
// Live 2026-12-05: how a colleague is invited, as the product's own fact.
export {
  TEAM_INVITATION_GUIDE,
  invitationSteps,
  invitersWords,
  mayInvite,
  type TeamInvitationGuide,
} from "@capital-q/app-actions";
// Action parity (2026-10-02): Settings switches, by asking.
export {
  createOwnSettingsTools,
  createSetNotificationSettingsTool,
  createSetQPersonalityTool,
  SET_NOTIFICATION_SETTINGS,
  SET_Q_LANGUAGE,
  LANGUAGE_CONFIRMATIONS,
  SetQLanguageInputSchema,
  SetQLanguageOutputSchema,
  createSetQLanguageTool,
  type QLanguagePort,
  SET_Q_PERSONALITY,
  type NotificationSettingsPort,
  type QPersonalityPort,
} from "./tools/own-settings.js";
// BILLING block (ADR 0034)
export {
  createGetMyPlanTool,
  GET_MY_PLAN,
  gateQTool,
  MyPlanOutputSchema,
  type MyPlanOutput,
  type QEntitlementPort,
  type QEntitlementVerdict,
  type QPlanFeature,
  type QToolGate,
} from "./tools/plan.js";
export { Q_TOOL_GATES } from "./default-tools.js";
// C2: the versioned, plan-aware capability projection.
export {
  CAPABILITY_PLAN_FEATURES,
  CAPABILITY_PROJECTION_VERSION,
  cachedCapabilityPlan,
  capabilityProjectionRecord,
  projectCapabilities,
  readCapabilityPlan,
  type CachedCapabilityPlanReader,
  type CapabilityPlanCacheOptions,
  type QCapabilityPlanEntry,
  type QCapabilityPlanRead,
  type QCapabilityPlanStanding,
  type QCapabilityProjection,
} from "./capability-projection.js";
// end BILLING block

// ADMIN-3 block
export {
  createProposeHumanReviewTool,
  PROPOSE_HUMAN_REVIEW,
  ProposeHumanReviewInputSchema,
  type HumanReviewPort,
} from "./tools/human-review.js";
// end ADMIN-3 block

export {
  ConnectionRequestAnswerOutputSchema,
  connectionAnswerSummary,
  listedNames,
  matchPendingRequest,
  closestByName,
  nameSkeleton,
  relationshipTruth,
  prepareConnectionAnswer,
  standardOpeningMessage,
  PROPOSE_CONNECTION_REQUEST_ANSWER,
  ProposeConnectionRequestAnswerInputSchema,
  type ConnectionRequestAnswerOutput,
  type PendingConnectionRequest,
} from "./tools/connection-requests.js";
export {
  createFillProfileGapsTool,
  FILL_PROFILE_GAPS,
  FillProfileGapsInputSchema,
  FillProfileGapsOutputSchema,
  type FillProfileGapsInput,
  type FillProfileGapsOutput,
} from "./tools/profile-gaps.js";
export { isKnownTimeZone, zoneFromWords } from "./tools/local-time.js";
export { briefFacts } from "./tools/relationship-brief-facts.js";
export {
  createInboundEmailTools,
  createListMyInboundEmailsTool,
  createReadMyInboundEmailTool,
  LIST_MY_INBOUND_EMAILS,
  ListMyInboundEmailsInputSchema,
  ListMyInboundEmailsOutputSchema,
  READ_MY_INBOUND_EMAIL,
  ReadMyInboundEmailInputSchema,
  ReadMyInboundEmailOutputSchema,
} from "./tools/inbound-email.js";
export {
  USE_CAPABILITY,
  USE_CAPABILITY_MAX,
  USE_CAPABILITY_TOOL,
  UseCapabilityOutputSchema,
  matchCapabilities,
  type UseCapabilityOutput,
} from "./tools/use-capability.js";

// WORKFORCE block (J1, J4): a job the lead Q plans and the person approves.
export {
  PROPOSE_Q_JOB,
  createQJobTools,
  goalSubjects,
  nameSpans,
  type QJobNamePorts,
  type QJobPlanView,
  type QJobPort,
  QJobPriorAnswerSchema,
  type QJobPriorAnswer,
  type QJobSituationReads,
  situationReads,
  JOB_BRIEFS_MAX,
} from "./tools/q-job.js";
// MATCH block (ADR 0052): fit with the investor's own mandate, by Q.
export {
  FIT_PROFILE,
  FIT_TOP_CANDIDATES,
  createFitProfileTool,
  createFitTopCandidatesTool,
  FitProfileInputSchema,
  FitProfileOutputSchema,
  FitTopCandidatesInputSchema,
  FitTopCandidatesOutputSchema,
  type FitProfileInput,
  type FitProfileOutput,
  type FitTopCandidatesInput,
  type FitTopCandidatesOutput,
} from "./tools/fit.js";
// Investor promises (2026-10-07): assumptions, compare, thesis reading.
export {
  COMPANY_ASSUMPTIONS,
  FIT_COMPARE,
  THESIS_READING,
  createCompanyAssumptionsTool,
  createFitCompareTool,
  createThesisReadingTool,
  readOwnThesis,
  savedCompanyIds,
  type ThesisPorts,
} from "./tools/investor-promises.js";
export type {
  InvestorGatesPort,
  InvestorSectorFocusPort,
  SectorRef,
} from "./ports.js";
export {
  COACH_MY_DECK,
  createCoachMyDeckTool,
  createProfileMaterialTools,
  createReadCompanyDataRoomTool,
  createReadCompanyDeckTool,
  READ_COMPANY_DATA_ROOM,
  READ_COMPANY_DECK,
  type MaterialDocument,
  type MaterialOwnRead,
  type MaterialShare,
  type ProfileMaterialPort,
} from "./tools/profile-material.js";
export {
  createCompanyDocumentTools,
  createOpenCompanyDocumentTool,
  createReadCompanyDocumentTool,
  createReadDocumentPagesTool,
  documentScore,
  pageRange,
  READ_DOCUMENT_PAGES,
  matchDocument,
  OPEN_COMPANY_DOCUMENT,
  READ_COMPANY_DOCUMENT,
} from "./tools/company-documents.js";
export {
  ATTACHED_TEXT_MAX_CHARS,
  READ_ATTACHED_DOCUMENT,
  ReadAttachedDocumentInputSchema,
  ReadAttachedDocumentOutputSchema,
  boundedPages,
  createReadAttachedDocumentTool,
  type ReadAttachedDocumentInput,
  type ReadAttachedDocumentOutput,
} from "./tools/attached-documents.js";
// Explore (E1-E5, ADR 0055).
export {
  EXPLORE_PITCHES_LIKE,
  SEARCH_NETWORK,
  ExplorePitchesLikeInputSchema,
  ExplorePitchesLikeOutputSchema,
  ExploreToolCompanySchema,
  ExploreToolPitchSchema,
  SearchNetworkInputSchema,
  SearchNetworkOutputSchema,
  createExploreTools,
  type ExplorePitchesLikeOutput,
  type ExploreToolCompany,
  type ExploreToolPitch,
  type ExploreToolPort,
  type SearchNetworkOutput,
} from "./tools/explore.js";
// RECOVERY-2026-10 (C6): the generated catalog of page control ids.
export {
  Q_CONTROL_CATALOG,
  type QControlCatalogEntry,
} from "./tools/control-catalog.js";
export {
  createDiscoverCounterpartsTool,
  DISCOVER_COUNTERPARTS,
  DiscoverCounterpartsInputSchema,
  DiscoverCounterpartsOutputSchema,
  type DiscoverCounterpartsInput,
  type DiscoverCounterpartsOutput,
} from "./tools/discover-counterparts.js";
export {
  createFindPublicEntityTool,
  FIND_PUBLIC_ENTITY,
  FindPublicEntityInputSchema,
  FindPublicEntityOutputSchema,
  type FindPublicEntityInput,
  type FindPublicEntityOutput,
} from "./tools/find-public-entity.js";
export {
  BRIEF_PUBLIC_ENTITY,
  BriefPublicEntityInputSchema,
  BriefPublicEntityOutputSchema,
  createBriefPublicEntityTool,
  type BriefPublicEntityInput,
  type BriefPublicEntityOutput,
} from "./tools/brief-public-entity.js";
export {
  createRecallMySetupTool,
  RECALL_MY_SETUP,
  RecallMySetupInputSchema,
  RecallMySetupOutputSchema,
  type OnboardingTranscriptPort,
  type RecallMySetupInput,
  type RecallMySetupOutput,
} from "./tools/onboarding-transcript.js";
export {
  createSetPreferenceLearningTool,
  SET_PREFERENCE_LEARNING,
  SetPreferenceLearningInputSchema,
  SetPreferenceLearningOutputSchema,
  type PreferenceLearningPort,
  type SetPreferenceLearningInput,
  type SetPreferenceLearningOutput,
} from "./tools/preference-learning.js";

// The work board (owner 2026-10-23).
export {
  BOARD_TOOL_BATCH_MAX,
  boardKey,
  createBoardTools,
  createMyBoardTool,
  MY_BOARD,
  workOnBoardItems,
  type BoardWorkOutcome,
} from "./tools/board.js";
export type { QBoardOutcome, QBoardPort } from "./ports.js";

// Q Workspace W2.3: resolve the instance behind a site-map place, as the person.
export {
  createResolvePageTargetTool,
  Q_PAGE_TARGET_KINDS,
  RESOLVE_PAGE_TARGET,
  ResolvePageTargetInputSchema,
  ResolvePageTargetOutputSchema,
  type ResolvePageTargetInput,
  type ResolvePageTargetOutput,
} from "./tools/site-target.js";
export {
  committedWrite,
  createRunWriteLedger,
  type QRunWriteLedger,
} from "./run-writes.js";
