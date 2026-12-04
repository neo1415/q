import { z } from "zod";

import {
  ADMIN_ACCOUNT_PATH,
  ADMIN_ACCOUNT_SUSPENSION_PATH,
  ADMIN_ACCOUNTS_PATH,
  ADMIN_AUDIT_PATH,
  ADMIN_CONSOLE_OVERVIEW_PATH,
  ADMIN_EXPORT_PATH,
  ADMIN_NAMES_PATH,
  AdminNamesDtoSchema,
  type AdminExportDataset,
  Q_API_OPS_POOL_PATH,
  QApiOpsPoolDtoSchema,
  ADMIN_BREAK_GLASS_CHAT_PATH,
  ADMIN_BREAK_GLASS_DECISION_PATH,
  ADMIN_BREAK_GLASS_PATH,
  ADMIN_EMAIL_PATH,
  ADMIN_FLAG_PATH,
  ADMIN_FLAGS_PATH,
  ADMIN_ME_PATH,
  ADMIN_ORGANISATION_PATH,
  ADMIN_ORGANISATION_SUSPENSION_PATH,
  ADMIN_ORGANISATIONS_PATH,
  ADMIN_Q_ERRORS_PATH,
  ADMIN_Q_MONITOR_PATH,
  ADMIN_Q_RUN_PATH,
  ADMIN_SAFETY_PATH,
  ADMIN_SAFETY_REVIEW_PATH,
  ADMIN_STEP_UP_PATH,
  ADMIN_TEAM_MEMBER_PATH,
  ADMIN_TEAM_PATH,
  ADMIN_VERIFICATION_DECISION_PATH,
  ADMIN_VERIFICATION_PATH,
  AdminAccountDetailDtoSchema,
  AdminAccountListDtoSchema,
  AdminAuditPageDtoSchema,
  AdminBreakGlassChatDtoSchema,
  AdminConsoleOverviewDtoSchema,
  type AdminListQuery,
  AdminBreakGlassCreatedDtoSchema,
  AdminBreakGlassDecisionDtoSchema,
  AdminBreakGlassListDtoSchema,
  AdminEmailDtoSchema,
  AdminFlagChangedDtoSchema,
  AdminFlagListDtoSchema,
  AdminMeDtoSchema,
  AdminOrganisationDetailDtoSchema,
  AdminOrganisationListDtoSchema,
  AdminQErrorsDtoSchema,
  AdminQMonitorDtoSchema,
  AdminQRunTraceDtoSchema,
  AdminSafetyDtoSchema,
  AdminStepUpDtoSchema,
  AdminSuspensionDtoSchema,
  AdminTeamChangedDtoSchema,
  AdminTeamDtoSchema,
  AdminVerificationDecisionDtoSchema,
  AdminVerificationListDtoSchema,
  adminPath,
  type AdminAuditQuery,
} from "@capital-q/contracts";

import { ApiProblemError } from "./problem.js";
import { call, type ApiSession } from "./request.js";

/**
 * The operations console (ADR 0033). Every call is a 404 for anyone who is
 * not a platform admin holding the permission; sensitive writes throw
 * STEP_UP_REQUIRED until the admin confirms it's them.
 */

const Reviewed = z.object({ reviewed: z.literal(true) }).strict();

const query = (
  params: Readonly<Record<string, string | number | undefined>>,
) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text.length === 0 ? "" : `?${text}`;
};

export const getAdminMe = (session: ApiSession) =>
  call(session, "GET", ADMIN_ME_PATH, AdminMeDtoSchema);

export const postAdminStepUp = (session: ApiSession, accessToken: string) =>
  call(session, "POST", ADMIN_STEP_UP_PATH, AdminStepUpDtoSchema, {
    body: { accessToken },
  });

export const searchAdminAccounts = (session: ApiSession, q: string) =>
  call(
    session,
    "GET",
    `${ADMIN_ACCOUNTS_PATH}${query({ q })}`,
    AdminAccountListDtoSchema,
  );

/** T2: the accounts list, open with rows; `q` narrows it. */
export const listAdminAccounts = (session: ApiSession, list: AdminListQuery) =>
  call(
    session,
    "GET",
    `${ADMIN_ACCOUNTS_PATH}${query({ ...list })}`,
    AdminAccountListDtoSchema,
  );

