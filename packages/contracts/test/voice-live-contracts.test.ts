import { describe, expect, it } from "vitest";

import {
  ArrivalBriefingRequestSchema,
  LiveCancelResultSchema,
  LiveDelegationIdSchema,
  LiveDelegationRequestSchema,
  LiveDelegationResultSchema,
  LiveEndSchema,
  LiveOpenRequestSchema,
  LiveOpenResultSchema,
  LiveTranscriptReportSchema,
  LiveUsageReportSchema,
  Q_ARRIVAL_BRIEFING_PATH,
  Q_VOICE_LIVE_DELEGATIONS_PATH,
  Q_VOICE_LIVE_SESSION_HEADER,
  Q_VOICE_LIVE_SESSIONS_PATH,
} from "../src/index.js";

/**
 * Mobile phase 2: the GPT-Live line's HTTP contracts are one source in
 * contracts (the Q API, the web relay and a phone), moved from the Q API
 * unchanged; and the arrival briefing's request.
 */

const SDP = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n";

describe("the live voice line's contracts", () => {
  it("keeps its paths and session header", () => {
    expect(Q_VOICE_LIVE_SESSIONS_PATH).toBe("/v1/q/voice/live/sessions");
    expect(Q_VOICE_LIVE_DELEGATIONS_PATH).toBe(
      "/v1/q/voice/live/sessions/:voiceSessionId/delegations",
    );
    expect(Q_VOICE_LIVE_SESSION_HEADER).toBe("x-q-voice-session");
  });

  it("opens a line with an SDP offer and nothing it does not know", () => {
    expect(
      LiveOpenRequestSchema.safeParse({ sdp: SDP, voice: "FEMALE" }).success,
    ).toBe(true);
    expect(LiveOpenRequestSchema.safeParse({ sdp: "short" }).success).toBe(
      false,
    );
    expect(
      LiveOpenRequestSchema.safeParse({ sdp: SDP, userId: "someone" }).success,
    ).toBe(false);
    expect(
      LiveOpenResultSchema.safeParse({
        voiceSessionId: "v1",
        sessionToken: "t",
        sdp: SDP,
        provider: "openai",
        model: null,
        maxSessionMs: 1_200_000,
        idleMs: 60_000,
        routing: "EVERY_TURN",
      }).success,
    ).toBe(true);
  });

  it("bounds delegations, usage, transcript and end", () => {
    expect(LiveDelegationIdSchema.safeParse("call_1.a:b-c").success).toBe(true);
    expect(LiveDelegationIdSchema.safeParse("no spaces").success).toBe(false);
    expect(
      LiveDelegationRequestSchema.safeParse({
        delegationId: "d1",
        request: "What needs me?",
        context: [{ role: "user", text: "hi" }],
      }).success,
    ).toBe(true);
    expect(
      LiveDelegationResultSchema.safeParse({
        delegationId: "d1",
        commentary: null,
        stale: false,
        approvalPending: false,
        failed: false,
        move: { navigate: null, action: null },
      }).success,
    ).toBe(true);
    expect(LiveUsageReportSchema.safeParse({ seconds: -1 }).success).toBe(
      false,
    );
    expect(LiveTranscriptReportSchema.safeParse({ segments: [] }).success).toBe(
      false,
    );
    expect(LiveEndSchema.safeParse({ reason: "hung up" }).success).toBe(false);
    expect(LiveCancelResultSchema.safeParse({ cancelled: true }).success).toBe(
      true,
    );
  });
});

describe("the arrival briefing's request", () => {
  it("carries only what the device remembers", () => {
    expect(Q_ARRIVAL_BRIEFING_PATH).toBe("/v1/q/arrival/briefing");
    expect(
      ArrivalBriefingRequestSchema.safeParse({
        since: null,
        browser: { seenMatches: null, dismissedHeld: [] },
        language: "pt-BR",
      }).success,
    ).toBe(true);
    for (const extra of [
      { since: null, userId: "x" },
      { since: null, browser: { tenantId: "x" } },
      { since: "yesterday" },
      { since: null, language: "en; drop" },
    ]) {
      expect(ArrivalBriefingRequestSchema.safeParse(extra).success).toBe(false);
    }
  });
});
