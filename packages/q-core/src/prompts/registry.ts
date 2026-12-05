import {
  INSTRUCTION_PLAN_V1,
  INSTRUCTION_PLAN_V2,
  INSTRUCTION_PLAN_V3,
  INSTRUCTION_PLAN_V4,
  INSTRUCTION_PLAN_V5,
  INSTRUCTION_PLAN_V6,
  INSTRUCTION_PLAN_V7,
  INSTRUCTION_PLAN_V8,
  INSTRUCTION_PLAN_V9,
  INSTRUCTION_THREAD_READER_V1,
  INSTRUCTION_THREAD_READER_V2,
  INSTRUCTION_THREAD_READER_V3,
} from "./tasks/instructions.v1.js";
import {
  promptContentHash,
  promptVersionId,
  templateRulesHead,
  templateVariables,
  type PromptDefinition,
  type PromptId,
  type PromptVersionId,
} from "./definition.js";
import {
  ANALYSIS_CRITIQUE_V1,
  ANALYSIS_WRITE_V1,
  ANALYSIS_WRITE_V2,
  ANALYSIS_CRITIQUE_V2,
  ANALYSIS_CRITIQUE_V3,
  ANALYSIS_WRITE_V3,
  ANALYSIS_WRITE_V4,
  RESEARCH_FACTS_V2,
  RESEARCH_PLAN_V2,
  RESEARCH_PLAN_V3,
  RESEARCH_FACTS_V1,
  RESEARCH_PLAN_V1,
} from "./tasks/analyst.v1.js";
import {
  ANALYSIS_WRITE_V5,
  RESEARCH_FACTS_V3,
  RESEARCH_PLAN_V4,
  RESEARCH_BRIEF_V1,
  RESEARCH_BRIEF_V2,
  RESEARCH_FACTS_V4,
  ANALYSIS_WRITE_V6,
  RESEARCH_PLAN_V5,
  RESEARCH_PLAN_V6,
  RESEARCH_BRIEF_V3,
  ANALYSIS_WRITE_V7,
} from "./tasks/analyst-investigation.v1.js";
import { Q_SYSTEM_VOICE_V1 } from "./charter/q-system-voice.v1.js";
import { Q_SYSTEM_VOICE_V2 } from "./charter/q-system-voice.v2.js";
import { Q_SYSTEM_VOICE_V3 } from "./charter/q-system-voice.v3.js";
import { Q_SYSTEM_VOICE_V4 } from "./charter/q-system-voice.v4.js";
import { Q_SYSTEM_V1 } from "./charter/q-system.v1.js";
import { Q_SYSTEM_V2 } from "./charter/q-system.v2.js";
import { Q_SYSTEM_V3 } from "./charter/q-system.v3.js";
import { CLAIM_EXTRACTION_V1 } from "./tasks/claim-extraction.v1.js";
import { CLAIM_EXTRACTION_V2 } from "./tasks/claim-extraction.v2.js";
import { COMPANY_ANALYST_V1 } from "./tasks/company-analyst.v1.js";
import { COMPANY_ANALYST_V2 } from "./tasks/company-analyst.v2.js";
import { COMPANY_ANALYST_V3 } from "./tasks/company-analyst.v3.js";
import { COMPANY_ANALYST_V4 } from "./tasks/company-analyst.v4.js";
import { COMPANY_ANALYST_V5 } from "./tasks/company-analyst.v5.js";
import { COMPANY_ANALYST_V6 } from "./tasks/company-analyst.v6.js";
import { COMPANY_ANALYST_V7 } from "./tasks/company-analyst.v7.js";
import { COMPANY_ANALYST_V8 } from "./tasks/company-analyst.v8.js";
import { COMPANY_ANALYST_V9 } from "./tasks/company-analyst.v9.js";
import { COMPANY_ANALYST_V10 } from "./tasks/company-analyst.v10.js";
import { COMPANY_ANALYST_V11 } from "./tasks/company-analyst.v11.js";
import { COMPANY_ANALYST_V12 } from "./tasks/company-analyst.v12.js";
import { COMPANY_ANALYST_V13 } from "./tasks/company-analyst.v13.js";
import { COMPANY_ANALYST_V14 } from "./tasks/company-analyst.v14.js";
import { COMPANY_ANALYST_V15 } from "./tasks/company-analyst.v15.js";
import { COMPANY_ANALYST_V16 } from "./tasks/company-analyst.v16.js";
import { COMPANY_ANALYST_V17 } from "./tasks/company-analyst.v17.js";
import { COMPANY_ANALYST_V18 } from "./tasks/company-analyst.v18.js";
import { COMPANY_ANALYST_V19 } from "./tasks/company-analyst.v19.js";
import { COMPANY_ANALYST_V20 } from "./tasks/company-analyst.v20.js";
import { COMPANY_ANALYST_V21 } from "./tasks/company-analyst.v21.js";
import { COMPANY_ANALYST_V22 } from "./tasks/company-analyst.v22.js";
import { COMPANY_ANALYST_V23 } from "./tasks/company-analyst.v23.js";
import { COMPANY_ANALYST_V24 } from "./tasks/company-analyst.v24.js";
import { COMPANY_ANALYST_V25 } from "./tasks/company-analyst.v25.js";
import { COMPANY_ANALYST_V26 } from "./tasks/company-analyst.v26.js";
import { COMPANY_ANALYST_V27 } from "./tasks/company-analyst.v27.js";
import { COMPANY_ANALYST_V28 } from "./tasks/company-analyst.v28.js";
import { COMPANY_ANALYST_V29 } from "./tasks/company-analyst.v29.js";
import { COMPANY_ANALYST_V30 } from "./tasks/company-analyst.v30.js";
import { COMPANY_ANALYST_V31 } from "./tasks/company-analyst.v31.js";
import { COMPANY_ANALYST_V32 } from "./tasks/company-analyst.v32.js";
import { COMPANY_ANALYST_V33 } from "./tasks/company-analyst.v33.js";
import { COMPANY_ANALYST_V34 } from "./tasks/company-analyst.v34.js";
import { COMPANY_ANALYST_V35 } from "./tasks/company-analyst.v35.js";
import { COMPANY_ANALYST_V36 } from "./tasks/company-analyst.v36.js";
import { COMPANY_ANALYST_V37 } from "./tasks/company-analyst.v37.js";
import { COMPANY_ANALYST_V38 } from "./tasks/company-analyst.v38.js";
import { ARTIFACT_REVISION_V1 } from "./tasks/artifact-revision.v1.js";
import { ARTIFACT_REVISION_V2 } from "./tasks/artifact-revision.v2.js";
import { ARTIFACT_REVISION_V3 } from "./tasks/artifact-revision.v3.js";
import { DECISION_READER_V1 } from "./tasks/decision-reader.v1.js";
import { DECISION_READER_V2 } from "./tasks/decision-reader.v2.js";
import {
  DOCUMENT_KIND_READER_V1,
  MEETING_OUTCOME_READER_V1,
  ONBOARDING_MOVE_READER_V1,
  PREFERENCE_POLARITY_V1,
  UTTERANCE_CHECK_V1,
} from "./tasks/words-readers.v1.js";
import { TURN_READER_V1 } from "./tasks/turn-reader.v1.js";
import { TURN_READER_V2 } from "./tasks/turn-reader.v2.js";
import { TURN_READER_V3 } from "./tasks/turn-reader.v3.js";
import { TURN_READER_V4 } from "./tasks/turn-reader.v4.js";
import { TURN_READER_V5 } from "./tasks/turn-reader.v5.js";
import { TURN_READER_V6 } from "./tasks/turn-reader.v6.js";
import { TURN_READER_V7 } from "./tasks/turn-reader.v7.js";
import { TURN_READER_V8 } from "./tasks/turn-reader.v8.js";
import { TURN_READER_V9 } from "./tasks/turn-reader.v9.js";
import { TURN_READER_V10 } from "./tasks/turn-reader.v10.js";
import { TURN_READER_V11 } from "./tasks/turn-reader.v11.js";
import { TURN_READER_V12 } from "./tasks/turn-reader.v12.js";
import { TURN_READER_V13 } from "./tasks/turn-reader.v13.js";
import { TURN_READER_V14 } from "./tasks/turn-reader.v14.js";
import { TURN_READER_V15 } from "./tasks/turn-reader.v15.js";
import { TURN_READER_V16 } from "./tasks/turn-reader.v16.js";
import { TURN_READER_V17 } from "./tasks/turn-reader.v17.js";
import { TURN_READER_V18 } from "./tasks/turn-reader.v18.js";
import { TURN_READER_V19 } from "./tasks/turn-reader.v19.js";
// DOCS block.
import { TURN_READER_V20 } from "./tasks/turn-reader.v20.js";
import { TURN_READER_V21 } from "./tasks/turn-reader.v21.js";
// QA block: hand-over intent.
import { TURN_READER_V22 } from "./tasks/turn-reader.v22.js";
import { TURN_READER_V23 } from "./tasks/turn-reader.v23.js";
import { TURN_READER_V24 } from "./tasks/turn-reader.v24.js";
import { TURN_READER_V25 } from "./tasks/turn-reader.v25.js";
import { TURN_READER_V26 } from "./tasks/turn-reader.v26.js";
import { TURN_READER_V27 } from "./tasks/turn-reader.v27.js";
import { TURN_READER_V28 } from "./tasks/turn-reader.v28.js";
import { TURN_READER_V29 } from "./tasks/turn-reader.v29.js";
import { TURN_READER_V30 } from "./tasks/turn-reader.v30.js";
import { TURN_READER_V31 } from "./tasks/turn-reader.v31.js";
import { TURN_READER_V32 } from "./tasks/turn-reader.v32.js";
import { TURN_READER_V33 } from "./tasks/turn-reader.v33.js";
import { TURN_READER_V34 } from "./tasks/turn-reader.v34.js";
import { TURN_READER_V35 } from "./tasks/turn-reader.v35.js";
import { TURN_READER_V36 } from "./tasks/turn-reader.v36.js";
import { TURN_READER_V37 } from "./tasks/turn-reader.v37.js";
import { TURN_READER_V38 } from "./tasks/turn-reader.v38.js";
import { TURN_READER_V39 } from "./tasks/turn-reader.v39.js";
import { TURN_READER_V40 } from "./tasks/turn-reader.v40.js";
import { TURN_READER_V41 } from "./tasks/turn-reader.v41.js";
import { TURN_READER_V42 } from "./tasks/turn-reader.v42.js";
import { TURN_READER_V43 } from "./tasks/turn-reader.v43.js";
import { TURN_READER_V44 } from "./tasks/turn-reader.v44.js";
import { TURN_READER_V45 } from "./tasks/turn-reader.v45.js";
import { TURN_READER_V46 } from "./tasks/turn-reader.v46.js";
import { TURN_READER_V47 } from "./tasks/turn-reader.v47.js";
import { TURN_READER_V48 } from "./tasks/turn-reader.v48.js";
import { TURN_READER_V49 } from "./tasks/turn-reader.v49.js";
import { TURN_READER_V50 } from "./tasks/turn-reader.v50.js";
import { TURN_READER_V51 } from "./tasks/turn-reader.v51.js";
import { TURN_READER_V52 } from "./tasks/turn-reader.v52.js";
import { TURN_READER_V53 } from "./tasks/turn-reader.v53.js";
import { TURN_READER_V54 } from "./tasks/turn-reader.v54.js";
import { TURN_READER_V55 } from "./tasks/turn-reader.v55.js";
import { TURN_READER_V56 } from "./tasks/turn-reader.v56.js";
import { TURN_READER_V57 } from "./tasks/turn-reader.v57.js";
import { TURN_READER_V58 } from "./tasks/turn-reader.v58.js";
import { TURN_READER_V59 } from "./tasks/turn-reader.v59.js";
import { TURN_READER_V60 } from "./tasks/turn-reader.v60.js";
import { TURN_READER_V61 } from "./tasks/turn-reader.v61.js";
import { TURN_READER_V62 } from "./tasks/turn-reader.v62.js";
import { TURN_READER_V63 } from "./tasks/turn-reader.v63.js";
import { TURN_READER_V64 } from "./tasks/turn-reader.v64.js";
import { TURN_READER_V65 } from "./tasks/turn-reader.v65.js";
import { TURN_READER_V66 } from "./tasks/turn-reader.v66.js";
import { TURN_READER_V67 } from "./tasks/turn-reader.v67.js";
import { TURN_READER_V68 } from "./tasks/turn-reader.v68.js";
import { TURN_READER_V69 } from "./tasks/turn-reader.v69.js";
import { TURN_READER_V70 } from "./tasks/turn-reader.v70.js";
import { TURN_READER_V71 } from "./tasks/turn-reader.v71.js";
import { TURN_READER_V72 } from "./tasks/turn-reader.v72.js";
import { TURN_READER_V73 } from "./tasks/turn-reader.v73.js";
import { TURN_READER_V74 } from "./tasks/turn-reader.v74.js";
import { TURN_READER_V75 } from "./tasks/turn-reader.v75.js";
import { TURN_READER_V76 } from "./tasks/turn-reader.v76.js";
import { TURN_READER_V77 } from "./tasks/turn-reader.v77.js";
import { TURN_READER_V78 } from "./tasks/turn-reader.v78.js";
import { TURN_READER_V79 } from "./tasks/turn-reader.v79.js";
import { TURN_READER_V80 } from "./tasks/turn-reader.v80.js";
import { TURN_READER_V81 } from "./tasks/turn-reader.v81.js";
import { TURN_READER_V82 } from "./tasks/turn-reader.v82.js";
import { TURN_READER_V83 } from "./tasks/turn-reader.v83.js";
import { TURN_READER_V84 } from "./tasks/turn-reader.v84.js";
import { TURN_READER_V85 } from "./tasks/turn-reader.v85.js";
import { TURN_READER_V86 } from "./tasks/turn-reader.v86.js";
import { TURN_READER_V87 } from "./tasks/turn-reader.v87.js";
import { TURN_READER_V88 } from "./tasks/turn-reader.v88.js";
import { TURN_READER_V89 } from "./tasks/turn-reader.v89.js";
import { TURN_READER_V90 } from "./tasks/turn-reader.v90.js";
import { TURN_READER_V91 } from "./tasks/turn-reader.v91.js";
import { TURN_READER_V92 } from "./tasks/turn-reader.v92.js";
import { TURN_READER_V93 } from "./tasks/turn-reader.v93.js";
import { TURN_READER_V94 } from "./tasks/turn-reader.v94.js";
import { TURN_READER_V95 } from "./tasks/turn-reader.v95.js";
import { TURN_READER_V96 } from "./tasks/turn-reader.v96.js";
import { TURN_READER_V97 } from "./tasks/turn-reader.v97.js";
import { TURN_READER_V98 } from "./tasks/turn-reader.v98.js";
import { TURN_READER_V99 } from "./tasks/turn-reader.v99.js";
import { TURN_READER_V100 } from "./tasks/turn-reader.v100.js";
import { TURN_READER_V101 } from "./tasks/turn-reader.v101.js";
import { TURN_READER_V102 } from "./tasks/turn-reader.v102.js";
import { TURN_READER_V103 } from "./tasks/turn-reader.v103.js";
import { TURN_READER_V104 } from "./tasks/turn-reader.v104.js";
import { TURN_READER_V105 } from "./tasks/turn-reader.v105.js";
import { MEMORY_EXTRACTOR_V1 } from "./tasks/memory-extractor.v1.js";
import { MEMORY_EXTRACTOR_V2 } from "./tasks/memory-extractor.v2.js";
import { MEETING_NOTES_V1 } from "./tasks/meeting-notes.v1.js";
import { MEETING_NOTES_V2 } from "./tasks/meeting-notes.v2.js";
import { MEETING_NOTES_V3 } from "./tasks/meeting-notes.v3.js";
import { ERRAND_REPLY_V1 } from "./tasks/errand-reply.v1.js";
import { ERRAND_REPLY_V2 } from "./tasks/errand-reply.v2.js";
import {
  DRAFT_REDRAFT_V1,
  DRAFT_REDRAFT_V2,
  DRAFT_REDRAFT_V3,
  DRAFT_REVIEW_V1,
  DRAFT_REVIEW_V2,
  DRAFT_REVIEW_V3,
  JOB_PLAN_V1,
  JOB_PLAN_V2,
  JOB_PLAN_V3,
  JOB_PLAN_V4,
  JOB_PLAN_V5,
  JOB_PLAN_V6,
  JOB_PLAN_V7,
  SUBSTANCE_CRITIQUE_V1,
  DILIGENCE_QUESTIONS_V1,
  DILIGENCE_QUESTIONS_V2,
  DILIGENCE_QUESTIONS_SHORTEN_V1,
  DILIGENCE_QUESTIONS_SHORTEN_V2,
  JOB_PLAN_V8,
  JOB_PLAN_V9,
  JOB_PLAN_V10,
  JOB_PLAN_V11,
  JOB_PLAN_V12,
  JOB_PLAN_V13,
  JOB_PLAN_V14,
  JOB_PLAN_V15,
  JOB_PLAN_V16,
  REPLY_READER_V1,
} from "./tasks/workforce.v1.js";
import { DILIGENCE_DOCUMENT_SUMMARY_V1 } from "./tasks/diligence-document-summary.v1.js";
import { PIPELINE_COLUMN_MAPPING_V1 } from "./tasks/pipeline-column-mapping.v1.js";
import { DECK_EXTRACTION_V1 } from "./tasks/deck-extraction.v1.js";
import { PITCH_SECTION_EXTRACTION_V1 } from "./tasks/pitch-section-extraction.v1.js";
import { SPOKEN_REPLY_V1 } from "./tasks/spoken-reply.v1.js";
import { SPOKEN_REPLY_V2 } from "./tasks/spoken-reply.v2.js";
import { SMALL_TALK_V1 } from "./tasks/small-talk.v1.js";
import { CALL_PREP_V1 } from "./tasks/call-prep.v1.js";
import { CALL_PREP_V2 } from "./tasks/call-prep.v2.js";
import { CALL_PREP_V3 } from "./tasks/call-prep.v3.js";
import {
  PLAN_READ_V1,
  PLAN_REVIEW_V1,
  PLAN_WRITE_V1,
} from "./tasks/plan.v1.js";
import { PLAN_REVIEW_V2, PLAN_WRITE_V2 } from "./tasks/plan.v2.js";
import { PLAN_REVIEW_V3, PLAN_WRITE_V3 } from "./tasks/plan.v3.js";
import { PLAN_REVIEW_V4, PLAN_WRITE_V4 } from "./tasks/plan.v4.js";
import { PLAN_REVIEW_V5 } from "./tasks/plan.v5.js";
import { PLAN_REVIEW_V6 } from "./tasks/plan.v6.js";
import { PLAN_REVIEW_V7, PLAN_WRITE_V5 } from "./tasks/plan.v7.js";
import { PLAN_REVIEW_V8 } from "./tasks/plan.v8.js";
import { CONVERSATION_RECALL_V1 } from "./tasks/conversation-recall.v1.js";
import { CONVERSATION_RECALL_V2 } from "./tasks/conversation-recall.v2.js";
import { TURN_SKIM_V1 } from "./tasks/turn-skim.v1.js";
import { TURN_SKIM_V2 } from "./tasks/turn-skim.v2.js";
import { TURN_SKIM_V3 } from "./tasks/turn-skim.v3.js";
import { TURN_SKIM_V4 } from "./tasks/turn-skim.v4.js";
import { TURN_SKIM_V5 } from "./tasks/turn-skim.v5.js";
import { TURN_SKIM_V6 } from "./tasks/turn-skim.v6.js";
import { TURN_SKIM_V7 } from "./tasks/turn-skim.v7.js";
import { TURN_SKIM_V8 } from "./tasks/turn-skim.v8.js";
import { TURN_SKIM_V9 } from "./tasks/turn-skim.v9.js";
import { TURN_SKIM_V10 } from "./tasks/turn-skim.v10.js";
import { TURN_SKIM_V11 } from "./tasks/turn-skim.v11.js";
import { TURN_SKIM_V12 } from "./tasks/turn-skim.v12.js";
import { TURN_SKIM_V13 } from "./tasks/turn-skim.v13.js";
import { PERSON_BRIEF_READER_V1 } from "./tasks/person-brief-reader.v1.js";
import { WEB_DISCOVERY_READER_V1 } from "./tasks/web-discovery-reader.v1.js";
import { NAVIGATION_DECISION_V1 } from "./tasks/navigation-decision.v1.js";
import { NAVIGATION_DECISION_V2 } from "./tasks/navigation-decision.v2.js";
import { NAVIGATION_DECISION_V3 } from "./tasks/navigation-decision.v3.js";
import { NAVIGATION_DECISION_V4 } from "./tasks/navigation-decision.v4.js";
import { NAVIGATION_DECISION_V5 } from "./tasks/navigation-decision.v5.js";
import { NAVIGATION_DECISION_V6 } from "./tasks/navigation-decision.v6.js";
import { NAVIGATION_DECISION_V7 } from "./tasks/navigation-decision.v7.js";
import { NAVIGATION_DECISION_V8 } from "./tasks/navigation-decision.v8.js";
import { NAVIGATION_DECISION_V9 } from "./tasks/navigation-decision.v9.js";
import { NAVIGATION_DECISION_V10 } from "./tasks/navigation-decision.v10.js";
import { NAVIGATION_DECISION_V11 } from "./tasks/navigation-decision.v11.js";
import { BRIEFING_COMMAND_V1 } from "./tasks/briefing-command.v1.js";
// AUTO block (ADR 0030)
import {
  WORK_CONVERSE_V1,
  WORK_CONVERSE_V2,
  WORK_INTERVIEW_REPORT_V1,
  WORK_INTERVIEW_TURN_V1,
  WORK_SHORTLIST_V1,
  WORK_STAND_IN_REPLY_V1,
  WORK_STAND_IN_REPLY_V2,
  WORK_SLOT_READER_V1,
  WORK_SLOT_READER_V2,
} from "./tasks/q-work.v1.js";
import { INVESTOR_PERSONA_V1 } from "./tasks/investor-persona.v1.js";
import { INVESTOR_TWIN_TURN_V1 } from "./tasks/investor-twin-turn.v1.js";
import { REHEARSAL_SCORE_V1 } from "./tasks/rehearsal-score.v1.js";
import { INVESTOR_PERSONA_V2 } from "./tasks/investor-persona.v2.js";
import { INVESTOR_TWIN_TURN_V2 } from "./tasks/investor-twin-turn.v2.js";
import { REHEARSAL_SCORE_V2 } from "./tasks/rehearsal-score.v2.js";
import { INVESTOR_TWIN_TURN_V3 } from "./tasks/investor-twin-turn.v3.js";
import { INVESTOR_TWIN_TURN_V4 } from "./tasks/investor-twin-turn.v4.js";
import { INVESTOR_PERSONA_V3 } from "./tasks/investor-persona.v3.js";
import { INVESTOR_PERSONA_V4 } from "./tasks/investor-persona.v4.js";
import { INVESTOR_PERSONA_V5 } from "./tasks/investor-persona.v5.js";
import { INVESTOR_PERSONA_V6 } from "./tasks/investor-persona.v6.js";
import { INVESTOR_TWIN_TURN_V5 } from "./tasks/investor-twin-turn.v5.js";
import { INVESTOR_TWIN_TURN_V6 } from "./tasks/investor-twin-turn.v6.js";
import { INVESTOR_TWIN_TURN_V7 } from "./tasks/investor-twin-turn.v7.js";
import { INVESTOR_TWIN_TURN_V8 } from "./tasks/investor-twin-turn.v8.js";
import { INVESTOR_TWIN_TURN_V9 } from "./tasks/investor-twin-turn.v9.js";
import { INVESTOR_TWIN_TURN_V10 } from "./tasks/investor-twin-turn.v10.js";
import { INVESTOR_TWIN_TURN_V11 } from "./tasks/investor-twin-turn.v11.js";
import { INVESTOR_TWIN_TURN_V12 } from "./tasks/investor-twin-turn.v12.js";
import { INVESTOR_TWIN_TURN_V13 } from "./tasks/investor-twin-turn.v13.js";
import { INVESTOR_TWIN_TURN_V14 } from "./tasks/investor-twin-turn.v14.js";
import { MEETING_HOST_TURN_V1 } from "./tasks/meeting-host-turn.v1.js";
import { MEETING_HOST_TURN_V2 } from "./tasks/meeting-host-turn.v2.js";
import { MEETING_HOST_TURN_V3 } from "./tasks/meeting-host-turn.v3.js";
import { MEETING_HOST_TURN_V4 } from "./tasks/meeting-host-turn.v4.js";
import { MEETING_HOST_TURN_V5 } from "./tasks/meeting-host-turn.v5.js";
import { MEETING_HOST_TURN_V6 } from "./tasks/meeting-host-turn.v6.js";
import { MEETING_SCREEN_NOTE_V1 } from "./tasks/meeting-screen-note.v1.js";
import { MEETING_CAMERA_NOTE_V1 } from "./tasks/meeting-camera-note.v1.js";
import { REHEARSAL_SCORE_V3 } from "./tasks/rehearsal-score.v3.js";
import { REHEARSAL_SCORE_V4 } from "./tasks/rehearsal-score.v4.js";
import { REHEARSAL_SCORE_V5 } from "./tasks/rehearsal-score.v5.js";
import { FOUNDER_RESEARCH_READER_V1 } from "./tasks/founder-research-reader.v1.js";
import { PROFILE_GAP_READER_V1 } from "./tasks/profile-gap-reader.v1.js";
import { APP_ACTION_ARGUMENTS_V1 } from "./tasks/app-action-arguments.v1.js";
import { APP_ACTION_ROUTER_V1 } from "./tasks/app-action-router.v1.js";
import { APP_ACTION_ROUTER_V2 } from "./tasks/app-action-router.v2.js";
import { NAVIGATION_CHOOSER_V1 } from "./tasks/navigation-chooser.v1.js";
// DOCS block.
import { DOCUMENT_POLISH_V1 } from "./tasks/document-polish.v1.js";
import { DOCUMENT_POLISH_V2 } from "./tasks/document-polish.v2.js";
import { DOCUMENT_CRITIQUE_V1 } from "./tasks/document-critique.v1.js";
import { DOCUMENT_PAGE_TRANSCRIBE_V1 } from "./tasks/document-page-transcribe.v1.js";
import { FIT_EXPLANATION_V1 } from "./tasks/fit-explanation.v1.js";
import { FIT_Q_VIEW_V1 } from "./tasks/fit-q-view.v1.js";
import { FIT_Q_VIEW_V2 } from "./tasks/fit-q-view.v2.js";
import { FIT_Q_VIEW_V3 } from "./tasks/fit-q-view.v3.js";
import { FOUNDER_ONBOARDING_EXTRACTION_V1 } from "./tasks/founder-onboarding-extraction.v1.js";
import { FOUNDER_ONBOARDING_EXTRACTION_V2 } from "./tasks/founder-onboarding-extraction.v2.js";
import { FOUNDER_ONBOARDING_EXTRACTION_V3 } from "./tasks/founder-onboarding-extraction.v3.js";
import { GATEQ_DOSSIER_SYNTHESIS_V1 } from "./tasks/gateq-dossier-synthesis.v1.js";
import { GATEQ_DOSSIER_SYNTHESIS_V2 } from "./tasks/gateq-dossier-synthesis.v2.js";
import {
  CLAIM_EXTRACTION_V3,
  FOUNDER_ONBOARDING_EXTRACTION_V4,
  MEMORY_EXTRACTOR_V3,
} from "./tasks/extraction-lists.v1.js";
import { GATEQ_INTERVIEWER_V1 } from "./tasks/gateq-interviewer.v1.js";
import { GATEQ_INTERVIEWER_V2 } from "./tasks/gateq-interviewer.v2.js";
import { GATEQ_INTERVIEWER_V3 } from "./tasks/gateq-interviewer.v3.js";
import { GATEQ_INTERVIEWER_V4 } from "./tasks/gateq-interviewer.v4.js";
import { GATEQ_INTERVIEWER_V5 } from "./tasks/gateq-interviewer.v5.js";
import { GATEQ_INTERVIEWER_V6 } from "./tasks/gateq-interviewer.v6.js";
import { GATEQ_INTERVIEWER_V7 } from "./tasks/gateq-interviewer.v7.js";
import { GATEQ_INTERVIEWER_V8 } from "./tasks/gateq-interviewer.v8.js";
import { GATEQ_INTERVIEWER_V9 } from "./tasks/gateq-interviewer.v9.js";
import { GATEQ_INTERVIEWER_V10 } from "./tasks/gateq-interviewer.v10.js";
import { GATEQ_INTERVIEWER_V11 } from "./tasks/gateq-interviewer.v11.js";
import { GATEQ_INTERVIEWER_V12 } from "./tasks/gateq-interviewer.v12.js";
import { GATEQ_INTERVIEWER_V13 } from "./tasks/gateq-interviewer.v13.js";
import { GATEQ_INTERVIEWER_V14 } from "./tasks/gateq-interviewer.v14.js";
import { INTERVIEW_CONDUCTOR_V1 } from "./tasks/interview-conductor.v1.js";
import { INTERVIEW_CONDUCTOR_V2 } from "./tasks/interview-conductor.v2.js";
import { INTERVIEW_CONDUCTOR_V3 } from "./tasks/interview-conductor.v3.js";
import { INTERVIEW_CONDUCTOR_V4 } from "./tasks/interview-conductor.v4.js";
import { INTERVIEW_CONDUCTOR_V5 } from "./tasks/interview-conductor.v5.js";
import { INTERVIEW_CONDUCTOR_V6 } from "./tasks/interview-conductor.v6.js";
import { INTERVIEW_CONDUCTOR_V7 } from "./tasks/interview-conductor.v7.js";
import { INTERVIEW_CONDUCTOR_V8 } from "./tasks/interview-conductor.v8.js";
import { INTERVIEW_CONDUCTOR_V9 } from "./tasks/interview-conductor.v9.js";
import { INTERVIEW_CONDUCTOR_V10 } from "./tasks/interview-conductor.v10.js";
import { INTERVIEW_AGENT_V1 } from "./tasks/interview-agent.v1.js";
import { INTERVIEW_AGENT_V2 } from "./tasks/interview-agent.v2.js";
import { INTERVIEW_AGENT_V3 } from "./tasks/interview-agent.v3.js";
import { INTERVIEW_AGENT_V4 } from "./tasks/interview-agent.v4.js";
import { INTERVIEW_AGENT_V5 } from "./tasks/interview-agent.v5.js";
import { INTERVIEW_AGENT_V6 } from "./tasks/interview-agent.v6.js";
import { INTERVIEW_AGENT_V7 } from "./tasks/interview-agent.v7.js";
import { INTERVIEW_AGENT_V8 } from "./tasks/interview-agent.v8.js";
import { INTERVIEW_AGENT_V9 } from "./tasks/interview-agent.v9.js";
import { INTERVIEW_AGENT_V10 } from "./tasks/interview-agent.v10.js";
import { INTERVIEW_AGENT_V11 } from "./tasks/interview-agent.v11.js";
import { INTERVIEW_AGENT_V12 } from "./tasks/interview-agent.v12.js";
import { INTERVIEW_AGENT_V13 } from "./tasks/interview-agent.v13.js";
import { INTERVIEW_AGENT_V14 } from "./tasks/interview-agent.v14.js";
import { INTERVIEW_AGENT_V15 } from "./tasks/interview-agent.v15.js";
import { INTERVIEW_AGENT_V16 } from "./tasks/interview-agent.v16.js";
import { INVESTOR_RESEARCH_READER_V1 } from "./tasks/investor-research-reader.v1.js";
import { DELEGATION_READER_V1 } from "./tasks/delegation-reader.v1.js";
import { DELEGATION_READER_V2 } from "./tasks/delegation-reader.v2.js";
import { DELEGATION_READER_V3 } from "./tasks/delegation-reader.v3.js";
import { DELEGATION_READER_V4 } from "./tasks/delegation-reader.v4.js";
import { DELEGATION_READER_V5 } from "./tasks/delegation-reader.v5.js";
import { DELEGATION_READER_V6 } from "./tasks/delegation-reader.v6.js";
import { DELEGATION_READER_V7 } from "./tasks/delegation-reader.v7.js";
import { ONBOARDING_TRANSCRIPT_READER_V1 } from "./tasks/onboarding-transcript-reader.v1.js";
import { ONBOARDING_TRANSCRIPT_READER_V2 } from "./tasks/onboarding-transcript-reader.v2.js";
import { ONBOARDING_TRANSCRIPT_READER_V3 } from "./tasks/onboarding-transcript-reader.v3.js";
import { ONBOARDING_TRANSCRIPT_READER_V4 } from "./tasks/onboarding-transcript-reader.v4.js";
import { ONBOARDING_TRANSCRIPT_READER_V5 } from "./tasks/onboarding-transcript-reader.v5.js";
import { ONBOARDING_TRANSCRIPT_READER_V6 } from "./tasks/onboarding-transcript-reader.v6.js";
import { ONBOARDING_TRANSCRIPT_READER_V7 } from "./tasks/onboarding-transcript-reader.v7.js";
import { ONBOARDING_TRANSCRIPT_READER_V8 } from "./tasks/onboarding-transcript-reader.v8.js";
import { ONBOARDING_TRANSCRIPT_READER_V9 } from "./tasks/onboarding-transcript-reader.v9.js";
import { ONBOARDING_TRANSCRIPT_READER_V10 } from "./tasks/onboarding-transcript-reader.v10.js";
import { ONBOARDING_TRANSCRIPT_READER_V11 } from "./tasks/onboarding-transcript-reader.v11.js";
import { ONBOARDING_TRANSCRIPT_READER_V12 } from "./tasks/onboarding-transcript-reader.v12.js";
import { ONBOARDING_TRANSCRIPT_READER_V13 } from "./tasks/onboarding-transcript-reader.v13.js";
import { ONBOARDING_TRANSCRIPT_READER_V14 } from "./tasks/onboarding-transcript-reader.v14.js";
import { ONBOARDING_TRANSCRIPT_READER_V15 } from "./tasks/onboarding-transcript-reader.v15.js";
import { ONBOARDING_TRANSCRIPT_READER_V16 } from "./tasks/onboarding-transcript-reader.v16.js";
import { ONBOARDING_TRANSCRIPT_READER_V17 } from "./tasks/onboarding-transcript-reader.v17.js";
import { ONBOARDING_TRANSCRIPT_READER_V18 } from "./tasks/onboarding-transcript-reader.v18.js";
import { TAXONOMY_CHOICE_V1 } from "./tasks/taxonomy-choice.v1.js";
import { TAXONOMY_CHOICE_V2 } from "./tasks/taxonomy-choice.v2.js";
import { TAXONOMY_CHOICE_V3 } from "./tasks/taxonomy-choice.v3.js";
import { ONBOARDING_TYPED_REPLY_V1 } from "./tasks/onboarding-typed-reply.v1.js";
import { ONBOARDING_TYPED_REPLY_V2 } from "./tasks/onboarding-typed-reply.v2.js";
import { ONBOARDING_TYPED_REPLY_V3 } from "./tasks/onboarding-typed-reply.v3.js";
import { ONBOARDING_TYPED_REPLY_V4 } from "./tasks/onboarding-typed-reply.v4.js";
import { ONBOARDING_TYPED_REPLY_V5 } from "./tasks/onboarding-typed-reply.v5.js";
import { ONBOARDING_TYPED_REPLY_V6 } from "./tasks/onboarding-typed-reply.v6.js";
import { ONBOARDING_TYPED_REPLY_V7 } from "./tasks/onboarding-typed-reply.v7.js";
import { ONBOARDING_TYPED_REPLY_V8 } from "./tasks/onboarding-typed-reply.v8.js";
import { ONBOARDING_TYPED_REPLY_V9 } from "./tasks/onboarding-typed-reply.v9.js";
import { ONBOARDING_TYPED_REPLY_V10 } from "./tasks/onboarding-typed-reply.v10.js";
import { ONBOARDING_TYPED_REPLY_V11 } from "./tasks/onboarding-typed-reply.v11.js";
import { INTERVIEW_CONDUCTOR_V11 } from "./tasks/interview-conductor.v11.js";
import { PRESENCE_READER_V1 } from "./tasks/presence-reader.v1.js";
// DAILY block
import { DAILY_Q_TAKE_V1 } from "./tasks/daily-q-take.v1.js";
import { DAILY_STORY_WRITER_V1 } from "./tasks/daily-story-writer.v1.js";
import { WELCOME_CONDUCTOR_V1 } from "./tasks/welcome-conductor.v1.js";
import { WELCOME_CONDUCTOR_V2 } from "./tasks/welcome-conductor.v2.js";
import { INVESTOR_MANDATE_SYNTHESIS_V1 } from "./tasks/investor-mandate-synthesis.v1.js";
import { INVESTOR_MANDATE_SYNTHESIS_V2 } from "./tasks/investor-mandate-synthesis.v2.js";
import { INVESTOR_MANDATE_SYNTHESIS_V3 } from "./tasks/investor-mandate-synthesis.v3.js";

