import type {
  QNavigateDestination,
  QResultBlock,
  TurnExecutionClass,
} from "@capital-q/contracts";
import type {
  CorrelationId,
  ModelToolDefinition,
  ModelToolName,
  PermittedContextPlan,
  QActionProposalId,
  QApprovalId,
  QCapability,
  QContextDenialReason,
  QContextLabel,
  QDeniedScope,
  QFailureDiagnosticCode,
  QRunHandle,
  QRunId,
  QSensitivityClass,
  QAskSurface,
  QPageManifest,
  QScreenContext,
  QScreenRoute,
  QSubjectRef,
  QViewingMoment,
  QToolClassification,
  QToolName,
  QVisibleStage,
} from "@capital-q/contracts";
import type { ActorContext, TenantId, UserId } from "@capital-q/security";
import type { QConversationMessage } from "../contracts/index.js";
import type { QRetrievalFocus } from "../contracts/conversation-state.js";

/**
 * The Capital Q-owned orchestration port (doc 12 §10.2).
 *
 * Consumers — the Q API today, the worker later — depend on this and on
 * nothing framework-shaped. An adapter (LangGraph in CQ-Q-003) implements
 * it; no type here names a graph, a thread, a checkpoint, a node, a command
 * or an interrupt, and none may be added that does.
 *
 * Every operation carries the server-resolved actor. A run id, and by
 * extension whatever thread or checkpoint identity an adapter derives from
 * it, is a selection, never authority: the adapter must load the run
 * through the runtime's ownership check before it touches any engine
 * state. `cancel` therefore takes the same input as the others rather than
 * a bare id.
 */
export type QOrchestrationInput = {
  readonly actor: ActorContext;
  readonly runId: QRunId;
  readonly correlationId: CorrelationId;
  /**
   * Cooperative deadline / cancellation propagation for the engine. The
   * canonical lifecycle stays authoritative: an aborted invocation still
   * ends through the runtime's cancellation or failure path.
   */
  readonly signal?: AbortSignal | undefined;
};

export type QResumeInput = QOrchestrationInput;

export type QCancelInput = Omit<QOrchestrationInput, "signal">;

export type QOrchestrator = {
  /** Picks up a RECEIVED run. Resolves with the run's handle when the engine returns. */
  readonly start: (input: QOrchestrationInput) => Promise<QRunHandle>;
  /** Continues a paused (AWAITING_INPUT) run from its durable checkpoint. */
  readonly resume: (input: QResumeInput) => Promise<QRunHandle>;
  /** Applies the canonical cancellation lifecycle; the engine observes it at its next boundary. */
  readonly cancel: (input: QCancelInput) => Promise<QRunHandle>;
};

/**
 * Bounded references the seams receive. Identifiers and coded values
 * only: no message text, no objective text, no document, no token.
 */
export type QOrchestrationSubjectContext = {
  readonly runId: QRunId;
  readonly tenantId: TenantId;
  readonly actorUserId: UserId;
  readonly capability: QCapability;
  readonly subjects: readonly QSubjectRef[];
};

// ---------------------------------------------------------------------------
// Context Firewall port (doc 12 §15, doc 15 §19). Implemented by
// @capital-q/q-firewall; the orchestrator calls it before any retrieval and
// again before any resumed retrieval. Nothing here is a decision.
// ---------------------------------------------------------------------------

/**
 * What the firewall is asked. Trusted, server-resolved inputs only: the
 * actor comes from the actor-context hook, the subjects are the run's
 * typed references, and the requested labels are what the caller asked Q
 * to consider — a request, never a grant. There is no field for text, a
 * purpose override, a tenant, a role or a permission, so nothing a person
 * writes can reach the policy.
 */
export type ContextFirewallRequest = {
  readonly actor: ActorContext;
  readonly runId: QRunId;
  readonly correlationId: CorrelationId;
  readonly capability: QCapability;
  readonly subjects: readonly QSubjectRef[];
  readonly requestedLabels?: readonly QContextLabel[] | undefined;
  /** R18: the run's authorised viewing moment; the plan carries it only if the company is bound. */
  readonly viewing?: QViewingMoment | null | undefined;
  /** R21: the run's screen; the plan keeps the route and only bound entities. */
  readonly screen?: QScreenContext | null | undefined;
};

export type ContextFirewallDecision =
  | {
      readonly outcome: "AUTHORISED";
      readonly plan: PermittedContextPlan;
    }
  | {
      /** No plan exists. The public projection is one code for every reason. */
      readonly outcome: "DENIED";
      readonly reason: QContextDenialReason;
      readonly denied: readonly QDeniedScope[];
    };

export type ContextFirewallPort = {
  readonly plan: (
    request: ContextFirewallRequest,
  ) => Promise<ContextFirewallDecision>;
};

// ---------------------------------------------------------------------------
// Retrieval and answer seams. Both REQUIRE a permitted context plan: there
// is no signature through which retrieval can run without the firewall's
// allowlist, and no second unfiltered path (doc 14 §30).
// ---------------------------------------------------------------------------

/**
 * The retrieval seam (doc 12 §36 order: actor/tenant → Context Firewall →
 * authorised context plan → retrieval → model). CQ-RAG supplies retrieval
 * behind this port; until then the only implementation says so, typed,
 * and retrieves nothing. Whatever implements it must treat `plan` as the
 * mandatory allowlist: the database predicate is built from the plan's
 * scope filters and from nothing else.
 */
export type QRetrievalRequest = QOrchestrationSubjectContext;

export type QRetrievalOutcome =
  | { readonly kind: "NOT_CONFIGURED" }
  | {
      /** Reserved for CQ-RAG: authorised references, never contents. */
      readonly kind: "AUTHORISED_REFERENCES";
      readonly referenceCount: number;
    };

export type QRetrievalPort = {
  readonly retrieve: (
    request: QRetrievalRequest,
    plan: PermittedContextPlan,
  ) => Promise<QRetrievalOutcome>;
};

export function createUnconfiguredQRetrieval(): QRetrievalPort {
  return {
    retrieve: () => Promise.resolve({ kind: "NOT_CONFIGURED" }),
  };
}

/**
 * The answer seam. The graph never chooses a model; CQ-Q-005's Model
 * Gateway implements this port behind its own policy and provider
 * adapters, and it receives the plan so data-use routing can honour
 * `maxSensitivity` (doc 15 §88): private context is never sent to a
 * provider whose data policy is unsuitable. Until then the only
 * implementation reports that no model execution is configured.
 */
/**
 * One step of a requested series of questions (R35). Structurally the
 * conversation core's `QuestionSequenceStep`, restated here so the
 * runtime does not depend on the core.
 */
export type QQuestionSequenceStep =
  | {
      readonly kind: "ASK" | "REASK";
      readonly topic: string;
      readonly number: number;
      readonly total: number;
    }
  | {
      readonly kind: "FINISHED";
      readonly topic: string;
      readonly total: number;
    }
  | { readonly kind: "STOPPED"; readonly topic: string };

