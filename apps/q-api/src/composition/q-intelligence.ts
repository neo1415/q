import type { EtiquetteGuides } from "@capital-q/q-core";
import { APP_ACTIONS, appActionToolNames } from "@capital-q/app-actions";
import {
  loadEmbeddingConfig,
  type EmbeddingConfig,
} from "@capital-q/config/embeddings";
import type { DatabaseExecutor, TransactionManager } from "@capital-q/database";
import { createPostgresCompanyKnowledge } from "@capital-q/discovery";
import type { ActorContext } from "@capital-q/security";
import type { QEntitlementPort } from "@capital-q/q-tools";
import { createPostgresContextEpochReader } from "@capital-q/security/postgres";
import type { ModelGateway } from "@capital-q/model-gateway";
import type {
  ConversationEvidence,
  ReadCache,
} from "@capital-q/model-gateway/q";
import {
  createModelGatewayQAnswer,
  createQNavigationDecider,
  createQPageMoves,
  runSituation,
  createConversationRecall,
  createContextFollowUp,
  createQTurnReader,
  createSmallTalkReply,
  createCallPrepWriter,
  createTurnSkimmer,
  type QArtifactReviser,
  type QReceiptPort,
  type ClearCheck,
  type QProfileUpdateNotebook,
  type QUserStatementRecorder,
  type QMemoryRecall,
  type QOnboardingNudgePort,
  type QOwnOnboardingPort,
  type ModelGatewayQAnswerDependencies,
} from "@capital-q/model-gateway/q";
import type {
  ArrivalSnapshot,
  ModelDataPosture,
  ModelSensitivity,
  QLanguageCode,
} from "@capital-q/contracts";
import type { Logger } from "@capital-q/observability";
import {
  createEmbeddingService,
  createLocalTeiEmbeddingProvider,
  createOpenAIEmbeddingProvider,
  QWEN3_EMBEDDING_CONFIGURATION,
  type EmbeddingService,
} from "@capital-q/q-embeddings";
import {
  createAuthorisedRetrievalService,
  createKnowledgeQueryService,
  createPostgresChunkHydration,
  createPostgresKnowledgeRepository,
  createPostgresLexicalSearch,
  createPostgresSemanticSearch,
  createQEvidenceRetrieval,
} from "@capital-q/q-knowledge";
import type {
  ContextFirewallPort,
  QAnswerPort,
  QAnswerRequest,
  QLiveDeltaBus,
  QRetrievalPort,
  QRuntimeRepositories,
  QToolPort,
} from "@capital-q/q-runtime";
import {
  createCompanyIntelligenceSpecialist,
  createToolResearchPort,
  createKnowledgeCompanyPort,
  createRetrievalEvidencePort,
  createSpecialistQAnswer,
  createToolCanonicalPort,
  createToolHandOverPort,
  createToolDelegationPort,
  createToolTeamJobPort,
  type QPlanJobPort,
  createPlanOfferLine,
  createToolReadinessLead,
  createToolAppActionPort,
  createNamedCompanyPort,
  createToolNameCandidatesPort,
  createToolOpenRecordPort,
  counterpartNavigationRecords,
  createOpenRecordNavigationResolver,
  createToolProfileGapsPort,
  createToolOwnMandatePort,
  createToolOwnRecordsPort,
  type ArtifactPreparation,
  type BoardKeeper,
  type PendingDecisionPort,
  type QVisibilityNotebook,
  type SpecialistQAnswerDependencies,
} from "@capital-q/q-specialists";
import { createAppActionArgumentReader } from "./app-action-arguments.js";
import { createPostgresAwaitingActions } from "./awaiting-actions.js";
import { createPostgresConversationCore } from "./conversation-core-state.js";
import {
  createPostgresConversationToolResults,
  withKeptToolResults,
} from "./conversation-tool-results.js";
import {
  createOwnMandateReads,
  createWorkingSnapshots,
} from "./working-snapshot.js";
import { createAppActionRouter } from "./app-action-router.js";
import { createProfileGapReader } from "./profile-gap-reader.js";

import { MANDATE_LABELS } from "./mandate-labels.js";
import { createCallPrepPort, type CallPrepSources } from "./call-prep.js";
import { createRunRoutingRecorder } from "./run-routing.js";

/**
 * Q's intelligence composition (CQ-C5-R1 §6-§12).
 *
 * The C5 checkpoint found that every Wave-5 capability was real, tested
 * and composed nowhere: `apps/q-api` wired `createUnconfiguredQRetrieval()`
 * and gave the answer seam no context port, so the deployed product
 * answered with zero authorised facts. This module is that gap closed.
 *
 * It builds one path and returns the two ports the orchestrator takes:
 *
 *   Context Firewall plan
 *     → retrieval seam        does this plan reach ANY source material?
 *     → answer seam           specialist if the question is a company
 *                             investigation, conversational otherwise
 *         → authorised context: canonical state (tools) → authorised
 *           Q Knowledge → authorised hybrid retrieval
 *         → Model Gateway
 *
 * Every read below is constrained by the plan the firewall produced, and
 * nothing here decides a permission: the tool registry authorises canonical
 * reads, and the knowledge and retrieval services each re-apply the plan's
 * envelope in SQL. Composition is all this file does — no business logic,
 * no query, no credential handed onward.
 *
 * The seams are exactly the ones the CQ-Q-020 developer smoke has been
 * exercising since that packet, with one deliberate difference: sensitivity
 * is `FROM_PLAN` here. The smoke may declare its inputs synthetic; a
 * production run may not, so provider eligibility is decided from the
 * plan's own ceiling before any provider is contacted.
 */

