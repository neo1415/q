import {
  registerSiteContentRoutes,
  type SiteContentRoutesDependencies,
} from "./http/site-content.js";
import type { DatabaseHealth, RlsShadowCounts } from "@capital-q/database";
import type {
  DealCloseService,
  PipelineImportService,
} from "@capital-q/network";
import {
  createRelationshipBriefBatchSources,
  createRelationshipBriefSources,
} from "@capital-q/network";
import type { CapitalRoundService } from "@capital-q/capital";
import type {
  CompanyDeckService,
  DataRoomService,
  FounderRequestsService,
} from "@capital-q/permissions";
import {
  registerCompanyMaterialRoutes,
  type CompanyMaterialRoutesDependencies,
} from "./http/company-material.js";
import { pitchSummary } from "@capital-q/media";
import { DEFAULT_GENERAL_RATE_LIMITS } from "@capital-q/security";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import { CONTRACTS_VERSION, type PublicCardDto } from "@capital-q/contracts";
import { ADMISSIBLE_MIME_TYPES } from "@capital-q/evidence";
import type { ApiConfig } from "@capital-q/config/api";
import {
  createFrameworkLogger,
  createLogger,
  createTrafficCounter,
  createRequestId,
  type Logger,
  type ServiceIdentity,
} from "@capital-q/observability";

import {
  registerAdminRoutes,
  type AdminRoutesDependencies,
} from "./http/admin.js";
import {
  registerReviewsKybRoutes,
  type ReviewsKybRoutesDependencies,
} from "./http/reviews-kyb.js";
import {
  registerResultsRoutes,
  type ResultsRoutesDependencies,
} from "./http/results.js";
// ANALYTICS block (Q Workspace §8)
import { noticeSaves, type EngagementNotices } from "@capital-q/engagement";
import {
  registerEngagementRoutes,
  type EngagementRoutesDependencies,
} from "./http/engagement.js";
// end ANALYTICS block
import { registerReadinessRoutes } from "./http/readiness.js";
import type { ReadinessService } from "@capital-q/readiness";
import {
  registerCommitmentRoutes,
  type CommitmentRoutesDependencies,
} from "./http/commitments.js";
import {
  registerBoardRoutes,
  type BoardRoutesDependencies,
} from "./http/board.js";
import { registerDealCloseRoutes } from "./http/deal-close.js";
import {
  registerCapitalObjectiveRoutes,
  type CapitalRoutesDependencies,
} from "./http/capital-objectives.js";
import {
  registerCompanyRoutes,
  type CompanyRoutesDependencies,
} from "./http/companies.js";
import {
  registerCompanyProfileRoutes,
  type CompanyProfilePorts,
} from "./http/company-profile.js";
import { registerCompanyTeamRoutes } from "./http/company-team.js";
import {
  registerDocumentRoutes,
  type DocumentRoutesDependencies,
} from "./http/documents.js";
import type {
  CompanyClaims,
  PlatformCompanyPublishing,
} from "@capital-q/companies";
import type { MeetingProposalPort } from "@capital-q/communication";
import type { StartupAlerts } from "@capital-q/gateq-intake";
import type {
  AppActionPorts,
  GateQPolicyExtractionPort,
  QWorkPagePort,
  WorkforceJobPort,
} from "@capital-q/app-actions";

import { deckAudiencePort, documentChangePort } from "./deck-audience-port.js";
import {
  registerAppActionRoutes,
  registerPersonActionRoutes,
} from "./http/app-actions.js";
import { registerInvestorMandateRoutes } from "./http/investor-mandates.js";
import {
  mediaProviderProblem,
  registerMediaRoutes,
  type MediaRoutesDependencies,
} from "./http/media.js";
import {
  registerIntegrationRoutes,
  type IntegrationRoutesDependencies,
} from "./http/integrations.js";
import { registerMediaWebhookRoutes } from "./http/media-webhooks.js";
import {
  registerInboundEmailRoutes,
  type InboundEmailRoutesDependencies,
} from "./http/inbound-email.js";
import {
  registerChatRoutes,
  type ChatRoutesDependencies,
} from "./http/chat.js";
import {
  registerScheduleRoutes,
  type ScheduleRoutesDependencies,
} from "./http/schedule.js";
import {
  registerNetworkInterestRoutes,
  type NetworkInterestRoutesDependencies,
} from "./http/network-interests.js";
import { registerRelationshipDigestRoutes } from "./http/relationship-digests.js";
import { registerRelationshipRecordRoutes } from "./http/relationship-record.js";
import { registerRelationshipNeedsYouRoutes } from "./http/relationship-needs-you.js";
import {
  registerProfileAnswersRoutes,
  taxonomyNodesFrom,
} from "./http/profile-answers.js";
import { incomingInterestInvestorViews } from "./http/investor-founder-view.js";
import {
  registerVisibilityRoutes,
  type VisibilityRoutesDependencies,
} from "./http/visibility.js";
import {
  registerRecommendationInteractionRoutes,
  type RecommendationInteractionRoutesDependencies,
} from "./http/recommendation-interactions.js";
import {
  registerDiscoveryRoutes,
  type DiscoveryRoutesDependencies,
} from "./http/discovery.js";
import {
  registerExploreRoutes,
  type ExploreRoutesDependencies,
} from "./http/explore.js";
import {
  registerGateQApplyRoutes,
  type GateQApplyRoutesDependencies,
} from "./http/gateq-apply.js";
import {
  registerGateqVideoRoutes,
  type GateqVideoRoutesDependencies,
} from "./http/gateq-video.js";
import {
  gateqInterviewOptionsPort,
  registerGateqInterviewModesRoutes,
  registerGateqInterviewOptionsRoutes,
  type GateqInterviewModesRoutesDependencies,
} from "./http/gateq-interview-options.js";
import {
  registerGateqVoiceRoutes,
  type GateqVoiceRoutesDependencies,
} from "./http/gateq-voice.js";
import {
  registerGateQRoutes,
  type GateQRoutesDependencies,
} from "./http/gateq.js";
import {
  registerInvestorRoutes,
  type InvestorRoutesDependencies,
} from "./http/investors.js";
import { registerMeRoute, type MeRouteDependencies } from "./http/me.js";
// AUTO block (ADR 0030)
import {
  registerPushRoutes,
  type PushRoutesDependencies,
} from "./http/push.js";
import {
  registerProfileImageRoutes,
  type ProfileImageRoutesDependencies,
} from "./http/profile-images.js";
import type { NamedPhotos } from "./http/named-photos.js";
import {
  registerQCardRoutes,
  type QCardRoutesDependencies,
} from "./http/q-cards.js";
import {
  registerOnboardingRoutes,
  type OnboardingRoutesDependencies,
} from "./http/onboarding.js";
import { createQInterviewClient } from "./q/interview-client.js";
import { createQFitScores } from "./q/fit-scores-client.js";
import { createQMeContextRead } from "./q/me-context-client.js";
import type { GateqOwnGatewayModule } from "./gateq/own-gateway.js";
import { registerGateqOwnReadRoutes } from "./http/gateq-own-reads.js";
import {
  registerOrganisationRoutes,
  type OrganisationRoutesDependencies,
} from "./http/organisations.js";
import { registerProblemHandling } from "./http/problem-handler.js";
import { registerGeneralRateLimit } from "./http/general-rate-limit.js";
import { registerRequestTiming } from "./http/request-timing.js";
// P5 block: brand theming
import type { BrandThemeStore } from "@capital-q/platform-admin";

