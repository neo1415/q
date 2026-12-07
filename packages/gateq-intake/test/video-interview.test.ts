import { describe, expect, it, vi } from "vitest";

import { IntakeRefusedError } from "../src/contracts/index.js";
import {
  createGateqVideoInterview,
  effectiveMaxSeconds,
  GATEQ_VIDEO_DEFAULTS,
  gateqVideoConfigFrom,
  GateqVideoRefusedError,
  type GateqVideoConfig,
  type GateqVideoSessionRow,
  type GateqVideoSessionStore,
} from "../src/video/video-interview.js";

const APP = "00000000-0000-4000-8000-0000000000a1";
const OTHER_APP = "00000000-0000-4000-8000-0000000000a2";
const TENANT = "00000000-0000-4000-8000-0000000000b1";
const TOKEN = "gqs_applicant_token_000000000000001";
const OTHER_TOKEN = "gqs_applicant_token_000000000000002";
const GATEWAY = "00000000-0000-4000-8000-0000000000d1";
const GATEWAY_VERSION = "00000000-0000-4000-8000-0000000000d2";

function memoryStore(clock: () => number): GateqVideoSessionStore & {
  rows: GateqVideoSessionRow[];
  /** Stands in for the database's shared allowance and monthly safeguard. */
  limits: { remaining: number; platformFull: boolean };
  /** When the provider was asked for each session's room. */
  requested: Map<string, number>;
} {
  const rows: GateqVideoSessionRow[] = [];
  const limits = { remaining: 5, platformFull: false };
  const hashes = new Map<string, string>();
  const eventHashes = new Map<string, string>();
  const requested = new Map<string, number>();
  const GRACE_MS = 30_000;
  const open = (r: GateqVideoSessionRow) =>
    r.status !== "ENDED" && Date.parse(r.endsAt) > clock();
  return {
    rows,
    limits,
    allowanceFor: () =>
      Promise.resolve({
        weeklySessions: 5,
        remaining: limits.remaining,
        resetsAt: "2026-10-19T00:00:00.000Z",
      }),
    reserve: (input) => {
      const existing = rows.find(
        (r) => r.applicationId === input.applicationId && open(r),
      );
      if (existing !== undefined)
        return Promise.resolve({ kind: "EXISTING" as const, row: existing });
      if (
        rows.filter((r) => r.applicationId === input.applicationId).length >=
        input.perApplication
      )
        return Promise.resolve({ kind: "ALLOWANCE" as const });
      if (rows.filter(open).length >= input.concurrency)
        return Promise.resolve({ kind: "CONCURRENCY" as const });
      if (limits.platformFull)
        return Promise.resolve({ kind: "PLATFORM_LIMIT" as const });
      if (limits.remaining <= 0)
        return Promise.resolve({ kind: "WEEKLY_ALLOWANCE" as const });
      limits.remaining -= 1;
      const now = clock();
      const row: GateqVideoSessionRow = {
        id: input.id,
        tenantId: input.tenantId,
        applicationId: input.applicationId,
        status: "STARTING",
        endedReason: null,
        providerConversationId: null,
        joinUrlSealed: null,
        guestCredentialSealed: input.guestCredentialSealed,
        maxSeconds: input.maxSeconds,
        createdAt: new Date(now).toISOString(),
        endsAt: new Date(now + input.maxSeconds * 1000).toISOString(),
        roomReadyAt: null,
        liveAt: null,
        providerRequestAt: null,
      };
      rows.push(row);
      hashes.set(input.bridgeTokenHash, row.id);
      eventHashes.set(input.eventsTokenHash, row.id);
      return Promise.resolve({ kind: "CREATED" as const, row });
    },
    markLive: (input) => {
      const i = rows.findIndex((r) => r.id === input.id);
      const row = rows[i];
      if (row === undefined || row.status !== "STARTING")
        return Promise.resolve(null);
      // As the database: joinable, provisional end = the hard stop.
      const live: GateqVideoSessionRow = {
        ...row,
        status: "LIVE",
        providerConversationId: input.providerConversationId,
        joinUrlSealed: input.joinUrlSealed,
        roomReadyAt: new Date(clock()).toISOString(),
        endsAt: new Date(
          clock() + GRACE_MS + row.maxSeconds * 1000,
        ).toISOString(),
      };
      rows[i] = live;
      return Promise.resolve(live);
    },
    requested,
    // As the database: one conditional update, starting and before its end.
    markProviderRequest: (id) => {
      const i = rows.findIndex((r) => r.id === id);
      const row = rows[i];
      if (
        row?.status !== "STARTING" ||
        row.providerRequestAt !== null ||
        Date.parse(row.endsAt) <= clock()
      )
        return Promise.resolve(false);
      requested.set(id, clock());
      rows[i] = { ...row, providerRequestAt: new Date(clock()).toISOString() };
      return Promise.resolve(true);
    },
    closeUnrequested: (id) => {
      const i = rows.findIndex((r) => r.id === id);
      const row = rows[i];
      if (
        row?.status !== "STARTING" ||
        row.providerRequestAt !== null ||
        row.providerConversationId !== null ||
        Date.parse(row.endsAt) > clock()
      )
        return Promise.resolve(null);
      const closed: GateqVideoSessionRow = {
        ...row,
        status: "ENDED",
        endedReason: "SWEPT",
      };
      rows[i] = closed;
      return Promise.resolve({
        row: closed,
        application: {
          id: closed.applicationId,
          tenantId: closed.tenantId,
          gatewayId: GATEWAY,
          gatewayVersionId: GATEWAY_VERSION,
        } as never,
      });
    },
    markInRoom: (id) => {
      const i = rows.findIndex((r) => r.id === id);
      const row = rows[i];
      if (
        row === undefined ||
        row.status !== "LIVE" ||
        row.liveAt !== null ||
        row.roomReadyAt === null ||
        Date.parse(row.endsAt) <= clock()
      )
        return Promise.resolve(null);
      const at = Math.min(clock(), Date.parse(row.roomReadyAt) + GRACE_MS);
      const next: GateqVideoSessionRow = {
        ...row,
        liveAt: new Date(at).toISOString(),
        endsAt: new Date(at + row.maxSeconds * 1000).toISOString(),
      };
      rows[i] = next;
      return Promise.resolve(next);
    },
    byEventsTokenHash: (hash) => {
      const id = eventHashes.get(hash);
      return Promise.resolve(rows.find((r) => r.id === id) ?? null);
    },
    end: (input) => {
      const i = rows.findIndex((r) => r.id === input.id);
      const row = rows[i];
      if (row === undefined) return Promise.resolve(null);
      if (row.status !== "ENDED")
        rows[i] = {
          ...row,
          status: "ENDED",
          endedReason: input.reason,
          providerConversationId:
            row.providerConversationId ?? input.providerConversationId ?? null,
        };
      return Promise.resolve(rows[i] ?? null);
    },
    openForApplication: (applicationId) =>
      Promise.resolve(
        rows.find(
          (r) => r.applicationId === applicationId && r.status !== "ENDED",
        ) ?? null,
      ),
    countForApplication: (applicationId) =>
      Promise.resolve(
        rows.filter((r) => r.applicationId === applicationId).length,
      ),
    byBridgeTokenHash: (hash) => {
      const id = hashes.get(hash);
      return Promise.resolve(rows.find((r) => r.id === id) ?? null);
    },
    expired: () =>
      Promise.resolve(
        rows.filter(
          (r) => r.status !== "ENDED" && Date.parse(r.endsAt) <= clock(),
        ),
      ),
  };
}

