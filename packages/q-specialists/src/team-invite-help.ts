import type {
  QResultBlock,
  QNavigationOfferBlock,
  TeamRole,
} from "@capital-q/contracts";
import type { Logger } from "@capital-q/observability";
import {
  invitationSteps,
  invitersWords,
  mayInvite,
  TEAM_INVITATION_GUIDE,
} from "@capital-q/q-tools";
import type { QAnswerOutcome, QAnswerRequest } from "@capital-q/q-runtime";
import type { ActorContext } from "@capital-q/security";

import type {
  QAppActionAsks,
  QAppActionPort,
  QAppActionPrepared,
  TurnAppAction,
} from "./app-action-turn.js";

/**
 * Inviting a colleague, answered from the product's own fact (live
 * 2026-12-05, production 094fd8878, an investor in the dock on a company
 * page: "how do I invite a colleague to Capital Q?" was answered "I can't
 * invite a colleague from the tools available in this conversation").
 *
 * Decided by the reading (TURN_READER v102 `productHelp`, topic
 * TEAM_INVITE), by meaning in any language -- never by words while there
 * is a reading (owner C10). It runs after the reading:
 *
 * - How to, or a wish to invite with no address: the steps on Settings →
 *   Team in the screen's own words (TEAM_INVITATION_GUIDE), with that page
 *   OFFERED (N1), never opened on its own. An owner or admin is also told
 *   Q can prepare it for their approval.
 * - An invitee with an address, from an owner or admin: the declared action
 *   invite_colleague, through the same executor as any (its authorize and
 *   refuse steps, an approval card bound to the exact payload, the engine's
 *   idempotency key). Nothing is sent until they approve. A role other
 *   than Member or Admin is said to be a Member's, the only other role.
 * - Someone who may not invite (a Member): the steps and who can invite;
 *   no card.
 *
 * An address acts only when it is really in their own words (a reading
 * never invents one). Never claims an invitation was sent, and never reads
 * anyone's team: the role is their own membership's, read on the server.
 *
 * FALLBACK ONLY: when the turn could not be read at all (the reader down
 * twice), a narrow word check stands in (teamInviteAskOfWords). It is never
 * consulted while there is a reading, and never before the reading ran.
 */

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/giu;
const ONE_EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/iu;

export type TeamInviteAsk =
  | { readonly kind: "HOW_TO" }
  | {
      readonly kind: "INVITE";
      readonly emails: readonly string[];
      readonly role: "MEMBER" | "ADMIN";
      /** They named a role Capital Q does not have (e.g. analyst). */
      readonly roleNotOffered: boolean;
    };

/** The reading's productHelp, as v102 writes it. */
export type ProductHelpReading = {
  readonly topic: "TEAM_INVITE";
  readonly invitee: {
    readonly emails: readonly string[];
    readonly role: "MEMBER" | "ADMIN" | "OTHER" | null;
  } | null;
};

/**
 * From the reading: TEAM_INVITE, with each address kept only when it is a
 * well-formed address that appears in their own words. No address left:
 * the how-to (Q asks for it).
 */
export function teamInviteAskOfReading(
  help: ProductHelpReading | null | undefined,
  theirWords: readonly string[],
): TeamInviteAsk | null {
  if (help == null || help.topic !== "TEAM_INVITE") return null;
  if (help.invitee === null) return { kind: "HOW_TO" };
  const said = theirWords.join("\n").toLowerCase();
  const emails = [
    ...new Set(
      help.invitee.emails
        .map((email) => email.trim())
        .filter((email) => ONE_EMAIL.test(email))
        .filter((email) => said.includes(email.toLowerCase())),
    ),
  ];
  if (emails.length === 0) return { kind: "HOW_TO" };
  return {
    kind: "INVITE",
    emails,
    role: help.invitee.role === "ADMIN" ? "ADMIN" : "MEMBER",
    roleNotOffered: help.invitee.role === "OTHER",
  };
}

// --- the no-reading fallback only ------------------------------------------

const INVITE = String.raw`(?:invite|invitation|add|bring\s+(?:on|in))`;
const PEOPLE = String.raw`(?:colleagues?|teammates?|team\s*mates?|co-?founders?|partners?|someone|somebody|people|team\s+members?|analysts?|associates?|employees?|(?:my|our|the)\s+team)`;
const INVITES_PERSON = new RegExp(
  String.raw`\b${INVITE}\b[^.?!\n]{0,40}?\b${PEOPLE}\b`,
  "iu",
);
const INVITE_VERB = /\b(?:invite|add)\b/iu;
const ELSEWHERE =
  /\b(?:meeting|call|calendar|webinar|event|gate\s*q|gateq|gateway|apply|application|data\s*room|deck|pitch|round|chat|thread|conversation|portfolio|pipeline)\b/iu;
const ROLE_ADMIN = /\bas\s+(?:an?\s+)?admin(?:istrator)?\b/iu;
const ROLE_MEMBER = /\bas\s+(?:an?\s+)?member\b/iu;
const ROLE_OTHER = /\bas\s+(?:an?\s+|our\s+|my\s+)?[a-z-]+/iu;
const WORDS_MAX = 300;

/**
 * FALLBACK ONLY (the turn was not read): a narrow English check, so a
 * reader outage does not bring back "I can't". Never used with a reading.
 */
export function teamInviteAskOfWords(text: string): TeamInviteAsk | null {
  const words = text.trim();
  if (words.length === 0 || words.length > WORDS_MAX) return null;
  if (ELSEWHERE.test(words)) return null;
  const emails = [...new Set(words.match(EMAIL) ?? [])].slice(0, 10);
  if (emails.length > 0) {
    if (!INVITE_VERB.test(words)) return null;
    const admin = ROLE_ADMIN.test(words);
    return {
      kind: "INVITE",
      emails,
      role: admin ? "ADMIN" : "MEMBER",
      roleNotOffered:
        !admin && !ROLE_MEMBER.test(words) && ROLE_OTHER.test(words),
    };
  }
  return INVITES_PERSON.test(words) ? { kind: "HOW_TO" } : null;
}

