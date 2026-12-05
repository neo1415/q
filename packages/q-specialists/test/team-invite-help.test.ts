import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { QTurnReader, QTurnSkimmer } from "@capital-q/model-gateway/q";
import type {
  QAnswerRequest,
  QConversationMessage,
  QRuntimeRepositories,
} from "@capital-q/q-runtime";
import { ActorContextSchema } from "@capital-q/security";

import type { TurnAppAction } from "../src/app-action-turn.js";
import { createSpecialistQAnswer } from "../src/answer.js";
import {
  teamInviteAskOfReading,
  teamInviteAskOfWords,
} from "../src/team-invite-help.js";

/**
 * Live 2026-12-05 (production 094fd8878, fictional investor Savanna, the
 * typed dock on a company page): "how do I invite a colleague to Capital
 * Q?" was answered "I can't invite a colleague from the tools available".
 * Now: the steps from the product's own fact with Settings → Team
 * offered; an owner's or admin's invitation with an address is prepared
 * through invite_colleague's own executor (a card, nothing sent); a
 * member gets the steps and who can invite, and no card. Fakes only: no
 * provider, no clock.
 */

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const CONVERSATION = randomUUID();
const AT = "2026-12-05T10:00:00.000Z";

const actor = ActorContextSchema.parse({
  userId: USER,
  tenantId: TENANT,
  organisationId: "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0",
  membershipId: "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2",
  actorType: "HUMAN",
});

function request(): QAnswerRequest {
  const runId = randomUUID();
  return {
    runId: runId as QAnswerRequest["runId"],
    tenantId: TENANT as QAnswerRequest["tenantId"],
    actorUserId: USER as QAnswerRequest["actorUserId"],
    actor,
    correlationId: "cor_test",
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    plan: {
      runId,
      scopes: [],
      denied: [],
    } as unknown as QAnswerRequest["plan"],
  };
}

function message(role: "USER" | "Q", content: string): QConversationMessage {
  return {
    id: randomUUID() as QConversationMessage["id"],
    tenantId: TENANT as QConversationMessage["tenantId"],
    conversationId: CONVERSATION as QConversationMessage["conversationId"],
    runId: randomUUID() as QConversationMessage["runId"],
    role,
    content,
    contentType: "TEXT",
    createdAt: AT,
  };
}

const PREPARED = { prepared: "proposal-1" };

type Help = {
  readonly topic: "TEAM_INVITE";
  readonly invitee: {
    readonly emails: readonly string[];
    readonly role: "MEMBER" | "ADMIN" | "OTHER" | null;
  } | null;
} | null;

/** A reading as v102 writes it; `unread`: the reader is down (null twice). */
function seam(
  said: string,
  role: "OWNER" | "ADMIN" | "MEMBER" | null,
  help: Help | "unread",
) {
  const turns: QTurnReader = {
    read: () =>
      Promise.resolve(
        help === "unread"
          ? null
          : ({
              kind: "QUESTION_TO_Q",
              confidence: "HIGH",
              transcript: "CLEAR",
              question: { kind: "ABOUT_CAPITAL_Q", text: said },
              aboutNamedOther: false,
              tool: null,
              productHelp: help,
            } as never),
      ),
  };
  const turnSkim: QTurnSkimmer = { skim: () => Promise.resolve(null) };
  const delegated: QAnswerRequest[] = [];
  const ran: TurnAppAction[] = [];
  const stored: { content: string; blocks: readonly unknown[] }[] = [];
  const answer = createSpecialistQAnswer({
    specialist: {
      id: "company-intelligence",
      version: "v1",
      supports: () => false,
      investigate: () => Promise.reject(new Error("not used")),
    },
    delegate: {
      warm: () => undefined,
      answer: (req) => {
        delegated.push(req);
        return Promise.resolve({
          kind: "ANSWERED",
          messageId: "m",
          modelPolicyVersion: "none",
          promptBundleVersion: "b",
        });
      },
    },
    repositories: {
      messages: {
        listRecentForConversationOfRun: () =>
          Promise.resolve([message("USER", said)]),
        mark: () => Promise.resolve(),
        insert: (_tx: unknown, input: Omit<QConversationMessage, "id">) => {
          stored.push({
            content: input.content,
            blocks: (input as { blocks?: readonly unknown[] }).blocks ?? [],
          });
          return Promise.resolve({ ...input, id: randomUUID(), createdAt: AT });
        },
      },
      runs: { allocateEventSequence: () => Promise.resolve(1) },
      runEvents: { append: () => Promise.resolve({}) },
      proposals: {
        get: () => Promise.resolve(null),
      },
    } as unknown as QRuntimeRepositories,
    sql: {} as never,
    transactions: { run: (work) => work({} as never) },
    turns,
    turnSkim,
    turnRereadDeadlineMs: 5,
    organisationRole: () => Promise.resolve(role),
    appActions: {
      tools: new Set(["invite_colleague"]),
      run: (_req, action) => {
        ran.push(action);
        return Promise.resolve(PREPARED);
      },
    },
  });
  return { answer, delegated, ran, stored };
}

const TEAM_OFFER = {
  kind: "NAVIGATION_OFFER",
  intent: { kind: "OPEN_SETTINGS", section: "team" },
  place: "Settings → Team",
  openLabel: "Open Team",
};

const howTo: Help = { topic: "TEAM_INVITE", invitee: null };
const ada = (
  role: "MEMBER" | "ADMIN" | "OTHER" | null,
  email = "ada@fictional.capitalq.local",
): Help => ({ topic: "TEAM_INVITE", invitee: { emails: [email], role } });

