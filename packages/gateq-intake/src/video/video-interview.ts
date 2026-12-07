import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isEnglish, supportedLanguageOf } from "@capital-q/q-core";

/** A language beyond English, or null. */
const nonEnglish = (language: string | null): string | null =>
  language === null || isEnglish(language) ? null : language;

import type {
  ApplicantTurnResult,
  ConversationService,
} from "../application/conversation-service.js";
import type { IntakeService } from "../application/intake-service.js";
import { IntakeRefusedError } from "../contracts/index.js";
import {
  interviewOptionsOf,
  type GateqInterviewOptionsPort,
  type GateqVideoPlanPort,
  type InterviewApplicationRef,
} from "../interview/interview-modes.js";

/**
 * The GateQ video interview, server side (directive C3; lead decision
 * 2026-10-15). The provider (Tavus) is only the face, voice and turn-
 * taking: every line its interviewer speaks is the SAME canonical GateQ
 * conversation's reply, reached through a per-session bridge that calls
 * `conversation.turn(...)` with the applicant's own credential. So turns,
 * facts and disclosure lineage land exactly as a typed turn's would, and
 * typing is always the fallback into the same interview.
 *
 * Limits are configuration (defaults approved by the lead):
 *   maxSeconds 480 (8 minutes) · perApplication 2 · concurrency 2 ·
 *   paidRunCapSeconds 180, the existing hard cap for our own paid test
 *   runs, which stays the effective ceiling until the owner raises it.
 * The clock (live run 2026-10-15, migration 20261227150000): when the
 * provider answers, the room is joinable and its end is provisional, ready
 * + a 30 s join grace + the cap, which is also the hard stop. The cap then
 * runs from the moment Q is in the room (the provider's replica-joined
 * callback, or Q's first heard line, whichever comes first), so the end
 * only ever moves earlier and never past the stop. A retry or reconnect
 * returns the same session and clock. The provider's own
 * max_call_duration (cap + grace), a sweep for sessions past ends_at, and
 * the bridge refusing every line after ends_at enforce the deadline.
 */

/** Seconds the interviewer has to join before the clock starts anyway. */
export const GATEQ_VIDEO_JOIN_GRACE_SECONDS = 30;

export type GateqVideoConfig = {
  /** Off by default: no room is ever created unless switched on. */
  readonly enabled: boolean;
  readonly maxSeconds: number;
  readonly paidRunCapSeconds: number;
  readonly perApplication: number;
  readonly concurrency: number;
  /** Provider test mode: a room is created, no face joins, nothing billed. */
  readonly testMode: boolean;
};

export const GATEQ_VIDEO_DEFAULTS: GateqVideoConfig = {
  enabled: false,
  maxSeconds: 480,
  paidRunCapSeconds: 180,
  // Lead 2026-10-15: a second go within the person's weekly allowance.
  perApplication: 2,
  concurrency: 2,
  testMode: true,
};

const positiveInt = (
  raw: string | undefined,
  fallback: number,
  max: number,
) => {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 && n <= max ? n : fallback;
};

/** From environment names; anything malformed keeps the safe default. */
export function gateqVideoConfigFrom(
  env: Readonly<Record<string, string | undefined>>,
): GateqVideoConfig {
  return {
    enabled: env["CQ_GATEQ_VIDEO_INTERVIEW"] === "1",
    maxSeconds: positiveInt(env["CQ_GATEQ_VIDEO_MAX_SECONDS"], 480, 3600),
    paidRunCapSeconds: positiveInt(
      env["CQ_GATEQ_VIDEO_PAID_RUN_CAP_SECONDS"],
      180,
      3600,
    ),
    perApplication: positiveInt(env["CQ_GATEQ_VIDEO_PER_APPLICATION"], 2, 10),
    concurrency: positiveInt(env["CQ_GATEQ_VIDEO_CONCURRENCY"], 2, 50),
    // Paid only when explicitly false, like CQ_TAVUS_TEST_MODE.
    testMode: env["CQ_GATEQ_VIDEO_TEST_MODE"] !== "false",
  };
}

