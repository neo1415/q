/**
 * @capital-q/api-client
 *
 * Owns: the typed client the web application uses to call the Capital Q API,
 * so that product surfaces consume one client rather than ad hoc fetch calls
 * scattered through features (doc 22, 164; AEC-057).
 * Does not own: API implementation. It depends on public contracts only.
 *
 * Failure handling is here now. Application code branches on a stable error
 * code, never on message prose, and never reads a raw response body.
 *
 * Endpoint methods arrive with the packets that define those endpoints.
 */

export {
  ApiProblemError,
  isAbsenceProblem,
  parseProblemDetails,
  readProblemResponse,
  UNEXPECTED_API_RESPONSE,
} from "./problem.js";

export const PACKAGE_NAME = "@capital-q/api-client" as const;

export {
  adoptSignupName,
  fetchMe,
  getMyProfile,
  updateMe,
  updateMyProfile,
  type FetchMeInput,
} from "./me.js";

export {
  activateOrganisation,
  createOrganisation,
  getOrganisation,
  listMyOrganisations,
  updateOrganisation,
  type ApiSession,
} from "./organisations.js";

export {
  assessMarketplaceReadiness,
  createCompany,
  getCompany,
  downloadCompanyDeck,
  getCompanyNetworkPreview,
  getCompanyProfile,
  getCompanyProfileLogo,
  getCompanyProfilePhoto,
  getMarketplaceReadiness,
  setCompanyVisibility,
  updateCompany,
} from "./companies.js";

export {
  getCompanyTeamFacts,
  getMyCompanyMembership,
  getMyFounderProfile,
  updateCompanyTeamFacts,
  updateMyFounderProfile,
  saveMyFounderBackground,
  upsertMyCompanyMembership,
} from "./company-team.js";

export {
  createInvestorOrganisation,
  getCurrentInvestorOrganisation,
  getInvestorNetworkPreview,
  setInvestorVisibility,
  getInvestorOrganisation,
  getMyInvestorRepresentative,
  updateInvestorOrganisation,
  upsertMyInvestorRepresentative,
} from "./investors.js";

export {
  activateInvestorMandate,
  closeInvestorMandate,
  createInvestorMandate,
  getInvestorMandate,
  listInvestorMandates,
  startDiscoverWithMandate,
  updateInvestorMandate,
} from "./investor-mandates.js";

export {
  closeCapitalObjective,
  createCapitalObjective,
  getCapitalObjective,
  getCurrentCapitalObjective,
  listCapitalObjectives,
  replaceCapitalObjective,
  updateCapitalObjective,
} from "./capital-objectives.js";

export {
  findTaxonomyCandidates,
  getTaxonomyNode,
  listTaxonomyNodes,
  listTaxonomyVocabularies,
} from "./taxonomy.js";

export {
  answerOnboardingQuestion,
  appendOnboardingInterviewTurns,
  chooseOnboardingNudge,
  claimBriefingOnboardingNudge,
  peekBriefingOnboardingNudge,
  listOnboardingInterviewTurns,
  listOnboardingInterviewTurnSteps,
  getOnboardingCoverage,
  sayToOnboarding,
  completeOnboardingSession,
  dismissOnboardingQuestion,
  getCurrentOnboardingSession,
  getOnboardingSession,
  goBackInOnboarding,
  resolveOnboardingSuggestion,
  skipOnboardingStep,
  withdrawOnboardingResponse,
  startOnboardingSession,
  reviseOnboardingResponse,
  submitOnboardingResponse,
  submitOnboardingResponses,
} from "./onboarding.js";

export {
  cancelDocumentUploadSession,
  completeDocumentUploadSession,
  createDocumentUploadSession,
  getDocument,
  getDocumentUploadSession,
  listDocuments,
  setDocumentDownloadAudience,
  archiveDocument,
  getDocumentFile,
  renameDocument,
} from "./documents.js";
export * from "./claim-withdrawal.js";
export * from "./figure-publications.js";

export {
  authorisePitchDownload,
  authorisePitchPlayback,
  cancelPitchUpload,
  createPitchMediaAsset,
  createPitchUploadSession,
  deletePitchMediaAsset,
  getCompanyPitch,
  listCompanyMedia,
  setPitchDetails,
  setPitchPlaybackPolicy,
  syncPitch,
} from "./media.js";

