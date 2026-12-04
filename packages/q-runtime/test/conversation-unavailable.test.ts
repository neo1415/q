import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ActorContextSchema } from "@capital-q/security";

import { createCreateQRun } from "../src/application/create-run.js";
import type { QRuntimeDependencies } from "../src/application/dependencies.js";
import {
  QConversationArchivedError,
  QConversationNotFoundError,
  QRunCreationConflictError,
} from "../src/domain/errors.js";

/**
 * CQ-QX-005, owned by the runtime (mobile phase 1, 4 Dec 2026): a client
 * that asks for it gets a fresh conversation when the one it named is not
 * this person's to continue in their current context. Before, only the web
 * did this, after a 404; a mobile client would have had to copy it.
 */

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG = "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0";
const person = ActorContextSchema.parse({
  userId: "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1",
  tenantId: TENANT,
  organisationId: ORG,
  membershipId: "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2",
  actorType: "HUMAN",
});

const OWN = "c0000000-0000-4000-8000-000000000001";
const PERSONAL = "c0000000-0000-4000-8000-000000000002";
const ARCHIVED = "c0000000-0000-4000-8000-000000000003";
const SOMEONE_ELSES = "c0000000-0000-4000-8000-000000000004";

type Row = Record<string, unknown> & { id: string };

function harness() {
  const conversations = new Map<string, Row>([
    [
      OWN,
      {
        id: OWN,
        tenantId: TENANT,
        organisationId: ORG,
        archivedAt: null,
        subjects: [],
      },
    ],
    // The onboarding thread: this person's, opened before they had an
    // organisation, so not theirs to continue under the one they have now.
    [
      PERSONAL,
      {
        id: PERSONAL,
        tenantId: TENANT,
        organisationId: null,
        archivedAt: null,
        subjects: [],
      },
    ],
    [
      ARCHIVED,
      {
        id: ARCHIVED,
        tenantId: TENANT,
        organisationId: ORG,
        archivedAt: "2026-12-01T00:00:00.000Z",
        subjects: [],
      },
    ],
  ]);
  const runs = new Map<string, Row>();
  const messages: Row[] = [];
  const keys = new Map<string, { requestHash: string; runId: string }>();
  const ownershipReads: string[] = [];
  const create = createCreateQRun({
    sql: {} as never,
    transactions: {
      run: (work: (tx: unknown) => unknown) => work({ sql: {} }),
    },
    subjects: { supports: () => true, resolve: () => Promise.resolve(null) },
    repositories: {
      runCreationRequests: {
        lock: () => Promise.resolve(),
        find: (_tx: unknown, _user: string, hash: string) =>
          Promise.resolve(keys.get(hash) ?? null),
        record: (
          _tx: unknown,
          row: {
            idempotencyKeyHash: string;
            requestHash: string;
            runId: string;
          },
        ) => {
          keys.set(row.idempotencyKeyHash, row);
          return Promise.resolve();
        },
      },
      conversations: {
        findForOwner: (_x: unknown, _t: string, _u: string, id: string) =>
          Promise.resolve(conversations.get(id) ?? null),
        findOwnership: (_x: unknown, id: string) => {
          ownershipReads.push(id);
          return Promise.resolve(null);
        },
        insert: (_tx: unknown, input: object) => {
          const row = { id: randomUUID(), archivedAt: null, ...input };
          conversations.set(row.id, row);
          return Promise.resolve(row);
        },
        setSubjects: () => Promise.resolve(),
      },
      runs: {
        insert: (_tx: unknown, input: object) => {
          const row = { id: randomUUID(), status: "RECEIVED", ...input };
          runs.set(row.id, row);
          return Promise.resolve(row);
        },
        findForActor: (_x: unknown, _t: string, _u: string, id: string) =>
          Promise.resolve(runs.get(id) ?? null),
        allocateEventSequence: () => Promise.resolve(1),
      },
      messages: {
        insert: (_tx: unknown, input: Row) => {
          const row = { ...input, id: randomUUID() };
          messages.push(row);
          return Promise.resolve(row);
        },
        listForRun: (_x: unknown, _t: string, runId: string) =>
          Promise.resolve(messages.filter((m) => m["runId"] === runId)),
      },
      runEvents: {
        append: (_tx: unknown, input: unknown) => Promise.resolve(input),
      },
    },
  } as unknown as QRuntimeDependencies);
  return { create, conversations, runs, messages, ownershipReads };
}

