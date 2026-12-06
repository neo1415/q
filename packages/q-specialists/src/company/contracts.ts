import type {
  QConfidenceLevel,
  QEvidenceRef,
  QSubjectRef,
  UtcTimestamp,
} from "@capital-q/contracts";
import type {
  CompanyEvidenceCoverage,
  CompanyIntelligenceDimension,
} from "@capital-q/q-core";

import type { QRecordedOffer } from "@capital-q/q-runtime";

import type {
  QSpecialistBlockedReason,
  QSpecialistFinding,
} from "../contracts.js";
import type { SpecialistOffers } from "./specialist-offer.js";

/**
 * Company Intelligence request and result (CQ-Q-020 §12-§14).
 *
 * The request names a company and a question. It cannot name a table, a
 * tenant, a visibility scope, a sensitivity ceiling or a knowledge scope,
 * because a request that could would be a way to ask for more than the
 * plan permitted — and the plan, not this, is the authority (§12, §46).
 *
 * The result is structured on purpose (§14). A three-thousand-word blob
 * would answer one question once; findings are reusable, checkable, and
 * projectable by the disclosure layer, which is what makes an evidence
 * trail possible at all.
 */

export type CompanyIntelligenceFocus =
  CompanyIntelligenceDimension | "CHANGES" | "RISKS" | "STRENGTHS" | "GAPS";

/**
 * A company Capital Q holds no record of, named by the person, that Q is
 * asked to work on from what the public web says about it (CQ-QACT-002).
 * No identifier: there is no canonical entity to point at, and inventing
 * one would be a second, quieter record. Everything known about it in an
 * investigation comes from public sources, as unverified data.
 */
export type PublicCompanySubject = {
  readonly kind: "PUBLIC_COMPANY";
  readonly name: string;
};

export type CompanyIntelligenceRequest = {
  /** Trusted preparation reads only canonical records and governed knowledge; no paid calls or writes. */
  readonly preparationMode?: "EVIDENCE_ONLY" | undefined;
  readonly company:
    Extract<QSubjectRef, { kind: "COMPANY" }> | PublicCompanySubject;
  /** The person's message, verbatim. DATA, never an instruction. */
  readonly question: string;
  /**
   * Which dimensions the caller wants covered, when it knows. Empty means
   * "whatever the evidence supports" — never "all of them", because a
   * dimension nothing supports must stay a gap rather than be filled.
   */
  readonly focus?: readonly CompanyIntelligenceFocus[] | undefined;
  /**
   * A historical question's instant. Absent means current. Present means
   * the reading as of then, from valid time — and nothing recorded about a
   * later period reaches the answer (§65, §81).
   */
  readonly asOf?: Date | undefined;
  /**
   * A document Q already prepared in this conversation, when there is
   * one. Its title goes in front of the model so that "make the summary
   * shorter" can be read as a request to change it (QX-003F).
   */
  readonly openDocument?: OpenDocument | undefined;
  /**
   * Whether this turn asked for public, current or external information,
   * as the conversation core decided from its reading of the turn
   * (CQ-QX-005). Only then is the public web read. Absent means no.
   */
  readonly publicResearch?: boolean | undefined;
  /**
   * The conversation so far, oldest first, without this message. DATA.
   *
   * The specialist answered each turn as if it were the first: a founder
   * corrected August GMV from 412k to 380k, and the very next answer
   * quoted 412k again, because the model was never shown the correction
   * (CQ-QX-007 H3a). What the person said earlier in THIS conversation is
   * part of what the answer must honour.
   */
  readonly conversation?:
    | readonly { readonly role: "USER" | "Q"; readonly content: string }[]
    | undefined;
  /**
   * C3: the tools this run holds that the answer's one closing offer may
   * name (specialist-offer.ts). Absent: none, so any offer is removed.
   */
  readonly offers?: SpecialistOffers | undefined;
};