import { registerBrandThemeRoutes } from "./http/brand-theme.js";
// DATA RIGHTS block (decision 107)
import { dataExportPort, type DataRightsService } from "@capital-q/data-rights";
import { freshAuthenticationOf } from "@capital-q/platform-admin";
import { registerDataRightsRoutes } from "./http/data-rights.js";
// end DATA RIGHTS block
// ETIQUETTE block (ADR 0050)
import type { EtiquetteGuidePort } from "@capital-q/app-actions";
import type { EtiquetteGuideAdminStore } from "@capital-q/platform-admin";
import {
  registerEtiquetteRoutes,
  type EtiquetteRoutesDependencies,
} from "./http/etiquette.js";
import { registerTeamRoutes } from "./http/team.js";
import type {
  OrganisationAdminService,
  TeamService,
} from "@capital-q/organisations";
import { registerOrganisationAdminRoutes } from "./http/organisation-admin.js";
import type { ScreenActionAudit } from "./http/app-action-audit.js";
// end P5 block
// BILLING block (ADR 0034)
import {
  registerAdminBillingRoutes,
  type AdminBillingRoutesDependencies,
} from "./http/admin-billing.js";
import {
  registerBillingRoutes,
  type BillingRoutesDependencies,
} from "./http/billing.js";
// end BILLING block
import {
  registerTaxonomyRoutes,
  type TaxonomyRoutesDependencies,
} from "./http/taxonomy.js";
import {
  registerVerificationRoutes,
  type VerificationRoutesDependencies,
} from "./http/verification.js";

export const SERVICE_NAME = "api";

/** The resource identity every logger and meter of this deployable carries. */
export function apiServiceIdentity(config: ApiConfig): ServiceIdentity {
  return {
    serviceName: SERVICE_NAME,
    environment: config.runtime.deploymentEnvironment,
    serviceVersion: config.observability.serviceVersion,
    region: config.observability.region,
  };
}

/**
 * The security boundary the composition root hands the application: how a
 * request is authenticated, how a person's organisation context is resolved,
 * and how an auth subject maps to a Person. Production wires Supabase and
 * PostgreSQL; tests hand in doubles. Routes never construct these themselves.
 */
export type ApiSecurityDependencies = MeRouteDependencies;

/**
 * Domain modules the API exposes. Each is an application service from its
 * bounded context; the routes here only adapt HTTP to it. Absent modules
 * register no routes, which is how tests that exercise only the security
 * boundary build an app without a database.
 */
