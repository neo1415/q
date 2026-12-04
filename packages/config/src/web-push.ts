import { z } from "zod";

import { parseConfig, type EnvironmentInput } from "./common.js";
import { ProviderCredential } from "./model-providers.js";

/**
 * Web Push (AUTO, ADR 0030): VAPID keys (RFC 8292) for pushes to a
 * person's installed PWA or browser. Free: no provider account, the
 * browsers' own push services carry the message.
 *
 * Generate a pair once (P-256, base64url, unpadded):
 *   node -e "const e=require('node:crypto').createECDH('prime256v1');e.generateKeys();console.log(e.getPublicKey('base64url'),e.getPrivateKey('base64url'))"
 *
 * All three or nothing: without them pushes are not sent (in-app and email
 * delivery continue) and `missing` names what is needed, never a value. A
 * value beginning `disabled-` counts as absent.
 */

export const WEB_PUSH_ENV_NAMES = [
  "WEB_PUSH_VAPID_PUBLIC_KEY",
  "WEB_PUSH_VAPID_PRIVATE_KEY",
  "WEB_PUSH_SUBJECT",
] as const;

const optionalValue = z.preprocess(
  (value) =>
    typeof value !== "string" ||
    value.trim() === "" ||
    value.trim().startsWith("disabled-")
      ? undefined
      : value.trim(),
  z.string().max(4096).optional(),
);

const envSchema = z.object({
  // 65-byte uncompressed P-256 point, base64url.
  WEB_PUSH_VAPID_PUBLIC_KEY: optionalValue.pipe(
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{86,88}$/, "expected a base64url P-256 public key")
      .optional(),
  ),
  // 32-byte private scalar, base64url.
  WEB_PUSH_VAPID_PRIVATE_KEY: optionalValue.pipe(
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{42,44}$/, "expected a base64url P-256 private key")
      .optional(),
  ),
  // Who the push services may contact: mailto: or https: (RFC 8292 §2.1).
  WEB_PUSH_SUBJECT: optionalValue.pipe(
    z
      .string()
      .regex(
        /^(mailto:[^@\s]+@[^@\s]+|https:\/\/\S+)$/,
        "expected mailto: or https:",
      )
      .optional(),
  ),
});

export type WebPushConfig = {
  readonly vapid:
    | {
        readonly publicKey: string;
        readonly privateKey: ProviderCredential;
        readonly subject: string;
      }
    | undefined;
  /**
   * The public key alone: what the API hands a browser to subscribe with.
   * The API never holds the private key (only the sender does), so it must
   * not wait for all three (live 2026-10-01: the API had the public key
   * and subject but, rightly, no private key, so pushes were never
   * offered to anybody).
   */
  readonly publicKey: string | undefined;
  readonly missing: readonly string[];
};

export function loadWebPushConfig(env: EnvironmentInput): WebPushConfig {
  const parsed = parseConfig("web-push", envSchema, env);
  const missing = WEB_PUSH_ENV_NAMES.filter(
    (name) => parsed[name] === undefined,
  );
  return {
    vapid:
      parsed.WEB_PUSH_VAPID_PUBLIC_KEY !== undefined &&
      parsed.WEB_PUSH_VAPID_PRIVATE_KEY !== undefined &&
      parsed.WEB_PUSH_SUBJECT !== undefined
        ? {
            publicKey: parsed.WEB_PUSH_VAPID_PUBLIC_KEY,
            privateKey: new ProviderCredential(
              parsed.WEB_PUSH_VAPID_PRIVATE_KEY,
            ),
            subject: parsed.WEB_PUSH_SUBJECT,
          }
        : undefined,
    publicKey: parsed.WEB_PUSH_VAPID_PUBLIC_KEY,
    missing,
  };
}

/**
 * Native app push (mobile, 2026-12-04): which FCM / APNs credentials are
 * present, by NAME only; `loadMobilePushConfig` below reads the values for
 * the workers' senders. A transport with any credential missing (or a
 * service account that is not valid JSON) stays disabled ("not connected").
 *
 *   FCM (Android, and iOS through Firebase): FCM_PROJECT_ID,
 *     FCM_SERVICE_ACCOUNT_JSON (secret: the service account key JSON).
 *   APNs (iOS direct): APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID,
 *     APNS_PRIVATE_KEY (secret: the .p8 token-signing key),
 *     APNS_ENVIRONMENT (production | sandbox).
 *
 * A value beginning `disabled-` counts as absent, as for VAPID.
 */