function world(
  config: Partial<GateqVideoConfig> = {},
  extra: Pick<
    Parameters<typeof createGateqVideoInterview>[0],
    "interviewOptions" | "videoPlan" | "onSweptUnit"
  > = {},
) {
  let now = Date.parse("2026-10-15T09:00:00Z");
  const clock = () => now;
  const store = memoryStore(clock);
  const timers: { at: number; run: () => void; cancelled: boolean }[] = [];
  const bearers: string[] = [];
  const eventTokens: string[] = [];
  const provider = {
    createRoom: vi.fn(
      (input: {
        sessionId: string;
        maxSeconds: number;
        testMode: boolean;
        greeting: string;
        bridge: { path: string; bearer: string };
        joinGraceSeconds: number;
        events: { path: string; token: string };
      }) => {
        bearers.push(input.bridge.bearer);
        eventTokens.push(input.events.token);
        return Promise.resolve({
          conversationId: `c${String(bearers.length)}`,
          joinUrl: `https://tavus.daily.co/c${String(bearers.length)}?t=x`,
        });
      },
    ),
    endRoom: vi.fn(() => Promise.resolve()),
  };
  const apps: Record<string, { id: string; status: string }> = {
    [TOKEN]: { id: APP, status: "IN_PROGRESS" },
    [OTHER_TOKEN]: { id: OTHER_APP, status: "IN_PROGRESS" },
  };
  const intake = {
    authorise: vi.fn((token: string) => {
      const app = apps[token];
      if (app === undefined)
        return Promise.reject(new IntakeRefusedError("SESSION_INVALID"));
      return Promise.resolve({
        application: { ...app, tenantId: TENANT },
        sessionId: "s",
      } as never);
    }),
    assertInterviewReady: vi.fn(() => Promise.resolve()),
  };
  const conversation = {
    openingFor: vi.fn(() => Promise.resolve("Hello, I'm Q.")),
    turn: vi.fn(
      (input: { token: string; message: string; clientTurnId: string }) =>
        Promise.resolve({ reply: `Heard: ${input.message}` } as never),
    ),
  };
  const video = createGateqVideoInterview({
    config: { ...GATEQ_VIDEO_DEFAULTS, enabled: true, ...config },
    store,
    provider,
    sealer: { seal: (p) => `sealed:${p}`, open: (s) => s.slice(7) },
    intake,
    conversation,
    bridgePath: "/v1/gateq/video/bridge",
    eventsPath: "/v1/gateq/video/events",
    ...extra,
    now: clock,
    setTimer: (run: () => void, ms: number) => {
      const timer = { at: now + ms, run, cancelled: false };
      timers.push(timer);
      return {
        cancel: () => {
          timer.cancelled = true;
        },
      };
    },
  });
  return {
    video,
    timers,
    /** Advance the clock and run every timer now due, as the process would. */
    tick: async (ms: number) => {
      now += ms;
      for (const t of timers.splice(0))
        if (!t.cancelled && t.at <= now) t.run();
        else if (!t.cancelled) timers.push(t);
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
    },
    store,
    provider,
    conversation,
    intake,
    bearers,
    eventTokens,
    apps,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("configuration", () => {
  it("defaults: off, 8 minutes, one per application, two at once, test mode, 180 s paid cap", () => {
    const config = gateqVideoConfigFrom({});
    expect(config).toEqual(GATEQ_VIDEO_DEFAULTS);
    expect(effectiveMaxSeconds(config)).toBe(180);
  });
  it("reads every limit, keeps safe defaults for malformed values, and pays only when explicitly false", () => {
    const config = gateqVideoConfigFrom({
      CQ_GATEQ_VIDEO_INTERVIEW: "1",
      CQ_GATEQ_VIDEO_MAX_SECONDS: "600",
      CQ_GATEQ_VIDEO_PAID_RUN_CAP_SECONDS: "abc",
      CQ_GATEQ_VIDEO_PER_APPLICATION: "2",
      CQ_GATEQ_VIDEO_CONCURRENCY: "-3",
      CQ_GATEQ_VIDEO_TEST_MODE: "no",
    });
    expect(config).toEqual({
      enabled: true,
      maxSeconds: 600,
      paidRunCapSeconds: 180,
      perApplication: 2,
      concurrency: 2,
      testMode: true,
    });
    expect(
      gateqVideoConfigFrom({ CQ_GATEQ_VIDEO_TEST_MODE: "false" }).testMode,
    ).toBe(false);
    expect(effectiveMaxSeconds({ ...config, paidRunCapSeconds: 3600 })).toBe(
      600,
    );
  });
});

describe("the GateQ video interview session", () => {
  it("is refused while switched off, before any provider call", async () => {
    const w = world({ enabled: false });
    expect(await w.video.available(TOKEN)).toBe(false);
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "DISABLED" });
    expect(w.provider.createRoom).not.toHaveBeenCalled();
  });

  it("passes the applicant's Arabic to the room, and nothing for English (lane ml)", async () => {
    const arabic = world();
    await arabic.video.start({
      token: TOKEN,
      correlationId: "c",
      locale: "ar-AE",
    });
    expect(arabic.provider.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({ language: "ar-AE" }),
    );
    const french = world();
    await french.video.start({
      token: TOKEN,
      correlationId: "c",
      locale: "fr",
    });
    expect(french.provider.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({ language: "fr" }),
    );
    const english = world();
    await english.video.start({
      token: TOKEN,
      correlationId: "c",
      locale: "en-US",
    });
    expect(english.provider.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({ language: null }),
    );
  });

  it("starts one room with Q's opening, the capped duration and a bridge bearer it never stores in clear", async () => {
    const w = world();
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    expect(session).toMatchObject({ status: "LIVE", maxSeconds: 180 });
    expect(session.joinUrl).toContain("tavus.daily.co");
    expect(w.provider.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        maxSeconds: 180,
        testMode: true,
        greeting: "Hello, I'm Q.",
      }),
    );
    const row = w.store.rows[0];
    expect(row?.guestCredentialSealed).toBe(`sealed:${TOKEN}`);
    expect(JSON.stringify(w.store.rows)).not.toContain(w.bearers[0] ?? "x");
  });

  it("holds the clock until Q is in the room, then gives the full cap (live 2026-10-15)", async () => {
    const w = world();
    const slow = w.provider.createRoom.getMockImplementation();
    // The provider takes 13 s to make the room, Q's face 13 s more.
    w.provider.createRoom.mockImplementationOnce(async (input) => {
      w.advance(13_000);
      if (slow === undefined) throw new Error("no default room");
      return slow(input);
    });
    const requestedAt = Date.parse("2026-10-15T09:00:00Z");
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    expect(session.liveAt).toBeNull();
    // Joinable: the end is only the hard stop, ready + 30 s grace + cap.
    expect(Date.parse(session.endsAt)).toBe(requestedAt + 13_000 + 210_000);
    expect(w.provider.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        joinGraceSeconds: 30,
        events: expect.objectContaining({
          path: "/v1/gateq/video/events",
        }) as unknown,
      }),
    );
    w.advance(13_000);
    const joined = await w.video.providerEvent({
      token: w.eventTokens[0] ?? "",
      eventType: "system.replica_joined",
      conversationId: "c1",
    });
    expect(joined).toEqual({
      kind: "ACCEPTED",
      liveAt: new Date(requestedAt + 26_000).toISOString(),
    });
    const now = await w.video.current(TOKEN);
    expect(Date.parse(now?.endsAt ?? "")).toBe(requestedAt + 26_000 + 180_000);
    // A second joined event never moves the clock again.
    w.advance(5_000);
    await w.video.providerEvent({
      token: w.eventTokens[0] ?? "",
      eventType: "system.replica_joined",
      conversationId: "c1",
    });
    expect((await w.video.current(TOKEN))?.endsAt).toBe(now?.endsAt);
  });

  it("a late or missing joined event never extends past the hard stop", async () => {
    const w = world();
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    w.advance(45_000);
    await w.video.providerEvent({
      token: w.eventTokens[0] ?? "",
      eventType: "system.replica_joined",
      conversationId: null,
    });
    const after = await w.video.current(TOKEN);
    // Started at the end of the grace: exactly the stop it already had.
    expect(after?.endsAt).toBe(session.endsAt);
    expect(Date.parse(after?.liveAt ?? "")).toBe(
      Date.parse(session.endsAt) - 180_000,
    );
  });

  it("Q's first heard line starts the clock when the joined event is lost", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    w.advance(20_000);
    await w.video.bridgeTurn({
      bearer: w.bearers[0] ?? "",
      utterance: "Hello.",
      utteranceId: "u1",
      correlationId: "c",
    });
    const after = await w.video.current(TOKEN);
    expect(Date.parse(after?.endsAt ?? "")).toBe(
      Date.parse("2026-10-15T09:00:20Z") + 180_000,
    );
  });

  it("ignores other events, another room's id and an unknown secret", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    const token = w.eventTokens[0] ?? "";
    expect(
      await w.video.providerEvent({
        token,
        eventType: "application.transcription_ready",
        conversationId: "c1",
      }),
    ).toEqual({ kind: "ACCEPTED", liveAt: null });
    expect(
      await w.video.providerEvent({
        token,
        eventType: "system.replica_joined",
        conversationId: "someone-else",
      }),
    ).toEqual({ kind: "ACCEPTED", liveAt: null });
    expect(
      await w.video.providerEvent({
        token: "y".repeat(43),
        eventType: "system.replica_joined",
        conversationId: null,
      }),
    ).toEqual({ kind: "UNKNOWN_SESSION" });
    expect(JSON.stringify(w.store.rows)).not.toContain(token);
  });

  it("stamps the provider request just before asking the provider, after our own setup (live 2026-10-16)", async () => {
    const w = world();
    w.conversation.openingFor.mockImplementationOnce(() => {
      // Composing the opening takes time that the provider cannot bill.
      w.advance(6_000);
      return Promise.resolve("Hello, I'm Q.");
    });
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    const row = w.store.rows.find((r) => r.id === session.id);
    expect(w.store.requested.get(session.id)).toBe(
      Date.parse(row?.createdAt ?? "") + 6_000,
    );
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
  });

  it("ends the room at the cap itself, not at the next sweep", async () => {
    const w = world();
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    await w.tick(5_000);
    await w.video.providerEvent({
      token: w.eventTokens[0] ?? "",
      eventType: "system.replica_joined",
      conversationId: "c1",
    });
    // One second before the cap: still open.
    await w.tick(179_000);
    expect(w.provider.endRoom).not.toHaveBeenCalled();
    await w.tick(1_000);
    expect(w.provider.endRoom).toHaveBeenCalledWith("c1");
    expect(w.store.rows.find((r) => r.id === session.id)).toMatchObject({
      status: "ENDED",
      endedReason: "TIME_LIMIT",
    });
  });

  it("an applicant who ends first leaves no cap timer to fire", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    await w.video.end({ token: TOKEN, continueByTyping: false });
    expect(w.provider.endRoom).toHaveBeenCalledTimes(1);
    await w.tick(400_000);
    expect(w.provider.endRoom).toHaveBeenCalledTimes(1);
  });

  it("a retry or reconnect returns the same session and clock, never a second room", async () => {
    const w = world();
    const first = await w.video.start({ token: TOKEN, correlationId: "c" });
    w.advance(30_000);
    const again = await w.video.start({ token: TOKEN, correlationId: "c2" });
    expect(again.id).toBe(first.id);
    expect(again.endsAt).toBe(first.endsAt);
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
  });

  it("allows two sessions per application by default, then says why there is no third", async () => {
    const w = world();
    expect(await w.video.availability(TOKEN)).toEqual({
      available: true,
      reason: null,
    });
    await w.video.start({ token: TOKEN, correlationId: "c" });
    await w.video.end({ token: TOKEN, continueByTyping: true });
    // Lead 2026-10-15: a second go, within the weekly allowance.
    expect(await w.video.available(TOKEN)).toBe(true);
    await w.video.start({ token: TOKEN, correlationId: "c2" });
    await w.video.end({ token: TOKEN, continueByTyping: true });
    // No offer that can only lead to a refusal (live 2026-10-15).
    expect(await w.video.availability(TOKEN)).toEqual({
      available: false,
      reason: "APPLICATION_SESSIONS_USED",
    });
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c3" }),
    ).rejects.toMatchObject({ reason: "ALLOWANCE_EXHAUSTED" });
  });

  it("offers no video once the person's shared weekly allowance is spent, and refuses a start", async () => {
    const w = world();
    w.store.limits.remaining = 0;
    expect(await w.video.available(TOKEN)).toBe(false);
    expect((await w.video.availability(TOKEN)).reason).toBe(
      "WEEKLY_ALLOWANCE_USED",
    );
    expect(await w.video.allowance(TOKEN)).toMatchObject({ remaining: 0 });
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "ALLOWANCE_EXHAUSTED" });
    expect(w.provider.createRoom).not.toHaveBeenCalled();
  });

  it("fails closed, before any provider call, when the account's monthly safeguard is reached", async () => {
    const w = world();
    w.store.limits.platformFull = true;
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(w.provider.createRoom).not.toHaveBeenCalled();
  });

  it("caps concurrent sessions across applications", async () => {
    const w = world({ concurrency: 1 });
    await w.video.start({ token: TOKEN, correlationId: "c" });
    await expect(
      w.video.start({ token: OTHER_TOKEN, correlationId: "c" }),
    ).rejects.toBeInstanceOf(GateqVideoRefusedError);
  });

  it("refuses a submitted application and an unknown credential", async () => {
    const w = world();
    w.apps[TOKEN] = { id: APP, status: "SUBMITTED" };
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ refusal: "ALREADY_SUBMITTED" });
    await expect(
      w.video.start({ token: "gqs_forged", correlationId: "c" }),
    ).rejects.toBeInstanceOf(IntakeRefusedError);
    expect(w.provider.createRoom).not.toHaveBeenCalled();
  });

  it("closes the row and falls back to typing when the provider fails, spending the attempt", async () => {
    const w = world();
    w.provider.createRoom.mockRejectedValueOnce(new Error("credit"));
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "PROVIDER_FAILED",
    });
  });

  it("a room made but never saved as live is ended and recorded, so the ledger counts it in full", async () => {
    const w = world();
    vi.spyOn(w.store, "markLive").mockRejectedValueOnce(new Error("db blip"));
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(w.provider.endRoom).toHaveBeenCalledWith("c1");
    // The closed row names the room: the settle trigger then counts 180 s
    // instead of releasing it (migration 20261226150000).
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "PROVIDER_FAILED",
      providerConversationId: "c1",
    });
  });

  it("a provider that made no room leaves nothing to end or count", async () => {
    const w = world();
    w.provider.createRoom.mockRejectedValueOnce(new Error("refused"));
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(w.provider.endRoom).not.toHaveBeenCalled();
    expect(w.store.rows[0]?.providerConversationId).toBeNull();
  });

  it("ends the provider room before recording the end, and typing continues the same interview", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    const ended = await w.video.end({ token: TOKEN, continueByTyping: true });
    expect(w.provider.endRoom).toHaveBeenCalledWith("c1");
    expect(ended).toMatchObject({
      status: "ENDED",
      endedReason: "CONTINUED_BY_TYPING",
      joinUrl: null,
    });
    expect(await w.video.current(TOKEN)).toBeNull();
  });
});

