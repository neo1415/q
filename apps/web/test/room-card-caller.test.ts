import { beforeEach, describe, expect, it, vi } from "vitest";

import { qRoomCardPath } from "@capital-q/contracts";

const COMPANY = "c1000000-0000-4000-8000-000000000001";
const calls: { url: string; auth: string | null }[] = [];
let answer: () => Response = () => Response.json({});
let signedIn = true;

vi.mock("@/features/q/context", () => ({
  apiSession: vi.fn(() => Promise.resolve(null)),
  qApiSession: vi.fn(() =>
    Promise.resolve(
      signedIn
        ? {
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
          }
        : null,
    ),
  ),
}));

const { loadRoomCardAction } =
  await import("../src/features/q/room/room-actions");

const view = (href: string | null) => ({
  heading: "Acme · Data room",
  lead: "2 documents you can see.",
  facts: [],
  items: [{ id: "d1", title: "Deck", meta: "Open to you" }],
  more: 0,
  href,
  open: "Open the data room",
});

/**
 * Mobile phase 3: the Q room card is a thin caller of the Q API's
 * `GET /v1/q/room/cards/:object/:id`. It asks once under the person's own
 * token, adds the record's own page, and says the same words as before
 * when the card is not theirs or cannot be read.
 */
describe("loadRoomCardAction calls the Q API's room card read", () => {
  beforeEach(() => {
    calls.length = 0;
    signedIn = true;
  });

  it("asks one path under the person's token and adds the record's page", async () => {
    answer = () => Response.json(view(null));
    const result = await loadRoomCardAction({
      kind: "SHOW_IN_Q_ROOM",
      object: "DATA_ROOM",
      id: COMPANY,
      title: "Acme",
    });
    expect(result).toEqual({
      ok: true,
      view: { ...view(null), href: `/company/${COMPANY}?tab=dataroom` },
    });
    expect(calls).toEqual([
      {
        url: `https://q.example.test${qRoomCardPath({ object: "DATA_ROOM", id: COMPANY, title: "Acme" })}`,
        auth: "Bearer tok",
      },
    ]);
  });

  it("keeps a card's own link (a GateQ draft) as the Q API gave it", async () => {
    answer = () => Response.json(view("/g/acme-gate"));
    const result = await loadRoomCardAction({
      kind: "SHOW_IN_Q_ROOM",
      object: "INVESTOR_LOOKS_FOR",
      id: COMPANY,
      title: "Firm",
    });
    expect(result.ok && result.view.href).toBe("/g/acme-gate");
  });

  it("a 404 or a failure is 'not available', as before", async () => {
    for (const status of [404, 503]) {
      answer = () =>
        Response.json(
          {
            type: "about:blank",
            title: "No",
            status,
            code:
              status === 404 ? "RESOURCE_NOT_FOUND" : "PROVIDER_UNAVAILABLE",
            requestId: "r",
          },
          {
            status,
            headers: { "content-type": "application/problem+json" },
          },
        );
      expect(
        await loadRoomCardAction({
          kind: "SHOW_IN_Q_ROOM",
          object: "COMPANY_PROFILE",
          id: COMPANY,
          title: "Acme",
        }),
      ).toEqual({ ok: false, message: "This isn't available to you here." });
    }
  });

  it("an invalid intent asks nothing; signed out asks them to sign in", async () => {
    expect(
      await loadRoomCardAction({
        kind: "SHOW_IN_Q_ROOM",
        object: "SOURCES",
        title: "x",
      }),
    ).toEqual({ ok: false, message: "This isn't available to you here." });
    expect(calls).toEqual([]);
    signedIn = false;
    expect(
      await loadRoomCardAction({
        kind: "SHOW_IN_Q_ROOM",
        object: "COMPANY_PROFILE",
        id: COMPANY,
        title: "Acme",
      }),
    ).toEqual({ ok: false, message: "Sign in again to see this." });
    expect(calls).toEqual([]);
  });
});
