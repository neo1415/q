import type { PushMessage, PushOutcome } from "./web-push.js";

/**
 * Native app push (mobile groundwork, 2026-12-04): the adapter a notice
 * goes through to reach a person's installed iOS/Android app, beside the
 * Web Push sender. One provider per transport (FCM, APNs); the provider SDK
 * or HTTP client stays behind this interface.
 *
 * The senders are `fcm.ts` and `apns.ts`; the workers build each one only
 * when its credentials are all set. Otherwise the provider is the disabled
 * one: `available` is false, delivery skips it, and a direct send answers
 * NOT_CONNECTED. It never reports a send that did not happen.
 */

export type MobilePushTransport = "fcm" | "apns";

export type MobilePushDevice = {
  readonly id: string;
  readonly platform: "ios" | "android";
  readonly provider: MobilePushTransport;
  /** The device token: a capability, never logged or returned. */
  readonly token: string;
};

/** As Web Push, plus NOT_CONNECTED: no transport, nothing was attempted. */
export type MobilePushOutcome = PushOutcome | "NOT_CONNECTED";

export type MobilePushProvider = {
  readonly transport: MobilePushTransport;
  readonly available: boolean;
  readonly send: (
    device: MobilePushDevice,
    message: PushMessage,
  ) => Promise<MobilePushOutcome>;
};

export function disabledMobilePushProvider(
  transport: MobilePushTransport,
): MobilePushProvider {
  return {
    transport,
    available: false,
    send: () => Promise.resolve("NOT_CONNECTED"),
  };
}

/** One provider per transport; absent or unavailable means not connected. */
export type MobilePushProviders = Readonly<
  Partial<Record<MobilePushTransport, MobilePushProvider>>
>;

export const disabledMobilePushProviders: MobilePushProviders = {
  fcm: disabledMobilePushProvider("fcm"),
  apns: disabledMobilePushProvider("apns"),
};

export function mobilePushConnected(providers: MobilePushProviders): boolean {
  return Object.values(providers).some((provider) => provider.available);
}