// --- the answer -------------------------------------------------------------

export type TeamInviteTurn =
  | {
      readonly kind: "SAY";
      readonly said: string;
      readonly blocks: readonly QResultBlock[];
      readonly log: string;
    }
  | {
      readonly kind: "PREPARE";
      readonly action: TurnAppAction;
      /** Said before the card, when they named a role Capital Q lacks. */
      readonly note: string | null;
      readonly log: string;
    };

/** N1: the page offered, by code's own words for it. */
const TEAM_OFFER: QNavigationOfferBlock = {
  kind: "NAVIGATION_OFFER",
  intent: {
    kind: "OPEN_SETTINGS",
    section: TEAM_INVITATION_GUIDE.settingsSection,
  },
  place: TEAM_INVITATION_GUIDE.place,
  openLabel: `Open ${TEAM_INVITATION_GUIDE.pageTitle}`,
};

const [MEMBER_WORD, ADMIN_WORD] = TEAM_INVITATION_GUIDE.labels.roles;

/** Capital Q has two roles to invite as; another title is a Member's. */
export const ROLE_NOT_OFFERED_LINE = `Capital Q has two roles, ${MEMBER_WORD} and ${ADMIN_WORD}, so I'll invite them as a ${MEMBER_WORD}.`;

/** What the ask comes to, for this person's own role. */
export function teamInviteTurnOf(
  ask: TeamInviteAsk,
  role: TeamRole | null,
  canPrepare: boolean,
): TeamInviteTurn {
  const say = (said: string, log: string): TeamInviteTurn => ({
    kind: "SAY",
    said,
    blocks: [TEAM_OFFER],
    log,
  });
  const steps = `${invitationSteps()}.`;
  if (role === null) {
    return say(
      `Colleagues are invited to a company or firm by its ${invitersWords()}, once it is set up on Capital Q. To invite someone, ${steps}`,
      "TEAM_INVITE_NO_ORGANISATION",
    );
  }
  if (!mayInvite(role)) {
    return say(
      `Only ${invitersWords()} can invite people to your team, and you're a ${MEMBER_WORD}, so ask one of them to send it. They ${steps}`,
      "TEAM_INVITE_NOT_ALLOWED",
    );
  }
  if (ask.kind === "INVITE" && canPrepare) {
    return {
      kind: "PREPARE",
      action: {
        tool: TEAM_INVITATION_GUIDE.tool,
        arguments: { emails: [...ask.emails], role: ask.role },
      },
      note: ask.roleNotOffered ? ROLE_NOT_OFFERED_LINE : null,
      log: "TEAM_INVITE_PREPARE",
    };
  }
  return say(
    `To invite a colleague, ${steps}${
      canPrepare
        ? ` Or tell me their work email and whether they should be a ${MEMBER_WORD} or an ${ADMIN_WORD}, and I'll prepare the invitation here for you to approve; nothing is sent until you do.`
        : ""
    }`,
    "TEAM_INVITE_HOW_TO",
  );
}

/**
 * The lane as the answer runs it, after the reading. `reading` undefined:
 * the turn was not read (the fallback words decide); otherwise only the
 * reading's productHelp decides. Null: not this lane, or a run that
 * prepared nothing and said nothing (the normal path answers).
 */
export async function teamInviteAnswer(
  request: QAnswerRequest,
  turn: {
    readonly reading: {
      readonly productHelp?: ProductHelpReading | null | undefined;
    } | null;
    readonly latest: string;
    readonly theirWords: readonly string[];
  },
  dependencies: {
    readonly organisationRole?:
      ((actor: ActorContext) => Promise<TeamRole | null>) | undefined;
    readonly appActions?: QAppActionPort | undefined;
  },
  effects: {
    /** This lane answers: anything begun speculatively is dropped. */
    readonly settle: () => void;
    readonly say: (
      said: string,
      blocks: readonly QResultBlock[],
    ) => Promise<QAnswerOutcome>;
    readonly acted: (
      action: TurnAppAction,
      said: string | QAppActionPrepared | QAppActionAsks,
    ) => Promise<QAnswerOutcome>;
  },
  logger?: Logger,
): Promise<QAnswerOutcome | null> {
  const ask =
    turn.reading === null
      ? teamInviteAskOfWords(turn.latest)
      : teamInviteAskOfReading(turn.reading.productHelp, turn.theirWords);
  if (ask === null) return null;
  const { organisationRole, appActions } = dependencies;
  const role =
    organisationRole === undefined
      ? null
      : await organisationRole(request.actor).catch(() => null);
  const decided = teamInviteTurnOf(
    ask,
    role,
    appActions?.tools.has(TEAM_INVITATION_GUIDE.tool) ?? false,
  );
  logger?.info(
    {
      qRunId: request.runId,
      outcome: decided.log,
      by: turn.reading === null ? "WORDS_FALLBACK" : "READING",
    },
    "q answered a team invitation",
  );
  if (decided.kind === "SAY") {
    effects.settle();
    return effects.say(decided.said, decided.blocks);
  }
  const said = await appActions?.run(request, decided.action).catch(() => null);
  if (said === undefined || said === null) return null;
  if (typeof said !== "string" && "redirect" in said) return null;
  effects.settle();
  if (decided.note !== null && typeof said !== "string") {
    await effects.say(decided.note, []);
  }
  return effects.acted(decided.action, said);
}
