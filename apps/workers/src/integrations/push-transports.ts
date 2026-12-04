import {
  createWebPushSender,
  disabledMobilePushProviders,
  unavailableWebPushSender,
} from "@capital-q/communication";
import {
  loadWebPushConfig,
  mobilePushCredentialStatus,
} from "@capital-q/config/web-push";

type InfoLogger = {
  readonly info: (fields: Record<string, unknown>, message: string) => void;
};

/**
 * Notices beyond the app (AUTO block, ADR 0030): Web Push to the person's
 * browsers (VAPID, free) and, once built, native app push. Each transport
 * that is not configured says so in the log, with credential NAMES only,
 * rather than imply delivery.
 */
export function pushTransports(
  env: NodeJS.ProcessEnv,
  logger: InfoLogger,
): {
  readonly push: ReturnType<typeof createWebPushSender>;
  readonly mobile: typeof disabledMobilePushProviders;
} {
  const webPush = loadWebPushConfig(env);
  if (webPush.vapid === undefined) {
    logger.info(
      { missing: webPush.missing },
      "web push disabled: VAPID not configured (in-app and email continue)",
    );
  }
  // Native app push (mobile groundwork, 2026-12-04): no FCM/APNs transport
  // is built yet, so app devices are registered but never sent to.
  const mobile = mobilePushCredentialStatus(env);
  logger.info(
    { fcmMissing: mobile.fcm.missing, apnsMissing: mobile.apns.missing },
    "app push not connected: no FCM/APNs transport yet (web push, in-app and email continue)",
  );
  return {
    push:
      webPush.vapid === undefined
        ? unavailableWebPushSender
        : createWebPushSender({
            publicKey: webPush.vapid.publicKey,
            privateKey: webPush.vapid.privateKey.reveal(),
            subject: webPush.vapid.subject,
          }),
    mobile: disabledMobilePushProviders,
  };
}