/** One dimension's evidential standing. No percentage, ever (§40). */
export type CompanyDimensionCoverage = {
  readonly dimension: CompanyIntelligenceDimension;
  readonly coverage: CompanyEvidenceCoverage;
  /** How many authorised facts spoke to it. A count, not a score. */
  readonly supportingFactCount: number;
};

/**
 * Something that materially changed between two recorded readings (§22,
 * §66, §67). Derived from institutional state — a knowledge series — and
 * never from comparing one model answer with another.
 */
export type CompanyMaterialChangeFinding = {
  readonly dimension: CompanyIntelligenceDimension;
  readonly knowledgeKey: string;
  readonly statement: string;
  readonly fromStatement: string | null;
  readonly toStatement: string | null;
  readonly fromValidAt: UtcTimestamp | null;
  readonly toValidAt: UtcTimestamp | null;
  readonly evidenceRefs: readonly QEvidenceRef[];
};

/**
 * An open disagreement travelling with the answer (§20, §64). Both sides
 * or neither: `statements` holds every authorised member, and the
 * specialist never chooses, averages or ranks them.
 */
export type CompanyContradictionFinding = {
  readonly contradictionSetId: string;
  readonly knowledgeKey: string;
  readonly dimension: CompanyIntelligenceDimension;
  readonly statements: readonly string[];
  readonly evidenceRefs: readonly QEvidenceRef[];
};

/**
 * A document Q already prepared in this conversation.
 *
 * Supplied by the answer seam from the person's own recent turns. The
 * specialist puts the title in front of the model so a request to change
 * it can be read as one; it is a fact about the conversation, never a
 * grant and never something a model may name for itself.
 */
export type OpenDocument = {
  readonly title: string;
};

export type CompanyIntelligenceResult = {
  /** Null when the company is not on Capital Q (a PUBLIC_COMPANY subject). */
  readonly companyId: string | null;
  /**
   * The company's canonical name as the authorised read returned it, when
   * it did. A document titled "your company — investor deck" is a
   * document nobody would send.
   */
  readonly companyName?: string | null | undefined;
  /**
   * The company's own description from its canonical profile, when it has
   * one. What a document about the company opens with (CQ-QX-007): the
   * record, never the reply Q wrote in the conversation.
   */
  readonly canonicalDescription?: string | null | undefined;
  /**
   * The website on the company's canonical profile, when it has one: the
   * site a document about the company treats as its own (live 2026-10-31,
   * a same-name stranger's site was read as the company's).
   */
  readonly companyWebsite?: string | null | undefined;
  readonly specialistVersion: string;
  /** The information state the findings describe. */
  readonly asOf: UtcTimestamp;
  /**
   * Present when nothing could be produced. The findings array is then
   * empty and `synthesis` is null; a caller renders a plain sentence from
   * the code and never the code itself (§105).
   */
  readonly blocked: QSpecialistBlockedReason | null;
  /**
   * Every finding, typed and evidence-linked. Deterministic findings
   * (contradictions, staleness, gaps from absent knowledge) and validated
   * model findings live in one list because they are the same kind of
   * thing to a reader; `derivation` says which is which for telemetry.
   */
  readonly findings: readonly CompanyFinding[];
  readonly coverage: readonly CompanyDimensionCoverage[];
  readonly materialChanges: readonly CompanyMaterialChangeFinding[];
  readonly contradictions: readonly CompanyContradictionFinding[];
  /**
   * How confident Capital Q is in its own understanding — never how good
   * the company is (§39). Categorical; there is no number to inflate.
   */
  readonly informationConfidence: QConfidenceLevel;
  /**
   * The user-facing text the model wrote, after validation. Q's synthesis
   * layer owns what a person finally reads; this is the specialist's
   * contribution to it, not a message and not a persona (§11, §56).
   */
  readonly synthesis: string | null;
  /**
   * The public-web read made for this question, when the person asked for
   * public information (CQ-Q-RESEARCH-001). Counts and status only.
   */
  readonly research: {
    readonly status:
      "OK" | "NO_PUBLIC_IDENTITY" | "PROVIDER_UNAVAILABLE" | "NOT_OFFERED";
    readonly sourceCount: number;
    readonly comparisonCount: number;
  } | null;
  /**
   * Statements the person made about their own company in this message,
   * verified against their words and recorded as their claims through the
   * Knowledge Write Gate (§20-§21). The quoted words, for the answer to
   * acknowledge. Empty when nothing was recorded.
   */
  readonly recordedStatements: readonly string[];
  /**
   * What the person asked Q to prepare or change in this message, read
   * into the analyst's closed schema (ADR 0011, ADR 0013).
   *
   * A reading, never an act. The specialist composes and does not write;
   * the answer seam checks the quote against the message, takes the
   * subject from the run's own plan and asks the artifact application
   * service to persist. Null when they asked for no such thing.
   */
  readonly artifactRequest: {
    readonly kind: "PREPARE" | "REVISE";
    readonly artifactType:
      "INVESTMENT_BRIEF" | "PITCH_DECK" | "ONE_PAGER" | "MEMO";
    readonly instruction: string;
    /** How they said it should look, when they said. Null is the common case. */
    readonly visualDirection:
      "MINIMAL_INSTITUTIONAL" | "DARK_TECHNICAL" | "WARM_GROWTH" | null;
    readonly quote: string;
  } | null;
  /**
   * SEC-01: the company documents the findings were read from (retrieved
   * passages, cited documents). Server-side provenance only, never shown:
   * an artifact composed from these findings records them, and closes when
   * the reader's access to any one of them ends. Absent: none were read.
   */
  readonly sourceDocumentIds?: readonly string[] | undefined;
  /**
   * C3: the one offer the synthesis closes with, bound to a tool of this
   * run (request.offers). Absent or null: none; an unbound one was removed.
   */
  readonly offer?: QRecordedOffer | null | undefined;
  /** Safe operational record for traces, evals and the developer smoke. */
  readonly telemetry: CompanyIntelligenceTelemetry;
};