/**
 * One result Q already fetched in this conversation (owner live
 * 2026-10-17; q_runtime.conversation_tool_results): a successful read-only
 * tool result an earlier run of the same owner received, after that tool's
 * authorize step and output validation. Read back only for the owner, at
 * or below the current run's sensitivity ceiling, newest first. Context
 * for follow-ups, never authority: a tool still reads anything new.
 */
export type QConversationFetch = {
  /** The run (turn) that fetched it. */
  readonly runId: string;
  readonly toolName: string;
  readonly arguments: unknown;
  readonly result: unknown;
  readonly sensitivity: QSensitivityClass;
  readonly fetchedAt: string;
};

/**
 * v82 (A8): the typed chart intent the turn reader read by meaning. The
 * metric is a canonical chart metric name (q-core CHART_METRICS) or
 * "UNSPECIFIED"; a period month is YYYY-MM.
 */
export type QChartIntent = {
  readonly companies: readonly string[];
  readonly metric: string;
  readonly period: {
    readonly from: string | null;
    readonly to: string | null;
  } | null;
  readonly sameAsBefore: boolean;
};

export type QAnswerRequest = QOrchestrationSubjectContext & {
  /**
   * Turn latency row 5: the conversation as this turn already read it
   * (same tenant and run, 64 most recent), so the answer does not read it
   * again. Absent: the answer reads it itself.
   */
  readonly history?: readonly QConversationMessage[] | undefined;
  /**
   * What earlier runs of this conversation fetched (QConversationFetch),
   * read once per turn by the answer seam. Absent: none kept, or the
   * store is not composed.
   */
  readonly fetchedInConversation?: readonly QConversationFetch[] | undefined;
  /**
   * The server-resolved actor the run belongs to, re-validated by the
   * engine on every (re)start. Tools authorise against it (CQ-Q-007); it
   * is never derived from a checkpoint alone or from a client field.
   */
  readonly actor: ActorContext;
  /**
   * Batch 13 (owner live 8 Nov): which side of Capital Q the actor's own
   * organisation is on, from their membership on the server at the answer
   * seam -- never from the client, and never from which context scopes this
   * turn's plan happens to carry (an investor's plan holds no mandate scope
   * on a relationship turn). Read through `askerSideOf`. Absent: not
   * composed (tests), and the plan's mandate scope is the fallback.
   */
  readonly askerSide?: "FOUNDER" | "INVESTOR" | undefined;
  readonly correlationId: CorrelationId;
  readonly retrieval: QRetrievalOutcome;
  readonly plan: PermittedContextPlan;
  /** Cooperative cancellation: the engine's signal, propagated to the model call. */
  readonly signal?: AbortSignal | undefined;
  /**
   * Whether this turn may go to the public web (CQ-QX-005), decided from
   * the conversation core's reading of the turn before the answer runs.
   * EXPLICIT: they asked for something real or current. ONLY_IF_EMPTY:
   * about their own records — authorised context first, the web only if
   * that came back empty, announced as a change of source. NEVER: every
   * other turn. A promise, so that reading the turn runs alongside the
   * context the answer assembles anyway; the answer path awaits it only
   * where research is decided. Absent means no reading was made, and the
   * answer path forces no research of its own.
   */
  readonly research?: Promise<QResearchDirective> | undefined;
  /**
   * The turn could not be read, even on a second try (the reader's model
   * was unavailable). No document, screen change or record change can be
   * started on this turn, and the answer must say so plainly rather than
   * answer as if nothing had been asked (B1, 2026-09-25).
   */
  readonly turnUnread?: boolean | undefined;
  /**
   * The person asked for this answer as a document (a Q_REPORT, founder
   * live 2026-09-28 #1): the answer is the document's text, and Capital Q
   * files it with a PDF once it is written. Decided from the turn's
   * reading, never by the answer's model.
   */
  readonly writingDocument?: boolean | undefined;
  /**
   * A series of questions the person asked Q to put to them, and what
   * this turn must do about it (R35): decided by the conversation core
   * from the turn's reading, never by the answer's model. Absent: no
   * series is in hand.
   */
  readonly questionSequence?: QQuestionSequenceStep | undefined;
  /**
   * What this run can do beyond the tools the model is offered, built by
   * code from what is composed (CQ-QX-008): the screens Capital Q opens,
   * the documents it prepares, whether a visibility change can be
   * prepared. The answer tells the model; it never guesses.
   */
  readonly capabilities?: QCapabilityManifest | undefined;
  /**
   * What the conversation core read this turn as (ANSWER, TOOL_REQUEST,
   * ...). Absent when it was not read. A statement about their company is
   * recorded only from a turn that states something (live 2026-10-02:
   * "I'm giving you full permission…" was echoed as a noted statement).
   */
  readonly turnKind?: string | undefined;
  /**
   * RC3 (Q voice audit, 15 Nov 2026): the execution class code read from
   * the turn reader's structured reading (q-core `turnExecutionClassOf`).
   * A budget, never authority: a class that may reuse evidence reuses only
   * this conversation's evidence for this actor and access context. Absent:
   * unread, and the full path is taken.
   */
  readonly executionClass?: TurnExecutionClass | undefined;
  /**
   * What kind of question the reader read it as (ADVICE, THEIR_OWN_RECORDS,
   * ...), when it is one. "What should I do next?" is ADVICE: their own
   * readiness leads that answer (QA 2026-10-03, run 2cba241a).
   */
  readonly questionKind?: string | undefined;
  /**
   * Q intelligence step 4 (TURN_READER v78): the heaviest work the turn
   * asks of the answer, read by meaning (CHAT, LOOKUP, FOLLOW_UP, ANALYSIS,
   * COMPARISON, DOCUMENT). The one source of truth for the answer's task
   * class and comparison handling. Absent when the turn was not read: the
   * answer then takes the neutral default, never a word list.
   */
  readonly answerKind?: string | undefined;
  /**
   * v78: each separate thing a compound ask wants, in the order asked and
   * made self-standing by the reader, each with its own kind. Absent or
   * fewer than two: a single ask. The answer is told to answer every part.
   */
  readonly askParts?:
    readonly { readonly ask: string; readonly kind: string }[] | undefined;
  /**
   * v78: they asked Q to keep something in mind about themselves, with the
   * fact said back to them in the second person (null when it would not
   * read back plainly). Absent: no remember ask was read.
   */
  readonly rememberAsk?: { readonly fact: string | null } | undefined;
  /** v78: they asked for a chart, graph or plot (read by meaning). */
  readonly asksForChart?: boolean | undefined;
  /**
   * v82 (A8, owner directive 13 Nov 2026): the chart asked for, as the
   * turn reader read it by meaning. `companies` are names as the person
   * said them (empty: the companies already in context), never ids: code
   * resolves each by authorised exact search. `metric` is a canonical chart
   * metric (q-core CHART_METRICS) or UNSPECIFIED, validated by code against
   * the figures read. Absent: no typed intent (unread, or an older reading).
   */
  readonly chartIntent?: QChartIntent | undefined;
  /**
   * v86 (A8, owner directive 13 Nov 2026): the turn reader read that they
   * ask to watch a company's pitch (`pitch`), or ask about a company as a
   * whole (`picture`). The company is the run's authorised subject, and
   * whether this reader may see or play its media is the media context's
   * decision. Absent: not read, and no company media is added.
   */
  readonly companyMediaAsk?:
    { readonly pitch: boolean; readonly picture: boolean } | undefined;
  /** v78: they asked for the public web, news or press (read by meaning). */
  readonly asksForWeb?: boolean | undefined;
  /**
   * C10 (audit item 6): the reader read the turn as answered from what Q
   * already showed in this conversation (v54 fromShown: "put those three
   * in a table") and not as asking for the web. Such a turn re-renders
   * those records and never reaches the public web.
   */
  readonly answersFromShown?: boolean | undefined;
  /** The turn reader named someone other than the conversation's subject. */
  readonly aboutNamedOther?: boolean | undefined;
  /**
   * TURN_READER v93 (audit 2026-11-13 item 17): the reader read the turn as
   * asking about other parties' interest or activity on a company or
   * relationship. The answer then withholds it exactly as when the word
   * rule fires; either one is enough. It changes only how Q says it: the
   * data is never reachable past the Network context's party checks.
   * Absent is false.
   */
  readonly othersActivityAsked?: boolean | undefined;
  /**
   * TURN_READER v99 (audit 2026-11-13 item 5): what the turn asks of a
   * document attached to the conversation, read by meaning -- what it is
   * and says, a judgement of it, or one thing in it. When present it
   * decides the attached-document note; the words are only the fallback
   * when it is absent (no reading, or an older one).
   */
  readonly documentAsk?: "SUMMARY" | "CRITIQUE" | "QUESTION" | undefined;
  /**
   * TURN_READER v100 (audit 2026-11-13 item 7): the turn is about Capital Q
   * itself, read by meaning -- the product they use (PLATFORM) or Capital Q
   * as a company to assess (COMPANY). Decides whether Capital Q's company
   * record is looked up, and that a platform question is about no company
   * on screen. Absent: not stated (the words are then the fallback only
   * when the turn was not read at all). Grants nothing.
   */
  readonly capitalQAsked?: "PLATFORM" | "COMPANY" | undefined;
  /**
   * TURN_READER v100 (audit 2026-11-13 item 8): the one basic fact about a
   * company the turn asks for, read by meaning. With answerKind LOOKUP and
   * the company as namedOther or a bound reference, code answers it from the
   * declared profile; OTHER goes to the full path. Grants nothing.
   */
  readonly companyFactAspect?:
    "STAGE" | "HEADQUARTERS" | "FOUNDED" | "WHAT" | "OTHER" | undefined;
  /**
   * TURN_READER v101 (audit 2026-11-13 item 11): a map of companies asked
   * for, read by meaning -- the set to place (NAMED with the names as said,
   * the ones just SHOWN, their PIPELINE, their SAVED companies or their
   * BEST_FITS). Code reads each company through the plan and places it only
   * by the country it declares. Absent: no map read (the words are then the
   * fallback only when the turn was not read at all). Grants nothing.
   */
  readonly companiesMap?:
    | {
        readonly scope: "NAMED" | "SHOWN" | "PIPELINE" | "SAVED" | "BEST_FITS";
        readonly names: readonly string[];
      }
    | undefined;
  /**
   * TURN_READER v101 (audit 2026-11-13 item 12): the turn asks for an
   * overview of their own pipeline, with the period it is limited to. The
   * answer then opens with code's count of their relationships. Grants
   * nothing.
   */
  readonly pipelineSummary?:
    { readonly period: "THIS_WEEK" | "THIS_MONTH" | null } | undefined;
  /**
   * TURN_READER v102 (live 2026-12-05): the turn is about inviting someone
   * to their own team, answered by code from the product's own fact (or an
   * invitation prepared for approval). Grants nothing.
   */
  readonly productHelp?:
    | {
        readonly topic: "TEAM_INVITE";
        readonly invitee: {
          readonly emails: readonly string[];
          readonly role: "MEMBER" | "ADMIN" | "OTHER" | null;
        } | null;
      }
    | undefined;
  /**
   * TURN_READER v104 (audit 2026-11-13 item 14): whether they ask for newer
   * information than Q holds, by meaning. Present only when the turn was
   * read (a reading's null is false); absent, today's words decide. True
   * bypasses the read cache and a research follow-up's reuse. Grants
   * nothing.
   */
  readonly wantsFresh?: boolean | undefined;
  /**
   * Audit 2026-11-13 items 13 and 14: what the reading's own references
   * pointed at this turn. `pointsBack`: the reading read pointing words;
   * `names`: the names of the records or names they bound, checked by code
   * against the conversation's ledger (never a record the person was not
   * shown). Present only when the turn was read; absent, the words decide
   * whom a follow-up is about. Grants nothing.
   */
  readonly referenceReading?:
    | { readonly pointsBack: boolean; readonly names: readonly string[] }
    | undefined;
  /**
   * TURN_READER v94 (live 18 Nov 2026, run cce59657): the reader read the
   * turn as asking whether the person is in contact or has a relationship
   * with particular companies -- named, shown or referred to. The answer
   * says each one's status from the shared in-contact rule, by code.
   * Absent is false.
   */
  readonly contactStatusAsked?: boolean | undefined;
  /**
   * HQ-1 (TURN_READER v95): the reader read the ask as underspecified (its
   * goal or subject unclear) and a wrong guess as costly. With the kinds
   * already read they pick the answer's shape (q-core answer-plan.ts):
   * form only, never what may be read or said. Absent is false.
   */
  readonly underspecified?: boolean | undefined;
  readonly costlyIfWrong?: boolean | undefined;
  /**
   * HQ-5 follow-up (TURN_READER v96): they say they do not yet know what
   * they want and want help working it out; discovery opens on this turn.
   */
  readonly seeksGuidance?: boolean | undefined;
  /**
   * VOICE-FIX (TURN_READER v96): their yes answers a question of Q's that
   * offered several options without saying which; the answer asks which.
   */
  readonly choiceUnclear?: boolean | undefined;
  /** VOICE-FIX: what they asked Q to leave out, held by code (by name). */
  readonly excludedSubjects?: readonly string[] | undefined;
  /**
   * HQ-5: discovery's decision for this turn, made by code (q-core
   * discovery.ts). ASK: reflect, then ask exactly `question`, shown with
   * `chips` (the exit always among them). EXIT: no question; a concrete
   * next step from what is held. `known` names what is already declared,
   * never asked. Form only, never what may be read. Absent: not discovery.
   */
  readonly discovery?:
    | {
        readonly kind: "ASK";
        readonly gap: string;
        readonly question: string;
        readonly known: readonly string[];
        readonly asked: number;
        readonly chips: readonly string[];
      }
    | {
        readonly kind: "EXIT";
        readonly reason: string;
        readonly known: readonly string[];
      }
    | undefined;
  /**
   * Whom the turn is about, as the turn reader understood it (v58): the
   * only name the public web and its pictures are searched by -- never one
   * guessed from capital letters (production 2026-10-23: "Yes" was).
   */
  readonly namedOther?:
    | { readonly name: string; readonly kind: "COMPANY" | "PERSON" }
    | null
    | undefined;
  /**
   * Live 2026-11-06 (6c8d108cf): when the person the turn is about is one
   * Capital Q holds against a record (a company's founder Q read), that
   * company, from the conversation's ledger. Public pages may speak about
   * the person only when they name the company too; a namesake's page never
   * reaches the answer. Absent: not a record person, or none known.
   */
  readonly namedOtherAnchor?: { readonly company: string } | undefined;
  /**
   * K8: the reader read a question about something prepared for this turn
   * (their mandate, the record on screen, Q's work for them). The router
   * answers it from that context without a tool round when it is there.
   */
  readonly preparedSubject?:
    "MANDATE" | "ON_SCREEN_RECORD" | "Q_WORK" | "OWN_COMPANY" | undefined;
  /**
   * Owner 2026-11-06 (Savanna Seed Partners): they asked Q to find
   * companies (and their founders) out on the public web, as the turn
   * reader read it by meaning (discoverWhom COMPANIES with asksForWeb, v78).
   * Code plans targeted public searches from the mandate's categories and
   * these, reads the pages, and lists only companies the pages name.
   */
  readonly webDiscovery?:
    | {
        readonly text: string;
        /** Taxonomy codes the turn named; empty: the mandate's. */
        readonly sectors: readonly string[];
        readonly countries: readonly string[];
        readonly stages: readonly string[];
        readonly count: number | null;
        /**
         * The ask was also about fit with their mandate ("…that I'd be
         * interested in", read by meaning): Capital Q's own top matches
         * are said first, then the web's.
         */
        readonly alsoOnCapitalQ?: boolean | undefined;
      }
    | undefined;
  /**
   * K1: a DISCOVER_COMPANIES request as the reader read it ("three
   * fintech companies in Nigeria"). Answered from the catalog by code, fit
   * only when asked for; never the analyst, never the public web.
   */
  readonly discoverCompanies?:
    | {
        /** Their question in its words, for the answer's heading. */
        readonly text: string;
        readonly sectors: readonly string[];
        readonly countries: readonly string[];
        readonly stages: readonly string[];
        readonly count: number | null;
        /** NAME: they asked for the list alphabetically or by name. */
        readonly ranking: "NONE" | "FIT" | "TOP" | "NAME";
        readonly mandateRelevant: boolean;
        readonly previous: boolean;
        /** They asked for companies raising now. Absent is false. */
        readonly raising?: boolean | undefined;
        /**
         * QA F-114: Discover's own narrowing choices, only when they asked
         * for them ("only verified ones"). Absent is false.
         */
        readonly verifiedOnly?: boolean | undefined;
        readonly hasPitch?: boolean | undefined;
        readonly raiseShared?: boolean | undefined;
      }
    | undefined;
  /**
   * W2: a PERSON_SEARCH request as the first read understood it: one named
   * person, company or government body to identify from public sources,
   * with only the clues the person gave. Answered by code as an identity
   * card from the lookup tool; never the analyst describing someone.
   */
  readonly personSearch?:
    | {
        readonly name: string;
        readonly entityKind: "PERSON" | "ORGANIZATION" | "GOVERNMENT_AGENCY";
        readonly city: string | null;
        readonly country: string | null;
        readonly organization: string | null;
        readonly role: string | null;
        readonly freshSearch: boolean;
      }
    | undefined;
  /**
   * D1: investors of a region or kind, no name given ("top three Arab
   * investors that may be interested in this"), as the first read
   * understood it. Region words are as the member said them; code maps
   * them to countries. Answered by code with candidate cards.
   */
  readonly discoverInvestors?:
    | {
        readonly regions: readonly string[];
        readonly sector: string | null;
        readonly stage: string | null;
        readonly count: number | null;
        readonly aboutMyCompany: boolean;
        /**
         * The kinds of investor asked for, as said ("family offices",
         * "angel networks"); absent or empty: any kind (TURN_SKIM v8).
         */
        readonly kinds?: readonly string[] | undefined;
      }
    | undefined;
  /**
   * TURN_READER v58 (owner 2026-10-23): which investors their own company
   * should approach, or which fit it, as the reader read it. Answered by
   * code from investors' network-visible profiles and the investors
   * already in touch with them, never from an investor's private mandate.
   */
  readonly investorProspects?:
    | {
        readonly text: string;
        readonly count: number | null;
      }
    | undefined;
  /**
   * A FIT question as the reader read it (live 2026-10-09): their question
   * in its words -- the earlier ask when this turn only pressed on it
   * ("still waiting") -- and how many companies it asks for, null when
   * no number. Answered from the computed fit, never the public web.
   */
  /**
   * TURN_READER v62 (lane 8, 23 Oct 2026): they want two or more companies
   * put side by side, as the reader understood it in any words and any
   * language: `count` of the companies Q just showed, from the top, or the
   * `names` they gave. Absent: not a comparison as the reader read it.
   */
  readonly compare?:
    | {
        readonly count: number | null;
        readonly names: readonly string[];
        /**
         * v105 (live 2026-12-05): what they weigh the companies on.
         * PROGRESS: how far along each is as a business -- code reads no
         * fit and shows no fit verdict, row or cards. FIT: their mandate.
         * Absent or null: no basis named (fit verdict, as before v105).
         * OVERVIEW is never the reader's: code sets it for a comparison
         * heard with no basis on a turn that asks about each company and
         * weighs nothing (model-gateway fit-asked.ts); it reads no fit.
         */
        readonly basis?: "FIT" | "PROGRESS" | "OVERVIEW" | null | undefined;
      }
    | undefined;
  /**
   * TURN_READER v88 (owner live 14 Nov 2026, D1): on a FIT or
   * DISCOVER_COMPANIES question they want companies other than those they
   * are already in contact with. Code leaves their own relationships out of
   * the list and drops any card a list still shows. Absent is false.
   */
  readonly excludeRelationships?: boolean | undefined;
  /**
   * TURN_READER v89 (audit 2026-11-15, RC2): the conditions they put on a
   * ranked list of companies or investors, as the reader read them. Code
   * applies them from the records before ranking, in the investor fit lane
   * and the founder investor-prospects lane; a condition no lane can apply
   * goes to the full path, never the plain list. Absent: none stated.
   */
  readonly listConditions?:
    | {
        readonly relationship: "EXCLUDE_IN_CONTACT" | "ONLY_IN_CONTACT" | null;
        readonly revenue: "HAS_REVENUE" | "PRE_REVENUE" | null;
        readonly sector: "INSIDE" | "OUTSIDE" | null;
        readonly stage: "INSIDE" | "OUTSIDE" | null;
        readonly geography: "INSIDE" | "OUTSIDE" | null;
        readonly order: "BEST_FIRST" | "WORST_FIRST";
      }
    | undefined;
  /**
   * TURN_READER v91 (owner live 17 Nov 2026): true when this list ask
   * narrows or trims the list Q just showed, so that list's conditions
   * still hold; false when it asks for a new or separate list. Absent: not
   * stated (code then reads `previous`).
   */
  readonly listRefinesShown?: boolean | undefined;
  readonly fitQuestion?:
    | {
        readonly text: string;
        readonly count: number | null;
        /** The reader read it as about the companies Q just showed. */
        readonly previous?: boolean | undefined;
        /**
         * TURN_READER v56: they want companies other than those Q already
         * showed in this conversation ("three new ones", "who else
         * fits?"); the ranking leaves those out. Absent is false.
         */
        readonly excludeShown?: boolean | undefined;
        /**
         * The reader read it as ranking against their mandate or for
         * themselves ("rank them for me", "top three based on my
         * mandate"). Absent is false.
         */
        readonly mandateRelevant?: boolean | undefined;
        /**
         * TURN_READER v90 (owner live 17 Nov 2026, run 333d9645): they ask
         * why companies fit or rank as they do -- answered with each one's
         * measures from its fit profile, never the same list again.
         * Absent is false.
         */
        readonly reasons?: boolean | undefined;
        /**
         * TURN_READER v98 (audit 2026-11-13 item 3): the set the question
         * ranks, read by meaning -- their own candidates, the companies
         * they are in contact with, their saves, or the companies Q just
         * showed. When present it decides the set; the words never
         * override it. Absent: not read (an older reading).
         */
        readonly scope?:
          "CANDIDATES" | "RELATIONSHIPS" | "SAVED" | "PREVIOUS" | undefined;
        /**
         * TURN_READER v98: the place they narrow it to, as they named it;
         * code resolves it against the geography reference data. Absent:
         * none named, or an older reading.
         */
        readonly place?: string | undefined;
      }
    | undefined;
  /**
   * Lines code composed to open this answer (readiness for "what should I
   * do next?"), said before the model's own words. Absent: none.
   */
  readonly leadLines?: string | undefined;
  /**
   * Live 2026-10-30 (latency): `leadLines` were already streamed by the
   * caller, the moment code composed them, under `answerMessageId`. The
   * answer opens its stored message with them as usual, stores it under
   * that id, and does not stream them again. Absent: the answer says them.
   */
  readonly leadLinesSaid?:
    { readonly answerMessageId: QConversationMessage["id"] } | undefined;
  /**
   * A line code composed to close this answer, after the model's own words
   * (owner 2026-10-30: the offer to build a full plan that ends the answer
   * to "What should I do today?"). Absent: none.
   */
  readonly closingLines?: string | undefined;
  /**
   * Live 2026-10-30: they said yes to an offer of Q's that code did not
   * record with that turn (Q's own words offered it), so what was offered
   * is not known structurally. The answer makes no screen move this turn:
   * a move would be a guess at the offer ("take you to the pending
   * approvals" was re-guessed into account settings). Absent: false.
   */
  readonly offerTakenUnrecorded?: true | undefined;
  /**
   * Live 5 Dec 2026: the turn reader named one of their own sets (saved,
   * passed, pipeline, Discover) as where the turn is. No tool result moves
   * their screen to one record or page this turn: the set's own move, if
   * any, is code's (leadBlocks). Absent: no set named.
   */
  readonly setPlace?: QNavigateDestination | undefined;
  /**
   * C3 (13 Nov 2026): they took Q up on the offer recorded with Q's last
   * answer (QRecordedOffer), read by meaning (TURN_READER acceptsOffer).
   * The answer does exactly that offer now, with the tool it named, under
   * that tool's own authorize step and approval rules (Prepare -> Approval
   * where it acts). Absent: no recorded offer was taken.
   */
  readonly offerTaken?: QRecordedOffer | undefined;
  /**
   * Audit 2026-11-13 items 15 and 16: the reading's own acceptsOffer
   * (TURN_READER v74, by meaning, in any language), recorded or not.
   * Present only when the turn was read; absent, the words decide where a
   * yes matters (deferred work, arrival replies). Grants nothing.
   */
  readonly acceptsOffer?: boolean | undefined;
  /**
   * Live 14 Nov 2026 (D14): the conversation's open resolution item, if
   * one stands. A document request the answer prepares toward that same
   * counterparty carries what it resolves from here. Grants nothing.
   */
  readonly openResolution?: QOpenResolution | undefined;
  /**
   * U4/F8 (QA 24 Oct 2026): a screen move their words also asked for ("open
   * the data room and tell me what's missing"), carried by the answer to
   * the question so the move is made and the question still answered.
   */
  readonly leadBlocks?: readonly QResultBlock[] | undefined;
  /**
   * C10 (live 6 Dec 2026, production ca3e04e8b): the record this turn
   * opens on their screen (the move in `leadBlocks`), as code resolved it.
   * The answer's subject is this record: it is told so, and a stored text
   * about another company they did not ask about is replaced by the plain
   * opening line (model-gateway opened-record.ts). Grants nothing.
   */
  readonly openedRecord?:
    | {
        readonly page: string;
        readonly id: string;
        readonly name: string | null;
      }
    | undefined;
  /**
   * RECOVERY-2026-10 B6: what the turn's words point at ("the second one",
   * "compare those two", "him"), bound by code to records the person
   * already saw (their page, Q's lists, the conversation's focus), as one
   * trusted note with ids. Never the person's words; grants nothing.
   */
  readonly references?: string | undefined;
  /**
   * Q intelligence step 2: Capital Q's conversation state -- the entity
   * ledger, lists in order, open threads and the summary of earlier turns
   * -- rendered by code from this conversation's stored turns. Data, not
   * instructions (names and the summary are fenced). Grants nothing.
   */
  readonly conversationState?: string | undefined;
  /**
   * Q intelligence step 5: the shown ledger and this turn's bound refs,
   * structured, for retrieval's query rewriting. Grants nothing.
   */
  readonly retrievalFocus?: QRetrievalFocus | undefined;
  /**
   * A2 (live 2026-11-04): the companies `references` bound, in the order the
   * person said them ("the second and third"), as ids. Set only when code
   * bound explicit places to a list they were shown; a comparison uses
   * these before any count over the cards. Grants nothing: each id is
   * still read through its tool's authorize step.
   */
  readonly referencedCompanyIds?: readonly string[] | undefined;
  /**
   * Live re-check 15 Nov 2026 (T3): the one company the turn reading bound
   * this turn's pointer to ("why the first one?"), as an id. A contextual
   * follow-up whose company Q already showed on a card is answered from
   * that card. Grants nothing: only what this person was shown is used.
   */
  readonly followUpCompanyId?: string | undefined;
  /**
   * RC4 (voice audit 15 Nov 2026): a place ("the first one") code bound to
   * one of Q's own stored lists. The stored answer opens with `line` when
   * it does not name `name`, or always when another list Q showed had a
   * different record at that place: Q says which one it means.
   */
  readonly referenceLead?:
    | {
        readonly line: string;
        readonly name: string;
        readonly always: boolean;
      }
    | undefined;
  /**
   * The declared action the reader read them as asking for, by its name
   * (TURN_READER v30, ADR 0040), offered here or not. Absent: none named.
   */
  readonly askedAction?: string | undefined;
  /** What the turn is about, for the tool offer (QToolFocus). */
  readonly toolFocus?: QToolFocus | undefined;
  /**
   * The reading asks Q to do nothing and takes up no offer Q made in this
   * conversation (QToolExecutionContext.asksNoAction): the answer is given
   * and no approval card is prepared.
   */
  readonly asksNoAction?: boolean | undefined;
  /**
   * ADR 0081 (owner decision 105): the reading lets this turn's words be
   * taken as the person's own statement (QToolExecutionContext
   * .ownStatementClear). Absent: not so, and any statement is a card.
   */
  readonly ownStatementClear?: boolean | undefined;
  /**
   * This answer was started before its turn was read (voice speculation,
   * latency2). Until `decided` settles true nothing it produces may leave
   * the answer: live text is held, nothing is stored, and only READ_ONLY
   * tools run. Settled false, it is dropped unsaid and unstored. Absent:
   * an ordinary answer.
   */
  readonly speculation?: QAnswerSpeculation | undefined;
  /**
   * The turn was spoken and its answer is said aloud (the utterance came
   * from a voice line). The answer is shaped for the ear: short, answer
   * first, lists on screen (natural conversation, 2026-10-07). Absent:
   * a typed turn.
   */
  readonly spoken?: boolean | undefined;
};