export type ApiModules = {
  /**
   * What /health/ready checks (audit DEF-A4). Absent: readiness reports the
   * database NOT_CHECKED and stays 200, as it was before probes existed.
   */
  readonly healthProbes?:
    | {
        readonly database: () => Promise<DatabaseHealth>;
        /**
         * W2-C step 3 (ADR 0082): RLS shadow mode's per-schema counts
         * (compared, would-deny, errors). Absent: not reported.
         */
        readonly rlsShadow?: (() => RlsShadowCounts) | undefined;
      }
    | undefined;
  readonly organisations?:
    OrganisationRoutesDependencies["organisations"] | undefined;
  readonly companies?: CompanyRoutesDependencies["companies"] | undefined;
  /** CQ-MEDIA-012. Absent: a company's `pitch` is null on every read. */
  readonly companyPitches?: CompanyRoutesDependencies["pitches"] | undefined;
  /** Absent: a company's network preview is readable by its owner only. */
  readonly companyNetworkView?:
    CompanyRoutesDependencies["networkView"] | undefined;
  /** ADR 0021. Absent: previews offer only videos opened to the network. */
  readonly watchesAsInvestor?:
    CompanyRoutesDependencies["watchesAsInvestor"] | undefined;
  readonly companySectorDeclared?:
    CompanyRoutesDependencies["sectorDeclared"] | undefined;
  /** A company's profile from Discover. Absent: the route is not served. */
  readonly companyProfile?: CompanyProfilePorts | undefined;
  readonly investors?: InvestorRoutesDependencies["investors"] | undefined;
  readonly discovery?:
    | (Pick<DiscoveryRoutesDependencies, "discovery" | "slates"> & {
        /** CQ-REC-008. Absent: the feed reads, and nothing records. */
        readonly interactions?:
          | RecommendationInteractionRoutesDependencies["interactions"]
          | undefined;
        /** CQ-MEDIA-012. Absent: every feed item's pitch is null. */
        readonly pitches?: DiscoveryRoutesDependencies["pitches"] | undefined;
        /** Discover v2. Absent: cards carry no summary. */
        readonly feedSummaries?:
          DiscoveryRoutesDependencies["feedSummaries"] | undefined;
        /** ADR 0021. Absent: the founders' network feed is empty. */
        readonly networkPitches?:
          DiscoveryRoutesDependencies["networkPitches"] | undefined;
        readonly networkCompany?:
          DiscoveryRoutesDependencies["networkCompany"] | undefined;
        /** ADR 0023. Absent: investor cards show initials. */
        readonly investorImages?:
          DiscoveryRoutesDependencies["investorImages"] | undefined;
        /** "Your companies" row (2026-10-02). Absent: the row is empty. */
        readonly yourCompanies?:
          DiscoveryRoutesDependencies["yourCompanies"] | undefined;
        /** The playback rule the row lists by. Absent: the row is empty. */
        readonly mayPlay?: DiscoveryRoutesDependencies["mayPlay"] | undefined;
        /** QO-42. Absent: no investor carries a published fit. */
        readonly founderFacts?:
          DiscoveryRoutesDependencies["founderFacts"] | undefined;
        /** Audit item 4: Saved and Passed rows. Absent: identities only. */
        readonly savedPreviews?:
          RecommendationInteractionRoutesDependencies["previews"] | undefined;
        /** Explore (E1-E5, ADR 0055). Absent: no Explore route registers. */
        readonly explore?: ExploreRoutesDependencies["explore"] | undefined;
        readonly exploreCompanies?:
          ExploreRoutesDependencies["searchCompanies"] | undefined;
      })
    | undefined;
  readonly capital?: CapitalRoutesDependencies["capital"] | undefined;
  /** CQ-NET-010: Express Interest. Absent: no interest route registers. */
  readonly interests?:
    NetworkInterestRoutesDependencies["interests"] | undefined;
  /** Capital Q's admin console. Absent: those routes do not register. */
  readonly admin?: AdminRoutesDependencies["admin"] | undefined;
  /** P5: brand colour; registers only alongside `admin`. */
  readonly brand?: BrandThemeStore | undefined;
  /** Decision 107: the site content editor and its public reads; alongside `admin`. */
  readonly siteContent?:
    | Omit<
        SiteContentRoutesDependencies,
        "authenticator" | "resolver" | "admin"
      >
    | undefined;
  /**
   * ADR 0050: business etiquette guides. A person's own guide always; the
   * platform's house guide in the console only alongside `admin`.
   */
  readonly etiquette?:
    | {
        readonly guides: EtiquetteGuidePort;
        readonly adminStore?: EtiquetteGuideAdminStore | undefined;
        /** Decision 112: the organisation's own guide; absent, no route. */
        readonly organisation?:
          EtiquetteRoutesDependencies["organisation"] | undefined;
      }
    | undefined;
  /** G1/G2: the company or firm as a team. Absent: no team route registers. */
  readonly team?: TeamService | undefined;
  /** Owner/admin backend: capabilities, activity feed, member summaries. */
  readonly organisationAdmin?: OrganisationAdminService | undefined;
  /** Accountability for a person's consequential screen actions. */
  readonly screenActionAudit?: ScreenActionAudit | undefined;
  // ADMIN block (ADR 0033)
  readonly adminFreshTokens?: AdminRoutesDependencies["freshTokens"];
  readonly adminVerificationDecider?: AdminRoutesDependencies["decideVerification"];
  // ADMIN-3 block
  readonly adminCloseKyb?: AdminRoutesDependencies["closeKyb"];
  readonly adminKybDownload?: AdminRoutesDependencies["kybDownload"];
  readonly kyb?: ReviewsKybRoutesDependencies["kyb"] | undefined;
  // end ADMIN-3 block
  readonly results?: ResultsRoutesDependencies["results"] | undefined;
  // end ADMIN block
  /** Decision 107: download my data, delete my account. Absent: not served. */
  readonly dataRights?: DataRightsService | undefined;
  // ANALYTICS block (Q Workspace §8)
  readonly engagementNotices?: EngagementNotices | undefined;
  readonly engagement?:
    | Pick<
        EngagementRoutesDependencies,
        "engagement" | "companyEngagement" | "myEngagement" | "investorViews"
      >
    | undefined;
  // end ANALYTICS block
  /** Q.03/Q.04/Q.01: the founder's own readiness, plan and follow-ups. */
  readonly readiness?: ReadinessService | undefined;
  /** Diligence (2026-10-02). Absent: those routes do not register. */
  readonly diligence?:
    NetworkInterestRoutesDependencies["diligence"] | undefined;
  /** Overnight A3-A7: the profile's data room, deck and founder pages. */
  readonly dataRoom?: DataRoomService | undefined;
  readonly companyDeck?: CompanyDeckService | undefined;
  readonly founderPerson?: CompanyMaterialRoutesDependencies["founderPerson"];
  readonly founderPeople?: CompanyMaterialRoutesDependencies["founderPeople"];
  /** Founder documents (2026-10-08): requests inbox, access editor, answers. */
  readonly founderRequests?: FounderRequestsService | undefined;
  /** Post-meeting outcomes (2026-10-02). Absent: those routes do not register. */
  readonly outcomes?: NetworkInterestRoutesDependencies["outcomes"] | undefined;
  /** The work board (owner 2026-10-23). Absent: /v1/board does not register. */
  readonly board?: BoardRoutesDependencies["board"] | undefined;
  /** Decision 106: CRM import. Absent: its routes answer not found. */
  readonly pipelineImport?:
    Pick<PipelineImportService, "prepare" | "apply" | "prospects"> | undefined;
  /** Spec 6.6.14: commitments and the raise. Absent: those routes do not register. */
  readonly commitments?:
    CommitmentRoutesDependencies["commitments"] | undefined;
  /** Capital rounds (2026-10-04). Absent: the rounds and the book do not register. */
  readonly capitalRounds?: CapitalRoundService | undefined;
  /** Deal close (2026-10-08): terms, signed, close, reports. Absent: none registers. */
  readonly deal?: DealCloseService | undefined;
  // BILLING block (ADR 0034): plans, usage, checkout, the Stripe webhook,
  // and the console's billing controls. Absent: none of it registers and
  // nothing is gated.
  readonly billing?:
    Omit<BillingRoutesDependencies, "authenticator" | "resolver"> | undefined;
  readonly adminBilling?:
    | Omit<
        AdminBillingRoutesDependencies,
        "authenticator" | "resolver" | "admin"
      >
    | undefined;
  // end BILLING block
  /** ADR 0023: founders' Connection Requests. Absent: those routes do not register. */
  readonly connections?:
    NetworkInterestRoutesDependencies["connections"] | undefined;
  /** A gateway's submitted applications, for its organisation. */
  readonly gateqInbox?: GateQRoutesDependencies["inbox"] | undefined;
  /** CRM record: GateQ applications linked to one canonical relationship. */
  readonly gateqRelationshipApplications?: NetworkInterestRoutesDependencies["gateqApplications"];
  readonly gateqMaterials?: GateQRoutesDependencies["materials"] | undefined;
  readonly gateqMaterialSelection?:
    GateQRoutesDependencies["materialSelection"] | undefined;
  /** Live D5: a signed-in founder's start reopens their own draft. */
  readonly gateqAccountStart?: GateQRoutesDependencies["accountStart"];
  /** GateQ slice 1: a signed-in founder's application contact. */
  readonly gateqApplicationContact?:
    GateQRoutesDependencies["applicationContact"] | undefined;
  readonly gateqInboxService?:
    GateQRoutesDependencies["inboxService"] | undefined;
  /** F3: find and claim a company; an investor's saved startup search. */
  readonly companyClaims?: CompanyClaims | undefined;
  readonly gateqUnicornPotential?: GateQRoutesDependencies["unicornPotential"];
  readonly gateqMyApplications?: GateQRoutesDependencies["myApplications"];
  /** Q.05: published gates for the founder's own company. */
  readonly gateqInvestorGates?: GateQRoutesDependencies["investorGates"];
  readonly startupAlerts?: StartupAlerts | undefined;
  /** F4: the inbox as the declared actions reach it (ADR 0040). */
  readonly gateqInboxActions?: AppActionPorts["gateqInbox"];
  readonly gateqPublicReplyPromise?:
    GateQRoutesDependencies["publicReplyPromise"] | undefined;
  /** P7: an investor's mandate read into DRAFT gateway rules (ADR 0040 port). */
  readonly gateqPolicyExtraction?: GateQPolicyExtractionPort | undefined;
  /** CQ-GATE-001: the investor organisation's inbound gateway. */
  readonly gateq?: GateQRoutesDependencies["gateq"] | undefined;
  /** The public gateway page's card-scoped organisation images. */
  readonly gateqPublicImages?: GateQRoutesDependencies["publicImages"];
  /** B6: the organisation's own brand colour for the public gateway page. */
  readonly gateqPublicAccent?: GateQRoutesDependencies["publicAccent"];
  /** B7: the sites allowed to frame the public gateway's embed. */
  readonly gateqPublicEmbedOrigins?: GateQRoutesDependencies["publicEmbedOrigins"];
  /** Brand from website: the open gateway's chosen name, logo and logo bytes. */
  readonly gateqPublicBrand?: GateQRoutesDependencies["publicBrand"];
  readonly gateqPublicLogo?: GateQRoutesDependencies["publicLogo"];
  /** B6/B7: reading a gateway's appearance for its settings. */
  readonly gateqGatewayAppearance?: GateQRoutesDependencies["gatewayAppearance"];
  /** The saved logo for the gateway's own people, open or paused. */
  readonly gateqGatewayAppearanceLogo?: GateQRoutesDependencies["gatewayAppearanceLogo"];
  /** B6/B7: the gateway's administration as the declared actions reach it. */
  readonly gateqGatewayAdmin?: AppActionPorts["gateqGatewayAdmin"];
  /** Their organisation's own gateway, opened and its rules published. */
  readonly gateqOwnGateway?: GateqOwnGatewayModule | undefined;
  /** CQ-GATE-002: the public applicant surface. Anonymous by design. */
  readonly gateqApply?: GateQApplyRoutesDependencies | undefined;
  /** C3: the GateQ video interview session and its provider bridge. */
  readonly gateqVideo?: GateqVideoRoutesDependencies | undefined;
  /** The GateQ voice-only interview session and its speech bridge. */
  readonly gateqVoice?: GateqVoiceRoutesDependencies | undefined;
  /** B12: the applicant's interview modes (permitted, available, why not). */
  readonly gateqInterviewModes?:
    GateqInterviewModesRoutesDependencies | undefined;
  readonly taxonomy?: TaxonomyRoutesDependencies["taxonomy"] | undefined;
  readonly onboarding?: OnboardingRoutesDependencies["onboarding"] | undefined;
  readonly onboardingNudges?: OnboardingRoutesDependencies["nudges"];
  readonly onboardingCoverage?: OnboardingRoutesDependencies["coverage"];
  readonly evidence?: DocumentRoutesDependencies["evidence"] | undefined;
  /** P3: the owner's own file, a short-lived link (needs storage). */
  readonly documentFileLink?: DocumentRoutesDependencies["fileLink"];
  readonly publishedFigures?: DocumentRoutesDependencies["publishedFigures"];
  readonly media?: MediaRoutesDependencies["media"] | undefined;
  /** CQ-VERIFY-001: a founder asks and reads; nothing here decides. */
  readonly verification?:
    VerificationRoutesDependencies["verification"] | undefined;
  /** V1: each verification provider's connection, read from its keys. */
  readonly verificationProviders?:
    VerificationRoutesDependencies["providers"] | undefined;
  /** CQ-BIZ-003: the visibility control centre. */
  readonly visibility?: VisibilityRoutesDependencies["visibility"] | undefined;
  /** BIZ-007: a person's own connected Gmail and reply push. */
  /** Inbound email (Postmark): the person's Q address and the webhook. */
  readonly inboundEmail?:
    | Pick<InboundEmailRoutesDependencies, "inboundEmail" | "webhookSecret">
    | undefined;
  readonly integrations?:
    | Pick<IntegrationRoutesDependencies, "integrations" | "webOrigin" | "push">
    | undefined;
  /** R34: relationship chat. Absent: no chat route registers. */
  readonly chat?: ChatRoutesDependencies["chat"] | undefined;
  /** R34 safety: block, unblock, report. Registers only beside `chat`. */
  readonly chatSafety?: ChatRoutesDependencies["safety"] | undefined;
  /** BIZ-008: meetings, reminders, notifications. Absent: none register. */
  readonly schedule?: ScheduleRoutesDependencies["schedule"] | undefined;
  /** O1: the shared "still needed" read for the Needs you list and count. */
  readonly needsYou?: ScheduleRoutesDependencies["needsYou"] | undefined;
  /** D: meeting time proposals (the app actions' port). */
  readonly proposals?: MeetingProposalPort | undefined;
  /** AUTO: Web Push subscriptions and notification settings. */
  readonly push?:
    | Pick<PushRoutesDependencies, "subscriptions" | "publicKey" | "devices">
    | undefined;
  /** BIZ-004: handles and the Q Card. Absent: no card or /@handle route. */
  readonly publicIdentity?:
    QCardRoutesDependencies["publicIdentity"] | undefined;
  /** Profile photos and covers. Absent: no image routes register. */
  readonly profileImages?:
    ProfileImageRoutesDependencies["profileImages"] | undefined;
  /** What Q remembers: the person's own correction (ADR 0012). */
  readonly memoryCorrection?: AppActionPorts["memoryCorrection"] | undefined;
  /** WORK-58: pause/resume their own instruction, set a suggestion aside. */
  readonly qWork?: QWorkPagePort | undefined;
  /** Recovery D6: stop one of Q's approved jobs. */
  readonly workforceJobs?: WorkforceJobPort | undefined;
  /**
   * Pictures of the people and organisations a list names (founder
   * decision 2026-10-04). Absent: those lists read as initials.
   */
  readonly namedPhotos?: NamedPhotos | undefined;
  /** P14 item 7: a platform admin publishes an unclaimed company's profile. */
  readonly adminPublishCompany?: PlatformCompanyPublishing | undefined;
};