export type QIntelligenceDependencies = {
  readonly sql: DatabaseExecutor;
  /**
   * The answer seam's read cache, shared with the Approval Engine so an
   * approved action that executes for a person (the card's Approve, a
   * continuation) forgets what was read for them (live 2026-10-28: a
   * mandate re-read 7 s after its approved change said the old range).
   */
  readonly readCache?: ReadCache | undefined;
  /** RC3: a conversation's evidence for its short follow-ups. */
  readonly conversationEvidence?: ConversationEvidence | undefined;
  /**
   * Owner 2026-10-23: what a call with one named counterpart is prepared
   * from (the rehearsal's material, read as them). Absent: such a turn is
   * answered as before.
   */
  readonly callPrep?: Omit<CallPrepSources, "write"> | undefined;
  /**
   * Situation-first planning (S5, S6): a plan of their own starts the plan
   * job; their words to running work are filed as direction. Absent: such
   * a turn is answered as before.
   */
  readonly plan?: QPlanJobPort | undefined;
  /** W1: what Q told them on arrival, prepared for every turn of theirs. */
  readonly arrivalSnapshot?:
    | ((actor: QAnswerRequest["actor"]) => Promise<ArrivalSnapshot | null>)
    | undefined;
  /** RECOVERY (C's request): receipt facts of the person's recent UI acts. */
  readonly uiActReceipts?:
    ((actor: QAnswerRequest["actor"]) => readonly string[]) | undefined;
  /** Owner 2026-10-24: screen misses since Q's previous reply, said once. */
  readonly screenMisses?:
    | ((
        actor: QAnswerRequest["actor"],
        sinceMs: number | null,
      ) => readonly string[])
    | undefined;
  /**
   * Voice speculation (latency2): a spoken question's answer starts beside
   * the turn reader. `observe` hears whether each was adopted or cancelled
   * (the voice turn timing). Absent: no turn is speculated.
   */
  readonly speculation?:
    | {
        readonly observe?:
          | ((event: {
              readonly outcome: "ADOPTED" | "CANCELLED";
              readonly reason: string | null;
              readonly decidedAfterMs: number;
            }) => void)
          | undefined;
      }
    | undefined;
  readonly transactions: TransactionManager;
  readonly repositories: QRuntimeRepositories;
  /** The Safe Read tools, already composed. Canonical state is read through them. */
  readonly tools: QToolPort;
  /** Plans a relationship a hand-over names that the run's plan does not bind. */
  readonly firewall?: ContextFirewallPort | undefined;
  readonly gateway: ModelGateway;
  /**
   * What kind of material this deployment holds (doc 15 §62). Omitted
   * means REAL_CUSTOMER, which is every deployment that serves anybody.
   * A demo deployment that has attested its data is invented passes
   * SYNTHETIC_DEMO so free inference can carry the demo, exactly as §62
   * permits; the gateway still checks its own attestation before the
   * posture changes any route.
   */
  readonly dataPosture?: ModelDataPosture | undefined;
  /**
   * Query embeddings. Absent retrieves lexically and reports the
   * degradation; it never reaches for a paid embedding API instead.
   */
  readonly embeddings?: EmbeddingService | undefined;
  /**
   * Decision 99: with a hosted embedder, the strongest class its provider
   * may be sent (the gateway's reviewed record). A plan above it searches
   * lexically. Absent: a self-hosted runtime, no ceiling.
   */
  readonly queryEmbeddingCeiling?:
    (() => Promise<ModelSensitivity | null>) | undefined;
  /**
   * Records a person's statement about their own company as their claim
   * (CQ-Q-RESEARCH-001 §21). Absent means a proposed statement is not kept.
   */
  readonly statements?: QUserStatementRecorder | undefined;
  /** Where a requested profile change is noted for the action proposer (ADR 0011). */
  readonly profileUpdates?: QProfileUpdateNotebook | undefined;
  /** J7: whether a quote asks to clear a field, read by meaning. */
  readonly clearCheck?: ClearCheck | undefined;
  /**
   * Owner 2026-10-22: typed answers have their findings and cards written
   * by a second call beside them; input spend per turn roughly doubles.
   */
  readonly parallelExtras?: boolean | undefined;
  /**
   * A typed yes or no to a change waiting in the conversation, read by
   * DECISION_READER and acted on through the Approval Engine (founder
   * fixture #1; pending-decision.ts).
   */
  readonly pendingDecisions?: PendingDecisionPort | undefined;
  /**
   * Their relationships' counterpart names, for what a request is about.
   * Required (lead 2026-10-03, run 9b4ef8d1): a composition without it does
   * not compile, rather than quietly never widening the offer.
   */
  /** Still-waiting reminders deferred to after the engine's step. */
  readonly waitingLines?:
    | {
        readonly defer: (
          runId: string,
          waiting: { readonly line: string; readonly actionId: string },
        ) => void;
      }
    | undefined;
  readonly counterpartNames: (
    request: QAnswerRequest,
  ) => Promise<readonly string[]>;
  /**
   * Q Workspace W4 (DECISIONS 71): whether the page pane may MOVE on Q's
   * own decision. False (the default until the q-nav eval's gate holds,
   * plan §6): every MOVE is an OFFER. A config value, never a code change.
   */
  readonly navigationMovesAllowed?: boolean | undefined;
  /** A move to their pipeline says what is in it first (coordinator 10-23). */
  readonly destinationSummary?: SpecialistQAnswerDependencies["destinationSummary"];
  readonly diligenceSummary?: SpecialistQAnswerDependencies["diligenceSummary"];
  /** W4: a researched entity reachable by name (seed or own research). */
  readonly externalEntities?: SpecialistQAnswerDependencies["externalEntities"];
  /** Instant known-entity lookups: the warm prepared index, in memory. */
  readonly knownEntities?: SpecialistQAnswerDependencies["knownEntities"];
  /** Follow-ups about a prepared entity, composed by code (no web, no model). */
  readonly preparedFollowUp?: SpecialistQAnswerDependencies["preparedFollowUp"];
  /** What Capital Q remembers about the person, for the prompts (ADR 0012). */
  readonly memory?: QMemoryRecall | undefined;
  /** The person's own onboarding, for Home Q (CQ-QX-007). Absent: not read. */
  readonly ownOnboarding?: QOwnOnboardingPort | undefined;
  /** HQ-5: what their onboarding already declared, for discovery's gaps. */
  readonly discoveryCoverage?: SpecialistQAnswerDependencies["discoveryCoverage"];
  /** Setup reminders at a natural pause (founder directive 2026-09-27). */
  readonly onboardingNudge?: QOnboardingNudgePort | undefined;
  /** ADR 0050: the business etiquette guides in force for this person. */
  readonly etiquetteOf?:
    | ((who: {
        readonly tenantId: string;
        readonly userId: string;
        /** Decision 112: the organisation acted for; its guide applies. */
        readonly organisationId?: string | undefined;
      }) => Promise<EtiquetteGuides | null>)
    | undefined;
  /** Who Q is with each person (founder direction 2026-09-30). */
  readonly personalityOf?:
    | ((request: {
        readonly tenantId: string;
        readonly userId: string;
      }) => Promise<string | null>)
    | undefined;
  /** Multilingual Q: the language note for each person, or null. */
  readonly languageOf?: ModelGatewayQAnswerDependencies["languageOf"];
  /** Any language: Q's code-written words through the shared translation layer. */
  readonly localiseWords?: ModelGatewayQAnswerDependencies["localiseWords"];
  /** Multilingual Q: the person's chosen language, for code-written copy. */
  readonly languageCodeOf?:
    | ((actor: QAnswerRequest["actor"]) => Promise<QLanguageCode | null>)
    | undefined;
  /** Who is asking: their own name and company (founder live 2026-09-30). */
  /** Their own rehearsals and saved zone, for the own-day read. */
  readonly ownDay?: ModelGatewayQAnswerDependencies["ownDay"];
  readonly askerOf?: ModelGatewayQAnswerDependencies["askerOf"];
  /**
   * Q intelligence step 1: who is asking (name, FOUNDER or INVESTOR from
   * their membership, organisation) and their saved zone, for the
   * situation header every model step is told.
   */
  readonly situationOf?: ModelGatewayQAnswerDependencies["situationOf"];
  /** Owner 14 Nov 2026: the account digest every turn reads first. */
  readonly accountDigestOf?: ModelGatewayQAnswerDependencies["accountDigestOf"];
  /**
   * What exists on the person's own account, by kind (ADR 0040: QA's read
   * registry composes it). Absent: no index.
   */
  readonly ownIndex?: ModelGatewayQAnswerDependencies["ownIndex"];
  /**
   * Where an answer goes as it is written. Absent means it goes out only
   * when it is finished; the stored message and its completion event are
   * the same either way.
   */
  readonly deltas?: QLiveDeltaBus | undefined;
  /**
   * Preparing a document, when the artifact context is composed
   * (ADR 0013). Absent leaves the answer seam exactly as it was.
   */
  /** The work board: board asks keep Q's answer on their board. */
  readonly board?: BoardKeeper | undefined;
  readonly artifacts?: ArtifactPreparation | undefined;
  /**
   * Changing a document from the conversational path (QX-003F): "make the
   * executive summary shorter" is about wording, not a company
   * investigation, so it never reaches the specialist seam.
   */
  readonly artifactReviser?: QArtifactReviser | undefined;
  /** What this conversation produced, read back from the owning records. */
  readonly receipts?: QReceiptPort | undefined;
  /**
   * Where a turn read as "show / hide my company" goes to be proposed
   * (CQ-QACT-001). Absent: such a turn is answered like any other.
   */
  readonly visibility?: QVisibilityNotebook | undefined;
  /** L-13: credited pictures for answers; absent, none are shown. */
  readonly pictures?: ModelGatewayQAnswerDependencies["pictures"];
  /** Pictures of who a turn names, from public pages; absent, none. */
  readonly publicPictures?: ModelGatewayQAnswerDependencies["publicPictures"];
  /** A8: a company's own picture and playable pitch; absent, none. */
  readonly companyMedia?: ModelGatewayQAnswerDependencies["companyMedia"];
  /**
   * Batch 13: the side of the actor's own organisation, from their
   * membership on the server, stamped on every answer request (see
   * QAnswerRequest.askerSide). Absent: the plan's mandate scope decides.
   */
  readonly askerSide?:
    | ((actor: ActorContext) => Promise<"FOUNDER" | "INVESTOR" | null>)
    | undefined;
  /** Q-NAV: their membership's role, for the organisation screens. */
  readonly organisationRole?:
    | ((actor: ActorContext) => Promise<"OWNER" | "ADMIN" | "MEMBER" | null>)
    | undefined;
  /** C2: the actor's plan, so Q offers only what the plan includes. */
  readonly entitlements?: Pick<QEntitlementPort, "summary"> | undefined;
  readonly logger?: Logger | undefined;
};

