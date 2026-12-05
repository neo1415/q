/**
 * @capital-q/q-core
 *
 * Owns: Q's governed behavioural core (doc 12 §26; doc 23 §127-129;
 * CQ-Q-006) — the Prompt Registry with its versioned, immutable,
 * provider-neutral definitions (the Q System Charter and the task
 * prompts), their variable and output schemas, the renderer that turns a
 * definition plus already-authorised inputs into a provider-neutral
 * message list with untrusted-content fences, bounded communication
 * guidance, the operating/proactivity mode vocabulary, and prompt bundle
 * identity.
 *
 * Does not own: model execution (model-gateway), the Context Firewall
 * (q-firewall), retrieval (CQ-RAG), tools (CQ-Q-007), approvals
 * (CQ-Q-008), user preference storage (a settings context), or any
 * database. Pure and server-side.
 *
 *   Charter ≠ task prompt ≠ communication profile ≠ operating mode
 *   prompt version ≠ "latest"
 *   system prompt ≠ security boundary
 */

export {
  fenceUntrusted,
  PROMPT_IDS,
  PROMPT_SLUGS,
  promptContentHash,
  PromptRenderError,
  promptVersionId,
  renderTemplate,
  templateRulesHead,
  charterSharedHead,
  templateVariables,
  UNTRUSTED_CLOSE,
  UNTRUSTED_OPEN,
  type PromptDefinition,
  type PromptId,
  type PromptKind,
  type PromptOutputSpec,
  type PromptStatus,
  type PromptVariableSpec,
  type PromptVersionId,
} from "./prompts/definition.js";

export {
  createDefaultPromptRegistry,
  createPromptRegistry,
  PROMPT_DEFINITIONS,
  PromptNotFoundError,
  type PromptRecord,
  type PromptRegistry,
} from "./prompts/registry.js";

export {
  bundleVersionOf,
  COMMUNICATION_GUIDANCE_MAX,
  renderPrompt,
  type PromptBundle,
  type PromptBundleVersion,
  type RenderedPrompt,
  type RenderRequest,
} from "./prompts/renderer.js";

export { orEmptyCase, PROMPT_EMPTY_CASES } from "./prompts/empty-cases.js";

