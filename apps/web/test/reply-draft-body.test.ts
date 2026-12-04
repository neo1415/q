import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Owner report (9 Nov, conversation with Zino Aviation): "Draft a reply"
 * filled the composer with Q's whole turn -- 'Message Zino Aviation: "Hi,
 * …". Ready to send: approve on the card, or tell me what to change.' --
 * or never finished, because Q prepared the message for approval and the
 * run waited on it. The draft is only the message body.
 *
 * Mobile: the body is read by the Q API (GET /v1/q/runs/:runId/reply-draft,
 * q-core replyDraftOf, whose own test holds the extraction rules). The web
 * is a thin caller: it reads the draft and, when the read names the
 * approval holding Q's prepared copy, declines it explicitly.
 */
const RUN = "0198f8b2-9c1a-7a3e-8f2b-1c2d3e4f5a6b";
const APPROVAL = "123e4567-e89b-12d3-a456-426614174001";
const CONVERSATION = "123e4567-e89b-12d3-a456-426614174002";
const BODY = "Hi, apologies for the slow reply.\n\nBest, Amara";

const readDraft = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const reject = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock("@/features/q/actions", () => ({
  askQAction: vi.fn(),
  readQRunReplyDraftAction: (...args: unknown[]) => readDraft(...args),
  rejectQApprovalAction: (...args: unknown[]) => reject(...args),
}));

const { readReplyDraftAction } =
  await import("../src/features/chat/reply-draft-actions");

function draft(
  state: "WORKING" | "READY" | "FAILED",
  text: string | null = null,
  approvalId: string | null = null,
) {
  return {
    ok: true,
    value: { state, text, approvalId, conversationId: CONVERSATION },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  reject.mockResolvedValue({ ok: true, value: null });
});

describe("Draft a reply reads only the message body", () => {
  it("takes the body Q prepared for approval, and declines Q's copy", async () => {
    readDraft.mockResolvedValue(draft("READY", BODY, APPROVAL));
    const result = await readReplyDraftAction(RUN);
    expect(readDraft).toHaveBeenCalledWith(RUN);
    expect(result).toEqual({ ok: true, value: { done: true, text: BODY } });
    // The person sends from the composer; no card waits to send the old words.
    expect(reject).toHaveBeenCalledWith(APPROVAL);
  });

  it("keeps the draft when declining Q's copy fails", async () => {
    readDraft.mockResolvedValue(draft("READY", BODY, APPROVAL));
    reject.mockResolvedValue({ ok: false, message: "no" });
    const result = await readReplyDraftAction(RUN);
    expect(result).toEqual({ ok: true, value: { done: true, text: BODY } });
  });

  it("keeps a plain answer as it is", async () => {
    readDraft.mockResolvedValue(draft("READY", BODY));
    const result = await readReplyDraftAction(RUN);
    expect(result).toEqual({ ok: true, value: { done: true, text: BODY } });
    expect(reject).not.toHaveBeenCalled();
  });

  it("is still writing while the run works", async () => {
    readDraft.mockResolvedValue(draft("WORKING"));
    const result = await readReplyDraftAction(RUN);
    expect(result).toEqual({ ok: true, value: { done: false, text: null } });
    expect(reject).not.toHaveBeenCalled();
  });

  it("a failed run has no draft", async () => {
    readDraft.mockResolvedValue(draft("FAILED"));
    const result = await readReplyDraftAction(RUN);
    expect(result).toEqual({
      ok: false,
      message: "Q couldn't draft a reply just now.",
    });
    expect(reject).not.toHaveBeenCalled();
  });

  it("passes the read's own failure through", async () => {
    readDraft.mockResolvedValue({ ok: false, message: "Sign in again." });
    const result = await readReplyDraftAction(RUN);
    expect(result).toEqual({ ok: false, message: "Sign in again." });
  });
});