export type QAnswerSpeculation = {
  /** True: adopted as the turn's answer. False: cancelled. */
  readonly decided: Promise<boolean>;
};

/** A speculative answer reached a side effect and was then cancelled. */
export class QSpeculationCancelledError extends Error {
  constructor() {
    super("speculative answer cancelled");
    this.name = "QSpeculationCancelledError";
  }
}

export type QCapabilityManifest = {
  readonly navigate: readonly QNavigateDestination[];
  readonly documents: readonly string[];
  readonly visibilityChange: boolean;
  /**
   * R33: what only the person can do, on a screen (an OAuth consent, a
   * password, a file from their device): Q offers the screen by name.
   */
  readonly offers?:
    | readonly {
        readonly does: string;
        readonly destination: QNavigateDestination;
      }[]
    | undefined;
};

export type QResearchDirective = {
  /** OFFERED: the model holds the research tools; nothing is forced. */
  readonly mode: "EXPLICIT" | "ONLY_IF_EMPTY" | "OFFERED" | "NEVER";
  readonly announceSourceChange: boolean;
  /**
   * A question to Q with research up: a platform lookup the world can also
   * answer (prospective investors) that came back empty or thin may fall
   * back to public sources.
   */
  readonly fallback?: boolean | undefined;
};

export type QAnswerOutcome =
  | { readonly kind: "NOT_CONFIGURED" }
  | {
      /** The Q message the gateway produced, and the routing policy it ran under. */
      readonly kind: "ANSWERED";
      /**
       * Null when Q deliberately says nothing: a turn it could not make out,
       * right after it already asked them to say it again. The run still
       * completes; a voice keeps listening.
       */
      readonly messageId: string | null;
      readonly modelPolicyVersion: string;
      /** The prompt bundle that produced the answer (CQ-Q-006). */
      readonly promptBundleVersion: string;
      /**
       * C3 (13 Nov 2026): the offer this answer closed with, bound by code
       * to a tool offered in this run and still said in the stored answer.
       * Absent: the answer made no offer code could carry out.
       */
      readonly offer?: QRecordedOffer | undefined;
    }
  | {
      /**
       * Model execution ended without an answer: a coded, retryable-or-not
       * failure (timeout, budget, cancellation, no eligible provider). No
       * provider text travels with it.
       */
      readonly kind: "FAILED";
      readonly diagnosticCode: QFailureDiagnosticCode;
      /**
       * Live 14 Nov 2026 (run b58ece1a): the model answered, but its answer
       * came back malformed (refused at its structure). The run record
       * keeps the coarse diagnostic code (the stored vocabulary is fixed);
       * this lets Q say what happened instead of "can't reach" a service
       * that answered. Absent for every other failure.
       */
      readonly cause?: "MALFORMED_OUTPUT" | undefined;
    };

