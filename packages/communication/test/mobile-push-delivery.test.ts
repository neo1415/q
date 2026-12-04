import { describe, expect, it } from "vitest";

import {
  createNotificationDelivery,
  disabledMobilePushProvider,
  disabledMobilePushProviders,
  type MobilePushDevice,
  type MobilePushOutcome,
  type MobilePushProvider,
  type PushMessage,
  type WebPushSender,
} from "../src/index.js";
import { createFakeAppEmail } from "../src/testing/index.js";

/**
 * Mobile groundwork (2026-12-04): a notice fans out to Web Push and to the
 * person's registered app devices whose transport is connected. A disabled
 * transport is skipped and never reported as sent; a provider error is one
 * failure for that device and never stops Web Push.
 */

const USER = "b0000000-0000-4000-8000-000000000001";
const NOTICE = {
  id: "f0000000-0000-4000-8000-000000000001",
  user_id: USER,
  title: "Q needs your times",
  body: "Two investors asked to meet.",
  link_path: "/schedule",
  join_url: null,
  priority: "NEEDS_YOU",
  created_at: new Date(),
};
const APP_DEVICES: MobilePushDevice[] = [
  {
    id: "dev-android",
    platform: "android",
    provider: "fcm",
    token: "fcm:tok-a",
  },
  { id: "dev-ios", platform: "ios", provider: "apns", token: "b".repeat(64) },
];

function fakeSql() {
  const statements: { text: string; values: unknown[] }[] = [];
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/gu, " ");
    statements.push({ text, values });
    if (text.includes("from communication.notification_settings"))
      return Promise.resolve([{ push: true, email: false }]);
    if (text.includes("from communication.notifications n"))
      return Promise.resolve([NOTICE]);
    if (
      text.includes(
        "select id, endpoint, p256dh, auth from communication.push_subscriptions",
      )
    )
      return Promise.resolve([
        {
          id: "web-1",
          endpoint: "https://push.example.invalid/1",
          p256dh: "k",
          auth: "a",
        },
      ]);
    if (text.includes("from communication.push_devices"))
      return Promise.resolve(APP_DEVICES);
    return Promise.resolve([]);
  };
  return { sql: sql as never, statements };
}

function recordingWebPush() {
  const sent: string[] = [];
  const sender: WebPushSender = {
    available: true,
    publicKey: "test",
    send: (subscription) => {
      sent.push(subscription.endpoint);
      return Promise.resolve("SENT");
    },
  };
  return { sender, sent };
}

function fakeProvider(
  transport: "fcm" | "apns",
  answer: () => Promise<MobilePushOutcome>,
) {
  const sent: { device: MobilePushDevice; message: PushMessage }[] = [];
  const provider: MobilePushProvider = {
    transport,
    available: true,
    send: (device, message) => {
      sent.push({ device, message });
      return answer();
    },
  };
  return { provider, sent };
}

function deliveryWith(
  sql: never,
  web: WebPushSender,
  mobile: Parameters<typeof createNotificationDelivery>[0]["mobile"],
) {
  return createNotificationDelivery({
    sql,
    push: web,
    mobile,
    email: createFakeAppEmail(),
    emailOf: () => Promise.resolve(null),
    appOrigin: null,
  });
}

describe("notice delivery to app devices", () => {
  it("sends to web push and to each connected app device; a disabled transport is skipped", async () => {
    const { sql, statements } = fakeSql();
    const web = recordingWebPush();
    const fcm = fakeProvider("fcm", () => Promise.resolve("SENT"));
    const result = await deliveryWith(sql, web.sender, {
      fcm: fcm.provider,
      apns: disabledMobilePushProvider("apns"),
    }).tick();

    expect(result.pushed).toBe(1);
    expect(web.sent).toEqual(["https://push.example.invalid/1"]);
    expect(fcm.sent.map((entry) => entry.device.id)).toEqual(["dev-android"]);
    expect(fcm.sent[0]?.message).toMatchObject({
      title: NOTICE.title,
      path: "/schedule",
      tag: NOTICE.id,
      urgent: true,
    });
    const deviceUpdates = statements.filter((s) =>
      s.text.includes("update communication.push_devices"),
    );
    expect(deviceUpdates).toHaveLength(1);
    expect(deviceUpdates[0]?.text).toContain("last_success_at");
    expect(deviceUpdates[0]?.values).toContain("dev-android");
  });

  it("with every transport disabled, never reads app devices and web push continues", async () => {
    const { sql, statements } = fakeSql();
    const web = recordingWebPush();
    await deliveryWith(sql, web.sender, disabledMobilePushProviders).tick();
    expect(web.sent).toHaveLength(1);
    expect(
      statements.some((s) => s.text.includes("communication.push_devices")),
    ).toBe(false);
  });

  it("a disabled transport says not connected rather than faking a send", async () => {
    const outcome = await disabledMobilePushProvider("fcm").send(
      APP_DEVICES[0] as MobilePushDevice,
      { title: "t", body: null, path: null, tag: "x", urgent: false },
    );
    expect(outcome).toBe("NOT_CONNECTED");
  });

  it("a gone token is revoked, and a provider error never stops web push", async () => {
    const { sql, statements } = fakeSql();
    const web = recordingWebPush();
    const fcm = fakeProvider("fcm", () => Promise.resolve("GONE"));
    const apns = fakeProvider("apns", () =>
      Promise.reject(new Error("transport down")),
    );
    const result = await deliveryWith(sql, web.sender, {
      fcm: fcm.provider,
      apns: apns.provider,
    }).tick();

    expect(result.pushed).toBe(1);
    expect(web.sent).toHaveLength(1);
    const failures = statements.filter((s) =>
      s.text.includes("update communication.push_devices set failures"),
    );
    expect(failures.map((s) => s.values)).toEqual([
      [true, 20, "dev-android"],
      [false, 20, "dev-ios"],
    ]);
  });
});
