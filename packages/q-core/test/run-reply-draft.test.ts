import { describe, expect, it, vi } from "vitest";

import {
  QApprovalViewSchema,
  QRunSummarySchema,
  type QPendingApprovalList,
} from "@capital-q/contracts";

import { replyDraftOf, type ReplyDraftReads } from "../src/arrival/public.js";

/**
 * "Draft a reply" (owner report 9 Nov, conversation with Zino Aviation),
 * moved from the web to q-core for a phone. The draft is only the message
 * body; when Q prepared it for approval the approval is named, never
 * decided here.
 */

const RUN = "f0000000-0000-4000-8000-000000000001";
const APPROVAL = "f1000000-0000-4000-8000-000000000001";
const CONVERSATION = "f2000000-0000-4000-8000-000000000001";
const NOW = "2026-12-04T09:00:00.000Z";
const BODY = "Hi, apologies for the slow reply.\n\nBest, Amara";

const summary = (status: string, text?: string) =>
  QRunSummarySchema.parse({
    runId: RUN,
    conversationId: CONVERSATION,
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

function reads(
  preview: string | null,
  actionType = "chat.message.send",
): ReplyDraftReads & { approval: ReturnType<typeof vi.fn> } {
  const items =
    preview === null
      ? []
      : [
          {
            approvalId: APPROVAL,
            runId: RUN,
            conversationId: null,
            summary: "Send a note",
            requestedAt: NOW,
            expiresAt: "2026-12-05T09:00:00.000Z",
            named: null,
          },
        ];
  const approval = vi.fn((id: string) =>
    Promise.resolve(
      id === APPROVAL && preview !== null
        ? QApprovalViewSchema.parse({
            contractVersion: 1,
            approvalId: APPROVAL,
            runId: RUN,
            status: "PENDING",
            requestedAt: NOW,
            expiresAt: "2026-12-05T09:00:00.000Z",
            canDecide: true,
            action: {
              actionId: "f4000000-0000-4000-8000-000000000001",
              actionType,
              actionVersion: 1,
              actionClass: "CONFIRM_REQUIRED",
              actionStatus: "AWAITING_APPROVAL",
              targets: [{ kind: "COMPANY", companyId: CONVERSATION }],
              summary: "Send a note",
              preview,
            },
          })
        : null,
    ),
  );
  return {
    pending: () =>
      Promise.resolve({ contractVersion: 1, items } as QPendingApprovalList),
    approval,
  };
}

const ready = (text: string | null, approvalId: string | null = null) => ({
  state: "READY",
  text,
  approvalId,
  conversationId: CONVERSATION,
});

describe("replyDraftOf reads only the message body", () => {
  it("takes the body Q prepared for approval, and names that approval", async () => {
    await expect(
      replyDraftOf(summary("AWAITING_APPROVAL"), reads(BODY)),
    ).resolves.toEqual(ready(BODY, APPROVAL));
  });

  it("drops the note that a document is shared from the body", async () => {
    await expect(
      replyDraftOf(
        summary("AWAITING_APPROVAL"),
        reads(`${BODY}\n\n(shares one of your documents)`),
      ),
    ).resolves.toEqual(ready(BODY, APPROVAL));
  });

  it("unwraps Q's 'Ready to send' turn to the quoted message", async () => {
    await expect(
      replyDraftOf(
        summary(
          "COMPLETED",
          `Message Zino Aviation: "${BODY}". Ready to send: approve on the card, or tell me what to change.`,
        ),
        reads(null),
      ),
    ).resolves.toEqual(ready(BODY));
  });

  it("keeps a plain answer as it is", async () => {
    await expect(
      replyDraftOf(summary("COMPLETED", BODY), reads(null)),
    ).resolves.toEqual(ready(BODY));
  });

  it("is still writing while the run works, without reading approvals", async () => {
    const r = reads(BODY);
    await expect(replyDraftOf(summary("SYNTHESIS"), r)).resolves.toEqual({
      state: "WORKING",
      text: null,
      approvalId: null,
      conversationId: CONVERSATION,
    });
    expect(r.approval).not.toHaveBeenCalled();
  });

  it("waiting on another kind of approval has no draft and names none", async () => {
    await expect(
      replyDraftOf(
        summary("AWAITING_APPROVAL"),
        reads(BODY, "meeting.schedule"),
      ),
    ).resolves.toEqual(ready(null));
  });

  it("a failed run is FAILED", async () => {
    await expect(
      replyDraftOf(summary("FAILED"), reads(null)),
    ).resolves.toMatchObject({ state: "FAILED", text: null, approvalId: null });
  });
});