/**
 * C3 (13 Nov 2026): an offer Q made, as a record a yes binds to. `action`
 * is a tool offered in the run that made it (or the document writer,
 * ANALYST_OFFER_DOCUMENT); `request` is what exactly it would do; `said`
 * is the offer sentence as the person read it. Never an approval: taking
 * it up runs the tool through its own authorize step and approval rules.
 */
export type QRecordedOffer = {
  readonly action: string;
  readonly request: string;
  readonly said: string;
  /**
   * Addendum 14 Nov 2026: the material uncertainty the offer would resolve
   * (Q's statement and its standing then), carried onto the diligence
   * request a yes prepares. Absent: none.
   */
  readonly about?:
    { readonly statement: string; readonly standing: string } | undefined;
  /**
   * Live 14 Nov 2026 (D12-D14): the company the uncertainty is about, as
   * code resolved it for the turn (the reader's named company, read by the
   * run). Absent: not resolved. It is whom the request goes to.
   */
  readonly counterparty?: QResolutionCounterparty | undefined;
};

/** The company an open resolution item is about (code's resolution). */
export type QResolutionCounterparty = {
  readonly kind: "COMPANY";
  readonly id: string;
  readonly name: string | null;
};

/**
 * Live 14 Nov 2026 (scenario 3, D12-D14): a material uncertainty about a
 * counterparty that the founder can settle, with the route the stage
 * allows, recorded by code when Q offered to resolve it. Any later turn
 * that takes it up or asks for it resolves to this item: the vehicle's
 * inputs (whom, what it resolves, a suggested title) come from here, never
 * from re-reading the words. Grants nothing: the vehicle still runs its
 * own authorize step and its approval binds to the exact payload.
 */