describe("the provider bridge", () => {
  it("speaks the canonical interview's reply, as the applicant, with a stable turn id per heard line", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    const bearer = w.bearers[0] ?? "";
    const first = await w.video.bridgeTurn({
      bearer,
      utterance: "We sell water by the litre.",
      utteranceId: "u1",
      correlationId: "c",
    });
    expect(first).toEqual({
      kind: "REPLY",
      reply: "Heard: We sell water by the litre.",
    });
    await w.video.bridgeTurn({
      bearer,
      utterance: "We sell water by the litre.",
      utteranceId: "u1",
      correlationId: "c",
    });
    const calls = w.conversation.turn.mock.calls.map(([input]) => input);
    expect(calls[0]?.token).toBe(TOKEN);
    expect(calls[0]?.clientTurnId).toMatch(/^video-[0-9a-f]{40}$/u);
    // A redelivered line is the same canonical turn (the service dedupes).
    expect(calls[1]?.clientTurnId).toBe(calls[0]?.clientTurnId);
  });

  it("refuses an unknown bearer and every line after the end", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    expect(
      await w.video.bridgeTurn({
        bearer: "x".repeat(43),
        utterance: "hi",
        utteranceId: "u",
        correlationId: "c",
      }),
    ).toEqual({ kind: "UNKNOWN_SESSION" });
    w.advance(211_000);
    expect(
      await w.video.bridgeTurn({
        bearer: w.bearers[0] ?? "",
        utterance: "still there?",
        utteranceId: "u2",
        correlationId: "c",
      }),
    ).toEqual({ kind: "CLOSED" });
    expect(w.conversation.turn).not.toHaveBeenCalled();
  });

  it("the sweep ends rooms past their deadline and keeps a failed end for the next pass", async () => {
    const w = world();
    await w.video.start({ token: TOKEN, correlationId: "c" });
    w.advance(211_000);
    w.provider.endRoom.mockRejectedValueOnce(new Error("provider down"));
    expect(await w.video.sweep()).toEqual({
      ended: 0,
      failed: 1,
      returned: 0,
    });
    expect(w.store.rows[0]?.status).toBe("LIVE");
    expect(await w.video.sweep()).toEqual({
      ended: 1,
      failed: 0,
      returned: 0,
    });
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "TIME_LIMIT",
    });
  });
});