export {
  Q_SYSTEM_V1,
  QSystemVariablesSchema,
  type QSystemVariables,
} from "./prompts/charter/q-system.v1.js";
export { Q_SYSTEM_VOICE_V1 } from "./prompts/charter/q-system-voice.v1.js";
export {
  Q_SYSTEM_VOICE_V2,
  VOICE_V2_MANNER,
} from "./prompts/charter/q-system-voice.v2.js";
export {
  Q_SYSTEM_VOICE_V3,
  VOICE_CALL_SECTION,
} from "./prompts/charter/q-system-voice.v3.js";
export { Q_SYSTEM_V2, Q_VOICE_SECTION } from "./prompts/charter/q-system.v2.js";
export {
  Q_SYSTEM_V3,
  V2_QUESTIONS,
  V3_QUESTIONS,
} from "./prompts/charter/q-system.v3.js";
export {
  Q_SYSTEM_VOICE_V4,
  VOICE_CALL_SECTION_V4,
  V4_ANSWER_LINE,
  V4_CONVERSATION_LINES,
  V4_FIRST_PERSON_LINE,
} from "./prompts/charter/q-system-voice.v4.js";
export {
  Q_PERSONALITIES,
  Q_PERSONALITY_CODES,
  personalityOf,
  type QPersonality,
  type QPersonalityCode,
} from "./personality.js";
export * from "./language/public.js";
export {
  effectiveLocale,
  spokenLanguageNote,
  supportedLanguageOf,
  writtenLanguageNote,
} from "./language.js";
export {
  hasReadinessLeadCopy,
  PLAN_OFFER_LINES,
  READINESS_LEAD_ARABIC_STEPS,
  READINESS_STEPS_ARABIC,
  readinessLeadCopy,
  type ReadinessLeadCopy,
} from "./readiness-lead-copy.js";
export { COMPANY_ANALYST_V1 } from "./prompts/tasks/company-analyst.v1.js";
export { GATEQ_INTERVIEWER_V1 } from "./prompts/tasks/gateq-interviewer.v1.js";
export { GATEQ_INTERVIEWER_V7 } from "./prompts/tasks/gateq-interviewer.v7.js";
export { GATEQ_INTERVIEWER_V8 } from "./prompts/tasks/gateq-interviewer.v8.js";
export { GATEQ_INTERVIEWER_V9 } from "./prompts/tasks/gateq-interviewer.v9.js";
export { GATEQ_INTERVIEWER_V10 } from "./prompts/tasks/gateq-interviewer.v10.js";
export { GATEQ_INTERVIEWER_V11 } from "./prompts/tasks/gateq-interviewer.v11.js";
export { GATEQ_INTERVIEWER_V12 } from "./prompts/tasks/gateq-interviewer.v12.js";
export { GATEQ_INTERVIEWER_V13 } from "./prompts/tasks/gateq-interviewer.v13.js";
export { GATEQ_INTERVIEWER_V14 } from "./prompts/tasks/gateq-interviewer.v14.js";
export {
  GATEQ_INTERVIEWER_SCHEMA_NAME,
  GATEQ_INTERVIEWER_SCHEMA_VERSION,
  GATEQ_INTERVIEWER_SCHEMA_VERSION_V2,
  GATEQ_INTERVIEWER_SCHEMA_VERSION_V3,
  GATEQ_STATEMENT_QUANTITY_UNITS,
  GateQInterviewerResultV3Schema,
  GateQStatementOpV3Schema,
  type GateQInterviewerResultV3,
  type GateQStatementOpV3,
  GATEQ_INTERVIEWER_UNTRUSTED,
  GATEQ_INTERVIEWER_UNTRUSTED_V7,
  GATEQ_STATEMENT_OPS,
  GATEQ_STATEMENT_QUANTITIES,
  GateQDisagreementActionSchema,
  GateQInterviewerResultV2Schema,
  GateQInterviewerVariablesV7Schema,
  GateQStatementOpSchema,
  GateQStatementValueSchema,
  type GateQDisagreementAction,
  type GateQInterviewerResultV2,
  type GateQInterviewerVariablesV7,
  type GateQStatementOp,
  type GateQStatementValue,
  GATEQ_TURN_INTENTS,
  GateQDimensionSchema,
  GateQInterviewerResultSchema,
  GateQInterviewerVariablesSchema,
  GateQProposedFactSchema,
  GateQProposedValueSchema,
  GateQTurnIntentSchema,
  type GateQInterviewerResult,
  type GateQInterviewerVariables,
  type GateQProposedFact,
  type GateQProposedValue,
  type GateQTurnIntent,
} from "./prompts/schemas/gateq-interviewer.js";
export { INTERVIEW_CONDUCTOR_V1 } from "./prompts/tasks/interview-conductor.v1.js";
export { INTERVIEW_CONDUCTOR_V2 } from "./prompts/tasks/interview-conductor.v2.js";
export { INTERVIEW_CONDUCTOR_V3 } from "./prompts/tasks/interview-conductor.v3.js";
export { INTERVIEW_CONDUCTOR_V4 } from "./prompts/tasks/interview-conductor.v4.js";
export { INTERVIEW_CONDUCTOR_V5 } from "./prompts/tasks/interview-conductor.v5.js";
export { INTERVIEW_CONDUCTOR_V6 } from "./prompts/tasks/interview-conductor.v6.js";
export { INTERVIEW_CONDUCTOR_V7 } from "./prompts/tasks/interview-conductor.v7.js";
export { INTERVIEW_CONDUCTOR_V8 } from "./prompts/tasks/interview-conductor.v8.js";
export { INTERVIEW_CONDUCTOR_V9 } from "./prompts/tasks/interview-conductor.v9.js";
export { INTERVIEW_CONDUCTOR_V10 } from "./prompts/tasks/interview-conductor.v10.js";
export { INTERVIEW_CONDUCTOR_V11 } from "./prompts/tasks/interview-conductor.v11.js";
export { INTERVIEW_AGENT_V1 } from "./prompts/tasks/interview-agent.v1.js";
export { INTERVIEW_AGENT_V2 } from "./prompts/tasks/interview-agent.v2.js";
export { INTERVIEW_AGENT_V3 } from "./prompts/tasks/interview-agent.v3.js";
export { INTERVIEW_AGENT_V4 } from "./prompts/tasks/interview-agent.v4.js";
export { INTERVIEW_AGENT_V5 } from "./prompts/tasks/interview-agent.v5.js";
export { INTERVIEW_AGENT_V6 } from "./prompts/tasks/interview-agent.v6.js";
export { INTERVIEW_AGENT_V7 } from "./prompts/tasks/interview-agent.v7.js";
export { INTERVIEW_AGENT_V8 } from "./prompts/tasks/interview-agent.v8.js";
export { INTERVIEW_AGENT_V9 } from "./prompts/tasks/interview-agent.v9.js";
export { INTERVIEW_AGENT_V10 } from "./prompts/tasks/interview-agent.v10.js";
export { INTERVIEW_AGENT_V11 } from "./prompts/tasks/interview-agent.v11.js";
export { INTERVIEW_AGENT_V12 } from "./prompts/tasks/interview-agent.v12.js";
export { INTERVIEW_AGENT_V13 } from "./prompts/tasks/interview-agent.v13.js";
export { INTERVIEW_AGENT_V14 } from "./prompts/tasks/interview-agent.v14.js";
export { INTERVIEW_AGENT_V15 } from "./prompts/tasks/interview-agent.v15.js";
export { INTERVIEW_AGENT_V16 } from "./prompts/tasks/interview-agent.v16.js";
export { DELEGATION_READER_V1 } from "./prompts/tasks/delegation-reader.v1.js";
export { DELEGATION_READER_V2 } from "./prompts/tasks/delegation-reader.v2.js";
export { DELEGATION_READER_V3 } from "./prompts/tasks/delegation-reader.v3.js";
export { DELEGATION_READER_V4 } from "./prompts/tasks/delegation-reader.v4.js";
export { DELEGATION_READER_V5 } from "./prompts/tasks/delegation-reader.v5.js";
export { DELEGATION_READER_V6 } from "./prompts/tasks/delegation-reader.v6.js";
export { DELEGATION_READER_V7 } from "./prompts/tasks/delegation-reader.v7.js";
export { ONBOARDING_TRANSCRIPT_READER_V1 } from "./prompts/tasks/onboarding-transcript-reader.v1.js";
export { ONBOARDING_TRANSCRIPT_READER_V2 } from "./prompts/tasks/onboarding-transcript-reader.v2.js";
export { ONBOARDING_TRANSCRIPT_READER_V3 } from "./prompts/tasks/onboarding-transcript-reader.v3.js";
export { ONBOARDING_TRANSCRIPT_READER_V4 } from "./prompts/tasks/onboarding-transcript-reader.v4.js";
export { ONBOARDING_TRANSCRIPT_READER_V5 } from "./prompts/tasks/onboarding-transcript-reader.v5.js";
export { ONBOARDING_TRANSCRIPT_READER_V6 } from "./prompts/tasks/onboarding-transcript-reader.v6.js";
export { ONBOARDING_TRANSCRIPT_READER_V7 } from "./prompts/tasks/onboarding-transcript-reader.v7.js";
export { ONBOARDING_TRANSCRIPT_READER_V8 } from "./prompts/tasks/onboarding-transcript-reader.v8.js";
export { ONBOARDING_TRANSCRIPT_READER_V9 } from "./prompts/tasks/onboarding-transcript-reader.v9.js";
export { ONBOARDING_TRANSCRIPT_READER_V10 } from "./prompts/tasks/onboarding-transcript-reader.v10.js";
export { ONBOARDING_TRANSCRIPT_READER_V11 } from "./prompts/tasks/onboarding-transcript-reader.v11.js";
export { ONBOARDING_TRANSCRIPT_READER_V12 } from "./prompts/tasks/onboarding-transcript-reader.v12.js";
export { ONBOARDING_TRANSCRIPT_READER_V13 } from "./prompts/tasks/onboarding-transcript-reader.v13.js";
export { ONBOARDING_TRANSCRIPT_READER_V14 } from "./prompts/tasks/onboarding-transcript-reader.v14.js";
export { ONBOARDING_TRANSCRIPT_READER_V15 } from "./prompts/tasks/onboarding-transcript-reader.v15.js";
export { ONBOARDING_TRANSCRIPT_READER_V16 } from "./prompts/tasks/onboarding-transcript-reader.v16.js";
export { ONBOARDING_TRANSCRIPT_READER_V17 } from "./prompts/tasks/onboarding-transcript-reader.v17.js";
export { TAXONOMY_CHOICE_V1 } from "./prompts/tasks/taxonomy-choice.v1.js";
export { TAXONOMY_CHOICE_V2 } from "./prompts/tasks/taxonomy-choice.v2.js";
export { TAXONOMY_CHOICE_V3 } from "./prompts/tasks/taxonomy-choice.v3.js";
export * from "./prompts/schemas/taxonomy-choice.js";
export { ONBOARDING_TYPED_REPLY_V1 } from "./prompts/tasks/onboarding-typed-reply.v1.js";
export { ONBOARDING_TYPED_REPLY_V2 } from "./prompts/tasks/onboarding-typed-reply.v2.js";
export { ONBOARDING_TYPED_REPLY_V3 } from "./prompts/tasks/onboarding-typed-reply.v3.js";
export { ONBOARDING_TYPED_REPLY_V4 } from "./prompts/tasks/onboarding-typed-reply.v4.js";
export { ONBOARDING_TYPED_REPLY_V5 } from "./prompts/tasks/onboarding-typed-reply.v5.js";
export { ONBOARDING_TYPED_REPLY_V6 } from "./prompts/tasks/onboarding-typed-reply.v6.js";
export { ONBOARDING_TYPED_REPLY_V7 } from "./prompts/tasks/onboarding-typed-reply.v7.js";
export { ONBOARDING_TYPED_REPLY_V8 } from "./prompts/tasks/onboarding-typed-reply.v8.js";
export { ONBOARDING_TYPED_REPLY_V9 } from "./prompts/tasks/onboarding-typed-reply.v9.js";
export { ONBOARDING_TYPED_REPLY_V10 } from "./prompts/tasks/onboarding-typed-reply.v10.js";
export { ONBOARDING_TYPED_REPLY_V11 } from "./prompts/tasks/onboarding-typed-reply.v11.js";
export {
  ONBOARDING_TYPED_REPLY_SCHEMA_NAME,
  OnboardingTypedReplyResultSchema,
  OnboardingTypedReplyVariablesSchema,
  type OnboardingTypedReplyResult,
  type OnboardingTypedReplyVariables,
} from "./prompts/schemas/onboarding-typed-reply.js";
export {
  ONBOARDING_TRANSCRIPT_READER_SCHEMA_NAME,
  ONBOARDING_TRANSCRIPT_READER_SCHEMA_VERSION,
  ONBOARDING_TRANSCRIPT_READER_V2_SCHEMA_VERSION,
  ONBOARDING_TRANSCRIPT_READER_V3_SCHEMA_VERSION,
  ONBOARDING_TRANSCRIPT_READER_V4_SCHEMA_VERSION,
  ONBOARDING_TRANSCRIPT_READER_V5_SCHEMA_VERSION,
  OnboardingTranscriptReaderResultSchema,
  OnboardingTranscriptReaderV2ResultSchema,
  OnboardingTranscriptReaderV3ResultSchema,
  OnboardingTranscriptReaderV4ResultSchema,
  OnboardingTranscriptReaderV5ResultSchema,
  OnboardingTranscriptReaderVariablesSchema,
  type OnboardingTranscriptReaderResult,
  type OnboardingTranscriptReaderV2Result,
  type OnboardingTranscriptReaderV3Result,
  type OnboardingTranscriptReaderV4Result,
  type OnboardingTranscriptReaderV5Result,
  type OnboardingTranscriptReaderVariables,
} from "./prompts/schemas/onboarding-transcript-reader.js";
export {
  DELEGATION_READER_SCHEMA_NAME,
  DELEGATION_READER_SCHEMA_VERSION,
  DelegationReaderResultSchema,
  DelegationReaderV2ResultSchema,
  DelegationReaderV3ResultSchema,
  type DelegationReaderV3Result,
  DelegationReaderV2VariablesSchema,
  DelegationReaderV4VariablesSchema,
  type DelegationReaderV4Variables,
  DelegationReaderVariablesSchema,
  type DelegationReaderResult,
  type DelegationReaderV2Result,
  type DelegationReaderV2Variables,
  type DelegationReaderVariables,
} from "./prompts/schemas/delegation-reader.js";
export {
  INTERVIEW_AGENT_SCHEMA_NAME,
  INTERVIEW_AGENT_SCHEMA_VERSION,
  InterviewAgentResultSchema,
  InterviewAgentV3VariablesSchema,
  InterviewAgentV5VariablesSchema,
  InterviewAgentV6VariablesSchema,
  InterviewAgentV7VariablesSchema,
  InterviewAgentV9VariablesSchema,
  InterviewAgentV11ResultSchema,
  InterviewAgentV16ResultSchema,
  InterviewAgentV11VariablesSchema,
  InterviewAgentVariablesSchema,
  type InterviewAgentResult,
  type InterviewAgentV11Result,
  type InterviewAgentV16Result,
  type InterviewAgentV11Variables,
  type InterviewAgentV3Variables,
  type InterviewAgentV5Variables,
  type InterviewAgentV6Variables,
  type InterviewAgentV7Variables,
  type InterviewAgentV9Variables,
  type InterviewAgentVariables,
} from "./prompts/schemas/interview-agent.js";
export { DECISION_READER_V1 } from "./prompts/tasks/decision-reader.v1.js";
export { DECISION_READER_V2 } from "./prompts/tasks/decision-reader.v2.js";
// Founder brief J7: people's words read by meaning.
export {
  DOCUMENT_KIND_READER_V1,
  MEETING_OUTCOME_READER_V1,
  ONBOARDING_MOVE_READER_V1,
  PREFERENCE_POLARITY_V1,
  UTTERANCE_CHECK_V1,
} from "./prompts/tasks/words-readers.v1.js";
export * from "./prompts/schemas/words-readers.js";
export { TURN_READER_V1 } from "./prompts/tasks/turn-reader.v1.js";
export { TURN_READER_V2 } from "./prompts/tasks/turn-reader.v2.js";
export { TURN_READER_V3 } from "./prompts/tasks/turn-reader.v3.js";
export { TURN_READER_V4 } from "./prompts/tasks/turn-reader.v4.js";
export { TURN_READER_V5 } from "./prompts/tasks/turn-reader.v5.js";
export { TURN_READER_V6 } from "./prompts/tasks/turn-reader.v6.js";
export { TURN_READER_V7 } from "./prompts/tasks/turn-reader.v7.js";
export { TURN_READER_V8 } from "./prompts/tasks/turn-reader.v8.js";
export { TURN_READER_V9 } from "./prompts/tasks/turn-reader.v9.js";
export { TURN_READER_V10 } from "./prompts/tasks/turn-reader.v10.js";
export { TURN_READER_V11 } from "./prompts/tasks/turn-reader.v11.js";
export { TURN_READER_V12 } from "./prompts/tasks/turn-reader.v12.js";
export { TURN_READER_V13 } from "./prompts/tasks/turn-reader.v13.js";
export { TURN_READER_V14 } from "./prompts/tasks/turn-reader.v14.js";
export { TURN_READER_V15 } from "./prompts/tasks/turn-reader.v15.js";
export {
  TURN_READER_V16,
  TURN_READER_V16_RECORDS,
} from "./prompts/tasks/turn-reader.v16.js";
export { TURN_READER_V17 } from "./prompts/tasks/turn-reader.v17.js";
export { TURN_READER_V18 } from "./prompts/tasks/turn-reader.v18.js";
export { TURN_READER_V19 } from "./prompts/tasks/turn-reader.v19.js";
export { TURN_READER_V20 } from "./prompts/tasks/turn-reader.v20.js";
export { TURN_READER_V21 } from "./prompts/tasks/turn-reader.v21.js";
export {
  TURN_READER_V22,
  TURN_READER_V22_HAND_OVER,
} from "./prompts/tasks/turn-reader.v22.js";
export {
  TURN_READER_V23,
  TURN_READER_V23_HAND_OVER,
} from "./prompts/tasks/turn-reader.v23.js";
export {
  TURN_READER_V24,
  TURN_READER_V24_ADDRESSED,
} from "./prompts/tasks/turn-reader.v24.js";
export {
  TURN_READER_V25,
  TURN_READER_V25_END_VOICE,
} from "./prompts/tasks/turn-reader.v25.js";
export {
  TURN_READER_V26,
  TURN_READER_V26_HAND_OVER,
} from "./prompts/tasks/turn-reader.v26.js";
export {
  TURN_READER_V27,
  TURN_READER_V27_SAVE_TO_PROFILE,
} from "./prompts/tasks/turn-reader.v27.js";
export {
  TURN_READER_V28,
  TURN_READER_V28_DIRECT,
} from "./prompts/tasks/turn-reader.v28.js";
export {
  TURN_READER_V29,
  TURN_READER_V29_DESTINATIONS,
} from "./prompts/tasks/turn-reader.v29.js";
export {
  TURN_READER_V30,
  TURN_READER_V30_ASKED_ACTION,
} from "./prompts/tasks/turn-reader.v30.js";
export {
  TURN_READER_V31,
  TURN_READER_V31_APP_ACTION,
} from "./prompts/tasks/turn-reader.v31.js";
export {
  TURN_READER_V32,
  TURN_READER_V32_ACTIONS,
} from "./prompts/tasks/turn-reader.v32.js";
export {
  TURN_READER_V33,
  TURN_READER_V33_TAIL,
} from "./prompts/tasks/turn-reader.v33.js";
export { TURN_READER_V34 } from "./prompts/tasks/turn-reader.v34.js";
export { TURN_READER_V35 } from "./prompts/tasks/turn-reader.v35.js";
export { TURN_READER_V36 } from "./prompts/tasks/turn-reader.v36.js";
export { TURN_READER_V37 } from "./prompts/tasks/turn-reader.v37.js";
export {
  TURN_READER_V38,
  TURN_READER_V38_DESTINATIONS,
} from "./prompts/tasks/turn-reader.v38.js";
export {
  TURN_READER_V39,
  TURN_READER_V39_TOOL_REQUEST,
} from "./prompts/tasks/turn-reader.v39.js";
export {
  TURN_READER_V40,
  TURN_READER_V40_DESTINATIONS,
  TURN_READER_V40_REFERENCES,
} from "./prompts/tasks/turn-reader.v40.js";
export {
  TURN_READER_V41,
  TURN_READER_V41_DESTINATIONS,
} from "./prompts/tasks/turn-reader.v41.js";
export {
  TURN_READER_V42,
  TURN_READER_V42_MESSY_WORDS,
} from "./prompts/tasks/turn-reader.v42.js";
export {
  TURN_READER_V43,
  V43_PREPARE_HEAD,
} from "./prompts/tasks/turn-reader.v43.js";
export {
  TURN_READER_V44,
  V44_UNCLEAR,
} from "./prompts/tasks/turn-reader.v44.js";
export {
  TURN_READER_V45,
  V45_FIT,
  V45_STILL_WAITING,
} from "./prompts/tasks/turn-reader.v45.js";
export {
  TURN_READER_V46,
  V46_DISCOVER,
  V46_DISCOVER_FIELDS,
} from "./prompts/tasks/turn-reader.v46.js";
export {
  TURN_READER_V47,
  V47_SUBJECT,
} from "./prompts/tasks/turn-reader.v47.js";
export {
  TURN_READER_V48,
  V48_SUBJECT,
} from "./prompts/tasks/turn-reader.v48.js";
export {
  TURN_READER_V49,
  V49_TEAM_JOB,
} from "./prompts/tasks/turn-reader.v49.js";
export {
  TURN_READER_SCHEMA_NAME,
  TURN_READER_SCHEMA_VERSION,
  TURN_READER_UNTRUSTED,
  TURN_READER_V2_SCHEMA_VERSION,
  TURN_READER_V3_SCHEMA_VERSION,
  TURN_DOCUMENT_TYPES,
  TURN_TOOL_V3_KINDS,
  TurnReaderV3ResultSchema,
  TurnToolV3Schema,
  TURN_DOCUMENT_TYPES_V5,
  TURN_READER_V5_SCHEMA_VERSION,
  TurnReaderV5ResultSchema,
  TurnReaderV7VariablesSchema,
  type TurnReaderV7Variables,
  TURN_READER_V8_SCHEMA_VERSION,
  TurnReaderV8ResultSchema,
  TurnToolV8Schema,
  TurnUnknownScreenSchema,
  type TurnReaderV8Result,
  type TurnToolV8,
  type TurnUnknownScreen,
  TURN_READER_MORE_DOCUMENTS_MAX,
  TURN_READER_V9_SCHEMA_VERSION,
  TurnReaderV9ResultSchema,
  type TurnReaderV9Result,
  TURN_READER_V11_SCHEMA_VERSION,
  TurnReaderV11ResultSchema,
  type TurnReaderV11Result,
  TURN_DOCUMENT_TYPES_V14,
  TURN_READER_V14_SCHEMA_VERSION,
  TurnReaderV14ResultSchema,
  TurnReaderV15ResultSchema,
  TURN_HAND_OVER_KINDS,
  TURN_READER_V22_SCHEMA_VERSION,
  TurnHandOverSchema,
  TurnReaderV22ResultSchema,
  TURN_READER_V24_SCHEMA_VERSION,
  TurnReaderV24ResultSchema,
  TURN_READER_V25_SCHEMA_VERSION,
  TurnReaderV25ResultSchema,
  type TurnReaderV25Result,
  TURN_READER_V27_SCHEMA_VERSION,
  TurnReaderV27ResultSchema,
  type TurnReaderV27Result,
  TURN_READER_V28_SCHEMA_VERSION,
  TURN_READER_V30_SCHEMA_VERSION,
  TURN_READER_V31_SCHEMA_VERSION,
  TurnAppActionSchema,
  TurnReaderV31ResultSchema,
  type TurnAppAction,
  type TurnReaderV31Result,
  TURN_READER_V40_SCHEMA_VERSION,
  TURN_REFERENCE_OPEN_KINDS,
  TurnReaderV40ResultSchema,
  TurnReferenceSchema,
  type TurnReaderV40Result,
  TURN_READER_V44_SCHEMA_VERSION,
  TurnReaderV44ResultSchema,
  type TurnReaderV44Result,
  TURN_READER_V45_SCHEMA_VERSION,
  TurnReaderV45ResultSchema,
  type TurnReaderV45Result,
  TURN_READER_V46_SCHEMA_VERSION,
  TurnReaderV46ResultSchema,
  type TurnReaderV46Result,
  TURN_READER_V47_SCHEMA_VERSION,
  TurnReaderV47ResultSchema,
  type TurnReaderV47Result,
  TURN_READER_V48_SCHEMA_VERSION,
  TurnReaderV48ResultSchema,
  type TurnReaderV48Result,
  TURN_READER_V49_SCHEMA_VERSION,
  TurnReaderV49ResultSchema,
  type TurnReaderV49Result,
  TURN_READER_V52_SCHEMA_VERSION,
  TurnReaderV52ResultSchema,
  type TurnReaderV52Result,
  TURN_READER_V54_SCHEMA_VERSION,
  TURN_READER_V54_UNTRUSTED,
  TURN_READER_V55_SCHEMA_VERSION,
  TURN_READER_V55_UNTRUSTED,
  TurnReaderV55ResultSchema,
  TurnReaderV55VariablesSchema,
  type TurnReaderV55Result,
  type TurnReaderV55Variables,
  TURN_READER_V56_SCHEMA_VERSION,
  TurnQuestionV56Schema,
  type TurnQuestionV56,
  TurnReaderV56ResultSchema,
  type TurnReaderV56Result,
  TURN_READER_V58_SCHEMA_VERSION,
  NamedOtherSchema,
  type NamedOther,
  TurnMeetingPrepSchema,
  type TurnMeetingPrep,
  TurnReaderV58ResultSchema,
  type TurnReaderV58Result,
  TURN_READER_V61_SCHEMA_VERSION,
  TURN_BOARD_ASKS,
  TurnReaderV61ResultSchema,
  type TurnReaderV61Result,
  TURN_READER_V62_SCHEMA_VERSION,
  TurnReaderV62ResultSchema,
  type TurnReaderV62Result,
  TurnCompareSchema,
  TURN_READER_V63_SCHEMA_VERSION,
  TURN_BOARD_ASKS_V63,
  TurnReaderV63ResultSchema,
  type TurnReaderV63Result,
  TURN_READER_V64_SCHEMA_VERSION,
  TURN_READER_V65_SCHEMA_VERSION,
  TURN_READER_V66_SCHEMA_VERSION,
  TURN_READER_V67_SCHEMA_VERSION,
  TURN_READER_V68_SCHEMA_VERSION,
  TURN_READER_V69_SCHEMA_VERSION,
  TURN_READER_V70_SCHEMA_VERSION,
  TURN_PLAN_ASK_KINDS,
  TURN_PLAN_RESEARCH,
  TURN_PLAN_SIDES,
  TURN_PLAN_SUBJECTS,
  TURN_PLAN_DELIVERABLES,
  TurnPlanAskSchema,
  type TurnPlanAsk,
  TurnReaderV70ResultSchema,
  type TurnReaderV70Result,
  TURN_READER_V74_SCHEMA_VERSION,
  TurnReaderV74ResultSchema,
  type TurnReaderV74Result,
  TURN_READER_V75_SCHEMA_VERSION,
  TurnReaderV75ResultSchema,
  type TurnReaderV75Result,
  TURN_READER_V76_RECENT_TURNS_MAX,
  TURN_READER_V76_TURN_TEXT_MAX,
  TurnReaderV76VariablesSchema,
  type TurnReaderV76Variables,
  TURN_READER_V77_SCHEMA_VERSION,
  TURN_REFERENCE_CONFIDENCES,
  TURN_READER_REFERENCES_MAX,
  TurnReaderReferenceSchema,
  type TurnReaderReference,
  TurnReaderV77ResultSchema,
  type TurnReaderV77Result,
  TURN_READER_V78_SCHEMA_VERSION,
  TURN_ANSWER_KINDS,
  type TurnAnswerKind,
  TurnAnswerKindSchema,
  TURN_READER_PARTS_MAX,
  TurnReaderPartSchema,
  type TurnReaderPart,
  TurnRememberAskSchema,
  type TurnRememberAsk,
  TurnReaderV78ResultSchema,
  type TurnReaderV78Result,
  TURN_READER_V79_SCHEMA_VERSION,
  TURN_REFERENCE_NAMED_KINDS,
  TurnReaderNamedReferenceSchema,
  TurnReaderV79ReferenceSchema,
  type TurnReaderV79Reference,
  TurnReaderV79ResultSchema,
  type TurnReaderV79Result,
  TURN_READER_V82_SCHEMA_VERSION,
  CHART_METRICS,
  type ChartMetric,
  ChartMetricSchema,
  CHART_METRIC_LABELS,
  CHART_METRIC_UNSPECIFIED,
  TURN_CHART_COMPANIES_MAX,
  TurnChartPeriodSchema,
  type TurnChartPeriod,
  TurnChartIntentSchema,
  type TurnChartIntent,
  TurnReaderV82ResultSchema,
  type TurnReaderV82Result,
  TURN_READER_V83_SCHEMA_VERSION,
  TURN_NAVIGATION_MODES,
  type TurnNavigationMode,
  TurnNavigationIntentSchema,
  type TurnNavigationIntent,
  TurnReaderV83ResultSchema,
  type TurnReaderV83Result,
  readsAsGo,
  readsAsNoNavigation,
  readsAsContext,
  TURN_READER_V90_SCHEMA_VERSION,
  TurnQuestionV90Schema,
  type TurnQuestionV90,
  TurnReaderV90ResultSchema,
  type TurnReaderV90Result,
  TURN_READER_V91_SCHEMA_VERSION,
  TurnQuestionV91Schema,
  type TurnQuestionV91,
  TurnReaderV91ResultSchema,
  type TurnReaderV91Result,
  TURN_READER_V93_SCHEMA_VERSION,
  TurnReaderV93ResultSchema,
  type TurnReaderV93Result,
  TURN_READER_V94_SCHEMA_VERSION,
  TurnReaderV94ResultSchema,
  type TurnReaderV94Result,
  TURN_READER_V95_SCHEMA_VERSION,
  TurnReaderV95ResultSchema,
  type TurnReaderV95Result,
  TURN_READER_V96_SCHEMA_VERSION,
  TurnReaderV96ResultSchema,
  type TurnReaderV96Result,
  TURN_READER_V98_SCHEMA_VERSION,
  FIT_SCOPES,
  type FitScope,
  TurnQuestionV98Schema,
  type TurnQuestionV98,
  TurnReaderV98ResultSchema,
  type TurnReaderV98Result,
  TURN_READER_V89_SCHEMA_VERSION,
  TurnListConditionsV89Schema,
  type TurnListConditionsV89,
  TurnQuestionV89Schema,
  type TurnQuestionV89,
  TurnReaderV89ResultSchema,
  type TurnReaderV89Result,
  TURN_READER_V88_SCHEMA_VERSION,
  TurnQuestionV88Schema,
  type TurnQuestionV88,
  TurnReaderV88ResultSchema,
  type TurnReaderV88Result,
  TURN_READER_V87_SCHEMA_VERSION,
  TurnNavigationIntentV87Schema,
  type TurnNavigationIntentV87,
  TurnReaderV87ResultSchema,
  type TurnReaderV87Result,
  TURN_READER_V86_SCHEMA_VERSION,
  TurnCompanyMediaAskSchema,
  type TurnCompanyMediaAsk,
  TurnReaderV86ResultSchema,
  type TurnReaderV86Result,
  TURN_READER_V85_SCHEMA_VERSION,
  TurnNavigationIntentV85Schema,
  type TurnNavigationIntentV85,
  TurnReaderV85ResultSchema,
  type TurnReaderV85Result,
  TURN_READER_V84_SCHEMA_VERSION,
  TURN_NAVIGATION_MODES_V84,
  type TurnNavigationModeV84,
  TurnNavigationIntentV84Schema,
  type TurnNavigationIntentV84,
  TurnReaderV84ResultSchema,
  type TurnReaderV84Result,
  TURN_REPLY_KINDS,
  TURN_DISCOVER_WHOM,
  TURN_REFERENCE_OPEN_KINDS_V64,
  type TurnReferenceOpenKindV64,
  TurnReferenceV64Schema,
  type TurnReferenceV64,
  TurnReaderV64ResultSchema,
  type TurnReaderV64Result,
  TurnReaderV65ResultSchema,
  type TurnReaderV65Result,
  type TurnCompare,
  compareOverFromShown,
  QUESTION_KINDS_V58,
  TurnQuestionV58Schema,
  type QuestionKindV58,
  type TurnQuestionV58,
  TurnFromShownSchema,
  type TurnFromShown,
  TurnReaderV54ResultSchema,
  type TurnReaderV54Result,
  TurnReaderV54VariablesSchema,
  type TurnReaderV54Variables,
  type TurnReference,
  type TurnReferenceOpenKind,
  TurnReaderV30ResultSchema,
  type TurnReaderV30Result,
  TurnReaderV28ResultSchema,
  TurnTimeWindowSchema,
  type TurnReaderV28Result,
  type TurnTimeWindow,
  type TurnReaderV24Result,
  type TurnHandOver,
  type TurnReaderV22Result,
  TurnToolV14Schema,
  type TurnDocumentTypeV14,
  type TurnReaderV14Result,
  type TurnReaderV15Result,
  type TurnToolV14,
  TurnToolV5Schema,
  type TurnReaderV5Result,
  type TurnToolV5,
  type TurnReaderV3Result,
  type TurnToolV3,
  TURN_TOOL_KINDS,
  TURN_TOOL_VISIBILITIES,
  TurnReaderResultSchema,
  TurnReaderV2ResultSchema,
  TurnReaderVariablesSchema,
  TurnToolSchema,
  type TurnReaderResult,
  type TurnReaderV2Result,
  type TurnTool,
  type TurnReaderVariables,
} from "./prompts/schemas/turn-reader.js";
export {
  DECISION_READER_SCHEMA_NAME,
  DECISION_READER_SCHEMA_VERSION,
  DECISIONS,
  DecisionReaderResultSchema,
  DecisionReaderVariablesSchema,
  type Decision,
  type DecisionReaderResult,
  type DecisionReaderVariables,
} from "./prompts/schemas/decision-reader.js";
export { MEMORY_EXTRACTOR_V1 } from "./prompts/tasks/memory-extractor.v1.js";
export { MEMORY_EXTRACTOR_V2 } from "./prompts/tasks/memory-extractor.v2.js";
// Decision 97: extraction lists with no count ceiling.
export {
  CLAIM_EXTRACTION_V3,
  FOUNDER_ONBOARDING_EXTRACTION_V4,
  MEMORY_EXTRACTOR_V3,
} from "./prompts/tasks/extraction-lists.v1.js";
export {
  MEMORY_EXTRACT_TYPES_V2,
  MEMORY_EXTRACTOR_V2_SCHEMA_VERSION,
  MemoryExtractItemV2Schema,
  MemoryExtractorResultV2Schema,
  MemoryExtractorResultV3Schema,
  MEMORY_EXTRACTOR_V3_SCHEMA_VERSION,
  type MemoryExtractorResultV3,
  type MemoryExtractItemV2,
  type MemoryExtractorResultV2,
  MEMORY_EXTRACT_TYPES,
  MEMORY_EXTRACTOR_SCHEMA_NAME,
  MEMORY_EXTRACTOR_SCHEMA_VERSION,
  MEMORY_KEY_PATTERN,
  MemoryExtractItemSchema,
  MemoryExtractorResultSchema,
  MemoryExtractorVariablesSchema,
  type MemoryExtractItem,
  type MemoryExtractType,
  type MemoryExtractorResult,
  type MemoryExtractorVariables,
} from "./prompts/schemas/memory-extractor.js";
export { MEETING_NOTES_V1 } from "./prompts/tasks/meeting-notes.v1.js";
export { MEETING_NOTES_V2 } from "./prompts/tasks/meeting-notes.v2.js";
export { MEETING_NOTES_V3 } from "./prompts/tasks/meeting-notes.v3.js";
export { ERRAND_REPLY_V1 } from "./prompts/tasks/errand-reply.v1.js";
export { ERRAND_REPLY_V2 } from "./prompts/tasks/errand-reply.v2.js";
export { DILIGENCE_DOCUMENT_SUMMARY_V1 } from "./prompts/tasks/diligence-document-summary.v1.js";
export { INVESTOR_PERSONA_V1 } from "./prompts/tasks/investor-persona.v1.js";
export { INVESTOR_TWIN_TURN_V1 } from "./prompts/tasks/investor-twin-turn.v1.js";
export { REHEARSAL_SCORE_V1 } from "./prompts/tasks/rehearsal-score.v1.js";
// REHEARSE block (2026-10-01)
export { INVESTOR_PERSONA_V2 } from "./prompts/tasks/investor-persona.v2.js";
export { INVESTOR_TWIN_TURN_V2 } from "./prompts/tasks/investor-twin-turn.v2.js";
export { REHEARSAL_SCORE_V2 } from "./prompts/tasks/rehearsal-score.v2.js";
export { INVESTOR_TWIN_TURN_V3 } from "./prompts/tasks/investor-twin-turn.v3.js";
export { INVESTOR_TWIN_TURN_V4 } from "./prompts/tasks/investor-twin-turn.v4.js";
export { INVESTOR_PERSONA_V3 } from "./prompts/tasks/investor-persona.v3.js";
export { INVESTOR_PERSONA_V4 } from "./prompts/tasks/investor-persona.v4.js";
export { INVESTOR_PERSONA_V5 } from "./prompts/tasks/investor-persona.v5.js";
export {
  INVESTOR_PERSONA_V6,
  INVESTOR_PERSONA_V6_CONDUCT,
} from "./prompts/tasks/investor-persona.v6.js";
export { INVESTOR_TWIN_TURN_V5 } from "./prompts/tasks/investor-twin-turn.v5.js";
export { INVESTOR_TWIN_TURN_V6 } from "./prompts/tasks/investor-twin-turn.v6.js";
export { INVESTOR_TWIN_TURN_V7 } from "./prompts/tasks/investor-twin-turn.v7.js";
export { INVESTOR_TWIN_TURN_V8 } from "./prompts/tasks/investor-twin-turn.v8.js";
export { INVESTOR_TWIN_TURN_V9 } from "./prompts/tasks/investor-twin-turn.v9.js";
export { INVESTOR_TWIN_TURN_V10 } from "./prompts/tasks/investor-twin-turn.v10.js";
export { INVESTOR_TWIN_TURN_V11 } from "./prompts/tasks/investor-twin-turn.v11.js";
export { INVESTOR_TWIN_TURN_V12 } from "./prompts/tasks/investor-twin-turn.v12.js";
export { INVESTOR_TWIN_TURN_V13 } from "./prompts/tasks/investor-twin-turn.v13.js";
export {
  INVESTOR_TWIN_TURN_V14,
  V14_STANCE,
} from "./prompts/tasks/investor-twin-turn.v14.js";
// MEET-HOST block (ADR 0037)
export { MEETING_HOST_TURN_V1 } from "./prompts/tasks/meeting-host-turn.v1.js";
export { MEETING_HOST_TURN_V2 } from "./prompts/tasks/meeting-host-turn.v2.js";
export { MEETING_SCREEN_NOTE_V1 } from "./prompts/tasks/meeting-screen-note.v1.js";
export { MEETING_HOST_TURN_V3 } from "./prompts/tasks/meeting-host-turn.v3.js";
export { MEETING_HOST_TURN_V4 } from "./prompts/tasks/meeting-host-turn.v4.js";
export { MEETING_HOST_TURN_V5 } from "./prompts/tasks/meeting-host-turn.v5.js";
export { MEETING_HOST_TURN_V6 } from "./prompts/tasks/meeting-host-turn.v6.js";
export { MEETING_CAMERA_NOTE_V1 } from "./prompts/tasks/meeting-camera-note.v1.js";
export {
  MEETING_SCREEN_NOTE_SCHEMA_NAME,
  MEETING_SCREEN_NOTE_SCHEMA_VERSION,
  MEETING_SCREEN_NOTE_UNTRUSTED,
  MeetingScreenNoteResultSchema,
  MeetingScreenNoteVariablesSchema,
  type MeetingScreenNoteResult,
  type MeetingScreenNoteVariables,
} from "./prompts/schemas/meeting-screen-note.js";
export {
  MEETING_HOST_SCHEMA_NAME,
  MEETING_HOST_SCHEMA_VERSION,
  MEETING_HOST_UNTRUSTED,
  MeetingHostResultSchema,
  MeetingHostVariablesSchema,
  type MeetingHostResult,
  MEETING_HOST_KINDS,
  MeetingHostResultV2Schema,
  type MeetingHostResultV2,
  type MeetingHostVariables,
  MEETING_HOST_UNTRUSTED_V3,
  MeetingHostVariablesV3Schema,
  type MeetingHostVariablesV3,
  MEETING_HOST_KINDS_V3,
  MEETING_HOST_UNTRUSTED_V4,
  MeetingHostResultV3Schema,
  type MeetingHostResultV3,
  MeetingHostVariablesV4Schema,
  type MeetingHostVariablesV4,
} from "./prompts/schemas/meeting-host.js";
// end MEET-HOST block
export { REHEARSAL_SCORE_V3 } from "./prompts/tasks/rehearsal-score.v3.js";
export { REHEARSAL_SCORE_V4 } from "./prompts/tasks/rehearsal-score.v4.js";
export {
  REHEARSAL_SCORE_V5,
  REHEARSAL_SCORE_V5_RULE,
} from "./prompts/tasks/rehearsal-score.v5.js";
export {
  REHEARSAL_CONCLUSIONS,
  REHEARSAL_CUES,
  REHEARSAL_CUES_V3,
  REHEARSAL_DIMENSIONS_FOR,
  REHEARSAL_APPRAISALS_V4,
  REHEARSAL_LINE_MOODS_V4,
  RehearsalTurnV4ResultSchema,
  RehearsalTurnV4VariablesSchema,
  RehearsalTurnV5VariablesSchema,
  RehearsalTurnV6VariablesSchema,
  RehearsalTurnV8VariablesSchema,
  REHEARSAL_TURN_V8_SCHEMA_VERSION,
  RehearsalTurnV8ResultSchema,
  REHEARSAL_TURN_V9_SCHEMA_VERSION,
  RehearsalTurnV9ResultSchema,
  RehearsalBeatSchema,
  REHEARSAL_BEATS_MAX,
  type RehearsalBeat,
  type RehearsalTurnV9Result,
  REHEARSAL_TURN_V10_SCHEMA_VERSION,
  RehearsalTurnV10ResultSchema,
  REHEARSAL_STANCES,
  type RehearsalStance,
  type RehearsalTurnV10Result,
  RehearsalScreenNoteSchema,
  type RehearsalTurnV8Variables,
  type RehearsalTurnV8Result,
  type RehearsalScreenNote,
  RehearsalTurnV5ResultSchema,
  RehearsalTurnV6ResultSchema,
  RehearsalTurnV7ResultSchema,
  type RehearsalTurnV7Result,
  type RehearsalTurnV6Result,
  PresenceReadingSchema,
  type PresenceReading,
  type RehearsalTurnV6Variables,
  type RehearsalTurnV5Result,
  type RehearsalTurnV5Variables,
  type RehearsalTurnV4Result,
  type RehearsalTurnV4Variables,
  RehearsalReviewLenientSchema,
  normaliseRehearsalReview,
  type RehearsalReviewLenient,
  REHEARSAL_DIFFICULTIES,
  REHEARSAL_LINE_MOODS_V3,
  RehearsalTurnV3ResultSchema,
  RehearsalTurnV3VariablesSchema,
  type RehearsalTurnV3Result,
  type RehearsalTurnV3Variables,
  REHEARSAL_DIMENSIONS,
  REHEARSAL_LINE_MOODS,
  REHEARSAL_MOVES,
  RehearsalReviewResultSchema,
  RehearsalReviewVariablesSchema,
  RehearsalTurnResultSchema,
  RehearsalTurnVariablesSchema,
  type RehearsalReviewResult,
  type RehearsalReviewVariables,
  type RehearsalTurnResult,
  type RehearsalTurnVariables,
} from "./prompts/schemas/rehearsal.js";
export {
  CounterpartPersonaLenientSchema,
  CounterpartPersonaResultSchema,
  CounterpartPersonaVariablesSchema,
  normaliseCounterpartPersona,
  normaliseCounterpartPersonaV4,
  CounterpartPersonaStoredSchema,
  CounterpartPersonaV4LenientSchema,
  CounterpartPersonaV5VariablesSchema,
  type CounterpartPersonaV5Variables,
  PERSONA_FORWARDNESS,
  PERSONA_TRAIT_SOURCES,
  PERSONA_PATIENCE,
  PERSONA_WARMTH,
  PERSONA_DODGE_TOLERANCE,
  PERSONA_CEILING,
  PERSONA_LEAVING,
  PersonaConductSchema,
  type PersonaConduct,
  CounterpartPersonaV6LenientSchema,
  type CounterpartPersonaV6Lenient,
  type CounterpartPersonaStored,
  type CounterpartPersonaV4Lenient,
  type PersonaForwardness,
  type CounterpartPersonaLenient,
  PERSONA_MOODS,
  type CounterpartPersonaResult,
  type CounterpartPersonaVariables,
} from "./prompts/schemas/investor-persona.js";
// end REHEARSE block
export { FOUNDER_RESEARCH_READER_V1 } from "./prompts/tasks/founder-research-reader.v1.js";
export {
  FOUNDER_RESEARCH_READER_SCHEMA_NAME,
  FOUNDER_RESEARCH_READER_SCHEMA_VERSION,
  FOUNDER_RESEARCH_READER_UNTRUSTED,
  FounderResearchReaderResultSchema,
  FounderResearchReaderVariablesSchema,
  type FounderResearchReaderResult,
  type FounderResearchReaderVariables,
} from "./prompts/schemas/founder-research-reader.js";
export {
  INVESTOR_TWIN_TURN_SCHEMA_NAME,
  INVESTOR_TWIN_TURN_SCHEMA_VERSION,
  INVESTOR_TWIN_TURN_UNTRUSTED,
  InvestorTwinTurnResultSchema,
  InvestorTwinTurnVariablesSchema,
  REHEARSAL_RATINGS,
  REHEARSAL_SCORE_SCHEMA_NAME,
  REHEARSAL_SCORE_SCHEMA_VERSION,
  REHEARSAL_SCORE_UNTRUSTED,
  RehearsalScoreResultSchema,
  RehearsalScoreVariablesSchema,
  type InvestorTwinTurnResult,
  type InvestorTwinTurnVariables,
  type RehearsalScoreResult,
  type RehearsalScoreVariables,
} from "./prompts/schemas/rehearsal.js";
export {
  INVESTOR_PERSONA_SCHEMA_NAME,
  INVESTOR_PERSONA_SCHEMA_VERSION,
  INVESTOR_PERSONA_UNTRUSTED,
  InvestorPersonaResultSchema,
  InvestorPersonaVariablesSchema,
  type InvestorPersonaResult,
  type InvestorPersonaVariables,
} from "./prompts/schemas/investor-persona.js";
export {
  ERRAND_REPLY_SCHEMA_NAME,
  ERRAND_REPLY_SCHEMA_VERSION,
  ERRAND_REPLY_UNTRUSTED,
  ErrandReplyResultSchema,
  ErrandReplyVariablesSchema,
  ErrandReplyVariablesV2Schema,
  ERRAND_REPLY_V2_UNTRUSTED,
  type ErrandReplyResult,
  type ErrandReplyVariables,
  type ErrandReplyVariablesV2,
} from "./prompts/schemas/errand-reply.js";
export {
  DILIGENCE_DOCUMENT_SUMMARY_SCHEMA_NAME,
  DILIGENCE_DOCUMENT_SUMMARY_SCHEMA_VERSION,
  DILIGENCE_DOCUMENT_SUMMARY_UNTRUSTED,
  DiligenceDocumentSummaryResultSchema,
  DiligenceDocumentSummaryVariablesSchema,
  type DiligenceDocumentSummaryResult,
  type DiligenceDocumentSummaryVariables,
} from "./prompts/schemas/diligence-document-summary.js";
export {
  MEETING_NOTES_SCHEMA_NAME,
  MEETING_NOTES_SCHEMA_VERSION,
  MeetingNotesResultSchema,
  MeetingNotesV2ResultSchema,
  MeetingNotesV3ResultSchema,
  MeetingNotesV3VariablesSchema,
  MeetingNextStepSchema,
  MEETING_NEXT_STEP_KINDS,
  MeetingNotesVariablesSchema,
  type MeetingNextStep,
  type MeetingNotesResult,
  type MeetingNotesV2Result,
  type MeetingNotesV3Result,
  type MeetingNotesV3Variables,
  type MeetingNotesVariables,
} from "./prompts/schemas/meeting-notes.js";
export { WELCOME_CONDUCTOR_V1 } from "./prompts/tasks/welcome-conductor.v1.js";
export { WELCOME_CONDUCTOR_V2 } from "./prompts/tasks/welcome-conductor.v2.js";
export { PRESENCE_READER_V1 } from "./prompts/tasks/presence-reader.v1.js";
export {
  PRESENCE_KEY_VALUES,
  PRESENCE_READER_SCHEMA_NAME,
  PRESENCE_READER_SCHEMA_VERSION,
  PRESENCE_READER_UNTRUSTED,
  PresenceReaderResultSchema,
  PresenceReaderVariablesSchema,
  type PresenceReaderResult,
  type PresenceReaderVariables,
} from "./prompts/schemas/presence-reader.js";
export { INVESTOR_RESEARCH_READER_V1 } from "./prompts/tasks/investor-research-reader.v1.js";
export {
  INVESTOR_RESEARCH_READER_SCHEMA_NAME,
  INVESTOR_RESEARCH_READER_SCHEMA_VERSION,
  INVESTOR_RESEARCH_READER_UNTRUSTED,
  InvestorResearchReaderResultSchema,
  InvestorResearchReaderVariablesSchema,
  type InvestorResearchReaderResult,
  type InvestorResearchReaderVariables,
} from "./prompts/schemas/investor-research-reader.js";
export {
  WELCOME_CONDUCTOR_SCHEMA_NAME,
  WELCOME_CONDUCTOR_SCHEMA_VERSION,
  WELCOME_CONDUCTOR_UNTRUSTED,
  WelcomeConductorResultSchema,
  WelcomeConductorVariablesSchema,
  type WelcomeConductorResult,
  type WelcomeConductorVariables,
} from "./prompts/schemas/welcome-conductor.js";
export {
  INTERVIEW_CONDUCTOR_SCHEMA_NAME,
  INTERVIEW_CONDUCTOR_SCHEMA_VERSION,
  INTERVIEW_CONDUCTOR_V4_SCHEMA_VERSION,
  INTERVIEW_CONDUCTOR_V5_SCHEMA_VERSION,
  INTERVIEW_CONDUCTOR_V6_SCHEMA_VERSION,
  INTERVIEW_CONDUCTOR_V7_SCHEMA_VERSION,
  INTERVIEW_CONDUCTOR_V8_UNTRUSTED,
  AnswerClaritySchema,
  type AnswerClarity,
  InterviewConductorResultSchema,
  InterviewConductorV4ResultSchema,
  InterviewConductorV5ResultSchema,
  InterviewConductorV6ResultSchema,
  InterviewConductorV7ResultSchema,
  type InterviewConductorV7Result,
  InterviewConductorV8VariablesSchema,
  type InterviewConductorV6Result,
  type InterviewConductorV8Variables,
  InterviewConductorVariablesSchema,
  InterviewOpenStepSchema,
  type InterviewConductorResult,
  type InterviewConductorV3Result,
  type InterviewConductorV4Result,
  type InterviewConductorV5Result,
  type InterviewConductorVariables,
  type InterviewConductorV3Variables,
  type InterviewConductorV4Variables,
  InterviewConductorV3VariablesSchema,
  InterviewConductorV4VariablesSchema,
  type InterviewOpenStep,
  INTERVIEW_DESTINATIONS,
  InterviewDestinationSchema,
  type InterviewDestination,
} from "./prompts/schemas/interview-conductor.js";
export { COMPANY_ANALYST_V2 } from "./prompts/tasks/company-analyst.v2.js";
export { COMPANY_ANALYST_V3 } from "./prompts/tasks/company-analyst.v3.js";
export { COMPANY_ANALYST_V4 } from "./prompts/tasks/company-analyst.v4.js";
export { COMPANY_ANALYST_V5 } from "./prompts/tasks/company-analyst.v5.js";
export { COMPANY_ANALYST_V6 } from "./prompts/tasks/company-analyst.v6.js";
export { COMPANY_ANALYST_V7 } from "./prompts/tasks/company-analyst.v7.js";
export { COMPANY_ANALYST_V8 } from "./prompts/tasks/company-analyst.v8.js";
export { COMPANY_ANALYST_V9 } from "./prompts/tasks/company-analyst.v9.js";
export { COMPANY_ANALYST_V10 } from "./prompts/tasks/company-analyst.v10.js";
export { COMPANY_ANALYST_V11 } from "./prompts/tasks/company-analyst.v11.js";
export { COMPANY_ANALYST_V12 } from "./prompts/tasks/company-analyst.v12.js";
export {
  COMPANY_ANALYST_V13,
  COMPANY_ANALYST_V13_FORMAT_SECTION,
} from "./prompts/tasks/company-analyst.v13.js";
export { COMPANY_ANALYST_V14 } from "./prompts/tasks/company-analyst.v14.js";
export { COMPANY_ANALYST_V15 } from "./prompts/tasks/company-analyst.v15.js";
export {
  COMPANY_ANALYST_V17,
  V17_CARDS_LINE,
} from "./prompts/tasks/company-analyst.v17.js";
export {
  COMPANY_ANALYST_V18,
  V18_ADVICE_LINE,
  V18_MANDATE_LINE,
  V18_NO_SCORE,
} from "./prompts/tasks/company-analyst.v18.js";
export {
  COMPANY_ANALYST_V19,
  V18_DOCUMENT_TYPES,
  V19_DOCUMENT_TYPES,
} from "./prompts/tasks/company-analyst.v19.js";
export {
  COMPANY_ANALYST_V20,
  CONVERSATION_SECTION,
  V19_ANSWER_FORMAT_HEADING,
} from "./prompts/tasks/company-analyst.v20.js";
export {
  COMPANY_ANALYST_V21,
  V20_CAVEAT_LINE,
  V21_NO_DISCLAIMER_LINE,
} from "./prompts/tasks/company-analyst.v21.js";
export {
  COMPANY_ANALYST_V22,
  V22_VISUAL_LINE,
} from "./prompts/tasks/company-analyst.v22.js";
export {
  COMPANY_ANALYST_V16,
  COMPANY_ANALYST_V16_TURN,
} from "./prompts/tasks/company-analyst.v16.js";
export { ARTIFACT_REVISION_V1 } from "./prompts/tasks/artifact-revision.v1.js";
export { ARTIFACT_REVISION_V2 } from "./prompts/tasks/artifact-revision.v2.js";
export { ARTIFACT_REVISION_V3 } from "./prompts/tasks/artifact-revision.v3.js";
export {
  ARTIFACT_REVISION_BODY_MAX,
  ARTIFACT_REVISION_SLIDES_MAX,
  ARTIFACT_REVISION_V2_SCHEMA_VERSION,
  ARTIFACT_REVISION_V3_SCHEMA_VERSION,
  ArtifactRevisionV2ResultSchema,
  ArtifactRevisionV3ResultSchema,
  type ArtifactRevisionV3Result,
  type ArtifactRevisionV2Result,
  ARTIFACT_REVISION_SCHEMA_NAME,
  ARTIFACT_REVISION_SCHEMA_VERSION,
  ARTIFACT_REVISION_SECTIONS_MAX,
  ARTIFACT_REVISION_UNTRUSTED,
  ArtifactRevisionResultSchema,
  ArtifactRevisionVariablesSchema,
  type ArtifactRevisionResult,
  type ArtifactRevisionVariables,
} from "./prompts/schemas/artifact-revision.js";
export { FOUNDER_ONBOARDING_EXTRACTION_V1 } from "./prompts/tasks/founder-onboarding-extraction.v1.js";
export { FOUNDER_ONBOARDING_EXTRACTION_V2 } from "./prompts/tasks/founder-onboarding-extraction.v2.js";
export { FOUNDER_ONBOARDING_EXTRACTION_V3 } from "./prompts/tasks/founder-onboarding-extraction.v3.js";
export { INVESTOR_MANDATE_SYNTHESIS_V1 } from "./prompts/tasks/investor-mandate-synthesis.v1.js";
export { INVESTOR_MANDATE_SYNTHESIS_V2 } from "./prompts/tasks/investor-mandate-synthesis.v2.js";
export { INVESTOR_MANDATE_SYNTHESIS_V3 } from "./prompts/tasks/investor-mandate-synthesis.v3.js";
export { FIT_EXPLANATION_V1 } from "./prompts/tasks/fit-explanation.v1.js";
export { GATEQ_DOSSIER_SYNTHESIS_V1 } from "./prompts/tasks/gateq-dossier-synthesis.v1.js";
export { GATEQ_DOSSIER_SYNTHESIS_V2 } from "./prompts/tasks/gateq-dossier-synthesis.v2.js";
export {
  GATEQ_DOSSIER_SYNTHESIS_SCHEMA_NAME,
  GATEQ_DOSSIER_SYNTHESIS_SCHEMA_VERSION,
  GATEQ_DOSSIER_SYNTHESIS_V2_SCHEMA_VERSION,
  GateqDossierSynthesisResultSchema,
  GateqDossierSynthesisResultV2Schema,
  GateqDossierSynthesisV2VariablesSchema,
  GateqDossierSynthesisVariablesSchema,
  type GateqDossierSynthesisResult,
  type GateqDossierSynthesisResultV2,
  type GateqDossierSynthesisV2Variables,
  type GateqDossierSynthesisVariables,
} from "./prompts/schemas/gateq-dossier-synthesis.js";
export { FIT_Q_VIEW_V1 } from "./prompts/tasks/fit-q-view.v1.js";
export { FIT_Q_VIEW_V2 } from "./prompts/tasks/fit-q-view.v2.js";
export { FIT_Q_VIEW_V3 } from "./prompts/tasks/fit-q-view.v3.js";
export {
  FIT_Q_VIEW_SCHEMA_NAME,
  FIT_Q_VIEW_SCHEMA_VERSION,
  FIT_Q_VIEW_VERDICTS,
  FitQViewResultSchema,
  FitQViewVariablesSchema,
  FitQViewV3VariablesSchema,
  type FitQViewResult,
  type FitQViewVariables,
  type FitQViewV3Variables,
} from "./prompts/schemas/fit-q-view.js";