/**
 * Build the API without binding a port.
 *
 * Separating composition from process startup lets tests drive real HTTP
 * behaviour through fastify.inject() instead of opening sockets, which is what
 * makes the error contract testable at all.
 */
export function createApp(
  config: ApiConfig,
  security: ApiSecurityDependencies,
  modules: ApiModules = {},
): {
  readonly app: FastifyInstance;
  readonly logger: Logger;
} {
  const identity = apiServiceIdentity(config);

  const logger = createLogger(identity, {
    level: config.observability.logLevel,
  });

  // Fastify owns its own request logging, so it is given the same underlying
  // instance rather than running a second logger with different fields.
  //
  // Typed as FastifyBaseLogger rather than the concrete pino Logger: handing
  // Fastify the narrower type specialises its logger generic, which would make
  // this instance incompatible with plain FastifyInstance everywhere else.
  const frameworkLogger: FastifyBaseLogger = createFrameworkLogger(identity, {
    level: config.observability.logLevel,
  });

  const app = Fastify({
    loggerInstance: frameworkLogger,
    // One request identifier for the whole platform. Fastify's default counter
    // is replaced by the observability generator so the id in a log line, the
    // X-Request-Id header and a problem body's requestId are the same value.
    //
    // A client-supplied X-Request-Id is deliberately ignored: an inbound header
    // is untrusted input, and accepting it would let a caller forge or collide
    // with another request's identity in the logs.
    genReqId: () => createRequestId(),
  });

  registerProblemHandling(app, logger);
  registerRequestTiming(app);
  // W1-B: requests and server errors over the last 15 minutes, counts
  // only, for the readiness answer (the console and the workers' check).
  const traffic = createTrafficCounter();
  app.addHook("onResponse", (request, reply, done) => {
    if (!request.url.startsWith("/health/")) traffic.record(reply.statusCode);
    done();
  });
  // W1-A: the general rate limit, before every route (health aside).
  registerGeneralRateLimit(
    app,
    config.rateLimit ?? DEFAULT_GENERAL_RATE_LIMITS,
  );

  // Liveness and readiness are split per doc 21 (74-77): liveness proves the
  // process is alive and performs no dependency checks. Readiness asks the
  // database (audit DEF-A4): Railway's healthcheck gates a deploy's cut-over
  // on it, and a static "ok" let a release go live with no database. The
  // answer names the failure kind only, never a host, version or message.
  app.get("/health/live", () => ({ status: "ok", service: SERVICE_NAME }));

  app.get("/health/ready", async (_request, reply) => {
    const database =
      modules.healthProbes === undefined
        ? undefined
        : await modules.healthProbes.database();
    const body = {
      service: SERVICE_NAME,
      environment: config.runtime.deploymentEnvironment,
      contracts: CONTRACTS_VERSION,
      // W1-B: counts only, never a route, a person or a message.
      traffic: traffic.read(),
      // W2-C step 3: RLS shadow counts per schema; counts only.
      ...(modules.healthProbes?.rlsShadow === undefined
        ? {}
        : { rlsShadow: modules.healthProbes.rlsShadow() }),
      checks: {
        database:
          database === undefined
            ? "NOT_CHECKED"
            : database.reachable
              ? "OK"
              : database.failure,
      },
    };
    if (database !== undefined && !database.reachable) {
      logger.warn(
        { check: "database", failure: database.failure },
        "not ready",
      );
      return reply.code(503).send({ status: "unavailable", ...body });
    }
    return { status: "ok", ...body };
  });

  registerMeRoute(app, security);

  if (modules.dataRights !== undefined) {
    registerDataRightsRoutes(app, {
      authenticator: security.authenticator,
      identities: security.identities,
      dataRights: modules.dataRights,
      freshTokens: modules.adminFreshTokens,
      freshAuthenticationOf,
    });
  }

  if (modules.organisations !== undefined) {
    registerOrganisationRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      organisations: modules.organisations,
    });
  }

  if (modules.companies !== undefined) {
    registerCompanyRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      companies: modules.companies,
      pitches: modules.companyPitches,
      networkView: modules.companyNetworkView,
      watchesAsInvestor: modules.watchesAsInvestor,
      sectorDeclared: modules.companySectorDeclared,
    });
    registerCompanyTeamRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      companies: modules.companies,
    });
    if (modules.companyProfile !== undefined) {
      registerCompanyProfileRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        companies: modules.companies,
        pitches: modules.companyPitches,
        networkView: modules.companyNetworkView,
        profile: modules.companyProfile,
      });
    }
  }

  if (modules.investors !== undefined) {
    registerInvestorRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      investors: modules.investors,
    });
    registerInvestorMandateRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      investors: modules.investors,
      taxonomyNodes:
        modules.taxonomy && taxonomyNodesFrom(modules.taxonomy.query),
    });
  }

  // Discovery (doc 19): the slate both sides read. Registered on its own
  // because it belongs to neither the company nor the investor context.
  if (modules.discovery !== undefined) {
    registerDiscoveryRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      discovery: modules.discovery.discovery,
      slates: modules.discovery.slates,
      pitches: modules.discovery.pitches,
      feedSummaries: modules.discovery.feedSummaries,
      interactions: modules.discovery.interactions,
      networkPitches: modules.discovery.networkPitches,
      networkCompany: modules.discovery.networkCompany,
      investorImages: modules.discovery.investorImages,
      yourCompanies: modules.discovery.yourCompanies,
      mayPlay: modules.discovery.mayPlay,
      founderFacts: modules.discovery.founderFacts,
      namedPhotos: modules.namedPhotos,
      investorGates: modules.gateqInvestorGates,
      ...(modules.publicIdentity === undefined
        ? {}
        : {
            investorCard: investorCardReader(modules.publicIdentity),
            investorCards: investorCardsReader(modules.publicIdentity),
          }),
    });
    if (modules.discovery.explore !== undefined) {
      registerExploreRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        explore: modules.discovery.explore,
        searchCompanies: modules.discovery.exploreCompanies,
      });
    }
    if (modules.discovery.interactions !== undefined) {
      registerRecommendationInteractionRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        interactions: modules.discovery.interactions,
        previews: modules.discovery.savedPreviews,
      });
    }
  }

  // ETIQUETTE block (ADR 0050): reading one's own guide, and the console's
  // house guide (its writes need a platform admin with step-up).
  if (modules.etiquette !== undefined) {
    const adminStore = modules.etiquette.adminStore;
    registerEtiquetteRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      guides: modules.etiquette.guides,
      ...(modules.etiquette.organisation === undefined
        ? {}
        : { organisation: modules.etiquette.organisation }),
      ...(modules.admin === undefined || adminStore === undefined
        ? {}
        : { admin: { platform: modules.admin, store: adminStore } }),
    });
  }

  // G1/G2: the team page's reads; its changes are declared actions below.
  if (modules.team !== undefined) {
    registerTeamRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      identities: security.identities,
      team: modules.team,
      namedPhotos: modules.namedPhotos,
    });
  }

  // Organisation administration reads (capabilities, activity, members).
  if (modules.organisationAdmin !== undefined) {
    registerOrganisationAdminRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      organisationAdmin: modules.organisationAdmin,
    });
  }

  // ADR 0040 (Proposed): the routes of the app's declared actions, each on
  // its own path, through the services composed above.
  const push = modules.push;
  registerAppActionRoutes(app, {
    authenticator: security.authenticator,
    resolver: security.resolver,
    // The video provider's failures, as the pitch routes always answered.
    problemOf: mediaProviderProblem,
    audit: modules.screenActionAudit,
    ports: {
      ...(modules.media === undefined ? {} : { media: modules.media }),
      ...(modules.companies === undefined
        ? {}
        : { companies: modules.companies }),
      ...(modules.investors === undefined
        ? {}
        : { investors: modules.investors }),
      ...(modules.publicIdentity === undefined
        ? {}
        : { publicIdentity: modules.publicIdentity }),
      ...(modules.companyPitches === undefined
        ? {}
        : {
            companyPitch: async (companyId: string) => {
              const pitch = (
                await modules.companyPitches?.findDiscoverablePitches([
                  companyId,
                ])
              )?.get(companyId);
              return pitch === undefined ? null : pitchSummary(pitch);
            },
          }),
      // Q Workspace §8: the person's own viewing visibility.
      ...(modules.engagement === undefined
        ? {}
        : { viewingPrivacy: modules.engagement.engagement }),
      ...(modules.discovery?.interactions === undefined
        ? {}
        : {
            // Q Workspace §8 A6: a new save tells the company's founders.
            interactions:
              modules.engagementNotices === undefined
                ? modules.discovery.interactions
                : {
                    decide: noticeSaves(
                      modules.discovery.interactions.decide,
                      modules.engagementNotices,
                    ),
                  },
          }),
      ...(modules.capital === undefined ? {} : { capital: modules.capital }),
      ...(modules.visibility === undefined
        ? {}
        : { visibility: modules.visibility }),
      ...(modules.interests === undefined
        ? {}
        : { interests: modules.interests }),
      ...(modules.interests?.relationshipViews === undefined
        ? {}
        : { relationshipViews: modules.interests.relationshipViews }),
      ...(modules.interests?.relationshipNotes === undefined
        ? {}
        : { relationshipNotes: modules.interests.relationshipNotes }),
      ...(modules.interests?.relationshipSideDetails === undefined
        ? {}
        : {
            relationshipSideDetails: modules.interests.relationshipSideDetails,
          }),
      ...(modules.connections === undefined
        ? {}
        : { connections: modules.connections }),
      ...(modules.outcomes === undefined ? {} : { outcomes: modules.outcomes }),
      ...(modules.deal === undefined ? {} : { deal: modules.deal }),
      ...(modules.commitments === undefined
        ? {}
        : { commitments: modules.commitments }),
      ...(modules.board === undefined ? {} : { board: modules.board }),
      ...(modules.pipelineImport === undefined
        ? {}
        : { pipelineImport: modules.pipelineImport }),
      ...(modules.capitalRounds === undefined
        ? {}
        : { capitalRounds: modules.capitalRounds }),
      ...(modules.diligence === undefined
        ? {}
        : { diligence: modules.diligence }),
      ...(modules.dataRoom === undefined ? {} : { dataRoom: modules.dataRoom }),
      ...(modules.founderRequests === undefined
        ? {}
        : { founderRequests: modules.founderRequests }),
      ...(modules.readiness === undefined
        ? {}
        : { readiness: modules.readiness }),
      ...(modules.companyDeck === undefined
        ? {}
        : { companyDeck: modules.companyDeck }),
      ...(modules.chat === undefined ? {} : { chat: modules.chat }),
      ...(modules.schedule === undefined ? {} : { schedule: modules.schedule }),
      ...(modules.proposals === undefined
        ? {}
        : { proposals: modules.proposals }),
      ...(modules.media === undefined ? {} : { pitchUploads: modules.media }),
      ...(modules.profileImages === undefined
        ? {}
        : { profileImages: modules.profileImages }),
      ...(modules.memoryCorrection === undefined
        ? {}
        : { memoryCorrection: modules.memoryCorrection }),
      ...(modules.dataRights === undefined
        ? {}
        : { dataExports: dataExportPort(modules.dataRights) }),
      ...(push === undefined
        ? {}
        : {
            notificationSettings: {
              settings: (actor) => push.subscriptions.settings(actor),
              saveSettings: (actor, input) =>
                push.subscriptions.saveSettings(actor, input),
              pushAvailable: push.publicKey !== null,
            },
          }),
      ...(modules.integrations === undefined
        ? {}
        : { google: modules.integrations.integrations }),
      ...(modules.inboundEmail === undefined
        ? {}
        : { inboundEmail: modules.inboundEmail.inboundEmail }),
      ...(modules.verification === undefined
        ? {}
        : { verification: modules.verification }),
      // The person's side of reviews registers with KYB (ADMIN-3).
      ...(modules.admin === undefined || modules.kyb === undefined
        ? {}
        : { reviews: modules.admin, kyb: modules.kyb }),
      ...(modules.evidence === undefined
        ? {}
        : {
            documentUploads: modules.evidence,
            documentUploadLimits: {
              maxBytes: config.public.documentUploadMaxBytes,
              allowedMimeTypes: ADMISSIBLE_MIME_TYPES,
            },
          }),
      ...(modules.chatSafety === undefined
        ? {}
        : { chatSafety: modules.chatSafety }),
      ...(modules.evidence === undefined
        ? {}
        : {
            deckAudience: deckAudiencePort(modules.evidence),
            documentChanges: documentChangePort(modules.evidence),
            // A founder withdraws one of their company's claims: Evidence
            // authorises (their organisation's subject, evidence.record).
            claimWithdrawals: modules.evidence,
            figureContradictions: modules.evidence,
            figurePublications: modules.evidence,
          }),
      ...(modules.qWork === undefined ? {} : { qWork: modules.qWork }),
      ...(modules.workforceJobs === undefined
        ? {}
        : { workforceJobs: modules.workforceJobs }),
      ...(modules.etiquette === undefined
        ? {}
        : {
            etiquetteGuides: modules.etiquette.guides,
            ...(modules.etiquette.organisation === undefined
              ? {}
              : { organisationEtiquette: modules.etiquette.organisation }),
          }),
      ...(modules.gateqPolicyExtraction === undefined
        ? {}
        : { gateqPolicyExtraction: modules.gateqPolicyExtraction }),
      ...(modules.team === undefined ? {} : { team: modules.team }),
      ...(modules.gateqInboxActions === undefined
        ? {}
        : { gateqInbox: modules.gateqInboxActions }),
      ...(modules.gateqGatewayAdmin === undefined
        ? {}
        : { gateqGatewayAdmin: modules.gateqGatewayAdmin }),
      ...(modules.gateqOwnGateway === undefined
        ? {}
        : { gateqOwnGateway: modules.gateqOwnGateway }),
      // B12: a draft's interview options (GateQ authorises on its row).
      ...(modules.gateq === undefined
        ? {}
        : {
            gateqInterviewOptions: gateqInterviewOptionsPort({
              gateq: modules.gateq,
              entitlements: modules.billing?.entitlements,
            }),
          }),
      ...(modules.companyClaims === undefined
        ? {}
        : { companyClaims: modules.companyClaims }),
      ...(modules.startupAlerts === undefined
        ? {}
        : { startupAlerts: modules.startupAlerts }),
    },
  });
  // ADR 0040: person-scoped routes (onboarding), under the onboarding actor.
  registerPersonActionRoutes(app, {
    authenticator: security.authenticator,
    resolver: security.resolver,
    identities: security.identities,
    ports: {
      ...(modules.onboarding === undefined
        ? {}
        : { onboarding: modules.onboarding }),
      ...(modules.onboardingNudges === undefined
        ? {}
        : { onboardingNudges: modules.onboardingNudges }),
      ...(security.people === undefined ? {} : { people: security.people }),
      ...(modules.team === undefined ? {} : { team: modules.team }),
      // F2 (2026-10-08): a newcomer claims their company before having an
      // organisation of their own.
      ...(modules.companyClaims === undefined
        ? {}
        : { companyClaims: modules.companyClaims }),
    },
  });

  if (modules.admin !== undefined) {
    registerAdminRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      identities: security.identities,
      admin: modules.admin,
      freshTokens: modules.adminFreshTokens,
      decideVerification: modules.adminVerificationDecider,
      closeKyb: modules.adminCloseKyb,
      kybDownload: modules.adminKybDownload,
      companyClaims: modules.companyClaims,
      admitClaim: modules.team?.admitClaim,
      publishCompany: modules.adminPublishCompany,
    });
    // ADMIN-3 block: the person's side of reviews and KYB.
    if (modules.kyb !== undefined) {
      registerReviewsKybRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        reviews: modules.admin,
        kyb: modules.kyb,
      });
    }
    // end ADMIN-3 block
    // BILLING block
    // P5 block: brand theming
    if (modules.brand !== undefined) {
      registerBrandThemeRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        admin: modules.admin,
        brand: modules.brand,
      });
    }
    // end P5 block
    if (modules.siteContent !== undefined) {
      registerSiteContentRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        admin: modules.admin,
        ...modules.siteContent,
      });
    }
    if (modules.adminBilling !== undefined) {
      registerAdminBillingRoutes(app, {
        authenticator: security.authenticator,
        resolver: security.resolver,
        admin: modules.admin,
        ...modules.adminBilling,
      });
    }
    // end BILLING block
  }

  // BILLING block
  if (modules.billing !== undefined) {
    registerBillingRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      ...modules.billing,
    });
  }
  // end BILLING block

  // ADMIN block
  if (modules.results !== undefined) {
    registerResultsRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      results: modules.results,
    });
  }
  // end ADMIN block

  // ANALYTICS block (Q Workspace §8)
  if (modules.engagement !== undefined) {
    registerEngagementRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      ...modules.engagement,
    });
  }
  // end ANALYTICS block

  if (modules.readiness !== undefined) {
    registerReadinessRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      readiness: modules.readiness,
    });
  }

  if (modules.deal !== undefined) {
    registerDealCloseRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      deal: modules.deal,
    });
  }

  if (modules.board !== undefined) {
    registerBoardRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      board: modules.board,
    });
  }

  if (modules.commitments !== undefined) {
    registerCommitmentRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      commitments: modules.commitments,
      capital: modules.capital,
      capitalRounds: modules.capitalRounds,
    });
  }

  // Overnight A3-A7: the profile's data room, deck and founder pages (reads;
  // their changes are declared app actions above).
  if (modules.dataRoom !== undefined && modules.companyDeck !== undefined) {
    registerCompanyMaterialRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      dataRoom: modules.dataRoom,
      companyDeck: modules.companyDeck,
      founderPerson: modules.founderPerson,
      founderPeople: modules.founderPeople,
      founderRequests: modules.founderRequests,
    });
  }

  // Express Interest (CQ-NET-010): the relationship spine's one command.
  // Separate from discovery's Save/Pass on purpose: Interest ≠ Save.
  if (modules.interests !== undefined) {
    registerNetworkInterestRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      interests: modules.interests,
      connections: modules.connections,
      fitScores: createQFitScores({ baseUrl: config.public.qApiBaseUrl }),
      outcomes: modules.outcomes,
      diligence: modules.diligence,
      namedPhotos: modules.namedPhotos,
      investorViews: incomingInvestorViews(modules),
      gateqApplications: modules.gateqRelationshipApplications,
      pipelineProspects: modules.pipelineImport?.prospects,
      // R1: the Relationship Brief over the same services as the screens.
      // Without chat or schedule composed, those sources read UNAVAILABLE.
      briefSources:
        modules.chat !== undefined && modules.schedule !== undefined
          ? createRelationshipBriefSources({
              chat: modules.chat,
              schedule: modules.schedule,
              diligence: modules.diligence,
            })
          : undefined,
      briefBatchSources:
        modules.chat !== undefined && modules.schedule !== undefined
          ? createRelationshipBriefBatchSources({
              chat: modules.chat,
              schedule: modules.schedule,
              diligence: modules.diligence,
            })
          : undefined,
    });
    // Mobile (2026-12-04): the list cards' facts, composed by the Network
    // context over the routes above, as the caller.
    registerRelationshipDigestRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
    });
    // Mobile (5 Dec 2026): one relationship's record from either side.
    registerRelationshipRecordRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
    });
    registerRelationshipNeedsYouRoutes(app, security);
  }

  // Relationship chat (R34): the thread on a connected relationship.
  if (modules.chat !== undefined) {
    registerChatRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      chat: modules.chat,
      safety: modules.chatSafety,
    });
  }

  // Meetings, reminders and notifications (BIZ-008).
  if (modules.schedule !== undefined) {
    registerScheduleRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      schedule: modules.schedule,
      namedPhotos: modules.namedPhotos,
      needsYou: modules.needsYou,
    });
  }

  // AUTO block (ADR 0030): Web Push and notification settings.
  if (modules.push !== undefined) {
    registerPushRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      ...modules.push,
    });
  }

  // GateQ (CQ-GATE-001): the organisation's front door. Its own prefix,
  // because a gateway belongs to neither the company nor the discovery
  // context, and its public route is the one anonymous surface here.
  if (modules.gateq !== undefined) {
    registerGateQRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      gateq: modules.gateq,
      inbox: modules.gateqInbox,
      materials: modules.gateqMaterials,
      materialSelection: modules.gateqMaterialSelection,
      applicationContact: modules.gateqApplicationContact,
      accountStart: modules.gateqAccountStart,
      inboxService: modules.gateqInboxService,
      claimable: modules.companyClaims?.search,
      identities: security.identities,
      claims: modules.companyClaims,
      myApplications: modules.gateqMyApplications,
      unicornPotential: modules.gateqUnicornPotential,
      investorGates: modules.gateqInvestorGates,
      publicReplyPromise: modules.gateqPublicReplyPromise,
      entitlements: modules.billing?.entitlements,
      publicImages: modules.gateqPublicImages,
      publicAccent: modules.gateqPublicAccent,
      publicEmbedOrigins: modules.gateqPublicEmbedOrigins,
      publicBrand: modules.gateqPublicBrand,
      publicLogo: modules.gateqPublicLogo,
      gatewayAppearance: modules.gateqGatewayAppearance,
      gatewayAppearanceLogo: modules.gateqGatewayAppearanceLogo,
    });
    // B12: a draft's interview options and the video interview plan.
    registerGateqInterviewOptionsRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      gateq: modules.gateq,
      entitlements: modules.billing?.entitlements,
    });
    // Mobile page loaders item 15: the GateQ pages' reads.
    registerGateqOwnReadRoutes(app, {
      ...security,
      ownGateway: modules.gateqOwnGateway,
      meContext: createQMeContextRead({ baseUrl: config.public.qApiBaseUrl }),
    });
  }

  // The applicant side (CQ-GATE-002). Registered separately from the
  // configuration routes because it carries no actor at all: a stranger
  // holding a link is the whole audience.
  if (modules.gateqApply !== undefined) {
    registerGateQApplyRoutes(app, modules.gateqApply);
  }
  if (modules.gateqVideo !== undefined) {
    registerGateqVideoRoutes(app, modules.gateqVideo);
  }
  if (modules.gateqVoice !== undefined) {
    registerGateqVoiceRoutes(app, modules.gateqVoice);
  }
  if (modules.gateqInterviewModes !== undefined) {
    registerGateqInterviewModesRoutes(app, modules.gateqInterviewModes);
  }

  // Handles and the Q Card (BIZ-004): the owner's card routes and the two
  // anonymous reads behind /@handle and the QR redirect.
  if (modules.publicIdentity !== undefined) {
    registerQCardRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      identities: security.identities,
      publicIdentity: modules.publicIdentity,
    });
  }

  if (modules.profileImages !== undefined) {
    registerProfileImageRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      profileImages: modules.profileImages,
    });
  }

  if (modules.capital !== undefined) {
    registerCapitalObjectiveRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      capital: modules.capital,
    });
  }

  if (modules.taxonomy !== undefined) {
    registerTaxonomyRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      identities: security.identities,
      taxonomy: modules.taxonomy,
    });
  }
  // Mobile loaders item 10: the profile's onboarding answers.
  registerProfileAnswersRoutes(app, {
    ...security,
    taxonomyNodes:
      modules.taxonomy === undefined
        ? undefined
        : taxonomyNodesFrom(modules.taxonomy.query),
  });

  // Onboarding works before a person belongs to an organisation, so its
  // routes resolve the Person identity as well as the optional context.
  if (modules.onboarding !== undefined) {
    registerOnboardingRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      identities: security.identities,
      onboarding: modules.onboarding,
      nudges: modules.onboardingNudges,
      coverage: modules.onboardingCoverage,
      // One Q (QX-004 core gate). The conversational turn belongs to the
      // interviewer in q-api; this service carries it there and adapts the
      // answer into the shape the onboarding screen already reads.
      qInterview:
        config.public.qApiBaseUrl === undefined
          ? undefined
          : createQInterviewClient({ baseUrl: config.public.qApiBaseUrl }),
    });
  }

  // Documents register only when the Evidence module is composed. Without
  // a storage credential the upload boundary is closed, not open.
  if (modules.evidence !== undefined) {
    registerDocumentRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      evidence: modules.evidence,
      ...(modules.documentFileLink === undefined
        ? {}
        : { fileLink: modules.documentFileLink }),
      publishedFigures: modules.publishedFigures,
    });
  }

  // Pitch media registers only when the Media module is composed. It
  // creates records, never uploads: no provider integration exists yet.
  if (modules.media !== undefined) {
    registerMediaRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      media: modules.media,
    });
    // Provider deliveries (CQ-MEDIA-012). Registered with the Media module
    // because they act on its records; authenticated by signature, not by
    // a person. Without a signing secret the route answers 503 — a closed
    // door, never an open one.
    registerMediaWebhookRoutes(app, {
      media: modules.media,
      cloudflareStreamWebhookSecret:
        config.secrets.videoProviders.cloudflareStreamWebhookSecret?.reveal(),
    });
  }

  if (modules.verification !== undefined) {
    registerVerificationRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      verification: modules.verification,
      providers: modules.verificationProviders,
    });
  }

  if (modules.integrations !== undefined) {
    registerIntegrationRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      ...modules.integrations,
    });
  }

  // Inbound email: the webhook's authority is basic auth in the hook URL;
  // without its secret it answers 503 -- a closed door, never an open one.
  if (modules.inboundEmail !== undefined) {
    registerInboundEmailRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      ...modules.inboundEmail,
    });
  }

  if (modules.visibility !== undefined) {
    registerVisibilityRoutes(app, {
      authenticator: security.authenticator,
      resolver: security.resolver,
      visibility: modules.visibility,
    });
  }

  return { app, logger };
}

