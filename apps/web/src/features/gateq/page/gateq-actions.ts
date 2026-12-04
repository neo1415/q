"use server";

import { z } from "zod";

import {
  ApiProblemError,
  archiveGateqApplications,
  assignGateqApplications,
  getGateqInboxItem,
  labelGateqApplications,
  listClaimableCompanies,
  noteGateqApplication,
  passGateqApplication,
  replyGateqApplication,
  requestCompanyClaim,
  saveStartupAlert,
  setGateqReplyPromise,
  setGatewayAppearance,
  setGatewayStatus,
  suggestGatewayBrand,
  updateInvestorOrganisation,
  starGateqApplications,
  discoverCompanies,
  confirmClaimCode,
  completeClaimEvidence,
  requestClaimEvidenceUpload,
  draftGatewayVersion,
  getGatewayInterviewOptions,
  getGatewayPolicy,
  publishGatewayVersion,
  setGatewayInterviewOptions,
} from "@capital-q/api-client";
import {
  ClaimEvidenceUploadRequestSchema,
  CompanyClaimRequestSchema,
  GateqInboxArchiveRequestSchema,
  GateqInboxAssignRequestSchema,
  GateqInboxLabelRequestSchema,
  GateqInboxNoteRequestSchema,
  GateqInboxPassRequestSchema,
  GateqInboxReplyRequestSchema,
  GateqInboxSettingsRequestSchema,
  GateqInboxStarRequestSchema,
  GatewayAppearanceRequestSchema,
  GatewayInterviewOptionsSchema,
  GatewayStatusRequestSchema,
  normaliseEmbedOrigin,
  parseStartupDescription,
  StartupAlertRequestSchema,
  UpdateInvestorOrganisationRequestSchema,
  type ClaimableCompanyDto,
  type CompanyClaimResultDto,
  type GateqInboxDetailDto,
  type GatewayAppearanceDto,
  type GatewayInterviewOptionsDto,
  type GatewayBrandSuggestionDto,
  type GatewayDto,
} from "@capital-q/contracts";

import { apiSession } from "@/features/q/context";

/**
 * The GateQ page's server actions (F2-F4). Each validates at the trust
 * boundary and calls the API as the signed-in person; GateQ's own gateway
 * authority decides on the server. A refusal is one plain sentence.
 */

export type Done<T = null> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string };

const Id = z.string().uuid();
const FAILED = "That didn't go through. Please try again.";

async function withSession<T>(
  work: (
    session: NonNullable<Awaited<ReturnType<typeof apiSession>>>,
  ) => Promise<T>,
): Promise<Done<T>> {
  const session = await apiSession();
  if (session === null)
    return { ok: false, message: "Sign in again to carry on." };
  try {
    return { ok: true, value: await work(session) };
  } catch {
    return { ok: false, message: FAILED };
  }
}

/** Why an approved answer to an applicant did not go, in the person's words. */
const ANSWER_REFUSALS: Readonly<Record<string, string>> = {
  RESOURCE_CONFLICT:
    "The applicant's contact changed since you opened this. Nothing was sent; check the recipient and send again.",
  IDEMPOTENCY_CONFLICT:
    "That message was already sent with different words. Nothing new was sent.",
  RATE_LIMITED:
    "Too many emails to applicants in a short time. Nothing was sent; try again later.",
};

/** A pass or a reply, with the API's reason when it refused one. */
async function answered(
  work: (
    session: NonNullable<Awaited<ReturnType<typeof apiSession>>>,
  ) => Promise<unknown>,
): Promise<Done> {
  const session = await apiSession();
  if (session === null)
    return { ok: false, message: "Sign in again to carry on." };
  try {
    await work(session);
    return { ok: true, value: null };
  } catch (error: unknown) {
    const reason =
      error instanceof ApiProblemError
        ? ANSWER_REFUSALS[error.code]
        : undefined;
    return { ok: false, message: reason ?? FAILED };
  }
}

export async function loadDetailAction(
  gatewayId: string,
  applicationId: string,
): Promise<Done<GateqInboxDetailDto>> {
  if (
    !Id.safeParse(gatewayId).success ||
    !Id.safeParse(applicationId).success
  ) {
    return { ok: false, message: FAILED };
  }
  return withSession((session) =>
    getGateqInboxItem(session, gatewayId, applicationId),
  );
}

