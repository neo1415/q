import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import {
  INVITATION_PREVIEW_PATH,
  INVITATION_TOKEN_HEADER,
  InvitationPreviewWithOwnDtoSchema,
  type InvitationPreviewDto,
} from "@capital-q/contracts";
import { createLogger } from "@capital-q/observability";
import { AuthUserIdSchema, UserIdSchema } from "@capital-q/security";

import { registerProblemHandling } from "../src/http/problem-handler.js";
import { registerTeamRoutes } from "../src/http/team.js";

/**
 * Item 13 (mobile page loaders): the invitation preview carries the
 * invitation's id and expiry only for the signed-in person it was sent
 * to. Who that is comes from the service (the verified email); here the
 * service is stood in for, keeping the rule: PETER is the invitee.
 */

const TOKEN = "a".repeat(43);
const PETER = "00000000-0000-4000-8000-00000000d004";
const OUTSIDER = "00000000-0000-4000-8000-00000000d005";
const INVITATION = "00000000-0000-4000-8000-0000000000e1";
const EXPIRES = "2026-12-12T09:00:00.000Z";

const preview = (
  state: InvitationPreviewDto["state"] = "PENDING",
): InvitationPreviewDto => ({
  state,
  organisationName: "Northbound Capital",
  kind: "FIRM",
  role: "MEMBER",
  email: "peter@northbound.example",
  invitedByName: "Sara Kimani",
  memberCount: 2,
  memberInitials: ["SK", "DO"],
});

function server(
  options: {
    readonly caller?: string | null;
    readonly state?: InvitationPreviewDto["state"];
    readonly authThrows?: boolean;
  } = {},
) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const asked: string[] = [];
  const caller = options.caller === undefined ? PETER : options.caller;
  registerTeamRoutes(app, {
    authenticator: {
      authenticate: () =>
        options.authThrows === true
          ? Promise.reject(new Error("bad token"))
          : Promise.resolve(
              caller === null
                ? null
                : {
                    authUserId: AuthUserIdSchema.parse(
                      "a0000000-0000-4000-8000-000000000009",
                    ),
                  },
            ),
    },
    resolver: {
      resolveHumanContext: () =>
        Promise.resolve({ status: "CONTEXT_REQUIRED" }),
    },
    identities: {
      lookup: () =>
        Promise.resolve(
          caller === null
            ? null
            : { userId: UserIdSchema.parse(caller), displayName: null },
        ),
    },
    team: {
      team: () => Promise.reject(new Error("unused")),
      myOrganisations: () => Promise.reject(new Error("unused")),
      myInvitations: () => Promise.reject(new Error("unused")),
      previewInvitation: (token) =>
        Promise.resolve(
          token === TOKEN
            ? { ok: true as const, value: preview(options.state) }
            : {
                ok: false as const,
                code: "NOT_FOUND" as const,
                message: "This invitation link isn't valid.",
              },
        ),
      ownInvitationByToken: (userId, token) => {
        asked.push(userId);
        return Promise.resolve(
          userId === PETER && token === TOKEN
            ? { invitationId: INVITATION, expiresAt: EXPIRES }
            : null,
        );
      },
    },
  });
  return { app, asked };
}

const read = (
  app: ReturnType<typeof server>["app"],
  token = TOKEN,
  signedIn = true,
) =>
  app.inject({
    method: "GET",
    url: INVITATION_PREVIEW_PATH,
    headers: {
      [INVITATION_TOKEN_HEADER]: token,
      ...(signedIn ? { authorization: "Bearer own-token" } : {}),
    },
  });

describe("GET /v1/invitations/preview: the caller's own invitation (item 13)", () => {
  it("the invitee gets the id and expiry beside the preview", async () => {
    const { app } = server();
    const response = await read(app);
    expect(response.statusCode).toBe(200);
    const body = InvitationPreviewWithOwnDtoSchema.parse(response.json());
    expect(body).toEqual({
      ...preview(),
      invitationId: INVITATION,
      expiresAt: EXPIRES,
    });
  });

  it("another signed-in person holding the link gets no id", async () => {
    const { app, asked } = server({ caller: OUTSIDER });
    const response = await read(app);
    expect(response.statusCode).toBe(200);
    const body: unknown = response.json();
    expect(body).toEqual(preview());
    expect(JSON.stringify(body)).not.toContain(INVITATION);
    expect(asked).toEqual([OUTSIDER]);
  });

  it("signed out, or an unreadable bearer: the plain preview, nobody asked", async () => {
    for (const options of [{ caller: null }, { authThrows: true }]) {
      const { app, asked } = server(options);
      const response = await read(app, TOKEN, false);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(preview());
      expect(asked).toEqual([]);
    }
  });

  it("a link no longer pending carries no id, even for the invitee", async () => {
    const { app, asked } = server({ state: "EXPIRED" });
    const response = await read(app);
    expect(response.json()).toEqual(preview("EXPIRED"));
    expect(asked).toEqual([]);
  });

  it("an unknown or malformed token is the one 404", async () => {
    const { app } = server();
    expect((await read(app, "b".repeat(43))).statusCode).toBe(404);
    expect((await read(app, "short")).statusCode).toBe(404);
  });
});
