import type { QResultBlock, TeamRole } from "@capital-q/contracts";
import {
  invitationSteps,
  invitersWords,
  mayInvite,
  TEAM_INVITATION_GUIDE,
} from "@capital-q/q-tools";

import type { Logger } from "@capital-q/observability";
import type { QAnswerRequest } from "@capital-q/q-runtime";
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
 * A pre-reader lane, like the page shortcuts beside it: a closed, narrow
 * set of words about inviting a person to their own team.
 *
 * - How to (no address given): the steps on Settings → Team, in the
 *   screen's own words (TEAM_INVITATION_GUIDE), with that page OFFERED
 *   (N1), never opened on its own. An owner or admin is also told Q can
 *   prepare it for their approval.
 * - An invitation with an address, from someone who may invite: the
 *   declared action invite_colleague, run through the same executor as
 *   any (its authorize step, an approval card bound to the exact payload,
 *   the engine's idempotency key). Nothing is sent until they approve.
 * - Someone who may not invite (a Member): the steps and who can invite;
 *   no card.
 *
 * Never claims an invitation was sent, and never reads anyone's team: the
 * role is their own membership's, read on the server.
 */

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/giu;
const INVITE = String.raw`(?:invite|invitation|add|bring\s+(?:on|in))`;
const PEOPLE = String.raw`(?:colleagues?|teammates?|team\s*mates?|co-?founders?|partners?|someone|somebody|anyone|people|persons?|team\s+members?|members?|analysts?|associates?|employees?|staff|(?:my|our|the)\s+team|others)`;
const INVITES_PERSON = new RegExp(
  String.raw`\b${INVITE}\b[^.?!\n]{0,40}?\b${PEOPLE}\b`,
  "iu",
);
const INVITE_VERB = /\b(?:invite|add)\b/iu;
/** Inviting to something other than their team is not this. */
const ELSEWHERE =
  /\b(?:meeting|call|calendar|webinar|event|gate\s*q|gateq|gateway|apply|application|data\s*room|deck|pitch|round|syndicate|chat|thread|conversation|portfolio|watch\s*list|shortlist|pipeline|crm|board|saved)\b/iu;
const ADMIN =
  /\b(?:as\s+(?:an?\s+)?|make\s+\S+\s+(?:an?\s+)?)admin(?:istrator)?\b/iu;
const WORDS_MAX = 300;

export type TeamInviteAsk =
  | { readonly kind: "HOW_TO" }
  | {
      readonly kind: "INVITE";
      readonly emails: readonly string[];
      readonly role: "MEMBER" | "ADMIN";
    };

/** Whether the words ask how to invite, or to invite, a person to their team. */
export function teamInviteAskOf(text: string): TeamInviteAsk | null {
  const words = text.trim();
  if (words.length === 0 || words.length > WORDS_MAX) return null;
  if (ELSEWHERE.test(words)) return null;
  const emails = [...new Set(words.match(EMAIL) ?? [])].slice(0, 10);
  if (emails.length > 0) {
    return INVITE_VERB.test(words)
      ? { kind: "INVITE", emails, role: ADMIN.test(words) ? "ADMIN" : "MEMBER" }
      : null;
  }
  return INVITES_PERSON.test(words) ? { kind: "HOW_TO" } : null;
}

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
      readonly log: string;
    };

/** N1: the page offered, by code's own words for it. */
const TEAM_OFFER: QResultBlock = {
  kind: "NAVIGATION_OFFER",
  intent: {
    kind: "OPEN_SETTINGS",
    section: TEAM_INVITATION_GUIDE.settingsSection,
  },
  place: TEAM_INVITATION_GUIDE.place,
  openLabel: `Open ${TEAM_INVITATION_GUIDE.pageTitle}`,
};

export async function teamInviteTurn(
  text: string,
  dependencies: {
    /** Their own membership's role where they act; null for none. */
    readonly role: () => Promise<TeamRole | null>;
    /** The declared actions this run can run (invite_colleague among them). */
    readonly tools: ReadonlySet<string> | undefined;
  },
): Promise<TeamInviteTurn | null> {
  const ask = teamInviteAskOf(text);
  if (ask === null) return null;
  const canPrepare =
    dependencies.tools?.has(TEAM_INVITATION_GUIDE.tool) ?? false;
  const role = await dependencies.role().catch(() => null);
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
      `Only ${invitersWords()} can invite people to your team, and you're a ${role === "MEMBER" ? "Member" : role.toLowerCase()}, so ask one of them to send it. They ${steps}`,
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
      log: "TEAM_INVITE_PREPARE",
    };
  }
  return say(
    `To invite a colleague, ${steps}${
      canPrepare
        ? " Or tell me their work email and whether they should be a Member or an Admin, and I'll prepare the invitation here for you to approve; nothing is sent until you do."
        : ""
    }`,
    "TEAM_INVITE_HOW_TO",
  );
}

/**
 * The lane as the answer runs it: an invitation is prepared through the
 * declared action's own executor (its result is the action's own words:
 * a prepared card, or why not); a refusal it hands back to Q's answer
 * (NOT_THIS_ACTION guidance) or a failed run leaves the turn to the
 * normal path. Null: not this lane.
 */
export async function teamInviteAnswer(
  request: QAnswerRequest,
  text: string,
  dependencies: {
    readonly organisationRole?:
      ((actor: ActorContext) => Promise<TeamRole | null>) | undefined;
    readonly appActions?: QAppActionPort | undefined;
  },
  logger?: Logger,
): Promise<
  | Extract<TeamInviteTurn, { kind: "SAY" }>
  | {
      readonly kind: "RAN";
      readonly action: TurnAppAction;
      readonly said: string | QAppActionPrepared | QAppActionAsks;
    }
  | null
> {
  const { organisationRole, appActions } = dependencies;
  const turn = await teamInviteTurn(text, {
    role: () =>
      organisationRole === undefined
        ? Promise.resolve(null)
        : organisationRole(request.actor),
    tools: appActions?.tools,
  });
  if (turn === null) return null;
  logger?.info(
    { qRunId: request.runId, outcome: turn.log },
    "q answered a team invitation",
  );
  if (turn.kind === "SAY") return turn;
  const said = await appActions?.run(request, turn.action).catch(() => null);
  if (said === undefined || said === null) return null;
  if (typeof said !== "string" && "redirect" in said) return null;
  return { kind: "RAN", action: turn.action, said };
}