export {
  AuthorisedFactSchema,
  AuthorisedFactsSchema,
  ClarifyingQuestionSchema,
  ConversationTurnSchema,
  ConversationTurnsSchema,
  ModelFindingSchema,
  ModelStatementSchema,
  TaskFrameSchema,
  type AuthorisedFact,
  type ModelFinding,
} from "./prompts/schemas/common.js";
export {
  COMPANY_ANALYST_SCHEMA_NAME,
  COMPANY_ANALYST_SCHEMA_VERSION,
  COMPANY_ANALYST_V2_SCHEMA_NAME,
  COMPANY_ANALYST_V2_SCHEMA_VERSION,
  CompanyAnalystResultSchema,
  CompanyAnalystV2ResultSchema,
  CompanyAnalystV3ResultSchema,
  COMPANY_ANALYST_V3_SCHEMA_VERSION,
  type CompanyAnalystV3Result,
  COMPANY_ANALYST_V4_SCHEMA_VERSION,
  COMPANY_ANALYST_V4_UNTRUSTED,
  COMPANY_ANALYST_V5_SCHEMA_VERSION,
  COMPANY_ANALYST_V6_SCHEMA_VERSION,
  COMPANY_ANALYST_V8_SCHEMA_VERSION,
  COMPANY_ANALYST_V5_UNTRUSTED,
  ARTIFACT_REQUEST_KINDS,
  ARTIFACT_REQUEST_TYPES,
  ARTIFACT_VISUAL_DIRECTIONS,
  ArtifactRequestSchema,
  ArtifactRequestV2Schema,
  CompanyAnalystV5ResultSchema,
  CompanyAnalystV6ResultSchema,
  CompanyAnalystV8ResultSchema,
  CompanyAnalystV12ResultSchema,
  CompanyAnalystV14ResultSchema,
  CompanyAnalystV15ResultSchema,
  CompanyAnalystV17ResultSchema,
  CompanyAnalystV19ResultSchema,
  CompanyAnalystV22ResultSchema,
  ANALYST_VISUALS,
  type CompanyAnalystV22Result,
  ANALYST_PICTURE_QUERY_MAX_LENGTH,
  ANALYST_VISUALS_V26,
  COMPANY_ANALYST_V26_SCHEMA_VERSION,
  CompanyAnalystV26ResultSchema,
  type CompanyAnalystV26Result,
  ANALYST_OFFER_DOCUMENT,
  ANALYST_OFFER_MAX_LENGTH,
  COMPANY_ANALYST_V30_SCHEMA_VERSION,
  CompanyAnalystV30ResultSchema,
  ModelOfferSchema,
  OFFER_GUIDANCE,
  type CompanyAnalystV30Result,
  type ModelOffer,
  COMPANY_ANALYST_V33_SCHEMA_VERSION,
  CompanyAnalystV33ResultSchema,
  COMPANY_ANALYST_V34_SCHEMA_VERSION,
  COMPANY_ANALYST_V35_SCHEMA_VERSION,
  CompanyAnalystV35ResultSchema,
  type CompanyAnalystV35Result,
  COMPANY_ANALYST_V36_SCHEMA_VERSION,
  CompanyAnalystV36ResultSchema,
  type CompanyAnalystV36Result,
  SPOKEN_FORM_GUIDANCE,
  ModelUncertaintySchema,
  type ModelUncertainty,
  ModelOfferV35Schema,
  type ModelOfferV35,
  UNCERTAINTY_MATTERS_FOR,
  UNCERTAINTY_RESOLVE_BY,
  UNCERTAINTY_GUIDANCE,
  CompanyAnalystV34ResultSchema,
  type CompanyAnalystV34Result,
  STATED_FIGURE_READING_GUIDANCE,
  StatedFigureReadingSchema,
  type CompanyAnalystV33Result,
  type StatedFigureReading,
  ArtifactRequestV3Schema,
  ARTIFACT_REQUEST_TYPES_V3,
  type CompanyAnalystV19Result,
  type ArtifactRequestV3,
  COMPANY_ANALYST_V17_SCHEMA_VERSION,
  ANSWER_CARDS_GUIDANCE,
  ModelAnswerCardsSchema,
  type ModelAnswerCards,
  type CompanyAnalystV17Result,
  COMPANY_ANALYST_V15_SCHEMA_VERSION,
  PROPOSAL_STATUS_GUIDANCE,
  COMPANY_ANALYST_V14_SCHEMA_VERSION,
  ModelComparisonCardsSchema,
  type CompanyAnalystV12Result,
  type CompanyAnalystV14Result,
  type CompanyAnalystV15Result,
  type ModelComparisonCards,
  CompanyAnalystV5VariablesSchema,
  type ArtifactRequest,
  type ArtifactRequestV2,
  type CompanyAnalystV5Result,
  type CompanyAnalystV6Result,
  type CompanyAnalystV8Result,
  type CompanyAnalystV5Variables,
  CompanyAnalystV4ResultSchema,
  CompanyAnalystV4VariablesSchema,
  DisplayNameRequestSchema,
  NOTHING_REMEMBERED,
  type CompanyAnalystV4Result,
  type CompanyAnalystV4Variables,
  type DisplayNameRequest,
  ProfileUpdateSchema,
  type ProfileUpdate,
  CompanyAnalystV2VariablesSchema,
  CompanyAnalystVariablesSchema,
  type CompanyAnalystResult,
  type CompanyAnalystV2Result,
  type CompanyAnalystV2Variables,
  type CompanyAnalystVariables,
} from "./prompts/schemas/company-analyst.js";
export {
  COMPANY_EVIDENCE_COVERAGE,
  COMPANY_INTELLIGENCE_DIMENSIONS,
  CompanyDimensionCoverageSchema,
  CompanyEvidenceCoverageSchema,
  CompanyIntelligenceDimensionSchema,
  CompanyIntelligenceFindingSchema,
  CompanyIntelligenceModelOutputSchema,
  CompanyMaterialChangeSchema,
  readCitationLabels,
  type CompanyEvidenceCoverage,
  type CompanyIntelligenceDimension,
  type CompanyIntelligenceFinding,
  type CompanyIntelligenceModelOutput,
  type CompanyMaterialChange,
} from "./prompts/schemas/company-intelligence.js";
export {
  CLAIM_ASSERTION_KINDS,
  CLAIM_EXTRACTION_SCHEMA_NAME,
  CLAIM_EXTRACTION_SCHEMA_VERSION,
  CLAIM_EXTRACTION_UNTRUSTED,
  CLAIM_EXTRACTION_V2_SCHEMA_VERSION,
  ClaimAsOfSchema,
  ClaimAssertionKindSchema,
  ClaimExtractionResultSchema,
  ClaimExtractionResultV2Schema,
  ClaimExtractionResultV3Schema,
  CLAIM_EXTRACTION_V3_SCHEMA_VERSION,
  type ClaimExtractionResultV3,
  ClaimExtractionVariablesSchema,
  ClaimLocatorHintSchema,
  ClaimProposedValueSchema,
  ProposedClaimSchema,
  ProposedClaimV2Schema,
  type ClaimExtractionResult,
  type ClaimExtractionResultV2,
  type ClaimExtractionVariables,
  type ClaimProposedValue,
  type ProposedClaim,
  type ProposedClaimV2,
} from "./prompts/schemas/claim-extraction.js";
export {
  FOUNDER_EXTRACTION_SCHEMA_NAME,
  FOUNDER_EXTRACTION_SCHEMA_VERSION,
  FOUNDER_FACT_KEYS,
  FounderCandidateFactSchema,
  FounderExtractionResultSchema,
  FounderExtractionV2ResultSchema,
  FounderExtractionV3ResultSchema,
  FOUNDER_EXTRACTION_V3_SCHEMA_VERSION,
  type FounderExtractionV3Result,
  FounderExtractionV2VariablesSchema,
  FounderExtractionVariablesSchema,
  FounderFactKeySchema,
  FounderSourcePassageSchema,
  FOUNDER_EXTRACTION_V2_SCHEMA_NAME,
  FOUNDER_EXTRACTION_V2_SCHEMA_VERSION,
  type FounderCandidateFact,
  type FounderCandidateFactV2,
  type FounderExtractionResult,
  type FounderExtractionV2Result,
  type FounderExtractionV2Variables,
  type FounderExtractionVariables,
  type FounderFactKey,
  type FounderSourcePassage,
} from "./prompts/schemas/founder-extraction.js";
export {
  DeclaredMandateCandidateSchema,
  InferredPreferenceSchema,
  INVESTOR_MANDATE_SCHEMA_NAME,
  INVESTOR_MANDATE_SCHEMA_VERSION,
  INVESTOR_MANDATE_V2_SCHEMA_NAME,
  INVESTOR_MANDATE_V2_SCHEMA_VERSION,
  InvestorMandateSynthesisResultSchema,
  InvestorMandateSynthesisV2ResultSchema,
  MANDATE_AMBIGUITY_KINDS,
  MANDATE_STRENGTHS,
  MandateAmbiguityKindSchema,
  MandateAmbiguitySchema,
  MandateStrengthSchema,
  InvestorMandateVariablesSchema,
  MANDATE_DIMENSIONS,
  MandateDimensionSchema,
  type DeclaredMandateCandidateV2,
  type InvestorMandateSynthesisResult,
  type InvestorMandateSynthesisV2Result,
  type MandateStrength,
  type InvestorMandateVariables,
  type MandateDimension,
} from "./prompts/schemas/investor-mandate.js";
export {
  FIT_EXPLANATION_SCHEMA_NAME,
  FIT_EXPLANATION_SCHEMA_VERSION,
  FIT_FACTOR_OUTCOMES,
  FitExplanationResultSchema,
  FitExplanationVariablesSchema,
  FitFactorOutcomeSchema,
  FitFactorSchema,
  type FitExplanationResult,
  type FitExplanationVariables,
} from "./prompts/schemas/fit-explanation.js";

