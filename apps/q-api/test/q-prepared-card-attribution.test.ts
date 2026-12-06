import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createInstructionAsk } from "../src/composition/instructions/ask.js";

/**
 * A8 (acceptance matrix, 14 Nov): approval-card messages Q prepared were
 * shown as "You: ...". A run Q opens itself to put up a card records its
 * line as Q's (create-run `openedBy: "Q"`); the person's approval is
 * theirs, recorded on the card's decision, never as words they typed.
 */

const COMPOSITION = join(import.meta.dirname, "..", "src", "composition");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith(".ts")
        ? [join(dir, entry.name)]
        : [],
  );
}

describe("a card Q prepared is Q's line", () => {
  it("every background card proposer opens its run as Q", () => {
    const proposers = sources(COMPOSITION).filter((file) => {
      const text = readFileSync(file, "utf8");
      return (
        text.includes("createRun(") &&
        text.includes('capability: "PREPARE_ACTION"')
      );
    });
    expect(proposers.length).toBeGreaterThanOrEqual(5);
    const missing = proposers.filter(
      (file) => !readFileSync(file, "utf8").includes('openedBy: "Q"'),
    );
    expect(missing).toEqual([]);
  });

  it("a standing instruction's card is opened by Q, not typed by the person", async () => {
    const commands: unknown[] = [];
    const ask = createInstructionAsk({
      runtime: {
        createRun: (command: unknown) => {
          commands.push(command);
          return Promise.resolve({
            created: false,
            run: {
              id: "11111111-1111-4111-8111-111111111111",
              tenantId: "33333333-3333-4333-8333-333333333333",
              actorUserId: "44444444-4444-4444-8444-444444444444",
            },
            conversation: { id: "22222222-2222-4222-8222-222222222222" },
          });
        },
      } as never,
      orchestration: {
        begin: () => Promise.resolve({ kind: "ADVANCED" } as never),
        advanceThrough: () => Promise.resolve({ kind: "ADVANCED" } as never),
        complete: () => Promise.resolve({ kind: "ADVANCED" } as never),
        fail: () => Promise.resolve({ kind: "ADVANCED" } as never),
      },
      actions: {
        propose: () => Promise.resolve({ action: { id: "action-1" } } as never),
      },
      store: {
        own: () =>
          Promise.resolve({
            id: "i-1",
            goal_text: "Express interest in companies that fit",
            conversation_id: "22222222-2222-4222-8222-222222222222",
          } as never),
        setConversation: () => Promise.resolve(),
      },
    });
    await ask({} as never, {
      instructionId: "i-1",
      actionType: "app.chat.message.send",
      payload: {},
      words: "Introduce Maji Loop",
      key: "k-1",
    });
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({ openedBy: "Q" });
  });
});
