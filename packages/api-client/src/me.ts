import {
  AdoptSignupNameResponseSchema,
  ME_SIGNUP_NAME_PATH,
  type AdoptSignupNameRequest,
  ME_PATH,
  MeResponseSchema,
  type MeResponse,
  type UpdateMeRequest,
  ME_PROFILE_PATH,
  PersonProfileDtoSchema,
  type UpdatePersonProfileRequest,
} from "@capital-q/contracts";

import {
  ApiProblemError,
  readProblemResponse,
  UNEXPECTED_API_RESPONSE,
} from "./problem.js";
import { call, type ApiSession } from "./request.js";

/**
 * `GET /v1/me`.
 *
 * The caller supplies the verified session's access token; the API verifies
 * it again with the Auth server and resolves identity and context on its own.
 * The token travels as a bearer credential over a server-to-server call from
 * the web app -- never from a browser, and never stored by this client.
 */
export type FetchMeInput = {
  readonly baseUrl: string;
  readonly accessToken: string;
  /** Untrusted selector: which organisation the caller wants to act for. */
  readonly organisationId?: string | undefined;
  /** Injected for tests. Defaults to the global fetch. */
  readonly fetch?: typeof fetch | undefined;
};

export async function fetchMe(input: FetchMeInput): Promise<MeResponse> {
  const doFetch = input.fetch ?? fetch;
  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${input.accessToken}`,
  };
  if (input.organisationId !== undefined) {
    headers["x-organisation-id"] = input.organisationId;
  }

  const response = await doFetch(
    `${stripTrailingSlash(input.baseUrl)}${ME_PATH}`,
    {
      method: "GET",
      headers,
      // A session-dependent response is never cacheable.
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw await readProblemResponse(response);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiProblemError(
      "The API returned an unreadable response.",
      response.status,
      UNEXPECTED_API_RESPONSE,
      response.headers.get("x-request-id") ?? undefined,
    );
  }

  const parsed = MeResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiProblemError(
      "The API returned an unexpected response.",
      response.status,
      UNEXPECTED_API_RESPONSE,
      response.headers.get("x-request-id") ?? undefined,
    );
  }

  return parsed.data;
}

function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

/** Record what the person asks to be called. */
export async function updateMe(
  input: Omit<FetchMeInput, "organisationId"> & {
    readonly body: UpdateMeRequest;
  },
): Promise<void> {
  const doFetch = input.fetch ?? fetch;
  const response = await doFetch(
    `${stripTrailingSlash(input.baseUrl)}${ME_PATH}`,
    {
      method: "PATCH",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${input.accessToken}`,
      },
      body: JSON.stringify(input.body),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw await readProblemResponse(response);
  }
}

/**
 * `POST /v1/me/signup-name` -- the sign-up name onto the profile, once: only
 * when the profile has no name; a repeat changes nothing.
 */
export function adoptSignupName(
  session: ApiSession,
  body: AdoptSignupNameRequest,
) {
  return call(
    session,
    "POST",
    ME_SIGNUP_NAME_PATH,
    AdoptSignupNameResponseSchema,
    { body },
  );
}

/** `GET /v1/me/profile` -- the person's own editable profile (BIZ-002). */
export function getMyProfile(session: ApiSession) {
  return call(session, "GET", ME_PROFILE_PATH, PersonProfileDtoSchema);
}

/** `PATCH /v1/me/profile` with the version the client read. */
export function updateMyProfile(
  session: ApiSession,
  input: UpdatePersonProfileRequest,
) {
  return call(session, "PATCH", ME_PROFILE_PATH, PersonProfileDtoSchema, {
    body: input,
  });
}