const ask = (conversationId: string, extra: object = {}) => ({
  capability: "ANSWER" as const,
  message: { text: "who else invests in logistics?" },
  modality: "TEXT" as const,
  conversationId,
  ...extra,
});

const command = (input: object, idempotencyKey = randomUUID()) => ({
  actor: person,
  input: input as never,
  idempotencyKey,
  correlationId: "cor_test",
});

describe("a conversation that is not this person's to continue", () => {
  it("is not found when the client did not ask for a fresh one", async () => {
    const { create } = harness();
    await expect(create(command(ask(PERSONAL)))).rejects.toBeInstanceOf(
      QConversationNotFoundError,
    );
    await expect(
      create(command(ask(PERSONAL, { ifConversationUnavailable: "FAIL" }))),
    ).rejects.toBeInstanceOf(QConversationNotFoundError);
  });

  it("starts a fresh one in the person's current context with START_NEW", async () => {
    const { create, conversations } = harness();
    const result = await create(
      command(ask(PERSONAL, { ifConversationUnavailable: "START_NEW" })),
    );
    expect(result.created).toBe(true);
    expect(result.conversation.id).not.toBe(PERSONAL);
    expect(conversations.get(result.conversation.id)).toMatchObject({
      tenantId: TENANT,
      organisationId: ORG,
    });
    expect(result.run.conversationId).toBe(result.conversation.id);
    expect(result.message).toMatchObject({
      role: "USER",
      content: "who else invests in logistics?",
    });
  });

  it("treats someone else's conversation the same way and reads nothing of it", async () => {
    const { create, messages, ownershipReads } = harness();
    const result = await create(
      command(ask(SOMEONE_ELSES, { ifConversationUnavailable: "START_NEW" })),
    );
    expect(result.conversation.id).not.toBe(SOMEONE_ELSES);
    // The refusal check ran (and would be recorded) before the fallback.
    expect(ownershipReads).toEqual([SOMEONE_ELSES]);
    expect(messages.every((m) => m["conversationId"] !== SOMEONE_ELSES)).toBe(
      true,
    );
  });

  it("continues the person's own conversation as before", async () => {
    const { create } = harness();
    const result = await create(
      command(ask(OWN, { ifConversationUnavailable: "START_NEW" })),
    );
    expect(result.conversation.id).toBe(OWN);
  });

  it("keeps an archived conversation a refusal", async () => {
    const { create } = harness();
    await expect(
      create(
        command(ask(ARCHIVED, { ifConversationUnavailable: "START_NEW" })),
      ),
    ).rejects.toBeInstanceOf(QConversationArchivedError);
  });

  it("answers a replay with the same fallback run, not a second one", async () => {
    const { create, runs } = harness();
    const key = randomUUID();
    const input = ask(PERSONAL, { ifConversationUnavailable: "START_NEW" });
    const first = await create(command(input, key));
    const again = await create(command(input, key));
    expect(again.created).toBe(false);
    expect(again.run.id).toBe(first.run.id);
    expect(again.conversation.id).toBe(first.conversation.id);
    expect(runs.size).toBe(1);
  });

  it("still refuses a key reused for a different question", async () => {
    const { create } = harness();
    const key = randomUUID();
    await create(
      command(ask(PERSONAL, { ifConversationUnavailable: "START_NEW" }), key),
    );
    await expect(
      create(
        command(
          {
            ...ask(PERSONAL, { ifConversationUnavailable: "START_NEW" }),
            message: { text: "something else" },
          },
          key,
        ),
      ),
    ).rejects.toBeInstanceOf(QRunCreationConflictError);
  });
});
