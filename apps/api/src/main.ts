import { createGateqUnicornReader } from "./gateq/unicorn.js";
import { createDataRightsService } from "@capital-q/data-rights";
import type { ActorContext } from "@capital-q/security";
import { createNeedsYouCurrency } from "@capital-q/app-actions";
/**
 * Capital Q application API — deployable composition root (doc 23, 8; ERA-002).
 *
 * Composition only: configuration, the database pool, the Supabase-backed
 * authenticator and the PostgreSQL-backed security adapters are built here
 * and handed to the application. Domain routes arrive with their packets and
 * import business logic from domain packages rather than defining it here.
 */
import {
  createMemoryCorrection,
  createMemoryService,
  createPostgresMemoryRepository,
} from "@capital-q/q-knowledge";

import { createOnboardingCoverageReader } from "./onboarding-coverage.js";
import { boardPipelineTasks } from "./pipeline-import.js";
import {
  createCompanyClaims,
  createPlatformCompanyPublishing,
  createPostgresCompanyAffiliationRead,
  createPostgresCompanyCardTeamRead,
} from "@capital-q/companies";
import {
  createApplicationMaterials,
  createApplicationMaterialSelection,
  createApplicationRelationshipJoin,
} from "./gateq/application-materials.js";
import { sharedDocumentsPort } from "./gateq/inbox.js";
import { loadApiConfig } from "@capital-q/config/api";
import { loadDatabaseConfig } from "@capital-q/config/database";
import { loadGoogleWorkspaceConfig } from "@capital-q/config/google-workspace";
import {
  composeGoogleIntegrations,
  createBrevoApiEmailSender,
  createInboundEmailService,
  createSmtpAppEmailSender,
  unavailableAppEmailSender,
  createGoogleKeySource,
  platformGoogleHttp,
  createTavusKeyPool,
  createTokenCipher,
  SecretToken,
  tavusKeysFrom,
} from "@capital-q/integrations";
import { createGateqInterviewPorts } from "./gateq/interview-plan.js";
import { createTavusGateqVideoProvider } from "./gateq/video-provider.js";
import { createHash } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { createDeepgramGateqVoiceProvider } from "./gateq/voice-provider.js";
import { createElevenLabsGateqVoice } from "./gateq/voice-providers/elevenlabs.js";
import { selectGateqVoiceProvider } from "./gateq/voice-providers/select.js";
import { createGateqDialBackHandlers } from "./gateq/voice-dial-back.js";
import { requireSupabaseAuthConfig } from "@capital-q/config/supabase-auth";
import { loadWebPushConfig } from "@capital-q/config/web-push";
import {
  createPostgresMaterialActionAuditWriter,
  createPostgresSecurityEventWriter,
} from "@capital-q/audit";
import { readinessProbes, requestDatabase } from "./request-database.js";
import {
  GATEQ_VIDEO_BRIDGE_PATH,
  GATEQ_VOICE_BRIDGE_PATH,
  GATEQ_VOICE_WS_PATH,
  GATEQ_VIDEO_EVENTS_PATH,
  CorrelationIdSchema,
  type AdminUsageDto,
  NO_RAISE_VIEW,
  PolicyExtractionDtoSchema,
  INVESTABILITY_BAND_LABELS,
  investabilityMethodLabel,
  SCORE_CONFIDENCE_LABELS,
  PIPELINE_IMPORT_MAX_BYTES,
} from "@capital-q/contracts";
import {
  createBrandThemeStore,
  createPlatformAdmin,
  createSiteContentStore,
  recordingEmailSender,
} from "@capital-q/platform-admin";
import { createEtiquetteModule } from "./etiquette-module.js";
import { loadAppEmailConfig } from "@capital-q/config/app-email";
import { loadInboundEmailConfig } from "@capital-q/config/inbound-email";
import { createOutboxWriter } from "@capital-q/eventing";
import { connectedCompanies } from "./http/your-companies.js";
import { summaryDto as gateqSummaryDto } from "./http/gateq-apply.js";
import { createInvestorAnswers } from "./investor-answers.js";
import { createProfileMaterial } from "./profile-material.js";
import {
  createCorrelationId,
  createLogger,
  createTelemetryRuntime,
} from "@capital-q/observability";
import {
  createFounderOnboardingIntegration,
  FOUNDER_INTERVIEW_CUES,
  FOUNDER_REVISABLE_STEPS,
  FOUNDER_UTTERANCE_ALIASES,
} from "@capital-q/founder-onboarding";
import {
  createInvestorCardFacts,
  createInvestorOnboardingIntegration,
  INVESTOR_INTERVIEW_CUES,
  INVESTOR_REVISABLE_STEPS,
  INVESTOR_UTTERANCE_ALIASES,
} from "@capital-q/investor-onboarding";
import {
  createDiscoveryService,
  createPostgresDiscoveryRepository,
  createPostgresRefreshQueue,
  createInteractionSignalService,
  createPostgresInteractionRepository,
  createPostgresCompanySectorsPort,
  createMaterialChanges,
  createSlateReadPipeline,
  playablePitchPortFrom,
  createExploreService,
} from "@capital-q/discovery";
import {
  CapitalObjectiveNotFoundError,
  createCapitalRoundService,
  createCapitalService,
  createPostgresCapitalObjectiveQueryPort,
  createPostgresCapitalObjectiveTimes,
  createPostgresCapitalObjectiveRepository,
} from "@capital-q/capital";
import { createBoardService } from "@capital-q/board";
import { createResultsReader } from "@capital-q/results";
import {
  createEngagementNotices,
  createEngagementService,
  createInvestorViews,
  createPostgresCompanyEngagementReader,
  createPostgresEngagementRepository,
  createPostgresMyEngagementReader,
} from "@capital-q/engagement";
import {
  createPostgresUnicornPotentialStore,
  UNICORN_POTENTIAL_METHOD_VERSION,
  createPostgresReadinessStore,
  createReadinessService,
  readinessDataRoomFrom,
  readinessDeckFrom,
  readinessFollowUps,
  readinessRaiseFrom,
  createPostgresInvestabilityStore,
  INVESTABILITY_METHOD_VERSION,
} from "@capital-q/readiness";
import {
  CompanyIdSchema,
  createCompanyService,
  createPostgresCompanyMarketplaceQueryPort,
  marketplaceParticipationOf,
  createPostgresCompanyQueryPort,
  createPostgresCompanyTeamProjection,
} from "@capital-q/companies";
import {
  createInvestorService,
  createPostgresInvestorMandateQueryPort,
  createPostgresInvestorOrganisationQueryPort,
  createPostgresInvestorPortfolioCardRead,
  createPostgresInvestorProfileQueryPort,
  InvestorOrganisationIdSchema,
  createPostgresInvestorTeamRead,
  createPostgresInvestorAffiliationRead,
} from "@capital-q/investors";
import {
  createCommitmentService,
  createDealCloseService,
  createRelationshipOutcomeService,
  createConnectionService,
  createInterestService,
  createNetworkService,
  createPipelineImportService,
  createRelationshipEventAppender,
  createPostgresDiligenceRequests,
  createPostgresDiligenceQuestions,
  createRelationshipEventRegistry,
  RELATIONSHIP_EVENT_DEFINITIONS,
  createPostgresRelationshipEventRepository,
  createPostgresRelationshipRepository,
  type RelationshipQueryPort,
  createPostgresCompanyPipelineCounts,
} from "@capital-q/network";
import {
  actorPrincipal,
  createDefaultDisclosureResolvers,
  createDisclosureAccessService,
  createDisclosureResourceResolverRegistry,
  createPermissionsService,
  createPostgresDisclosurePolicyRepository,
  createRelationshipPartyResolver,
  createDiligenceService,
  createVisibilityCentre,
  systemDisclosureClock,
  stillSharedDocumentIds,
  type NoticeFailureReporter,
} from "@capital-q/permissions";
import { createScreenActionAudit } from "./http/app-action-audit.js";
import {
  createInvitationMailer,
  createOrganisationAdminService,
  createOrganisationService,
  createPostgresOrganisationAdminStore,
  createPostgresTeamJournal,
  createPostgresTeamStore,
  createTeamService,
  createPostgresOrganisationQueryPort,
} from "@capital-q/organisations";
import {
  GatewayIdSchema,
  createGateQService,
  createInvestorGateFits,
  createPolicyExtractionService,
  createPostgresPolicyExtractionRepository,
  createPostgresGatewayPolicyPort,
  createGatewayAdminService,
  createPostgresGatewayAppearanceRepository,
  createPostgresGatewayLogoAssetRepository,
  createPostgresGatewayRepository,
  gatewayAdminActionsPort,
  createPostgresGatewayVersionRepository,
} from "@capital-q/gateq";
import {
  createConversationService,
  createGateQInterviewer,
  createIntakeService,
  createPostgresGuestThrottle,
  createPostgresApplicationDocumentRepository,
  createPostgresApplicationDocumentSelectionStore,
  createPostgresApplicationFactRepository,
  createPostgresApplicationRepository,
  createPostgresApplicationSessionRepository,
  createPostgresApplicationSubmissionRepository,
  createPostgresApplicationContactRepository,
  IntakeRefusedError,
  createPostgresApplicationTurnRepository,
  createPostgresApplicationStatementRepository,
  createPostgresSubmissionInbox,
  createGateqInbox,
  createRelationshipGateqApplications,
  gateqInboxAuthority,
  renderApplicationContactCodeEmail,
  renderClaimCodeEmail,
  sendGateqEmailLogged,
  type GateqEmailEvent,
  createPostgresInboxRepository,
  createStartupAlerts,
  createPostgresApplicationFounders,
  gateqInboxActionsPort,
  ownGatewayIdFrom,
  createGateqVideoInterview,
  createDossierSynthesis,
  createPostgresSynthesisStore,
  gateqSynthesisMaxAttempts,
  createPostgresGateqVideoSessions,
  gateqVideoConfigFrom,
  createGateqInterviewModes,
  createGateqVoiceInterview,
  createPostgresGateqVoiceSessions,
  gateqVoiceConfigFrom,
} from "@capital-q/gateq-intake";
import {
  createDailySpendCap,
  createModelGateway,
  createPostgresDailySpendReader,
  parseDailySpendCapUsd,
  createModelProviderRegistry,
  createPostgresModelCatalog,
  createPostgresModelUsageRepository,
  createProcessLocalProviderHealth,
  createSyntheticDemoRoutingAllowance,
  type ModelProvider,
  createPostgresUsageReader,
  monthOf,
} from "@capital-q/model-gateway";
import {
  createGoogleModelProvider,
  geminiEnabled,
} from "@capital-q/model-gateway/providers/google";
import {
  createPipelineColumnMapper,
  createWordsReaders,
} from "@capital-q/model-gateway/q";
import { createGroqModelProvider } from "@capital-q/model-gateway/providers/groq";
import { createAnthropicModelProvider } from "@capital-q/model-gateway/providers/anthropic";
import { createOpenAIModelProvider } from "@capital-q/model-gateway/providers/openai";

import {
  createGateQCompanyProjectionPort,
  createGateQOrganisationDisplayPort,
} from "./gateq/company-projection.js";
import { mandateVocabularyFrom } from "./gateq/mandate-vocabulary.js";
import { emphasisFromMandate } from "./gateq/mandate-emphasis.js";
import {
  createAccountEmailPort,
  createIntakeBoundPolicyPort,
  createIntakeTaxonomyPort,
} from "./gateq/intake-ports.js";
import {
  CapabilitySchema,
  createAuthorizationService,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
} from "@capital-q/security";
// BILLING block (ADR 0034)
import {
  createBillingAccounts,
  createEntitlementService,
  FEATURE_UNICORN_POTENTIAL,
  createFeeLedger,
  createStripeBillingProvider,
  createWebhookApplier,
  billingAccountOf,
  FEATURE_GATEWAYS,
  stripeConfigFromEnv,
  VALUE_RECOMMENDATION_VOLUME,
} from "@capital-q/billing";
// end BILLING block
import {
  createNamedImageReader,
  createPostgresNamedImageStore,
  createPostgresProfileImageRepository,
  createPostgresPublicIdentityRepository,
  createProfileImageService,
  createPublicIdentityService,
  createSharpImageProcessor,
  createSubjectDirectory,
  namedImageKey,
} from "@capital-q/public-identity";
import {
  createCompanyVerificationService,
  createVerificationProviders,
  providerConnections,
  closeKybForClaim,
  createDecideByOperator,
  createKybService,
  createPostgresSyntheticReviewerScope,
  createPostgresSyntheticSubjectReader,
  createPostgresVerificationClaimRepository,
  createPublicVerificationReader,
  createVerificationClaimsReadinessPort,
} from "@capital-q/verification";
import {
  createCompanyOnboardingSubjectResolver,
  createInvestorOrganisationOnboardingSubjectResolver,
  createOnboardingNudges,
  createOnboardingService,
} from "@capital-q/onboarding";
import {
  createEvidenceSubjectResolverRegistry,
  createCompanyEvidenceSubjectResolver,
  createEvidenceService,
  createOwnScannedFileReader,
  createSupabaseDocumentStorageProvider,
  DOCUMENT_STORAGE_BUCKET,
  DOCUMENT_UPLOAD_MAX_OPEN_SESSIONS,
  DOCUMENT_UPLOAD_SESSION_TTL_SECONDS,
  createSharedDocumentDownloads,
  findActiveDocumentById,
  DocumentNotFoundError,
  DocumentIdSchema,
  createPostgresClaimQueryPort,
  createPostgresDataRoom,
  createPostgresDocumentReadingNotes,
} from "@capital-q/evidence";
import {
  composeChat,
  composeChatSafety,
  composeSchedule,
  meetingBotAttendeeFrom,
  createCounterpartNotices,
  createMeetingProposalPort,
  createPushDeviceStore,
  createPushSubscriptionStore,
} from "@capital-q/communication";
import {
  createCloudflareStreamVideoProvider,
  createCompanyMediaOwnerResolver,
  createMediaOwnerResolverRegistry,
  createMediaService,
  createPostgresDiscoverablePitchQueryPort,
  createPostgresNetworkPitchQueryPort,
  createUnconfiguredVideoProvider,
  DISCOVERABLE_PITCH_BATCH_MAX,
  MediaAssetIdSchema,
} from "@capital-q/media";
import {
  createPostgresTaxonomyAssignmentRepository,
  createPostgresTaxonomyReferenceRepository,
  createTaxonomyService,
} from "@capital-q/taxonomy";
import {
  createPostgresActiveOrganisationContextStore,
  createPostgresActorContextResolver,
  createPostgresApplicationIdentityLookup,
  createPostgresAuthorizationPolicySource,
  createPostgresPersonProfileStore,
  createPostgresSessionLiveness,
  createPostgresPersonCardRead,
} from "@capital-q/security/postgres";
import {
  createLocalJwtAccessTokenAuthenticator,
  createSupabaseAccessTokenAuthenticator,
} from "@capital-q/security/supabase";

import { apiServiceIdentity, createApp } from "./app.js";
import { createChatSafetyAudit } from "./chat-safety-audit.js";
import { createDiscoverFilterFacts } from "./discover-filter-facts.js";
import { createApiCompanyRaiseReader } from "./company-raise.js";
import { createRaiseSharing, storedPitchSections } from "./pitch-claims.js";
import {
  founderSectionsFor,
  storedFounderSections,
} from "./founder-sections.js";
import {
  createBoardJobStatusPort,
  createQWorkPagePort,
  createWorkforceJobPort,
} from "./q-work-port.js";
import { createProductionEventRegistry } from "./event-registry.js";
import { createSupabaseRequestAuthenticator } from "./security/supabase-authenticator.js";
import {
  withSuspendedIdentity,
  withSuspension,
} from "./security/suspension.js";
import { createSiteLogoFinder } from "@capital-q/q-research/site-logo";
import { createWebsiteIdentityReader } from "@capital-q/q-research/website-identity";

// Configuration is validated once here at the composition root. Invalid
// configuration fails startup rather than surfacing as a runtime error later.
const config = loadApiConfig();
// A service that cannot verify sessions does not start.
const supabaseAuth = requireSupabaseAuthConfig("api", config.supabaseAuth);

const telemetry = createTelemetryRuntime();
await telemetry.start();

// One pool per process, request-class access: never the privileged or
// migration credential. Holding it is not authority; every route still passes
// through ActorContext and AuthorizationService.
const databaseConfig = loadDatabaseConfig();
const database = requestDatabase(databaseConfig, config);
// Owner 2026-10-28: GateQ's demo posture covers the seeded world only; a
// person who signed up for real is routed as a customer.
const gatewaySyntheticSubject = createPostgresSyntheticSubjectReader({
  sql: database.sql,
});

// Lead 2026-10-03: what Q cost this month, for the admin console. Names
// are read for display only; the ledger itself is read-only.
const usageReader = createPostgresUsageReader(database.sql);
async function adminUsage(at: Date): Promise<AdminUsageDto> {
  const month = await usageReader.adminMonth(at, 25);
  const tenantIds = [...new Set(month.tenants.map((row) => row.tenantId))];
  const userIds = month.users
    .map((row) => row.userId)
    .filter((id): id is string => id !== null);
  const [tenants, people] = await Promise.all([
    database.sql<{ id: string; name: string }[]>`
      select id, name from identity.tenants where id = any(${tenantIds}::uuid[])`,
    database.sql<{ id: string; name: string | null }[]>`
      select id, display_name as name from identity.user_profiles
       where id = any(${userIds}::uuid[])`,
  ]);
  const tenantName = new Map(tenants.map((row) => [row.id, row.name]));
  const personName = new Map(people.map((row) => [row.id, row.name]));
  return {
    month: monthOf(at).label,
    totalUsd: month.totalUsd,
    tenants: month.tenants.map((row) => ({
      ...row,
      name: tenantName.get(row.tenantId) ?? null,
    })),
    users: month.users.map((row) => ({
      ...row,
      name:
        row.userId === null
          ? "Guest (GateQ)"
          : (personName.get(row.userId) ?? null),
    })),
    drivers: month.drivers.map((row) => ({ ...row })),
  };
}

