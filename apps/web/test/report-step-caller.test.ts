import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createProblemDetails,
  qWorkLaneReportStepsPath,
  type KnownErrorCode,
} from "@capital-q/contracts";

/**
 * Mobile (2026-12-04): the report's "send this step" is a thin caller of
 * the API's app action `q.work.report.step`. One POST under the person's
 * own token, with the step, the words exactly as approved, and the key the
 * browser made once for them; the relationship is never sent.
 */

const DELEGATION = "f0000000-0000-4000-8000-000000000001";
const LANE = "f0000000-0000-4000-8000-000000000002";
const KEY = "11111111-2222-4333-8444-555555555555";
const calls: {
  url: string;
  method: string;
  auth: string | null;
  key: string | null;
  body: unknown;
}[] = [];
let answer: () => Response = () => Response.json({ sent: true, stopped: true });
let signedIn = true;

vi.mock("@/features/q/context", () => ({
  qApiSession: vi.fn(() => Promise.resolve(null)),
  apiSession: vi.fn(() =>
    Promise.resolve(
      signedIn
        ? {
            baseUrl: "https://api.example.test",
            accessToken: "tok",
            fetch: (input: RequestInfo | URL, init?: RequestInit) => {
              const headers = new Headers(init?.headers);
              calls.push({
                url:
                  typeof input === "string"
                    ? input
                    : input instanceof URL
                      ? input.href
                      : input.url,
                method: init?.method ?? "GET",
                auth: headers.get("authorization"),
                key: headers.get("idempotency-key"),
                body:
                  typeof init?.body === "string"
                    ? (JSON.parse(init.body) as unknown)
                    : null,
              });
              return Promise.resolve(answer());
            },
          }
        : null,
    ),
  ),
}));

const { sendReportStepAction } = await import("@/features/work/report-actions");

const input = (over: Record<string, unknown> = {}) => ({
  delegationId: DELEGATION,
  laneId: LANE,
  step: "PASS",
  body: "Hi, it isn’t the right fit for us at this stage.",
  key: KEY,
  ...over,
});

const problem = (code: KnownErrorCode, detail: string) => () => {
  const body = createProblemDetails({ code, requestId: "req-1", detail });
  return new Response(JSON.stringify(body), {
    status: body.status,
    headers: { "content-type": "application/problem+json" },
  });
};

describe("sendReportStepAction calls the API's report-step action", () => {
  beforeEach(() => {
    calls.length = 0;
    signedIn = true;
    answer = () => Response.json({ sent: true, stopped: true });
  });

  it("posts the step and the words under the person's token and key", async () => {
    const result = await sendReportStepAction(input());
    expect(result).toEqual({ ok: true, stopped: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe(
      `https://api.example.test${qWorkLaneReportStepsPath(DELEGATION, LANE)}`,
    );
    expect(calls[0]?.auth).toBe("Bearer tok");
    // The same key the chat send used before: a retry is the same message.
    expect(calls[0]?.key).toBe(`web:report:${KEY}`);
    expect(calls[0]?.body).toEqual({
      step: "PASS",
      body: "Hi, it isn’t the right fit for us at this stage.",
    });
  });

  it("keeps the browser's checks before anything is sent", async () => {
    expect(await sendReportStepAction(input({ body: " " }))).toEqual({
      ok: false,
      message: "Write the message before sending it.",
    });
    expect(await sendReportStepAction(input({ key: "bad key" }))).toEqual({
      ok: false,
      message: "Write the message before sending it.",
    });
    signedIn = false;
    expect(await sendReportStepAction(input())).toEqual({
      ok: false,
      message: "Your session ended. Sign in again.",
    });
    expect(calls).toEqual([]);
  });

  it("says the API's own words for a blocked step, and the old words otherwise", async () => {
    answer = problem(
      "RESOURCE_CONFLICT",
      "This report has no open questions to send.",
    );
    expect(await sendReportStepAction(input({ step: "QUESTIONS" }))).toEqual({
      ok: false,
      message: "This report has no open questions to send.",
    });
    answer = problem("RESOURCE_NOT_FOUND", "Not found.");
    expect(await sendReportStepAction(input())).toEqual({
      ok: false,
      message: "This report isn't available any more.",
    });
    answer = problem("PROVIDER_UNAVAILABLE", "down");
    expect(await sendReportStepAction(input())).toEqual({
      ok: false,
      message: "That didn't send. Nothing went out; try again.",
    });
  });
});