export type QOpenResolution = {
  /** The run whose answer recorded it. */
  readonly runId: string;
  /** The vehicle the stage allowed (e.g. diligence_documents). */
  readonly action: string;
  readonly counterparty: QResolutionCounterparty;
  readonly about: { readonly statement: string; readonly standing: string };
  /** A document title code suggests from the statement. */
  readonly title: string;
};

export type QAnswerPort = {
  readonly answer: (request: QAnswerRequest) => Promise<QAnswerOutcome>;
  /**
   * Q's own sentence for a run whose answer FAILED, from the conversation
   * core's failure ledger (CQ-QX-005): named by the subsystem that failed,
   * and undefined when the ledger says the person has already been told.
   * A port, not graph state: checkpoints hold coded outcomes, never prose.
   * Read once; the port forgets it.
   */
  readonly failureNotice?: (runId: string) => string | undefined;
  /**
   * Start the turn's read-only preparation (conversation, context, tools,
   * the person's own facts) while the caller is still reading the turn;
   * the answer that follows for the same run takes it up. Optional and
   * best effort: an answer never depends on it having been called.
   */
  readonly warm?: (request: QAnswerRequest) => void;
  /**
   * Start reading the person's latest turn as soon as PREFLIGHT has passed
   * (ADR 0035), beside the Context Firewall. Its input is only their own
   * message and their own recent turns in this run's conversation; it is
   * a reading, never an answer, and nothing is said or done from it until
   * the answer for the same run takes it up. Optional and best effort.
   */
  readonly preread?: (input: QPrereadInput) => void;
  /**
   * The run was refused (or ended) before its answer: an early reading is
   * dropped unused.
   */
  readonly discard?: (runId: string) => void;
};