// ADMIN block: the console's email panel reads which sender this
// deployment uses (never the key itself).
function adminEmailConfig() {
  const email = loadAppEmailConfig(process.env);
  if (email.brevoApi !== undefined) {
    return { sender: email.brevoApi.sender, provider: "BREVO_API" as const };
  }
  if (email.smtp !== undefined) {
    return { sender: email.smtp.sender, provider: "SMTP" as const };
  }
  return {
    sender: process.env["SMTP_SENDER"] ?? null,
    provider: "NONE" as const,
  };
}
// end ADMIN block

// ADMIN block (ADR 0033): Capital Q's operations console, and the
// suspension check every actor resolution passes through.
const platformAdmin = createPlatformAdmin({
  sql: database.sql,
  transactions: database.transactions,
  email: adminEmailConfig(),
});
// end ADMIN block

// SUB-SECOND Phase 4: access tokens are verified here against the
// project's published ES256 key, and the session is checked in the
// database (fresh for writes, at most 15 s old for reads), instead of
// asking the Auth server on every request (~208 ms median, 2-6 s tail).
// CQ_AUTH_LOCAL_JWT=off restores the Auth-server check.
const accessTokens =
  process.env["CQ_AUTH_LOCAL_JWT"]?.trim().toLowerCase() === "off"
    ? createSupabaseAccessTokenAuthenticator(supabaseAuth)
    : createLocalJwtAccessTokenAuthenticator({
        url: supabaseAuth.url,
        sessions: createPostgresSessionLiveness({ sql: database.sql }),
        fallback: createSupabaseAccessTokenAuthenticator(supabaseAuth),
      });
const security = {
  authenticator: createSupabaseRequestAuthenticator(accessTokens),
  resolver: withSuspension(
    createPostgresActorContextResolver({ sql: database.sql }),
    platformAdmin.isSuspended,
  ),
  identities: withSuspendedIdentity(
    createPostgresApplicationIdentityLookup({ sql: database.sql }),
    platformAdmin.isSuspended,
  ),
  // The person's own profile (BIZ-002); q-api composes the same store for
  // Q's approved person.profile.update.
  people: createPostgresPersonProfileStore({ sql: database.sql }),
};

// Domain modules. Authorization, audit and events are the shared ports;
// each bounded context receives them and never reaches around them.
const authorization = createAuthorizationService(
  createPostgresAuthorizationPolicySource({ sql: database.sql }),
);
const outbox = createOutboxWriter({
  registry: createProductionEventRegistry(),
});
const audit = createPostgresMaterialActionAuditWriter();

const organisations = createOrganisationService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  resolver: security.resolver,
  activeContexts: createPostgresActiveOrganisationContextStore({
    transactions: database.transactions,
  }),
  outbox,
  audit,
  securityEvents: createPostgresSecurityEventWriter({ sql: database.sql }),
});

// G1/G2: the company or firm as a team. Invitation email goes through
// Capital Q's outbound email adapter (Brevo API or SMTP), recorded like
// every app email; with neither configured, invitations are still made and
// the screen offers Resend.
const teamEmailConfig = loadAppEmailConfig(process.env);
const teamEmail =
  teamEmailConfig.brevoApi !== undefined
    ? recordingEmailSender(
        createBrevoApiEmailSender(teamEmailConfig.brevoApi),
        {
          sql: database.sql,
          source: "api.team_invitation",
          provider: "BREVO_API",
        },
      )
    : teamEmailConfig.smtp === undefined
      ? unavailableAppEmailSender
      : recordingEmailSender(createSmtpAppEmailSender(teamEmailConfig.smtp), {
          sql: database.sql,
          source: "api.team_invitation",
          provider: "SMTP",
        });
const teamLogger = createLogger(apiServiceIdentity(config), {
  level: config.observability.logLevel,
});
const team = createTeamService({
  store: createPostgresTeamStore({
    sql: database.sql,
    transactions: database.transactions,
  }),
  journal: createPostgresTeamJournal({ audit, outbox }),
  mailer: createInvitationMailer(teamEmail),
  // P15: every team email's outcome in the service log, with the
  // recipient's domain only; a provider error is named, never echoed (it
  // can carry the address).
  onEmail: (event) => {
    const fields = {
      event: "team.email",
      kind: event.kind,
      outcome: event.outcome,
      recipientDomain: event.recipientDomain,
      provider:
        teamEmailConfig.brevoApi !== undefined
          ? "BREVO_API"
          : teamEmailConfig.smtp !== undefined
            ? "SMTP"
            : "NONE",
      ...(event.error instanceof Error ? { errorName: event.error.name } : {}),
    };
    if (event.outcome === "SENT") {
      teamLogger.info(fields, "team email sent");
    } else {
      teamLogger.warn(fields, "team email not sent");
    }
  },
  webOrigin:
    process.env["CQ_WEB_ORIGIN"] ??
    "https://capital-qweb-production.up.railway.app",
});

// Companies reach organisations only through the public query port.
const companies = createCompanyService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  organisations: createPostgresOrganisationQueryPort({ sql: database.sql }),
  outbox,
  audit,
  // CQ-VERIFY-001: readiness reads Capital Q's own verification claims.
  verification: createVerificationClaimsReadinessPort({ sql: database.sql }),
});

// The founder asks for verification and reads where it stands; nothing in
// this process can decide a claim (that is the worker's, under attestation).
const verification = createCompanyVerificationService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  outbox,
  audit,
});

// Investors likewise: the organisation is reached only through its query
// port; the investor's own Postgres repositories are never handed to Q.
const investors = createInvestorService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  organisations: createPostgresOrganisationQueryPort({ sql: database.sql }),
  outbox,
  audit,
});

// Capital reaches the company only through its public query port; the
// capital repositories are never handed to Q.
const capital = createCapitalService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  outbox,
  audit,
});

// Taxonomy is a platform capability: reference reads for every authenticated
// user, company classification through the company query port, and the
// mandate preference port the investor service already uses.
const taxonomy = createTaxonomyService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  outbox,
  audit,
  // Safe classification telemetry only; the classifier never logs text.
  logger: createLogger(apiServiceIdentity(config), {
    level: config.observability.logLevel,
  }),
});

// GateQ (CQ-GATE-001): the investor organisation's inbound gateway. It owns
// gateways, versions and criteria and nothing else -- the company
// projection it qualifies against is assembled here, from the owning
// contexts' own query ports, and carries three declared facts and one
// declared raise. No document, no conversation, no Q inference reaches it.
const gateqGateways = createPostgresGatewayRepository({ sql: database.sql });
// P5 brand theming; B6 also reads a tenant's own colour for its gateway.
const brandThemes = createBrandThemeStore({
  sql: database.sql,
  transactions: database.transactions,
});
const gateqVersions = createPostgresGatewayVersionRepository({
  sql: database.sql,
});
// The policy an application is frozen to, which is not always the one
// published now. Shared by intake and the conversation above it.
const gateqIntakePolicies = createIntakeBoundPolicyPort({
  gateways: gateqGateways,
  versions: gateqVersions,
});

const gateqCompanyProjection = createGateQCompanyProjectionPort({
  sql: database.sql,
  companies: createPostgresCompanyMarketplaceQueryPort({
    sql: database.sql,
  }),
  assignments: createPostgresTaxonomyAssignmentRepository(),
  reference: createPostgresTaxonomyReferenceRepository(),
  capital: createPostgresCapitalObjectiveQueryPort({ sql: database.sql }),
});
const gateq = createGateQService({
  gateways: gateqGateways,
  versions: gateqVersions,
  policies: createPostgresGatewayPolicyPort({ sql: database.sql }),
  companies: gateqCompanyProjection,
  organisations: createGateQOrganisationDisplayPort({
    investors: createPostgresInvestorOrganisationQueryPort({
      sql: database.sql,
    }),
  }),
  authorization,
  transactions: database.transactions,
  audit,
});
// B6/B7: the organisation's own gateway look, embed sites and open/paused
// state, under GateQ's own authority (investor.gateway.publish to change).
const gateqAdmin = createGatewayAdminService({
  gateways: gateqGateways,
  appearances: createPostgresGatewayAppearanceRepository({ sql: database.sql }),
  authorization,
  transactions: database.transactions,
  audit,
  // Brand from website (2026-11-14): only the website on the investor
  // organisation's canonical record, read as the admin through its own
  // service; the vetted client reads it, nothing reaches a model.
  logos: createPostgresGatewayLogoAssetRepository({ sql: database.sql }),
  brand: {
    canonical: async (actor, investorOrganisationId) => {
      const firm = await investors
        .getInvestorOrganisation({
          actor,
          investorOrganisationId: InvestorOrganisationIdSchema.parse(
            investorOrganisationId,
          ),
        })
        .catch(() => null);
      return firm === null
        ? null
        : {
            displayName: firm.displayName,
            websiteUrl: firm.websiteUrl ?? null,
            version: firm.version,
          };
    },
    readWebsite: createWebsiteIdentityReader(),
  },
});

/**
 * GateQ intake (CQ-GATE-002): the applicant side of the same front door.
 *
 * A stranger with no Capital Q account opens an application at a published
 * gateway, is interviewed by Q, leaves, comes back and submits. Nothing
 * below hands that stranger an actor, an organisation or a capability —
 * their whole authority is a bearer credential naming one application.
 *
 * The interview needs a model, so the applicant surface registers only
 * when a provider is configured. With none, the front door is closed
 * rather than broken: gateway configuration still works, and an applicant
 * gets a 404 instead of a half-working conversation.
 */
const gateqProviderSecrets = config.secrets.modelProviders;
const gateqModelProviders: ModelProvider[] = [];
// Owner 2026-10-23: Gemini is unpaid; off unless CQ_GEMINI_ENABLED=1.
if (gateqProviderSecrets.google !== undefined && geminiEnabled(process.env)) {
  gateqModelProviders.push(
    createGoogleModelProvider({
      apiKey: gateqProviderSecrets.google.reveal(),
    }),
  );
}
if (gateqProviderSecrets.groq !== undefined) {
  gateqModelProviders.push(
    createGroqModelProvider({
      apiKey: gateqProviderSecrets.groq.reveal(),
      additionalApiKeys: gateqProviderSecrets.groqKeys
        .slice(1)
        .map((key) => key.reveal()),
    }),
  );
}
// The routing policies name gpt-5.6-luna first (20261008130000); a
// provider routed to but never registered is PROVIDER_UNCONFIGURED on
// every call.
if (gateqProviderSecrets.openai !== undefined) {
  gateqModelProviders.push(
    createOpenAIModelProvider({
      apiKey: gateqProviderSecrets.openai.reveal(),
    }),
  );
}
// DECISIONS 62: Claude for reasoning, OpenAI the fallback. Registered when
// the key is set; whether any request is routed to it is the catalogue's
// call (the Claude routing policies, 20261231280000), so a key alone
// changes nothing.
if (gateqProviderSecrets.anthropic !== undefined) {
  gateqModelProviders.push(
    createAnthropicModelProvider({
      apiKey: gateqProviderSecrets.anthropic.reveal(),
    }),
  );
}

/**
 * Founder brief J7: people's words read by meaning (a setup reply's move,
 * whether a mandate wants or rules out a term), through the same gateway
 * and providers, on the cheap FAST_CLASSIFICATION class. Without a provider
 * nothing is read, and each caller keeps its safe default.
 */
/**
 * F-D8 (RECOVERY F5): the same daily ceiling q-api and the workers use, on
 * the ledger every gateway writes to, so GateQ's calls count against it
 * too (they bypassed it). Unset means the default; `off` means no cap.
 */
const gateqSpendCap = (() => {
  const capUsd = parseDailySpendCapUsd(process.env);
  if (capUsd === undefined) return undefined;
  const logger = createLogger(apiServiceIdentity(config), {
    level: config.observability.logLevel,
  });
  return createDailySpendCap({
    capUsd,
    readSpentSinceUsd: createPostgresDailySpendReader({ sql: database.sql }),
    onReadFailure: (error) => {
      logger.warn(
        { err: error, spendCap: "DAILY_AGGREGATE" },
        "daily spend cap could not read the ledger; using the last total",
      );
    },
  });
})();

const wordsReaders =
  gateqModelProviders.length === 0
    ? undefined
    : createWordsReaders({
        gateway: createModelGateway({
          catalog: createPostgresModelCatalog({ sql: database.sql }),
          registry: createModelProviderRegistry(gateqModelProviders),
          usage: createPostgresModelUsageRepository({ sql: database.sql }),
          health: createProcessLocalProviderHealth(),
          spendCap: gateqSpendCap,
          syntheticSubject: gatewaySyntheticSubject,
          syntheticDemo: createSyntheticDemoRoutingAllowance({
            operatorEnabled: gateqProviderSecrets.syntheticDemoRouting,
            environment: config.runtime.deploymentEnvironment,
            databaseUrl: databaseConfig.secrets.url,
          }),
          logger: createLogger(apiServiceIdentity(config), {
            level: config.observability.logLevel,
          }),
        }),
      });

/**
 * GateQ slice 1: `GATEQ_CONTACT_REQUIRED_FROM`, an ISO instant. A value
 * Explicit overrides must be valid; absence must not disable confirmation.
 */
function gateqContactRequiredFrom(): string | undefined {
  const raw = process.env["GATEQ_CONTACT_REQUIRED_FROM"]?.trim();
  if (raw === undefined || raw === "") return "2026-10-13T00:00:00.000Z";
  if (Number.isNaN(Date.parse(raw)))
    throw new Error("Invalid GateQ contact confirmation boundary");
  return raw;
}

/**
 * Q's reading of each submitted GateQ application (lead decision
 * 2026-10-15): cited, nonbinding, recorded once after submission. Off
 * unless CQ_GATEQ_SYNTHESIS=on with CQ_GATEQ_SYNTHESIS_FROM (an ISO
 * instant: only submissions from then on are read, so switching it on
 * never spends on the backlog). One application at a time, at most
 * CQ_GATEQ_SYNTHESIS_MAX_ATTEMPTS (default 3, at most 3) model calls each,
 * 10 then 20 minutes apart; after the last, the investor is told plainly.
 */
const gateqSynthesisFrom = Date.parse(
  process.env["CQ_GATEQ_SYNTHESIS_FROM"]?.trim() ?? "",
);
if (
  process.env["CQ_GATEQ_SYNTHESIS"] === "on" &&
  gateqModelProviders.length > 0 &&
  Number.isFinite(gateqSynthesisFrom)
) {
  const synthesis = createDossierSynthesis({
    gateway: createModelGateway({
      catalog: createPostgresModelCatalog({ sql: database.sql }),
      registry: createModelProviderRegistry(gateqModelProviders),
      usage: createPostgresModelUsageRepository({ sql: database.sql }),
      health: createProcessLocalProviderHealth(),
      spendCap: gateqSpendCap,
      syntheticSubject: gatewaySyntheticSubject,
      syntheticDemo: createSyntheticDemoRoutingAllowance({
        operatorEnabled: gateqProviderSecrets.syntheticDemoRouting,
        environment: config.runtime.deploymentEnvironment,
        databaseUrl: databaseConfig.secrets.url,
      }),
      logger: teamLogger,
    }),
    store: createPostgresSynthesisStore({
      sql: database.sql,
      from: new Date(gateqSynthesisFrom),
      maxAttempts: gateqSynthesisMaxAttempts(
        process.env["CQ_GATEQ_SYNTHESIS_MAX_ATTEMPTS"],
      ),
    }),
    logger: teamLogger,
  });
  let synthesising = false;
  setInterval(() => {
    if (synthesising) return;
    synthesising = true;
    void synthesis
      .sweep(1)
      .then((result) => {
        if (result.ready + result.failed > 0)
          teamLogger.info(result, "gateq synthesis sweep");
      })
      .catch((error: unknown) => {
        teamLogger.warn({ err: error }, "gateq synthesis sweep failed");
      })
      .finally(() => {
        synthesising = false;
      });
  }, 30_000).unref();
}

/**
 * C3: the GateQ video interview. Off unless CQ_GATEQ_VIDEO_INTERVIEW=1,
 * a Tavus key, this API's public URL and a 32-byte seal key are all
 * configured; otherwise the service answers "not available" and typing is
 * the interview. Limits come from CQ_GATEQ_VIDEO_* (lead defaults).
 */
