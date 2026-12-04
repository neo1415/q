import { beforeEach, describe, expect, it, vi } from "vitest";

const COMPANY = "f0000000-0000-4000-8000-000000000001";
const calls: {
  url: string;
  method: string;
  auth: string | null;
  key: string | null;
  accept: string | null;
  body: string | null;
}[] = [];
let answer: () => Response = () =>
  Response.json({ profileVersion: 4, titleSaved: true });
let kind: "INVESTOR" | "FOUNDER" = "FOUNDER";
let signedIn = true;

vi.mock("@/features/q/context", () => ({
  resolveOwnContext: vi.fn(() =>
    Promise.resolve(
      kind === "FOUNDER"
        ? { kind: "FOUNDER", companyId: COMPANY }
        : { kind: "INVESTOR", investorOrganisationId: COMPANY },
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
                accept: headers.get("accept"),
                body: typeof init?.body === "string" ? init.body : null,
              });
              return Promise.resolve(answer());
            },
          }
        : null,
    ),
  ),
}));

const { saveFounderBackgroundAction } =
  await import("@/features/profile/founder-background-actions");
const capitalExport = await import("../app/(app)/capital/export/route");
const attributionExport =
  await import("../app/(app)/admin/attribution.csv/route");

const FORM = {
  businessTitle: "CEO",
  previousRoles: "Ten years in freight.",
  education: "",
  titleChanged: true,
  summariesChanged: true,
  expectedVersion: 3,
};

/**
 * Mobile (2026-12-04): the profile's background Save is a thin caller of
 * api's app action `PUT /v1/companies/:id/founder-background/me`, and the
 * raise and attribution CSVs are the API's files. One call each, under the
 * person's own token; the page's words are unchanged.
 */
describe("saveFounderBackgroundAction calls the founder-background action", () => {
  beforeEach(() => {
    calls.length = 0;
    kind = "FOUNDER";
    signedIn = true;
    answer = () => Response.json({ profileVersion: 4, titleSaved: true });
  });

  it("puts what changed once for the server-resolved company, keyed", async () => {
    expect(await saveFounderBackgroundAction(FORM)).toEqual({
      ok: true,
      version: 4,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: `https://api.example.test/v1/companies/${COMPANY}/founder-background/me`,
      method: "PUT",
      auth: "Bearer tok",
    });
    expect(calls[0]?.key).toMatch(/^[0-9a-f-]{36}$/u);
    expect(JSON.parse(calls[0]?.body ?? "null")).toEqual({
      businessTitle: "CEO",
      summaries: {
        expectedVersion: 3,
        professionalSummary: "Ten years in freight.",
        backgroundSummary: null,
      },
    });
  });

  it("sends only the title when only it changed, and keeps the version it had", async () => {
    answer = () => Response.json({ profileVersion: null, titleSaved: true });
    expect(
      await saveFounderBackgroundAction({
        ...FORM,
        businessTitle: "",
        summariesChanged: false,
      }),
    ).toEqual({ ok: true, version: 3 });
    expect(JSON.parse(calls[0]?.body ?? "null")).toEqual({
      businessTitle: null,
    });
  });

  it("a stale version is the page's reload line", async () => {
    answer = () =>
      Response.json(
        { type: "about:blank", title: "Conflict", status: 409 },
        { status: 409 },
      );
    expect(await saveFounderBackgroundAction(FORM)).toEqual({
      ok: false,
      message: "This changed since the page was opened. Reload to see it.",
    });
  });

  it("asks nothing for an investor, a signed-out person or too long a text", async () => {
    expect(
      (
        await saveFounderBackgroundAction({
          ...FORM,
          businessTitle: "x".repeat(500),
        })
      ).ok,
    ).toBe(false);
    kind = "INVESTOR";
    expect(await saveFounderBackgroundAction(FORM)).toEqual({
      ok: false,
      message: "Sign in to your company to edit this.",
    });
    signedIn = false;
    expect((await saveFounderBackgroundAction(FORM)).ok).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe("the CSV downloads are the API's files", () => {
  beforeEach(() => {
    calls.length = 0;
    kind = "FOUNDER";
    signedIn = true;
  });

  it("the raise: the founder's own company's export, passed on as it came", async () => {
    answer = () =>
      new Response('"Investor"\r\n', {
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    const response = await capitalExport.GET();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('"Investor"\r\n');
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="capital-q-raise.csv"',
    );
    expect(calls).toEqual([
      expect.objectContaining({
        url: `https://api.example.test/v1/companies/${COMPANY}/fundraising/export`,
        method: "GET",
        auth: "Bearer tok",
        accept: "text/csv; charset=utf-8",
      }),
    ]);
  });

  it("the raise: the API's 404 stays a 404, and an investor asks nothing", async () => {
    answer = () =>
      Response.json(
        { type: "about:blank", title: "Not found", status: 404 },
        { status: 404 },
      );
    expect((await capitalExport.GET()).status).toBe(404);
    calls.length = 0;
    kind = "INVESTOR";
    expect((await capitalExport.GET()).status).toBe(404);
    expect(calls).toEqual([]);
  });

  it("attribution: the API's export, and a 404 for anyone it refuses", async () => {
    answer = () => new Response('"Relationship"\r\n');
    const ok = await attributionExport.GET();
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toBe(
      'attachment; filename="capital-q-attribution.csv"',
    );
    expect(calls[0]?.url).toBe(
      "https://api.example.test/v1/admin/attribution/export",
    );
    answer = () =>
      Response.json(
        { type: "about:blank", title: "Not found", status: 404 },
        { status: 404 },
      );
    expect((await attributionExport.GET()).status).toBe(404);
  });
});