export type QPrereadInput = {
  readonly runId: QRunId;
  readonly tenantId: TenantId;
  readonly actor: ActorContext;
  readonly correlationId: string;
  readonly signal?: AbortSignal | undefined;
  /**
   * Owner 2026-10-17 (TURN_READER v55): the page's own registered controls
   * (ids, kinds, states, a tab's visible name), exactly what the firewall
   * passes on in the plan's screen, so the early reading can choose one.
   */
  readonly screenControls?: QPageManifest["controls"] | undefined;
  /**
   * Q intelligence step 1: the screen's route, device zone and surface,
   * for the early reading's situation header. Closed kinds and their own
   * clock only; no entity rides here.
   * Owner live 7 Nov (R2): plus the record on screen by id, as the
   * firewall passed it on (screenWithin), so the reader is told what is
   * on their screen by name -- it resolved "their elevator" by recency
   * alone, to a company no longer on screen.
   */
  readonly situationScreen?:
    | {
        readonly route: QScreenRoute;
        readonly timeZone?: string | undefined;
        readonly surface?: QAskSurface | undefined;
        readonly companyId?: string | undefined;
        readonly investorOrganisationId?: string | undefined;
      }
    | undefined;
};

export function createUnconfiguredQAnswer(): QAnswerPort {
  return {
    answer: () => Promise.resolve({ kind: "NOT_CONFIGURED" }),
  };
}