function composeGateqVideo(
  apply: {
    readonly intake: Parameters<typeof createGateqVideoInterview>[0]["intake"];
    readonly conversation: Parameters<
      typeof createGateqVideoInterview
    >[0]["conversation"];
  },
  ports: ReturnType<typeof createGateqInterviewPorts>,
) {
  const config = gateqVideoConfigFrom(process.env);
  const keys = tavusKeysFrom({
    CQ_TAVUS_API_KEYS: process.env["CQ_TAVUS_API_KEYS"],
    TAVUS_API_KEY: process.env["TAVUS_API_KEY"],
  });
  // This API's own public origin (the provider calls the bridge here).
  const publicBaseUrl = (process.env["API_PUBLIC_URL"]?.trim() ?? "").replace(
    /\/+$/u,
    "",
  );
  const sealKey = process.env["CQ_GATEQ_VIDEO_SEAL_KEY"]?.trim() ?? "";
  const cipher = (() => {
    try {
      return sealKey === "" ? null : createTokenCipher(sealKey);
    } catch {
      return null;
    }
  })();
  const provider =
    config.enabled && keys.length > 0 && publicBaseUrl !== "" && cipher !== null
      ? createTavusGateqVideoProvider({
          pool: createTavusKeyPool({
            keys,
            onKeyFailure: ({ keyIndex, kind, status }) => {
              teamLogger.warn(
                { keyIndex, kind, status },
                "gateq video: Tavus account refused",
              );
            },
          }),
          publicBaseUrl,
          faceId:
            process.env["CQ_GATEQ_VIDEO_FACE_ID"]?.trim() || "rdd4c86e5e1a",
          keyCount: keys.length,
        })
      : null;
  const BOUND = "gateq-video.v1";
  const interview = createGateqVideoInterview({
    config,
    store: createPostgresGateqVideoSessions({
      sql: database.sql,
      transactions: database.transactions,
    }),
    provider,
    sealer: {
      seal: (plain) => {
        if (cipher === null) throw new Error("gateq video seal key missing");
        return cipher.encrypt(new SecretToken(plain), BOUND).toString("base64");
      },
      open: (sealed) => {
        if (cipher === null) throw new Error("gateq video seal key missing");
        return cipher.decrypt(Buffer.from(sealed, "base64"), BOUND).reveal();
      },
    },
    intake: apply.intake,
    conversation: apply.conversation,
    bridgePath: GATEQ_VIDEO_BRIDGE_PATH,
    eventsPath: GATEQ_VIDEO_EVENTS_PATH,
    // B12: the version's permitted modes and the organisation's plan.
    interviewOptions: ports.options,
    videoPlan: ports.videoPlan,
    // Q's tile names the fund it interviews for (its public display name).
    fundFor: async (gatewayId) => {
      const gateway = await gateqGateways.findById(
        gatewayId as Parameters<typeof gateqGateways.findById>[0],
      );
      if (gateway === null) return null;
      return (
        (await gateq.publicGateway(gateway.publicId))
          ?.organisationDisplayName ?? null
      );
    },
  });
  // Rooms past their deadline are ended even after a restart; the
  // provider's own max_call_duration is the backstop behind this.
  if (provider !== null) {
    setInterval(() => {
      void interview.sweep().catch(() => undefined);
    }, 30_000).unref();
  }
  return interview;
}

/**
 * The GateQ voice line's dial-back channel, attached to the HTTP server
 * once it listens (the Speech Engine connects to it). Set by
 * composeGateqVoice only when ElevenLabs carries the interview.
 */
let attachGateqVoiceChannel: ((server: HttpServer) => void) | undefined;

/**
 * Directive 2026-11-14 item 4: the GateQ voice-only interview. Off unless
 * CQ_GATEQ_VOICE_INTERVIEW=1, a speech provider and a 32-byte seal key are
 * configured; otherwise the service answers "not offered" and typing is
 * the interview. Limits come from CQ_GATEQ_VOICE_*.
 *
 * Owner directive 2026-11-14 (reuse the existing voice providers): Q's
 * ElevenLabs Speech Engine carries it by default (ELEVENLABS_API_KEY, the
 * key q-api already holds, and ELEVENLABS_GATEQ_SPEECH_ENGINE_ID); the
 * Deepgram agent only when CQ_GATEQ_VOICE_PROVIDER=deepgram says so.
 */
function composeGateqVoice(
  apply: {
    readonly intake: Parameters<typeof createGateqVoiceInterview>[0]["intake"];
    readonly conversation: Parameters<
      typeof createGateqVoiceInterview
    >[0]["conversation"];
  },
  ports: ReturnType<typeof createGateqInterviewPorts>,
) {
  const voiceConfig = gateqVoiceConfigFrom(process.env);
  const choice = selectGateqVoiceProvider(process.env);
  const voiceLogger = createLogger(apiServiceIdentity(config), {
    level: config.observability.logLevel,
  });
  // Its own seal key when given, else the video interview's: the sealed
  // guest credential is bound to this purpose either way.
  const sealKey =
    process.env["CQ_GATEQ_VOICE_SEAL_KEY"]?.trim() ||
    (process.env["CQ_GATEQ_VIDEO_SEAL_KEY"]?.trim() ?? "");
  const cipher = (() => {
    try {
      return sealKey === "" ? null : createTokenCipher(sealKey);
    } catch {
      return null;
    }
  })();
  // Dial-back line bearers are derived under a secret of their own,
  // separated from the seal key by purpose; never sent anywhere.
  const lineSecret =
    sealKey === ""
      ? undefined
      : createHash("sha256")
          .update(`gateq-voice-line-secret.v1:${sealKey}`)
          .digest("base64url");
  const usable = voiceConfig.enabled && cipher !== null;
  const elevenLabs =
    usable && choice.kind === "elevenlabs"
      ? createElevenLabsGateqVoice({
          apiKey: choice.apiKey,
          speechEngineId: choice.speechEngineId,
        })
      : null;
  const provider =
    elevenLabs !== null
      ? elevenLabs.provider
      : usable && choice.kind === "deepgram"
        ? createDeepgramGateqVoiceProvider({
            apiKey: choice.apiKey,
            publicBaseUrl: choice.publicBaseUrl,
          })
        : null;
  if (voiceConfig.enabled)
    voiceLogger.info(
      {
        gateqVoiceProvider: provider === null ? "none" : choice.kind,
        ...(choice.kind === "none" ? { missing: choice.missing } : {}),
        sealKey: cipher === null ? "missing" : "configured",
      },
      "gateq voice interview provider",
    );
  const BOUND = "gateq-voice.v1";
  const interview = createGateqVoiceInterview({
    config: voiceConfig,
    lineSecret,
    store: createPostgresGateqVoiceSessions({
      sql: database.sql,
      transactions: database.transactions,
    }),
    provider,
    sealer: {
      seal: (plain) => {
        if (cipher === null) throw new Error("gateq voice seal key missing");
        return cipher.encrypt(new SecretToken(plain), BOUND).toString("base64");
      },
      open: (sealed) => {
        if (cipher === null) throw new Error("gateq voice seal key missing");
        return cipher.decrypt(Buffer.from(sealed, "base64"), BOUND).reveal();
      },
    },
    intake: apply.intake,
    conversation: apply.conversation,
    bridgePath: GATEQ_VOICE_BRIDGE_PATH,
    interviewOptions: ports.options,
  });
  // Sessions past their end are closed even after a restart; the bridge
  // already refuses every line after the end.
  if (provider !== null) {
    setInterval(() => {
      void interview.sweep().catch(() => undefined);
    }, 30_000).unref();
  }
  if (elevenLabs !== null) {
    const handlers = createGateqDialBackHandlers({
      voice: interview,
      logger: voiceLogger,
    });
    attachGateqVoiceChannel = (server) => {
      const channel = elevenLabs.attach(server, GATEQ_VOICE_WS_PATH, handlers);
      server.once("close", () => {
        void channel.close().catch(() => undefined);
      });
    };
  }
  return interview;
}

const gateqApply =
  gateqModelProviders.length === 0
    ? undefined
    : (() => {
        // GateQ slice 1: the interview transcript, read by the interview
        // and frozen into the submission with the dossier.
        const applicationTurns = createPostgresApplicationTurnRepository({
          sql: database.sql,
          transactions: database.transactions,
        });
        // Atomic statements (design 2026-11-14, slice 2): each turn's
        // statements are written with its reply, and the legacy facts are
        // their projection. "0" is the one way back to legacy facts alone.
        const applicationStatements =
          process.env["CQ_GATEQ_STATEMENTS"] === "0"
            ? undefined
            : createPostgresApplicationStatementRepository({
                sql: database.sql,
              });
        const intake = createIntakeService({
          // C2 phase two (live 2026-10-15): every web release since C2 parses
          // the optional source fields, and a fact heard in the transcript
          // must say which turn it came from. "0" is the one way back.
          coverageSources: process.env["CQ_GATEQ_COVERAGE_SOURCES"] !== "0",
          applications: createPostgresApplicationRepository({
            sql: database.sql,
          }),
          sessions: createPostgresApplicationSessionRepository({
            sql: database.sql,
          }),
          facts: createPostgresApplicationFactRepository({
            sql: database.sql,
          }),
          submissions: createPostgresApplicationSubmissionRepository({
            sql: database.sql,
          }),
          documents: createPostgresApplicationDocumentRepository({
            sql: database.sql,
          }),
          policies: gateqIntakePolicies,
          taxonomy: createIntakeTaxonomyPort({
            sql: database.sql,
            candidates: taxonomy.classification.candidates,
            reference: createPostgresTaxonomyReferenceRepository(),
          }),
          transactions: database.transactions,
          logger: createLogger(apiServiceIdentity(config), {
            level: config.observability.logLevel,
          }),
          turns: applicationTurns,
          statements: applicationStatements,
          contactCodeSecret: process.env["GATEQ_CONTACT_CODE_SECRET"],
          contacts: createPostgresApplicationContactRepository({
            sql: database.sql,
            transactions: database.transactions,
          }),
          // Display titles of the documents the founder shared, for the
          // dossier. The same read the inbox uses.
          documentTitles: sharedDocumentsPort({ sql: database.sql }),
          // The six-digit code, through the app sender, outcome logged
          // with the recipient's domain only. Resolved at call time: the
          // sender is composed further down this file.
          contactCodeMailer: async ({
            to,
            companyName,
            code,
            expiresInMinutes,
          }) => {
            const rendered = renderApplicationContactCodeEmail({
              companyName,
              code,
              expiresInMinutes,
            });
            return sendGateqEmailLogged(
              gateqFounderMail,
              logGateqEmail,
              "APPLICATION_CONTACT_CODE",
              to,
              {
                subject: rendered.subject,
                text: rendered.text,
                html: rendered.html,
                fromName: "Capital Q",
              },
            );
          },
          // When set (an ISO instant), applications created from then on
          // must confirm a contact before Submit even if they never gave
          // one. Unset until the web form asks for the contact first.
          contactRequiredFrom: gateqContactRequiredFrom(),
        });
        const conversation = createConversationService({
          intake,
          interviewer: createGateQInterviewer({
            gateway: createModelGateway({
              catalog: createPostgresModelCatalog({ sql: database.sql }),
              registry: createModelProviderRegistry(gateqModelProviders),
              usage: createPostgresModelUsageRepository({ sql: database.sql }),
              health: createProcessLocalProviderHealth(),
              spendCap: gateqSpendCap,
              // Doc 15 §62: an attestation about the whole deployment,
              // re-checked against environment and database. Never
              // something a request, a header or a hostname can claim.
              syntheticSubject: gatewaySyntheticSubject,
              syntheticDemo: createSyntheticDemoRoutingAllowance({
                operatorEnabled: gateqProviderSecrets.syntheticDemoRouting,
                environment: config.runtime.deploymentEnvironment,
                databaseUrl: databaseConfig.secrets.url,
              }),
              logger: createLogger(apiServiceIdentity(config), {
                level: config.observability.logLevel,
              }),
            }),
          }),
          policies: gateqIntakePolicies,
          // The gateway owner's active mandate, as dimensions to lean on
          // and nothing else (see emphasisFromMandate).
          investorEmphasisFor: async ({ gatewayId }) => {
            const gateway = await gateqGateways.findById(
              gatewayId as Parameters<typeof gateqGateways.findById>[0],
            );
            if (gateway === null) return [];
            const mandates = createPostgresInvestorMandateQueryPort({
              sql: database.sql,
            });
            const tenantId = TenantIdSchema.parse(gateway.tenantId);
            const investorOrganisationId = InvestorOrganisationIdSchema.parse(
              gateway.investorOrganisationId,
            );
            const active = await mandates.listActiveMandates(
              tenantId,
              investorOrganisationId,
            );
            const first = active[0];
            if (first === undefined) return [];
            const snapshot = await mandates.getMandate(
              tenantId,
              investorOrganisationId,
              first.id,
            );
            return snapshot === null ? [] : emphasisFromMandate(snapshot);
          },
          publicGatewayFor: async (gatewayId) => {
            const gateway = await gateqGateways.findById(
              gatewayId as Parameters<typeof gateqGateways.findById>[0],
            );
            return gateway === null
              ? null
              : gateq.publicGateway(gateway.publicId);
          },
          turnMemory: createPostgresApplicationSessionRepository({
            sql: database.sql,
          }),
          turns: applicationTurns,
          statements: applicationStatements,
          logger: createLogger(apiServiceIdentity(config), {
            level: config.observability.logLevel,
          }),
        });
        // Shared counters (CQ-GATE-002S §8, B8): one Postgres table, so the
        // allowance holds across replicas and survives a deploy. A database
        // error fails open to this instance's in-process counters.
        return {
          intake,
          conversation,
          throttle: createPostgresGuestThrottle({
            sql: database.sql,
            logger: createLogger(apiServiceIdentity(config), {
              level: config.observability.logLevel,
            }),
          }),
        };
      })();

// Onboarding owns journey state only. The Founder integration registers the
// write-target handlers and step-context providers for Founder Definition v1;
// each handler reaches the canonical domains through their public services on
// the onboarding transaction (CQ-ONB-002). Investor arrives with CQ-ONB-003.
const founder = createFounderOnboardingIntegration({
  outbox,
  audit,
  securityEvents: createPostgresSecurityEventWriter({ sql: database.sql }),
});
// The Investor integration (CQ-ONB-003) does the same for Investor
// Definition v1: canonical Investor Organisation, Representative, Mandate,
// taxonomy preferences and portfolio references through their services.
const investorOnboarding = createInvestorOnboardingIntegration({
  outbox,
  audit,
  securityEvents: createPostgresSecurityEventWriter({ sql: database.sql }),
});
const onboarding = createOnboardingService({
  sql: database.sql,
  transactions: database.transactions,
  outbox,
  writeTargets: [
    ...(founder.writeTargets ?? []),
    ...(investorOnboarding.writeTargets ?? []),
  ],
  stepContextProviders: [
    ...(founder.stepContextProviders ?? []),
    ...(investorOnboarding.stepContextProviders ?? []),
  ],
  // Plain-language names for options in the conversational interview
  // (CQ-PRE-REC-001 §19). Recognition only; each journey definition still
  // validates the answer it produces.
  utteranceAliases: {
    ...FOUNDER_UTTERANCE_ALIASES,
    ...INVESTOR_UTTERANCE_ALIASES,
  },
  // J7: a short reply's move (skip, why, a plain yes), read by meaning.
  moveReader:
    wordsReaders === undefined
      ? undefined
      : (input) =>
          wordsReaders.onboardingMove(
            { tenantId: input.tenantId, userId: input.userId },
            input,
          ),
  // Where each journey's figures and exclusions live in a sentence, and
  // Capital Q's own taxonomy classifier for category phrases
  // (CQ-Q-VOICE-001 A): one sentence may answer many questions, each
  // proposal validated by the definition and confirmed by the person.
  interviewCues: { ...FOUNDER_INTERVIEW_CUES, ...INVESTOR_INTERVIEW_CUES },
  // Deck reading 2026-10-28: a reviewed document's pages that were pictures
  // nobody could read, and a reading a size limit cut short, are said so.
  documentNotes: createPostgresDocumentReadingNotes(),
  // ADR 0024: the profile facts a completed onboarding may still revise.
  revisableSteps: {
    founder: FOUNDER_REVISABLE_STEPS,
    investor: INVESTOR_REVISABLE_STEPS,
  },
  taxonomy: {
    findCandidates: async (input) => {
      const result = await taxonomy.classification.candidates.findCandidates({
        text: input.text,
        vocabularyCodes: input.vocabularyCodes,
        limit: input.limit,
      });
      return result.candidates.map((candidate) => ({
        nodeId: String(candidate.nodeId),
        displayName: candidate.displayName,
        vocabularyCode: String(candidate.vocabularyCode),
        confidence: String(candidate.confidence),
        exact: candidate.matchTypes.some((type) => type !== "LEXICAL"),
      }));
    },
  },
  subjectResolvers: [
    createInvestorOrganisationOnboardingSubjectResolver(
      createPostgresInvestorOrganisationQueryPort({ sql: database.sql }),
    ),
    createCompanyOnboardingSubjectResolver(
      createPostgresCompanyQueryPort({ sql: database.sql }),
    ),
  ],
  logger: createLogger(apiServiceIdentity(config), {
    level: config.observability.logLevel,
  }),
});

// Evidence. The storage adapter is composed only when a privileged
// storage credential is configured: without it the document upload
// boundary refuses rather than opening, and the rest of the API still
// serves. The credential never leaves this process.
const storage =
  config.secrets.supabaseSecretKey === undefined
    ? undefined
    : createSupabaseDocumentStorageProvider({
        supabaseUrl: supabaseAuth.url,
        secretKey: config.secrets.supabaseSecretKey,
      });

const evidence = createEvidenceService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  subjects: createEvidenceSubjectResolverRegistry([
    createCompanyEvidenceSubjectResolver(
      createPostgresCompanyQueryPort({ sql: database.sql }),
    ),
  ]),
  outbox,
  audit,
  securityEvents: createPostgresSecurityEventWriter({ sql: database.sql }),
  ...(storage === undefined
    ? {}
    : {
        storage,
        uploads: {
          bucket: DOCUMENT_STORAGE_BUCKET,
          maxBytes: config.public.documentUploadMaxBytes,
          sessionTtlSeconds: DOCUMENT_UPLOAD_SESSION_TTL_SECONDS,
          maxOpenSessions: DOCUMENT_UPLOAD_MAX_OPEN_SESSIONS,
        },
      }),
});

// Pitch media. The Cloudflare Stream adapter is composed only when its
// credential is configured (CQ-MEDIA-010); the token is revealed here and
// nowhere else. Without it the Media context holds an explicit unconfigured
// provider that refuses every upload and playback by naming what is missing.
const cloudflareStream = config.secrets.videoProviders.cloudflareStream;
const videoProvider =
  cloudflareStream === undefined
    ? createUnconfiguredVideoProvider({
        missing: config.public.videoProviders.missing,
      })
    : createCloudflareStreamVideoProvider({
        accountId: cloudflareStream.accountId,
        apiToken: cloudflareStream.apiToken.reveal(),
        customerSubdomain: cloudflareStream.customerSubdomain,
        signingKey:
          cloudflareStream.signingKey === undefined
            ? undefined
            : {
                keyId: cloudflareStream.signingKey.keyId,
                pem: cloudflareStream.signingKey.pem.reveal(),
              },
      });
