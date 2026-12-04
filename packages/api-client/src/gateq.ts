import { z } from "zod";

import {
  ApplicationTurnResponseSchema,
  ApplicationContactRequestSchema,
  ApplicationContactAccountRequestSchema,
  GATEQ_APPLY_CONTACT_ACCOUNT_PATH,
  type ApplicationContactAccountRequest,
  ApplicationContactResponseSchema,
  ApplicationContactConfirmResponseSchema,
  ApplicationTranscriptDtoSchema,
  ApplicationCoverageDtoSchema,
  ApplicationSummaryDtoSchema,
  GATEQ_APPLY_CONTACT_PATH,
  GATEQ_APPLY_INTERVIEW_OPEN_PATH,
  GATEQ_APPLY_CONTACT_CONFIRM_PATH,
  GATEQ_APPLY_TRANSCRIPT_PATH,
  GATEQ_APPLY_COVERAGE_PATH,
  GATEQ_APPLY_VIDEO_END_PATH,
  GATEQ_APPLY_VIDEO_PATH,
  GateqVideoStateDtoSchema,
  GATEQ_APPLY_VOICE_END_PATH,
  GATEQ_APPLY_VOICE_PATH,
  GateqVoiceStateDtoSchema,
  GATEQ_APPLY_SESSION_PATH,
  type ApplicationContactRequest,
  ApplicationAnswersResponseSchema,
  GATEQ_APPLY_ANSWERS_PATH,
  GATEQ_APPLY_MATERIALS_PATH,
  GATEQ_APPLY_MATERIALS_SELECTION_PATH,
  GATEQ_APPLY_SESSION_HEADER,
  ApplicationMaterialsSelectionDtoSchema,
  ShareApplicationMaterialsResponseSchema,
  type ApplicationAnswersRequest,
  GATEQ_APPLY_ACCOUNT_START_PATH,
  GATEQ_APPLY_START_PATH,
  GATEQ_APPLY_SUBMIT_PATH,
  GATEQ_APPLY_TURN_PATH,
  GATEQ_APPLY_VISITOR_HEADER,
  GATEQ_GATEWAY_LIVE_INTERVIEW_OPTIONS_PATH,
  GATEQ_OWN_GATEWAY_PATH,
  GATEQ_OWN_GATEWAY_POLICY_PATH,
  IDEMPOTENCY_KEY_HEADER,
  type PublishOwnGatewayPolicyRequest,
  GATEQ_GATEWAYS_PATH,
  gateqGatewayApplicationsPath,
  GatewayApplicationListDtoSchema,
  GATEQ_GATEWAY_PATH,
  GATEQ_GATEWAY_POLICY_EXTRACTIONS_PATH,
  GatewayAppearanceDtoSchema,
  GatewayBrandSuggestionDtoSchema,
  GatewayDtoSchema,
  type GatewayAppearanceRequest,
  GatewayPolicyDtoSchema,
  GatewayVersionDtoSchema,
  PolicyExtractionDtoSchema,
  type PolicyExtractionRequest,
  PublicGatewayDtoSchema,
  StartApplicationResponseSchema,
  SubmitApplicationResponseSchema,
  type GatewayDraftRequest,
  GATEQ_APPLY_INTERVIEW_MODES_PATH,
  GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH,
  GatewayInterviewOptionsDtoSchema,
  GateqInterviewModesDtoSchema,
  type GatewayInterviewOptionsRequest,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * GateQ (CQ-GATE-001/002). Configuration calls run as a member of the
 * investor organisation; the public gateway read and the applicant calls
 * are anonymous, carrying only the application's own session token.
 */

const GatewayListSchema = z
  .object({ gateways: z.array(GatewayDtoSchema) })
  .strict();

const path = (template: string, values: Record<string, string>): string =>
  Object.entries(values).reduce(
    (built, [key, value]) =>
      built.replace(`:${key}`, encodeURIComponent(value)),
    template,
  );

export function listGateways(
  session: ApiSession,
  investorOrganisationId: string,
) {
  return call(
    session,
    "GET",
    `${GATEQ_GATEWAYS_PATH}?investorOrganisationId=${encodeURIComponent(investorOrganisationId)}`,
    GatewayListSchema,
  );
}

export function createGateway(
  session: ApiSession,
  input: { readonly investorOrganisationId: string; readonly name: string },
) {
  return call(session, "POST", GATEQ_GATEWAYS_PATH, GatewayDtoSchema, {
    body: input,
  });
}

export function draftGatewayVersion(
  session: ApiSession,
  gatewayId: string,
  draft: GatewayDraftRequest,
) {
  return call(
    session,
    "POST",
    path("/v1/gateq/gateways/:gatewayId/versions", { gatewayId }),
    GatewayVersionDtoSchema,
    { body: draft },
  );
}

/** B6/B7: the gateway's accent colour and embed sites, for its settings. */
export function getGatewayAppearance(session: ApiSession, gatewayId: string) {
  return call(
    session,
    "GET",
    path("/v1/gateq/gateways/:gatewayId/appearance", { gatewayId }),
    GatewayAppearanceDtoSchema,
  );
}

/**
 * The gateway's saved logo for its own people, open or paused (the settings
 * preview); null when it has none or this person may not see it.
 */
export async function getGatewayAppearanceLogo(
  session: ApiSession,
  gatewayId: string,
): Promise<{
  readonly contentType: string | null;
  readonly bytes: Uint8Array;
} | null> {
  const doFetch = session.fetch ?? fetch;
  const response = await doFetch(
    `${session.baseUrl.replace(/\/$/u, "")}${path(
      "/v1/gateq/gateways/:gatewayId/appearance/logo",
      { gatewayId },
    )}`,
    {
      method: "GET",
      headers: {
        accept: "image/png,image/jpeg,image/svg+xml",
        authorization: `Bearer ${session.accessToken}`,
        ...(session.organisationId === undefined
          ? {}
          : { "x-organisation-id": session.organisationId }),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    },
  );
  if (!response.ok) return null;
  return {
    contentType: response.headers.get("content-type"),
    bytes: new Uint8Array(await response.arrayBuffer()),
  };
}

/** B6/B7: a new appearance revision (an admin of the organisation). */
export function setGatewayAppearance(
  session: ApiSession,
  gatewayId: string,
  input: GatewayAppearanceRequest,
) {
  return call(
    session,
    "PUT",
    path("/v1/gateq/gateways/:gatewayId/appearance", { gatewayId }),
    GatewayAppearanceDtoSchema,
    { body: input },
  );
}

/**
 * Brand from website: what the organisation's canonical website says about
 * its name, logo and colours (an admin). Nothing public changes.
 */
export function suggestGatewayBrand(session: ApiSession, gatewayId: string) {
  return call(
    session,
    "POST",
    path("/v1/gateq/gateways/:gatewayId/brand-suggestion", { gatewayId }),
    GatewayBrandSuggestionDtoSchema,
    { body: {} },
  );
}

/** Pause (DISABLED) or reopen (ACTIVE) the gateway (an admin). */
export function setGatewayStatus(
  session: ApiSession,
  gatewayId: string,
  status: "ACTIVE" | "DISABLED",
) {
  return call(
    session,
    "PUT",
    path("/v1/gateq/gateways/:gatewayId/status", { gatewayId }),
    GatewayDtoSchema,
    { body: { status } },
  );
}

/**
 * B12: a version's interview options and the organisation's video plan
 * standing. An older API answers 404 (the caller hides the section).
 */
export function getGatewayInterviewOptions(
  session: ApiSession,
  gatewayId: string,
  versionId: string,
) {
  return call(
    session,
    "GET",
    path(GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH, { gatewayId, versionId }),
    GatewayInterviewOptionsDtoSchema,
  );
}

/** B12: set a DRAFT's interview options (an admin). */
export function setGatewayInterviewOptions(
  session: ApiSession,
  gatewayId: string,
  versionId: string,
  input: GatewayInterviewOptionsRequest,
) {
  return call(
    session,
    "PUT",
    path(GATEQ_GATEWAY_INTERVIEW_OPTIONS_PATH, { gatewayId, versionId }),
    GatewayInterviewOptionsDtoSchema,
    { body: input },
  );
}

export function publishGatewayVersion(
  session: ApiSession,
  gatewayId: string,
  versionId: string,
) {
  return call(
    session,
    "POST",
    path("/v1/gateq/gateways/:gatewayId/versions/:versionId/publish", {
      gatewayId,
      versionId,
    }),
    GatewayVersionDtoSchema,
  );
}

export function listGatewayApplications(
  session: ApiSession,
  gatewayId: string,
) {
  return call(
    session,
    "GET",
    gateqGatewayApplicationsPath(gatewayId),
    GatewayApplicationListDtoSchema,
  );
}

/** Anonymous: a published gateway's public wording. */
export function getPublicGateway(baseUrl: string, publicId: string) {
  return call(
    { baseUrl, accessToken: "" },
    "GET",
    path("/v1/gateq/public/:publicId", { publicId }),
    PublicGatewayDtoSchema,
  );
}

/**
 * Anonymous: starts an application; the reply carries its session token.
 * `visitorAddress`: Capital Q's own web server names the visitor it starts
 * for (the API counts its per-visitor limit on it, and reads it only from
 * the private network); a direct caller leaves it out.
 */
export function startApplication(
  baseUrl: string,
  gatewayPublicId: string,
  mode?: "conversation" | "form",
  options: { readonly visitorAddress?: string | undefined } = {},
) {
  return call(
    { baseUrl, accessToken: "" },
    "POST",
    GATEQ_APPLY_START_PATH,
    StartApplicationResponseSchema,
    {
      body:
        mode === undefined ? { gatewayPublicId } : { gatewayPublicId, mode },
      ...(options.visitorAddress === undefined
        ? {}
        : {
            headers: {
              [GATEQ_APPLY_VISITOR_HEADER]: options.visitorAddress,
            },
          }),
    },
  );
}

/**
 * Opens the caller's own gateway (`gateway.open`): found or created, then
 * a first version published, all by the API. One key per press.
 */
export function openOwnGateway(session: ApiSession, idempotencyKey: string) {
  return call(session, "POST", GATEQ_OWN_GATEWAY_PATH, GatewayDtoSchema, {
    body: {},
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
  });
}

/** Publishes exactly the confirmed rules on their own gateway (`gateway.policy.publish`). */
export function publishOwnGatewayPolicy(
  session: ApiSession,
  input: PublishOwnGatewayPolicyRequest,
  idempotencyKey: string,
) {
  return call(session, "PUT", GATEQ_OWN_GATEWAY_POLICY_PATH, GatewayDtoSchema, {
    body: input,
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
  });
}

/**
 * The interview options applicants meet now
 * (`gateway.interview_options.publish`): the API copies the published
 * version with these options and publishes it.
 */
export function publishGatewayInterviewOptions(
  session: ApiSession,
  gatewayId: string,
  input: GatewayInterviewOptionsRequest,
  idempotencyKey: string,
) {
  return call(
    session,
    "PUT",
    path(GATEQ_GATEWAY_LIVE_INTERVIEW_OPTIONS_PATH, { gatewayId }),
    GatewayInterviewOptionsDtoSchema,
    {
      body: input,
      headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
    },
  );
}

/**
 * Live D5: a signed-in founder's start. Their own unsent draft at the
 * gateway is reopened rather than a new one made on every visit.
 */
export function startAccountApplication(
  session: ApiSession,
  gatewayPublicId: string,
  mode?: "conversation" | "form",
  options: { readonly reopenOnly?: boolean } = {},
) {
  return call(
    session,
    "POST",
    GATEQ_APPLY_ACCOUNT_START_PATH,
    StartApplicationResponseSchema,
    {
      body: {
        gatewayPublicId,
        ...(mode === undefined ? {} : { mode }),
        ...(options.reopenOnly === true ? { reopenOnly: true } : {}),
      },
    },
  );
}

/** F1: the GateQ form's answers; the engine's answer comes back. */
export function saveApplicationAnswers(
  baseUrl: string,
  sessionToken: string,
  answers: ApplicationAnswersRequest,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_ANSWERS_PATH,
    ApplicationAnswersResponseSchema,
    { body: answers },
  );
}

export function applicationTurn(
  baseUrl: string,
  sessionToken: string,
  input: { readonly message: string; readonly clientTurnId: string },
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_TURN_PATH,
    ApplicationTurnResponseSchema,
    { body: input },
  );
}