export {
  claimsRecommendationExplanation,
  RECOMMENDATION_UNAVAILABLE_MESSAGE,
  withoutRecommendationClaims,
  type GuardedAnswer,
  type RecommendationGrounds,
} from "./communication/recommendation-guard.js";
export {
  createCaveatGuard,
  inFirstPerson,
  withOneCaveat,
  NATURAL_REGISTER_ISSUES,
  naturalRegisterIssues,
  questionCount,
  endsWithOffer,
  SPOKEN_WORDS_MAX,
  type NaturalRegisterIssue,
} from "./communication/natural-register.js";
export {
  citeAuthorisedFacts,
  citePublicSources,
  withoutPublicSourceLabels,
  publicSourceBlockFields,
  describePublicSource,
  type CitableFact,
  presentPublicSource,
  type PublicSourceLike,
  type PublicSourcePresentation,
} from "./communication/source-presentation.js";

// ETIQUETTE block (ADR 0050): how Q conducts business.
export {
  BUILT_IN_ETIQUETTE_DIGEST,
  BUILT_IN_ETIQUETTE_GUIDE,
  BUILT_IN_ETIQUETTE_TITLE,
  BUILT_IN_ETIQUETTE_VERSION,
} from "./etiquette/default-guide.js";
export {
  BUILT_IN_ETIQUETTE,
  DEFAULT_ETIQUETTE_GUIDES,
  ETIQUETTE_GUIDE_TEXT_MAX,
  ETIQUETTE_PERSONAL_EXCERPT_MAX,
  ETIQUETTE_PLATFORM_EXCERPT_MAX,
  ETIQUETTE_RENDERING_VERSION,
  etiquetteExcerpt,
  etiquetteVersions,
  houseEtiquetteOf,
  platformEtiquetteSource,
  renderEtiquetteGuidance,
  type ActivePlatformGuideLike,
  type EtiquetteGuides,
  type EtiquetteGuideSource,
  type EtiquettePurpose,
  type EtiquetteRequest,
} from "./etiquette/guidance.js";
export {
  considerationReason,
  considerOutreach,
  ETIQUETTE_PACING,
  type OutreachConsideration,
  type OutreachKind,
  type OutreachMoment,
} from "./etiquette/pacing.js";
// Founder 2026-10-07: messages that woo, and code's check of them.
export {
  COLD_OPEN,
  WOO_FEEDBACK,
  WOO_GUIDANCE,
  WOO_PROBLEMS,
  WOO_WORDS_MAX,
  WOO_WORDS_TARGET,
  wooProblem,
  type WooInput,
  type WooProblem,
} from "./etiquette/woo.js";
// end ETIQUETTE block

