/**
 * The Q room cards' composition (mobile phase 3, owner 4 Dec 2026: the Q
 * API fills them). Pure: every read is injected by the caller under the
 * person's own token, so a card's content, order and wording are one
 * source for the web and a phone. Never model text.
 */
export {
  readRoomCard,
  ROOM_CARD_ITEMS_MAX,
  type GateqInboxBox,
  type RoomBlueprintLoad,
  type RoomCardReads,
  type RoomCardRequest,
} from "./read.js";
export {
  ACCESS_CARD_DOCUMENTS,
  accessCard,
  requestsCard,
} from "./document-cards.js";
export {
  blueprintCard,
  blueprintNotOnPlanCard,
  looksForCard,
} from "./plan-investor-cards.js";
export {
  assumptionsCard,
  comparisonCard,
  investorFitCard,
  thesisCard,
} from "./promise-cards.js";
export {
  assumptionLabels,
  claimLine,
  criterionWords,
  draftHref,
  EVIDENCE_WORDS,
  gateLine,
  gateRows,
  profileRows,
  STANDING_WORDS,
  standingTally,
  standingWord,
  TRUTH_WORDS,
  UNKNOWN_WORDS,
  type LooksForRow,
  type LooksForStanding,
} from "./words.js";