/**
 * B12 (directive 2026-11-13 §5): the gateway's permitted modes and the
 * organisation's plan for paid video interviews.
 */
function planMeter(limit: number) {
  const units = new Map<string, "TAKEN" | "RELEASED">();
  const used = () => [...units.values()].filter((u) => u === "TAKEN").length;
  return {
    units,
    used,
    port: {
      check: vi.fn(() => Promise.resolve({ allowed: used() < limit })),
      consume: vi.fn((input: { idempotencyKey: string }) => {
        // As billing.consume: a repeated key is the same unit.
        if (units.has(input.idempotencyKey))
          return Promise.resolve({ allowed: true });
        if (used() >= limit) return Promise.resolve({ allowed: false });
        units.set(input.idempotencyKey, "TAKEN");
        return Promise.resolve({ allowed: true });
      }),
      release: vi.fn((input: { idempotencyKey: string }) => {
        if (units.get(input.idempotencyKey) === "TAKEN")
          units.set(input.idempotencyKey, "RELEASED");
        return Promise.resolve();
      }),
    },
  };
}

const VIDEO_PERMITTED = () =>
  Promise.resolve({
    permitted: ["TEXT", "VOICE", "VIDEO"] as ("TEXT" | "VOICE" | "VIDEO")[],
    defaultMode: "VIDEO" as const,
  });