export {
  COMMUNICATION_FORBIDDEN_TERMS,
  COMMUNICATION_RENDERING_VERSION,
  communicationProfileFor,
  DEFAULT_COMMUNICATION_PROFILE,
  renderCommunicationGuidance,
} from "./communication/guidance.js";

export {
  isPlainLine,
  plainLineProblems,
  type PlainLineProblem,
} from "./communication/plain-lines.js";

export {
  isEmptyPromise,
  stripEmptyPromises,
  type PromiseStripResult,
} from "./communication/promises.js";

export {
  clipAtWord,
  createSentenceCutter,
  cutAtWord,
  asksForOnePage,
  isTableRow,
  splitSentences,
  streamedPiece,
  type SentenceCutter,
} from "./communication/sentences.js";

export { namesSomething } from "./communication/names-something.js";

export {
  isRecordableKnowledgeKey,
  recordableNamespacesSentence,
  RECORDABLE_KNOWLEDGE_NAMESPACES,
  type RecordableKnowledgeNamespace,
} from "./communication/knowledge-keys.js";

export {
  PRIVATE_CHARTER_MARKER,
  PRIVATE_CONTEXT_MARKER,
  Q_CONVERSATION_SCENARIOS,
  Q_EVAL_TAGS,
  scenarioById,
  SYNTHETIC_COMPANY_FACTS,
  type QConversationScenario,
  type QEvalTag,
} from "./fixtures/index.js";