export function submitApplication(
  baseUrl: string,
  sessionToken: string,
  clientRequestId: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_SUBMIT_PATH,
    SubmitApplicationResponseSchema,
    { body: { clientRequestId } },
  );
}

/** The gateway's current published (or latest) policy, for its own members. */
export function getGatewayPolicy(session: ApiSession, gatewayId: string) {
  return call(
    session,
    "GET",
    path(GATEQ_GATEWAY_PATH, { gatewayId }),
    GatewayPolicyDtoSchema,
  );
}

/**
 * P7: read the investor's mandate into DRAFT criteria. Idempotent on the
 * request's own `clientRequestId`; nothing is published.
 */
export function extractGatewayPolicy(
  session: ApiSession,
  gatewayId: string,
  input: PolicyExtractionRequest,
) {
  return call(
    session,
    "POST",
    path(GATEQ_GATEWAY_POLICY_EXTRACTIONS_PATH, { gatewayId }),
    PolicyExtractionDtoSchema,
    { body: input },
  );
}

/** F1: a signed-in founder shares their own documents with an application. */
export function shareApplicationMaterials(
  session: ApiSession,
  input: {
    readonly sessionToken: string;
    readonly documentIds: readonly string[];
  },
) {
  return call(
    session,
    "POST",
    GATEQ_APPLY_MATERIALS_PATH,
    ShareApplicationMaterialsResponseSchema,
    { body: input },
  );
}