export async function starAction(
  gatewayId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxStarRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  return withSession(
    async (s) => (await starGateqApplications(s, gatewayId, parsed.data), null),
  );
}

export async function archiveAction(
  gatewayId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxArchiveRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  return withSession(
    async (s) => (
      await archiveGateqApplications(s, gatewayId, parsed.data),
      null
    ),
  );
}

export async function labelAction(
  gatewayId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxLabelRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  return withSession(
    async (s) => (
      await labelGateqApplications(s, gatewayId, parsed.data),
      null
    ),
  );
}

export async function assignAction(
  gatewayId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxAssignRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  return withSession(
    async (s) => (
      await assignGateqApplications(s, gatewayId, parsed.data),
      null
    ),
  );
}

export async function noteAction(
  gatewayId: string,
  applicationId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxNoteRequestSchema.safeParse(input);
  if (
    !Id.safeParse(gatewayId).success ||
    !Id.safeParse(applicationId).success ||
    !parsed.success
  ) {
    return { ok: false, message: FAILED };
  }
  return withSession(
    async (s) => (
      await noteGateqApplication(s, gatewayId, applicationId, parsed.data),
      null
    ),
  );
}

/** Consequential: the exact words the person approved by pressing Send. */
export async function passAction(
  gatewayId: string,
  applicationId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxPassRequestSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Pick a reason and write the message first." };
  if (
    !Id.safeParse(gatewayId).success ||
    !Id.safeParse(applicationId).success
  ) {
    return { ok: false, message: FAILED };
  }
  return answered((s) =>
    passGateqApplication(s, gatewayId, applicationId, parsed.data),
  );
}

export async function replyAction(
  gatewayId: string,
  applicationId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxReplyRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Write the reply first." };
  if (
    !Id.safeParse(gatewayId).success ||
    !Id.safeParse(applicationId).success
  ) {
    return { ok: false, message: FAILED };
  }
  return answered((s) =>
    replyGateqApplication(s, gatewayId, applicationId, parsed.data),
  );
}

export async function replyPromiseAction(
  gatewayId: string,
  input: unknown,
): Promise<Done> {
  const parsed = GateqInboxSettingsRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  return withSession(
    async (s) => (await setGateqReplyPromise(s, gatewayId, parsed.data), null),
  );
}

/**
 * B6/B7: the gateway's accent colour and the sites allowed to embed it, as
 * typed on the Gateway page ("example.com" becomes https://example.com).
 * The API decides whether this person may (an admin of the organisation).
 */
export async function appearanceAction(
  gatewayId: string,
  input: {
    readonly accentHex: string | null;
    readonly sites: string;
    /** Omitted: unchanged. Null: the canonical name. */
    readonly displayName?: string | null | undefined;
    /** Omitted: unchanged. Null: no logo. */
    readonly logoAssetId?: string | null | undefined;
  },
): Promise<Done<GatewayAppearanceDto>> {
  if (!Id.safeParse(gatewayId).success) return { ok: false, message: FAILED };
  const typed = input.sites
    .split(/[\s,]+/u)
    .map((site) => site.trim())
    .filter((site) => site.length > 0);
  const origins = typed.map(normaliseEmbedOrigin);
  const usable = origins.filter((origin): origin is string => origin !== null);
  if (usable.length !== origins.length) {
    return {
      ok: false,
      message:
        "Use website addresses like example.com or https://example.com, one per line.",
    };
  }
  const parsed = GatewayAppearanceRequestSchema.safeParse({
    accentHex: input.accentHex,
    embedOrigins: [...new Set(usable)],
    ...(input.displayName === undefined
      ? {}
      : { displayName: input.displayName }),
    ...(input.logoAssetId === undefined
      ? {}
      : { logoAssetId: input.logoAssetId }),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message:
        "Use a colour like #0f766e, a name of at most 120 characters and at most 10 websites.",
    };
  }
  const done = await withSession((s) =>
    setGatewayAppearance(s, gatewayId, parsed.data),
  );
  return done.ok
    ? done
    : {
        ok: false,
        message: "Only an admin of your firm can change your gateway.",
      };
}

/**
 * Brand from website: what the website on the organisation's profile says
 * about its name, logo and colours. Nothing public changes.
 */