// Discovery (doc 19): the founder side still reads the deterministic
// visibility slate; the investor side is served from persisted
// recommendation slates (CQ-REC-006) behind a read-time REC-001 guard over
// the same disclosure evaluator the Q service uses. The API never builds a
// slate: a page with nothing servable asks the refresh queue for one.
const discovery = createDiscoveryService({
  repository: createPostgresDiscoveryRepository({ sql: database.sql }),
});
const relationshipRepository = createPostgresRelationshipRepository();
const relationshipEventRepository = createPostgresRelationshipEventRepository();
const relationships: RelationshipQueryPort = {
  getById: (relationshipId) =>
    relationshipRepository.findById(database.sql, relationshipId),
  findByParties: (companyId, investorOrganisationId) =>
    relationshipRepository.findByParties(
      database.sql,
      companyId,
      investorOrganisationId,
    ),
  findManyByInvestor: (investorOrganisationId, companyIds) =>
    relationshipRepository.findByInvestorAndCompanies(
      database.sql,
      investorOrganisationId,
      companyIds,
    ),
  listEvents: (relationshipId, page = {}) =>
    relationshipEventRepository.listByRelationship(
      database.sql,
      relationshipId,
      {
        afterSequence: page.afterSequence,
        limit: page.limit ?? 100,
      },
    ),
  getEventById: (relationshipEventId) =>
    relationshipEventRepository.findById(database.sql, relationshipEventId),
};
// A company's own document, for the disclosure layer (diligence): tenant,
// company, title; read permission-neutrally from Evidence's own table.
const diligenceDocumentLookup = (documentId: string) =>
  findActiveDocumentById(database.sql, documentId);
const disclosurePorts = {
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  investors: createPostgresInvestorOrganisationQueryPort({ sql: database.sql }),
  mandates: createPostgresInvestorMandateQueryPort({ sql: database.sql }),
  capital: createPostgresCapitalObjectiveQueryPort({ sql: database.sql }),
  relationships,
  // Diligence: a company's own document as a disclosure resource.
  documents: {
    findCanonicalDocument: async (documentId: string) =>
      (await diligenceDocumentLookup(documentId)) ?? null,
  },
};
const disclosure = createDisclosureAccessService({
  sql: database.sql,
  policies: createPostgresDisclosurePolicyRepository(),
  resolvers: createDisclosureResourceResolverRegistry(
    createDefaultDisclosureResolvers(disclosurePorts),
  ),
  relationshipParties: createRelationshipPartyResolver(disclosurePorts),
  clock: systemDisclosureClock,
});
// BILLING-2 block (ADR 0036): how far down the ranked slate the reader's
// plan lets the feed page. Today every plan carries the slate policy's
// own number, so nothing changes; ranking never reads a plan.
const recommendationVolume = createEntitlementService({ sql: database.sql });
const unicornStore = createPostgresUnicornPotentialStore({
  sql: database.sql,
  transactions: database.transactions,
});
const unicornDiscover = {
  readMany: async ({
    actor,
    companyIds,
  }: {
    readonly actor: ActorContext;
    readonly companyIds: readonly string[];
  }) => {
    const access = await recommendationVolume.check(
      billingAccountOf(actor),
      FEATURE_UNICORN_POTENTIAL,
    );
    if (!access.allowed) return null;
    const values = await unicornStore.current(
      companyIds,
      UNICORN_POTENTIAL_METHOD_VERSION,
    );
    return new Map([...values].map(([id, value]) => [id, value.overallScore]));
  },
};
// end BILLING-2 block
const companySectors = createPostgresCompanySectorsPort({ sql: database.sql });
// ADR 0041: the investor-facing team projection (allow-listed fields).
const companyTeamProjection = createPostgresCompanyTeamProjection({
  sql: database.sql,
});
// One composition of the filter facts: Discover's filters read them, and a
// company's profile reads the same raise and verification answers, so the
// two can never disagree about what this reader may know.
const discoverFilterFacts = createDiscoverFilterFacts({
  companies: disclosurePorts.companies,
  capital: disclosurePorts.capital,
  disclosure,
  verification: () => cardVerification,
  pitches: () => discoverablePitches,
});
// F4: the investor's GateQ inbox, under GateQ's own gateway authority.
// P14: a founder's GateQ application joins the canonical company-investor
// relationship through Network's own command (never a parallel record).
const gateqNetwork = createNetworkService({
  sql: database.sql,
  transactions: database.transactions,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  investors: createPostgresInvestorOrganisationQueryPort({ sql: database.sql }),
  outbox,
  audit,
});
const gateqFounders = createPostgresApplicationFounders({ sql: database.sql });
const gateqLogger = createLogger(apiServiceIdentity(config), {
  level: config.observability.logLevel,
});
// P14/F27: a founder's application joins the ONE canonical company-investor
// relationship through Network's own command (source GATEQ), never a
// parallel record. Discovery is the founder's own side (founder_private).
// The connection service is composed further down; bound here once it is
// (a join before then, e.g. the start-up backfill, joins without it and the
// next join of the same application adds the interest).
const gateqInterest: {
  express?: (input: {
    readonly actor: ActorContext;
    readonly investorOrganisationId: string;
    readonly applicationId: string;
  }) => Promise<void>;
} = {};
const joinGateqRelationship = createApplicationRelationshipJoin({
  link: (input) => gateqFounders.link(input),
  setRelationship: (input) => gateqFounders.setRelationship(input),
  expressInterest: async (input) => {
    const express = gateqInterest.express;
    if (express === undefined) return;
    try {
      await express(input);
    } catch (error: unknown) {
      // Already connected (or the pair otherwise past interest): the
      // relationship is joined either way; never fail the application.
      gateqLogger.warn({ err: error }, "gateq application interest skipped");
    }
  },
  ensureRelationship: async (command) => {
    const ensured = await gateqNetwork.ensureRelationship({
      actor: command.actor,
      companyId: CompanyIdSchema.parse(command.companyId),
      investorOrganisationId: InvestorOrganisationIdSchema.parse(
        command.investorOrganisationId,
      ),
      source: { type: "GATEQ", id: command.applicationId },
      visibilityScope: command.visibilityScope,
      correlationId: CorrelationIdSchema.parse(`cor_${crypto.randomUUID()}`),
    });
    return { relationshipId: ensured.relationship.id };
  },
});
// F27 backfill: applications whose share 500'd before the fix (none
// linked) join their relationship at start. Bounded, idempotent, never
// fatal; acts only as a founder who still holds an active membership.
void (async () => {
  try {
    const pending = await gateqFounders.unlinked(100);
    let linked = 0;
    for (const row of pending) {
      try {
        if ((await joinGateqRelationship(row)) !== null) linked += 1;
      } catch (error: unknown) {
        gateqLogger.warn(
          { err: error },
          "gateq relationship backfill: one skipped",
        );
      }
    }
    if (pending.length > 0) {
      gateqLogger.info(
        { pending: pending.length, linked },
        "gateq relationship backfill done",
      );
    }
  } catch (error: unknown) {
    gateqLogger.warn({ err: error }, "gateq relationship backfill failed");
  }
})();

// P14: a founder hears a pass or a reply by email, through the same app
// sender as team email, recorded like every app email; outcome logged with
// the recipient's domain only.
const gateqFounderMail =
  teamEmailConfig.brevoApi !== undefined
    ? recordingEmailSender(
        createBrevoApiEmailSender(teamEmailConfig.brevoApi),
        {
          sql: database.sql,
          source: "api.gateq_answer",
          provider: "BREVO_API",
        },
      )
    : teamEmailConfig.smtp === undefined
      ? unavailableAppEmailSender
      : recordingEmailSender(createSmtpAppEmailSender(teamEmailConfig.smtp), {
          sql: database.sql,
          source: "api.gateq_answer",
          provider: "SMTP",
        });
const logGateqEmail = (event: GateqEmailEvent) => {
  const fields = {
    event: "gateq.email",
    kind: event.kind,
    outcome: event.outcome,
    recipientDomain: event.recipientDomain,
    ...(event.error instanceof Error ? { errorName: event.error.name } : {}),
  };
  if (event.outcome === "SENT") teamLogger.info(fields, "gateq email sent");
  else teamLogger.warn(fields, "gateq email not sent");
};
const gateqInboxService = createGateqInbox({
  sql: database.sql,
  transactions: database.transactions,
  gateq,
  synthesisMaxAttempts: gateqSynthesisMaxAttempts(
    process.env["CQ_GATEQ_SYNTHESIS_MAX_ATTEMPTS"],
  ),
  founderMail: gateqFounderMail,
  onEmail: logGateqEmail,
  // An applicant's answer reaches the approving member's own Q address
  // (inbound email). Resolved at call time: the inbound service is
  // composed further down this file.
  replyToFor: (actor) => inboundEmail.currentAddress(actor),
  documents: sharedDocumentsPort({
    sql: database.sql,
    authorizeVersion:
      storage === undefined
        ? undefined
        : (share) =>
            createSharedDocumentDownloads({ sql: database.sql, storage })
              .authorizeSharedVersion({ ...share, disposition: "ATTACHMENT" })
              .then((link) => (link === null ? null : { url: link.url })),
  }),
});
const slates = createSlateReadPipeline({
  unicornPotential: unicornDiscover,
  sql: database.sql,
  disclosure,
  // discover-feed-eligibility.v1, re-checked at read: a pitch that stopped
  // being playable after the slate was built leaves a gap.
  playablePitches: playablePitchPortFrom({
    findDiscoverablePitches: (ids) =>
      discoverablePitches.findDiscoverablePitches(ids),
    batchMax: DISCOVERABLE_PITCH_BATCH_MAX,
  }),
  // A passed company with a pitch that became playable after the pass is
  // offered again, labelled (doc 19 §67). Read per request.
  pitchTimes: {
    latestReadyAt: (companyIds) =>
      discoverablePitches.latestReadyAt?.(companyIds) ??
      Promise.resolve(new Map()),
  },
  // After a post-meeting pass, the company comes back only on a material
  // change (doc 19 §67): a new pitch, a new raise, or a changed mandate.
  materialChanges: createMaterialChanges({
    pitchReadyAt: (companyIds) =>
      discoverablePitches.latestReadyAt?.(companyIds) ??
      Promise.resolve(new Map()),
    capitalObjectiveAt: createPostgresCapitalObjectiveTimes({
      sql: database.sql,
    }).latestCreatedAt,
  }),
  // A plan value is configuration, not a gate: if it cannot be read the
  // feed serves the whole slate rather than failing.
  volume: (actor) =>
    recommendationVolume
      .valueOf(billingAccountOf(actor), VALUE_RECOMMENDATION_VOLUME)
      .catch(() => null),
  queue: createPostgresRefreshQueue({ sql: database.sql }),
  // Discover filters (ux/discover-filters). The verification reader and
  // the pitch port are composed further down; they are read per request.
  filterFacts: discoverFilterFacts,
});

/**
 * An investor opening a company from Discover: the network projection of
 * a company another organisation owns, when disclosure says it is
 * network-visible or public to this actor. The same rule Q's company tool
 * applies, so the page and Q's answer cannot disagree about who may see
 * a company.
 */
const isCompanyNetworkVisible = async (
  actor: Parameters<typeof actorPrincipal>[0],
  companyId: Parameters<
    typeof disclosurePorts.companies.findCanonicalCompanyProfile
  >[0],
): Promise<boolean> => {
  const decision = await disclosure.canDisclose({
    principal: actorPrincipal(actor),
    resource: { type: "company", id: companyId },
    requestedAccess: "view",
  });
  return (
    decision.outcome === "ALLOW" &&
    (decision.reasonCode === "NETWORK_VISIBLE" ||
      decision.reasonCode === "PUBLIC_EXTERNAL")
  );
};
const companyNetworkView = {
  findNetworkVisible: async (
    actor: Parameters<typeof actorPrincipal>[0],
    companyId: Parameters<
      typeof disclosurePorts.companies.findCanonicalCompanyProfile
    >[0],
  ) =>
    (await isCompanyNetworkVisible(actor, companyId))
      ? disclosurePorts.companies.findCanonicalCompanyProfile(companyId)
      : null,
};

/**
 * What an investor did with a recommendation (CQ-REC-008).
 *
 * It borrows the read pipeline's own eligibility ports and slate
 * repository, deliberately: the check that decides whether a company may
 * still be acted on is the same REC-001 evaluation the feed runs on every
 * page, and a second copy of that rule would be a second answer to the
 * same question.
 */
const interactions = createInteractionSignalService({
  ports: slates.eligibilityPorts,
  eligibility: slates.eligibility,
  slates: slates.slates,
  repository: createPostgresInteractionRepository({ sql: database.sql }),
});

/**
 * Explore (E1-E5, ADR 0055): every network pitch this viewer may see,
 * lightly personalised. The pool is the founders' network videos, each
 * company through the network preview's disclosure rule; sectors through
 * the company-sectors port only for companies already allowed. Signals are
 * declared or explicit: the Discover slate (mandate fit), saves, and for a
 * founder their own company's sectors. Views are never read.
 */
const exploreCompanyQuery = createPostgresCompanyQueryPort({
  sql: database.sql,
});
const explore = createExploreService({
  findNetworkPitches: createPostgresNetworkPitchQueryPort({ sql: database.sql })
    .findNetworkPitches,
  company: async (actor, companyId) => {
    const parsed = CompanyIdSchema.safeParse(companyId);
    if (!parsed.success) return null;
    const company = await companyNetworkView.findNetworkVisible(
      actor,
      parsed.data,
    );
    return company === null
      ? null
      : {
          canonicalName: company.canonicalName,
          shortDescription: company.shortDescription,
          headquartersCountry: company.headquartersCountry,
          currentStageCode: company.currentStageCode,
          companyStatus: company.companyStatus,
        };
  },
  sectors: async (_actor, companyIds) =>
    companySectors.sectors === undefined
      ? new Map<string, readonly string[]>()
      : companySectors.sectors(companyIds),
  signals: async (actor) => {
    const mandate = new Set<string>();
    const adjacent = new Set<string>();
    let cursor: string | null = null;
    for (let page = 0; page < 3; page++) {
      const served: Awaited<
        ReturnType<typeof slates.reader.pageCompanies>
      > | null = await slates.reader
        .pageCompanies({ actor, limit: 20, cursor })
        .catch(() => null);
      if (served === null) break;
      for (const item of served.items) {
        mandate.add(item.companyId);
        if (!item.reasonCodes.includes("STAGE_ALIGNED")) {
          adjacent.add(item.companyId);
        }
      }
      cursor = served.nextCursor;
      if (cursor === null) break;
    }
    const saved = await interactions
      .savedCompanyIds({ actor, limit: 100 })
      .catch(() => [] as readonly string[]);
    // A founder's own company, for peers: only their own organisation's.
    const own =
      actor.organisationId === undefined
        ? []
        : (
            await exploreCompanyQuery
              .searchCompanies({
                viewer: {
                  tenantId: actor.tenantId,
                  organisationId: actor.organisationId,
                },
                limit: 5,
              })
              .catch(() => ({ items: [] }))
          ).items
            .filter((item) => item.ownedByViewer)
            .map((item) => item.id);
    const ownSectors =
      own.length === 0 || companySectors.sectors === undefined
        ? new Map<string, readonly string[]>()
        : await companySectors
            .sectors(own)
            .catch(() => new Map<string, readonly string[]>());
    return {
      mandateCompanyIds: mandate,
      adjacentCompanyIds: adjacent,
      savedCompanyIds: new Set(saved),
      ownSectorNodeIds: new Set([...ownSectors.values()].flat()),
    };
  },
});

/**
 * Express Interest (CQ-NET-010). Two rules it borrows rather than restates:
 * "which investor organisation is this person acting for" is the feed's
 * own investor subject, and "may they see this company" is the network
 * preview's disclosure rule above. The command itself — capability,
 * idempotency, the one canonical relationship, the history event and the
 * outbox — is the Network context's.
 */
/**
 * PADL #57/#58: Express Interest needs the company marketplace-ready (its
 * required verification done), the same rule as Save, Compare and Discover.
 */
const interestMarketplaceFacts = createPostgresCompanyMarketplaceQueryPort({
  sql: database.sql,
});
const marketplaceReadyCheck = async (companyId: string): Promise<boolean> => {
  const [facts] = await interestMarketplaceFacts.findCanonicalMarketplaceFacts([
    CompanyIdSchema.parse(companyId),
  ]);
  return (
    facts !== undefined &&
    marketplaceParticipationOf(facts.marketplaceReadinessState) === "ELIGIBLE"
  );
};
const interests = createInterestService({
  sql: database.sql,
  transactions: database.transactions,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  investors: createPostgresInvestorOrganisationQueryPort({ sql: database.sql }),
  outbox,
  audit,
  authorization,
  investorSubject: slates.eligibilityPorts.investorSubject,
  companyVisibility: {
    isVisibleToInvestor: isCompanyNetworkVisible,
    isMarketplaceReady: marketplaceReadyCheck,
  },
});

/**
 * The work board (owner 2026-10-23): the person's own items, the same
 * service Q's board tools call; an item whose Q job is DONE moves to DONE.
 */
const board = createBoardService({
  transactions: database.transactions,
  jobStatus: createBoardJobStatusPort(database.sql),
});

/**
 * CRM import (decision 106): an uploaded pipeline file, read only once its
 * scan is CLEAN, mapped by Q (header synonyms when no model is
 * configured), matched to the canonical counterparts and applied on the
 * person's approval of the exact proposal. Without document storage the
 * routes answer that importing is not available here.
 */