/** The signed-in founder's draft ticks for an application (null: none yet). */
export function getApplicationMaterialsSelection(
  session: ApiSession,
  sessionToken: string,
) {
  return call(
    session,
    "GET",
    GATEQ_APPLY_MATERIALS_SELECTION_PATH,
    ApplicationMaterialsSelectionDtoSchema,
    { headers: { [GATEQ_APPLY_SESSION_HEADER]: sessionToken } },
  );
}

/** Replaces the draft ticks; shares nothing (Send does, after review). */
export function saveApplicationMaterialsSelection(
  session: ApiSession,
  input: {
    readonly sessionToken: string;
    readonly documentIds: readonly string[];
  },
) {
  return call(
    session,
    "PUT",
    GATEQ_APPLY_MATERIALS_SELECTION_PATH,
    ApplicationMaterialsSelectionDtoSchema,
    { body: input },
  );
}

export function saveApplicationContact(
  baseUrl: string,
  sessionToken: string,
  input: ApplicationContactRequest,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_CONTACT_PATH,
    ApplicationContactResponseSchema,
    { body: ApplicationContactRequestSchema.parse(input) },
  );
}
export function confirmApplicationContact(
  baseUrl: string,
  sessionToken: string,
  code: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_CONTACT_CONFIRM_PATH,
    ApplicationContactConfirmResponseSchema,
    { body: { code } },
  );
}
export function getApplicationTranscript(
  baseUrl: string,
  sessionToken: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_TRANSCRIPT_PATH,
    ApplicationTranscriptDtoSchema,
  );
}
export function getApplicationCoverage(baseUrl: string, sessionToken: string) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_COVERAGE_PATH,
    ApplicationCoverageDtoSchema,
  );
}
/** B12: which ways of doing the interview this applicant has now. */
export function getApplicationInterviewModes(
  baseUrl: string,
  sessionToken: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_INTERVIEW_MODES_PATH,
    GateqInterviewModesDtoSchema,
  );
}
/** C3: the applicant's video interview state (offered? live session?). */
export function getApplicationVideo(baseUrl: string, sessionToken: string) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_VIDEO_PATH,
    GateqVideoStateDtoSchema,
  );
}
/** Start, or return the same, video interview session. */
export function startApplicationVideo(
  baseUrl: string,
  sessionToken: string,
  locale?: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_VIDEO_PATH,
    GateqVideoStateDtoSchema,
    locale === undefined ? {} : { body: { locale } },
  );
}
/** End it; `continueByTyping` keeps the same interview going by text. */
export function endApplicationVideo(
  baseUrl: string,
  sessionToken: string,
  continueByTyping: boolean,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_VIDEO_END_PATH,
    GateqVideoStateDtoSchema,
    { body: { continueByTyping } },
  );
}
/** The applicant's voice-only interview state (offered? open session?). */
export function getApplicationVoice(baseUrl: string, sessionToken: string) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_VOICE_PATH,
    GateqVoiceStateDtoSchema,
  );
}
/** Open a voice line (or reopen the same session with a fresh line). */
export function startApplicationVoice(
  baseUrl: string,
  sessionToken: string,
  locale?: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_VOICE_PATH,
    GateqVoiceStateDtoSchema,
    { body: locale === undefined ? {} : { locale } },
  );
}
/** End it; the same interview carries on by typing. */
export function endApplicationVoice(
  baseUrl: string,
  sessionToken: string,
  continueByTyping: boolean,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_VOICE_END_PATH,
    GateqVoiceStateDtoSchema,
    { body: { continueByTyping } },
  );
}
export function resumeApplication(baseUrl: string, sessionToken: string) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "GET",
    GATEQ_APPLY_SESSION_PATH,
    ApplicationSummaryDtoSchema,
  );
}

export function confirmAccountApplicationContact(
  session: ApiSession,
  input: ApplicationContactAccountRequest,
) {
  return call(
    session,
    "POST",
    GATEQ_APPLY_CONTACT_ACCOUNT_PATH,
    ApplicationContactResponseSchema,
    { body: ApplicationContactAccountRequestSchema.parse(input) },
  );
}

export function saveAccountApplicationContact(
  session: ApiSession,
  input: ApplicationContactAccountRequest,
) {
  return confirmAccountApplicationContact(session, input);
}
export function openApplicationInterview(
  baseUrl: string,
  sessionToken: string,
) {
  return call(
    { baseUrl, accessToken: sessionToken },
    "POST",
    GATEQ_APPLY_INTERVIEW_OPEN_PATH,
    ApplicationTranscriptDtoSchema,
  );
}