export async function brandSuggestionAction(
  gatewayId: string,
): Promise<Done<GatewayBrandSuggestionDto>> {
  if (!Id.safeParse(gatewayId).success) return { ok: false, message: FAILED };
  const done = await withSession((s) => suggestGatewayBrand(s, gatewayId));
  return done.ok
    ? done
    : {
        ok: false,
        message: "Only an admin of your firm can brand your gateway.",
      };
}

/**
 * Brand from website, when the profile has no website yet: the address is
 * saved to the organisation's canonical profile through its own update
 * (investor.profile.update, at the version just read), so the reading
 * that follows still only ever reads the record's website.
 */
export async function saveProfileWebsiteAction(input: {
  readonly investorOrganisationId: string;
  readonly expectedVersion: number;
  readonly website: string;
}): Promise<Done<null>> {
  const typed = input.website.trim();
  const withScheme = /^https?:\/\//iu.test(typed) ? typed : `https://${typed}`;
  const parsed = UpdateInvestorOrganisationRequestSchema.safeParse({
    expectedVersion: input.expectedVersion,
    websiteUrl: withScheme,
  });
  if (
    typed.length === 0 ||
    !Id.safeParse(input.investorOrganisationId).success ||
    !parsed.success
  ) {
    return {
      ok: false,
      message: "Use a website address like example.com.",
    };
  }
  const done = await withSession((s) =>
    updateInvestorOrganisation(s, input.investorOrganisationId, parsed.data),
  );
  return done.ok
    ? { ok: true, value: null }
    : {
        ok: false,
        message:
          "Your firm's profile couldn't be updated. Only its admins can change it.",
      };
}

/** Pause or reopen the gateway (an admin; the API decides). */
export async function gatewayStatusAction(
  gatewayId: string,
  input: unknown,
): Promise<Done<GatewayDto>> {
  const parsed = GatewayStatusRequestSchema.safeParse(input);
  if (!Id.safeParse(gatewayId).success || !parsed.success)
    return { ok: false, message: FAILED };
  const done = await withSession((s) =>
    setGatewayStatus(s, gatewayId, parsed.data.status),
  );
  return done.ok
    ? done
    : {
        ok: false,
        message: "Only an admin of your firm can change your gateway.",
      };
}

export async function searchClaimableAction(
  text: string,
): Promise<Done<readonly ClaimableCompanyDto[]>> {
  const query = z.string().trim().min(2).max(120).safeParse(text);
  if (!query.success) return { ok: true, value: [] };
  return withSession(
    async (s) => (await listClaimableCompanies(s, query.data)).companies,
  );
}

export async function claimAction(
  companyId: string,
  input: unknown,
): Promise<Done<CompanyClaimResultDto>> {
  const parsed = CompanyClaimRequestSchema.safeParse(input);
  if (!Id.safeParse(companyId).success || !parsed.success) {
    return { ok: false, message: "Check the email and try again." };
  }
  return withSession((s) => requestCompanyClaim(s, companyId, parsed.data));
}

/**
 * 2026-10-08: the registry document behind a claim. The API answers a
 * short-lived direct upload; the browser puts the file straight to private
 * storage and then says it is done. Bytes never pass through this server.
 */
export async function claimEvidenceUploadAction(
  companyId: string,
  input: unknown,
): Promise<
  Done<{
    readonly url: string;
    readonly headers: Readonly<Record<string, string>>;
  }>
> {
  const parsed = ClaimEvidenceUploadRequestSchema.safeParse(input);
  if (!Id.safeParse(companyId).success || !parsed.success) {
    return {
      ok: false,
      message: "Attach a PDF, PNG or JPEG of 10 MB or less.",
    };
  }
  const out = await withSession((s) =>
    requestClaimEvidenceUpload(s, companyId, parsed.data),
  );
  if (!out.ok) return out;
  if (out.value.upload === undefined) {
    return {
      ok: false,
      message: "Documents can't be attached right now. Try again later.",
    };
  }
  return {
    ok: true,
    value: { url: out.value.upload.url, headers: out.value.upload.headers },
  };
}

export async function claimEvidenceCompleteAction(
  companyId: string,
): Promise<Done<boolean>> {
  if (!Id.safeParse(companyId).success) return { ok: false, message: FAILED };
  return withSession(
    async (s) =>
      (await completeClaimEvidence(s, companyId)).status === "ATTACHED",
  );
}

export type FoundStartup = {
  readonly companyId: string;
  readonly name: string;
  readonly oneLiner: string | null;
  readonly stage: string | null;
  readonly country: string | null;
};