export const PACKAGE_NAME = "@capital-q/q-core" as const;

export * from "./conversation/index.js";
export {
  deliveryFromCue,
  PLAIN_DELIVERY,
  SPEECH_CUES,
  SPEECH_MAX_SENTENCE_INDEX,
  SPEECH_PACES,
  SPEECH_REACTIONS,
  SpeechCueSchema,
  SpeechDeliverySchema,
  type SpeechCue,
  type SpeechDelivery,
  type SpeechPace,
  type SpeechReaction,
} from "./speech/delivery.js";
// AUTO block: Q's delegated work prompts (ADR 0030).
export {
  WORK_CONVERSE_V1,
  WORK_CONVERSE_V2,
  WORK_INTERVIEW_REPORT_V1,
  WORK_INTERVIEW_TURN_V1,
  WORK_SHORTLIST_V1,
  WORK_STAND_IN_REPLY_V1,
  WORK_STAND_IN_REPLY_V2,
  WORK_SLOT_READER_V1,
  WORK_SLOT_READER_V2,
} from "./prompts/tasks/q-work.v1.js";
export {
  WorkConverseResultSchema,
  WorkInterviewReportResultSchema,
  WorkInterviewTurnResultSchema,
  WorkShortlistResultSchema,
  WorkStandInReplyResultSchema,
  WorkSlotReaderResultSchema,
  type WorkSlotReaderResult,
  type WorkSlotReaderVariables,
  WorkSlotReaderV2ResultSchema,
  type WorkSlotReaderV2Result,
  type WorkSlotReaderV2Variables,
  type SlotReaderMeaning,
  type WorkConverseResult,
  type WorkConverseVariables,
  type WorkInterviewReportResult,
  type WorkInterviewReportVariables,
  type WorkInterviewTurnResult,
  type WorkInterviewTurnVariables,
  type WorkShortlistResult,
  type WorkShortlistVariables,
  type WorkStandInReplyResult,
  type WorkStandInReplyVariables,
} from "./prompts/schemas/q-work.js";
// end AUTO block
// ADR 0043: standing instructions.
export {
  INSTRUCTION_PLAN_V1,
  INSTRUCTION_PLAN_V2,
  INSTRUCTION_PLAN_V3,
  INSTRUCTION_PLAN_V4,
  INSTRUCTION_PLAN_V5,
  INSTRUCTION_PLAN_V6,
  INSTRUCTION_PLAN_V7,
  INSTRUCTION_PLAN_V8,
  INSTRUCTION_PLAN_V9,
  INSTRUCTION_REPLY_GUIDANCE,
  INSTRUCTION_THREAD_READER_V1,
  INSTRUCTION_THREAD_READER_V2,
  INSTRUCTION_THREAD_READER_V3,
} from "./prompts/tasks/instructions.v1.js";
export {
  InstructionThreadFactsSchema,
  InstructionThreadFactsV2Schema,
  INSTRUCTION_QUESTION_KINDS,
  type InstructionQuestionKind,
  type InstructionThreadFactsV2,
  type InstructionPlanV4Variables,
  type InstructionThreadFacts,
  type InstructionThreadReaderVariables,
  InstructionPlanResultSchema,
  InstructionPlanV2ResultSchema,
  InstructionPlanV3ResultSchema,
  InstructionPlanV5ResultSchema,
  INSTRUCTION_MESSAGE_KINDS,
  INSTRUCTION_MESSAGE_ASKS,
  type InstructionMessageKind,
  type InstructionMessageAsk,
  type InstructionPlanV5Result,
  INSTRUCTION_PLAN_REQUESTS,
  INSTRUCTION_CANNOT_NEEDS,
  ENGINE_ABILITIES,
  type InstructionPlanResult,
  type InstructionPlanV2Result,
  type InstructionPlanV3Result,
  type InstructionPlanVariables,
} from "./prompts/schemas/instructions.js";

// DOCS block: the wording pass over a composed deck.
export { DOCUMENT_POLISH_V1 } from "./prompts/tasks/document-polish.v1.js";
export { DOCUMENT_POLISH_V2 } from "./prompts/tasks/document-polish.v2.js";
export {
  DOCUMENT_POLISH_SCHEMA_NAME,
  DOCUMENT_POLISH_SCHEMA_VERSION,
  DOCUMENT_POLISH_V2_BULLETS_MAX,
  DOCUMENT_POLISH_V2_SCHEMA_VERSION,
  DOCUMENT_POLISH_V2_TEXT_MAX,
  DocumentPolishV2ResultSchema,
  type DocumentPolishV2Result,
  DOCUMENT_POLISH_UNTRUSTED,
  DocumentPolishResultSchema,
  DocumentPolishVariablesSchema,
  type DocumentPolishResult,
  type DocumentPolishVariables,
} from "./prompts/schemas/document-polish.js";
// Deck wave 8: the vision check of a rendered deck.
export { DOCUMENT_CRITIQUE_V1 } from "./prompts/tasks/document-critique.v1.js";
export {
  DOCUMENT_CRITIQUE_FIX_KINDS,
  DOCUMENT_CRITIQUE_PAGES_MAX,
  DOCUMENT_CRITIQUE_SCHEMA_NAME,
  DOCUMENT_CRITIQUE_SCHEMA_VERSION,
  DOCUMENT_CRITIQUE_UNTRUSTED,
  DocumentCritiqueResultSchema,
  DocumentCritiqueVariablesSchema,
  type DocumentCritiqueResult,
  type DocumentCritiqueVariables,
} from "./prompts/schemas/document-critique.js";
// Deck reading 2026-10-28: verbatim text of image-only pages.
export { DOCUMENT_PAGE_TRANSCRIBE_V1 } from "./prompts/tasks/document-page-transcribe.v1.js";
export {
  DOCUMENT_PAGE_TRANSCRIBE_PAGES_PER_REQUEST,
  DOCUMENT_PAGE_TRANSCRIBE_SCHEMA_NAME,
  DOCUMENT_PAGE_TRANSCRIBE_SCHEMA_VERSION,
  DOCUMENT_PAGE_TRANSCRIBE_TEXT_MAX,
  DOCUMENT_PAGE_TRANSCRIBE_UNTRUSTED,
  DocumentPageTranscribeResultSchema,
  DocumentPageTranscribeVariablesSchema,
  type DocumentPageTranscribeResult,
  type DocumentPageTranscribeVariables,
} from "./prompts/schemas/document-page-transcribe.js";

// DAILY block (The Q Daily)
export { DAILY_STORY_WRITER_V1 } from "./prompts/tasks/daily-story-writer.v1.js";
export { DAILY_Q_TAKE_V1 } from "./prompts/tasks/daily-q-take.v1.js";
export {
  DAILY_Q_TAKE_SCHEMA_NAME,
  DAILY_Q_TAKE_SCHEMA_VERSION,
  DAILY_Q_TAKE_UNTRUSTED,
  DAILY_STORY_WRITER_SCHEMA_NAME,
  DAILY_STORY_WRITER_SCHEMA_VERSION,
  DAILY_STORY_WRITER_UNTRUSTED,
  DailyQTakeResultSchema,
  DailyQTakeVariablesSchema,
  DailyStoryWriterResultSchema,
  DailyStoryWriterVariablesSchema,
  type DailyQTakeResult,
  type DailyQTakeVariables,
  type DailyStoryWriterResult,
  type DailyStoryWriterVariables,
} from "./prompts/schemas/daily.js";
// end DAILY block
// PRESENCE block
export {
  gesturesForReply,
  ModelSentenceGesturesEnumSchema,
  ModelSentenceGesturesSchema,
  PRESENCE_GESTURES_GUIDANCE,
  sentenceCount,
  type ModelSentenceGestures,
} from "./speech/gesture.js";
// end PRESENCE block
export { PROFILE_GAP_READER_V1 } from "./prompts/tasks/profile-gap-reader.v1.js";
export {
  PROFILE_GAP_READER_SCHEMA_NAME,
  PROFILE_GAP_READER_SCHEMA_VERSION,
  ProfileGapReaderResultSchema,
  ProfileGapReaderVariablesSchema,
  type ProfileGapReaderResult,
  type ProfileGapReaderVariables,
} from "./prompts/schemas/profile-gap-reader.js";
export { APP_ACTION_ARGUMENTS_V1 } from "./prompts/tasks/app-action-arguments.v1.js";
export { APP_ACTION_ROUTER_V1 } from "./prompts/tasks/app-action-router.v1.js";
export { APP_ACTION_ROUTER_V2 } from "./prompts/tasks/app-action-router.v2.js";
export { NAVIGATION_CHOOSER_V1 } from "./prompts/tasks/navigation-chooser.v1.js";
export { PIPELINE_COLUMN_MAPPING_V1 } from "./prompts/tasks/pipeline-column-mapping.v1.js";
export {
  PIPELINE_COLUMN_MAPPING_SCHEMA_NAME,
  PIPELINE_COLUMN_MAPPING_SCHEMA_VERSION,
  PipelineColumnMappingResultSchema,
  PipelineColumnMappingVariablesSchema,
  type PipelineColumnMappingResult,
  type PipelineColumnMappingVariables,
} from "./prompts/schemas/pipeline-column-mapping.js";
export {
  NAVIGATION_CHOOSER_SCHEMA_NAME,
  NAVIGATION_CHOOSER_SCHEMA_VERSION,
  NavigationChooserResultSchema,
  NavigationChooserVariablesSchema,
  type NavigationChooserResult,
  type NavigationChooserVariables,
} from "./prompts/schemas/navigation-chooser.js";
export {
  APP_ACTION_ROUTER_SCHEMA_NAME,
  APP_ACTION_ROUTER_SCHEMA_VERSION,
  AppActionRouterResultSchema,
  AppActionRouterVariablesSchema,
  type AppActionRouterResult,
  type AppActionRouterVariables,
} from "./prompts/schemas/app-action-router.js";
export {
  APP_ACTION_ARGUMENTS_SCHEMA_NAME,
  APP_ACTION_ARGUMENTS_SCHEMA_VERSION,
  AppActionArgumentsResultSchema,
  AppActionArgumentsVariablesSchema,
  type AppActionArgumentsResult,
  type AppActionArgumentsVariables,
} from "./prompts/schemas/app-action-arguments.js";