/** The seconds a new session may last: the smaller of the two caps. */
export function effectiveMaxSeconds(config: GateqVideoConfig): number {
  return Math.min(config.maxSeconds, config.paidRunCapSeconds);
}

export type GateqVideoSessionRow = {
  readonly id: string;
  readonly tenantId: string;
  readonly applicationId: string;
  readonly status: "STARTING" | "LIVE" | "ENDED";
  readonly endedReason:
    | "APPLICANT_ENDED"
    | "CONTINUED_BY_TYPING"
    | "TIME_LIMIT"
    | "PROVIDER_FAILED"
    | "SWEPT"
    | null;
  readonly providerConversationId: string | null;
  readonly joinUrlSealed: string | null;
  readonly guestCredentialSealed: string;
  readonly maxSeconds: number;
  readonly createdAt: string;
  readonly endsAt: string;
  /** The provider answered and the room is joinable; null before. */
  readonly roomReadyAt: string | null;
  /** Q is in the room and the cap is running; null before. */
  readonly liveAt: string | null;
  /** The provider was asked for a room (it may bill from here); null before. */
  readonly providerRequestAt: string | null;
};

/** Why video is not offered right now; typing is always offered. */
export type GateqVideoUnavailableReason =
  | "NOT_OFFERED"
  /** B12: the gateway version the applicant applied under does not permit video. */
  | "NOT_PERMITTED"
  /** B12: the gateway organisation's paid video interviews are used up. */
  | "LIMIT_REACHED"
  | "SUBMITTED"
  | "APPLICATION_SESSIONS_USED"
  | "WEEKLY_ALLOWANCE_USED";

export type GateqVideoAllowance = {
  readonly weeklySessions: number;
  readonly remaining: number;
  readonly resetsAt: string;
};

