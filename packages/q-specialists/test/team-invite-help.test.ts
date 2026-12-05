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
import { teamInviteAskOf } from "../src/team-invite-help.js";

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

function seam(said: string, role: "OWNER" | "ADMIN" | "MEMBER" | null) {
  const turns: QTurnReader = {
    read: () =>
      Promise.resolve({
        kind: "QUESTION_TO_Q",
        confidence: "HIGH",
        transcript: "CLEAR",
        question: { kind: "ABOUT_CAPITAL_Q", text: said },
        aboutNamedOther: false,
      } as never),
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

describe("inviting a colleague (live 2026-12-05)", () => {
  it("reads a how-to, an invitation with an address, and leaves other invitations alone", () => {
    for (const said of [
      "how do I invite a colleague to Capital Q?",
      "How can I add my co-founder?",
      "where do I invite people to my team",
      "Can I bring on a teammate?",
    ]) {
      expect(teamInviteAskOf(said), said).toEqual({ kind: "HOW_TO" });
    }
    expect(
      teamInviteAskOf("invite ada@fictional.capitalq.local as an analyst"),
    ).toEqual({
      kind: "INVITE",
      emails: ["ada@fictional.capitalq.local"],
      role: "MEMBER",
    });
    expect(
      teamInviteAskOf("Invite ada@fictional.capitalq.local as an admin"),
    ).toMatchObject({ role: "ADMIN" });
    for (const said of [
      "invite Ledgerline to apply through my gate",
      "invite them to a call next week",
      "add ada@fictional.capitalq.local to the data room",
      "how is Watchly's team?",
      "show me investors I could invite",
    ]) {
      expect(teamInviteAskOf(said), said).toBeNull();
    }
  });

  it("the how-to gets the grounded steps and Settings → Team offered, never a claim of inability", async () => {
    const run = seam("how do I invite a colleague to Capital Q?", "ADMIN");
    const outcome = await run.answer.answer(request());
    expect(outcome.kind).toBe("ANSWERED");
    expect(run.delegated).toHaveLength(0);
    expect(run.ran).toHaveLength(0);
    const [answer] = run.stored;
    expect(answer?.content).toMatch(/Settings → Team/u);
    expect(answer?.content).toMatch(/Invite a colleague/u);
    expect(answer?.content).toMatch(/Send invitation/u);
    expect(answer?.content).toMatch(/Member or Admin/u);
    expect(answer?.content).toMatch(
      /prepare the invitation here for you to approve/u,
    );
    expect(answer?.content).not.toMatch(/can't|cannot|sent to|invited /iu);
    expect(answer?.blocks).toEqual([TEAM_OFFER]);
  });

  it("an admin's 'invite ada@… as an analyst' is prepared through invite_colleague for approval; nothing is sent", async () => {
    const run = seam(
      "invite ada@fictional.capitalq.local as an analyst",
      "ADMIN",
    );
    const outcome = await run.answer.answer(request());
    expect(outcome.kind).toBe("ANSWERED");
    expect(run.ran).toEqual([
      {
        tool: "invite_colleague",
        arguments: { emails: ["ada@fictional.capitalq.local"], role: "MEMBER" },
      },
    ]);
    expect(run.delegated).toHaveLength(0);
    for (const stored of run.stored) {
      expect(stored.content).not.toMatch(/\bsent\b|invited ada/iu);
    }
  });

  it("a member gets the steps and who can invite, and no card", async () => {
    for (const said of [
      "how do I invite a colleague to Capital Q?",
      "invite ada@fictional.capitalq.local as an analyst",
    ]) {
      const run = seam(said, "MEMBER");
      await run.answer.answer(request());
      expect(run.ran, said).toHaveLength(0);
      expect(run.delegated, said).toHaveLength(0);
      const [answer] = run.stored;
      expect(answer?.content).toMatch(/Only owners and admins can invite/u);
      expect(answer?.content).toMatch(/you're a Member/u);
      expect(answer?.content).toMatch(/Settings → Team/u);
      expect(answer?.blocks).toEqual([TEAM_OFFER]);
    }
  });
});
