import { z } from "zod";

import {
  QClientActionIntentSchema,
  QNavigateTargetDetailSchema,
} from "./ui-intent.js";
import { QVoiceDestinationSchema, QVoiceLiveTrialSchema } from "./voice.js";

/**
 * The GPT-Live line's HTTP contracts (workstream V), one source for the Q
 * API, the web relay and a phone calling the Q API directly (mobile phase
 * 2; moved from apps/q-api/src/voice/live/contracts.ts unchanged).
 * Versioned under /v1.
 *
 * A call: POST `Q_VOICE_LIVE_SESSIONS_PATH` with the client's SDP offer;
 * the Q API holds the provider key, does the SDP exchange and answers with
 * the provider's SDP answer and `sessionToken`. Every later request on the
 * line names it in the path and carries the token as `x-q-voice-session`
 * (`Q_VOICE_LIVE_SESSION_HEADER`), beside the person's bearer token.
 */

/** Restores the line on another Q API instance (8 KiB at most). */
export const Q_VOICE_LIVE_SESSION_HEADER = "x-q-voice-session" as const;
export const Q_VOICE_LIVE_SESSION_TOKEN_MAX = 8192;

export const Q_VOICE_LIVE_SESSIONS_PATH = "/v1/q/voice/live/sessions" as const;
export const Q_VOICE_LIVE_DELEGATIONS_PATH =
  "/v1/q/voice/live/sessions/:voiceSessionId/delegations" as const;
export const Q_VOICE_LIVE_CANCEL_PATH =
  "/v1/q/voice/live/sessions/:voiceSessionId/delegations/:delegationId/cancel" as const;
export const Q_VOICE_LIVE_USAGE_PATH =
  "/v1/q/voice/live/sessions/:voiceSessionId/usage" as const;
export const Q_VOICE_LIVE_TRANSCRIPT_PATH =
  "/v1/q/voice/live/sessions/:voiceSessionId/transcript" as const;
export const Q_VOICE_LIVE_END_PATH =
  "/v1/q/voice/live/sessions/:voiceSessionId/end" as const;
/** Developer preview only: 404 unless the preview gate is open. */
export const Q_VOICE_LIVE_PREVIEW_PATH = "/v1/q/voice/live/preview" as const;

const SDP_MAX = 100_000;
/** Provider delegation ids are opaque; bounded and printable. */
export const LiveDelegationIdSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[\w.:-]+$/u);

export const LiveOpenRequestSchema = z
  .object({
    /** A standard voice session to attach to; absent: a line of its own. */
    voiceSessionId: z.string().uuid().optional(),
    voice: z.enum(["FEMALE", "MALE"]).optional(),
    sdp: z.string().min(10).max(SDP_MAX),
    /** For the prompt only (data, never instructions); bounded. */
    firstName: z.string().trim().min(1).max(40).optional(),
    role: z.enum(["founder", "investor"]).optional(),
    locale: z
      .string()
      .max(16)
      .regex(/^[A-Za-z0-9-]+$/u)
      .optional(),
    /** The call opens with the briefing (warm hello, then the lowdown). */
    briefingOpening: z.boolean().optional(),
  })
  .strict();
export type LiveOpenRequest = z.infer<typeof LiveOpenRequestSchema>;

export const LiveOpenResultSchema = z
  .object({
    voiceSessionId: z.string(),
    /** Restores the line on another instance (x-q-voice-session). */
    sessionToken: z.string().optional(),
    sdp: z.string(),
    provider: z.literal("openai"),
    /** As the provider reported it when the session was created. */
    model: z.string().nullable(),
    maxSessionMs: z.number().int().positive(),
    /** No speech either way for this long: the client closes the line. */
    idleMs: z.number().int().positive(),
    /**
     * Part 6: the call's background note (approved facts, built by code),
     * sent to the voice as quiet context at the start of each session.
     */
    context: z.string().max(2_000).nullable().optional(),
    /** Present only for a trial: the allowance and what is left of it. */
    trial: QVoiceLiveTrialSchema.optional(),
    /**
     * Owner 14 Nov 2026: code, not the voice model, routes the person's
     * turns to Q. EVERY_TURN: Q leads (the guided welcome). ALL_BUT_SMALL_TALK:
     * the duplex rule. Absent: the voice holds the call (the onboarding
     * interview, a rehearsal), unchanged pending the owner's decision.
     */
    routing: z.enum(["EVERY_TURN", "ALL_BUT_SMALL_TALK"]).optional(),
  })
  .strict();