export type GateqVideoSessionStore = {
  /**
   * Reserve a session under the application's row lock and a global lock:
   * refuses with ALLOWANCE when the application already used its sessions
   * and CONCURRENCY when too many sessions are open. Returns an existing
   * open session for the application instead of creating another.
   */
  readonly reserve: (input: {
    readonly id: string;
    readonly tenantId: string;
    readonly applicationId: string;
    readonly bridgeTokenHash: string;
    /** SHA-256 of the secret in the provider's callback URL. */
    readonly eventsTokenHash: string;
    readonly guestCredentialSealed: string;
    readonly maxSeconds: number;
    readonly perApplication: number;
    readonly concurrency: number;
  }) => Promise<
    | { readonly kind: "CREATED"; readonly row: GateqVideoSessionRow }
    | { readonly kind: "EXISTING"; readonly row: GateqVideoSessionRow }
    | { readonly kind: "ALLOWANCE" }
    | { readonly kind: "CONCURRENCY" }
    /** The person's shared weekly allowance (GateQ + Rehearsals) is spent. */
    | { readonly kind: "WEEKLY_ALLOWANCE" }
    /** The provider account's monthly safeguard would be exceeded. */
    | { readonly kind: "PLATFORM_LIMIT" }
  >;
  /** The applying person's shared weekly video allowance, if known. */
  readonly allowanceFor: (input: {
    readonly applicationId: string;
    readonly tenantId: string;
  }) => Promise<GateqVideoAllowance | null>;
  /**
   * The room is joinable: the session goes LIVE with its provisional end
   * (ready + join grace + cap, the hard stop) and no clock yet. Returns the
   * live row, or null when it was no longer starting.
   */
  readonly markLive: (input: {
    readonly id: string;
    readonly providerConversationId: string;
    readonly joinUrlSealed: string | null;
  }) => Promise<GateqVideoSessionRow | null>;
  /**
   * Q is in the room: the cap runs from now (at most ready + grace), once.
   * Null when the session is not live, already running, or past its end.
   */
  readonly markInRoom: (id: string) => Promise<GateqVideoSessionRow | null>;
  /**
   * Stamp the moment the provider is asked for a room, once, while the
   * session is starting and before its end: settlement bills from here,
   * never from our own earlier setup (live 2026-10-16: 93 s settled for
   * 84 s in the room). True only when this call stamped it; false means
   * the sweep closed (or is entitled to close) the session, so the
   * provider must not be asked (decision 116).
   */
  readonly markProviderRequest: (id: string) => Promise<boolean>;
  /**
   * Decision 116: close a stale starting session whose provider was never
   * asked (no stamp, no room, past its end), in one conditional update, so
   * a late start can no longer stamp it. Returns the closed row and its
   * application (for handing the plan unit back), or null when the
   * session was stamped or ended meanwhile.
   */
  readonly closeUnrequested: (id: string) => Promise<{
    readonly row: GateqVideoSessionRow;
    readonly application: InterviewApplicationRef;
  } | null>;
  readonly byEventsTokenHash: (
    hash: string,
  ) => Promise<GateqVideoSessionRow | null>;
  readonly end: (input: {
    readonly id: string;
    readonly reason: NonNullable<GateqVideoSessionRow["endedReason"]>;
    /** A room the provider made that was never marked live; recorded once. */
    readonly providerConversationId?: string | null;
  }) => Promise<GateqVideoSessionRow | null>;
  readonly openForApplication: (
    applicationId: string,
  ) => Promise<GateqVideoSessionRow | null>;
  /** Sessions this application has ever had (its allowance used). */
  readonly countForApplication: (applicationId: string) => Promise<number>;
  readonly byBridgeTokenHash: (
    hash: string,
  ) => Promise<GateqVideoSessionRow | null>;
  /** Open sessions whose end has passed, for the sweep. */
  readonly expired: (limit: number) => Promise<readonly GateqVideoSessionRow[]>;
};

/** The provider adapter (VideoProvider): never a raw SDK in domain code. */
export type GateqVideoProvider = {
  readonly createRoom: (input: {
    readonly sessionId: string;
    readonly maxSeconds: number;
    readonly testMode: boolean;
    /** Q's natural opening, from the canonical interview. */
    readonly greeting: string;
    /** The fund Q interviews for, for Q's tile; null when unknown. */
    readonly fund?: string | null | undefined;
    /** Where the provider sends each heard line, and the bearer it presents. */
    readonly bridge: { readonly path: string; readonly bearer: string };
    /** Added to the provider's own cap for the interviewer to join. */
    readonly joinGraceSeconds: number;
    /** Where the provider reports room events; the token is the proof. */
    readonly events: { readonly path: string; readonly token: string };
    /**
     * The applicant's language beyond English (any the registry offers);
     * null is English. The adapter runs the room in it when the video
     * provider lists it, and discloses in it where a hand-written line
     * exists; Q's lines come from the interview.
     */
    readonly language?: string | null | undefined;
  }) => Promise<{
    readonly conversationId: string;
    readonly joinUrl: string | null;
  }>;
  readonly endRoom: (conversationId: string) => Promise<void>;
};

export type GateqVideoSealer = {
  readonly seal: (plain: string) => string;
  readonly open: (sealed: string) => string;
};

export type GateqVideoRefusal =
  | "DISABLED"
  | "NOT_PERMITTED"
  | "LIMIT_REACHED"
  | "ALLOWANCE_EXHAUSTED"
  | "CONCURRENCY_LIMIT"
  | "PROVIDER_UNAVAILABLE";

export class GateqVideoRefusedError extends Error {
  readonly reason: GateqVideoRefusal;
  constructor(reason: GateqVideoRefusal) {
    super(`GateQ video interview refused: ${reason}`);
    this.name = "GateqVideoRefusedError";
    this.reason = reason;
  }
}