/**
 * What this composition can honestly do, for the startup log and the
 * capability check. Booleans about wiring, never about a run's outcome.
 */
export type QIntelligenceCapabilities = {
  readonly authorisedRetrieval: boolean;
  readonly knowledgeQuery: boolean;
  readonly companyIntelligence: boolean;
  readonly semanticRetrieval: boolean;
};

export type QIntelligenceComposition = {
  readonly companyIntelligence: ReturnType<
    typeof createCompanyIntelligenceSpecialist
  >;
  readonly retrieval: QRetrievalPort;
  readonly answer: QAnswerPort;
  readonly capabilities: QIntelligenceCapabilities;
};

/**
 * The production query-embedding service (CQ-RAG-002), over the provider
 * `Q_EMBEDDING_PROVIDER` names: the local runtime on a private network by
 * default, or (decision 99) the hosted OpenAI adapter.
 *
 * The configuration is the one chunks were embedded under; a query embedded
 * under a different model would search a space nothing was indexed in. With
 * `openai` it is exactly the workers' (`OPENAI_TE3_SMALL_1024_CONFIGURATION`,
 * the adapter's default, which the workers' chunk sweep also writes under),
 * so the stored vectors and the query vector share one configuration
 * version. The runtime or key being absent is a per-request degradation the
 * retrieval service already reports, lexical-only — not a reason to
 * withhold the port, and not a reason to start without one.
 */