/**
 * "Find a startup": the description, read deterministically, as Discover's
 * own filters over what this investor may already see. The mandate-ranked
 * slate stays the authority on who appears; no model decides.
 */
export async function findStartupsAction(
  description: string,
): Promise<Done<readonly FoundStartup[]>> {
  const text = z.string().trim().min(3).max(500).safeParse(description);
  if (!text.success)
    return { ok: false, message: "Describe the company in a few words." };
  const query = parseStartupDescription(text.data);
  return withSession(async (s) => {
    const slate = await discoverCompanies(s, {
      limit: 30,
      filters: query.filters,
    });
    const words = query.words;
    return slate.items
      .filter(
        (item) =>
          words.length === 0 ||
          words.some((word) =>
            `${item.canonicalName} ${item.shortDescription ?? ""}`
              .toLowerCase()
              .includes(word),
          ),
      )
      .slice(0, 20)
      .map((item) => ({
        companyId: item.companyId,
        name: item.canonicalName,
        oneLiner: item.shortDescription,
        stage: item.currentStageCode,
        country: item.headquartersCountry,
      }));
  });
}

export async function saveAlertAction(input: unknown): Promise<Done> {
  const parsed = StartupAlertRequestSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Describe the company in a few words." };
  return withSession(
    async (s) => (await saveStartupAlert(s, parsed.data), null),
  );
}

/** P14: the six-digit code from the work email, confirming the address. */
export async function confirmClaimCodeAction(
  companyId: string,
  code: string,
): Promise<Done<"CONFIRMED" | "WRONG_CODE" | "EXPIRED" | "NOT_FOUND">> {
  const digits = z
    .string()
    .regex(/^\d{6}$/u)
    .safeParse(code.replace(/\s+/gu, ""));
  if (!Id.safeParse(companyId).success || !digits.success) {
    return { ok: false, message: "Enter the six-digit code from the email." };
  }
  return withSession(
    async (s) => (await confirmClaimCode(s, companyId, digits.data)).status,
  );
}

/**
 * B12: the interview options applicants are offered at this gateway (the
 * published version's) and the organisation's video interview standing.
 * Null when this API does not have the route yet, or the person may not
 * see the gateway: the panel is then not shown.
 */
export async function interviewOptionsAction(
  gatewayId: string,
): Promise<GatewayInterviewOptionsDto | null> {
  if (!Id.safeParse(gatewayId).success) return null;
  const done = await withSession(async (s) => {
    const policy = await getGatewayPolicy(s, gatewayId);
    return getGatewayInterviewOptions(s, gatewayId, policy.version.id);
  });
  return done.ok ? done.value : null;
}

/**
 * B12: change the options. Like the rules, the change is a new version:
 * a draft of exactly what is published now, with the new options, then
 * published (both by the API's own checks: an admin, and the options
 * valid — typing always on, the default one of those allowed).
 */
export async function saveInterviewOptionsAction(
  gatewayId: string,
  options: unknown,
): Promise<Done<GatewayInterviewOptionsDto>> {
  if (!Id.safeParse(gatewayId).success) return { ok: false, message: FAILED };
  const parsed = GatewayInterviewOptionsSchema.safeParse(options);
  if (!parsed.success)
    return {
      ok: false,
      message: "Choose a first option from the ones you allow.",
    };
  const session = await apiSession();
  if (session === null)
    return { ok: false, message: "Sign in again to carry on." };
  try {
    const policy = await getGatewayPolicy(session, gatewayId);
    const draft = await draftGatewayVersion(session, gatewayId, {
      inboundMode: policy.version.inboundMode,
      publicTitle: policy.version.publicTitle,
      publicDescription: policy.version.publicDescription,
      criteria: policy.criteria.map((criterion) => ({
        position: criterion.position,
        requiredness: criterion.requiredness,
        label: criterion.label,
        config: criterion.config,
      })),
    });
    await setGatewayInterviewOptions(session, gatewayId, draft.id, parsed.data);
    await publishGatewayVersion(session, gatewayId, draft.id);
    return {
      ok: true,
      value: await getGatewayInterviewOptions(session, gatewayId, draft.id),
    };
  } catch {
    return {
      ok: false,
      message:
        "Only an admin of your firm can change how applicants are interviewed.",
    };
  }
}
