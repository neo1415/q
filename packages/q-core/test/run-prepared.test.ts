import { describe, expect, it } from "vitest";

import {
  QRunSummarySchema,
  type QPendingApprovalList,
} from "@capital-q/contracts";

import { preparedOf } from "../src/arrival/public.js";

/** Mobile phase 3: a prepared run's outcome is one rule (q-core). */

const RUN = "f0000000-0000-4000-8000-000000000001";
const APPROVAL = "f1000000-0000-4000-8000-000000000001";
const NOW = "2026-12-04T09:00:00.000Z";

const summary = (status: string, text?: string) =>
  QRunSummarySchema.parse({
    runId: RUN,
    capability: "ANSWER",
    status,
    visibleStage: null,
    subjects: [],
    messages:
      text === undefined
        ? []
        : [
            {
              messageId: "f3000000-0000-4000-8000-000000000001",
              runId: RUN,
              role: "Q",
              text,
              createdAt: NOW,
            },
          ],
    createdAt: NOW,
  });

const queue = (runId: string | null) => (): Promise<QPendingApprovalList> =>
  Promise.resolve({
    contractVersion: 1,
    items:
      runId === null
        ? []
        : [
            {
              approvalId: APPROVAL,
              runId,
              conversationId: null,
              summary: "Send a note",
              requestedAt: NOW,
              expiresAt: "2026-12-05T09:00:00.000Z",
              named: null,
            },
          ],
  } as QPendingApprovalList);

describe("preparedOf", () => {
  it("still working does not read the approval queue", async () => {
    let read = false;
    const result = await preparedOf(summary("SYNTHESIS"), () => {
      read = true;
      return queue(null)();
    });
    expect(result).toEqual({ state: "WORKING" });
    expect(read).toBe(false);
  });

  it("an action of this run waiting in the queue is APPROVAL", async () => {
    await expect(
      preparedOf(summary("AWAITING_APPROVAL"), queue(RUN)),
    ).resolves.toEqual({ state: "APPROVAL", approvalId: APPROVAL });
  });

  it("another run's approval is not this one's", async () => {
    await expect(
      preparedOf(
        summary("COMPLETED", "Done."),
        queue("f0000000-0000-4000-8000-000000000009"),
      ),
    ).resolves.toEqual({
      state: "ANSWER",
      text: "Done.",
      conversationId: null,
    });
  });

  it("failed or expired is FAILED; Q's words are cut to 600", async () => {
    await expect(preparedOf(summary("EXPIRED"), queue(null))).resolves.toEqual({
      state: "FAILED",
    });
    const long = await preparedOf(
      summary("AWAITING_INPUT", "x".repeat(900)),
      queue(null),
    );
    expect(long.state === "ANSWER" ? long.text?.length : -1).toBe(600);
  });
});
