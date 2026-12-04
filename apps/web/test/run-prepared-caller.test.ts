import { beforeEach, describe, expect, it, vi } from "vitest";

import { qRunPreparedPath } from "@capital-q/contracts";

const RUN = "f0000000-0000-4000-8000-000000000003";
const calls: { url: string; auth: string | null }[] = [];
let answer: () => Response = () => Response.json({ state: "WORKING" });

vi.mock("@/features/q/context", () => ({
  apiSession: vi.fn(() => Promise.resolve(null)),
  qApiSession: vi.fn(() =>
    Promise.resolve({
      baseUrl: "https://q.example.test",
      accessToken: "tok",
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({
          url:
            typeof input === "string"
              ? input
              : input instanceof URL
                ? input.href
                : input.url,
          auth: new Headers(init?.headers).get("authorization"),
        });
        return Promise.resolve(answer());
      },
    }),
  ),
}));

const { preparedAction } = await import("@/features/work/work-page-actions");

/**
 * Mobile phase 3: Work's "prepared" read is a thin caller of the Q API's
 * `GET /v1/q/runs/:runId/prepared`. It asks once, under the person's own
 * token, and keeps only the page's own words for a silent answer.
 */
describe("preparedAction calls the Q API's prepared read", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("asks one path under the person's token and passes the state on", async () => {
    answer = () =>
      Response.json({ state: "APPROVAL", approvalId: RUN.replace("f0", "f1") });
    const result = await preparedAction(RUN);
    expect(result).toEqual({
      ok: true,
      value: { state: "APPROVAL", approvalId: RUN.replace("f0", "f1") },
    });
    expect(calls).toEqual([
      {
        url: `https://q.example.test${qRunPreparedPath(RUN)}`,
        auth: "Bearer tok",
      },
    ]);
  });

  it("an answer without words keeps the page's own line", async () => {
    answer = () =>
      Response.json({ state: "ANSWER", text: null, conversationId: null });
    expect(await preparedAction(RUN)).toEqual({
      ok: true,
      value: {
        state: "ANSWER",
        text: "Q answered on the Q page.",
        conversationId: null,
      },
    });
  });

  it("a malformed id asks nothing", async () => {
    const result = await preparedAction("not-a-run");
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it("the run route's refusal is the page's failure, in its words", async () => {
    answer = () =>
      Response.json(
        {
          type: "about:blank",
          title: "Not found",
          status: 404,
          code: "RESOURCE_NOT_FOUND",
          requestId: "r",
          detail: "That run isn't available.",
        },
        {
          status: 404,
          headers: { "content-type": "application/problem+json" },
        },
      );
    expect(await preparedAction(RUN)).toEqual({
      ok: false,
      message: "That run isn't available.",
    });
  });
});
