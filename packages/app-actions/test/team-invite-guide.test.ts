import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CorrelationIdSchema, type TeamDto } from "@capital-q/contracts";
import { abilitiesOf } from "@capital-q/organisations";
import {
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
} from "@capital-q/security";

import {
  APP_ACTIONS,
  TEAM_INVITATION_GUIDE,
  invitersWords,
  mayInvite,
  type AppActionContext,
  type AppActionPorts,
  type TeamPort,
} from "../src/index.js";

/**
 * Live 2026-12-05: the team-invitation fact Q answers how-tos from is the
 * product's own (the site map's page, the domain's rule, the screen's
 * labels), and invite_colleague prepares a card only for someone the team
 * service lets invite; a member is told who can. Nothing is sent here.
 */

const ORG = OrganisationIdSchema.parse("00000000-0000-4000-8000-0000000000a4");

const context: AppActionContext = {
  actor: {
    userId: UserIdSchema.parse("00000000-0000-4000-8000-00000000d002"),
    tenantId: TenantIdSchema.parse("00000000-0000-4000-8000-0000000000a3"),
    organisationId: ORG,
    membershipId: MembershipIdSchema.parse(
      "00000000-0000-4000-8000-0000000000e2",
    ),
    actorType: "HUMAN",
  },
  idempotencyKey: "k",
  correlationId: CorrelationIdSchema.parse(
    "cor_00000000-0000-4000-8000-00000000c0de",
  ),
  surface: "Q",
};

const person = (
  name: string,
  role: "OWNER" | "ADMIN" | "MEMBER",
  n: number,
  you: boolean,
) => ({
  membershipId: `00000000-0000-4000-8000-0000000000e${String(n)}`,
  userId: `00000000-0000-4000-8000-00000000d00${String(n)}`,
  name,
  email: `${name.toLowerCase()}@fictional.capitalq.local`,
  title: null,
  role,
  isYou: you,
  joinedAt: "2026-01-01T00:00:00.000Z",
});

function teamAs(role: "ADMIN" | "MEMBER"): TeamDto {
  return {
    organisation: {
      organisationId: ORG,
      name: "Savanna Partners",
      kind: "FIRM",
      organisationType: "investment_firm",
    },
    you: {
      membershipId: person("You", role, 2, true).membershipId,
      role,
      can: {
        invite: role === "ADMIN",
        changeRoles: role === "ADMIN",
        removeMembers: role === "ADMIN",
        own: false,
      },
    },
    ownerCount: 1,
    members: [
      person("Daniel", "OWNER", 1, false),
      person("You", role, 2, true),
      person("Nia", "ADMIN", 3, false),
      person("Tomas", "MEMBER", 4, false),
    ],
    invitations: [],
    joinRequests: [],
    ownershipOffers: [],
  };
}

const sent: unknown[] = [];
function portsAs(role: "ADMIN" | "MEMBER"): AppActionPorts {
  const never = () => Promise.reject(new Error("not used here"));
  const team: TeamPort = {
    team: () => Promise.resolve({ ok: true, value: teamAs(role) }),
    invite: (...args) => {
      sent.push(args);
      return never();
    },
    resendInvitation: never,
    revokeInvitation: never,
    changeRole: never,
    removeMember: never,
    leave: never,
    offerOwnership: never,
    respondToOwnershipOffer: never,
    decideJoinRequest: never,
    acceptInvitation: never,
    acceptInvitationById: never,
    declineInvitation: never,
    requestToJoin: never,
  };
  return { team };
}

const invite = () => {
  const found = APP_ACTIONS.find((a) => a.name === "team.invite");
  if (found?.tool === undefined) throw new Error("team.invite");
  return { action: found, tool: found.tool };
};

describe("the team-invitation guide (live 2026-12-05)", () => {
  it("is the site map's Team page, the domain's rule and the screen's own labels", () => {
    expect(TEAM_INVITATION_GUIDE).toMatchObject({
      version: 1,
      route: "/settings/team",
      pageTitle: "Team",
      place: "Settings → Team",
      settingsSection: "team",
      tool: "invite_colleague",
    });
    expect(TEAM_INVITATION_GUIDE.inviters).toEqual(
      (["OWNER", "ADMIN", "MEMBER"] as const).filter(
        (role) => abilitiesOf(role).invite,
      ),
    );
    expect(invitersWords()).toBe("owners and admins");
    expect(mayInvite("MEMBER")).toBe(false);
    expect(mayInvite(null)).toBe(false);
    expect(invite().tool.name).toBe(TEAM_INVITATION_GUIDE.tool);
    // The screen says what the guide says.
    const screen = readFileSync(
      join(
        import.meta.dirname,
        "../../../apps/web/src/features/team/team-page.tsx",
      ),
      "utf8",
    );
    const { labels } = TEAM_INVITATION_GUIDE;
    for (const label of [
      labels.card,
      labels.email,
      labels.role,
      labels.send,
      ...labels.roles,
    ]) {
      expect(screen, label).toContain(`t("${label}")`);
    }
  });

  it("an admin's invitation for ada@… is prepared as a card bound to their organisation; nothing is sent", async () => {
    const { action, tool } = invite();
    const ports = portsAs("ADMIN");
    const canonical = await tool.toCanonical(
      tool.input.parse({
        emails: ["ada@fictional.capitalq.local"],
        role: "MEMBER",
      }),
      context,
      ports,
    );
    expect(canonical).toEqual({
      organisationId: ORG,
      input: { emails: ["ada@fictional.capitalq.local"], role: "MEMBER" },
    });
    expect(await tool.refuse?.(canonical, ports, context)).toBeNull();
    expect((await action.authorize(ports, context, canonical)).ok).toBe(true);
    expect(action.card(canonical).summary).toBe(
      "Invite ada@fictional.capitalq.local to your team as a Member",
    );
    expect(sent).toHaveLength(0);
  });

  it("a member is told who can invite, and no card is prepared", async () => {
    const { tool } = invite();
    const ports = portsAs("MEMBER");
    const refused = await tool.refuse?.(
      {
        organisationId: ORG,
        input: { emails: ["ada@fictional.capitalq.local"], role: "MEMBER" },
      },
      ports,
      context,
    );
    expect(refused).toBe(
      "Only owners and admins of Savanna Partners can invite people. Ask Daniel or Nia to invite them from Settings → Team.",
    );
    expect(sent).toHaveLength(0);
  });
});
