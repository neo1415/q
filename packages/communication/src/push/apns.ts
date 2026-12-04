import { sign } from "node:crypto";
import { connect, type ClientHttp2Session } from "node:http2";

import type { MobilePushProvider } from "./mobile-push.js";

/**
 * Apple Push Notification service (mobile, 4 Dec 2026): the iOS app's
 * direct transport. APNs speaks HTTP/2 only, so this uses Node's own
 * `node:http2` and signs its provider token (ES256, Node crypto); no SDK.
 *
 * The device token is a capability: it goes only into the request path and
 * is never logged or returned. Apple's 410, or a 400 `BadDeviceToken`, reads
 * GONE, so delivery revokes the device; anything else that fails is FAILED.
 * Nothing reports SENT unless Apple answered 200.
 */

export type ApnsCredentials = {
  readonly keyId: string;
  readonly teamId: string;
  readonly bundleId: string;
  /** The .p8 token-signing key (PEM). */
  readonly privateKey: string;
  readonly environment: "production" | "sandbox";
};

export type Http2Exchange = (request: {
  readonly origin: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}) => Promise<{ readonly status: number; readonly body: string }>;

/**
 * Apple refuses a provider token older than an hour and throttles one
 * renewed more often than every 20 minutes; 50 minutes sits between.
 */
const TOKEN_REUSE_MS = 50 * 60_000;
const TIMEOUT_MS = 10_000;

const base64url = (input: Buffer | string): string =>
  Buffer.from(input).toString("base64url");

export function apnsProviderToken(
  credentials: Pick<ApnsCredentials, "keyId" | "teamId" | "privateKey">,
  nowMs: number,
): string {
  const head = base64url(
    JSON.stringify({ alg: "ES256", kid: credentials.keyId }),
  );
  const claims = base64url(
    JSON.stringify({
      iss: credentials.teamId,
      iat: Math.floor(nowMs / 1_000),
    }),
  );
  const signature = sign("sha256", Buffer.from(`${head}.${claims}`), {
    key: credentials.privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${head}.${claims}.${base64url(signature)}`;
}

/**
 * One HTTP/2 session per origin, reused across sends as Apple asks, and
 * unref'd so it never keeps the worker alive. A closed or failed session is
 * replaced on the next send.
 */
export function nodeHttp2Exchange(): Http2Exchange {
  const sessions = new Map<string, ClientHttp2Session>();
  const session = (origin: string): ClientHttp2Session => {
    const open = sessions.get(origin);
    if (open !== undefined && !open.closed && !open.destroyed) return open;
    const fresh = connect(origin);
    fresh.on("error", () => sessions.delete(origin));
    fresh.on("close", () => sessions.delete(origin));
    fresh.unref();
    sessions.set(origin, fresh);
    return fresh;
  };
  return (request) =>
    new Promise((resolve, reject) => {
      let stream;
      try {
        stream = session(request.origin).request({
          ":method": "POST",
          ":path": request.path,
          ...request.headers,
        });
      } catch (error) {
        reject(error instanceof Error ? error : new Error("http2 request"));
        return;
      }
      let status = 0;
      let body = "";
      stream.setEncoding("utf8");
      stream.setTimeout(TIMEOUT_MS, () => {
        stream.close();
        reject(new Error("apns timeout"));
      });
      stream.on("response", (headers) => {
        status = Number(headers[":status"] ?? 0);
      });
      stream.on("data", (chunk: string) => {
        if (body.length < 4_096) body += chunk;
      });
      stream.on("end", () => resolve({ status, body }));
      stream.on("error", (error: Error) => reject(error));
      stream.end(request.body);
    });
}

function reasonOf(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    const reason: unknown =
      typeof parsed === "object" && parsed !== null
        ? Reflect.get(parsed, "reason")
        : undefined;
    return typeof reason === "string" ? reason : null;
  } catch {
    return null;
  }
}

export function createApnsPushProvider(options: {
  readonly credentials: ApnsCredentials;
  readonly exchange?: Http2Exchange;
  readonly now?: () => number;
}): MobilePushProvider {
  const exchange = options.exchange ?? nodeHttp2Exchange();
  const now = options.now ?? Date.now;
  const origin =
    options.credentials.environment === "sandbox"
      ? "https://api.sandbox.push.apple.com"
      : "https://api.push.apple.com";
  let cached: { readonly token: string; readonly until: number } | null = null;

  const providerToken = (): string => {
    const at = now();
    if (cached !== null && cached.until > at) return cached.token;
    const token = apnsProviderToken(options.credentials, at);
    cached = { token, until: at + TOKEN_REUSE_MS };
    return token;
  };

  return {
    transport: "apns",
    available: true,
    send: async (device, message) => {
      // A hex device token only: anything else is not one Apple issued.
      if (!/^[0-9a-fA-F]{32,200}$/.test(device.token)) return "GONE";
      let token: string;
      try {
        token = providerToken();
      } catch {
        return "FAILED";
      }
      const result = await exchange({
        origin,
        path: `/3/device/${device.token}`,
        headers: {
          authorization: `bearer ${token}`,
          "apns-topic": options.credentials.bundleId,
          "apns-push-type": "alert",
          "apns-priority": message.urgent ? "10" : "5",
          "apns-expiration": String(Math.floor(now() / 1_000) + 86_400),
          "apns-collapse-id": message.tag.slice(0, 64),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          aps: {
            alert: {
              title: message.title.slice(0, 120),
              ...(message.body === null
                ? {}
                : { body: message.body.slice(0, 240) }),
            },
            ...(message.urgent ? { sound: "default" } : {}),
          },
          tag: message.tag,
          path: message.path,
          joinUrl: message.joinUrl ?? null,
        }),
      }).catch(() => null);
      if (result === null) return "FAILED";
      if (result.status === 200) return "SENT";
      if (result.status === 410) return "GONE";
      const reason = reasonOf(result.body);
      if (
        reason === "ExpiredProviderToken" ||
        reason === "InvalidProviderToken"
      ) {
        cached = null;
      }
      return result.status === 400 && reason === "BadDeviceToken"
        ? "GONE"
        : "FAILED";
    },
  };
}