// Founder brief J1-J9 (2026-10-06): Q's workforce of agents.
export {
  DRAFT_REDRAFT_V1,
  DRAFT_REDRAFT_V2,
  DRAFT_REDRAFT_V3,
  DRAFT_REVIEW_V1,
  DRAFT_REVIEW_V2,
  DRAFT_REVIEW_V3,
  JOB_PLAN_V1,
  JOB_PLAN_V2,
  JOB_PLAN_V3,
  JOB_PLAN_V5,
  JOB_PLAN_V6,
  JOB_PLAN_V7,
  JOB_PLAN_V8,
  JOB_PLAN_V9,
  JOB_PLAN_V10,
  JOB_PLAN_V11,
  JOB_PLAN_V12,
  JOB_PLAN_V13,
  JOB_PLAN_V14,
  JOB_PLAN_V15,
  JOB_PLAN_V16,
  V16_PRIOR_NONE,
  V16_STEPS_LINE,
  V15_PRIOR_ANSWER,
  V14_NAMED_COMPANY_KINDS,
  V13_SPEAKING_TO_THEM,
  V11_ONLY_WHAT_THEY_ASKED,
  V12_BRIEF,
  REPLY_READER_V1,
} from "./prompts/tasks/workforce.v1.js";
// Owner 2026-10-23: Q as an analyst doing deep work.
export {
  ANALYSIS_CRITIQUE_V1,
  ANALYSIS_WRITE_V1,
  ANALYSIS_WRITE_V2,
  ANALYSIS_CRITIQUE_V2,
  ANALYSIS_CRITIQUE_V3,
  ANALYSIS_WRITE_V3,
  ANALYSIS_WRITE_V4,
  ANALYSIS_WRITE_DILIGENCE_RULE,
  RESEARCH_FACTS_V2,
  RESEARCH_PLAN_V2,
  RESEARCH_PLAN_V3,
  RESEARCH_PLAN_DILIGENCE_RULE,
  RESEARCH_FACTS_V1,
  RESEARCH_PLAN_V1,
} from "./prompts/tasks/analyst.v1.js";
// Investigation-grade research 2026-10-29.
export {
  ANALYSIS_WRITE_INVESTIGATION_RULE,
  ANALYSIS_WRITE_V5,
  RESEARCH_FACTS_MEASURE_RULE,
  RESEARCH_FACTS_V3,
  RESEARCH_PLAN_INVESTIGATION_RULES,
  RESEARCH_PLAN_V4,
  RESEARCH_PLAN_SITUATION_RULE,
  RESEARCH_PLAN_V5,
  RESEARCH_BRIEF_V1,
  RESEARCH_BRIEF_V2,
  RESEARCH_FACTS_V4,
  ANALYSIS_WRITE_V6,
  RESEARCH_BRIEF_RELEVANCE_RULE,
  RESEARCH_FACTS_UNREAD_RULE,
  ANALYSIS_WRITE_QUESTION_RULE,
  RESEARCH_PLAN_V6,
  RESEARCH_BRIEF_V3,
  RESEARCH_BRIEF_RELEVANCE_RULE_V3,
  ANALYSIS_WRITE_V7,
  ANALYSIS_WRITE_PIPELINE_RULE,
} from "./prompts/tasks/analyst-investigation.v1.js";
export * from "./prompts/schemas/analyst.js";
export {
  DRAFT_CHANNELS,
  DRAFT_INTEGRITY_RULES,
  DRAFT_INTEGRITY_RULES_V2,
  DRAFT_RUBRIC_CRITERIA,
  DRAFT_STAGES,
  DraftRedraftResultSchema,
  DraftReviewResultSchema,
  DraftReviewResultV2Schema,
  JobPlanResultSchema,
  JobPlanResultV2Schema,
  JobPlanResultV3Schema,
  JOB_PLAN_V3_SCHEMA_VERSION,
  JobPlanResultV4Schema,
  JOB_PLAN_V4_SCHEMA_VERSION,
  JOB_PLAN_V5_SCHEMA_VERSION,
  JOB_PLAN_V6_SCHEMA_VERSION,
  JobPlanResultV6Schema,
  type JobPlanResultV6,
  JOB_PLAN_V8_SCHEMA_VERSION,
  JobPlanResultV8Schema,
  PlannedAnalysisDocumentSchema,
  type JobPlanResultV8,
  JOB_PLAN_V9_SCHEMA_VERSION,
  JobPlanResultV9Schema,
  type JobPlanResultV9,
  type JobPlanResultV9Input,
  JOB_PLAN_V10_SCHEMA_VERSION,
  JobPlanResultV10Schema,
  normalisePlanV10,
  planKey,
  type JobPlanResultV10,
  JOB_PLAN_V5_UNTRUSTED,
  JobPlanResultV5Schema,
  JobPlanVariablesV5Schema,
  type JobPlanResultV5,
  type JobPlanVariablesV5,
  JOB_PLAN_V15_UNTRUSTED,
  JobPlanVariablesV15Schema,
  type JobPlanVariablesV15,
  type JobPlanVariablesV15Input,
  PlannedNamedCompanyDocumentSchema,
  SUBSTANCE_CRITIQUE_SCHEMA_NAME,
  SUBSTANCE_CRITIQUE_SCHEMA_VERSION,
  SUBSTANCE_CRITIQUE_ISSUE_KINDS,
  SubstanceCritiqueResultSchema,
  SubstanceCritiqueVariablesSchema,
  type SubstanceCritiqueResult,
  type SubstanceCritiqueVariables,
  type JobPlanResultV4,
  DILIGENCE_QUESTIONS_SCHEMA_NAME,
  DILIGENCE_QUESTIONS_SCHEMA_VERSION,
  DiligenceQuestionsResultSchema,
  DiligenceQuestionsVariablesSchema,
  type DiligenceQuestionsResult,
  type DiligenceQuestionsVariables,
  DILIGENCE_QUESTION_DRAFT_MAX_LENGTH,
  DILIGENCE_QUESTION_SENT_MAX_LENGTH,
  DILIGENCE_QUESTIONS_SCHEMA_VERSION_V2,
  DiligenceQuestionsDraftResultSchema,
  type DiligenceQuestionsDraftResult,
  DILIGENCE_QUESTIONS_SHORTEN_SCHEMA_NAME,
  DILIGENCE_QUESTIONS_SHORTEN_SCHEMA_VERSION,
  DILIGENCE_QUESTIONS_SHORTEN_SCHEMA_VERSION_V2,
  DiligenceQuestionsShortenResultSchema,
  DiligenceQuestionsShortenResultV2Schema,
  type DiligenceQuestionsShortenResultV2,
  DiligenceQuestionsShortenVariablesSchema,
  type DiligenceQuestionsShortenResult,
  type DiligenceQuestionsShortenVariables,
  JOB_PLAN_V2_SCHEMA_VERSION,
  PLAN_AGENT_ROLES,
  PLAN_AGENT_ROLES_V2,
  REPLY_REQUEST_KINDS,
  REPLY_STANCES,
  REPLY_TONES,
  ReplyReaderResultSchema,
  stanceDeclines,
  type DraftChannel,
  type DraftIntegrityRule,
  type DraftRedraftResult,
  type DraftRedraftVariables,
  type DraftReviewResult,
  type DraftReviewVariables,
  type DraftIntegrityRuleV2,
  type DraftReviewResultV2,
  type DraftReviewV2Variables,
  type DraftRubricCriterion,
  type DraftStage,
  type JobPlanResult,
  type JobPlanResultV2,
  type JobPlanResultV3,
  type JobPlanVariables,
  type ReplyReaderResult,
  type ReplyReaderVariables,
  type ReplyStance,
  type ReplyTone,
} from "./prompts/schemas/workforce.js";
// PROFILE block (overnight A5): the deck into twelve sections.
export { DECK_EXTRACTION_V1 } from "./prompts/tasks/deck-extraction.v1.js";
export { PITCH_SECTION_EXTRACTION_V1 } from "./prompts/tasks/pitch-section-extraction.v1.js";
export {
  PITCH_SECTION_EXTRACTION_SCHEMA_NAME,
  PITCH_SECTION_EXTRACTION_SCHEMA_VERSION,
  PITCH_SECTION_EXTRACTION_UNTRUSTED,
  PITCH_SECTION_FACTS_MAX,
  PITCH_SECTION_SECTIONS_MAX,
  PITCH_SECTION_TRANSCRIPT_MAX,
  PitchSectionExtractionResultSchema,
  PitchSectionExtractionVariablesSchema,
  PitchSectionFactSchema,
  type PitchSectionExtractionResult,
  type PitchSectionExtractionVariables,
  type PitchSectionFact,
} from "./prompts/schemas/pitch-section-extraction.js";
export {
  SPEAK_FROM_FACTS_V1,
  SPOKEN_REPLY_V1,
} from "./prompts/tasks/spoken-reply.v1.js";
export {
  SPEAK_FROM_FACTS_V2,
  SPOKEN_REPLY_V2,
} from "./prompts/tasks/spoken-reply.v2.js";
export { BRIEFING_COMMAND_V1 } from "./prompts/tasks/briefing-command.v1.js";
export { SMALL_TALK_V1 } from "./prompts/tasks/small-talk.v1.js";
export { CALL_PREP_V1 } from "./prompts/tasks/call-prep.v1.js";
export { CALL_PREP_V2 } from "./prompts/tasks/call-prep.v2.js";
export { CALL_PREP_V3 } from "./prompts/tasks/call-prep.v3.js";
export {
  CALL_PREP_SCHEMA_NAME,
  CALL_PREP_SCHEMA_VERSION,
  CALL_PREP_UNTRUSTED,
  CALL_PREP_V2_SCHEMA_VERSION,
  CALL_PREP_V3_SCHEMA_VERSION,
  CallPrepAgreedTimeSchema,
  CallPrepResultSchema,
  CallPrepResultV2Schema,
  CallPrepResultV3Schema,
  type CallPrepAgreedTime,
  type CallPrepResultV3,
  CallPrepVariablesSchema,
  type CallPrepResult,
  type CallPrepResultV2,
  type CallPrepVariables,
} from "./prompts/schemas/call-prep.js";
export { CONVERSATION_RECALL_V1 } from "./prompts/tasks/conversation-recall.v1.js";
export { CONVERSATION_RECALL_V2 } from "./prompts/tasks/conversation-recall.v2.js";
export {
  CONVERSATION_RECALL_SCHEMA_NAME,
  CONVERSATION_RECALL_SCHEMA_VERSION,
  CONVERSATION_RECALL_UNTRUSTED,
  CONVERSATION_RECALL_V2_SCHEMA_VERSION,
  CONVERSATION_RECALL_V2_UNTRUSTED,
  ConversationRecallResultSchema,
  ConversationRecallV2ResultSchema,
  ConversationRecallV2VariablesSchema,
  ConversationRecallVariablesSchema,
  type ConversationRecallResult,
  type ConversationRecallV2Result,
  type ConversationRecallV2Variables,
  type ConversationRecallVariables,
} from "./prompts/schemas/conversation-recall.js";
export { TURN_SKIM_V1 } from "./prompts/tasks/turn-skim.v1.js";
export { TURN_SKIM_V2 } from "./prompts/tasks/turn-skim.v2.js";
export { TURN_SKIM_V3 } from "./prompts/tasks/turn-skim.v3.js";
export { TURN_SKIM_V4 } from "./prompts/tasks/turn-skim.v4.js";
export { PERSON_BRIEF_READER_V1 } from "./prompts/tasks/person-brief-reader.v1.js";
export { WEB_DISCOVERY_READER_V1 } from "./prompts/tasks/web-discovery-reader.v1.js";
// Q Workspace W4.1: the page pane's MOVE / OFFER / STAY.
export { NAVIGATION_DECISION_V1 } from "./prompts/tasks/navigation-decision.v1.js";
export { NAVIGATION_DECISION_V2 } from "./prompts/tasks/navigation-decision.v2.js";
export { NAVIGATION_DECISION_V3 } from "./prompts/tasks/navigation-decision.v3.js";
export { NAVIGATION_DECISION_V4 } from "./prompts/tasks/navigation-decision.v4.js";
export { NAVIGATION_DECISION_V5 } from "./prompts/tasks/navigation-decision.v5.js";
export { NAVIGATION_DECISION_V6 } from "./prompts/tasks/navigation-decision.v6.js";
export { NAVIGATION_DECISION_V7 } from "./prompts/tasks/navigation-decision.v7.js";
export { NAVIGATION_DECISION_V8 } from "./prompts/tasks/navigation-decision.v8.js";
export * from "./prompts/schemas/navigation-decision.js";
export {
  WEB_DISCOVERY_READER_COMPANIES_MAX,
  WEB_DISCOVERY_READER_PAGES_MAX,
  WEB_DISCOVERY_READER_SCHEMA_NAME,
  WEB_DISCOVERY_READER_SCHEMA_VERSION,
  WEB_DISCOVERY_READER_UNTRUSTED,
  WebDiscoveryCompanySchema,
  WebDiscoveryReaderResultSchema,
  WebDiscoveryReaderVariablesSchema,
  type WebDiscoveryCompany,
  type WebDiscoveryReaderResult,
  type WebDiscoveryReaderVariables,
} from "./prompts/schemas/web-discovery-reader.js";
export {
  PERSON_BRIEF_READER_SCHEMA_NAME,
  PERSON_BRIEF_READER_SCHEMA_VERSION,
  PERSON_BRIEF_READER_TOPICS,
  PERSON_BRIEF_READER_UNTRUSTED,
  PersonBriefReaderResultSchema,
  PersonBriefReaderVariablesSchema,
  type PersonBriefReaderResult,
  type PersonBriefReaderVariables,
} from "./prompts/schemas/person-brief-reader.js";
export {
  TURN_SKIM_KINDS,
  TURN_SKIM_SCHEMA_NAME,
  TURN_SKIM_SCHEMA_VERSION,
  TURN_SKIM_V2_KINDS,
  TURN_SKIM_V2_SCHEMA_VERSION,
  SkimPersonSchema,
  SkimInvestorsSchema,
  type SkimPerson,
  type SkimInvestors,
  TurnSkimResultSchema,
  TurnSkimVariablesSchema,
  TurnSkimV3VariablesSchema,
  ARRIVAL_ASPECTS,
  type TurnSkimResult,
  TURN_SKIM_V6_SCHEMA_VERSION,
  TURN_SKIM_V7_SCHEMA_VERSION,
  SkimSubjectSchema,
  type SkimSubject,
  TurnSkimV6ResultSchema,
  type TurnSkimV6Result,
  TurnSkimV7ResultSchema,
  TURN_SKIM_V8_SCHEMA_VERSION,
  SkimInvestorsV8Schema,
  type SkimInvestorsV8,
  TurnSkimV8ResultSchema,
  TurnSkimV10ResultSchema,
  TURN_SKIM_V10_SCHEMA_VERSION,
  TurnSkimV11ResultSchema,
  TURN_SKIM_V11_SCHEMA_VERSION,
  type TurnSkimV11Result,
  TurnSkimV12ResultSchema,
  TURN_SKIM_V12_SCHEMA_VERSION,
  type TurnSkimV12Result,
  TurnSkimV13ResultSchema,
  TURN_SKIM_V13_SCHEMA_VERSION,
  type TurnSkimV13Result,
  type TurnSkimV8Result,
  type TurnSkimV10Result,
  type TurnSkimV7Result,
  type TurnSkimVariables,
  type TurnSkimV3Variables,
} from "./prompts/schemas/turn-skim.js";
export {
  SMALL_TALK_SCHEMA_NAME,
  SMALL_TALK_SCHEMA_VERSION,
  SMALL_TALK_UNTRUSTED,
  SmallTalkResultSchema,
  SmallTalkVariablesSchema,
  type SmallTalkResult,
  type SmallTalkVariables,
} from "./prompts/schemas/small-talk.js";
export {
  BRIEFING_COMMAND_SCHEMA_NAME,
  BRIEFING_COMMAND_SCHEMA_VERSION,
  BRIEFING_COMMAND_UNTRUSTED,
  BRIEFING_VERBS,
  BriefingCommandResultSchema,
  BriefingCommandVariablesSchema,
  type BriefingCommandResult,
  type BriefingCommandVariables,
  type BriefingVerb,
} from "./prompts/schemas/briefing-command.js";
export {
  SPOKEN_REPLY_SCHEMA_NAME,
  SPOKEN_REPLY_SCHEMA_VERSION,
  SPOKEN_REPLY_UNTRUSTED,
  SpokenReplyResultSchema,
  SpokenReplyVariablesSchema,
  type SpokenReplyResult,
  type SpokenReplyVariables,
} from "./prompts/schemas/spoken-reply.js";
export {
  BANNED_SPOKEN_PHRASES,
  factsForVoice,
  requestedCount,
  shownCardsOf,
  SPOKEN_FACTS_VERSION,
  SPOKEN_FACTS_WORDS_MAX,
  SPOKEN_FIDELITY_ISSUES,
  SPOKEN_RANKED_MAX,
  naturalPlaceLine,
  spokenCount,
  spokenFactsOf,
  spokenFactsOfAttention,
  spokenFactsOfAttentionOnScreen,
  spokenFidelityIssues,
  spokenList,
  type SpokenFacts,
  type SpokenFactsKind,
  type SpokenFidelityIssue,
  type SpokenItem,
} from "./speech/spoken-facts.js";
export {
  movePhaseLine,
  pendingPlaceOf,
  type MovePhase,
} from "./speech/move-line.js";
export { possessive } from "./speech/possessive.js";
export {
  arrivalGreeting,
  arrivalSeed,
  cardFactsForVoice,
  cardLine,
  gistOf,
  isTimeZone,
  localHour,
  lowdownOf,
  partOfDay,
  summaryOfCards,
  type ActivityCount,
  type ArrivalActivity,
  type ArrivalFacts,
  type DecisionCardFacts,
  type Lowdown,
  type PartOfDay,
} from "./speech/arrival.js";
export {
  applyCardEdit,
  bodyDigest,
  focusedCard,
  parseCardCommand,
  wordsAllowDismiss,
  wordsAllowSend,
  remainingAfterFocus,
  sameShownMessage,
  sentencesOf,
  startSequence,
  stepSequence,
  type CardCommand,
  type CardEdit,
  type CardOutcome,
  type SequenceCard,
  type SequenceEffect,
  type SequenceEvent,
  type SequenceNote,
  type SequenceState,
  type SequenceStep,
} from "./speech/card-sequence.js";
export {
  DECK_EXTRACTION_SCHEMA_NAME,
  DECK_EXTRACTION_SCHEMA_VERSION,
  DECK_EXTRACTION_UNTRUSTED,
  DeckExtractionResultSchema,
  DeckExtractionVariablesSchema,
  type DeckExtractionResult,
  type DeckExtractionVariables,
} from "./prompts/schemas/deck-extraction.js";