// ---------------------------------------------------------------------------
// Tool seam (doc 12 §28-29, §33; doc 15 §49-52; doc 22 §83-87). Implemented
// by @capital-q/q-tools behind the Capital Q-owned Tool Registry. The
// answer seam offers a run only what this port returns for its plan, and
// executes a model's proposal only through this port. Nothing here names
// a table, a query, a provider or a model.
// ---------------------------------------------------------------------------

/** What a tool run receives: the actor, the run, the plan. Never a credential. */
export type QToolExecutionContext = {
  readonly actor: ActorContext;
  readonly runId: QRunId;
  readonly correlationId: CorrelationId;
  readonly capability: QCapability;
  readonly plan: PermittedContextPlan;
  readonly signal?: AbortSignal | undefined;
  /**
   * "CODE": code calls this tool itself (Q's page-move decision resolving a
   * record it named through open_page's own authorize step). Set only by a
   * code port that builds its own call; a model's proposal never carries
   * it. It does not widen authority: the tool's authorize step still
   * decides. Batch-9 replay: the Q Workspace hides the page-moving tools
   * from the model, and without this the same filter refused code's own
   * lookups, so no record the decision named could resolve.
   */
  readonly invokedBy?: "CODE" | undefined;
  /**
   * Live 17 Nov 2026 (run 0f483277): the turn reader read this turn as a
   * question that asks Q to do nothing and takes up no offer Q made here.
   * No tool that prepares a card for their approval (a consequential
   * proposal) is offered, loaded or executed on it; the question is
   * answered. Decided by code from the reading's fields, never by the
   * model. Absent: no such limit.
   */
  readonly asksNoAction?: boolean | undefined;
  /**
   * ADR 0081 (owner decision 105): the turn reader read this turn clearly
   * as the person's own words to Q -- a typed message, or a voice
   * transcript it read as clear, not at low confidence, not re-heard by
   * sound, addressed to Q and about no named other company or person. Only
   * then may a founder's own statement about their own company be recorded
   * at once, with no card. Decided by code from the reading's fields,
   * never by the model. Absent: not clear, and the card stays.
   */
  readonly ownStatementClear?: boolean | undefined;
  /**
   * The person's latest message in this run, verbatim (CQ-Q-RESEARCH-001
   * §9). A tool that sends anything outside Capital Q composes its request
   * from these words and from authorised public identity — never from a
   * model's argument as given. Absent when a caller has no conversation.
   */
  readonly conversation?:
    | {
        readonly latestUserText: string;
        /**
         * ADR 0081: the conversation and the stored message the latest
         * words are, for the idempotency key of a statement recorded at
         * once. Absent: no such key, and no record without a card.
         */
        readonly conversationId?: string | undefined;
        readonly messageId?: string | undefined;
        /**
         * The person's own earlier messages, most recent last (at most a
         * few): their words too, for a look-up that refers back ("look
         * her up"). Never Q's words.
         */
        readonly earlierUserText?: readonly string[] | undefined;
        /**
         * What Q said to them earlier in this conversation (a few
         * messages, most recent last). A tool that sends anything outside
         * Capital Q may take from it only the name of whom they pointed at
         * ("the top one"), checked against these words; nothing else.
         */
        readonly earlierQText?: readonly string[] | undefined;
        /**
         * TURN_READER v104: the reading's answer to whether they ask for
         * newer information. Absent: no reading, and the read cache
         * decides from latestUserText as before.
         */
        readonly wantsFresh?: boolean | undefined;
        /**
         * Private material this run holds (facts beyond network-visible,
         * recalled memory, private tool reads), as text, read when a tool
         * composes a request that leaves Capital Q. Never sent: a word only
         * it holds is withheld from that request (q-research egress).
         */
        readonly privateText?: (() => readonly string[]) | undefined;
      }
    | undefined;
  /**
   * What this turn is about, from its reading (lead 2026-10-02): the tool
   * offer narrows to the core, these capability areas and these tools.
   * Absent or empty: the purpose's list, ranked and bounded as before.
   */
  readonly focus?: QToolFocus | undefined;
};

/**
 * The parts of the app a turn is about (capability areas, e.g.
 * "Relationships") and the tools it named (provider names). Decided by
 * code from the turn's reading, never by the answer's model.
 */
export type QToolFocus = {
  readonly areas: readonly string[];
  readonly tools: readonly string[];
  /**
   * A request to act that named no tool (lead 2026-10-03, run d396af2f):
   * the purpose's tools are all kept, and the areas only add the declared
   * app actions in them. Absent: the areas narrow the purpose's tools.
   */
  readonly widen?: boolean | undefined;
  /**
   * A question to Q (tool budget 2026-10-12): only READ_ONLY tools, the
   * browser's own actions and what the turn named are offered; every
   * change-making tool, core or not, stays one `use_capability` call
   * away. Narrows the offer (cost) only: what may execute is decided
   * without the focus, exactly as before.
   */
  readonly readsOnly?: boolean | undefined;
  /**
   * Batch 17 (owner live 9 Nov): the turn reader read this turn as about
   * the person's own records (THEIR_OWN_RECORDS, or saving to their own
   * profile). Their own organisation's declared actions are then offered
   * beside the run's purpose, wherever the plan holds their own scopes.
   */
  readonly ownRecords?: boolean | undefined;
};