describe("inviting a colleague, by the v102 reading (live 2026-12-05)", () => {
  it.each([
    "how do I invite a colleague to Capital Q?",
    // Paraphrases with no word for inviting.
    "How do I get my co-founder access to our workspace?",
    "my partner should be able to see our deals here too, how?",
    // French and Spanish.
    "Comment est-ce que j'ajoute un collègue à mon équipe ?",
    "¿Cómo hago para que mi socia entre en nuestra cuenta?",
  ])("%s: the grounded steps with Settings → Team offered", async (said) => {
    const run = seam(said, "ADMIN", howTo);
    expect((await run.answer.answer(request())).kind).toBe("ANSWERED");
    expect(run.delegated).toHaveLength(0);
    expect(run.ran).toHaveLength(0);
    const [answer] = run.stored;
    expect(answer?.content).toMatch(/Settings → Team/u);
    expect(answer?.content).toMatch(/Invite a colleague/u);
    expect(answer?.content).toMatch(/Send invitation/u);
    expect(answer?.content).toMatch(
      /prepare the invitation here for you to approve/u,
    );
    expect(answer?.content).not.toMatch(/can't|cannot|\bsent to\b/iu);
    expect(answer?.blocks).toEqual([TEAM_OFFER]);
  });

  it.each([
    "invite them to a call next week",
    "invite ada@fictional.capitalq.local to the data room",
    "what does an admin role mean on a team?",
    // The words would match the fallback, but the reading says no.
    "how do I invite a colleague to Capital Q?",
  ])("%s: no TEAM_INVITE reading, so this lane stays out", async (said) => {
    const run = seam(said, "ADMIN", null);
    await run.answer.answer(request());
    expect(run.ran).toHaveLength(0);
    for (const stored of run.stored) {
      expect(stored.blocks).not.toContainEqual(TEAM_OFFER);
    }
  });

  it("an admin's 'invite ada@… as an analyst' is prepared as a Member, saying so; nothing is sent", async () => {
    const run = seam(
      "invite ada@fictional.capitalq.local as an analyst",
      "ADMIN",
      ada("OTHER"),
    );
    expect((await run.answer.answer(request())).kind).toBe("ANSWERED");
    expect(run.ran).toEqual([
      {
        tool: "invite_colleague",
        arguments: { emails: ["ada@fictional.capitalq.local"], role: "MEMBER" },
      },
    ]);
    expect(run.delegated).toHaveLength(0);
    expect(run.stored.map((m) => m.content)).toEqual([
      "Capital Q has two roles, Member and Admin, so I'll invite them as a Member.",
    ]);
  });

  it("an owner's invitation as an admin is prepared as Admin, with no role note", async () => {
    const run = seam(
      "Pouvez-vous inviter ada@fictional.capitalq.local comme administratrice ?",
      "OWNER",
      ada("ADMIN"),
    );
    await run.answer.answer(request());
    expect(run.ran).toEqual([
      {
        tool: "invite_colleague",
        arguments: { emails: ["ada@fictional.capitalq.local"], role: "ADMIN" },
      },
    ]);
    expect(run.stored).toHaveLength(0);
  });

  it("an address the reading gave that is not in their words is never acted on", async () => {
    const run = seam(
      "please invite my colleague Ada",
      "ADMIN",
      ada("MEMBER", "ada@invented.example"),
    );
    await run.answer.answer(request());
    expect(run.ran).toHaveLength(0);
    expect(run.stored[0]?.content).toMatch(/tell me their work email/u);
  });

  it("a member gets the steps and who can invite, and no card", async () => {
    for (const [said, help] of [
      ["how do I invite a colleague to Capital Q?", howTo],
      ["invite ada@fictional.capitalq.local as an analyst", ada("OTHER")],
    ] as const) {
      const run = seam(said, "MEMBER", help);
      await run.answer.answer(request());
      expect(run.ran, said).toHaveLength(0);
      expect(run.delegated, said).toHaveLength(0);
      const [answer] = run.stored;
      expect(answer?.content).toMatch(/Only owners and admins can invite/u);
      expect(answer?.content).toMatch(/you're a Member/u);
      expect(answer?.blocks).toEqual([TEAM_OFFER]);
    }
  });

  it("no reading at all (reader down twice): the narrow word fallback, after the reading ran", async () => {
    const steps = seam("how do I invite a colleague?", "ADMIN", "unread");
    await steps.answer.answer(request());
    expect(steps.stored[0]?.blocks).toEqual([TEAM_OFFER]);
    const card = seam(
      "invite ada@fictional.capitalq.local as an analyst",
      "ADMIN",
      "unread",
    );
    await card.answer.answer(request());
    expect(card.ran).toHaveLength(1);
    expect(card.stored[0]?.content).toMatch(/invite them as a Member/u);
    expect(teamInviteAskOfWords("invite them to a call next week")).toBeNull();
    expect(
      teamInviteAskOfWords("add ada@fictional.capitalq.local to the data room"),
    ).toBeNull();
  });

  it("the reading's ask: addresses only from their words, roles to Member or Admin", () => {
    expect(teamInviteAskOfReading(null, [])).toBeNull();
    expect(teamInviteAskOfReading(howTo, [])).toEqual({ kind: "HOW_TO" });
    expect(
      teamInviteAskOfReading(ada(null), ["add ada@fictional.capitalq.local"]),
    ).toEqual({
      kind: "INVITE",
      emails: ["ada@fictional.capitalq.local"],
      role: "MEMBER",
      roleNotOffered: false,
    });
  });
});