export function createProductionEmbeddingService(options?: {
  readonly onMissing?: (missing: readonly string[]) => void;
  /** The q-api's reviewed OpenAI model-provider key, if configured. */
  readonly openaiApiKey?: string | undefined;
  /** For tests; the process environment otherwise. */
  readonly config?: EmbeddingConfig | undefined;
}): EmbeddingService {
  const config = options?.config ?? loadEmbeddingConfig();
  if (config.provider === "openai") {
    if (options?.openaiApiKey === undefined) {
      options?.onMissing?.(["OPENAI_API_KEY"]);
    }
    return createEmbeddingService({
      provider: createOpenAIEmbeddingProvider({
        apiKey: options?.openaiApiKey,
        timeoutMs: config.timeoutMs,
      }),
    });
  }
  if (config.missing.length > 0) options?.onMissing?.(config.missing);
  return createEmbeddingService({
    provider: createLocalTeiEmbeddingProvider({
      baseUrl: config.baseUrl,
      configuration: {
        ...QWEN3_EMBEDDING_CONFIGURATION,
        maxBatchItems: config.maxBatchItems,
      },
      timeoutMs: config.timeoutMs,
    }),
  });
}

export function composeQIntelligence(
  dependencies: QIntelligenceDependencies,
): QIntelligenceComposition {
  const {
    sql,
    transactions,
    repositories,
    tools: composedTools,
    gateway,
    embeddings,
    statements,
    logger,
  } = dependencies;
  // Owner live 2026-10-17: what Q fetched in a conversation, kept for its
  // follow-ups (20261228190000). Every read below goes through this port,
  // so whatever a run received is in the conversation's record next turn.
  const fetchedStore = createPostgresConversationToolResults({ sql });
  const tools = withKeptToolResults(composedTools, fetchedStore, logger);

  // Authorised hybrid retrieval (CQ-RAG-004). Lexical and semantic are
  // parallel components of one step, each already constrained in SQL by the
  // plan's envelope before ranking; fusion admits nothing new.
  const hydration = createPostgresChunkHydration();
  const retrievalService = createAuthorisedRetrievalService({
    sql,
    lexical: createPostgresLexicalSearch(),
    semantic: createPostgresSemanticSearch(),
    hydration,
    ...(embeddings === undefined ? {} : { embeddings }),
    ...(dependencies.queryEmbeddingCeiling === undefined
      ? {}
      : { queryEmbeddingCeiling: dependencies.queryEmbeddingCeiling }),
    ...(logger === undefined ? {} : { logger }),
  });

  // Authorised Q Knowledge (CQ-KNW-002, CQ-KNW-003). What Capital Q
  // currently understands, read under the same envelope, with confidence
  // and freshness travelling beside every statement.
  const knowledge = createKnowledgeQueryService({
    sql,
    knowledge: createPostgresKnowledgeRepository(),
    ...(logger === undefined ? {} : { logger }),
  });

  const evidence = createQEvidenceRetrieval({
    sql,
    repositories,
    retrieval: retrievalService,
    hydration,
    knowledge,
    ...(logger === undefined ? {} : { logger }),
  });

  // Q Workspace W4: the page pane's move, decided beside the turn (only
  // with the workspace on screen) and settled into whichever answer stores
  // the turn's message. Records are found as the person (open_page).
  const pageMoves = createQPageMoves({
    decider: createQNavigationDecider({
      gateway,
      ...(logger === undefined ? {} : { logger }),
    }),
    config: { movesAllowed: dependencies.navigationMovesAllowed === true },
    records: counterpartNavigationRecords(dependencies.counterpartNames),
    // Batch 7 replay: the same situation the answer reads (W3's FOCUS).
    situation: (request) => runSituation(request, dependencies.situationOf),
    resolver: createOpenRecordNavigationResolver(
      createToolOpenRecordPort({
        tools,
        ...(logger === undefined ? {} : { logger }),
      }),
    ),
    ...(logger === undefined ? {} : { logger }),
  });

  // The conversational answer path, now holding the real authorised context
  // port instead of falling through to `noAuthorisedContext`.
  const conversational = createModelGatewayQAnswer({
    gateway,
    pageMoves,
    repositories,
    sql,
    transactions,
    tools,
    ...(dependencies.readCache === undefined
      ? {}
      : { readCache: dependencies.readCache }),
    ...(dependencies.conversationEvidence === undefined
      ? {}
      : { conversationEvidence: dependencies.conversationEvidence }),
    ...(dependencies.pictures === undefined
      ? {}
      : { pictures: dependencies.pictures }),
    ...(dependencies.publicPictures === undefined
      ? {}
      : { publicPictures: dependencies.publicPictures }),
    ...(dependencies.companyMedia === undefined
      ? {}
      : { companyMedia: dependencies.companyMedia }),
    // K Part 4: their own mandate read, kept per actor (Tier A) while D's
    // version for it is current; F's scope key, epoch read per request.
    ownMandateReads: createOwnMandateReads({
      knowledge: createPostgresCompanyKnowledge({ sql }),
      epochs: createPostgresContextEpochReader({ sql }),
    }),
    // A founder's own company, from their working snapshot (Tier A).
    ownCompanySnapshot: (() => {
      const snapshots = createWorkingSnapshots({
        sql,
        knowledge: createPostgresCompanyKnowledge({ sql }),
        epochs: createPostgresContextEpochReader({ sql }),
      });
      return async (actor) =>
        (await snapshots.forActor(actor))?.company ?? null;
    })(),
    ...(dependencies.uiActReceipts === undefined
      ? {}
      : { uiActReceipts: dependencies.uiActReceipts }),
    ...(dependencies.screenMisses === undefined
      ? {}
      : { screenMisses: dependencies.screenMisses }),
    ...(dependencies.arrivalSnapshot === undefined
      ? {}
      : {
          arrivalSnapshot: dependencies.arrivalSnapshot,
          // W1: the semantic fallback for unusual phrasings.
          arrivalSkim: createTurnSkimmer({
            gateway,
            logger,
            ...(dependencies.dataPosture === undefined
              ? {}
              : { dataPosture: dependencies.dataPosture }),
          }),
        }),
    context: evidence.context,
    ...(statements === undefined ? {} : { statements }),
    ...(dependencies.profileUpdates === undefined
      ? {}
      : { profileUpdates: dependencies.profileUpdates }),
    ...(dependencies.clearCheck === undefined
      ? {}
      : { clearCheck: dependencies.clearCheck }),
    ...(dependencies.parallelExtras === undefined
      ? {}
      : { parallelExtras: dependencies.parallelExtras }),
    ...(dependencies.memory === undefined
      ? {}
      : { memory: dependencies.memory }),
    ...(dependencies.ownOnboarding === undefined
      ? {}
      : { ownOnboarding: dependencies.ownOnboarding }),
    ...(dependencies.onboardingNudge === undefined
      ? {}
      : { onboardingNudge: dependencies.onboardingNudge }),
    ...(dependencies.etiquetteOf === undefined
      ? {}
      : { etiquetteOf: dependencies.etiquetteOf }),
    ...(dependencies.personalityOf === undefined
      ? {}
      : { personalityOf: dependencies.personalityOf }),
    ...(dependencies.languageOf === undefined
      ? {}
      : { languageOf: dependencies.languageOf }),
    ...(dependencies.localiseWords === undefined
      ? {}
      : { localiseWords: dependencies.localiseWords }),
    ...(dependencies.askerOf === undefined
      ? {}
      : { askerOf: dependencies.askerOf }),
    ...(dependencies.situationOf === undefined
      ? {}
      : { situationOf: dependencies.situationOf }),
    ...(dependencies.accountDigestOf === undefined
      ? {}
      : { accountDigestOf: dependencies.accountDigestOf }),
    ...(dependencies.ownIndex === undefined
      ? {}
      : { ownIndex: dependencies.ownIndex }),
    ...(dependencies.ownDay === undefined
      ? {}
      : { ownDay: dependencies.ownDay }),
    ...(dependencies.deltas === undefined
      ? {}
      : { deltas: dependencies.deltas }),
    ...(dependencies.dataPosture === undefined
      ? {}
      : { dataPosture: dependencies.dataPosture }),
    ...(dependencies.artifactReviser === undefined
      ? {}
      : { artifacts: dependencies.artifactReviser }),
    ...(dependencies.receipts === undefined
      ? {}
      : { receipts: dependencies.receipts }),
    ...(logger === undefined ? {} : { logger }),
  });

  // Company Intelligence (CQ-Q-020) behind the same seam. A person never
  // selects it and never learns it ran: `supports()` decides, and a request
  // it does not support goes to the conversational path unchanged.
  const specialist = createCompanyIntelligenceSpecialist({
    gateway,
    // The same attestation the conversational seam already carries: where
    // the server says the data was invented, the free route may serve it.
    ...(dependencies.dataPosture === undefined
      ? {}
      : { dataPosture: dependencies.dataPosture }),
    canonical: createToolCanonicalPort(tools, logger),
    // Public-web research through the same registry (CQ-Q-RESEARCH-001):
    // present whether or not a provider is composed — the registry says
    // "not offered" when none is, and the specialist answers accordingly.
    research: createToolResearchPort(tools, logger),
    ...(statements === undefined ? {} : { statements }),
    ...(dependencies.profileUpdates === undefined
      ? {}
      : { profileUpdates: dependencies.profileUpdates }),
    ...(dependencies.clearCheck === undefined
      ? {}
      : { clearCheck: dependencies.clearCheck }),
    ...(dependencies.memory === undefined
      ? {}
      : { memory: dependencies.memory }),
    knowledge: createKnowledgeCompanyPort(knowledge),
    evidence: createRetrievalEvidencePort(retrievalService, logger),
    // The plan's ceiling, never a declaration made at composition time.
    sensitivity: { kind: "FROM_PLAN" },
    ...(logger === undefined ? {} : { logger }),
  });

  const openRecord = createToolOpenRecordPort({
    tools,
    // Owner replay batch 8 (#3): one opener -- a record named in the turn
    // opens under the same actor-wide plan as the web's fast route.
    ...(dependencies.firewall === undefined
      ? {}
      : { firewall: dependencies.firewall }),
    ...(logger === undefined ? {} : { logger }),
  });
  const answer = createSpecialistQAnswer({
    specialist,
    delegate: conversational,
    pageMoves,
    // Audit 15 Nov (RC5): the routing decision is kept on the run.
    recordRouting: createRunRoutingRecorder({ sql }),
    // Step 1: the turn reader is told the same situation as the answer.
    ...(dependencies.situationOf === undefined
      ? {}
      : { situationOf: dependencies.situationOf }),
    // F-96: code's own lines in the language of a turn not in English.
    ...(dependencies.localiseWords === undefined
      ? {}
      : { localiseWords: dependencies.localiseWords }),
    // S3: the same bus the conversational answer streams on, so the
    // company specialist's answer reaches a person sentence by sentence.
    ...(dependencies.deltas === undefined
      ? {}
      : { deltas: dependencies.deltas }),
    ...(dependencies.speculation === undefined
      ? {}
      : {
          speculation: {
            spoken: true,
            // HQ-1: typed quick questions too, behind the skim; adopted
            // only where the full reading reads the same quick lookup.
            typed: true,
            observe: dependencies.speculation.observe,
          },
        }),
    ...(dependencies.pendingDecisions === undefined
      ? {}
      : { pendingDecisions: dependencies.pendingDecisions }),
    counterpartNames: dependencies.counterpartNames,
    ...(dependencies.destinationSummary === undefined
      ? {}
      : { destinationSummary: dependencies.destinationSummary }),
    ...(dependencies.diligenceSummary === undefined
      ? {}
      : { diligenceSummary: dependencies.diligenceSummary }),
    ...(dependencies.knownEntities === undefined
      ? {}
      : { knownEntities: dependencies.knownEntities }),
    ...(dependencies.preparedFollowUp === undefined
      ? {}
      : { preparedFollowUp: dependencies.preparedFollowUp }),
    ...(dependencies.externalEntities === undefined
      ? {}
      : { externalEntities: dependencies.externalEntities }),
    ...(dependencies.waitingLines === undefined
      ? {}
      : { waitingLines: dependencies.waitingLines }),
    // A hand-over read by the turn reader (v22), prepared as Q's errand
    // for the subject on screen through the run's own propose_errand.
    // TURN_READER v27 saveToOwnProfile: their profile's open fields,
    // filled from public sources by code (HARDEN P0, 2026-10-02).
    profileGaps: createToolProfileGapsPort({
      tools,
      read: createProfileGapReader({
        gateway,
        ...(dependencies.dataPosture === undefined
          ? {}
          : { dataPosture: dependencies.dataPosture }),
        ...(logger === undefined ? {} : { logger }),
      }),
      ...(logger === undefined ? {} : { logger }),
    }),
    // ADR 0040: a declared app action the reading names, run by code.
    // The reader named the action but gave no arguments: one small read of
    // its inputs against the tool's own schema (parity eval 2026-10-02).
    appActionArguments: createAppActionArgumentReader({
      gateway,
      tools,
      ...(dependencies.dataPosture === undefined
        ? {}
        : { dataPosture: dependencies.dataPosture }),
      ...(logger === undefined ? {} : { logger }),
    }),
    // A request to act that named no declared action: which one, from the
    // closed list (APP_ACTION_ROUTER, lead 2026-10-03).
    appActionRouter: createAppActionRouter({
      gateway,
      ...(dependencies.dataPosture === undefined
        ? {}
        : { dataPosture: dependencies.dataPosture }),
      ...(logger === undefined ? {} : { logger }),
    }),
    // A declared action waiting on their reply, kept on the conversation
    // (20261129090000) so a restart or another instance still continues it.
    pendingAppActions: createPostgresAwaitingActions({ sql: dependencies.sql }),
    // RECOVERY B3: the core's state on the conversation (20261220200000);
    // until that migration is applied, its reads and writes fail and the
    // seam stays on memory, as before.
    coreState: createPostgresConversationCore({ sql: dependencies.sql }),
    // Owner live 2026-10-17: a follow-up about what Q already showed,
    // answered from the conversation's own record in one tool-free call.
    conversationFetched: fetchedStore.recent,
    conversationRecall: createConversationRecall({
      gateway,
      ...(dependencies.dataPosture === undefined
        ? {}
        : { dataPosture: dependencies.dataPosture }),
      ...(logger === undefined ? {} : { logger }),
    }),
    // DECISIONS 104: a contextual follow-up answered from the previous full
    // answer's kept sources (the same evidence store, TTL and watermark as
    // the answer's own reuse) in one tool-free, claim-checked call.
    ...(dependencies.conversationEvidence === undefined
      ? {}
      : {
          contextFollowUp: createContextFollowUp({
            gateway,
            evidence: dependencies.conversationEvidence,
            ...(dependencies.dataPosture === undefined
              ? {}
              : { dataPosture: dependencies.dataPosture }),
            ...(logger === undefined ? {} : { logger }),
          }),
        }),
    // RECOVERY B5: small talk in one short tool-free call.
    smallTalk: createSmallTalkReply({
      gateway,
      ...(dependencies.dataPosture === undefined
        ? {}
        : { dataPosture: dependencies.dataPosture }),
      ...(logger === undefined ? {} : { logger }),
    }),
    appActions: createToolAppActionPort({
      tools,
      // A declared action served by its hand-written tool (`legacyTool`,
      // e.g. propose_express_interest) is as much a declared action as
      // one with its own: left out, the router never saw it and "Express
      // interest in Clinicrest" was asked back (QA run 4e3b1903).
      names: appActionToolNames(APP_ACTIONS),
      ...(logger === undefined ? {} : { logger }),
    }),
    // follow-55: the one record a turn names or points at, opened through
    // open_page's own authorize step (their own records only).
    openRecord,
    // Acceptance 2026-11-04 (J3): a company named in a document request
    // is read from its Capital Q record first, under a firewall plan.
    ...(dependencies.firewall === undefined
      ? {}
      : {
          namedCompany: createNamedCompanyPort({
            open: openRecord.open,
            firewall: dependencies.firewall,
            ...(logger === undefined ? {} : { logger }),
          }),
        }),
    // Live Q-IQ 2026-11-06 (AMB-136): a heard name that fits two
    // companies the person may see is asked about, through
    // search_companies' own authorize step.
    nameCandidates: createToolNameCandidatesPort({
      tools,
      ...(logger === undefined ? {} : { logger }),
    }),
    // Lead 2026-10-03: "what should I do next?" opens with their readiness.
    readinessLead: createToolReadinessLead({
      tools,
      ...(dependencies.languageCodeOf === undefined
        ? {}
        : { languageOf: dependencies.languageCodeOf }),
    }),
    // Owner 2026-10-30: that answer closes by offering a full plan.
    planOffer: createPlanOfferLine({
      ...(dependencies.languageCodeOf === undefined
        ? {}
        : { languageOf: dependencies.languageCodeOf }),
    }),
    // QA 2026-10-03: work handed over in general is a standing instruction.
    delegation: createToolDelegationPort({
      tools,
      ...(logger === undefined ? {} : { logger }),
    }),
    ...(dependencies.callPrep === undefined
      ? {}
      : {
          callPrep: createCallPrepPort({
            ...dependencies.callPrep,
            ...(logger === undefined ? {} : { logger }),
            write: createCallPrepWriter({
              gateway,
              ...(dependencies.dataPosture === undefined
                ? {}
                : { dataPosture: dependencies.dataPosture }),
              ...(logger === undefined ? {} : { logger }),
            }),
          }),
        }),
    teamJob: createToolTeamJobPort({
      tools,
      ...(logger === undefined ? {} : { logger }),
    }),
    ...(dependencies.plan === undefined ? {} : { plan: dependencies.plan }),
    handOver: createToolHandOverPort({
      tools,
      ...(dependencies.firewall === undefined
        ? {}
        : { firewall: dependencies.firewall }),
      ...(logger === undefined ? {} : { logger }),
    }),
    repositories,
    sql,
    transactions,
    ...(dependencies.artifacts === undefined
      ? {}
      : { artifacts: dependencies.artifacts }),
    ...(dependencies.board === undefined ? {} : { board: dependencies.board }),
    ...(dependencies.visibility === undefined
      ? {}
      : { visibility: dependencies.visibility }),
    // Their own mandate, for a mandate document (gap 3): read through the
    // same tool, under the run's plan.
    ownMandate: createToolOwnMandatePort(tools, logger, MANDATE_LABELS),
    ...(dependencies.discoveryCoverage === undefined
      ? {}
      : { discoveryCoverage: dependencies.discoveryCoverage }),
    // The names on their own records, so a company name they said —
    // misheard by speech-to-text or not — resolves to what is theirs
    // before anything is researched (founder live 2026-09-27, #6).
    ownRecords: createToolOwnRecordsPort({
      tools,
      ...(dependencies.ownOnboarding === undefined
        ? {}
        : {
            personName: async (actor) =>
              (await dependencies.ownOnboarding?.read(actor))?.name ?? null,
          }),
      ...(logger === undefined ? {} : { logger }),
    }),
    // The tools the answer's model is offered for this run: with what is
    // composed they pick the run's entries of the capability registry
    // (R20), which the turn reader and the answer's note are given.
    offeredTools: async (request) =>
      (
        await (tools.available ?? tools.offer)({
          actor: request.actor,
          runId: request.runId,
          correlationId: request.correlationId,
          capability: request.capability,
          plan: request.plan,
        })
      ).map((tool) => tool.definition.name),
    ...(dependencies.organisationRole === undefined
      ? {}
      : { organisationRole: dependencies.organisationRole }),
    ...(dependencies.entitlements === undefined
      ? {}
      : { entitlements: dependencies.entitlements }),
    ...(logger === undefined ? {} : { logger }),
    // Every turn is read before it is answered (CQ-QX-005): research and
    // failure notices are decided by the conversation core, not by a word
    // list. Without a logger there is nothing to report a failed reading
    // to, and the reading is skipped rather than failing silently.
    ...(logger === undefined
      ? {}
      : {
          turns: createQTurnReader({
            gateway,
            logger,
            ...(dependencies.dataPosture === undefined
              ? {}
              : { dataPosture: dependencies.dataPosture }),
          }),
          // K fast lane: a short first read races the full one; only a
          // read-only app query ever acts on it.
          turnSkim: createTurnSkimmer({
            gateway,
            logger,
            ...(dependencies.dataPosture === undefined
              ? {}
              : { dataPosture: dependencies.dataPosture }),
          }),
        }),
  });

  return {
    companyIntelligence: specialist,
    retrieval: evidence.port,
    answer: withAskerSide(answer, dependencies.askerSide),
    capabilities: {
      authorisedRetrieval: true,
      knowledgeQuery: true,
      companyIntelligence: true,
      semanticRetrieval: embeddings !== undefined,
    },
  };
}

