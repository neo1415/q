import { Q_SITE_MAP, type TeamRole } from "@capital-q/contracts";
import { abilitiesOf } from "@capital-q/organisations";

/**
 * How a person invites a colleague, as Capital Q's own product fact (live
 * 2026-12-05, production 094fd8878: "how do I invite a colleague to
 * Capital Q?" on a company page was answered "I can't invite a colleague
 * from the tools available"). Q answers a how-to from this, never from
 * the model's guess at the product:
 *
 * - the page: the route registry's own entry (Q_SITE_MAP, generated from
 *   apps/web's pages), its title and its Settings section;
 * - who may invite: the team domain's own rule (abilitiesOf), the rule the
 *   team service enforces on every invitation;
 * - the steps: the screen's own labels (team-page.tsx's InviteCard; a test
 *   holds the two together).
 *
 * Versioned: a change to the steps or the page is a new version, so an
 * answer can be traced to the fact it said.
 */

const TEAM_ROUTE = "/settings/team";

function teamPage() {
  const page = Q_SITE_MAP.pages.find((p) => p.route === TEAM_ROUTE);
  if (page === undefined) {
    throw new Error(`the site map has no ${TEAM_ROUTE}`);
  }
  return page;
}

const ROLES: readonly TeamRole[] = ["OWNER", "ADMIN", "MEMBER"];

export type TeamInvitationGuide = {
  readonly version: 1;
  readonly route: string;
  /** The page's own title, as the screen and the Settings list name it. */
  readonly pageTitle: string;
  /** Where it lives, in the words the app uses: "Settings → Team". */
  readonly place: string;
  /** The Settings section Q's page offer opens. */
  readonly settingsSection: "team";
  /** The roles that may invite, by the team domain's own rule. */
  readonly inviters: readonly TeamRole[];
  /** The screen's own labels, in order. */
  readonly labels: {
    readonly card: string;
    readonly email: string;
    readonly role: string;
    readonly roles: readonly [string, string];
    readonly send: string;
  };
  /** How long an invitation's link works. */
  readonly linkDays: number;
  /** The tool that prepares an invitation for their approval. */
  readonly tool: "invite_colleague";
};

const page = teamPage();

const GUIDE: TeamInvitationGuide = {
  version: 1,
  route: page.route,
  pageTitle: page.title,
  place: `Settings → ${page.title}`,
  settingsSection: "team",
  inviters: ROLES.filter((role) => abilitiesOf(role).invite),
  labels: {
    card: "Invite a colleague",
    email: "Work email",
    role: "Role",
    roles: ["Member", "Admin"],
    send: "Send invitation",
  },
  linkDays: 7,
  tool: "invite_colleague",
};
export const TEAM_INVITATION_GUIDE: TeamInvitationGuide = Object.freeze(GUIDE);

/** Whether this role may invite, by the guide's (the domain's) rule. */
export function mayInvite(role: TeamRole | null): boolean {
  return role !== null && TEAM_INVITATION_GUIDE.inviters.includes(role);
}

/** "owners and admins", from the rule itself. */
export function invitersWords(): string {
  const words = TEAM_INVITATION_GUIDE.inviters.map(
    (role) => `${role.toLowerCase()}s`,
  );
  return words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/** The steps on the page, in the screen's own words. */
export function invitationSteps(): string {
  const g = TEAM_INVITATION_GUIDE;
  return `open ${g.place}, enter the colleague's work email under ${g.labels.card}, choose ${g.labels.roles[0]} or ${g.labels.roles[1]} as the ${g.labels.role.toLowerCase()}, and select ${g.labels.send}. They get an email with a link that works for ${String(g.linkDays)} days, and the invitation waits on the same page until they join, where it can be resent or cancelled`;
}

/**
 * A member who may not invite, told who can (their own team's owners and
 * admins, by name, read from their own team) and where it is done; never
 * an approval card the team service would refuse.
 */
export function notAnInviterLine(team: {
  readonly organisation: { readonly name: string };
  readonly members: readonly {
    readonly name: string;
    readonly role: TeamRole;
    readonly isYou: boolean;
  }[];
}): string {
  const who = team.members
    .filter((m) => !m.isYou && mayInvite(m.role))
    .slice(0, 3)
    .map((m) => m.name);
  const ask =
    who.length === 0
      ? "Ask one of them"
      : `Ask ${who.length === 1 ? (who[0] ?? "") : `${who.slice(0, -1).join(", ")} or ${who.at(-1) ?? ""}`}`;
  return `Only ${invitersWords()} of ${team.organisation.name} can invite people. ${ask} to invite them from ${TEAM_INVITATION_GUIDE.place}.`;
}