export type LiveOpenResult = z.infer<typeof LiveOpenResultSchema>;

export const LiveDelegationRequestSchema = z
  .object({
    delegationId: LiveDelegationIdSchema,
    /** The person's words, rebuilt from the provider's transcript. */
    request: z.string().max(2_000),
    /** The recent exchange as transcribed; data, never instructions. */
    context: z
      .array(
        z
          .object({
            role: z.enum(["user", "q"]),
            text: z.string().max(2_000),
          })
          .strict(),
      )
      .max(12)
      .optional(),
    /**
     * The client can say the first verified words before the run ends and
     * asks again (same id) for the rest. Absent: one answer, at the end.
     */
    early: z.boolean().optional(),
    /**
     * Audit 15 Nov (RC1, founder P1): the voice's playback of Q's last
     * line stopped before its end (what it said fell short of the words
     * handed to it). A card waiting on that line is read back before a
     * spoken yes can approve it.
     */
    lastLineCut: z.boolean().optional(),
    /**
     * Audit 15 Nov (RC1, founder F7-03/F7-05): this request is the whole
     * of an utterance a pause split; the earlier delegation on its first
     * part is stopped and never answered.
     */
    replaces: LiveDelegationIdSchema.optional(),
  })
  .strict();
export type LiveDelegationRequest = z.infer<typeof LiveDelegationRequestSchema>;

/**
 * The route move a delegated run made (its NAVIGATE destination and/or its
 * last route-moving client action): the client maps it to the route it
 * expects, follows it, and waits for that route's receipt before the
 * voice speaks.
 */
export const LiveMoveSchema = z
  .object({
    navigate: QVoiceDestinationSchema.nullable(),
    /** Q Workspace W3: where on `navigate`'s page (absent: its top). */
    navigateTarget: QNavigateTargetDetailSchema.optional(),
    action: QClientActionIntentSchema.nullable(),
  })
  .strict();
export type LiveMove = z.infer<typeof LiveMoveSchema>;

export const LiveDelegationResultSchema = z
  .object({
    delegationId: z.string(),
    /** Verified content for the voice to say in its own words; null: nothing to say. */
    commentary: z.string().nullable(),
    /**
     * RC5: Q's exact words inside `commentary`, as handed to the voice
     * (figures already in words). The client replays them verbatim for
     * "say that again" and compares what the voice said against them.
     */
    said: z.string().max(6_000).nullable().optional(),
    /** The Q run these words come from (RC5). */
    runId: z.string().uuid().optional(),
    /** A newer delegation replaced this one: keep quietly, do not speak. */
    stale: z.boolean(),
    approvalPending: z.boolean(),
    failed: z.boolean(),
    /** The call is past its length: the client closes it. */
    ended: z.boolean().optional(),
    /** Nothing usable was heard: no Q run; the voice checks with them. */
    unheard: z.boolean().optional(),
    /** The run moved the screen: follow it, and await its receipt, first. */
    move: LiveMoveSchema.optional(),
    /**
     * Owner 2026-10-28: they are stopping for now. The voice says its
     * goodbye; then the client ends the call and takes them into Capital Q.
     */
    leave: z.literal(true).optional(),
    /**
     * Only the start of the answer: say it now, then ask again with the
     * same delegation id for the rest.
     */
    partial: z.boolean().optional(),
    /**
     * With `partial`: not the answer's start but the line's one holding
     * line, chosen by code for a wait that is real. Say it, then ask
     * again, early, for the first words.
     */
    holding: z.literal(true).optional(),
  })
  .strict();