export {
  appendQRunMessage,
  approveQApproval,
  archiveQConversation,
  hideQConversationMessage,
  cancelQRun,
  createQRun,
  getQConversation,
  getQArtifact,
  getQArtifactProgress,
  fillQArtifactPlaceholder,
  getQArtifactVersion,
  getProfileFindings,
  listQArtifacts,
  // DOCS block.
  confirmQBrandKit,
  createQAnswerExport,
  getQBrandKit,
  setQBrandKit,
  suggestQBrandKit,
  listQConversations,
  createQVoiceSession,
  getQVoiceTurnState,
  setQVoiceScreen,
  relayQVoiceDuplexTool,
  sendQVoiceDuplexHeard,
  sendQVoiceDuplexSaid,
  reportQVoiceDuplexUsage,
  pollQVoiceDuplexNarration,
  readQRoom,
  reportQUiActs,
  resolveQNavigation,
  matchQPitchQa,
  chooseQNavigation,
  rejoinQVoiceDuplex,
  endQVoiceDuplex,
  getQApproval,
  listPendingQApprovals,
  getQRun,
  rejectQApproval,
} from "./q.js";
// Mobile phase 2: the arrival briefing the Q API assembles.
export { getArrivalBriefing } from "./arrival.js";
// Mobile phase 2: who the person acts as, read by the Q API.
export {
  getMeContext,
  getQRunPrepared,
  getQRunReplyDraft,
  getRoomCard,
  getSearchPalette,
} from "./me-context.js";

export {
  streamQRunEvents,
  describeQStreamTransport,
  type QRunStreamOptions,
  type QRunStreamResult,
  type QStreamCloseReason,
  type QStreamEventMeta,
  type QStreamTransportStatus,
  type QStreamUnreadableFrame,
} from "./q-stream.js";
export {
  createQStreamState,
  describeQStage,
  Q_STAGE_HISTORY_MAX,
  qCurrentStage,
  qStageSteps,
  reduceQStream,
  type QStageStep,
  type QStreamApprovalState,
  type QStreamPartialMessage,
  type QStreamState,
} from "./q-stream-reducer.js";
export { createSseParser, type SseMessage, type SseParser } from "./sse.js";

export {
  discoverCompanies,
  discoverInvestors,
  getDiscoveredInvestor,
  getDiscoveredInvestorPhoto,
  getDiscoveredInvestorCard,
  listNetworkPitches,
  getRecommendationExplanation,
  listSavedCompanies,
  listYourCompanies,
  listPassedCompanies,
  unpassCompany,
  passCompany,
  saveCompany,
  unsaveCompany,
} from "./discovery.js";

export {
  answerConnectionRequest,
  answerInterest,
  getConnectionStatus,
  listConnectionRequests,
  requestConnection,
  expressInterest,
  getOwnInterest,
  getRelationshipBrief,
  getRelationshipGateqApplications,
  listRelationshipBriefs,
  listRelationshipDigests,
  getRelationshipWithCompany,
  getRelationshipWithInvestor,
  listCompanyRelationships,
  listIncomingInterest,
  listInvestorRelationships,
  queryRelationshipPipeline,
} from "./network.js";
export {
  getRelationshipNeedsYou,
  queryInvestorPipeline,
} from "./relationship-needs-you.js";
export {
  getCompanySideRelationshipRecord,
  getInvestorSideRelationshipRecord,
} from "./relationship-record.js";
export {
  getGatewayApplicantMe,
  getOwnGateway,
  getOwnGatewayPolicy,
} from "./gateq-own-reads.js";

export {
  getCompanyVerification,
  getVerificationProviders,
  requestCompanyVerification,
} from "./verification.js";
export {
  getAudiencePreview,
  getVisibilityState,
  revokeVisibilityShare,
  shareRaiseWithNetwork,
  shareWithRelationship,
} from "./visibility.js";

export {
  completeProfileImageUpload,
  createProfileImageUpload,
  getProfileImages,
  removeProfileImage,
} from "./profile-images.js";
export {
  claimHandle,
  getPublicHandle,
  getQCard,
  resolveCardCode,
  updateQCard,
} from "./q-cards.js";
export {
  disconnectGoogle,
  getChatDraft,
  reviseChatDraft,
  getEmailDraft,
  getGoogleConnection,
  getInboundEmailAddress,
  rotateInboundEmailAddress,
  listRelationshipMail,
  reviseEmailDraft,
  startGoogleConnect,
} from "./integrations.js";
export {
  blockChat,
  reportChat,
  unblockChat,
  getChatAttachment,
  getChatThread,
  getChatUnread,
  markChatRead,
  sendChatMessage,
  unsendChatMessage,
} from "./chat.js";
export {
  cancelMeeting,
  createReminder,
  dismissReminder,
  findMeetingSlots,
  getMeetingBrief,
  findMeetingAvailability,
  listNotifications,
  listRelationshipMeetings,
  listReminders,
  markNotificationsRead,
  scheduleMeeting,
  joinMeetingCall,
} from "./schedule.js";