const pipelineImport = createPipelineImportService({
  sql: database.sql,
  transactions: database.transactions,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  investors: createPostgresInvestorOrganisationQueryPort({ sql: database.sql }),
  outbox,
  audit,
  authorization,
  investorSubject: slates.eligibilityPorts.investorSubject,
  companyVisibility: { isVisibleToInvestor: isCompanyNetworkVisible },
  files:
    storage === undefined
      ? undefined
      : createOwnScannedFileReader({
          getDocumentWithVersion: evidence.getDocumentWithVersion,
          storage,
          maxBytes: PIPELINE_IMPORT_MAX_BYTES,
        }),
  mapper:
    gateqModelProviders.length === 0
      ? undefined
      : createPipelineColumnMapper({
          gateway: createModelGateway({
            catalog: createPostgresModelCatalog({ sql: database.sql }),
            registry: createModelProviderRegistry(gateqModelProviders),
            usage: createPostgresModelUsageRepository({ sql: database.sql }),
            health: createProcessLocalProviderHealth(),
            spendCap: gateqSpendCap,
            syntheticSubject: gatewaySyntheticSubject,
            syntheticDemo: createSyntheticDemoRoutingAllowance({
              operatorEnabled: gateqProviderSecrets.syntheticDemoRouting,
              environment: config.runtime.deploymentEnvironment,
              databaseUrl: databaseConfig.secrets.url,
            }),
            logger: teamLogger,
          }),
          logger: teamLogger,
        }),
  tasks: boardPipelineTasks(board),
});

/**
 * Commitments (spec 6.6.14-6.6.15): stated by one side, confirmed by the
 * other, each relationship counted once; history through Network's own
 * appender.
 */
const commitments = createCommitmentService({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  appender: createRelationshipEventAppender({
    registry: createRelationshipEventRegistry(RELATIONSHIP_EVENT_DEFINITIONS),
    repositories: {
      relationships: createPostgresRelationshipRepository(),
      events: createPostgresRelationshipEventRepository(),
    },
  }),
  newCorrelationId: () => CorrelationIdSchema.parse(createCorrelationId()),
  // 2026-10-04: each step is announced, so the other side is told.
  outbox,
});
/** Capital rounds (2026-10-04): under the raise's own capabilities. */
const capitalRounds = createCapitalRoundService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  companies: createPostgresCompanyQueryPort({ sql: database.sql }),
  audit,
  // P8: a round with RECEIVED money is final-closed, never cancelled; the
  // received money is Network's to say, through its own ledger.
  moneyReceivedInRound: async ({ actor, companyId, roundId }) =>
    (await commitments.ledger({ actor, side: "COMPANY", companyId })).sums.some(
      (sum) => sum.roundId === roundId && sum.received !== "0",
    ),
});
/**
 * Post-meeting outcomes (2026-10-02): the investor's Pass, Pause and Resume
 * and a confirmed meeting outcome, through Network's own appender and
 * outbox. A pass records the mandate it was made under (doc 19 §67).
 */
const outcomes = createRelationshipOutcomeService({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  appender: createRelationshipEventAppender({
    registry: createRelationshipEventRegistry(RELATIONSHIP_EVENT_DEFINITIONS),
    repositories: {
      relationships: createPostgresRelationshipRepository(),
      events: createPostgresRelationshipEventRepository(),
    },
  }),
  outbox,
  activeMandate: async (actor, investorOrganisationId) => {
    const found = await slates.eligibilityPorts.mandates.activeMandate({
      tenantId: actor.tenantId,
      investorOrganisationId,
      mandateId: null,
    });
    return found.kind === "FOUND"
      ? { mandateId: found.mandate.mandateId, version: found.mandate.version }
      : null;
  },
  newCorrelationId: () => CorrelationIdSchema.parse(createCorrelationId()),
});
// ANALYTICS block (Q Workspace §8): engagement ingest and viewing privacy.
const engagementRepository = createPostgresEngagementRepository(database.sql);
const engagement = {
  engagement: createEngagementService({ repository: engagementRepository }),
  companyEngagement: createPostgresCompanyEngagementReader(database.sql),
  myEngagement: createPostgresMyEngagementReader(
    database.sql,
    engagementRepository,
  ),
  // Who viewed an investor: a view counts only when the founder's own
  // authorised investor read (ADR 0023) says they may see the investor.
  investorViews: createInvestorViews({
    sql: database.sql,
    mayViewInvestor: async (actor, investorOrganisationId) =>
      (await discovery.findInvestor(actor, investorOrganisationId)) !== null,
  }),
};
// end ANALYTICS block
// ADMIN block (spec §5): a person's own results. The raise is the same
// view Capital shows: the current objective's target and the commitments
// both sides stated or confirmed, authorised by the company's own listing.
const results = createResultsReader({
  sql: database.sql,
  raise: async (actor, companyId) => {
    let target: { amount: string; currencyCode: string } | null = null;
    try {
      const objective = await capital.getCurrentCapitalObjective({
        actor,
        companyId: CompanyIdSchema.parse(companyId),
      });
      target = {
        amount: objective.target.amount,
        currencyCode: objective.target.currency,
      };
    } catch (error: unknown) {
      if (!(error instanceof CapitalObjectiveNotFoundError)) throw error;
    }
    const view = await commitments.fundraising({ actor, companyId, target });
    return {
      target: view.target,
      totals: view.totals,
      remaining: view.remaining,
      pipeline: view.pipeline,
      investors: view.investors.map((investor) => ({
        investorName: investor.investorName,
        amount: investor.amount,
        currencyCode: investor.currencyCode,
        bucket: investor.bucket,
      })),
    };
  },
});
// end ADMIN block

/**
 * Founder Connection Requests (ADR 0023). The founder's company is their
 * active organisation's one canonical company; the investor is the one
 * discovery would show this founder (network-visible, admitted by
 * disclosure), with the preference the investor declared; QUALIFIED is the
 * investor's own ACTIVE mandate's hard rules over the company's facts.
 */
const companyQuery = createPostgresCompanyQueryPort({ sql: database.sql });
const investorQuery = createPostgresInvestorOrganisationQueryPort({
  sql: database.sql,
});
const connections = createConnectionService({
  sql: database.sql,
  transactions: database.transactions,
  companies: companyQuery,
  investors: investorQuery,
  outbox,
  audit,
  authorization,
  investorSubject: slates.eligibilityPorts.investorSubject,
  companyVisibility: { isVisibleToInvestor: isCompanyNetworkVisible },
  founderSubject: {
    companyFor: async (actor) => {
      if (actor.organisationId === undefined) return null;
      const company = await companyQuery.findOrganisationCompany?.(
        actor.tenantId,
        actor.organisationId,
      );
      return company == null ? null : { companyId: company.id };
    },
  },
  investorReach: {
    visibleInvestor: async (actor, investorOrganisationId) => {
      const investor = await discovery.findInvestor(
        actor,
        investorOrganisationId,
      );
      if (investor === null) return null;
      const preference = investor.inboundPreference;
      return {
        inboundPreference:
          preference === "OPEN" ||
          preference === "QUALIFIED" ||
          preference === "CLOSED"
            ? preference
            : null,
      };
    },
    companyQualifies: async (companyId, investorOrganisationId) => {
      const parsed = InvestorOrganisationIdSchema.safeParse(
        investorOrganisationId,
      );
      if (!parsed.success) return false;
      const investor = await investorQuery.findCanonicalInvestorOrganisation(
        parsed.data,
      );
      if (investor === null) return false;
      return slates.eligibility.qualifiesForInvestor({
        tenantId: investor.tenantId,
        investorOrganisationId,
        companyId,
      });
    },
  },
});
// GateQ applications reach the investor's pipeline as company interest.
gateqInterest.express = async (input) => {
  await connections.requestConnection({
    actor: input.actor,
    investorOrganisationId: input.investorOrganisationId,
    idempotencyKey: `gateq-application:${input.applicationId}`,
    correlationId: CorrelationIdSchema.parse(`cor_${crypto.randomUUID()}`),
    gateqApplicationId: input.applicationId,
  });
};

// Pitch media. Composed after discovery because a viewer's right to play
// a pitch (CQ-MEDIA-011) is the same REC-001 evaluation the feed runs on
// every page and the interaction service runs on every save: the actor's
// own investor organisation, its ACTIVE mandate, and the company eligible
// for it now. The company's tenant comes from the marketplace facts, never
// from the request. Media itself decides nothing about discoverability.
const marketplaceFacts = createPostgresCompanyMarketplaceQueryPort({
  sql: database.sql,
});
/**
 * Whether an investor may view a company's pitch (CQ-MEDIA-011): the
 * actor's own investor organisation, its ACTIVE mandate, and the company
 * eligible for it now. Named because ADR 0041 reuses it as-is for the
 * deck an owner opened to investors and for the team.
 */
const resolveViewableCompany = async (
  actor: Parameters<typeof actorPrincipal>[0],
  companyId: string,
) => {
  const investor =
    await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
      actor,
    );
  if (investor === null) return null;
  const mandate = await slates.eligibilityPorts.mandates.activeMandate({
    tenantId: actor.tenantId,
    investorOrganisationId: investor.investorOrganisationId,
    mandateId: null,
  });
  if (mandate.kind !== "FOUND" || mandate.mandate.status !== "ACTIVE") {
    return null;
  }
  const parsedCompanyId = CompanyIdSchema.safeParse(companyId);
  if (!parsedCompanyId.success) return null;
  const evaluation = await slates.eligibility.evaluate({
    actor,
    mode: "INVESTOR_DISCOVER",
    // Viewing material is mandate fit, not "not yet known": a connected or
    // in-diligence investor whose mandate fits keeps the pitch and deck.
    purpose: "VIEW",
    mandateId: mandate.mandate.mandateId,
    companyIds: [parsedCompanyId.data],
  });
  const eligible = evaluation.results.some(
    (result) =>
      result.companyId === parsedCompanyId.data &&
      result.decision === "ELIGIBLE",
  );
  if (!eligible) return null;
  const [facts] = await marketplaceFacts.findCanonicalMarketplaceFacts([
    parsedCompanyId.data,
  ]);
  return facts === undefined
    ? null
    : {
        tenantId: facts.tenantId,
        ownerOrganisationId: facts.organisationId,
      };
};

const media = createMediaService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  owners: createMediaOwnerResolverRegistry([
    createCompanyMediaOwnerResolver(
      createPostgresCompanyQueryPort({ sql: database.sql }),
    ),
  ]),
  outbox,
  audit,
  videoProvider,
  viewers: {
    resolveViewableCompany,
    // A video its owner opened to everyone on Capital Q (ADR 0021): the
    // same disclosure decision the network preview uses, for any signed-in
    // participant, and only while the company is active.
    resolveNetworkCompany: async (actor, companyId) => {
      const parsedCompanyId = CompanyIdSchema.safeParse(companyId);
      if (!parsedCompanyId.success) return null;
      if (!(await isCompanyNetworkVisible(actor, parsedCompanyId.data))) {
        return null;
      }
      const [facts] = await marketplaceFacts.findCanonicalMarketplaceFacts([
        parsedCompanyId.data,
      ]);
      return facts === undefined || facts.companyStatus !== "active"
        ? null
        : {
            tenantId: facts.tenantId,
            ownerOrganisationId: facts.organisationId,
          };
    },
  },
});

const discoverablePitches = createPostgresDiscoverablePitchQueryPort({
  sql: database.sql,
});

// R2: the one company read for the raise. The Discover card and the
// profile both render this, so one reader is told one thing on both.
const companyRaise = createApiCompanyRaiseReader({
  sql: database.sql,
  companies: disclosurePorts.companies,
  capital: disclosurePorts.capital,
  disclosure,
  policies: createPostgresDisclosurePolicyRepository(),
  isInvestor: async (actor) =>
    (await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
      actor,
    )) !== null,
  pitches: () => discoverablePitches,
  pitchCues: async (actor, companyId, mediaAssetId) => {
    const parsed = MediaAssetIdSchema.safeParse(mediaAssetId);
    if (!parsed.success) return null;
    const view = await media.getPitchTranscript({
      actor,
      companyId,
      mediaAssetId: parsed.data,
    });
    return view.status === "AVAILABLE" ? view.cues : null;
  },
  // 2026-11-13: the raise the deck states, from the deck view this reader
  // already gets (investors: confirmed sections only); the same deck the
  // fit reads. Called per request, after start-up.
  deckViews: (actor, companyIds) =>
    profileMaterial.companyDeck.views(actor, companyIds),
});

/**
 * The visibility control centre (CQ-BIZ-003). The same disclosure layer
 * the reads above use, plus its policy manager for shares and revokes;
 * the company's relationships are the Network context's own list for the
 * company's side, so a private discovery is never one of them.
 */
const permissions = createPermissionsService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  outbox,
  audit,
  resolvers: createDisclosureResourceResolverRegistry(
    createDefaultDisclosureResolvers(disclosurePorts),
  ),
  relationshipParties: createRelationshipPartyResolver(disclosurePorts),
});
/**
 * Diligence (2026-10-02): a relationship's minimal gated document area. A
 * share is the disclosure policy above (relationship_shared), revocable; a
 * download is decided by the access service, then signed straight from
 * storage; requests and their answers are Network's, append-only.
 */
// ADR 0042 (founder decision 2026-10-03): with no scanner attached, a
// NOT_SCANNED file may reach the audiences that already have access,
// flagged scanned:false. Off unless CQ_MALWARE_POLICY says so explicitly.
// Only the deck audience and diligence shares take it; chat attachments
// and admin KYB reads stay CLEAN-only.
const serveUnscanned = config.public.serveUnscannedDocuments;
const diligenceDocuments =
  storage === undefined
    ? undefined
    : createSharedDocumentDownloads({
        sql: database.sql,
        storage,
        serveUnscanned,
      });
// Live audit 2026-11-15 D1: a counterpart notice that could not be written
// is one structured warning (the notice's kind, the SQL state and the
// constraint; no names or titles), never swallowed. `event` is the line a
// log search or alert counts.
const noticeLogger = createLogger(apiServiceIdentity(config), {
  level: config.observability.logLevel,
});
const onNoticeFailure: NoticeFailureReporter = (failure) => {
  noticeLogger.warn(
    { event: "counterpart_notice_failed", ...failure },
    "counterpart notice not written",
  );
};
const diligence = createDiligenceService({
  sql: database.sql,
  transactions: database.transactions,
  relationships: interests,
  policies: permissions.policies,
  policyRepository: createPostgresDisclosurePolicyRepository(),
  access: disclosure,
  documents: {
    ownDocument: async (actor, documentId) => {
      const document = await evidence
        .getDocument({ actor, documentId: DocumentIdSchema.parse(documentId) })
        .catch(() => null);
      return document === null
        ? null
        : {
            id: document.id,
            tenantId: document.tenantId,
            companyId: document.companyId,
            title: document.title,
            documentType: document.documentType,
            currentVersionId: document.currentVersionId,
          };
    },
    // Its scan state rides along (ADR 0042): the list says "Not
    // virus-scanned yet" beside a NOT_SCANNED file.
    canonical: (documentId) => diligenceDocumentLookup(documentId),
    // Upload and share in one step: the documents screen's own completion,
    // as the founder (Evidence authorises their own upload session).
    completeUpload: async (command) => {
      const completed = await evidence.completeDocumentUploadSession({
        actor: command.actor,
        uploadSessionId: command.uploadSessionId,
        input: {},
        idempotencyKey: command.idempotencyKey,
        correlationId: command.correlationId,
      });
      return { documentId: completed.document.id };
    },
    signedDownload: async (document, disposition = "ATTACHMENT") => {
      if (
        diligenceDocuments === undefined ||
        document.currentVersionId === null
      ) {
        throw new DocumentNotFoundError();
      }
      const link = await diligenceDocuments.authorizeSharedVersion({
        documentTenantId: document.tenantId,
        documentId: document.id,
        documentVersionId: document.currentVersionId,
        disposition,
      });
      return {
        url: link.url,
        expiresAt: link.expiresAt,
        scanned: link.scanned,
      };
    },
  },
  requests: createPostgresDiligenceRequests(),
  // The questions a request carried, so its state comes from their answers.
  questions: createPostgresDiligenceQuestions(),
  appender: createRelationshipEventAppender({
    registry: createRelationshipEventRegistry(RELATIONSHIP_EVENT_DEFINITIONS),
    repositories: {
      relationships: createPostgresRelationshipRepository(),
      events: createPostgresRelationshipEventRepository(),
    },
  }),
  audit,
  notify: (input) =>
    createCounterpartNotices(database.sql).notify({
      relationshipId: input.relationshipId,
      actingSide: input.actingSide,
      kind: "DILIGENCE",
      title: input.title,
      body: null,
      // A request opens the founder's inbox at it (2026-10-08); a share
      // opens the investor's Diligence tab.
      target: input.actingSide === "INVESTOR" ? "DOCUMENTS" : "DILIGENCE",
      key: input.key,
      priority: input.priority,
    }),
  onNoticeFailure,
  newCorrelationId: () => CorrelationIdSchema.parse(createCorrelationId()),
});
// Overnight A3-A7: the profile's data room, pitch deck and founder pages,
// each through the rule that already governs it (profile-material.ts).
const profileMaterial = createProfileMaterial({
  sql: database.sql,
  transactions: database.transactions,
  storage,
  serveUnscanned,
  authorization,
  policies: permissions.policies,
  access: disclosure,
  audit,
  outbox,
  investorOrganisationFor: (actor) =>
    slates.eligibilityPorts.investorSubject.investorOrganisationFor(actor),
  investorMayFind: async (actor, companyId) =>
    (await resolveViewableCompany(actor, companyId)) !== null,
  // 2026-10-08: a request opens the founder's inbox at that request; an
  // answer opens the investor's view of the company's data room.
  notify: (input) =>
    createCounterpartNotices(database.sql).notify({
      relationshipId: input.relationshipId,
      actingSide: input.actingSide,
      kind: "DILIGENCE",
      title: input.title,
      body: null,
      target: input.actingSide === "INVESTOR" ? "DOCUMENTS" : "COMPANY_PROFILE",
      key: input.key,
      priority: input.priority,
    }),
  notifyRequests: (input) =>
    createCounterpartNotices(database.sql).notify({
      relationshipId: input.relationshipId,
      actingSide: input.actingSide,
      kind: "DILIGENCE",
      title: input.title,
      body: null,
      target:
        input.target === "REQUESTS"
          ? "DOCUMENTS"
          : input.target === "DILIGENCE"
            ? "DILIGENCE"
            : "COMPANY_PROFILE",
      key: input.key,
      priority: input.priority,
    }),
  onNoticeFailure,
  answers: createInvestorAnswers({
    sql: database.sql,
    transactions: database.transactions,
    evidence,
  }),
});
// Q.03/Q.04/Q.01: the founder's own readiness, action plan and Q's
// follow-up questions. Founder-private (Context Firewall): the company is
// the actor's own, from the server-resolved context; every input is read
// through its own service as the founder, and nothing investor-facing
// reads the result.
const readiness = createReadinessService({
  store: createPostgresReadinessStore({ sql: database.sql }),
  ownCompanyId: async (actor) => {
    if (actor.organisationId === undefined) return null;
    const company = await companyQuery.findOrganisationCompany?.(
      actor.tenantId,
      actor.organisationId,
    );
    return company == null ? null : company.id;
  },
  deck: readinessDeckFrom(profileMaterial.companyDeck),
  dataRoom: readinessDataRoomFrom(profileMaterial.dataRoom),
  raise: readinessRaiseFrom(async (actor, companyId) => {
    try {
      return await capital.getCurrentCapitalObjective({
        actor,
        companyId: CompanyIdSchema.parse(companyId),
      });
    } catch (error: unknown) {
      if (error instanceof CapitalObjectiveNotFoundError) return null;
      throw error;
    }
  }),
  followUps: readinessFollowUps(onboarding.runtime),
});
const visibility = createVisibilityCentre({
  access: permissions.access,
  inspect: permissions.inspectResourceDisclosure,
  policies: permissions.policies,
  authorization,
  companies: disclosurePorts.companies,
  capital: disclosurePorts.capital,
  relationshipParties: createRelationshipPartyResolver(disclosurePorts),
  relationshipsOf: async (actor, companyId) =>
    (await interests.listRelationshipsForCompany({ actor, companyId })).map(
      (listing) => ({
        relationshipId: listing.relationship.id,
        investorOrganisationId: listing.relationship.investorOrganisationId,
        name: listing.counterpartName,
      }),
    ),
});
// Handles and the Q Card (BIZ-004). The public-identity context holds no
// profile data: a card's facts are read through each owning context's
// permission-neutral port and projected through the card's allowlist.
const companyFacts = createPostgresCompanyQueryPort({ sql: database.sql });
const investorFacts = createPostgresInvestorProfileQueryPort({
  sql: database.sql,
});
const cardVerification = createPublicVerificationReader({
  sql: database.sql,
});
// The card's richer sections (Q Story S6): each owning context's server-
// side read, composed here. The card's owner decides whether each section
// shows and to whom; the directory and the projection decide per row.
const cardClaims = createPostgresClaimQueryPort({ sql: database.sql });
const cardObjectives = createPostgresCapitalObjectiveRepository();
const cardInvestability = createPostgresInvestabilityStore({
  sql: database.sql,
});
const cardPipeline = createPostgresCompanyPipelineCounts({ sql: database.sql });
const cardDataRoom = createPostgresDataRoom();
const cardInvestorTeam = createPostgresInvestorTeamRead({ sql: database.sql });
const cardTeam = createPostgresCompanyCardTeamRead({ sql: database.sql });