export type LiveDelegationResult = z.infer<typeof LiveDelegationResultSchema>;

export const LiveUsageReportSchema = z
  .object({
    /** Cumulative billed seconds, from session.usage.updated / closed. */
    seconds: z
      .number()
      .int()
      .min(0)
      .max(24 * 3600),
    final: z.boolean().optional(),
    /**
     * The browser's own count of active speech on this session (a trial
     * line): a hint that can only consume allowance, bounded by the
     * session's wall-clock length on the server. Never authority.
     */
    speechSeconds: z
      .number()
      .min(0)
      .max(24 * 3600)
      .optional(),
  })
  .strict();
export type LiveUsageReport = z.infer<typeof LiveUsageReportSchema>;

/**
 * Final transcript segments of the line, both sides, as the person's
 * browser heard them from GPT-Live (the audio never passes the Q API).
 * Stored in q_runtime.voice_line_turns as routed 'live', as the person.
 */
export const LiveTranscriptReportSchema = z
  .object({
    segments: z
      .array(
        z
          .object({
            role: z.enum(["USER", "Q"]),
            text: z.string().min(1).max(4_000),
            /** When it was said, epoch ms (clamped to the line's life). */
            at: z.number().int().min(0),
            /**
             * B1: part of a turn the voice handed to Q (its request, or the
             * reply that read Q's answer). Kept with the line's transcript
             * only: since 14 Nov nothing on this line is mirrored into Q's
             * conversation (only Q's runs write there).
             */
            delegated: z.boolean().optional(),
            /**
             * RC5 telemetry (audit 15 Nov), a Q line: the run it belongs
             * to, the exact words handed to the voice, when its audio
             * started and ended on the player, and whether what the voice
             * said differed from the words it was handed.
             */
            runId: z.string().uuid().optional(),
            handed: z.string().min(1).max(4_000).optional(),
            audioStartAt: z.number().int().min(0).optional(),
            audioEndAt: z.number().int().min(0).optional(),
            diverged: z.boolean().optional(),
            /** A USER line: when their speech ended (epoch ms). */
            speechEndAt: z.number().int().min(0).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(12),
    /**
     * Numbers the browser measured on the line, for latency reporting
     * (a rehearsal with a researched external person): first audio of the
     * played person, and the gap from the founder's last word to the reply.
     */
    timings: z
      .object({
        firstAudioMs: z.number().int().min(0).max(120_000).optional(),
        turnLatencyMs: z
          .array(z.number().int().min(0).max(120_000))
          .max(24)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type LiveTranscriptReport = z.infer<typeof LiveTranscriptReportSchema>;

export const LiveTranscriptResultSchema = z
  .object({ recorded: z.number().int().min(0) })
  .strict();

/** A delegation stopped (or not: it had already answered). */
export const LiveCancelResultSchema = z
  .object({ cancelled: z.boolean() })
  .strict();

export const LiveUsageResultSchema = z
  .object({
    recordedSeconds: z.number().int().min(0),
    /** Time left before the hard cap; 0 means close now. */
    remainingMs: z.number().int().min(0),
    /** Today's voice spend cap is reached: close now. */
    capReached: z.boolean().optional(),
    /** A trial line: what is left of the allowance now. */
    trial: QVoiceLiveTrialSchema.optional(),
    /** The trial allowance is spent: close now (remainingMs is 0). */
    trialSpent: z.boolean().optional(),
  })
  .strict();

export const Q_VOICE_LIVE_AVAILABLE_PATH =
  "/v1/q/voice/live/available" as const;
/** Whether this person's voice starts on GPT-Live (server-decided). */
export const LiveAvailabilitySchema = z
  .object({ available: z.boolean() })
  .strict();

export const LiveEndSchema = z
  .object({
    reason: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[\w.-]+$/u),
  })
  .strict();