/** Audit item 3: the inbox's investors as Discover shows them to a founder. */
function incomingInvestorViews(
  modules: ApiModules,
): NetworkInterestRoutesDependencies["investorViews"] {
  const findInvestors = modules.discovery?.discovery.findInvestors;
  if (findInvestors === undefined) return undefined;
  return incomingInterestInvestorViews({
    findInvestors,
    investorGates: modules.gateqInvestorGates,
    founderFacts: modules.discovery?.founderFacts,
    ...(modules.publicIdentity === undefined
      ? {}
      : {
          investorCard: investorCardReader(modules.publicIdentity),
          investorCards: investorCardsReader(modules.publicIdentity),
        }),
  });
}

/** Many investors' Q Cards at once, as a participant sees them. */
function investorCardsReader(
  publicIdentity: QCardRoutesDependencies["publicIdentity"],
):
  | ((
      investorOrganisationIds: readonly string[],
    ) => Promise<ReadonlyMap<string, PublicCardDto>>)
  | undefined {
  const many = publicIdentity.cardsForSubjects;
  return many === undefined
    ? undefined
    : (investorOrganisationIds) =>
        many({
          subjectType: "INVESTOR_ORGANISATION",
          subjectIds: investorOrganisationIds,
          audience: "PARTICIPANT",
        });
}

/** A founder-side read of an investor's Q Card, as a participant sees it. */
function investorCardReader(
  publicIdentity: QCardRoutesDependencies["publicIdentity"],
): (
  investorOrganisationId: string,
) => ReturnType<QCardRoutesDependencies["publicIdentity"]["cardForSubject"]> {
  return (investorOrganisationId) =>
    publicIdentity.cardForSubject({
      subject: {
        subjectType: "INVESTOR_ORGANISATION",
        subjectId: investorOrganisationId,
      },
      audience: "PARTICIPANT",
    });
}
