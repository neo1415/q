import { createHash } from "node:crypto";
import type { Server as HttpServer } from "node:http";

import type { EntitlementService } from "@capital-q/billing";
import type { DatabaseExecutor, TransactionManager } from "@capital-q/database";
import {
  GATEQ_VIDEO_BRIDGE_PATH,
  GATEQ_VIDEO_EVENTS_PATH,
  GATEQ_VOICE_BRIDGE_PATH,
  GATEQ_VOICE_WS_PATH,
} from "@capital-q/contracts";
import type {
  GateQService,
  Gateway,
  GatewayId,
  GatewayVersion,
  GatewayVersionId,
} from "@capital-q/gateq";
import {
  createGateqInterviewModes,
  createGateqVideoInterview,
  createGateqVoiceInterview,
  createPostgresGateqVideoSessions,
  createPostgresGateqVoiceSessions,
  gateqVideoConfigFrom,
  gateqVoiceConfigFrom,
} from "@capital-q/gateq-intake";
import {
  createTavusKeyPool,
  createTokenCipher,
  SecretToken,
  tavusKeysFrom,
} from "@capital-q/integrations";
import type { createLogger } from "@capital-q/observability";

import { createGateqInterviewPorts } from "../gateq/interview-plan.js";
import { createTavusGateqVideoProvider } from "../gateq/video-provider.js";
import { createGateqDialBackHandlers } from "../gateq/voice-dial-back.js";
import { createDeepgramGateqVoiceProvider } from "../gateq/voice-provider.js";
import { createElevenLabsGateqVoice } from "../gateq/voice-providers/elevenlabs.js";
import { selectGateqVoiceProvider } from "../gateq/voice-providers/select.js";

/**
 * The GateQ interviews (C3 video, the voice-only line, and B12's interview
 * options and modes), composed from the API's process: moved out of
 * main.ts (W3-A debt guard) with the same behaviour. Authority stays where
 * it was: the guest credential for the applicant, the application's own
 * gateway version for the permitted modes, and the gateway organisation's
 * plan for paid video.
 */
export type GateqInterviewsDependencies = {
  readonly env: NodeJS.ProcessEnv;
  readonly sql: DatabaseExecutor;
  readonly transactions: TransactionManager;
  readonly logger: ReturnType<typeof createLogger>;
  /** The applicant surface; the voice line takes the same intake. */
  readonly apply: {
    readonly intake: Parameters<typeof createGateqVideoInterview>[0]["intake"] &
      Parameters<typeof createGateqInterviewModes>[0]["intake"];
    readonly conversation: Parameters<
      typeof createGateqVideoInterview
    >[0]["conversation"];
  };
  readonly gateways: {
    readonly findById: (id: GatewayId) => Promise<Gateway | null>;
  };
  readonly versions: {
    readonly findById: (id: GatewayVersionId) => Promise<GatewayVersion | null>;
  };
  readonly gateq: Pick<GateQService, "publicGateway">;
  readonly entitlements?:
    Pick<EntitlementService, "check" | "consume" | "release"> | undefined;
};

type Ports = ReturnType<typeof createGateqInterviewPorts>;

/**
 * C3: the GateQ video interview. Off unless CQ_GATEQ_VIDEO_INTERVIEW=1,
 * a Tavus key, this API's public URL and a 32-byte seal key are all
 * configured; otherwise the service answers "not available" and typing is
 * the interview. Limits come from CQ_GATEQ_VIDEO_* (lead defaults).
 */