// A person's own Q Card (owner 2026-10-22): their basics, where they work
// now (a company first, else an investor organisation), and Capital Q's
// claims about this very person.
const personCards = createPostgresPersonCardRead({ sql: database.sql });
const companyAffiliations = createPostgresCompanyAffiliationRead({
  sql: database.sql,
});
const investorAffiliations = createPostgresInvestorAffiliationRead({
  sql: database.sql,
});

const cardSubjects = createSubjectDirectory({
  findPerson: async (userId) => {
    const id = UserIdSchema.safeParse(userId);
    if (!id.success) return null;
    const [person, company, investor] = await Promise.all([
      personCards.read(id.data),
      companyAffiliations.currentForUser(id.data),
      investorAffiliations.currentForUser(id.data),
    ]);
    if (person === null) return null;
    return {
      ...person,
      affiliation:
        company !== null
          ? { subjectType: "COMPANY" as const, ...company }
          : investor !== null
            ? { subjectType: "INVESTOR_ORGANISATION" as const, ...investor }
            : null,
    };
  },
  // The affiliation's own card, through the same projection `/@handle`
  // uses; bound late because the card service is composed below.
  affiliationCard: (input) => publicIdentity.cardForSubject(input),
  personVerification: async (subject) => {
    const standings = await cardVerification.personStandings({
      tenantId: TenantIdSchema.parse(subject.tenantId),
      organisationId: OrganisationIdSchema.parse(subject.organisationId),
      userId: subject.userId,
    });
    return {
      organisation: standings.organisation.verified,
      founderIdentity: standings.founderIdentity.verified,
      demoAttested: {
        organisation: standings.organisation.syntheticDemo,
        founderIdentity: standings.founderIdentity.syntheticDemo,
      },
    };
  },
  findCompanySections: async ({ tenantId, companyId }) => {
    const tenant = TenantIdSchema.parse(tenantId);
    const [claims, objective, iq, pipeline, team, documents, folders] =
      await Promise.all([
        cardClaims
          .listCurrentClaims(
            tenant,
            { subjectType: "COMPANY", subjectId: companyId },
            {},
          )
          // Nothing narrower than network_visible is ever handed on.
          .then((rows) =>
            rows.filter(
              (claim) =>
                claim.visibilityScope === "network_visible" ||
                claim.visibilityScope === "public_external",
            ),
          ),
        cardObjectives.findActive(
          database.sql,
          tenant,
          CompanyIdSchema.parse(companyId),
        ),
        cardInvestability
          .current([companyId], INVESTABILITY_METHOD_VERSION)
          .then((views) => views.get(companyId) ?? null),
        cardPipeline.byState(companyId),
        cardTeam.current({ tenantId, companyId }),
        cardDataRoom.documentsOf(database.sql, companyId),
        cardDataRoom.folders(database.sql),
      ]);
    const folderLabel = new Map(folders.map((f) => [f.code, f.label]));
    return {
      claims: claims.map((claim) => ({
        claimKey: claim.claimKey,
        statement: claim.statement,
        structuredValue: claim.structuredValue,
        validFrom: claim.validFrom,
        validTo: claim.validTo,
        truthClass: claim.truthClass,
        evidenceStatus: claim.evidenceStatus,
        visibilityScope: claim.visibilityScope,
      })),
      raise:
        objective === null
          ? null
          : {
              stageCode: objective.targetStage,
              instrumentCode: objective.instrumentCode,
              target: objective.target,
              useOfFunds: objective.useOfFundsSummary,
              targetCloseDate: objective.targetCloseDate,
            },
      investability:
        iq === null
          ? null
          : {
              status: iq.status,
              band:
                iq.band === null ? null : INVESTABILITY_BAND_LABELS[iq.band],
              confidence:
                iq.confidence === null
                  ? null
                  : SCORE_CONFIDENCE_LABELS[iq.confidence],
              strengths: iq.up.map((factor) => factor.label),
              areasScored: iq.coverage.areasScored,
              areasTotal: iq.coverage.areasTotal,
              method: investabilityMethodLabel(iq.methodVersion),
              assessedAt: iq.assessedAt,
            },
      pipeline,
      // Each member's own profile photo follows their name (named-images
      // rule); the team section reaches members only. Bound late: the image
      // service is composed below. A failed signature shows initials.
      team: await Promise.all(
        team.map(async (member) => ({
          name: member.name,
          role: member.role,
          photoUrl:
            member.userId === null
              ? null
              : await profileImages
                  .cardImageUrls({
                    subjectType: "PERSON",
                    subjectId: member.userId,
                  })
                  .then((images) => images.photo)
                  .catch(() => null),
        })),
      ),
      documents: documents.map((doc) => ({
        title: doc.title,
        category: folderLabel.get(doc.folderCode) ?? null,
        level: doc.level,
      })),
    };
  },
  findInvestorTeam: (subject) => cardInvestorTeam.current(subject),
  // Founder design 2026-09-28: the active mandate's shareable facts, off
  // on every card until its owner turns one on.
  findInvestorMandateFacts: createInvestorCardFacts({
    mandates: createPostgresInvestorMandateQueryPort({ sql: database.sql }),
    tenantOf: async (investorOrganisationId) =>
      (await investorFacts.findCanonicalInvestorProfile(investorOrganisationId))
        ?.tenantId ?? null,
  }),
  findCompany: async (companyId) => {
    const id = CompanyIdSchema.safeParse(companyId);
    return id.success
      ? companyFacts.findCanonicalCompanyProfile(id.data)
      : null;
  },
  // Owner 2026-11-19: the firm's own named portfolio, off on every card
  // until its owner turns it on.
  findInvestorPortfolio: createPostgresInvestorPortfolioCardRead({
    sql: database.sql,
  }),
  findInvestor: (investorOrganisationId) =>
    investorFacts.findCanonicalInvestorProfile(investorOrganisationId),
  companyVerification: async (subject) => {
    const standings = await cardVerification.companyStandings({
      tenantId: TenantIdSchema.parse(subject.tenantId),
      organisationId: OrganisationIdSchema.parse(subject.organisationId),
    });
    return {
      organisation: standings.organisation.verified,
      founderIdentity: standings.founderIdentity.verified,
      demoAttested: {
        organisation: standings.organisation.syntheticDemo,
        founderIdentity: standings.founderIdentity.syntheticDemo,
      },
    };
  },
});

// Profile photos and covers (founder directive 2026-09-28): the same
// private-storage adapter as documents, pointed at the image bucket; the
// browser uploads straight to storage and this process only re-encodes.
const profileImages = createProfileImageService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  audit,
  subjects: cardSubjects,
  repository: createPostgresProfileImageRepository(),
  storage,
  processor: storage === undefined ? undefined : createSharpImageProcessor(),
});

// Artifacts live: one finder for the process, so its per-site memory is shared.
const companySiteLogo = createSiteLogoFinder();

// The pictures of who a list names (founder decision 2026-10-04): a photo
// or logo has its name's scope, so a route that names someone signs their
// picture with the name, one batch per response.
const namedPhotos = createNamedImageReader({
  sql: database.sql,
  store: createPostgresNamedImageStore(),
  storage,
});

const publicIdentity = createPublicIdentityService({
  sql: database.sql,
  transactions: database.transactions,
  authorization,
  audit,
  repository: createPostgresPublicIdentityRepository(),
  subjects: cardSubjects,
  cardImages: (subject) => profileImages.cardImageUrls(subject),
});

// A person's own Gmail (BIZ-007): connect, disconnect, reply push. The
// same composition q-api (which sends) and workers (which poll) use.
const googleWorkspace = loadGoogleWorkspaceConfig(process.env);
const integrations = composeGoogleIntegrations({
  sql: database.sql,
  transactions: database.transactions,
  oauth: googleWorkspace.oauth,
  tokenEncryptionKey: googleWorkspace.tokenEncryptionKey,
  pushTopic: googleWorkspace.push?.topic,
});

// Inbound email (Postmark): each person's Q address, and the webhook that
// stores what arrives with its notice and outbox event in one transaction.
// Off, and saying so, unless both names are set.
const inboundEmailConfig = loadInboundEmailConfig(process.env);
const inboundEmail = createInboundEmailService({
  sql: database.sql,
  transactions: database.transactions,
  baseAddress: inboundEmailConfig.inbound?.address,
  outbox,
});

// Relationship chat (R34): parties through Network as the caller, shared
// documents through Evidence as the caller (their own, scanned clean).
const chat = composeChat({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  ownDocument: async (actor, documentId) => {
    const parsed = DocumentIdSchema.safeParse(documentId);
    if (!parsed.success) return null;
    const { document, currentVersion } = await evidence.getDocumentWithVersion({
      actor,
      documentId: parsed.data,
    });
    return currentVersion === null
      ? null
      : {
          versionId: currentVersion.id,
          title: document.title,
          mimeType: currentVersion.mimeType,
          sizeBytes: currentVersion.sizeBytes,
          malwareScanStatus: currentVersion.malwareScanStatus,
        };
  },
  // Opening a shared file: a one-minute signed read of the exact version,
  // straight from private storage. No storage credential, no downloads.
  downloads:
    storage === undefined
      ? undefined
      : createSharedDocumentDownloads({
          sql: database.sql,
          storage,
          // DECISIONS 83: a shared chat file opens without a scan hold
          // (never a BLOCKED one; the download port refuses those).
          serveUnscanned: true,
        }).authorizeSharedVersion,
  newCorrelationId: createCorrelationId,
  // QA run 8a1d57b9: each new message is announced (the other side is
  // told; a standing instruction wakes).
  outbox,
});

// Chat safety (R34; doc 10): block, unblock and report, each audited in
// its own transaction.
const chatSafety = composeChatSafety({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  audit: createChatSafetyAudit(audit),
});

// Meetings, reminders and notifications (BIZ-008): the person's own
// calendar through the integrations context. Reminder email is the
// workers' job; the API sends none.
const schedule = composeSchedule({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  calendars: (userId) => integrations.calendarOf(userId),
  calendarState: (userId) => integrations.calendarState(userId),
  email: unavailableAppEmailSender,
  // S1: Capital Q's account on the invite, so its signed-in bot is let in.
  qAttendee: meetingBotAttendeeFrom(process.env.CQ_MEETING_BOT_INVITE_EMAIL),
});

/**
 * Deal close (2026-10-08): terms, signature and close on the ONE
 * relationship, and the reports at every stage, through Network's own
 * appender, audit and outbox. Names come from the canonical query ports;
 * meetings from the schedule service, as the asking person sees them.
 */
const companyNames = createPostgresCompanyQueryPort({ sql: database.sql });
const investorNames = createPostgresInvestorOrganisationQueryPort({
  sql: database.sql,
});
const deal = createDealCloseService({
  sql: database.sql,
  transactions: database.transactions,
  interests,
  appender: createRelationshipEventAppender({
    registry: createRelationshipEventRegistry(RELATIONSHIP_EVENT_DEFINITIONS),
    repositories: {
      relationships: createPostgresRelationshipRepository(),
      events: createPostgresRelationshipEventRepository(),
    },
  }),
  outbox,
  audit,
  outcomes,
  // O3 (live audit 2026-11-15): a revoked share is no longer shared.
  stillShared: (executor, relationshipId) =>
    stillSharedDocumentIds(
      createPostgresDisclosurePolicyRepository(),
      executor,
      relationshipId,
    ),
  names: async ({ companyId, investorOrganisationId }) => ({
    company:
      (
        await companyNames.findCanonicalCompany(
          CompanyIdSchema.parse(companyId),
        )
      )?.canonicalName ?? null,
    investor:
      (
        await investorNames.findCanonicalInvestorOrganisation(
          InvestorOrganisationIdSchema.parse(investorOrganisationId),
        )
      )?.displayName ?? null,
  }),
  meetings: async (actor, relationshipId) =>
    ((await schedule.listMeetings(actor, relationshipId)) ?? [])
      .filter(
        (meeting) =>
          meeting.status !== "CANCELLED" &&
          Date.parse(meeting.startsAt) <= Date.now(),
      )
      .map((meeting) => ({
        heldAt: meeting.startsAt,
        title: meeting.purpose,
        summary: null,
      })),
  newCorrelationId: () => CorrelationIdSchema.parse(createCorrelationId()),
});

// BILLING block (ADR 0034): plans and usage, the fee ledger, and Stripe
// when (and only when) the founder has configured both secrets.
const entitlements = createEntitlementService({ sql: database.sql });
const billingAccounts = createBillingAccounts({
  sql: database.sql,
  transactions: database.transactions,
  entitlements,
});
const stripeConfig = stripeConfigFromEnv(process.env);
const billingProvider =
  stripeConfig === null ? undefined : createStripeBillingProvider(stripeConfig);
const gatewayCounts = async (organisationId: string | undefined) => ({
  [FEATURE_GATEWAYS]:
    organisationId === undefined
      ? 0
      : ((await gateqGateways.countActiveForOrganisation?.(organisationId)) ??
        0),
});
const ORGANISATION_ADMIN = CapabilitySchema.parse("organisation.admin");
// end BILLING block

// What Q remembers (ADR 0012): the person's own correction goes through
// the memory service's Write Gate, over the same q_knowledge.memory_items
// the Q API reads; recall and learning stay in the Q API.
const memoryCorrection = createMemoryCorrection(
  createMemoryService({
    sql: database.sql,
    transactions: database.transactions,
    repository: createPostgresMemoryRepository(),
  }),
);

// B12: interview options from the application's own gateway version, and
// the gateway organisation's plan for paid video interviews.
const gateqInterviewPorts = createGateqInterviewPorts({
  gateways: gateqGateways,
  versions: gateqVersions,
  entitlements,
});
const gateqVideoInterview =
  gateqApply === undefined
    ? undefined
    : composeGateqVideo(gateqApply, gateqInterviewPorts);
const gateqVoiceInterview =
  gateqApply === undefined
    ? undefined
    : composeGateqVoice(gateqApply, gateqInterviewPorts);

