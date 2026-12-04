import { sign } from "node:crypto";

import type { MobilePushProvider } from "./mobile-push.js";

/**
 * Firebase Cloud Messaging, HTTP v1 (mobile, 4 Dec 2026): the Android app's
 * transport (and iOS through Firebase, when the app registers that way).
 * No SDK: the service account signs its own OAuth assertion (RS256, Node
 * crypto) and the send is one HTTPS POST.
 *
 * The device token is a capability: it goes only into the request body and
 * is never logged or returned. A token Firebase says is unregistered reads
 * GONE, so delivery revokes the device; anything else that fails is FAILED
 * and counts toward the device's failure limit. Nothing reports SENT unless
 * Firebase accepted the message.
 */

export type FcmServiceAccount = {
  readonly clientEmail: string;
  /** PEM private key from the service account JSON. */
  readonly privateKey: string;
  readonly tokenUri: string;
};

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_TTL_S = 3_600;
/** Refresh a minute early so a send never carries an expiring token. */
const TOKEN_MARGIN_MS = 60_000;

const base64url = (input: Buffer | string): string =>
  Buffer.from(input).toString("base64url");

export function fcmAssertion(
  account: FcmServiceAccount,
  nowMs: number,
): string {
  const iat = Math.floor(nowMs / 1_000);
  const head = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.clientEmail,
      scope: SCOPE,
      aud: account.tokenUri,
      iat,
      exp: iat + TOKEN_TTL_S,
    }),
  );
  const signature = sign(
    "RSA-SHA256",
    Buffer.from(`${head}.${claims}`),
    account.privateKey,
  );
  return `${head}.${claims}.${base64url(signature)}`;
}

/** FCM v1 error details: `UNREGISTERED` means the app is gone from that device. */
function unregistered(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const error: unknown = Reflect.get(body, "error");
  if (typeof error !== "object" || error === null) return false;
  const details: unknown = Reflect.get(error, "details");
  return (
    Array.isArray(details) &&
    details.some(
      (detail: unknown) =>
        typeof detail === "object" &&
        detail !== null &&
        Reflect.get(detail, "errorCode") === "UNREGISTERED",
    )
  );
}

export function createFcmPushProvider(options: {
  readonly projectId: string;
  readonly account: FcmServiceAccount;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
}): MobilePushProvider {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  let cached: { readonly token: string; readonly until: number } | null = null;

  const accessToken = async (): Promise<string | null> => {
    const at = now();
    if (cached !== null && cached.until > at) return cached.token;
    const response = await doFetch(options.account.tokenUri, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: fcmAssertion(options.account, at),
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (response === null || !response.ok) return null;
    const body: unknown = await response.json().catch(() => null);
    const token: unknown =
      typeof body === "object" && body !== null
        ? Reflect.get(body, "access_token")
        : undefined;
    const expiresIn: unknown =
      typeof body === "object" && body !== null
        ? Reflect.get(body, "expires_in")
        : undefined;
    if (typeof token !== "string" || token === "") return null;
    const ttlMs =
      (typeof expiresIn === "number" && expiresIn > 0
        ? expiresIn
        : TOKEN_TTL_S) * 1_000;
    cached = { token, until: at + ttlMs - TOKEN_MARGIN_MS };
    return token;
  };

  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(options.projectId)}/messages:send`;

  return {
    transport: "fcm",
    available: true,
    send: async (device, message) => {
      const token = await accessToken();
      if (token === null) return "FAILED";
      const data: Record<string, string> = { tag: message.tag };
      if (message.path !== null) data["path"] = message.path;
      if (message.joinUrl !== undefined && message.joinUrl !== null) {
        data["joinUrl"] = message.joinUrl;
      }
      const response = await doFetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: {
              title: message.title.slice(0, 120),
              ...(message.body === null
                ? {}
                : { body: message.body.slice(0, 240) }),
            },
            data,
            android: {
              priority: message.urgent ? "HIGH" : "NORMAL",
              collapse_key: message.tag.slice(0, 64),
              ttl: "86400s",
            },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (response === null) return "FAILED";
      if (response.ok) return "SENT";
      // A rejected token: drop the cached one so the next send signs anew.
      if (response.status === 401) cached = null;
      if (response.status === 404) return "GONE";
      const body: unknown = await response.json().catch(() => null);
      return unregistered(body) ? "GONE" : "FAILED";
    },
  };
}