const VOICE_ONLY = () =>
  Promise.resolve({
    permitted: ["TEXT", "VOICE"] as ("TEXT" | "VOICE" | "VIDEO")[],
    defaultMode: "VOICE" as const,
  });

describe("B12: plan-based video interview availability", () => {
  it("is not offered, and refused on start, when the gateway does not permit video", async () => {
    const plan = planMeter(5);
    const w = world({}, { interviewOptions: VOICE_ONLY, videoPlan: plan.port });
    expect(await w.video.availability(TOKEN)).toEqual({
      available: false,
      reason: "NOT_PERMITTED",
    });
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "NOT_PERMITTED" });
    // Nothing billable was created or metered.
    expect(w.provider.createRoom).not.toHaveBeenCalled();
    expect(plan.port.consume).not.toHaveBeenCalled();
    expect(w.store.rows).toHaveLength(0);
  });

  it("offers video while the plan has units, and checking takes none", async () => {
    const plan = planMeter(1);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    expect(await w.video.availability(TOKEN)).toEqual({
      available: true,
      reason: null,
    });
    expect(plan.used()).toBe(0);
  });

  it("takes exactly one unit when the applicant starts, keyed by the session", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const session = await w.video.start({ token: TOKEN, correlationId: "c" });
    expect(session.status).toBe("LIVE");
    expect(plan.used()).toBe(1);
    expect([...plan.units.keys()]).toEqual([
      `gateq-video-session:${session.id}`,
    ]);
    // A reconnect returns the same room and takes nothing more.
    const again = await w.video.start({ token: TOKEN, correlationId: "c2" });
    expect(again.id).toBe(session.id);
    expect(plan.used()).toBe(1);
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
  });

  it("when the plan is used up: no offer, no room, no session, and the applicant falls back", async () => {
    const plan = planMeter(0);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    expect(await w.video.availability(TOKEN)).toEqual({
      available: false,
      reason: "LIMIT_REACHED",
    });
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "LIMIT_REACHED" });
    expect(w.provider.createRoom).not.toHaveBeenCalled();
    // The application's own session allowance is not spent by the refusal.
    expect(w.store.rows).toHaveLength(0);
  });

  it("gives the unit back when the provider fails before a room exists", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    w.provider.createRoom.mockImplementationOnce(() =>
      Promise.reject(new Error("provider down")),
    );
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(plan.used()).toBe(0);
    expect(plan.port.release).toHaveBeenCalledTimes(1);
  });

  it("keeps the unit when the room existed (it may bill)", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const markLive = vi
      .spyOn(w.store, "markLive")
      .mockImplementationOnce(() => Promise.reject(new Error("db down")));
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    markLive.mockRestore();
    expect(w.provider.endRoom).toHaveBeenCalledTimes(1);
    expect(plan.used()).toBe(1);
    expect(plan.port.release).not.toHaveBeenCalled();
  });

  it("gives the unit back when the session is refused for another limit", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    w.store.limits.platformFull = true;
    await expect(
      w.video.start({ token: TOKEN, correlationId: "c" }),
    ).rejects.toMatchObject({ reason: "PROVIDER_UNAVAILABLE" });
    expect(plan.used()).toBe(0);
    expect(plan.port.release).toHaveBeenCalledTimes(1);
  });

  it("a failed plan read is no offer, never an error", async () => {
    const plan = planMeter(5);
    plan.port.check.mockImplementationOnce(() =>
      Promise.reject(new Error("db down")),
    );
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    expect(await w.video.availability(TOKEN)).toEqual({
      available: false,
      reason: "NOT_OFFERED",
    });
  });

  it("asks the ports about the applicant's own application, never another", async () => {
    const plan = planMeter(5);
    const options = vi.fn(VIDEO_PERMITTED);
    const w = world({}, { interviewOptions: options, videoPlan: plan.port });
    await w.video.start({ token: OTHER_TOKEN, correlationId: "c" });
    expect(options).toHaveBeenCalledWith(
      expect.objectContaining({ id: OTHER_APP, tenantId: TENANT }),
    );
    expect(plan.port.consume.mock.calls[0]?.[0]).toMatchObject({
      application: { id: OTHER_APP },
    });
  });
});

