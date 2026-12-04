import {
  DEFAULT_GATEWAY_INTERVIEW_OPTIONS,
  type GatewayInterviewOptions,
  type GateqInterviewMode,
  type GateqInterviewModesDto,
  GateqInterviewModeUnavailableReasonSchema,
} from "@capital-q/contracts";

import type { Application } from "../contracts/index.js";
import type { IntakeService } from "../application/intake-service.js";

/**
 * B12 (directive 2026-11-13 §5): plan-based interview availability.
 *
 *   permitted (the investor's published version) ≠ available (services,
 *   session limits, the organisation's plan) ≠ chosen (the applicant)
 *
 * Every mode writes to the one canonical interview, so switching from
 * video to voice or typing never loses an answer. Typing is always
 * permitted and, until submission, always available.
 */

/** The application fields the ports may key on; nothing the applicant sent. */
export type InterviewApplicationRef = Pick<
  Application,
  "id" | "tenantId" | "gatewayId" | "gatewayVersionId"
>;

/**
 * The interview options of the gateway version this application applied
 * under (frozen at creation). Resolved server-side from the version row.
 */
export type GateqInterviewOptionsPort = (
  application: InterviewApplicationRef,
) => Promise<GatewayInterviewOptions>;

/**
 * The gateway organisation's plan entitlement for paid video interviews.
 * The billing account is the gateway's owning organisation, resolved by
 * the adapter from the gateway row — never from the applicant or a body.
 */
export type GateqVideoPlanPort = {
  /** May one more paid video interview start? Records nothing. */
  readonly check: (
    application: InterviewApplicationRef,
  ) => Promise<{ readonly allowed: boolean }>;
  /** Take one unit, once per idempotency key, refusing past the limit. */
  readonly consume: (input: {
    readonly application: InterviewApplicationRef;
    readonly idempotencyKey: string;
  }) => Promise<{ readonly allowed: boolean }>;
  /** Give the unit back: the provider never opened a room. */
  readonly release: (input: {
    readonly application: InterviewApplicationRef;
    readonly idempotencyKey: string;
    readonly reason: string;
  }) => Promise<void>;
};

/** Options for an application; a failed read is today's defaults. */
export async function interviewOptionsOf(
  port: GateqInterviewOptionsPort | undefined,
  application: InterviewApplicationRef,
): Promise<GatewayInterviewOptions> {
  return port === undefined
    ? DEFAULT_GATEWAY_INTERVIEW_OPTIONS
    : port(application);
}

type ModeStanding = {
  readonly available: boolean;
  /** The service's own reason; one the applicant DTO does not name is NOT_OFFERED. */
  readonly reason: string | null;
};

/**
 * The applicant's choice of modes now. `video` and `voice` answer their
 * own availability (null: that service is not composed here at all).
 */
export function createGateqInterviewModes(deps: {
  readonly intake: Pick<IntakeService, "authorise">;
  readonly options?: GateqInterviewOptionsPort | undefined;
  readonly video?:
    | { readonly availability: (token: string) => Promise<ModeStanding> }
    | undefined;
  readonly voice?:
    | { readonly availability: (token: string) => Promise<ModeStanding> }
    | undefined;
}) {
  return {
    modes: async (token: string): Promise<GateqInterviewModesDto> => {
      const guest = await deps.intake.authorise(token);
      const options = await interviewOptionsOf(deps.options, guest.application);
      const submitted = guest.application.status === "SUBMITTED";
      const standing = async (
        mode: GateqInterviewMode,
      ): Promise<GateqInterviewModesDto["modes"][number]> => {
        const permitted = options.permitted.includes(mode);
        if (!permitted)
          return { mode, permitted, available: false, reason: "NOT_PERMITTED" };
        if (submitted)
          return { mode, permitted, available: false, reason: "SUBMITTED" };
        if (mode === "TEXT")
          return { mode, permitted, available: true, reason: null };
        const service = mode === "VIDEO" ? deps.video : deps.voice;
        if (service === undefined)
          return { mode, permitted, available: false, reason: "NOT_OFFERED" };
        // A failed read is "not offered", never an error page: typing stays.
        const result = await service
          .availability(token)
          .catch((): ModeStanding => ({
            available: false,
            reason: "NOT_OFFERED",
          }));
        return {
          mode,
          permitted,
          available: result.available,
          reason: result.available
            ? null
            : (GateqInterviewModeUnavailableReasonSchema.safeParse(
                result.reason,
              ).data ?? "NOT_OFFERED"),
        };
      };
      const modes = await Promise.all([
        standing("TEXT"),
        standing("VOICE"),
        standing("VIDEO"),
      ]);
      const availableMode = (mode: GateqInterviewMode) =>
        modes.some((m) => m.mode === mode && m.available);
      const suggestedMode: GateqInterviewMode = availableMode(
        options.defaultMode,
      )
        ? options.defaultMode
        : availableMode("VOICE")
          ? "VOICE"
          : "TEXT";
      return { modes, defaultMode: options.defaultMode, suggestedMode };
    },
  };
}

export type GateqInterviewModes = ReturnType<typeof createGateqInterviewModes>;