/**
 * The Prompt Registry (CQ-Q-006 §16-§21): source-controlled, immutable
 * prompt versions resolved by id and version, or by id to the active
 * version. Not a CMS: the only way to change what a version says is to
 * add a new version in source, review it, and retire the old one.
 *
 * Immutability is enforced three ways: definitions are frozen objects, a
 * registry refuses duplicate (id, version) pairs, and the repository's
 * `prompts.lock.json` pins every version's content hash — a test fails
 * the build when a published version's text changes without a new
 * version.
 */

export type PromptRecord = {
  readonly definition: PromptDefinition<unknown, unknown>;
  readonly versionId: PromptVersionId;
  readonly contentHash: string;
};

export type PromptRegistry = {
  /** Exact version, or undefined. */
  readonly get: (id: PromptId, version: number) => PromptRecord | undefined;
  /** The single ACTIVE version of a prompt. */
  readonly getActive: (id: PromptId) => PromptRecord;
  readonly list: () => readonly PromptRecord[];
};

export class PromptNotFoundError extends Error {
  constructor(id: PromptId, version?: number) {
    super(
      version === undefined
        ? `no active prompt version for ${id}`
        : `prompt ${promptVersionId(id, version)} is not registered`,
    );
    this.name = "PromptNotFoundError";
  }
}