/**
 * B12 audit (6 Dec): two starts at once never spend more than the plan.
 * The database serialises billing.consume per account and feature (an
 * advisory lock) and reserves the session under the application's row
 * lock; these tests prove the service's order on top of that: the unit is
 * taken before any room, and a start that gets no room gives it back.
 */
describe("B12: simultaneous starts never overspend the plan", () => {
  it("two applicants racing for the last unit: one room, one unit, one refusal", async () => {
    const plan = planMeter(1);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const results = await Promise.allSettled([
      w.video.start({ token: TOKEN, correlationId: "c1" }),
      w.video.start({ token: OTHER_TOKEN, correlationId: "c2" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected");
    expect(refused?.status === "rejected" ? refused.reason : null).toEqual(
      new GateqVideoRefusedError("LIMIT_REACHED"),
    );
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
    expect(plan.used()).toBe(1);
    expect(w.store.rows).toHaveLength(1);
  });

  it("a double start by one applicant opens one room and keeps one unit", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const [a, b] = await Promise.all([
      w.video.start({ token: TOKEN, correlationId: "c1" }),
      w.video.start({ token: TOKEN, correlationId: "c2" }),
    ]);
    expect(a.id).toBe(b.id);
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
    // Each start may have taken a unit; the one without a room gave it back.
    expect(plan.used()).toBe(1);
    expect(w.store.rows).toHaveLength(1);
  });
});

/**
 * Decision 116 (7 Dec): a unit taken by a start that never asked the
 * provider for a room is returned by the sweep, once; a start the sweep
 * has closed never asks the provider; a session whose provider was asked
 * keeps its unit (it may have billed).
 */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

describe("decision 116: the sweep returns a unit no room was made for", () => {
  it("a start that died before asking the provider: the sweep returns the unit exactly once", async () => {
    const plan = planMeter(5);
    const events: string[] = [];
    const w = world(
      {},
      {
        interviewOptions: VIDEO_PERMITTED,
        videoPlan: plan.port,
        onSweptUnit: (e) => events.push(`${e.kind}:${e.sessionId}`),
      },
    );
    // The process "dies" while composing the opening: never resolves.
    w.conversation.openingFor.mockImplementationOnce(
      () => new Promise<string>(() => undefined),
    );
    void w.video.start({ token: TOKEN, correlationId: "c" });
    await flush();
    expect(plan.used()).toBe(1);
    const id = w.store.rows[0]?.id ?? "";
    // Not yet stale: the sweep leaves it alone.
    expect(await w.video.sweep()).toEqual({ ended: 0, failed: 0, returned: 0 });
    w.advance(181_000);
    expect(await w.video.sweep()).toEqual({ ended: 1, failed: 0, returned: 1 });
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "SWEPT",
    });
    expect(plan.used()).toBe(0);
    expect(plan.units.get(`gateq-video-session:${id}`)).toBe("RELEASED");
    expect(plan.port.release).toHaveBeenCalledTimes(1);
    expect(plan.port.release.mock.calls[0]?.[0]).toMatchObject({
      idempotencyKey: `gateq-video-session:${id}`,
      application: { id: APP, tenantId: TENANT },
    });
    // A repeat sweep is a no-op.
    expect(await w.video.sweep()).toEqual({ ended: 0, failed: 0, returned: 0 });
    expect(plan.port.release).toHaveBeenCalledTimes(1);
    expect(events).toEqual([`RETURNED:${id}`]);
    expect(w.provider.createRoom).not.toHaveBeenCalled();
  });

  it("the sweep wins the race: the late start never calls the provider", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const opening = deferred<string>();
    w.conversation.openingFor.mockImplementationOnce(() => opening.promise);
    const started = w.video.start({ token: TOKEN, correlationId: "c" });
    await flush();
    w.advance(181_000);
    expect(await w.video.sweep()).toMatchObject({ ended: 1, returned: 1 });
    // The start resumes after the sweep closed its session.
    opening.resolve("Hello, I'm Q.");
    await expect(started).rejects.toMatchObject({
      reason: "PROVIDER_UNAVAILABLE",
    });
    expect(w.provider.createRoom).not.toHaveBeenCalled();
    expect(plan.used()).toBe(0);
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "SWEPT",
    });
  });

  it("the start wins the race: a sweep that read the row before the stamp leaves it alone", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    const room = deferred<{ conversationId: string; joinUrl: string }>();
    w.provider.createRoom.mockImplementationOnce(() => room.promise);
    const started = w.video.start({ token: TOKEN, correlationId: "c" });
    await flush();
    expect(w.store.rows[0]?.providerRequestAt).not.toBeNull();
    // The sweep's read happened before the stamp (a stale snapshot).
    const snapshot = { ...w.store.rows[0], providerRequestAt: null };
    vi.spyOn(w.store, "expired").mockResolvedValueOnce([
      snapshot as GateqVideoSessionRow,
    ]);
    expect(await w.video.sweep()).toEqual({ ended: 0, failed: 0, returned: 0 });
    room.resolve({ conversationId: "c1", joinUrl: "https://x.test/c1" });
    expect(await started).toMatchObject({ status: "LIVE" });
    expect(w.provider.createRoom).toHaveBeenCalledTimes(1);
    expect(plan.used()).toBe(1);
    expect(plan.port.release).not.toHaveBeenCalled();
  });

  it("the provider was asked but no room came back: the unit is kept and reported", async () => {
    const plan = planMeter(5);
    const events: string[] = [];
    const w = world(
      {},
      {
        interviewOptions: VIDEO_PERMITTED,
        videoPlan: plan.port,
        onSweptUnit: (e) => events.push(e.kind),
      },
    );
    // The process "dies" while the provider is creating the room.
    w.provider.createRoom.mockImplementationOnce(
      () => new Promise<never>(() => undefined),
    );
    void w.video.start({ token: TOKEN, correlationId: "c" });
    await flush();
    w.advance(181_000);
    expect(await w.video.sweep()).toEqual({ ended: 1, failed: 0, returned: 0 });
    expect(w.store.rows[0]).toMatchObject({
      status: "ENDED",
      endedReason: "SWEPT",
    });
    expect(plan.used()).toBe(1);
    expect(plan.port.release).not.toHaveBeenCalled();
    expect(events).toEqual(["KEPT"]);
  });

  it("returns only the stale session's own unit, never another application's", async () => {
    const plan = planMeter(5);
    const w = world(
      {},
      { interviewOptions: VIDEO_PERMITTED, videoPlan: plan.port },
    );
    w.conversation.openingFor.mockImplementationOnce(
      () => new Promise<string>(() => undefined),
    );
    void w.video.start({ token: TOKEN, correlationId: "c" });
    await flush();
    w.advance(100_000);
    const other = await w.video.start({
      token: OTHER_TOKEN,
      correlationId: "c",
    });
    w.advance(81_000);
    expect(await w.video.sweep()).toMatchObject({ returned: 1 });
    expect(plan.port.release).toHaveBeenCalledTimes(1);
    expect(plan.port.release.mock.calls[0]?.[0]).toMatchObject({
      application: { id: APP },
    });
    expect(plan.units.get(`gateq-video-session:${other.id}`)).toBe("TAKEN");
    expect(w.store.rows.find((r) => r.id === other.id)?.status).toBe("LIVE");
  });
});
