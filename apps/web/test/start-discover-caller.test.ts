import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "f0000000-0000-4000-8000-000000000001";
const MANDATE = "a1000000-0000-4000-8000-000000000002";
const calls: {
  url: string;
  method: string;
  auth: string | null;
  key: string | null;
  body: string | null;
}[] = [];
let answer: () => Response = () =>
  Response.json({ outcome: "ACTIVATED", mandateId: MANDATE });
let kind: "INVESTOR" | "FOUNDER" = "INVESTOR";
let signedIn = true;

vi.mock("@/features/q/context", () => ({
  resolveOwnContext: vi.fn(() =>
    Promise.resolve(
      kind === "INVESTOR"
        ? { kind: "INVESTOR", investorOrganisationId: ORG }
        : { kind: "FOUNDER", companyId: ORG },
    ),
  ),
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
                body: typeof init?.body === "string" ? init.body : null,
              });
              return Promise.resolve(answer());
            },
          }
        : null,
    ),
  ),
}));

const { startDiscoverWithMandateSoFarAction } =
  await import("@/features/discover/feed/mandate-actions");

/**
 * Mobile (2026-12-04): "Show me companies now" is a thin caller of api's
 * app action `POST /v1/investors/:id/mandates/start-discover`. One call,
 * under the person's own token, with a fresh Idempotency-Key; the rule is
 * the investors package's, the words the page's own (unchanged).
 */
describe("startDiscoverWithMandateSoFarAction calls the start-discover action", () => {
  beforeEach(() => {
    calls.length = 0;
    kind = "INVESTOR";
    signedIn = true;
  });

  it("posts once for the server-resolved organisation, keyed", async () => {
    answer = () => Response.json({ outcome: "ACTIVATED", mandateId: MANDATE });
    expect(await startDiscoverWithMandateSoFarAction()).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: `https://api.example.test/v1/investors/${ORG}/mandates/start-discover`,
      method: "POST",
      auth: "Bearer tok",
      body: "{}",
    });
    expect(calls[0]?.key).toMatch(/^[0-9a-f-]{36}$/u);
  });

  it("an active mandate already is fine", async () => {
    answer = () =>
      Response.json({ outcome: "ALREADY_ACTIVE", mandateId: MANDATE });
    expect(await startDiscoverWithMandateSoFarAction()).toEqual({ ok: true });
  });

  it.each(["SEVERAL_DRAFTS", "NO_DRAFT"])(
    "%s: nothing changed; they choose in setup",
    async (outcome) => {
      answer = () => Response.json({ outcome, mandateId: null });
      expect(await startDiscoverWithMandateSoFarAction()).toEqual({
        ok: false,
        message: "Choose which mandate to use in your setup first.",
      });
    },
  );

  it("a failure is the page's own line", async () => {
    answer = () =>
      Response.json(
        { type: "about:blank", title: "Unavailable", status: 503 },
        { status: 503 },
      );
    expect(await startDiscoverWithMandateSoFarAction()).toEqual({
      ok: false,
      message:
        "Discover couldn't be switched on just now. Try again in a moment.",
    });
  });

  it("asks nothing for a founder or a signed-out person", async () => {
    kind = "FOUNDER";
    expect(await startDiscoverWithMandateSoFarAction()).toEqual({
      ok: false,
      message: "Discover ranks companies for investors.",
    });
    signedIn = false;
    expect((await startDiscoverWithMandateSoFarAction()).ok).toBe(false);
    expect(calls).toEqual([]);
  });
});
