/**
 * @capital-q/evidence
 *
 * Owns: provenance sources, logical documents and their immutable file
 * versions, document processing provenance, claims with append-only
 * revisions, evidence items and claim-evidence links (schema `evidence`).
 *
 * Does not own: companies, investors, capital objectives, Q knowledge,
 * chunks, embeddings, InvestIQ conclusions, verification identity or Data
 * Room access. It uploads no bytes, parses nothing, scans nothing, calls no
 * model and fetches no URL.
 *
 *   Source ≠ Document ≠ DocumentVersion ≠ EvidenceItem ≠ Claim
 *   Claim ≠ canonical Company state ≠ Q Knowledge object
 *   Evidence ≠ Verification;   Q knows ≠ user may know
 *
 * Server-side only.
 */

export * from "./contracts/index.js";
export {
  ClaimNotFoundError,
  ClaimRevisionConflictError,
  DocumentNotFoundError,
  DocumentStorageUnavailableError,
  DocumentUploadCreationConflictError,
  DocumentUploadRejectedError,
  DocumentUploadSessionNotFoundError,
  DocumentUploadStateError,
  DocumentVersionConflictError,
  DocumentVersionNotFoundError,
  EvidenceItemNotFoundError,
  EvidenceRuleError,
  EvidenceSourceNotFoundError,
  EvidenceSubjectNotFoundError,
} from "./domain/errors.js";
export {
  defaultDocumentSensitivity,
  isAtLeastAsSensitive,
  sensitivityRank,
  strongestSensitivity,
} from "./domain/sensitivity.js";
export {
  createCompanyEvidenceSubjectResolver,
  createInvestorEvidenceSubjectResolver,
  createPersonEvidenceSubjectResolver,
  createEvidenceSubjectResolverRegistry,
  type EvidenceSubjectResolver,
  type EvidenceSubjectResolverRegistry,
  type ResolvedEvidenceSubject,
} from "./domain/subjects.js";
export {
  DOCUMENT_CREATE,
  DOCUMENT_DOWNLOAD,
  DOCUMENT_MANAGE,
  DOCUMENT_VIEW,
  EVIDENCE_RECORD,
  EVIDENCE_VIEW,
} from "./application/authority.js";
export type {
  DocumentUploadLimits,
  EvidenceProcessingDependencies,
  EvidenceServiceDependencies,
} from "./application/dependencies.js";
export type {
  DirectDownloadAuthorization,
  PrivateBatchDownloadAuthorizer,
  PrivateDocumentDownloadAuthorizer,
  DirectUploadAuthorization,
  PrivateDocumentStorageProvider,
  StoredObjectMetadata,
  StoredObjectRef,
  StoredObjectStream,
} from "./application/storage-port.js";
export {
  ADMISSIBLE_DOCUMENT_TYPES,
  ADMISSIBLE_EXTENSIONS,
  ADMISSIBLE_MIME_TYPES,
  DOCUMENT_STORAGE_BUCKET,
  DOCUMENT_UPLOAD_DEFAULT_MAX_BYTES,
  DOCUMENT_UPLOAD_MAX_OPEN_SESSIONS,
  DOCUMENT_UPLOAD_SESSION_TTL_SECONDS,
  REFUSED_EXTENSIONS,
  checkClaimedType,
  extensionOf,
  sanitiseOriginalFilename,
  type AdmissibleDocumentType,
  type DetectedContentKind,
} from "./domain/upload-policy.js";
export {
  detectDocumentContent,
  type ByteRangeReader,
  type ContentDetection,
} from "./domain/content-validation.js";
export { createDocumentStorageKey } from "./domain/storage-identity.js";
export {
  CompleteDocumentUploadSessionInputSchema,
  CreateDocumentUploadSessionInputSchema,
  type CancelDocumentUploadSessionCommand,
  type CompleteDocumentUploadSessionCommand,
  type CompletedUploadResult,
  type CreateDocumentUploadSessionCommand,
  type CreateDocumentUploadSessionInput,
  type DocumentUploadSessionResult,
} from "./application/upload-use-cases.js";
export {
  createPostgresDocumentUploadRequestStore,
  createPostgresDocumentUploadSessionRepository,
} from "./infrastructure/postgres-upload-repository.js";
export { createSupabaseDocumentStorageProvider } from "./infrastructure/supabase-storage-provider.js";
export {
  CLAIM_ASSERTION_KINDS,
  CLAIM_EXTRACTION_PIPELINE_VERSION,
  CLAIM_INTERPRETATION_OUTCOMES,
  CLAIM_INTERPRETATION_REASONS,
  ClaimAssertionKindSchema,
  ClaimInterpretationRecordSchema,
  ClaimProposalSchema,
  ExtractionPassageSchema,
  PERMITTED_CLAIM_KEYS,
  ProposedValueSchema,
  type ClaimAssertionKind,
  type ClaimInterpretationOutcome,
  type ClaimInterpretationReason,
  type ClaimInterpretationRecord,
  type ClaimInterpretationRequest,
  type ClaimInterpretationResult,
  type ClaimProposal,
  type ClaimProposalBatch,
  type ExtractionPassage,
  type ExtractionProvenance,
  type ProposedValue,
} from "./interpretation/contracts.js";
export {
  CLAIM_PROPOSAL_BLOCKED_REASONS,
  ClaimProposalBlockedError,
  type ClaimProposalBlockedReason,
  type ClaimProposerPort,
} from "./interpretation/ports.js";
export {
  claimKeyAccepts,
  claimTypeFor,
  derivedSensitivity,
  derivedVisibility,
  evidenceStatusFor,
  excerptIsPresent,
  isMultiSourceSupported,
  locatorFor,
  reliabilityFor,
  structuredValueFor,
  truthClassFor,
  valuesAgree,
} from "./interpretation/policy.js";
export {
  createDeterministicClaimProposer,
  parseLabelledValue,
  proposeDeterministically,
} from "./interpretation/deterministic.js";
export {
  claimDate,
  companyFigureKeys,
  FIGURE_SERIES_ALIASES,
  figureSeriesKey,
  figureSeriesKeys,
  correctStatedFigure,
  recordStatedFigure,
  saidByThem,
  STATED_FIGURE_METRIC_CODES,
  STATED_FIGURE_METRICS,
  statedFigureAmountWords,
  statedFigureClaimWords,
  statedFigureClashes,
  statedFigureDateWords,
  statedFigureKey,
  statedFigureKeyChoice,
  statedFigurePeriod,
  statedFigureStatement,
  StatedFigureMetricSchema,
  StatedFigureSchema,
  statedFigureStructuredValue,
  StatedFigureValueSchema,
  statedFigureWords,
  type CompanyFigureKey,
  type StatedFigure,
  type StatedFigureCorrectionEvidence,
  type StatedFigureEvidence,
  type StatedFigureMetric,
  type StatedFigureOutcome,
  type StatedFigureValue,
} from "./interpretation/stated-figure.js";
export {
  documentFigureProposals,
  DocumentFigureSourceSchema,
  documentFigureWords,
  DOCUMENT_FIGURE_CLAIM_KEYS,
  recordDocumentFigure,
  type DocumentFigureEvidence,
  type DocumentFigurePassage,
  type DocumentFigureProposal,
  type DocumentFigureSource,
} from "./interpretation/document-figure.js";
export {
  recordWebFigure,
  webFigureProposals,
  WebFigureSourceSchema,
  webFigureWords,
  type WebFigureEvidence,
  type WebFigurePage,
  type WebFigureSource,
} from "./interpretation/web-figure.js";
export {
  claimWithdrawalReason,
  ClaimWithdrawalReasonSchema,
  withdrawableFigureClaims,
  withdrawClaim,
  type ClaimWithdrawalEvidence,
  type ClaimWithdrawalOutcome,
} from "./interpretation/claim-withdrawal.js";
export {
  ClaimAudienceSchema,
  COMPANY_FIGURE_CLAIM_KEY,
  publishableFigure,
  ReviseClaimAudienceInputSchema,
  type ClaimAudience,
  type ReviseClaimAudienceCommand,
  type ReviseClaimAudienceInput,
} from "./application/claim-audience.js";
export {
  figurePublicationRefusal,
  listOwnFigures,
  ownFigureOf,
  OWN_FIGURES_MAX,
  publishFigure,
  withdrawFigurePublication,
  type FigurePublicationBinding,
  type FigurePublicationEvidence,
  type FigurePublicationOutcome,
  type OwnFigure,
  type PublishAudience,
} from "./interpretation/figure-publication.js";
export {
  createPostgresPublishedFigureQueryPort,
  PUBLISHED_FIGURES_MAX,
  type PublishedFigure,
  type PublishedFigureQueryPort,
} from "./infrastructure/postgres-published-figures.js";
export {
  figureContradictionGroups,
  figureContradictionOf,
  figureContradictionSettled,
  figureLabelOf,
  figureValueOf,
  FIGURE_CONTRADICTIONS_MAX,
  FIGURE_READINGS_MAX,
  listFigureContradictions,
  settleFigureContradiction,
  type FigureContradiction,
  type FigureContradictionEvidence,
  type FigureContradictionGroup,
  type FigureContradictionSettlement,
  type FigureReading,
  type FigureReadingSource,
} from "./interpretation/figure-contradiction.js";
export {
  adoptableMetric,
  linkResearchReadings,
  listResearchReadings,
  READING_AGREEMENT_TOLERANCE,
  readingKey,
  recordResearchReadings,
  RESEARCH_READING_CLAIM_KEYS,
  RESEARCH_READING_EVIDENCE_TYPE,
  RESEARCH_READING_KEY_GUIDE,
  RESEARCH_READING_METRICS,
  RESEARCH_READINGS_STANDING,
  RESEARCH_READINGS_VERSION,
  researchContentHash,
  researchReadingId,
  researchReadingLines,
  researchReadingsFromProposals,
  ResearchReadingSchema,
  ResearchReadingSourceSchema,
  ResearchReadingValueSchema,
  VALUATION_BASES,
  type ResearchReading,
  type ResearchReadingEvidence,
  type ResearchReadingLink,
  type ResearchReadingMetric,
  type ResearchReadingPage,
  type ResearchReadingSource,
  type ResearchReadingValue,
  type ValuationBasis,
} from "./interpretation/research-reading.js";
export {
  createClaimInterpretationService,
  type ClaimInterpretationDependencies,
  type ClaimInterpretationService,
} from "./interpretation/service.js";
export type {
  ClaimEvidenceRepository,
  ClaimQueryPort,
  ClaimRepository,
  DocumentProcessingRunRepository,
  DocumentQueryPort,
  DocumentRepository,
  DocumentVersionRepository,
  EvidenceItemQueryPort,
  EvidenceItemRepository,
  EvidenceRepositories,
  EvidenceSourceQueryPort,
  EvidenceSourceRepository,
} from "./application/ports.js";
export {
  RegisterEvidenceSourceInputSchema,
  type RegisterEvidenceSourceCommand,
  type RegisterEvidenceSourceInput,
} from "./application/source-use-cases.js";
export {
  CreateDocumentInputSchema,
  DOCUMENT_MAX_SIZE_BYTES,
  DOCUMENT_MIME_ALLOWLIST,
  RegisterDocumentVersionInputSchema,
  type ChangeDocumentCommand,
  type CreateDocumentCommand,
  type CreateDocumentInput,
  type DocumentChange,
  type RegisterDocumentVersionCommand,
  type RegisterDocumentVersionInput,
  type RegisterDocumentVersionResult,
} from "./application/document-use-cases.js";
export {
  AdvanceVersionProcessingStateInputSchema,
  CompleteDocumentProcessingInputSchema,
  RegisterProcessingRunInputSchema,
  TransitionProcessingRunInputSchema,
  type ProcessingTarget,
} from "./application/processing-use-cases.js";
export {
  CreateClaimInputSchema,
  LinkClaimEvidenceInputSchema,
  ReviseClaimInputSchema,
  type CreateClaimCommand,
  type CreateClaimInput,
  type LinkClaimEvidenceCommand,
  type ReviseClaimCommand,
  type ReviseClaimInput,
} from "./application/claim-use-cases.js";
export {
  CreateEvidenceItemInputSchema,
  type CreateEvidenceItemCommand,
  type CreateEvidenceItemInput,
} from "./application/evidence-item-use-cases.js";
export {
  createDocumentProcessingService,
  createEvidenceService,
  type DocumentProcessingService,
  type DocumentProcessingServiceOptions,
  type EvidenceService,
  type EvidenceServiceOptions,
} from "./application/service.js";
export type { DocumentWithVersion } from "./application/document-use-cases.js";
export {
  toDocumentDto,
  toDocumentUploadSessionDto,
  toDocumentVersionDto,
} from "./contracts/dto.js";
export { createPostgresEvidenceRepositories } from "./infrastructure/postgres-repositories.js";
export {
  createPostgresClaimQueryPort,
  createPostgresDocumentQueryPort,
  createPostgresEvidenceItemQueryPort,
  createPostgresEvidenceSourceQueryPort,
} from "./infrastructure/postgres-query-ports.js";
export {
  createPostgresDocumentReadingNotes,
  type DocumentReadingNote,
  type DocumentReadingNotesPort,
} from "./infrastructure/postgres-reading-notes.js";
export {
  DocumentReadyEvent,
  documentReadyEvent,
  EVIDENCE_EVENTS,
} from "./events/index.js";
export type { DocumentExtractionRepository } from "./application/extraction-ports.js";
export {
  EXTRACTION_STORAGE_BUCKET,
  RecordDocumentExtractionInputSchema,
  type RecordDocumentExtractionInput,
  type RecordDocumentExtractionResult,
  type BackfillDocumentPagesResult,
  type ReadOwnDocumentTextQuery,
} from "./application/extraction-use-cases.js";
export {
  DOCUMENT_PAGE_MAX_CHARS,
  documentTextFromBlocks,
  pagesFromBlocks,
  UNPAGED_SECTION_CHARS,
  type DocumentPageText,
} from "./domain/document-pages.js";
export {
  scanInstructionRisk,
  type InstructionRiskReport,
} from "./domain/instruction-risk.js";
export {
  createPostgresDocumentExtractionRepository,
  createPostgresDocumentPageTextReader,
} from "./infrastructure/postgres-extraction-repository.js";