export {
  WELCOME_STORIES_MAX,
  DAILY_GIST_CLOSING,
  DAILY_OTHER_STORY_CLOSING,
  DAILY_WHICH_OPENING,
  dailyFollowUpKind,
  dailyGistWords,
  isQDailyLine,
  dailyMoreWords,
  editionDay,
  quietDayNewsWords,
  spokenHeadline,
  storyOrdinal,
  welcomeStories,
  type DailyFollowUpKind,
  type DailyNewsStory,
} from "./speech/daily-news.js";

export { TURN_READER_V50, V50_FIT } from "./prompts/tasks/turn-reader.v50.js";
export {
  TURN_READER_V51,
  V51_DECISION_WITH_WORK,
} from "./prompts/tasks/turn-reader.v51.js";
export {
  TURN_READER_V52,
  V52_NEXT_STEPS,
} from "./prompts/tasks/turn-reader.v52.js";
export {
  TURN_READER_V53,
  V53_Q_PITCH,
} from "./prompts/tasks/turn-reader.v53.js";
export {
  TURN_READER_V54,
  V54_FROM_SHOWN,
} from "./prompts/tasks/turn-reader.v54.js";
export {
  TURN_READER_V55,
  V55_SCREEN_CONTROLS,
} from "./prompts/tasks/turn-reader.v55.js";
export {
  TURN_READER_V56,
  V56_FIT_EXCLUDE_SHOWN,
} from "./prompts/tasks/turn-reader.v56.js";
export {
  TURN_READER_V57,
  V57_WHAT_IS_CAPITAL_Q,
} from "./prompts/tasks/turn-reader.v57.js";
export {
  TURN_READER_V58,
  V1_ABOUT_NAMED_OTHER,
  V58_NAMED_OTHER,
  V58_RAISING,
  V58_RANKING_NAME,
  V58_SUITS_THEM,
  V58_FIT_MANDATE,
  V58_MEETING_PREP,
  V58_INVESTOR_PROSPECTS,
} from "./prompts/tasks/turn-reader.v58.js";
export {
  TURN_READER_V59,
  V59_ACT_ON_IS_NOT_OPEN,
} from "./prompts/tasks/turn-reader.v59.js";
export {
  TURN_READER_V60,
  V60_ANSWERING_INTEREST,
  V60_ASKING_IS_NOT_OPEN,
  V60_SCREENS_ANY_LANGUAGE,
} from "./prompts/tasks/turn-reader.v60.js";
export {
  TURN_READER_V61,
  V61_BOARD_ASK,
  V61_INTEREST_WITH_NOTE,
} from "./prompts/tasks/turn-reader.v61.js";
export {
  TURN_READER_V62,
  V62_BOARD_SCREEN,
  V62_COMPARE,
  V62_DEEP_WORK,
  V62_WORK_FROM_EARLIER,
} from "./prompts/tasks/turn-reader.v62.js";
export {
  TURN_READER_V63,
  V63_BOARD_LIST_ADD,
} from "./prompts/tasks/turn-reader.v63.js";
export {
  TURN_READER_V64,
  V64_REHEARSAL_OPEN,
  V64_REHEARSE_IS_NOT_PREP,
  V64_MY_PIPELINE,
} from "./prompts/tasks/turn-reader.v64.js";
export {
  TURN_READER_V65,
  V65_CHOICE_IS_COMPARE,
  V65_DISCOVER_WHOM,
  V65_REPLY_TO,
} from "./prompts/tasks/turn-reader.v65.js";
export {
  TURN_READER_V66,
  V66_DISCOVER_QUALIFIERS,
} from "./prompts/tasks/turn-reader.v66.js";
export {
  TURN_READER_V67,
  V67_TOP_N_COMPARE,
} from "./prompts/tasks/turn-reader.v67.js";
export {
  TURN_READER_V68,
  V68_CONTROLS_BLOCK,
  V68_CONTROLS_LISTED_BELOW,
  V68_ONLY_WHAT_APPLIES,
} from "./prompts/tasks/turn-reader.v68.js";
export {
  TURN_READER_V69,
  V69_FIELDS_WHERE_THEY_BELONG,
} from "./prompts/tasks/turn-reader.v69.js";
export {
  TURN_READER_V70,
  V70_DIRECTS_WORK,
  V70_PLAN_ASK,
} from "./prompts/tasks/turn-reader.v70.js";
export {
  TURN_READER_V71,
  V71_PLAN_ASK,
} from "./prompts/tasks/turn-reader.v71.js";
export {
  TURN_READER_V72,
  V72_PLAN_ASK,
} from "./prompts/tasks/turn-reader.v72.js";
export {
  TURN_READER_V73,
  V73_PLAN_ASK,
  V73_PLAN_OFFER_TAKEN,
} from "./prompts/tasks/turn-reader.v73.js";
export {
  TURN_READER_V74,
  V74_NEXT_STEPS_ANY_KIND,
  V74_OFFER_TAKEN,
} from "./prompts/tasks/turn-reader.v74.js";
export {
  TURN_READER_V75,
  V75_INVESTMENT_MEMO,
} from "./prompts/tasks/turn-reader.v75.js";
export {
  TURN_READER_V76,
  V76_CONVERSATION_STATE,
} from "./prompts/tasks/turn-reader.v76.js";
export {
  TURN_READER_V77,
  V77_REFERENCES,
} from "./prompts/tasks/turn-reader.v77.js";
export {
  TURN_READER_V78,
  V78_WHAT_WAS_ASKED,
} from "./prompts/tasks/turn-reader.v78.js";
export {
  TURN_READER_V79,
  V79_REFERENCE_NAMES,
} from "./prompts/tasks/turn-reader.v79.js";
export {
  TURN_READER_V80,
  V80_NAME_AS_SAID,
} from "./prompts/tasks/turn-reader.v80.js";
export {
  TURN_READER_V81,
  V81_SINGLE_ASK,
  V81_SINGLE_ASK_FROM,
} from "./prompts/tasks/turn-reader.v81.js";
export {
  TURN_READER_V82,
  V82_CHART_ASK,
  V82_CHART_ASK_FROM,
} from "./prompts/tasks/turn-reader.v82.js";
export {
  TURN_READER_V83,
  V83_NAVIGATION,
  V83_NAVIGATION_BEFORE,
} from "./prompts/tasks/turn-reader.v83.js";
export {
  TURN_READER_V84,
  V84_NAVIGATION,
} from "./prompts/tasks/turn-reader.v84.js";
export {
  TURN_READER_V85,
  V85_NAVIGATION_DESTINATION,
} from "./prompts/tasks/turn-reader.v85.js";
export {
  TURN_READER_V86,
  V86_COMPANY_MEDIA,
} from "./prompts/tasks/turn-reader.v86.js";
export {
  TURN_READER_V87,
  V87_NAVIGATION_TAB,
} from "./prompts/tasks/turn-reader.v87.js";
export {
  TURN_READER_V88,
  V88_FIT_EXCLUDE_RELATIONSHIPS,
} from "./prompts/tasks/turn-reader.v88.js";
export {
  TURN_READER_V89,
  V89_LIST_CONDITIONS,
} from "./prompts/tasks/turn-reader.v89.js";
export {
  TURN_READER_V90,
  V90_FIT_REASONS,
} from "./prompts/tasks/turn-reader.v90.js";
export {
  TURN_READER_V91,
  V91_REFINES_SHOWN_LIST,
} from "./prompts/tasks/turn-reader.v91.js";
export {
  TURN_READER_V92,
  V92_RULES_END_BEFORE,
} from "./prompts/tasks/turn-reader.v92.js";
export {
  TURN_READER_V93,
  V93_OTHERS_ACTIVITY,
} from "./prompts/tasks/turn-reader.v93.js";
export {
  TURN_READER_V94,
  V94_CONTACT_STATUS,
} from "./prompts/tasks/turn-reader.v94.js";
export {
  TURN_READER_V95,
  V95_ANSWER_PLAN,
} from "./prompts/tasks/turn-reader.v95.js";
export {
  TURN_READER_V96,
  V96_SEEKS_GUIDANCE,
} from "./prompts/tasks/turn-reader.v96.js";
export { TURN_READER_V97 } from "./prompts/tasks/turn-reader.v97.js";
export {
  TURN_READER_V98,
  V98_FIT_SET_AND_PLACE,
} from "./prompts/tasks/turn-reader.v98.js";
// Situation-first planning (design 2026-10-28, S3).
export * from "./prompts/schemas/plan.js";
export {
  PLAN_F03_ASK,
  PLAN_READ_V1,
  PLAN_REVIEW_V1,
  PLAN_WRITE_PERSON_SIDE,
  PLAN_WRITE_FOUNDER_EXAMPLE,
  PLAN_WRITE_INVESTOR_EXAMPLE,
  PLAN_WRITE_V1,
} from "./prompts/tasks/plan.v1.js";
export {
  PLAN_REVIEW_V2,
  PLAN_WRITE_V2,
  PLAN_WRITE_V2_CHECKLIST,
  PLAN_WRITE_V2_STEP_EXAMPLE,
} from "./prompts/tasks/plan.v2.js";
export { PLAN_REVIEW_V3, PLAN_WRITE_V3 } from "./prompts/tasks/plan.v3.js";
export {
  PLAN_REVIEW_V4,
  PLAN_WRITE_V4,
  REVIEW_FIREWALL_V4,
  WRITE_APPROVAL_V4,
  WRITE_FEASIBLE_V4,
  WRITE_GROUNDED_TAIL_V4,
  WRITE_ORDER_V4,
} from "./prompts/tasks/plan.v4.js";
export { PLAN_REVIEW_V5, REVIEW_REFS_V5 } from "./prompts/tasks/plan.v5.js";
export {
  PLAN_REVIEW_V6,
  REVIEW_FEASIBILITY_V6,
  REVIEW_FIX_V6,
} from "./prompts/tasks/plan.v6.js";
export {
  PLAN_REVIEW_V7,
  PLAN_WRITE_V5,
  REVIEW_COVERAGE_V7,
  REVIEW_NOTE_V7,
  WRITE_COVERAGE_V5,
  WRITE_MODE_V5,
} from "./prompts/tasks/plan.v7.js";
export { PLAN_REVIEW_V8, REVIEW_NOTE_V8 } from "./prompts/tasks/plan.v8.js";
export { TURN_SKIM_V5, V5_COMPOUND_FIT } from "./prompts/tasks/turn-skim.v5.js";
export { TURN_SKIM_V6, V6_SUBJECT } from "./prompts/tasks/turn-skim.v6.js";
export { TURN_SKIM_V7, V7_WRITES } from "./prompts/tasks/turn-skim.v7.js";
export { TURN_SKIM_V8, V8_KINDS } from "./prompts/tasks/turn-skim.v8.js";
export { TURN_SKIM_V9, V9_ASKS_OF_IT } from "./prompts/tasks/turn-skim.v9.js";
export { TURN_SKIM_V10, V10_DOCUMENT } from "./prompts/tasks/turn-skim.v10.js";
export { TURN_SKIM_V11, V11_ON_WEB } from "./prompts/tasks/turn-skim.v11.js";
export { TURN_SKIM_V12, V12_PLAN } from "./prompts/tasks/turn-skim.v12.js";
export {
  TURN_SKIM_V13,
  V13_SEEKS_GUIDANCE,
} from "./prompts/tasks/turn-skim.v13.js";

export {
  COMPANY_ANALYST_V23,
  V23_ALLOWED_ROOT_KEYS,
  V23_RESULT_GUIDANCE,
} from "./prompts/tasks/company-analyst.v23.js";

export { COMPANY_ANALYST_V24 } from "./prompts/tasks/company-analyst.v24.js";
export {
  COMPANY_ANALYST_V25,
  V25_RESULT_GUIDANCE,
} from "./prompts/tasks/company-analyst.v25.js";
export {
  COMPANY_ANALYST_V26,
  V26_ALLOWED_ROOT_KEYS,
  V26_TRIMS,
  V26_VISUAL_LINE,
} from "./prompts/tasks/company-analyst.v26.js";
export {
  COMPANY_ANALYST_V27,
  V27_PERSON_LINE,
  V27_TRIMS,
} from "./prompts/tasks/company-analyst.v27.js";
export {
  COMPANY_ANALYST_V28,
  V28_TRIMS,
} from "./prompts/tasks/company-analyst.v28.js";
export {
  COMPANY_ANALYST_V29,
  V29_CHANGES,
} from "./prompts/tasks/company-analyst.v29.js";
export {
  COMPANY_ANALYST_V30,
  V30_ALLOWED_ROOT_KEYS,
  V30_CHANGES,
} from "./prompts/tasks/company-analyst.v30.js";
export {
  COMPANY_ANALYST_V31,
  V31_CHANGES,
} from "./prompts/tasks/company-analyst.v31.js";
export {
  COMPANY_ANALYST_V32,
  V32_CHANGES,
} from "./prompts/tasks/company-analyst.v32.js";
export {
  COMPANY_ANALYST_V33,
  V33_ALLOWED_ROOT_KEYS,
  V33_CHANGES,
} from "./prompts/tasks/company-analyst.v33.js";
export { COMPANY_ANALYST_V34 } from "./prompts/tasks/company-analyst.v34.js";
export { COMPANY_ANALYST_V35 } from "./prompts/tasks/company-analyst.v35.js";
export { COMPANY_ANALYST_V36 } from "./prompts/tasks/company-analyst.v36.js";
export {
  COMPANY_ANALYST_V37,
  V37_RULES_END_BEFORE,
} from "./prompts/tasks/company-analyst.v37.js";
export {
  COMPANY_ANALYST_V38,
  V37_ASK_BACK,
  V37_CAVEAT,
  V37_CLARIFYING,
  V37_ENDING,
  V38_ASK_BACK,
  V38_CAVEAT,
  V38_CLARIFYING,
  V38_ENDING,
  V38_PLAIN_WORDS,
} from "./prompts/tasks/company-analyst.v38.js";

// RC3 (Q voice audit, 15 Nov 2026): turn execution classes and the spoken form.
export {
  EXECUTION_LANES,
  followsUpPreviousAnswer,
  turnExecutionClassOf,
  type ExecutionLane,
  type ExecutionReading,
} from "./conversation/execution-class.js";
export {
  figureValuesOf,
  namesOf,
  SPOKEN_FORM_MAX_SENTENCES,
  spokenFormWithin,
  spokenOnlyFacts,
} from "./speech/spoken-form.js";