const { app, logger } = createApp(config, security, {
  // RECOVERY F4 (A-04): readiness answers 503 when the database is down.
  healthProbes: readinessProbes(database),
  memoryCorrection,
  organisations,
  companies,
  investors,
  discovery: {
    discovery,
    slates: slates.reader,
    interactions,
    // QO-42: the reader's own company as GateQ qualifies it, beside what
    // each investor publishes on their card (never their mandate).
    founderFacts: async (actor) => {
      if (actor.organisationId === undefined) return null;
      const company = await companyQuery.findOrganisationCompany?.(
        actor.tenantId,
        actor.organisationId,
      );
      if (company == null) return null;
      const projection = await gateqCompanyProjection.projectionFor({
        tenantId: actor.tenantId,
        companyId: company.id,
      });
      return projection === null
        ? null
        : {
            stageCode: projection.currentStageCode,
            headquartersCountry: projection.headquartersCountry,
            classifications: projection.classifications,
          };
    },
    // The feed's one batched pitch read per page (CQ-MEDIA-012), through
    // the Media context's port: discovery never touches media tables.
    pitches: discoverablePitches,
    // Discover v2: each card's sector and, only where disclosure lets this
    // reader view it, the raise (the same reads the profile and the raise
    // filter use). A raise is the founder's statement and says so; there
    // is no traction figure because nothing declared and network-visible
    // carries one, and unknown stays unknown.
    feedSummaries: async (actor, companyIds) => {
      const [raises, sectors, views] = await Promise.all([
        discoverFilterFacts.disclosedRaises === undefined
          ? new Map<string, { amount: string; currency: string }>()
          : discoverFilterFacts.disclosedRaises({ actor, companyIds }),
        companySectors.sectors === undefined
          ? new Map<string, readonly string[]>()
          : companySectors.sectors(companyIds),
        // R2: what the card says, from the same read the profile uses.
        companyRaise.raisesFor(actor, companyIds),
      ]);
      return new Map(
        companyIds.map((companyId) => {
          const raise = raises.get(companyId);
          return [
            companyId,
            {
              sectorNodeIds: [...(sectors.get(companyId) ?? [])].slice(0, 8),
              raise:
                raise === undefined
                  ? null
                  : {
                      money: { amount: raise.amount, currency: raise.currency },
                      truthClass: "USER_CLAIM" as const,
                      evidenceStatus: "SELF_REPORTED" as const,
                    },
              raiseView: views.get(companyId) ?? NO_RAISE_VIEW,
            },
          ] as const;
        }),
      );
    },
    // Founders' network videos (ADR 0021): the media read, then the same
    // disclosure-checked company read the network preview uses.
    networkPitches: createPostgresNetworkPitchQueryPort({ sql: database.sql }),
    explore,
    // A company without a pitch stays findable by name (owner direction
    // 2026-10-15): the company search over discoverable companies, each
    // through the same network-visibility rule as the pitch pool.
    exploreCompanies: async (actor, text) => {
      const page = await exploreCompanyQuery.searchCompanies({
        viewer: {
          tenantId: actor.tenantId,
          organisationId: actor.organisationId,
        },
        text,
        limit: 30,
      });
      const visible = await Promise.all(
        page.items.map(async (item) =>
          item.ownedByViewer || (await isCompanyNetworkVisible(actor, item.id))
            ? [item]
            : [],
        ),
      );
      return visible.flat().map((item) => ({
        companyId: item.id,
        canonicalName: item.canonicalName,
        shortDescription: item.shortDescription,
        headquartersCountry: item.headquartersCountry,
        currentStageCode: item.currentStageCode,
      }));
    },
    // ADR 0023: an investor's own photo and cover on founder-facing reads,
    // asked only for investors discovery already returned to the reader.
    investorImages: (investorOrganisationId) =>
      profileImages.cardImageUrls({
        subjectType: "INVESTOR_ORGANISATION",
        subjectId: investorOrganisationId,
      }),
    // "Your companies" (founder decision 2026-10-05): only the companies
    // the investor's organisation has established a connection with (the
    // Network context's list for their side). Interest, saves and passes
    // are not connections. Identities only; the route re-checks disclosure.
    yourCompanies: async (actor) =>
      connectedCompanies(
        await interests.listRelationshipsForInvestor({ actor }).catch(() => []),
      ),
    // The row lists only what the player will sign: the media service's
    // own playback rule, as a yes or no (live 2026-10-02).
    mayPlay: async (actor, companyId, mediaAssetId) => {
      const parsed = MediaAssetIdSchema.safeParse(mediaAssetId);
      return parsed.success
        ? media.mayPlayPitch({ actor, companyId, mediaAssetId: parsed.data })
        : false;
    },
    networkCompany: async (actor, companyId) => {
      const parsed = CompanyIdSchema.safeParse(companyId);
      if (!parsed.success) return null;
      const company = await companyNetworkView.findNetworkVisible(
        actor,
        parsed.data,
      );
      return company === null
        ? null
        : {
            canonicalName: company.canonicalName,
            shortDescription: company.shortDescription,
            headquartersCountry: company.headquartersCountry,
            currentStageCode: company.currentStageCode,
            companyStatus: company.companyStatus,
          };
    },
  },
  // The same port answers the founder's own view and network preview, so
  // "what investors will see" is what the feed shows.
  companyPitches: discoverablePitches,
  companyNetworkView,
  // A company's profile from Discover (founder request 2026-10-02): each
  // part through the rule that already governs it (http/company-profile).
  companyProfile: {
    viewerIsInvestor: async (actor) =>
      (await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
        actor,
      )) !== null,
    mayPlay: async (actor, companyId, mediaAssetId) => {
      const parsed = MediaAssetIdSchema.safeParse(mediaAssetId);
      return parsed.success
        ? media.mayPlayPitch({ actor, companyId, mediaAssetId: parsed.data })
        : false;
    },
    // The route already decided this reader may see the company, and so
    // its name: the logo has the name's scope (founder decision
    // 2026-10-04), with or without a Q Card.
    photo: async (company) => {
      const subject = {
        subjectType: "COMPANY",
        subjectId: company.id,
      } as const;
      return (
        (await namedPhotos.photos([subject])).get(namedImageKey(subject)) ??
        null
      );
    },
    // Artifacts live: the logo on the company's own website, read through
    // the vetted public-web client and remembered per site.
    siteLogo: companySiteLogo,
    // The header's logo (the name's scope) and cover (the card's own
    // `cover` scope for a signed-in participant).
    images: async (company) => {
      const subject = {
        subjectType: "COMPANY",
        subjectId: company.id,
      } as const;
      return (
        (await namedPhotos.images([subject], "PARTICIPANT")).get(
          namedImageKey(subject),
        ) ?? { photo: null, cover: null }
      );
    },
    // 2026-10-08: what the pitches say, read from each transcript under
    // the same playback rule as the player (the transcript is part of the
    // pitch), and the raise's sharing for the disclosure precedence.
    pitchCues: async (actor, companyId, mediaAssetId) => {
      const parsed = MediaAssetIdSchema.safeParse(mediaAssetId);
      if (!parsed.success) return null;
      const view = await media.getPitchTranscript({
        actor,
        companyId,
        mediaAssetId: parsed.data,
      });
      return view.status === "AVAILABLE" ? view.cues : null;
    },
    // Lane ov 2026-10-16: Q's stored section reading of a pitch, only for
    // a pitch this actor may play (the player's own rule, asked here); the
    // newest reading of the pitch, never a model call on a page view.
    pitchSections: async (actor, companyId, mediaAssetId) => {
      const parsed = MediaAssetIdSchema.safeParse(mediaAssetId);
      if (!parsed.success) return null;
      if (
        !(await media.mayPlayPitch({
          actor,
          companyId,
          mediaAssetId: parsed.data,
        }))
      ) {
        return null;
      }
      return storedPitchSections(database.sql, parsed.data);
    },
    // Owner 2026-11-07: the founder's F9 answers, for the sections neither
    // the deck nor a pitch covers. The route asks only for the owner and
    // an investor the pitch rule admits; this reads the F9 steps alone.
    founderSections: async (company) =>
      founderSectionsFor(
        await storedFounderSections(database.sql, {
          tenantId: company.tenantId,
          id: company.id,
        }),
      ),
    raiseSharing: createRaiseSharing({
      sql: database.sql,
      companies: disclosurePorts.companies,
      capital: disclosurePorts.capital,
      policies: createPostgresDisclosurePolicyRepository(),
    }),
    // R2: the same raise read the Discover card renders.
    raiseView: (actor, companyId) => companyRaise.raiseFor(actor, companyId),
    disclosedRaise: async (actor, companyId) =>
      (
        await discoverFilterFacts.disclosedRaises?.({
          actor,
          companyIds: [companyId],
        })
      )?.get(companyId) ?? null,
    organisationVerified: async (companyId) =>
      (await discoverFilterFacts.verified?.([companyId]))?.has(companyId) ===
      true,
    organisationDemoAttested: async (companyId) => {
      const id = CompanyIdSchema.safeParse(companyId);
      if (!id.success) return false;
      const company = await companyFacts.findCanonicalCompanyProfile(id.data);
      if (company === null) return false;
      const standings = await cardVerification.companyStandings({
        tenantId: TenantIdSchema.parse(company.tenantId),
        organisationId: OrganisationIdSchema.parse(company.organisationId),
      });
      return standings.organisation.syntheticDemo;
    },
    sectorNodeIds: async (companyId) =>
      (await companySectors.sectors?.([companyId]))?.get(companyId) ?? [],
    // A deck reaches another organisation one way today: the company sends
    // it in the relationship chat (R34). The reader must be a party to
    // that thread (the chat decides), the message must be the company's
    // and not unsent, and Evidence must classify it as a pitch deck.
    sharedDeck: async (actor, company) => {
      if (storage === undefined) return null;
      const relationship = (
        await interests.listRelationshipsForInvestor({ actor })
      ).find((listing) => listing.relationship.companyId === company.id);
      if (relationship === undefined) return null;
      const thread = await chat.thread({
        actor,
        relationshipId: relationship.relationship.id,
        limit: 100,
      });
      const shared = createSharedDocumentDownloads({
        sql: database.sql,
        storage,
      });
      const candidates = thread.messages
        .filter(
          (message) =>
            message.side === "COMPANY" &&
            message.kind === "ATTACHMENT" &&
            !message.unsent &&
            message.attachment !== null,
        )
        .reverse();
      for (const message of candidates) {
        if (message.attachment === null) continue;
        const type = await shared.sharedDocumentType({
          documentTenantId: company.tenantId,
          documentId: message.attachment.documentId,
        });
        if (type === "PITCH_DECK") {
          return {
            relationshipId: thread.relationshipId,
            messageId: message.messageId,
            title: message.attachment.title,
            sharedAt: message.sentAt,
          };
        }
      }
      return null;
    },
    // ADR 0041: the deck's own audience and the team, for an investor the
    // pitch rule admits: the same function media uses, never a looser one.
    investorMayFind: async (actor, companyId) =>
      (await resolveViewableCompany(actor, companyId)) !== null,
    audienceDeck: async (company) => {
      if (storage === undefined) return null;
      const deck = await createSharedDocumentDownloads({
        sql: database.sql,
        storage,
        serveUnscanned,
      }).investorAudienceDeck({
        companyTenantId: company.tenantId,
        companyId: company.id,
      });
      return deck === null
        ? null
        : {
            documentId: deck.documentId,
            documentVersionId: deck.documentVersionId,
            title: deck.title,
            sharedAt: deck.updatedAt,
            scanned: deck.scanned,
          };
    },
    downloadAudienceDeck: async (company, deck) => {
      if (storage === undefined) throw new DocumentNotFoundError();
      const link = await createSharedDocumentDownloads({
        sql: database.sql,
        storage,
        serveUnscanned,
      }).authorizeSharedVersion({
        documentTenantId: company.tenantId,
        documentId: deck.documentId,
        documentVersionId: deck.documentVersionId,
        disposition: "ATTACHMENT",
      });
      return {
        url: link.url,
        expiresAt: link.expiresAt,
        scanned: link.scanned,
      };
    },
    team: (company) =>
      companyTeamProjection.teamForNetwork({
        tenantId: company.tenantId,
        companyId: company.id,
      }),
    downloadDeck: async (actor, deck) => {
      const link = await chat.attachment({
        actor,
        relationshipId: deck.relationshipId,
        messageId: deck.messageId,
      });
      return { url: link.url, expiresAt: link.expiresAt };
    },
  },
  // The readiness view's discoverability note: a declared sector, read as
  // Discover's own filter facts read it.
  companySectorDeclared: async (companyId) =>
    ((await companySectors.sectors?.([companyId]))?.get(companyId) ?? [])
      .length > 0,
  // An investor watches every publishable video of a company discoverable
  // to them; anyone else only the videos opened to the network (ADR 0021).
  watchesAsInvestor: async (actor) =>
    (await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
      actor,
    )) !== null,
  interests,
  connections,
  commitments,
  board,
  pipelineImport,
  capitalRounds,
  outcomes,
  deal,
  diligence,
  // Overnight A3-A7: data room, pitch deck, founder pages.
  dataRoom: profileMaterial.dataRoom,
  companyDeck: profileMaterial.companyDeck,
  founderPerson: profileMaterial.founderPerson,
  founderRequests: profileMaterial.founderRequests,
  // BILLING block (ADR 0034)
  billing: {
    entitlements,
    accounts: billingAccounts,
    provider: billingProvider,
    applyWebhook:
      billingProvider === undefined
        ? undefined
        : createWebhookApplier({ transactions: database.transactions }),
    canManage: async (actor) => {
      if (actor.organisationId === undefined) return false;
      const decision = await authorization.authorize({
        actor,
        capability: ORGANISATION_ADMIN,
        resource: {
          kind: "ORGANISATION",
          tenantId: actor.tenantId,
          organisationId: actor.organisationId,
        },
      });
      return decision.outcome === "ALLOW";
    },
    counts: (actor) => gatewayCounts(actor.organisationId),
    webOrigin:
      process.env["CQ_WEB_ORIGIN"] ??
      "https://capital-qweb-production.up.railway.app",
  },
  adminBilling: {
    accounts: billingAccounts,
    fees: createFeeLedger({
      sql: database.sql,
      transactions: database.transactions,
    }),
    countsFor: (organisationId) => gatewayCounts(organisationId),
    usage: () => adminUsage(new Date()),
  },
  // end BILLING block
  // ADMIN block (ADR 0033)
  admin: platformAdmin,
  // G1/G2: teams.
  team,
  // Owner/admin backend: capabilities, activity feed, member summaries.
  organisationAdmin: createOrganisationAdminService({
    authorization,
    store: createPostgresOrganisationAdminStore({ sql: database.sql }),
  }),
  screenActionAudit: createScreenActionAudit({
    transactions: database.transactions,
    audit,
  }),
  // ADR 0050 and decision 112: personal, house and organisation guides.
  etiquette: createEtiquetteModule({ database, authorization }),
  // P5: brand colour
  brand: brandThemes,
  // Decision 107: the site content editor. Images are the admin's own
  // uploads through Evidence (PNG or JPEG, scanned CLEAN), pinned to the
  // exact version at publish, and served as one-minute signed links.
  siteContent: {
    content: createSiteContentStore({
      sql: database.sql,
      transactions: database.transactions,
    }),
    ownImage: async (actor, documentId) => {
      const parsed = DocumentIdSchema.safeParse(documentId);
      if (!parsed.success) return null;
      const { currentVersion } = await evidence.getDocumentWithVersion({
        actor,
        documentId: parsed.data,
      });
      return currentVersion === null ||
        currentVersion.malwareScanStatus !== "CLEAN" ||
        !["image/png", "image/jpeg"].includes(currentVersion.mimeType)
        ? null
        : {
            documentId: parsed.data,
            tenantId: actor.tenantId,
            versionId: currentVersion.id,
          };
    },
    imageLink:
      storage === undefined
        ? undefined
        : (() => {
            const downloads = createSharedDocumentDownloads({
              sql: database.sql,
              storage,
            });
            return async (asset) => {
              const link = await downloads.authorizeSharedVersion({
                documentTenantId: asset.tenantId,
                documentId: asset.documentId,
                documentVersionId: asset.versionId,
                disposition: "INLINE",
              });
              return link.scanned && link.mimeType.startsWith("image/")
                ? { url: link.url, expiresAt: link.expiresAt }
                : null;
            };
          })(),
  },
  results,
  engagement,
  engagementNotices: createEngagementNotices(database.sql),
  readiness,
  // Decision 107: the person's data download and account deletion. The
  // workers build downloads and run due deletions.
  dataRights: createDataRightsService({
    transactions: database.transactions,
    storage,
  }),
  adminFreshTokens: createSupabaseAccessTokenAuthenticator(supabaseAuth),
  adminVerificationDecider: createDecideByOperator({
    transactions: database.transactions,
    repository: createPostgresVerificationClaimRepository(),
    outbox,
    audit,
    // Owner 13 Nov (S4): a synthetic release-test reviewer decides only
    // fictional applicants, and its decision is written as synthetic.
    syntheticReviewers: createPostgresSyntheticReviewerScope(),
  }),
  // end ADMIN block
  // ADMIN-3 block: manual KYB and the console's side of it.
  kyb: createKybService({
    sql: database.sql,
    transactions: database.transactions,
    authorization,
    repository: createPostgresVerificationClaimRepository(),
    audit,
    outbox,
  }),
  adminCloseKyb: (input) => closeKybForClaim(database.transactions, input),
  adminKybDownload:
    storage === undefined
      ? undefined
      : async (document) => {
          const link = await createSharedDocumentDownloads({
            sql: database.sql,
            storage,
          }).authorizeSharedVersion({
            documentTenantId: document.tenantId,
            documentId: document.documentId,
            documentVersionId: document.versionId,
            disposition: "ATTACHMENT",
          });
          return { url: link.url, expiresAt: link.expiresAt };
        },
  // end ADMIN-3 block
  chat,
  chatSafety,
  schedule,
  // O1 (live check 15 Nov): the Needs you list and its count read the same
  // "still needed" checks as Q's digest and voice opener.
  needsYou: createNeedsYouCurrency({ sql: database.sql }),
  // D (2026-10-11): meeting time proposals; booking after an acceptance goes
  // through the schedule service as the accepting person.
  proposals: createMeetingProposalPort({
    transactions: database.transactions,
    schedule,
    // B2 (2026-11-14): the other side is told of a proposal or a counter.
    counterpartNotices: createCounterpartNotices(database.sql),
  }),
  // AUTO block (ADR 0030): Web Push; the key is public, the private half
  // stays with the workers that send.
  push: {
    subscriptions: createPushSubscriptionStore(database.sql),
    publicKey: loadWebPushConfig(process.env).publicKey ?? null,
    // Native app device tokens (mobile groundwork, 2026-12-04).
    devices: createPushDeviceStore(database.sql),
  },
  gateq,
  // The public gateway page's header (founder ask 2026-10-04): the owning
  // organisation's photo and cover exactly as its Q Card shows them to
  // the public. Only a published, active gateway reaches here.
  gateqPublicImages: async (publicId) => {
    const gateway = await gateqGateways.findByPublicId(publicId);
    if (gateway === null) return { photo: null, cover: null };
    return publicIdentity.cardImagesFor({
      subject: {
        subjectType: "INVESTOR_ORGANISATION",
        subjectId: gateway.investorOrganisationId,
      },
      audience: "PUBLIC",
    });
  },
  // B6: the public gateway's accent is the owning tenant's OWN brand
  // colour, never the platform default and nothing else from the theme
  // row. Only a published, active gateway reaches here.
  // B6 (14 Nov, self-service): the gateway's own colour, set by the
  // organisation's admins, wins over the tenant theme.
  gateqPublicAccent: async (publicId) => {
    const gateway = await gateqGateways.findByPublicId(publicId);
    if (gateway === null) return null;
    const own = await gateqAdmin.publicAppearance(publicId);
    if (own?.accentHex != null) return own.accentHex;
    const theme = await brandThemes.tenantOwn(gateway.tenantId);
    return theme?.primaryHex ?? null;
  },
  // B7: the sites the organisation allows to frame its embed.
  gateqPublicEmbedOrigins: async (publicId) =>
    (await gateqAdmin.publicAppearance(publicId))?.embedOrigins ?? [],
  // Brand from website: the open gateway's chosen name and stored logo.
  gateqPublicBrand: async (publicId) => {
    const own = await gateqAdmin.publicAppearance(publicId);
    return own === null
      ? null
      : { displayName: own.displayName, logo: own.logo };
  },
  gateqPublicLogo: (publicId) => gateqAdmin.publicLogo(publicId),
  gateqGatewayAppearance: (command) => gateqAdmin.appearance(command),
  gateqGatewayAppearanceLogo: (command) => gateqAdmin.appearanceLogo(command),
  gateqGatewayAdmin: gatewayAdminActionsPort({
    admin: gateqAdmin,
    listGateways: (command) => gateq.listGateways(command),
    ownInvestorOrganisationId: async (actor) =>
      (
        await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
          actor,
        )
      )?.investorOrganisationId ?? null,
  }),
  gateqVideo:
    gateqVideoInterview === undefined
      ? undefined
      : { video: gateqVideoInterview },
  gateqVoice:
    gateqVoiceInterview === undefined
      ? undefined
      : { voice: gateqVoiceInterview },
  gateqInterviewModes:
    gateqApply === undefined
      ? undefined
      : {
          modes: createGateqInterviewModes({
            intake: gateqApply.intake,
            options: gateqInterviewPorts.options,
            video: gateqVideoInterview,
            voice: gateqVoiceInterview,
          }),
        },
  gateqApply,
  // Live D5 (2026-11-13): every visit by a signed-in founder made a new
  // draft. Their own unsent draft at the gateway is reopened instead; a new
  // one is recorded as theirs (no company named, so nothing joins a
  // relationship before they share or submit).
  gateqAccountStart:
    gateqApply === undefined
      ? undefined
      : async ({ actor, gatewayPublicId, mode, reopenOnly }) => {
          if (
            !(await gateqApply.throttle.charge({
              sessionId: `start:${gatewayPublicId}`,
              operation: "START",
            }))
          ) {
            throw new IntakeRefusedError("TOO_MANY_REQUESTS");
          }
          const draft = await gateqFounders.draftAt(actor, gatewayPublicId);
          // A page load only reopens: no draft is made until they act.
          if (draft === null && reopenOnly === true)
            throw new IntakeRefusedError("NOT_FOUND");
          const reopened =
            draft === null
              ? null
              : await gateqApply.intake.reopen({
                  applicationId: draft.applicationId,
                  gatewayPublicId,
                });
          const started =
            reopened ?? (await gateqApply.intake.start({ gatewayPublicId }));
          if (reopened === null) {
            const guest = await gateqApply.intake.authorise(started.token);
            await gateqFounders.draftOwned({
              applicationId: guest.application.id,
              tenantId: guest.application.tenantId,
              actor,
            });
          }
          const opening =
            mode === "form"
              ? ""
              : await gateqApply.conversation.openingFor({
                  token: started.token,
                  correlationId: crypto.randomUUID(),
                });
          const summary = await gateqApply.conversation.summary(started.token);
          return {
            sessionToken: started.token,
            expiresAt: started.expiresAt,
            application: gateqSummaryDto(summary),
            reply: opening,
          };
        },
  // GateQ slice 1: a signed-in founder's contact; their own verified
  // account email confirms a matching address without a code.
  gateqApplicationContact:
    gateqApply === undefined
      ? undefined
      : async ({ actor, request }) => {
          const { sessionToken, ...contact } = request;
          // The same per-session allowance as the guest route: this one
          // can send an email too.
          const guest = await gateqApply.intake.authorise(sessionToken);
          if (
            !(await gateqApply.throttle.charge({
              sessionId: guest.sessionId,
              operation: "CONTACT",
            }))
          ) {
            throw new IntakeRefusedError("TOO_MANY_REQUESTS");
          }
          const accountEmail = await createAccountEmailPort({
            sql: database.sql,
          })(actor.userId);
          return gateqApply.intake.startContact({
            token: sessionToken,
            contact,
            ...(accountEmail === null ? {} : { accountEmail }),
          });
        },
  gateqInbox: createPostgresSubmissionInbox({ sql: database.sql }),
  // CRM record: the applications on one relationship, under GateQ's own
  // gateway authority for the investor side.
  gateqRelationshipApplications: createRelationshipGateqApplications({
    sql: database.sql,
    authority: gateqInboxAuthority(gateq),
  }),
  // F3: "Find my startup": claim requests and saved startup searches.
  // P14 item 7: a platform admin makes an unclaimed company's profile
  // public (or returns it to the network); the console authorises.
  adminPublishCompany: createPlatformCompanyPublishing({
    transactions: database.transactions,
    outbox,
    audit,
  }),
  companyClaims: createCompanyClaims({
    sql: database.sql,
    // 2026-10-08: a registry-document claim's file goes straight from the
    // browser to private storage under a server-chosen key; the operator
    // reads it through a two-minute signed URL. No storage, no evidence.
    evidenceStorage:
      storage === undefined
        ? undefined
        : {
            authorizeUpload: ({ key, contentType, maxBytes }) =>
              storage.createUploadAuthorization({
                object: { bucket: DOCUMENT_STORAGE_BUCKET, key },
                contentType,
                maxBytes,
              }),
            stat: (key) =>
              storage.statObject({ bucket: DOCUMENT_STORAGE_BUCKET, key }),
            authorizeDownload: ({ key, fileName }) =>
              storage.createDownloadAuthorization({
                object: { bucket: DOCUMENT_STORAGE_BUCKET, key },
                expiresInSeconds: 120,
                downloadFilename: fileName,
              }),
          },
    // P14: an approved claim admits the requester through the team's own
    // command (membership, roles, active context, audit, event).
    admit: (input) =>
      team.admitClaim({
        ...input,
        correlationId: CorrelationIdSchema.parse(`cor_${crypto.randomUUID()}`),
      }),
    // P14: the one-time code to the work email, through the app sender,
    // outcome logged with the domain only.
    codeMailer: async ({ to, companyName, code, expiresInMinutes }) => {
      const rendered = renderClaimCodeEmail({
        companyName,
        code,
        expiresInMinutes,
      });
      return sendGateqEmailLogged(
        gateqFounderMail,
        logGateqEmail,
        "CLAIM_CODE",
        to,
        {
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          fromName: "Capital Q",
        },
      );
    },
  }),
  startupAlerts: createStartupAlerts({ sql: database.sql }),
  // F4: the investor's GateQ inbox. Reads here; writes are declared actions.
  gateqInboxService: gateqInboxService,
  gateqInboxActions: gateqInboxActionsPort(
    gateqInboxService,
    ownGatewayIdFrom({
      gateq,
      ownInvestorOrganisationId: async (actor) =>
        (
          await slates.eligibilityPorts.investorSubject.investorOrganisationFor(
            actor,
          )
        )?.investorOrganisationId ?? null,
    }),
  ),
  gateqPublicReplyPromise: async (publicId) => {
    const gateway = await gateqGateways.findByPublicId(publicId);
    return gateway === null
      ? null
      : createPostgresInboxRepository({ sql: database.sql }).replyWithinDays(
          gateway.id,
        );
  },
  // F1: a signed-in founder's own documents, shared with their application.
  gateqMaterials:
    gateqApply === undefined
      ? undefined
      : createApplicationMaterials({
          authoriseGuest: (token) => gateqApply.intake.authorise(token),
          ownDocument: (actor, documentId) => {
            const id = DocumentIdSchema.safeParse(documentId);
            return id.success
              ? evidence
                  .getDocument({ actor, documentId: id.data })
                  .then(() => true)
                  .catch(() => false)
              : Promise.resolve(false);
          },
          attach: (input) => gateqApply.intake.attachDocument(input),
          link: async ({ token, actor }) => {
            const guest = await gateqApply.intake.authorise(token);
            await joinGateqRelationship({
              applicationId: guest.application.id,
              tenantId: guest.application.tenantId,
              actor,
            });
          },
          onLinkFailed: (error) => {
            gateqLogger.warn(
              { err: error },
              "gateq application relationship link failed; repaired on next read",
            );
          },
        }),
  // The founder's draft ticks, restored on resume; Send still shares.
  gateqMaterialSelection:
    gateqApply === undefined
      ? undefined
      : createApplicationMaterialSelection({
          authoriseGuest: (token) => gateqApply.intake.authorise(token),
          ownDocument: (actor, documentId) => {
            const id = DocumentIdSchema.safeParse(documentId);
            return id.success
              ? evidence
                  .getDocument({ actor, documentId: id.data })
                  .then(() => true)
                  .catch(() => false)
              : Promise.resolve(false);
          },
          store: createPostgresApplicationDocumentSelectionStore({
            sql: database.sql,
          }),
        }),
  // F27: the founder's own unlinked applications are repaired on read.
  gateqUnicornPotential: createGateqUnicornReader({
    onError: (error) =>
      gateqLogger.warn(
        { errorName: error instanceof Error ? error.name : "unknown" },
        "GateQ current company assessment unavailable",
      ),
    premium: async (actor) =>
      (
        await entitlements.check(
          billingAccountOf(actor),
          FEATURE_UNICORN_POTENTIAL,
        )
      ).allowed,
    companies: gateqFounders.scoreCompanies,
    investorMayRead: async (actor, companyId) =>
      (await resolveViewableCompany(actor, companyId)) !== null,
    current: (companyIds) =>
      unicornStore.current(companyIds, UNICORN_POTENTIAL_METHOD_VERSION),
  }),
  gateqMyApplications: async (actor) => {
    for (const row of await gateqFounders.unlinkedFor(actor)) {
      await joinGateqRelationship({ ...row, actor }).catch((error: unknown) =>
        gateqLogger.warn(
          { err: error },
          "gateq application relationship repair failed",
        ),
      );
    }
    return gateqFounders.listFor(actor);
  },
  // Q.05 (2026-10-07): published gates checked for the founder's OWN
  // company, resolved here from their organisation (never the client).
  gateqInvestorGates: async (actor, investorOrganisationIds) => {
    if (actor.organisationId === undefined) return [];
    const company = await companyQuery.findOrganisationCompany?.(
      actor.tenantId,
      actor.organisationId,
    );
    if (company == null) return [];
    return createInvestorGateFits({
      policies: createPostgresGatewayPolicyPort({ sql: database.sql }),
      companies: gateqCompanyProjection,
    }).forOwnCompany({
      tenantId: actor.tenantId,
      companyId: company.id,
      investorOrganisationIds,
    });
  },
  gateqPolicyExtraction: (() => {
    const service = createPolicyExtractionService({
      gateq,
      repository: createPostgresPolicyExtractionRepository({
        sql: database.sql,
      }),
      vocabulary: mandateVocabularyFrom(),
      // J7: wanted or ruled out, read by meaning; none: nothing proposed
      // from a mention whose meaning could not be read.
      ...(wordsReaders === undefined
        ? {}
        : {
            polarity: (who, mentions) =>
              wordsReaders.preferencePolarity(who, mentions),
          }),
    });
    return {
      extract: (command) =>
        service
          .extract({
            ...command,
            gatewayId: GatewayIdSchema.parse(command.gatewayId),
          })
          .then((out) => PolicyExtractionDtoSchema.parse(out)),
    };
  })(),
  capital,
  taxonomy: {
    query: taxonomy.query,
    candidates: taxonomy.classification.candidates,
  },
  onboarding: onboarding.runtime,
  // Setup reminders over the person's own sessions (founder directive
  // 2026-09-27): the versioned policy decides, the table remembers.
  onboardingNudges: createOnboardingNudges({ sql: database.sql }),
  onboardingCoverage: createOnboardingCoverageReader({ sql: database.sql }),
  evidence,
  // P3: the owner's own file from the documents page. The route has
  // already authorised the owner; Evidence checks the object (active, the
  // version belongs, scan state under ADR 0042) and signs a 60 s read.
  ...(diligenceDocuments === undefined
    ? {}
    : {
        documentFileLink: async (file: {
          readonly tenantId: string;
          readonly documentId: string;
          readonly versionId: string;
        }) => {
          const link = await diligenceDocuments.authorizeSharedVersion({
            documentTenantId: file.tenantId,
            documentId: file.documentId,
            documentVersionId: file.versionId,
            disposition: "ATTACHMENT",
          });
          return {
            url: link.url,
            expiresAt: link.expiresAt,
            scanned: link.scanned,
          };
        },
      }),
  media,
  verification,
  // V1: whether each verification provider is connected (its keys set);
  // names only, read once at start.
  verificationProviders: providerConnections(
    createVerificationProviders(process.env),
  ),
  visibility,
  publicIdentity,
  profileImages,
  namedPhotos,
  // WORK-58: the Work page's own writes (pause, resume, Not now).
  // Scoped delegation: the switch writes its audit in the same transaction.
  qWork: createQWorkPagePort(database.sql, {
    transactions: database.transactions,
    audit,
  }),
  // Recovery D6: "Stop this job" (the same rule q-api applies for Q).
  workforceJobs: createWorkforceJobPort(database.transactions),
  inboundEmail: {
    inboundEmail,
    webhookSecret: inboundEmailConfig.inbound?.webhookSecret.reveal(),
  },
  integrations: {
    integrations,
    webOrigin: googleWorkspace.webOrigin,
    push:
      googleWorkspace.push === undefined
        ? undefined
        : {
            audience: googleWorkspace.push.audience,
            serviceAccountEmail: googleWorkspace.push.serviceAccountEmail,
            keys: createGoogleKeySource(platformGoogleHttp),
          },
  },
});

