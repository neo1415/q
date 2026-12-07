import type { AnyAppAction, AnyPersonAction } from "./define.js";
import { CAPITAL_ACTIONS } from "./actions/capital.js";
import { CHAT_ACTIONS } from "./actions/chat.js";
import { COMMITMENT_ACTIONS } from "./actions/commitments.js";
import { SET_DECK_AUDIENCE } from "./actions/deck.js";
import { DISCOVERY_DECISIONS } from "./actions/discovery.js";
import { DOCUMENT_ACTIONS } from "./actions/documents.js";
import { DOCUMENT_MANAGE_ACTIONS } from "./actions/document-manage.js";
import { INTEREST_ACTIONS } from "./actions/interest.js";
import { MANDATE_ACTIONS } from "./actions/mandate.js";
import { MEMORY_PERSON_ACTIONS } from "./actions/memory.js";
import { ME_ACTIONS } from "./actions/me.js";
import { MEDIA_ACTIONS } from "./actions/media.js";
import { ONBOARDING_ACTIONS } from "./actions/onboarding.js";
import { OUTCOME_ACTIONS } from "./actions/outcomes.js";
import { DILIGENCE_ACTIONS } from "./actions/diligence.js";
import { DATA_ROOM_ACTIONS } from "./actions/data-room.js";
import { FOUNDER_DOCUMENT_ACTIONS } from "./actions/founder-documents.js";
import { SET_PITCH_SHARING } from "./actions/pitch.js";
import { PROFILE_IMAGE_ACTIONS } from "./actions/profile-images.js";
import { PROFILE_AND_RECORDS } from "./actions/records.js";
import { SCHEDULE_ACTIONS } from "./actions/schedule.js";
import { SCHEDULE_PROPOSAL_ACTIONS } from "./actions/schedule-proposals.js";
import { BOARD_ACTIONS } from "./actions/board.js";
import { SETTINGS_ACTIONS } from "./actions/settings.js";
import { ETIQUETTE_ACTIONS } from "./actions/etiquette.js";
import { RELATIONSHIP_VIEW_ACTIONS } from "./actions/relationship-views.js";
import { RELATIONSHIP_NOTE_ACTIONS } from "./actions/relationship-notes.js";
import { PIPELINE_IMPORT_ACTIONS } from "./actions/pipeline-import.js";
import { RELATIONSHIP_SIDE_DETAIL_ACTIONS } from "./actions/relationship-side-details.js";
import { VISIBILITY_ACTIONS } from "./actions/visibility.js";
import { WORK_ACTIONS } from "./actions/work.js";
import { GATEQ_ACTIONS } from "./actions/gateq.js";
import { TEAM_ACTIONS, TEAM_PERSON_ACTIONS } from "./actions/team.js";
import { GATEQ_INBOX_ACTIONS } from "./actions/gateq-inbox.js";
import {
  GATEQ_FIND_ACTIONS,
  GATEQ_FIND_PERSON_ACTIONS,
} from "./actions/gateq-find.js";
import { READINESS_ACTIONS } from "./actions/readiness.js";
import { INVESTOR_PROMISE_ACTIONS } from "./actions/investor-promises.js";
import { DEAL_CLOSE_ACTIONS } from "./actions/deal-close.js";
import { ENGAGEMENT_ACTIONS } from "./actions/engagement.js";
import { COMPANY_FIGURE_ACTIONS } from "./actions/company-figures.js";
import { CLAIM_WITHDRAW_ACTIONS } from "./actions/claim-withdraw.js";
import { FIGURE_CONTRADICTION_ACTIONS } from "./actions/figure-contradictions.js";
import { FIGURE_PUBLICATION_ACTIONS } from "./actions/figure-publications.js";
import { DATA_RIGHTS_ACTIONS } from "./actions/data-rights.js";

/**
 * Every declared action (ADR 0040). Append-only by area as areas migrate;
 * the parity guard reads this list, so a route or tool cannot exist
 * without its entry.
 */
export const APP_ACTIONS: readonly AnyAppAction[] = Object.freeze([
  SET_PITCH_SHARING,
  ...DISCOVERY_DECISIONS,
  ...ENGAGEMENT_ACTIONS,
  ...PROFILE_AND_RECORDS,
  ...CAPITAL_ACTIONS,
  ...COMMITMENT_ACTIONS,
  ...MANDATE_ACTIONS,
  ...VISIBILITY_ACTIONS,
  ...INTEREST_ACTIONS,
  ...CHAT_ACTIONS,
  ...SCHEDULE_ACTIONS,
  ...SCHEDULE_PROPOSAL_ACTIONS,
  ...MEDIA_ACTIONS,
  ...OUTCOME_ACTIONS,
  ...DILIGENCE_ACTIONS,
  SET_DECK_AUDIENCE,
  ...DOCUMENT_ACTIONS,
  ...DOCUMENT_MANAGE_ACTIONS,
  ...PROFILE_IMAGE_ACTIONS,
  ...SETTINGS_ACTIONS,
  // The work board (owner 2026-10-23): the person's own items.
  ...BOARD_ACTIONS,
  ...ETIQUETTE_ACTIONS,
  ...RELATIONSHIP_VIEW_ACTIONS,
  ...RELATIONSHIP_NOTE_ACTIONS,
  // Decision 106: import an existing CRM or pipeline file.
  ...PIPELINE_IMPORT_ACTIONS,
  ...RELATIONSHIP_SIDE_DETAIL_ACTIONS,
  ...WORK_ACTIONS,
  ...GATEQ_ACTIONS,
  ...DATA_ROOM_ACTIONS,
  ...FOUNDER_DOCUMENT_ACTIONS,
  // G1/G2: the company or firm as a team.
  ...TEAM_ACTIONS,
  ...GATEQ_INBOX_ACTIONS,
  ...GATEQ_FIND_ACTIONS,
  // Q.03/Q.04/Q.01: the founder's plan steps and Q's follow-up questions.
  ...READINESS_ACTIONS,
  // Q.07/Q.02 (2026-10-07): questions to a company; thesis suggestions.
  ...INVESTOR_PROMISE_ACTIONS,
  // 2026-10-08: deal close -- terms, signed, close, reports, deal status.
  ...DEAL_CLOSE_ACTIONS,
  // A8 (13 Nov 2026): a figure a founder tells Q, recorded on approval.
  ...COMPANY_FIGURE_ACTIONS,
  // 17 Nov 2026: a founder withdraws one of their company's claims.
  ...CLAIM_WITHDRAW_ACTIONS,
  ...FIGURE_CONTRADICTION_ACTIONS,
  ...FIGURE_PUBLICATION_ACTIONS,
  // Decision 107: the person asks Q for a download of their own data.
  ...DATA_RIGHTS_ACTIONS,
]);

/**
 * Person-scoped actions (ADR 0040): routes generated under the onboarding
 * actor, for a person who may have no organisation yet. They have no Q
 * tool of their own.
 */
export const PERSON_ACTIONS: readonly AnyPersonAction[] = Object.freeze([
  ...ONBOARDING_ACTIONS,
  ...ME_ACTIONS,
  // G1/G2: accepting an invitation and asking to join, before or beside
  // any organisation of their own.
  ...TEAM_PERSON_ACTIONS,
  ...GATEQ_FIND_PERSON_ACTIONS,
  // 2026-10-21: correcting what Q remembers, in the person's own words.
  ...MEMORY_PERSON_ACTIONS,
]);