/** T2: the organisations list, open with rows; `q` narrows it. */
export const listAdminOrganisations = (
  session: ApiSession,
  list: AdminListQuery,
) =>
  call(
    session,
    "GET",
    `${ADMIN_ORGANISATIONS_PATH}${query({ ...list })}`,
    AdminOrganisationListDtoSchema,
  );

/**
 * q-api's database pool, for System health; call with a q-api session. A
 * 404 for anyone but a platform operator holding overview.read.
 */
export const getQApiOpsPool = (session: ApiSession) =>
  call(session, "GET", Q_API_OPS_POOL_PATH, QApiOpsPoolDtoSchema);

/** T1: the overview's spend by day, active organisations and outbox. */
export const getAdminConsoleOverview = (session: ApiSession) =>
  call(
    session,
    "GET",
    ADMIN_CONSOLE_OVERVIEW_PATH,
    AdminConsoleOverviewDtoSchema,
  );

export const getAdminAccount = (session: ApiSession, userId: string) =>
  call(
    session,
    "GET",
    adminPath(ADMIN_ACCOUNT_PATH, { userId }),
    AdminAccountDetailDtoSchema,
  );

export const setAdminAccountSuspension = (
  session: ApiSession,
  userId: string,
  body: { readonly suspend: boolean; readonly reason: string },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_ACCOUNT_SUSPENSION_PATH, { userId }),
    AdminSuspensionDtoSchema,
    { body },
  );

export const searchAdminOrganisations = (session: ApiSession, q: string) =>
  call(
    session,
    "GET",
    `${ADMIN_ORGANISATIONS_PATH}${query({ q })}`,
    AdminOrganisationListDtoSchema,
  );

export const getAdminOrganisation = (
  session: ApiSession,
  organisationId: string,
) =>
  call(
    session,
    "GET",
    adminPath(ADMIN_ORGANISATION_PATH, { organisationId }),
    AdminOrganisationDetailDtoSchema,
  );

export const setAdminOrganisationSuspension = (
  session: ApiSession,
  organisationId: string,
  body: { readonly suspend: boolean; readonly reason: string },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_ORGANISATION_SUSPENSION_PATH, { organisationId }),
    AdminSuspensionDtoSchema,
    { body },
  );

export const getAdminVerificationQueue = (session: ApiSession) =>
  call(session, "GET", ADMIN_VERIFICATION_PATH, AdminVerificationListDtoSchema);

export const decideAdminVerification = (
  session: ApiSession,
  claimId: string,
  body: {
    readonly status: "VERIFIED" | "REVOKED";
    readonly decisionBasis: string;
    readonly revocationReason?: string | null;
  },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_VERIFICATION_DECISION_PATH, { claimId }),
    AdminVerificationDecisionDtoSchema,
    { body },
  );

export const getAdminSafety = (session: ApiSession, all = false) =>
  call(
    session,
    "GET",
    `${ADMIN_SAFETY_PATH}${all ? "?all=1" : ""}`,
    AdminSafetyDtoSchema,
  );

export const reviewAdminReport = (
  session: ApiSession,
  reportId: string,
  body: {
    readonly outcome:
      "NO_ACTION" | "WARNED" | "ACCOUNT_SUSPENDED" | "ESCALATED";
    readonly note: string;
    readonly suspendUserId?: string | null;
  },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_SAFETY_REVIEW_PATH, { reportId }),
    Reviewed,
    {
      body,
    },
  );

export const getAdminBreakGlass = (session: ApiSession) =>
  call(session, "GET", ADMIN_BREAK_GLASS_PATH, AdminBreakGlassListDtoSchema);

export const requestAdminBreakGlass = (
  session: ApiSession,
  body: {
    readonly targetType: "RELATIONSHIP_CHAT" | "Q_RUN";
    readonly targetId: string;
    readonly reason: string;
  },
) =>
  call(
    session,
    "POST",
    ADMIN_BREAK_GLASS_PATH,
    AdminBreakGlassCreatedDtoSchema,
    { body },
  );

export const decideAdminBreakGlass = (
  session: ApiSession,
  requestId: string,
  body: { readonly approve: boolean; readonly note: string },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_BREAK_GLASS_DECISION_PATH, { requestId }),
    AdminBreakGlassDecisionDtoSchema,
    { body },
  );

export const readAdminBreakGlassChat = (
  session: ApiSession,
  requestId: string,
) =>
  call(
    session,
    "GET",
    adminPath(ADMIN_BREAK_GLASS_CHAT_PATH, { requestId }),
    AdminBreakGlassChatDtoSchema,
  );