function validate(definition: PromptDefinition<unknown, unknown>): void {
  const declared = new Set(
    Object.keys(
      (
        definition.variables.schema as unknown as {
          shape?: Record<string, unknown>;
        }
      ).shape ?? {},
    ),
  );
  for (const name of templateVariables(definition.template)) {
    if (!declared.has(name)) {
      throw new Error(
        `prompt ${promptVersionId(definition.id, definition.version)} template uses undeclared variable "${name}"`,
      );
    }
  }
  for (const name of definition.variables.untrusted) {
    if (!declared.has(name)) {
      throw new Error(
        `prompt ${promptVersionId(definition.id, definition.version)} marks unknown variable "${name}" untrusted`,
      );
    }
  }
  if (definition.kind === "TASK" && definition.taskClass === undefined) {
    throw new Error(`task prompt ${definition.id} must declare a task class`);
  }
  if (!Number.isInteger(definition.version) || definition.version < 1) {
    throw new Error(`prompt ${definition.id} has an invalid version`);
  }
  // A declared rules boundary must exist and hold no token before it.
  templateRulesHead(definition);
  if (
    definition.sharedInstructions === true &&
    definition.rulesEndBefore === undefined
  ) {
    throw new Error(
      `prompt ${promptVersionId(definition.id, definition.version)} shares its instructions but declares no rulesEndBefore`,
    );
  }
}