export type GateqVideoSessionView = {
  readonly id: string;
  readonly status: GateqVideoSessionRow["status"];
  readonly joinUrl: string | null;
  readonly endsAt: string;
  /** When Q joined and the cap began; null while Q is still joining. */
  readonly liveAt: string | null;
  readonly maxSeconds: number;
  readonly endedReason: GateqVideoSessionRow["endedReason"];
};

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** The plan unit's idempotency key: one unit per session it pays for. */
const planKeyOf = (sessionId: string) => `gateq-video-session:${sessionId}`;

export function createGateqVideoInterview(deps: {
  readonly config: GateqVideoConfig;
  readonly store: GateqVideoSessionStore;
  readonly provider: GateqVideoProvider | null;
  readonly sealer: GateqVideoSealer;
  readonly intake: Pick<IntakeService, "authorise" | "assertInterviewReady">;
  readonly conversation: Pick<ConversationService, "turn" | "openingFor">;
  readonly bridgePath: string;
  readonly eventsPath: string;
  /**
   * B12: the interview options of the version the applicant applied under
   * (absent: every mode permitted, as before).
   */
  readonly interviewOptions?: GateqInterviewOptionsPort | undefined;
  /**
   * B12: the gateway organisation's plan for paid video interviews
   * (absent: no plan meter, as before). Checked on availability; one unit
   * is consumed only when the applicant elects to start a new room, and
   * given back when the provider fails before a room exists.
   */
  readonly videoPlan?: GateqVideoPlanPort | undefined;
  /**
   * Decision 116: what the sweep did with a stale session's plan unit
   * (returned; kept because the provider may have billed; or a return
   * that failed). For the operator's log only.
   */
  readonly onSweptUnit?:
    | ((event: {
        readonly kind: "RETURNED" | "KEPT" | "RETURN_FAILED";
        readonly sessionId: string;
        readonly tenantId: string;
      }) => void)
    | undefined;
  /** The fund's public display name, for Q's tile (never authority). */
  readonly fundFor?:
    ((gatewayId: string) => Promise<string | null>) | undefined;
  readonly now?: (() => number) | undefined;
  /** Timers for the end at the cap (tests drive them). */
  readonly setTimer?:
    | ((run: () => void, ms: number) => { readonly cancel: () => void })
    | undefined;
}) {
  const now = deps.now ?? (() => Date.now());
  const setTimer =
    deps.setTimer ??
    ((run: () => void, ms: number) => {
      const handle = setTimeout(run, ms);
      handle.unref();
      return { cancel: () => clearTimeout(handle) };
    });
  /** One end-at-cap timer per open session in this process. */
  const capTimers = new Map<string, { readonly cancel: () => void }>();
  const view = (row: GateqVideoSessionRow): GateqVideoSessionView => ({
    id: row.id,
    status: row.status,
    joinUrl:
      row.status === "LIVE" &&
      row.joinUrlSealed !== null &&
      Date.parse(row.endsAt) > now()
        ? deps.sealer.open(row.joinUrlSealed)
        : null,
    endsAt: row.endsAt,
    liveAt: row.liveAt,
    maxSeconds: row.maxSeconds,
    endedReason: row.endedReason,
  });

  /** Start the cap now if it has not started; the row as it then stands. */
  const inRoom = async (
    row: GateqVideoSessionRow,
  ): Promise<GateqVideoSessionRow> => {
    if (row.status !== "LIVE" || row.liveAt !== null) return row;
    const started = await deps.store.markInRoom(row.id);
    if (started === null) return row;
    scheduleCap(started);
    return started;
  };

  const endRow = async (
    row: GateqVideoSessionRow,
    reason: NonNullable<GateqVideoSessionRow["endedReason"]>,
  ) => {
    // Provider first: an open paid room is the costly failure. A failed
    // end leaves the row open for the sweep to retry, never forgotten.
    if (row.providerConversationId !== null && deps.provider !== null)
      await deps.provider.endRoom(row.providerConversationId);
    const ended = await deps.store.end({ id: row.id, reason });
    if (ended !== null) {
      capTimers.get(row.id)?.cancel();
      capTimers.delete(row.id);
    }
    return ended;
  };

  /**
   * Whether this applicant may start, and if not, why (so the person is
   * told plainly rather than finding the offer gone).
   */
  const availability = async (
    token: string,
  ): Promise<{
    readonly available: boolean;
    readonly reason: GateqVideoUnavailableReason | null;
  }> => {
    if (!deps.config.enabled || deps.provider === null)
      return { available: false, reason: "NOT_OFFERED" };
    const guest = await deps.intake.authorise(token);
    if (guest.application.status === "SUBMITTED")
      return { available: false, reason: "SUBMITTED" };
    const options = await interviewOptionsOf(
      deps.interviewOptions,
      guest.application,
    );
    if (!options.permitted.includes("VIDEO"))
      return { available: false, reason: "NOT_PERMITTED" };
    // Live 2026-10-15: the offer stayed up after the allowance was spent,
    // so the button led only to a refusal. A used allowance is no offer.
    if (
      (await deps.store.countForApplication(guest.application.id)) >=
      deps.config.perApplication
    )
      return { available: false, reason: "APPLICATION_SESSIONS_USED" };
    const allowance = await deps.store.allowanceFor({
      applicationId: guest.application.id,
      tenantId: guest.application.tenantId,
    });
    if (allowance !== null && allowance.remaining <= 0)
      return { available: false, reason: "WEEKLY_ALLOWANCE_USED" };
    // The plan last: a used-up plan is no offer, so the applicant is shown
    // voice or typing instead of a button that only leads to a refusal.
    if (deps.videoPlan !== undefined) {
      // A failed plan read is no offer (fail closed), not an error page.
      const plan = await deps.videoPlan
        .check(guest.application)
        .catch(() => null);
      if (plan === null) return { available: false, reason: "NOT_OFFERED" };
      if (!plan.allowed) return { available: false, reason: "LIMIT_REACHED" };
    }
    return { available: true, reason: null };
  };

  /**
   * End the room at its cap, not at the next sweep (which stays the
   * backstop after a restart): the room must not outlive the applicant's
   * time by up to a sweep interval. Rescheduled when the end moves
   * earlier (Q joined); a session already ended is left alone.
   */
  const scheduleCap = (row: GateqVideoSessionRow) => {
    capTimers.get(row.id)?.cancel();
    if (row.status !== "LIVE") return;
    const ms = Math.max(0, Date.parse(row.endsAt) - now());
    capTimers.set(
      row.id,
      setTimer(() => {
        capTimers.delete(row.id);
        void (async () => {
          const open = await deps.store.openForApplication(row.applicationId);
          if (open === null || open.id !== row.id) return;
          if (Date.parse(open.endsAt) > now()) {
            scheduleCap(open);
            return;
          }
          await endRow(open, "TIME_LIMIT");
        })().catch(() => undefined);
      }, ms),
    );
  };

  return {
    /** Sessions one application may have, for the offer's wording. */
    perApplication: deps.config.perApplication,
    availability,
    /** Whether this applicant may start (the lobby's question). */
    available: async (token: string): Promise<boolean> =>
      (await availability(token)).available,

    /** The person's shared weekly video allowance, for the offer's wording. */
    allowance: async (token: string): Promise<GateqVideoAllowance | null> => {
      if (!deps.config.enabled || deps.provider === null) return null;
      const guest = await deps.intake.authorise(token);
      return deps.store.allowanceFor({
        applicationId: guest.application.id,
        tenantId: guest.application.tenantId,
      });
    },

    start: async (input: {
      readonly token: string;
      readonly correlationId: string;
      /** The applicant's language (BCP 47), a presentation hint only. */
      readonly locale?: string | undefined;
    }): Promise<GateqVideoSessionView> => {
      if (!deps.config.enabled || deps.provider === null)
        throw new GateqVideoRefusedError("DISABLED");
      const guest = await deps.intake.authorise(input.token);
      if (guest.application.status === "SUBMITTED")
        throw new IntakeRefusedError("ALREADY_SUBMITTED");
      // Contact confirmation and recovery rules are the typed interview's.
      await deps.intake.assertInterviewReady(input.token);
      // B12: only a mode the published version permits (server-side; the
      // offer being hidden is not the check).
      const options = await interviewOptionsOf(
        deps.interviewOptions,
        guest.application,
      );
      if (!options.permitted.includes("VIDEO"))
        throw new GateqVideoRefusedError("NOT_PERMITTED");
      const sessionId = randomUUID();
      const bearer = randomBytes(32).toString("base64url");
      const eventsToken = randomBytes(32).toString("base64url");
      const guestCredentialSealed = deps.sealer.seal(input.token);
      // B12: the paid unit, taken only now that the applicant has elected
      // to start, keyed by the session it pays for (a retried consume is
      // the same unit). A reconnect to an open room takes nothing.
      const plan = deps.videoPlan;
      const planKey = planKeyOf(sessionId);
      if (plan !== undefined) {
        const open = await deps.store.openForApplication(guest.application.id);
        if (open !== null) return view(open);
        const taken = await plan.consume({
          application: guest.application,
          idempotencyKey: planKey,
        });
        if (!taken.allowed) throw new GateqVideoRefusedError("LIMIT_REACHED");
      }
      const givePlanBack = async (reason: string) => {
        if (plan === undefined) return;
        await plan
          .release({
            application: guest.application,
            idempotencyKey: planKey,
            reason,
          })
          .catch(() => undefined);
      };
      const reserved = await deps.store
        .reserve({
          id: sessionId,
          tenantId: guest.application.tenantId,
          applicationId: guest.application.id,
          bridgeTokenHash: sha256(bearer),
          eventsTokenHash: sha256(eventsToken),
          guestCredentialSealed,
          maxSeconds: effectiveMaxSeconds(deps.config),
          perApplication: deps.config.perApplication,
          concurrency: deps.config.concurrency,
        })
        .catch(async (error: unknown) => {
          await givePlanBack("video session not reserved");
          throw error;
        });
      // No new room: the unit taken for one is given back.
      if (reserved.kind !== "CREATED")
        await givePlanBack(`video session ${reserved.kind.toLowerCase()}`);
      if (reserved.kind === "ALLOWANCE")
        throw new GateqVideoRefusedError("ALLOWANCE_EXHAUSTED");
      if (reserved.kind === "CONCURRENCY")
        throw new GateqVideoRefusedError("CONCURRENCY_LIMIT");
      if (reserved.kind === "WEEKLY_ALLOWANCE")
        throw new GateqVideoRefusedError("ALLOWANCE_EXHAUSTED");
      // The account's monthly safeguard: fail closed, typing carries on.
      if (reserved.kind === "PLATFORM_LIMIT")
        throw new GateqVideoRefusedError("PROVIDER_UNAVAILABLE");
      // A reconnect or retry: the same session and clock, never a new room.
      if (reserved.kind === "EXISTING") return view(reserved.row);
      const row = reserved.row;
      // Set once the provider has made a room: from then on it may be billed.
      let createdConversationId: string | null = null;
      try {
        const greeting = await deps.conversation.openingFor({
          token: input.token,
          channel: "voice",
          correlationId: input.correlationId,
          ...(input.locale === undefined ? {} : { locale: input.locale }),
        });
        const fund =
          deps.fundFor === undefined
            ? null
            : await deps.fundFor(guest.application.gatewayId).catch(() => null);
        // From here the provider may bill: settlement counts from now.
        // Decision 116: only while still starting and unswept (one short
        // conditional update, committed before the provider call). A sweep
        // that closed it has returned the unit; no room may follow.
        if (!(await deps.store.markProviderRequest(row.id)))
          throw new Error("video session closed before the provider was asked");
        const room = await deps.provider.createRoom({
          sessionId: row.id,
          fund,
          maxSeconds: row.maxSeconds,
          testMode: deps.config.testMode,
          greeting,
          bridge: { path: deps.bridgePath, bearer },
          joinGraceSeconds: GATEQ_VIDEO_JOIN_GRACE_SECONDS,
          events: { path: deps.eventsPath, token: eventsToken },
          language: nonEnglish(supportedLanguageOf(input.locale)),
        });
        createdConversationId = room.conversationId;
        const joinUrlSealed =
          room.joinUrl === null ? null : deps.sealer.seal(room.joinUrl);
        const live = await deps.store.markLive({
          id: row.id,
          providerConversationId: room.conversationId,
          joinUrlSealed,
        });
        if (live === null) throw new Error("video session no longer starting");
        scheduleCap(live);
        return view(live);
      } catch {
        // The allowance is spent by the attempt (no retry-to-mint), the
        // row is closed, and the applicant carries on by typing. A room the
        // provider made before saving failed is ended, and its id recorded
        // on the closed row, so the usage ledger counts it in full rather
        // than releasing it: the ledger must never under-count billing.
        if (createdConversationId !== null)
          await deps.provider
            .endRoom(createdConversationId)
            .catch(() => undefined);
        // B12: no room was ever made, so nothing was billed: the plan's
        // unit goes back. A room that existed keeps its unit (it may bill).
        else await givePlanBack("video provider failed before the room opened");
        await deps.store
          .end({
            id: row.id,
            reason: "PROVIDER_FAILED",
            providerConversationId: createdConversationId,
          })
          .catch(() => null);
        throw new GateqVideoRefusedError("PROVIDER_UNAVAILABLE");
      }
    },

    current: async (token: string): Promise<GateqVideoSessionView | null> => {
      const guest = await deps.intake.authorise(token);
      const row = await deps.store.openForApplication(guest.application.id);
      return row === null ? null : view(row);
    },

    end: async (input: {
      readonly token: string;
      readonly continueByTyping: boolean;
    }): Promise<GateqVideoSessionView | null> => {
      const guest = await deps.intake.authorise(input.token);
      const row = await deps.store.openForApplication(guest.application.id);
      if (row === null) return null;
      const ended = await endRow(
        row,
        input.continueByTyping ? "CONTINUED_BY_TYPING" : "APPLICANT_ENDED",
      );
      return ended === null ? null : view(ended);
    },

    /**
     * One heard line from the provider. The bearer proves the session;
     * the applicant's own sealed credential authorises the canonical turn,
     * so the bridge can never reach wider than that application. The
     * provider's utterance id makes a redelivered line the same turn.
     */
    bridgeTurn: async (input: {
      readonly bearer: string;
      readonly utterance: string;
      readonly utteranceId: string;
      readonly correlationId: string;
    }): Promise<
      | { readonly kind: "REPLY"; readonly reply: string }
      | { readonly kind: "CLOSED" }
      | { readonly kind: "UNKNOWN_SESSION" }
    > => {
      if (input.bearer.length < 32) return { kind: "UNKNOWN_SESSION" };
      const row = await deps.store.byBridgeTokenHash(sha256(input.bearer));
      if (row === null) return { kind: "UNKNOWN_SESSION" };
      if (row.status !== "LIVE" || Date.parse(row.endsAt) <= now())
        return { kind: "CLOSED" };
      // Q heard a line, so Q is in the room: the clock runs, whether or
      // not the provider's joined event arrived first.
      await inRoom(row).catch(() => row);
      const text = input.utterance.trim().slice(0, 4000);
      if (text === "") return { kind: "REPLY", reply: "" };
      const id = sha256(`${row.id}:${input.utteranceId}`).slice(0, 40);
      const result: ApplicantTurnResult = await deps.conversation.turn({
        token: deps.sealer.open(row.guestCredentialSealed),
        message: text,
        clientTurnId: `video-${id}`,
        channel: "voice",
        correlationId: input.correlationId,
      });
      return { kind: "REPLY", reply: result.reply };
    },

    /**
     * One room event from the provider (its callback). The token in the
     * callback URL proves the session; only "the replica joined" means
     * anything, and it can only start the clock (the end moves earlier,
     * never later). Everything else is acknowledged and ignored.
     */
    providerEvent: async (input: {
      readonly token: string;
      readonly eventType: string;
      readonly conversationId: string | null;
    }): Promise<
      | { readonly kind: "ACCEPTED"; readonly liveAt: string | null }
      | { readonly kind: "UNKNOWN_SESSION" }
    > => {
      if (input.token.length < 32) return { kind: "UNKNOWN_SESSION" };
      const row = await deps.store.byEventsTokenHash(sha256(input.token));
      if (row === null) return { kind: "UNKNOWN_SESSION" };
      if (
        input.eventType !== "system.replica_joined" ||
        (input.conversationId !== null &&
          input.conversationId !== row.providerConversationId)
      )
        return { kind: "ACCEPTED", liveAt: row.liveAt };
      const after = await inRoom(row);
      return { kind: "ACCEPTED", liveAt: after.liveAt };
    },

    /**
     * Ends sessions past their end; safe to run on every replica.
     *
     * Decision 116: a start that took a plan unit and then died before
     * asking the provider leaves a starting session with no stamp. The
     * sweep closes it (conditionally, so an in-flight start that stamps
     * first wins and is left alone this pass) and hands the unit back,
     * keyed by the session, so a repeat sweep or the start's own hand-back
     * returns it once. A session whose provider WAS asked keeps its unit,
     * room or not: the provider may have billed.
     */
    sweep: async (
      limit = 20,
    ): Promise<{ ended: number; failed: number; returned: number }> => {
      let ended = 0;
      let failed = 0;
      let returned = 0;
      const report = (
        kind: "RETURNED" | "KEPT" | "RETURN_FAILED",
        row: GateqVideoSessionRow,
      ) => {
        try {
          deps.onSweptUnit?.({
            kind,
            sessionId: row.id,
            tenantId: row.tenantId,
          });
        } catch {
          // A log hook never stops the sweep.
        }
      };
      for (const row of await deps.store.expired(limit)) {
        try {
          if (
            row.status === "STARTING" &&
            row.providerRequestAt === null &&
            row.providerConversationId === null
          ) {
            const closed = await deps.store.closeUnrequested(row.id);
            // Stamped meanwhile: a start is asking the provider now. Leave
            // it; a later pass ends it with its unit kept.
            if (closed === null) continue;
            ended++;
            if (deps.videoPlan === undefined) continue;
            try {
              await deps.videoPlan.release({
                application: closed.application,
                idempotencyKey: planKeyOf(row.id),
                reason: "video session swept before the provider was asked",
              });
              returned++;
              report("RETURNED", row);
            } catch {
              failed++;
              report("RETURN_FAILED", row);
            }
            continue;
          }
          await endRow(row, row.status === "STARTING" ? "SWEPT" : "TIME_LIMIT");
          ended++;
          if (
            deps.videoPlan !== undefined &&
            row.status === "STARTING" &&
            row.providerConversationId === null
          )
            report("KEPT", row);
        } catch {
          failed++;
        }
      }
      return { ended, failed, returned };
    },
  };
}

export type GateqVideoInterview = ReturnType<typeof createGateqVideoInterview>;