function composeGateqVideo(deps: GateqInterviewsDependencies, ports: Ports) {
  const { env, logger } = deps;
  const config = gateqVideoConfigFrom(env);
  const keys = tavusKeysFrom({
    CQ_TAVUS_API_KEYS: env["CQ_TAVUS_API_KEYS"],
    TAVUS_API_KEY: env["TAVUS_API_KEY"],
  });
  // This API's own public origin (the provider calls the bridge here).
  const publicBaseUrl = (env["API_PUBLIC_URL"]?.trim() ?? "").replace(
    /\/+$/u,
    "",
  );
  const sealKey = env["CQ_GATEQ_VIDEO_SEAL_KEY"]?.trim() ?? "";
  const cipher = (() => {
    try {
      return sealKey === "" ? null : createTokenCipher(sealKey);
    } catch {
      return null;
    }
  })();
  const provider =
    config.enabled && keys.length > 0 && publicBaseUrl !== "" && cipher !== null
      ? createTavusGateqVideoProvider({
          pool: createTavusKeyPool({
            keys,
            onKeyFailure: ({ keyIndex, kind, status }) => {
              logger.warn(
                { keyIndex, kind, status },
                "gateq video: Tavus account refused",
              );
            },
          }),
          publicBaseUrl,
          faceId: env["CQ_GATEQ_VIDEO_FACE_ID"]?.trim() || "rdd4c86e5e1a",
          keyCount: keys.length,
        })
      : null;
  const BOUND = "gateq-video.v1";
  const interview = createGateqVideoInterview({
    config,
    store: createPostgresGateqVideoSessions({
      sql: deps.sql,
      transactions: deps.transactions,
    }),
    provider,
    sealer: {
      seal: (plain) => {
        if (cipher === null) throw new Error("gateq video seal key missing");
        return cipher.encrypt(new SecretToken(plain), BOUND).toString("base64");
      },
      open: (sealed) => {
        if (cipher === null) throw new Error("gateq video seal key missing");
        return cipher.decrypt(Buffer.from(sealed, "base64"), BOUND).reveal();
      },
    },
    intake: deps.apply.intake,
    conversation: deps.apply.conversation,
    bridgePath: GATEQ_VIDEO_BRIDGE_PATH,
    eventsPath: GATEQ_VIDEO_EVENTS_PATH,
    // B12: the version's permitted modes and the organisation's plan.
    interviewOptions: ports.options,
    videoPlan: ports.videoPlan,
    // Decision 116: a unit kept by the sweep (the provider was asked) or
    // a failed return is for the operator to reconcile.
    onSweptUnit: (event) => {
      if (event.kind === "RETURNED")
        logger.info(event, "gateq video: swept session's plan unit returned");
      else logger.warn(event, "gateq video: swept session's plan unit kept");
    },
    // Q's tile names the fund it interviews for (its public display name).
    fundFor: async (gatewayId) => {
      const gateway = await deps.gateways.findById(gatewayId as GatewayId);
      if (gateway === null) return null;
      return (
        (await deps.gateq.publicGateway(gateway.publicId))
          ?.organisationDisplayName ?? null
      );
    },
  });
  // Rooms past their deadline are ended even after a restart; the
  // provider's own max_call_duration is the backstop behind this.
  if (provider !== null) {
    setInterval(() => {
      void interview.sweep().catch(() => undefined);
    }, 30_000).unref();
  }
  return interview;
}

/**
 * Directive 2026-11-14 item 4: the GateQ voice-only interview. Off unless
 * CQ_GATEQ_VOICE_INTERVIEW=1, a speech provider and a 32-byte seal key are
 * configured; otherwise the service answers "not offered" and typing is
 * the interview. Limits come from CQ_GATEQ_VOICE_*.
 *
 * Owner directive 2026-11-14 (reuse the existing voice providers): Q's
 * ElevenLabs Speech Engine carries it by default (ELEVENLABS_API_KEY, the
 * key q-api already holds, and ELEVENLABS_GATEQ_SPEECH_ENGINE_ID); the
 * Deepgram agent only when CQ_GATEQ_VOICE_PROVIDER=deepgram says so.
 *
 * The voice line's dial-back channel is attached to the HTTP server once
 * it listens (the Speech Engine connects to it), only when ElevenLabs
 * carries the interview.
 */