/**
 * Batch 13 (owner live 8 Nov): every answer request carries the side the
 * actor's membership puts them on, read once per run here, so no reader
 * downstream infers it from whichever context scopes this turn's plan
 * holds. The early warm-up gets the same stamp (it prepares the turn the
 * answer reuses). A failed read leaves it unset (the plan's mandate scope
 * then decides), never a failed answer.
 */
export function withAskerSide(
  answer: QAnswerPort,
  askerSide:
    | ((actor: ActorContext) => Promise<"FOUNDER" | "INVESTOR" | null>)
    | undefined,
): QAnswerPort {
  if (askerSide === undefined) return answer;
  const RUNS_MAX = 256;
  const sides = new Map<string, Promise<"FOUNDER" | "INVESTOR" | null>>();
  const sideOf = (request: QAnswerRequest) => {
    const known = sides.get(request.runId);
    if (known !== undefined) return known;
    const read = askerSide(request.actor).catch(() => null);
    sides.set(request.runId, read);
    while (sides.size > RUNS_MAX) {
      const oldest = sides.keys().next().value;
      if (oldest === undefined) break;
      sides.delete(oldest);
    }
    return read;
  };
  const stamped = async (request: QAnswerRequest): Promise<QAnswerRequest> => {
    const side = await sideOf(request);
    return side === null ? request : { ...request, askerSide: side };
  };
  const warm = answer.warm;
  return {
    ...answer,
    answer: async (request) => answer.answer(await stamped(request)),
    ...(warm === undefined
      ? {}
      : {
          warm: (request: QAnswerRequest) => {
            void stamped(request).then(warm, () => undefined);
          },
        }),
  };
}