/**
 * One tool the registry offers for a run: its Capital Q identity and
 * the provider-neutral declaration the model sees. The declaration's
 * name is a projection the registry chose; the model never learns the
 * tool id, version or class.
 */
export type QOfferedTool = {
  readonly toolName: QToolName;
  readonly toolVersion: number;
  readonly classification: QToolClassification;
  readonly definition: ModelToolDefinition;
  /** The approved stage a person may see while this tool runs, if any. */
  readonly visibleStage: QVisibleStage | null;
  /**
   * Calling it prepares a card for the person's approval (a consequential
   * proposal), other than recording what they told Q about their own
   * organisation. Held back on a turn that asks for no action.
   */
  readonly preparesCard?: true | undefined;
};

/** A model's proposal, exactly as the gateway normalised it. Untrusted input. */
export type QToolProposal = {
  readonly callId: string;
  readonly name: ModelToolName;
  readonly arguments: unknown;
};

/**
 * The bounded, structured result of a tool call (doc 22 §86): typed data
 * on success, a stable code and a safe sentence otherwise. No stack
 * trace, no raw row, no provider or database message ever travels here.
 */
export type QToolResult =
  | { readonly ok: true; readonly data: unknown }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: string;
        readonly safeMessage: string;
      };
    };

export type QToolCallStatusOutcome = "SUCCEEDED" | "DENIED" | "FAILED";

export type QToolCallOutcome = {
  readonly callId: string;
  /** Null when the proposal named nothing the registry offered. */
  readonly toolName: QToolName | null;
  readonly toolVersion: number | null;
  readonly classification: QToolClassification | null;
  readonly status: QToolCallStatusOutcome;
  /** Stable UPPER_SNAKE_CASE code when not SUCCEEDED. */
  readonly failureCode: string | null;
  /** The sensitivity class of the data returned, when SUCCEEDED. */
  readonly sensitivity: QSensitivityClass | null;
  readonly result: QToolResult;
  readonly latencyMs: number;
};

export type QToolPort = {
  /** The minimum tool set for this run's purpose, actor and plan. Deterministic. */
  readonly offer: (
    context: QToolExecutionContext,
  ) => Promise<readonly QOfferedTool[]>;
  /**
   * Everything relevant to this purpose, actor and plan, before a turn's
   * focus narrows it (lead 2026-10-02): what the turn reader is told Capital
   * Q can do, so an action not offered to the answer is still named and
   * reached. Absent: the offer is the list.
   */
  readonly available?:
    | ((context: QToolExecutionContext) => Promise<readonly QOfferedTool[]>)
    | undefined;
  /**
   * The plan class's stable tool catalogue, sorted by name: every tool
   * this purpose, actor and plan may be offered on any turn. Sent to the
   * model unchanged from turn to turn so the provider's prompt cache holds
   * it, with the turn's offer as what may be called. Never authority: a
   * call is executed only through `execute`, which checks the run's offer.
   * Absent: the offer is sent as the tool list, as before.
   */
  readonly catalogue?:
    | ((context: QToolExecutionContext) => Promise<readonly QOfferedTool[]>)
    | undefined;
  /** Validate → authorise → execute → validate output. Never throws for a bad proposal. */
  readonly execute: (
    proposal: QToolProposal,
    context: QToolExecutionContext,
  ) => Promise<QToolCallOutcome>;
};

// ---------------------------------------------------------------------------
// Action seam (doc 12 §29-§32; doc 15 §50, §53; CQ-Q-008). Implemented by
// @capital-q/q-actions. The graph asks whether this run has a consequential
// action to prepare; if one is proposed the run pauses for a human, and
// after a valid approval the graph asks the same port to execute it. The
// port re-verifies authority, approval, hash and idempotency on its own:
// nothing the graph remembers, and nothing a person clicked, is authority.
// ---------------------------------------------------------------------------

export type QActionPrepareContext = QOrchestrationSubjectContext & {
  readonly actor: ActorContext;
  readonly correlationId: CorrelationId;
  readonly plan: PermittedContextPlan;
};

export type QActionPrepareOutcome =
  /** Nothing consequential to do for this run. */
  | { readonly kind: "NONE" }
  /**
   * An action was proposed and an approval requested atomically; the run
   * is now AWAITING_APPROVAL and the person must decide.
   */
  | {
      readonly kind: "AWAITING_APPROVAL";
      readonly actionId: QActionProposalId;
      readonly approvalId: QApprovalId;
    };

export type QActionExecuteContext = {
  readonly actor: ActorContext;
  readonly runId: QRunId;
  readonly tenantId: TenantId;
  readonly correlationId: CorrelationId;
  readonly actionId: QActionProposalId;
  readonly signal?: AbortSignal | undefined;
};

/** The durable execution outcome; success is stated by the record, never by a model. */
export type QActionExecuteOutcome =
  | { readonly kind: "EXECUTED" }
  | { readonly kind: "FAILED"; readonly failureCode: string }
  /** The approval was rejected, expired or revoked: the run ends without a side effect. */
  | { readonly kind: "NOT_APPROVED"; readonly reason: string }
  /** Authority no longer holds at execution time; nothing ran. */
  | { readonly kind: "BLOCKED"; readonly reason: string }
  /** Another worker holds or held the claim; the record's state is the answer. */
  | { readonly kind: "ALREADY_EXECUTED" }
  | { readonly kind: "IN_PROGRESS" }
  | { readonly kind: "RECONCILIATION_REQUIRED"; readonly failureCode: string };

export type QActionPort = {
  readonly prepare: (
    context: QActionPrepareContext,
  ) => Promise<QActionPrepareOutcome>;
  readonly executeApproved: (
    context: QActionExecuteContext,
  ) => Promise<QActionExecuteOutcome>;
};

/** No consequential action can be prepared or executed. Production until real action tools exist. */
export function createUnconfiguredQActions(): QActionPort {
  return {
    prepare: () => Promise.resolve({ kind: "NONE" }),
    executeApproved: () =>
      Promise.resolve({ kind: "BLOCKED", reason: "ACTIONS_NOT_CONFIGURED" }),
  };
}

/** No tools at all: the model is told so and cannot propose any. */
export function createUnconfiguredQTools(): QToolPort {
  return {
    offer: () => Promise.resolve([]),
    execute: (proposal) =>
      Promise.resolve({
        callId: proposal.callId,
        toolName: null,
        toolVersion: null,
        classification: null,
        status: "DENIED",
        failureCode: "TOOL_NOT_AVAILABLE",
        sensitivity: null,
        result: {
          ok: false,
          error: {
            code: "TOOL_NOT_AVAILABLE",
            safeMessage: "No tool is available in this context.",
          },
        },
        latencyMs: 0,
      }),
  };
}

/**
 * Decides whether orchestration should pause for a person after context is
 * resolved. Production never pauses here: clarification and approval
 * (CQ-Q-008) will replace this with their own semantics. The seam exists so
 * durable pause/resume can be proven without inventing either.
 */
export type QPausePolicy = {
  readonly shouldPause: (
    context: QOrchestrationSubjectContext,
  ) => Promise<boolean> | boolean;
};

export const neverPause: QPausePolicy = { shouldPause: () => false };