if (googleWorkspace.oauth === undefined) {
  // Names only. Outside local a missing web origin or redirect URI is one
  // of them, and the integration stays off rather than sending a person
  // to a laptop address after Google consent.
  logger.warn(
    { missing: googleWorkspace.missing },
    "Google workspace integration disabled: configuration missing",
  );
}

if (inboundEmailConfig.inbound === undefined) {
  logger.warn(
    { missing: inboundEmailConfig.missing },
    "inbound email disabled: configuration missing",
  );
}

// Every pitch gets captions (R18). A short timer asks the provider for
// captions on any READY pitch that has none and stores them once they are
// generated, so a pitch published now has captions minutes later and the
// pitches published before this existed catch up on their own. One pass
// at a time, bounded, sequential; a pass that finds nothing makes no
// provider call. Stream's generated captions carry no extra charge.
const CAPTION_SWEEP_INTERVAL_MS = 90_000;
const CAPTION_SWEEP_LIMIT = 25;
let captionSweepRunning = false;
const runCaptionSweep = async () => {
  if (captionSweepRunning || !media.provider.capabilities.captions) return;
  captionSweepRunning = true;
  try {
    const result = await media.sweepPitchCaptions({
      limit: CAPTION_SWEEP_LIMIT,
    });
    if (result.examined > 0) {
      logger.info(
        {
          examined: result.examined,
          outcomes: result.outcomes,
          errors: result.errors,
        },
        "pitch caption sweep",
      );
    }
  } catch (error) {
    logger.warn({ err: error }, "pitch caption sweep did not complete");
  } finally {
    captionSweepRunning = false;
  }
};
const captionSweepFirst = setTimeout(() => {
  void runCaptionSweep();
}, 15_000);
const captionSweepTimer = setInterval(() => {
  void runCaptionSweep();
}, CAPTION_SWEEP_INTERVAL_MS);
captionSweepFirst.unref();
captionSweepTimer.unref();

app.addHook("onClose", async () => {
  clearTimeout(captionSweepFirst);
  clearInterval(captionSweepTimer);
  await database.close();
});

await app.listen({
  port: config.network.port,
  host: config.network.host,
});
// The GateQ voice line's Speech Engine dials back on this server.
attachGateqVoiceChannel?.(app.server);

// Safe startup metadata only. The configuration object is never logged.
logger.info(
  { host: config.network.host, port: config.network.port },
  "service started",
);