export function createPromptRegistry(
  definitions: readonly PromptDefinition<unknown, unknown>[],
): PromptRegistry {
  const records = new Map<string, PromptRecord>();
  const active = new Map<PromptId, PromptRecord>();
  for (const definition of definitions) {
    validate(definition);
    const versionId = promptVersionId(definition.id, definition.version);
    if (records.has(versionId)) {
      throw new Error(`duplicate prompt version ${versionId}`);
    }
    const record: PromptRecord = Object.freeze({
      definition: Object.freeze({ ...definition }),
      versionId,
      contentHash: promptContentHash(definition),
    });
    records.set(versionId, record);
    if (definition.status === "ACTIVE") {
      if (active.has(definition.id)) {
        throw new Error(
          `prompt ${definition.id} has more than one ACTIVE version`,
        );
      }
      active.set(definition.id, record);
    }
  }
  return {
    get: (id, version) => records.get(promptVersionId(id, version)),
    getActive: (id) => {
      const record = active.get(id);
      if (record === undefined) {
        throw new PromptNotFoundError(id);
      }
      return record;
    },
    list: () => [...records.values()],
  };
}

/** Every registered definition, all versions. Order is by id then version. */
export const PROMPT_DEFINITIONS: readonly PromptDefinition<unknown, unknown>[] =
  [
    Q_SYSTEM_V1,
    { ...Q_SYSTEM_V2, status: "DEPRECATED" },
    // HQ-2: one question a turn, reflected first; uncertainty by evidence.
    Q_SYSTEM_V3,
    Q_SYSTEM_VOICE_V1,
    Q_SYSTEM_VOICE_V2,
    { ...Q_SYSTEM_VOICE_V3, status: "DEPRECATED" },
    Q_SYSTEM_VOICE_V4,
    FOUNDER_ONBOARDING_EXTRACTION_V1,
    { ...FOUNDER_ONBOARDING_EXTRACTION_V2, status: "DEPRECATED" },
    { ...FOUNDER_ONBOARDING_EXTRACTION_V3, status: "DEPRECATED" },
    FOUNDER_ONBOARDING_EXTRACTION_V4,
    INTERVIEW_CONDUCTOR_V1,
    INTERVIEW_CONDUCTOR_V2,
    INTERVIEW_CONDUCTOR_V3,
    INTERVIEW_CONDUCTOR_V4,
    INTERVIEW_CONDUCTOR_V5,
    INTERVIEW_CONDUCTOR_V6,
    INTERVIEW_CONDUCTOR_V7,
    INTERVIEW_CONDUCTOR_V8,
    INTERVIEW_CONDUCTOR_V9,
    INTERVIEW_CONDUCTOR_V10,
    INTERVIEW_CONDUCTOR_V11,
    INTERVIEW_AGENT_V1,
    INTERVIEW_AGENT_V2,
    INTERVIEW_AGENT_V3,
    INTERVIEW_AGENT_V4,
    INTERVIEW_AGENT_V5,
    INTERVIEW_AGENT_V6,
    INTERVIEW_AGENT_V7,
    INTERVIEW_AGENT_V8,
    INTERVIEW_AGENT_V9,
    INTERVIEW_AGENT_V10,
    INTERVIEW_AGENT_V11,
    INTERVIEW_AGENT_V12,
    INTERVIEW_AGENT_V13,
    INTERVIEW_AGENT_V14,
    INTERVIEW_AGENT_V15,
    INTERVIEW_AGENT_V16,
    DELEGATION_READER_V1,
    DELEGATION_READER_V2,
    DELEGATION_READER_V3,
    DELEGATION_READER_V4,
    DELEGATION_READER_V5,
    DELEGATION_READER_V6,
    DELEGATION_READER_V7,
    { ...ONBOARDING_TRANSCRIPT_READER_V1, status: "DEPRECATED" },
    { ...ONBOARDING_TRANSCRIPT_READER_V2, status: "DEPRECATED" },
    // Production re-test 2026-10-28: what they mainly do is the answer.
    { ...ONBOARDING_TRANSCRIPT_READER_V3, status: "DEPRECATED" },
    // Onboarding sweep 2026-10-29: option keys by meaning, detail included.
    { ...ONBOARDING_TRANSCRIPT_READER_V4, status: "DEPRECATED" },
    // Live recheck 2026-10-30: options as opaque ids, never keys.
    { ...ONBOARDING_TRANSCRIPT_READER_V5, status: "DEPRECATED" },
    // Live recheck 2026-10-30 (891425cbe): a step on record changes only
    // on words about it; a range of amounts is its two ends.
    { ...ONBOARDING_TRANSCRIPT_READER_V6, status: "DEPRECATED" },
    // Live 2026-10-30 (Granary): a long answer is Q's agreed summary; a
    // stated absence settles an optional step.
    { ...ONBOARDING_TRANSCRIPT_READER_V7, status: "DEPRECATED" },
    // Live acceptance 2026-10-30 (4bcfa584b): examples are never agreed
    // to, a skip stays a skip, skipping the rest declines the rest.
    { ...ONBOARDING_TRANSCRIPT_READER_V8, status: "DEPRECATED" },
    // Live re-check 2026-10-31 (91b19d615): each value says STATED or
    // INFERRED (only stated is saved); not knowing is never a value.
    { ...ONBOARDING_TRANSCRIPT_READER_V9, status: "DEPRECATED" },
    // Live final re-check 2026-10-31 (68ab54317): a yes is Q's offered
    // value, never their words; a decline or not-known is said so.
    { ...ONBOARDING_TRANSCRIPT_READER_V10, status: "DEPRECATED" },
    // Live check 2026-10-31 (2e79954fd): one yes settles every field its
    // summary covered; a firm no is outright; a thesis is said back.
    { ...ONBOARDING_TRANSCRIPT_READER_V11, status: "DEPRECATED" },
    // Live check 2026-10-31 (84d8ede07): a summary is its content (no
    // lead-in); a list's unmatched part kept; an approximation is an answer.
    { ...ONBOARDING_TRANSCRIPT_READER_V12, status: "DEPRECATED" },
    // Live check 2026-10-31 (d6f606053): words saying outright what a step
    // asks answer it; every named category an item; a per-field quote.
    { ...ONBOARDING_TRANSCRIPT_READER_V13, status: "DEPRECATED" },
    // Onboarding P1-1 (DECISIONS 77): Q judges when to summarise; a clear
    // long answer is their words minus filler, a ramble a summary.
    { ...ONBOARDING_TRANSCRIPT_READER_V14, status: "DEPRECATED" },
    // P1-1 live run 1 (dev misses only): two-step lines summarised first;
    // short rambles and long spoken answers summarised.
    { ...ONBOARDING_TRANSCRIPT_READER_V15, status: "DEPRECATED" },
    // DECISIONS 79: a required step they do not have is not known.
    { ...ONBOARDING_TRANSCRIPT_READER_V16, status: "DEPRECATED" },
    // Batch 7: "None" answers a required list; drafts for the one line and
    // the firm description, for their yes.
    { ...ONBOARDING_TRANSCRIPT_READER_V17, status: "DEPRECATED" },
    ONBOARDING_TRANSCRIPT_READER_V18,
    // Production re-test 2026-10-28: an ambiguous category word, by meaning.
    { ...TAXONOMY_CHOICE_V1, status: "DEPRECATED" },
    // Onboarding sweep 2026-10-29: a region read as its listed members.
    { ...TAXONOMY_CHOICE_V2, status: "DEPRECATED" },
    // Live check 2026-10-31 (656719a90): a narrower kind names its broader
    // category; what else they said is context; what is beyond is kept.
    TAXONOMY_CHOICE_V3,
    { ...ONBOARDING_TYPED_REPLY_V1, status: "DEPRECATED" },
    // Production re-test 2026-10-28: their own words count before saving.
    { ...ONBOARDING_TYPED_REPLY_V2, status: "DEPRECATED" },
    { ...ONBOARDING_TYPED_REPLY_V3, status: "DEPRECATED" },
    // Live 2026-10-30 (Granary): a long answer is said back for their yes.
    { ...ONBOARDING_TYPED_REPLY_V4, status: "DEPRECATED" },
    // Live final re-check 2026-10-31: Q replies before the reading lands;
    // what their latest message answered is never asked.
    { ...ONBOARDING_TYPED_REPLY_V5, status: "DEPRECATED" },
    // Live check 2026-10-31 (84d8ede07): one say-back covers every
    // told-at-length topic, as its content; an approximation is answered.
    { ...ONBOARDING_TYPED_REPLY_V6, status: "DEPRECATED" },
    // Live check 2026-10-31 (d6f606053): told anywhere is answered, the
    // checklist lagging or not; a held value is put to them, never re-asked.
    { ...ONBOARDING_TYPED_REPLY_V7, status: "DEPRECATED" },
    // Onboarding P1-1 (DECISIONS 77): a clear long answer is kept, never
    // said back; a ramble or a summary not confirmed yet is.
    { ...ONBOARDING_TYPED_REPLY_V8, status: "DEPRECATED" },
    // DECISIONS 79: Q never advertises optionality; it just asks.
    { ...ONBOARDING_TYPED_REPLY_V9, status: "DEPRECATED" },
    // e2e run 3: a needed topic declined gets its reason, never set aside.
    { ...ONBOARDING_TYPED_REPLY_V10, status: "DEPRECATED" },
    // DECISIONS 81: a skilled interviewer; playback is code's.
    ONBOARDING_TYPED_REPLY_V11,
    WELCOME_CONDUCTOR_V1,
    WELCOME_CONDUCTOR_V2,
    // A8 live 2026-11-14: a month-dated deck refused whole; v2 states the
    // asOf shapes and accepts a month.
    { ...CLAIM_EXTRACTION_V1, status: "DEPRECATED" },
    { ...CLAIM_EXTRACTION_V2, status: "DEPRECATED" },
    CLAIM_EXTRACTION_V3,
    INVESTOR_MANDATE_SYNTHESIS_V1,
    INVESTOR_MANDATE_SYNTHESIS_V2,
    INVESTOR_MANDATE_SYNTHESIS_V3,
    COMPANY_ANALYST_V1,
    COMPANY_ANALYST_V2,
    COMPANY_ANALYST_V3,
    COMPANY_ANALYST_V4,
    COMPANY_ANALYST_V5,
    COMPANY_ANALYST_V6,
    COMPANY_ANALYST_V7,
    COMPANY_ANALYST_V8,
    COMPANY_ANALYST_V9,
    COMPANY_ANALYST_V10,
    COMPANY_ANALYST_V11,
    COMPANY_ANALYST_V12,
    COMPANY_ANALYST_V13,
    COMPANY_ANALYST_V14,
    COMPANY_ANALYST_V15,
    COMPANY_ANALYST_V16,
    COMPANY_ANALYST_V17,
    COMPANY_ANALYST_V18,
    COMPANY_ANALYST_V19,
    COMPANY_ANALYST_V20,
    COMPANY_ANALYST_V21,
    { ...COMPANY_ANALYST_V22, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V23, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V24, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V25, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V26, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V27, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V28, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V29, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V30, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V31, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V32, status: "DEPRECATED" },
    { ...COMPANY_ANALYST_V33, status: "DEPRECATED" },
    // Decision 97: no count ceiling on the evidence lists.
    { ...COMPANY_ANALYST_V34, status: "DEPRECATED" },
    // Owner addendum (14 Nov): uncertainties[] and the offer's about.
    { ...COMPANY_ANALYST_V35, status: "DEPRECATED" },
    // RC3 (Q voice audit, 15 Nov): the concise spoken form.
    { ...COMPANY_ANALYST_V36, status: "DEPRECATED" },
    // Model spend (18 Nov): fixed instructions shared, private tail after tools.
    { ...COMPANY_ANALYST_V37, status: "DEPRECATED" },
    COMPANY_ANALYST_V38,
    ARTIFACT_REVISION_V1,
    ARTIFACT_REVISION_V2,
    ARTIFACT_REVISION_V3,
    FIT_EXPLANATION_V1,
    FIT_Q_VIEW_V1,
    FIT_Q_VIEW_V2,
    FIT_Q_VIEW_V3,
    PRESENCE_READER_V1,
    INVESTOR_RESEARCH_READER_V1,
    DECISION_READER_V1,
    DECISION_READER_V2,
    TURN_READER_V1,
    TURN_READER_V2,
    TURN_READER_V3,
    TURN_READER_V4,
    TURN_READER_V5,
    TURN_READER_V6,
    TURN_READER_V7,
    TURN_READER_V8,
    TURN_READER_V9,
    TURN_READER_V10,
    TURN_READER_V11,
    TURN_READER_V12,
    TURN_READER_V13,
    TURN_READER_V14,
    TURN_READER_V15,
    TURN_READER_V16,
    TURN_READER_V17,
    TURN_READER_V18,
    TURN_READER_V19,
    TURN_READER_V20,
    TURN_READER_V21,
    TURN_READER_V22,
    TURN_READER_V23,
    TURN_READER_V24,
    TURN_READER_V25,
    TURN_READER_V26,
    TURN_READER_V27,
    TURN_READER_V28,
    TURN_READER_V29,
    TURN_READER_V30,
    TURN_READER_V31,
    TURN_READER_V32,
    TURN_READER_V33,
    TURN_READER_V34,
    TURN_READER_V35,
    TURN_READER_V36,
    TURN_READER_V37,
    TURN_READER_V38,
    TURN_READER_V39,
    TURN_READER_V40,
    TURN_READER_V41,
    TURN_READER_V42,
    TURN_READER_V43,
    TURN_READER_V44,
    TURN_READER_V45,
    TURN_READER_V46,
    TURN_READER_V47,
    TURN_READER_V48,
    TURN_READER_V49,
    TURN_READER_V50,
    TURN_READER_V51,
    TURN_READER_V52,
    TURN_READER_V53,
    TURN_READER_V54,
    TURN_READER_V55,
    TURN_READER_V56,
    TURN_READER_V57,
    TURN_READER_V58,
    TURN_READER_V59,
    TURN_READER_V60,
    TURN_READER_V61,
    TURN_READER_V62,
    TURN_READER_V63,
    TURN_READER_V64,
    TURN_READER_V65,
    TURN_READER_V66,
    TURN_READER_V67,
    TURN_READER_V68,
    TURN_READER_V69,
    { ...TURN_READER_V70, status: "DEPRECATED" },
    { ...TURN_READER_V71, status: "DEPRECATED" },
    { ...TURN_READER_V72, status: "DEPRECATED" },
    { ...TURN_READER_V73, status: "DEPRECATED" },
    { ...TURN_READER_V74, status: "DEPRECATED" },
    { ...TURN_READER_V75, status: "DEPRECATED" },
    { ...TURN_READER_V76, status: "DEPRECATED" },
    { ...TURN_READER_V77, status: "DEPRECATED" },
    { ...TURN_READER_V78, status: "DEPRECATED" },
    { ...TURN_READER_V79, status: "DEPRECATED" },
    { ...TURN_READER_V80, status: "DEPRECATED" },
    { ...TURN_READER_V81, status: "DEPRECATED" },
    { ...TURN_READER_V82, status: "DEPRECATED" },
    { ...TURN_READER_V83, status: "DEPRECATED" },
    { ...TURN_READER_V84, status: "DEPRECATED" },
    { ...TURN_READER_V85, status: "DEPRECATED" },
    { ...TURN_READER_V86, status: "DEPRECATED" },
    { ...TURN_READER_V87, status: "DEPRECATED" },
    { ...TURN_READER_V88, status: "DEPRECATED" },
    { ...TURN_READER_V89, status: "DEPRECATED" },
    { ...TURN_READER_V90, status: "DEPRECATED" },
    { ...TURN_READER_V91, status: "DEPRECATED" },
    { ...TURN_READER_V92, status: "DEPRECATED" },
    { ...TURN_READER_V93, status: "DEPRECATED" },
    { ...TURN_READER_V94, status: "DEPRECATED" },
    { ...TURN_READER_V95, status: "DEPRECATED" },
    { ...TURN_READER_V96, status: "DEPRECATED" },
    { ...TURN_READER_V97, status: "DEPRECATED" },
    { ...TURN_READER_V98, status: "DEPRECATED" },
    { ...TURN_READER_V99, status: "DEPRECATED" },
    { ...TURN_READER_V100, status: "DEPRECATED" },
    { ...TURN_READER_V101, status: "DEPRECATED" },
    { ...TURN_READER_V102, status: "DEPRECATED" },
    { ...TURN_READER_V103, status: "DEPRECATED" },
    { ...TURN_READER_V104, status: "DEPRECATED" },
    TURN_READER_V105,
    MEMORY_EXTRACTOR_V1,
    { ...MEMORY_EXTRACTOR_V2, status: "DEPRECATED" },
    // Decision 97: extraction lists with no count ceiling.
    MEMORY_EXTRACTOR_V3,
    MEETING_NOTES_V1,
    MEETING_NOTES_V2,
    MEETING_NOTES_V3,
    { ...ERRAND_REPLY_V1, status: "DEPRECATED" },
    ERRAND_REPLY_V2,
    DRAFT_REVIEW_V1,
    DRAFT_REVIEW_V2,
    DRAFT_REVIEW_V3,
    DRAFT_REDRAFT_V1,
    DRAFT_REDRAFT_V2,
    DRAFT_REDRAFT_V3,
    REPLY_READER_V1,
    JOB_PLAN_V1,
    JOB_PLAN_V2,
    JOB_PLAN_V3,
    JOB_PLAN_V4,
    JOB_PLAN_V5,
    JOB_PLAN_V6,
    JOB_PLAN_V7,
    SUBSTANCE_CRITIQUE_V1,
    DILIGENCE_QUESTIONS_V1,
    DILIGENCE_QUESTIONS_V2,
    { ...DILIGENCE_QUESTIONS_SHORTEN_V1, status: "DEPRECATED" },
    // Live 2026-10-29: a still-long rewrite refused the whole object twice.
    DILIGENCE_QUESTIONS_SHORTEN_V2,
    JOB_PLAN_V8,
    JOB_PLAN_V9,
    JOB_PLAN_V10,
    { ...JOB_PLAN_V11, status: "DEPRECATED" },
    { ...JOB_PLAN_V12, status: "DEPRECATED" },
    { ...JOB_PLAN_V13, status: "DEPRECATED" },
    RESEARCH_PLAN_V1,
    RESEARCH_FACTS_V1,
    ANALYSIS_WRITE_V1,
    ANALYSIS_CRITIQUE_V1,
    ANALYSIS_WRITE_V2,
    ANALYSIS_CRITIQUE_V2,
    { ...RESEARCH_PLAN_V2, status: "DEPRECATED" },
    { ...RESEARCH_FACTS_V2, status: "DEPRECATED" },
    { ...ANALYSIS_WRITE_V3, status: "DEPRECATED" },
    ANALYSIS_CRITIQUE_V3,
    // Diligence audit 2026-10-28.
    { ...JOB_PLAN_V14, status: "DEPRECATED" },
    { ...RESEARCH_PLAN_V3, status: "DEPRECATED" },
    { ...ANALYSIS_WRITE_V4, status: "DEPRECATED" },
    // Investigation-grade research 2026-10-29.
    { ...RESEARCH_PLAN_V4, status: "DEPRECATED" },
    { ...RESEARCH_FACTS_V3, status: "DEPRECATED" },
    { ...ANALYSIS_WRITE_V5, status: "DEPRECATED" },
    // Situation-first research 2026-10-29.
    { ...RESEARCH_PLAN_V5, status: "DEPRECATED" },
    { ...RESEARCH_BRIEF_V1, status: "DEPRECATED" },
    // Live case A 2026-10-29.
    { ...RESEARCH_BRIEF_V2, status: "DEPRECATED" },
    RESEARCH_FACTS_V4,
    { ...ANALYSIS_WRITE_V6, status: "DEPRECATED" },
    // Live cases C, E and F 2026-10-29.
    RESEARCH_PLAN_V6,
    RESEARCH_BRIEF_V3,
    ANALYSIS_WRITE_V7,
    ONBOARDING_MOVE_READER_V1,
    PREFERENCE_POLARITY_V1,
    MEETING_OUTCOME_READER_V1,
    UTTERANCE_CHECK_V1,
    // Live 2026-10-28 (run 8b649d10): Q's earlier answer beside the job.
    { ...JOB_PLAN_V15, status: "DEPRECATED" },
    // Live 2026-10-29 (sweep I16): a plan always has steps.
    JOB_PLAN_V16,
    DOCUMENT_KIND_READER_V1,
    INVESTOR_PERSONA_V1,
    INVESTOR_TWIN_TURN_V1,
    REHEARSAL_SCORE_V1,
    INVESTOR_PERSONA_V2,
    INVESTOR_TWIN_TURN_V2,
    REHEARSAL_SCORE_V2,
    INVESTOR_TWIN_TURN_V3,
    INVESTOR_TWIN_TURN_V4,
    INVESTOR_PERSONA_V3,
    INVESTOR_PERSONA_V4,
    INVESTOR_PERSONA_V5,
    INVESTOR_PERSONA_V6,
    INVESTOR_TWIN_TURN_V5,
    INVESTOR_TWIN_TURN_V6,
    INVESTOR_TWIN_TURN_V7,
    INVESTOR_TWIN_TURN_V8,
    INVESTOR_TWIN_TURN_V9,
    { ...INVESTOR_TWIN_TURN_V10, status: "DEPRECATED" },
    { ...INVESTOR_TWIN_TURN_V11, status: "DEPRECATED" },
    { ...INVESTOR_TWIN_TURN_V12, status: "DEPRECATED" },
    { ...INVESTOR_TWIN_TURN_V13, status: "DEPRECATED" },
    INVESTOR_TWIN_TURN_V14,
    MEETING_HOST_TURN_V1,
    MEETING_HOST_TURN_V2,
    MEETING_HOST_TURN_V3,
    MEETING_HOST_TURN_V4,
    MEETING_HOST_TURN_V5,
    MEETING_HOST_TURN_V6,
    MEETING_SCREEN_NOTE_V1,
    MEETING_CAMERA_NOTE_V1,
    REHEARSAL_SCORE_V3,
    REHEARSAL_SCORE_V4,
    REHEARSAL_SCORE_V5,
    FOUNDER_RESEARCH_READER_V1,
    PROFILE_GAP_READER_V1,
    APP_ACTION_ARGUMENTS_V1,
    APP_ACTION_ROUTER_V1,
    APP_ACTION_ROUTER_V2,
    NAVIGATION_CHOOSER_V1,
    // DOCS block.
    DOCUMENT_POLISH_V1,
    DOCUMENT_POLISH_V2,
    DOCUMENT_CRITIQUE_V1,
    DOCUMENT_PAGE_TRANSCRIBE_V1,
    { ...GATEQ_INTERVIEWER_V1, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V2, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V3, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V4, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V5, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V6, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V7, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V8, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V9, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V10, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V11, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V12, status: "DEPRECATED" },
    { ...GATEQ_INTERVIEWER_V13, status: "DEPRECATED" },
    GATEQ_INTERVIEWER_V14,
    // AUTO block (ADR 0030)
    WORK_SHORTLIST_V1,
    WORK_CONVERSE_V1,
    WORK_CONVERSE_V2,
    WORK_INTERVIEW_TURN_V1,
    WORK_INTERVIEW_REPORT_V1,
    WORK_STAND_IN_REPLY_V1,
    WORK_STAND_IN_REPLY_V2,
    { ...WORK_SLOT_READER_V1, status: "DEPRECATED" },
    WORK_SLOT_READER_V2,
    // ADR 0043: standing instructions.
    INSTRUCTION_PLAN_V1,
    INSTRUCTION_PLAN_V2,
    INSTRUCTION_PLAN_V3,
    INSTRUCTION_PLAN_V4,
    INSTRUCTION_PLAN_V5,
    INSTRUCTION_PLAN_V6,
    INSTRUCTION_PLAN_V7,
    INSTRUCTION_PLAN_V8,
    INSTRUCTION_PLAN_V9,
    INSTRUCTION_THREAD_READER_V1,
    INSTRUCTION_THREAD_READER_V2,
    INSTRUCTION_THREAD_READER_V3,
    // DAILY block
    DAILY_STORY_WRITER_V1,
    DAILY_Q_TAKE_V1,
    DILIGENCE_DOCUMENT_SUMMARY_V1,
    // Decision 106: an imported pipeline file's columns.
    PIPELINE_COLUMN_MAPPING_V1,
    // PROFILE block (overnight A5)
    DECK_EXTRACTION_V1,
    PITCH_SECTION_EXTRACTION_V1,
    { ...SPOKEN_REPLY_V1, status: "DEPRECATED" },
    SPOKEN_REPLY_V2,
    SMALL_TALK_V1,
    CALL_PREP_V1,
    CALL_PREP_V2,
    CALL_PREP_V3,
    { ...PLAN_WRITE_V1, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V1, status: "DEPRECATED" },
    PLAN_READ_V1,
    { ...PLAN_WRITE_V2, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V2, status: "DEPRECATED" },
    { ...PLAN_WRITE_V3, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V3, status: "DEPRECATED" },
    { ...PLAN_WRITE_V4, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V4, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V5, status: "DEPRECATED" },
    { ...PLAN_REVIEW_V6, status: "DEPRECATED" },
    PLAN_WRITE_V5,
    { ...PLAN_REVIEW_V7, status: "DEPRECATED" },
    PLAN_REVIEW_V8,
    // v1 stays the record-only recall (pinned by its caller); v2 is the
    // contextual follow-up fast path (DECISIONS 104).
    { ...CONVERSATION_RECALL_V1, status: "DEPRECATED" },
    CONVERSATION_RECALL_V2,
    TURN_SKIM_V1,
    TURN_SKIM_V2,
    TURN_SKIM_V3,
    TURN_SKIM_V4,
    TURN_SKIM_V5,
    TURN_SKIM_V6,
    TURN_SKIM_V7,
    { ...TURN_SKIM_V8, status: "DEPRECATED" },
    { ...TURN_SKIM_V9, status: "DEPRECATED" },
    { ...TURN_SKIM_V10, status: "DEPRECATED" },
    { ...TURN_SKIM_V11, status: "DEPRECATED" },
    { ...TURN_SKIM_V12, status: "DEPRECATED" },
    TURN_SKIM_V13,
    PERSON_BRIEF_READER_V1,
    WEB_DISCOVERY_READER_V1,
    { ...NAVIGATION_DECISION_V1, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V2, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V3, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V4, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V5, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V6, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V7, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V8, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V9, status: "DEPRECATED" },
    { ...NAVIGATION_DECISION_V10, status: "DEPRECATED" },
    NAVIGATION_DECISION_V11,
    BRIEFING_COMMAND_V1,
    { ...GATEQ_DOSSIER_SYNTHESIS_V1, status: "DEPRECATED" },
    // Owner decision 97: no point ceiling, parts and continuations.
    GATEQ_DOSSIER_SYNTHESIS_V2,
  ];

/** The production registry: the source-controlled definitions above. */
export function createDefaultPromptRegistry(): PromptRegistry {
  return createPromptRegistry(PROMPT_DEFINITIONS);
}
