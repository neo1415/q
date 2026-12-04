import {
  createApnsPushProvider,
  createFcmPushProvider,
  createWebPushSender,
  disabledMobilePushProvider,
  unavailableWebPushSender,
  type MobilePushProviders,
} from "@capital-q/communication";
import {
  loadMobilePushConfig,
  loadWebPushConfig,
} from "@capital-q/config/web-push";

type InfoLogger = {
  readonly info: (fields: Record<string, unknown>, message: string) => void;
};

/**
 * Notices beyond the app (AUTO block, ADR 0030): Web Push to the person's
 * browsers (VAPID, free) and native app push (FCM for Android, APNs for
 * iOS). Each transport that is not configured says so in the log, with
 * credential NAMES only, rather than imply delivery.
 */
export function pushTransports(
  env: NodeJS.ProcessEnv,
  logger: InfoLogger,
): {
  readonly push: ReturnType<typeof createWebPushSender>;
  readonly mobile: MobilePushProviders;
} {
  const webPush = loadWebPushConfig(env);
  if (webPush.vapid === undefined) {
    logger.info(
      { missing: webPush.missing },
      "web push disabled: VAPID not configured (in-app and email continue)",
    );
  }
  // Native app push (mobile, 2026-12-04): a transport without its full
  // credentials stays disabled, so its devices are never sent to.
  const mobile = loadMobilePushConfig(env);
  if (mobile.fcm === undefined || mobile.apns === undefined) {
    logger.info(
      { fcmMissing: mobile.fcmMissing, apnsMissing: mobile.apnsMissing },
      "app push partly or not connected (web push, in-app and email continue)",
    );
  }
  return {
    push:
      webPush.vapid === undefined
        ? unavailableWebPushSender
        : createWebPushSender({
            publicKey: webPush.vapid.publicKey,
            privateKey: webPush.vapid.privateKey.reveal(),
            subject: webPush.vapid.subject,
          }),
    mobile: {
      fcm:
        mobile.fcm === undefined
          ? disabledMobilePushProvider("fcm")
          : createFcmPushProvider({
              projectId: mobile.fcm.projectId,
              account: {
                clientEmail: mobile.fcm.clientEmail,
                privateKey: mobile.fcm.privateKey.reveal(),
                tokenUri: mobile.fcm.tokenUri,
              },
            }),
      apns:
        mobile.apns === undefined
          ? disabledMobilePushProvider("apns")
          : createApnsPushProvider({
              credentials: {
                keyId: mobile.apns.keyId,
                teamId: mobile.apns.teamId,
                bundleId: mobile.apns.bundleId,
                privateKey: mobile.apns.privateKey.reveal(),
                environment: mobile.apns.environment,
              },
            }),
    },
  };
}