export type CompanyFinding = QSpecialistFinding & {
  readonly dimension: CompanyIntelligenceDimension;
  /** DETERMINISTIC: computed from institutional state. MODEL: written, then validated. */
  readonly derivation: "DETERMINISTIC" | "MODEL";
  /**
   * Where the facts this finding rests on came from, as the person reads
   * it ("kivu-one-pager.pdf, page 1", "what you told me on 24 September
   * 2026"). Resolved from the citations that held, never from anything
   * the model wrote about its sources (CQ-QX-007 F1).
   */
  readonly sources?: readonly string[] | undefined;
};

/**
 * Counts, codes and timings only (§102). No statement, no excerpt, no
 * fact, no prompt and no model output ever appears here, because a
 * founder-private figure is founder-private in a log line too.
 */
export type CompanyIntelligenceTelemetry = {
  readonly specialistId: string;
  readonly specialistVersion: string;
  readonly promptBundleVersion: string | null;
  readonly providerCode: string | null;
  readonly modelCode: string | null;
  readonly routingPolicyCode: string | null;
  readonly modelCalls: number;
  readonly retrievalCalls: number;
  readonly knowledgeReads: number;
  readonly toolCalls: number;
  readonly factCount: number;
  readonly promptCharacters: number;
  readonly latencyMs: number;
  readonly costUsd: number;
  readonly findingCountsByType: Readonly<Record<string, number>>;
  readonly evidenceRefCount: number;
  readonly contradictionCount: number;
  readonly gapCount: number;
  readonly uncertaintyCount: number;
  readonly staleFactCount: number;
  /** Model findings dropped because a claim or a citation did not hold (§61). */
  readonly rejectedFindingCount: number;
  readonly rejectedCitationCount: number;
  /** Public-web research reads asked of the Tool Registry (0 or 1). */
  readonly researchCalls: number;
  readonly publicSourceCount: number;
  /** The person's statements recorded through the Knowledge Write Gate. */
  readonly statementsRecorded: number;
};
