import { describe, expect, it, vi } from "vitest";

import { Q_ARRIVAL_BRIEFING_PATH } from "@capital-q/contracts";

vi.mock("@/features/q/context", () => ({
  qApiSession: vi.fn(() => Promise.resolve(null)),
}));
vi.mock("@/features/i18n/server", () => ({
  serverUiLanguage: vi.fn(() => Promise.resolve("en")),
}));

const { readArrivalBriefingWith } =
  await import("@/features/briefing/arrival-briefing-server");

/**
 * Mobile phase 2: the web's arrival read is a thin caller of the Q API's
 * `POST /v1/q/arrival/briefing`. It passes on only what the browser
 * remembers, under the person's own token, and returns the Q API's answer
 * as it is (the shape the arrival UI reads); a failure is null.
 */

const BRIEFING = {
  firstName: "Abena",
  timeZone: "Africa/Accra",
  activity: { sent: { n: 1, names: ["Halyard"] } },
  hoursAway: 5,
  cards: [
    {
      key: "a0000000-0000-4000-8000-000000000001",
      kind: "APPROVAL",
      approvalId: "a0000000-0000-4000-8000-000000000001",
      draftId: null,
      relationshipId: "b0000000-0000-4000-8000-000000000001",
      counterpart: "Halyard Security",
      named: null,
      title: "Reply ready to send",
      summary: "Send a message",
      message: "Hi Daniel, 20 minutes this week works well.",
      theySaid: "Could we talk this week?",
      reason: null,
      canDecide: true,
      at: "2026-12-04T08:00:00.000Z",
    },
  ],
  waiting: ["Halyard is waiting"],
  attention: null,
  attentionLinks: {},
  jobsDone: { n: 0, names: [] },
};

function session(respond: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit | undefined }[] = [];
  return {
    calls,
    session: {
      baseUrl: "https://q.example.test",
      accessToken: "tok",
      fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        calls.push({ url, init });
        return Promise.resolve(respond(url, init));
      }) as typeof fetch,
    },
  };
}

/** The JSON the caller sent (api-client sends a string body). */
function bodyOf(init: RequestInit | undefined): string {
  return typeof init?.body === "string" ? init.body : "";
}

describe("the web's arrival read", () => {
  it("asks the Q API with the person's token and what the browser remembers", async () => {
    const { calls, session: s } = session(() => Response.json(BRIEFING));
    const data = await readArrivalBriefingWith(
      s,
      "2026-12-04T04:00:00.000Z",
      { seenMatches: null, dismissedHeld: ["d1"] },
      "fr",
    );
    expect(data).toEqual(BRIEFING);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      `https://q.example.test${Q_ARRIVAL_BRIEFING_PATH}`,
    );
    expect(calls[0]?.init?.method).toBe("POST");
    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get("authorization")).toBe("Bearer tok");
    expect(JSON.parse(bodyOf(calls[0]?.init))).toEqual({
      since: "2026-12-04T04:00:00.000Z",
      browser: { seenMatches: null, dismissedHeld: ["d1"] },
      language: "fr",
    });
  });

  it("is null when the Q API fails, answers off-contract, or is not there yet", async () => {
    for (const reply of [
      () => new Response("down", { status: 503 }),
      () => Response.json({ ...BRIEFING, cards: "nope" }),
      () =>
        Response.json(
          { type: "about:blank", title: "Not Found", status: 404 },
          { status: 404 },
        ),
    ]) {
      const { session: s } = session(reply);
      expect(
        await readArrivalBriefingWith(s, null, undefined, null),
      ).toBeNull();
    }
  });

  it("asks nothing for input it does not accept, or without a session", async () => {
    const { calls, session: s } = session(() => Response.json(BRIEFING));
    expect(
      await readArrivalBriefingWith(s, "yesterday", undefined, null),
    ).toBeNull();
    expect(
      await readArrivalBriefingWith(s, null, { tenantId: "x" }, null),
    ).toBeNull();
    expect(
      await readArrivalBriefingWith(null, null, undefined, null),
    ).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("leaves out a language tag the contract does not take", async () => {
    const { calls, session: s } = session(() => Response.json(BRIEFING));
    await readArrivalBriefingWith(s, null, undefined, "not a tag!");
    expect(JSON.parse(bodyOf(calls[0]?.init))).toEqual({ since: null });
  });
});