export {
  correctQMemory,
  forgetQMemory,
  getQPreferenceLearning,
  listQMemory,
  setQPreferenceLearning,
} from "./memory.js";
export {
  bringMeetingAssistant,
  dismissMeetingAssistant,
  getMeetingAssistant,
} from "./meeting-assistant.js";
export { listRelationshipErrands, stopErrand } from "./errands.js";
export {
  adoptCommitment,
  disputeCommitment,
  confirmCommitment,
  getCompanyFundraising,
  exportCompanyFundraising,
  getRelationshipCommitments,
  stateCommitment,
  withdrawCommitment,
} from "./commitments.js";
export {
  closeCapitalRound,
  confirmCommitmentAmount,
  confirmCommitmentReceived,
  getCapitalLedger,
  getMyCommitments,
  markCommitmentSent,
  openCapitalRound,
  getCapitalRoundHistory,
  recordCapitalRoundStep,
  reviseCapitalRound,
} from "./capital-rounds.js";
export {
  getRelationshipPass,
  listPassReasons,
  passRelationship,
  pauseRelationship,
  recordMeetingOutcome,
  resumeRelationship,
} from "./outcomes.js";
export {
  applicationTurn,
  openApplicationInterview,
  saveAccountApplicationContact,
  saveApplicationContact,
  confirmAccountApplicationContact,
  startAccountApplication,
  confirmApplicationContact,
  getApplicationTranscript,
  getApplicationCoverage,
  getApplicationVideo,
  startApplicationVideo,
  endApplicationVideo,
  getApplicationVoice,
  startApplicationVoice,
  endApplicationVoice,
  resumeApplication,
  createGateway,
  draftGatewayVersion,
  extractGatewayPolicy,
  getGatewayPolicy,
  getPublicGateway,
  listGatewayApplications,
  listGateways,
  publishGatewayVersion,
  getGatewayInterviewOptions,
  setGatewayInterviewOptions,
  openOwnGateway,
  publishOwnGatewayPolicy,
  publishGatewayInterviewOptions,
  getApplicationInterviewModes,
  getGatewayAppearance,
  getGatewayAppearanceLogo,
  setGatewayAppearance,
  suggestGatewayBrand,
  setGatewayStatus,
  saveApplicationAnswers,
  shareApplicationMaterials,
  getApplicationMaterialsSelection,
  saveApplicationMaterialsSelection,
  startApplication,
  submitApplication,
} from "./gateq.js";
export {
  getAdminAttribution,
  exportAdminAttribution,
  getAdminDisputes,
  getAdminOverview,
  getAdminPaused,
  reinstatePausedAccount,
} from "./admin.js";
// REHEARSE block
export {
  endRehearsalVideo,
  getRehearsalInterviewers,
  getRehearsalVideo,
  startRehearsalVideo,
  finishRehearsal,
  getRehearsal,
  getRehearsalMeeting,
  getRehearsalPartners,
  getRehearsalPersona,
  listInvestorRehearsals,
  listRehearsals,
  sayInRehearsal,
  sendRehearsalScreen,
  startRehearsal,
} from "./rehearsals.js";
// end REHEARSE block
export {
  getQStanding,
  getUiText,
  localiseWords,
  setQLanguage,
  setQPersonality,
} from "./standing.js";
// AUTO block: Q's delegated work, Web Push, notification settings.
export {
  answerQWork,
  getNotificationSettings,
  getPushKey,
  getQWork,
  getQWorkReport,
  getQWorkReportPdf,
  getMyUsage,
  listQWork,
  saveNotificationSettings,
  setQPresence,
  stopQWork,
  sendQWorkReportStep,
  listQWorkSuggestions,
  getQWorkSince,
  listQWorkDone,
  dismissQWorkSuggestion,
  setQWorkPaused,
  stopWorkforceJob,
  setQWorkDelegation,
  subscribePush,
  unsubscribePush,
  listWorkforceJobs,
  getWorkforceJob,
  getWorkforceJobLive,
  // Situation-first planning (S5): the plan card's reads and decisions.
  getQPlan,
  decideQPlan,
  retryWorkforceDraft,
  readBriefingCommand,
  getWorkforceOverview,
} from "./work.js";
// end AUTO block