function composeGateqVoice(deps: GateqInterviewsDependencies, ports: Ports) {
  const { env, logger } = deps;
  const voiceConfig = gateqVoiceConfigFrom(env);
  const choice = selectGateqVoiceProvider(env);
  // Its own seal key when given, else the video interview's: the sealed
  // guest credential is bound to this purpose either way.
  const sealKey =
    env["CQ_GATEQ_VOICE_SEAL_KEY"]?.trim() ||
    (env["CQ_GATEQ_VIDEO_SEAL_KEY"]?.trim() ?? "");
  const cipher = (() => {
    try {
      return sealKey === "" ? null : createTokenCipher(sealKey);
    } catch {
      return null;
    }
  })();
  // Dial-back line bearers are derived under a secret of their own,
  // separated from the seal key by purpose; never sent anywhere.
  const lineSecret =
    sealKey === ""
      ? undefined
      : createHash("sha256")
          .update(`gateq-voice-line-secret.v1:${sealKey}`)
          .digest("base64url");
  const usable = voiceConfig.enabled && cipher !== null;
  const elevenLabs =
    usable && choice.kind === "elevenlabs"
      ? createElevenLabsGateqVoice({
          apiKey: choice.apiKey,
          speechEngineId: choice.speechEngineId,
        })
      : null;
  const provider =
    elevenLabs !== null
      ? elevenLabs.provider
      : usable && choice.kind === "deepgram"
        ? createDeepgramGateqVoiceProvider({
            apiKey: choice.apiKey,
            publicBaseUrl: choice.publicBaseUrl,
          })
        : null;
  if (voiceConfig.enabled)
    logger.info(
      {
        gateqVoiceProvider: provider === null ? "none" : choice.kind,
        ...(choice.kind === "none" ? { missing: choice.missing } : {}),
        sealKey: cipher === null ? "missing" : "configured",
      },
      "gateq voice interview provider",
    );
  const BOUND = "gateq-voice.v1";
  const interview = createGateqVoiceInterview({
    config: voiceConfig,
    lineSecret,
    store: createPostgresGateqVoiceSessions({
      sql: deps.sql,
      transactions: deps.transactions,
    }),
    provider,
    sealer: {
      seal: (plain) => {
        if (cipher === null) throw new Error("gateq voice seal key missing");
        return cipher.encrypt(new SecretToken(plain), BOUND).toString("base64");
      },
      open: (sealed) => {
        if (cipher === null) throw new Error("gateq voice seal key missing");
        return cipher.decrypt(Buffer.from(sealed, "base64"), BOUND).reveal();
      },
    },
    intake: deps.apply.intake,
    conversation: deps.apply.conversation,
    bridgePath: GATEQ_VOICE_BRIDGE_PATH,
    interviewOptions: ports.options,
  });
  // Sessions past their end are closed even after a restart; the bridge
  // already refuses every line after the end.
  if (provider !== null) {
    setInterval(() => {
      void interview.sweep().catch(() => undefined);
    }, 30_000).unref();
  }
  let attachChannel: ((server: HttpServer) => void) | undefined;
  if (elevenLabs !== null) {
    const handlers = createGateqDialBackHandlers({ voice: interview, logger });
    attachChannel = (server) => {
      const channel = elevenLabs.attach(server, GATEQ_VOICE_WS_PATH, handlers);
      server.once("close", () => {
        void channel.close().catch(() => undefined);
      });
    };
  }
  return { interview, attachChannel };
}

/**
 * B12: interview options from the application's own gateway version, and
 * the gateway organisation's plan for paid video interviews; then the
 * video and voice interviews and the applicant's modes over both.
 */
export function composeGateqInterviews(deps: GateqInterviewsDependencies) {
  const ports = createGateqInterviewPorts({
    gateways: deps.gateways,
    versions: deps.versions,
    entitlements: deps.entitlements,
  });
  const video = composeGateqVideo(deps, ports);
  const voice = composeGateqVoice(deps, ports);
  return {
    video,
    voice: voice.interview,
    /** Attach the voice line's dial-back channel once the server listens. */
    attachVoiceChannel: voice.attachChannel,
    modes: createGateqInterviewModes({
      intake: deps.apply.intake,
      options: ports.options,
      video,
      voice: voice.interview,
    }),
  };
}