export const FCM_ENV_NAMES = [
  "FCM_PROJECT_ID",
  "FCM_SERVICE_ACCOUNT_JSON",
] as const;
export const APNS_ENV_NAMES = [
  "APNS_KEY_ID",
  "APNS_TEAM_ID",
  "APNS_BUNDLE_ID",
  "APNS_PRIVATE_KEY",
  "APNS_ENVIRONMENT",
] as const;

export type MobilePushCredentialStatus = {
  readonly fcm: { readonly present: boolean; readonly missing: string[] };
  readonly apns: { readonly present: boolean; readonly missing: string[] };
};

export function mobilePushCredentialStatus(
  env: EnvironmentInput,
): MobilePushCredentialStatus {
  const absent = (name: string): boolean => {
    const value = env[name];
    return (
      typeof value !== "string" ||
      value.trim() === "" ||
      value.trim().startsWith("disabled-")
    );
  };
  const fcmMissing = FCM_ENV_NAMES.filter(absent);
  const apnsMissing = APNS_ENV_NAMES.filter(absent);
  return {
    fcm: { present: fcmMissing.length === 0, missing: fcmMissing },
    apns: { present: apnsMissing.length === 0, missing: apnsMissing },
  };
}

const ServiceAccountSchema = z.object({
  client_email: z.string().email(),
  private_key: z.string().min(1),
  token_uri: z.string().url().default("https://oauth2.googleapis.com/token"),
});

/** A PEM kept in one env line usually arrives with its newlines escaped. */
const pem = (value: string): string => value.replace(/\\n/g, "\n");

export type MobilePushConfig = {
  readonly fcm:
    | {
        readonly projectId: string;
        readonly clientEmail: string;
        readonly privateKey: ProviderCredential;
        readonly tokenUri: string;
      }
    | undefined;
  readonly apns:
    | {
        readonly keyId: string;
        readonly teamId: string;
        readonly bundleId: string;
        readonly privateKey: ProviderCredential;
        readonly environment: "production" | "sandbox";
      }
    | undefined;
  /** Credential NAMES that are absent or unusable, per transport. */
  readonly fcmMissing: readonly string[];
  readonly apnsMissing: readonly string[];
};

export function loadMobilePushConfig(env: EnvironmentInput): MobilePushConfig {
  const status = mobilePushCredentialStatus(env);
  const value = (name: string): string => (env[name] ?? "").trim();
  let fcm: MobilePushConfig["fcm"];
  const fcmMissing = [...status.fcm.missing];
  if (status.fcm.present) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value("FCM_SERVICE_ACCOUNT_JSON"));
    } catch {
      parsed = null;
    }
    const account = ServiceAccountSchema.safeParse(parsed);
    if (account.success) {
      fcm = {
        projectId: value("FCM_PROJECT_ID"),
        clientEmail: account.data.client_email,
        privateKey: new ProviderCredential(pem(account.data.private_key)),
        tokenUri: account.data.token_uri,
      };
    } else {
      fcmMissing.push("FCM_SERVICE_ACCOUNT_JSON");
    }
  }
  let apns: MobilePushConfig["apns"];
  const apnsMissing = [...status.apns.missing];
  if (status.apns.present) {
    const environment = value("APNS_ENVIRONMENT");
    if (environment === "production" || environment === "sandbox") {
      apns = {
        keyId: value("APNS_KEY_ID"),
        teamId: value("APNS_TEAM_ID"),
        bundleId: value("APNS_BUNDLE_ID"),
        privateKey: new ProviderCredential(pem(value("APNS_PRIVATE_KEY"))),
        environment,
      };
    } else {
      apnsMissing.push("APNS_ENVIRONMENT");
    }
  }
  return { fcm, apns, fcmMissing, apnsMissing };
}