// ADMIN block
export * from "./admin-console.js";
export * from "./company-profile-viewer.js";
export * from "./profile-answers.js";
export * from "./q-explore-search.js";
export * from "./results.js";
export * from "./engagement.js";
// end ADMIN block

// DAILY block
export {
  getQDaily,
  getQDailyEdition,
  getQDailyPreferences,
  requestQDailyEdition,
  setQDailyPreferences,
} from "./daily.js";
// BILLING block (ADR 0034)
export {
  accrueAdminFees,
  assignAdminBillingPlan,
  entitlementOf,
  exportAdminFeeLedger,
  getAdminBillingAccount,
  getAdminUsage,
  getAdminFeeLedger,
  getMyPlan,
  getPlanCatalogue,
  openBillingPortal,
  setAdminBillingOverride,
  setAdminFeeRate,
  startPlanCheckout,
} from "./billing.js";
// end BILLING block

// P5 block: brand theming
export {
  getAdminBrandTheme,
  getBrandTheme,
  setAdminBrandTheme,
} from "./brand-theme.js";
// end P5 block

// ADMIN-3 block
export * from "./reviews-kyb.js";
// end ADMIN-3 block
export {
  diligenceDownload,
  fulfilDiligenceRequest,
  uploadAndFulfilDiligenceRequest,
  getDiligence,
  requestDiligenceDocument,
  revokeDiligenceShare,
  shareDiligenceDocument,
} from "./diligence.js";
// ETIQUETTE block (ADR 0050): how Q conducts business.
export {
  activateAdminEtiquetteGuide,
  getAdminEtiquetteGuide,
  getMyEtiquetteGuide,
  getOrganisationEtiquetteGuide,
  recordAdminEtiquetteGuide,
  removeMyEtiquetteGuide,
  saveMyEtiquetteGuide,
  saveOrganisationEtiquetteGuide,
} from "./etiquette.js";
export * from "./fit.js";
// PROFILE block (overnight A1-A8)
export {
  confirmDeckReading,
  decideDataRoomRequest,
  readDeckAgain,
  reviewDeckSection,
  getCompanyDataRoom,
  getDataRoomPreview,
  getCompanyDeck,
  getCompanyFounder,
  openCompanyDeck,
  openDataRoomDocument,
  requestDataRoomAccess,
  setDataRoomLevel,
  setDataRoomOutline,
} from "./profile-material.js";

export { exploreRelated, exploreSearch, exploreSlate } from "./explore.js";
// G1/G2 block: teams.
export * from "./team.js";
// Organisation administration: capabilities, activity, member summaries.
export * from "./organisation-admin.js";
export * from "./gateq-inbox.js";
export * from "./company-claims.js";
export * from "./readiness.js";
// Investor promises (2026-10-07): Q.07, Q.05, Q.10, Q.02.
export * from "./investor-promises.js";
// Founder documents (2026-10-08): requests inbox, access editor, answers.
export * from "./founder-documents.js";
// Deal close (2026-10-08).
export {
  closeDeal,
  generateRelationshipReport,
  getRelationshipDeal,
  markDealSigned,
  recordDealTerms,
  tickDealChecklist,
} from "./deal-close.js";
// CRM saved views (2026-10-15).
export {
  deleteRelationshipView,
  listRelationshipViews,
  saveRelationshipView,
} from "./relationship-views.js";
// The work board (owner 2026-10-23).
export {
  addBoardItem,
  listBoard,
  moveBoardItem,
  updateBoardItem,
} from "./board.js";
// CRM private notes (S3, 2026-10-15).
export {
  addRelationshipNote,
  listRelationshipNotes,
} from "./relationship-notes.js";
// Decision 106: CRM import, and each side's own pipeline fields.
export {
  applyPipelineImport,
  getRelationshipSideDetails,
  listPipelineProspects,
  preparePipelineImport,
  updateRelationshipSideDetails,
} from "./pipeline-import.js";
// Decision 107: download my data, delete my account.
export {
  cancelAccountDeletion,
  createDataExportLink,
  getDataRights,
  requestAccountDeletion,
  requestDataExport,
} from "./data-rights.js";

// Decision 107: the site content editor (CMS).
export * from "./site-content.js";