export const PACKAGE_NAME = "@capital-q/evidence" as const;
export {
  createSharedDocumentDownloads,
  findActiveDocumentById,
  SHARED_DOWNLOAD_TTL_SECONDS,
  type SharedDocumentDownloads,
} from "./application/shared-download.js";
export {
  coachDeck,
  DECK_RUBRIC_VERSION,
  MINIMUM_STANDARD_SECTIONS,
  scoreDeckSection,
} from "./domain/deck-coaching.js";
// F26: every figure "the deck says" must be in the deck's own text.
export {
  deckFigureIndex,
  unverifiedFigures,
  verifyDeckReading,
  type DeckVerification,
} from "./domain/deck-verifier.js";
// Q.07: assumptions to test and the evidence board (investor readers only).
export {
  assumptionBoardText,
  buildAssumptionBoard,
  withAskedQuestions,
} from "./domain/assumptions.js";
export {
  createPostgresDataRoom,
  type DataRoomChecklistRow,
  type DataRoomDocumentRow,
  type DataRoomRequestRow,
  type DeckExtractionRow,
  type PostgresDataRoom,
} from "./infrastructure/postgres-data-room.js";
// Live check 15 Nov 2026 (O1): whether a data-room request notice still asks.
export { settledDataRoomRequestNotices } from "./infrastructure/data-room-notice-currency.js";
export {
  createGateQApplicationEvidenceService,
  GateQApplicationEvidenceScopeSchema,
  GateQApplicationEvidenceScopeError,
  GateQApplicationDocumentDisclosedError,
  gateqApplicationDocumentStatus,
  type GateQApplicationDocumentStatus,
  type GateQApplicationEvidenceScope,
  type GateQApplicationEvidenceDependencies,
  type GateQApplicationEvidenceItem,
  type GateQApplicationEvidenceService,
} from "./application/gateq-application-evidence.js";
// ADR 0067: the port GateQ intake reads and freezes application documents through.
export {
  createGateQApplicationDocumentPort,
  GateQApplicationDocumentSelectionError,
  type GateQSelectedApplicationDocument,
  type GateQFrozenApplicationDocumentObject,
  type GateQApplicationDocumentPort,
  type GateQApplicationDocumentRef,
  type GateQApplicationDocumentFreeze,
  type GateQReadyApplicationDocument,
  type GateQFrozenApplicationDocument,
  type GateQSharedSubmittedDocument,
} from "./application/gateq-application-document-port.js";
export {
  createOwnScannedFileReader,
  type OwnScannedFile,
} from "./application/own-scanned-file.js";