export const getAdminQMonitor = (
  session: ApiSession,
  window: "24h" | "7d" | "30d",
) =>
  call(
    session,
    "GET",
    `${ADMIN_Q_MONITOR_PATH}${query({ window })}`,
    AdminQMonitorDtoSchema,
  );

export const getAdminQErrors = (session: ApiSession) =>
  call(session, "GET", ADMIN_Q_ERRORS_PATH, AdminQErrorsDtoSchema);

export const getAdminQRun = (session: ApiSession, runId: string) =>
  call(
    session,
    "GET",
    adminPath(ADMIN_Q_RUN_PATH, { runId }),
    AdminQRunTraceDtoSchema,
  );

export const searchAdminAudit = (
  session: ApiSession,
  filters: AdminAuditQuery,
) =>
  call(
    session,
    "GET",
    `${ADMIN_AUDIT_PATH}${query({ ...filters })}`,
    AdminAuditPageDtoSchema,
  );

export const getAdminFlags = (session: ApiSession) =>
  call(session, "GET", ADMIN_FLAGS_PATH, AdminFlagListDtoSchema);

export const setAdminFlag = (
  session: ApiSession,
  key: string,
  body: { readonly enabled: boolean; readonly reason: string },
) =>
  call(
    session,
    "POST",
    adminPath(ADMIN_FLAG_PATH, { key }),
    AdminFlagChangedDtoSchema,
    { body },
  );

export const getAdminEmail = (session: ApiSession, refresh = false) =>
  call(
    session,
    "GET",
    `${ADMIN_EMAIL_PATH}${refresh ? "?refresh=1" : ""}`,
    AdminEmailDtoSchema,
  );

export const getAdminTeam = (session: ApiSession) =>
  call(session, "GET", ADMIN_TEAM_PATH, AdminTeamDtoSchema);

export const grantAdminRole = (
  session: ApiSession,
  body: {
    readonly email: string;
    readonly role: string;
    readonly reason: string;
  },
) =>
  call(session, "POST", ADMIN_TEAM_PATH, AdminTeamChangedDtoSchema, { body });

export const revokeAdminRole = (
  session: ApiSession,
  userId: string,
  reason: string,
) =>
  call(
    session,
    "DELETE",
    adminPath(ADMIN_TEAM_MEMBER_PATH, { userId }),
    AdminTeamChangedDtoSchema,
    { body: { reason } },
  );

/**
 * Decision 109: one audited bulk export, as the file's bytes. `params` are
 * the list's own filters plus `format`; the API validates them, checks
 * exports.read and the dataset's read, and records the export. Any refusal
 * is an error the caller turns into its 404.
 */
export async function downloadAdminExport(
  session: ApiSession,
  dataset: AdminExportDataset,
  params: Readonly<Record<string, string>>,
): Promise<{
  readonly fileName: string;
  readonly contentType: string;
  readonly bytes: ArrayBuffer;
}> {
  const doFetch = session.fetch ?? fetch;
  const search = new URLSearchParams(params).toString();
  const response = await doFetch(
    `${session.baseUrl.replace(/\/$/, "")}${ADMIN_EXPORT_PATH.replace(":dataset", dataset)}?${search}`,
    {
      method: "GET",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(session.organisationId === undefined
          ? {}
          : { "x-organisation-id": session.organisationId }),
      },
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new ApiProblemError(
      "The export is not available.",
      response.status,
      "NOT_FOUND",
    );
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  return {
    fileName:
      /filename="([^"]+)"/.exec(disposition)?.[1] ?? `capital-q-${dataset}.csv`,
    contentType:
      response.headers.get("content-type") ?? "application/octet-stream",
    bytes: await response.arrayBuffer(),
  };
}

/** Decision 109: names only for audit rows; opening a record is audited. */
export const getAdminNames = (
  session: ApiSession,
  ids: {
    readonly people: readonly string[];
    readonly organisations: readonly string[];
  },
) =>
  call(
    session,
    "GET",
    `${ADMIN_NAMES_PATH}${query({
      ...(ids.people.length === 0 ? {} : { people: ids.people.join(",") }),
      ...(ids.organisations.length === 0
        ? {}
        : { organisations: ids.organisations.join(",") }),
    })}`,
    AdminNamesDtoSchema,
  );
