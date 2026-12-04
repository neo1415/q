import { describe, expect, it } from "vitest";

import { loadMobilePushConfig, loadWebPushConfig } from "../src/web-push.js";

const PUBLIC =
  "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const PRIVATE = "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94";

describe("loadWebPushConfig", () => {
  it("composes VAPID when all three are set, revealing the key only on request", () => {
    const config = loadWebPushConfig({
      WEB_PUSH_VAPID_PUBLIC_KEY: PUBLIC,
      WEB_PUSH_VAPID_PRIVATE_KEY: PRIVATE,
      WEB_PUSH_SUBJECT: "mailto:q@example.invalid",
    });
    expect(config.missing).toEqual([]);
    expect(config.vapid?.publicKey).toBe(PUBLIC);
    expect(JSON.stringify(config)).not.toContain(PRIVATE);
    expect(config.vapid?.privateKey.reveal()).toBe(PRIVATE);
  });

  it("treats disabled- values as absent and names what is missing", () => {
    const config = loadWebPushConfig({
      WEB_PUSH_VAPID_PUBLIC_KEY: PUBLIC,
      WEB_PUSH_VAPID_PRIVATE_KEY: "disabled-locally-000000000000",
    });
    expect(config.vapid).toBeUndefined();
    expect(config.missing).toEqual([
      "WEB_PUSH_VAPID_PRIVATE_KEY",
      "WEB_PUSH_SUBJECT",
    ]);
  });

  it("gives the public key on its own, for the API that never holds the private one", () => {
    const config = loadWebPushConfig({
      WEB_PUSH_VAPID_PUBLIC_KEY: PUBLIC,
      WEB_PUSH_SUBJECT: "mailto:q@example.invalid",
    });
    expect(config.vapid).toBeUndefined();
    expect(config.publicKey).toBe(PUBLIC);
  });

  it("rejects a malformed key", () => {
    expect(() =>
      loadWebPushConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: "not a key" }),
    ).toThrow();
  });
});

describe("loadMobilePushConfig (mobile, 4 Dec 2026)", () => {
  const apns = {
    APNS_KEY_ID: "KEY1234567",
    APNS_TEAM_ID: "TEAM123456",
    APNS_BUNDLE_ID: "com.capitalq.app",
    APNS_PRIVATE_KEY:
      "test-key-start\\nabc\\ntest-key-end",
    APNS_ENVIRONMENT: "sandbox",
  };

  it("keeps both transports off and names what is missing when nothing is set", () => {
    const config = loadMobilePushConfig({});
    expect(config.fcm).toBeUndefined();
    expect(config.apns).toBeUndefined();
    expect(config.fcmMissing).toEqual([
      "FCM_PROJECT_ID",
      "FCM_SERVICE_ACCOUNT_JSON",
    ]);
    expect(config.apnsMissing).toHaveLength(5);
  });

  it("reads APNs with its PEM newlines restored, and never prints the key", () => {
    const config = loadMobilePushConfig(apns);
    expect(config.apns?.environment).toBe("sandbox");
    expect(config.apns?.privateKey.reveal()).toContain("\nabc\n");
    expect(JSON.stringify(config)).not.toContain("abc");
  });

  it("refuses an unknown APNs environment and a service account that is not JSON", () => {
    expect(
      loadMobilePushConfig({ ...apns, APNS_ENVIRONMENT: "staging" }).apns,
    ).toBeUndefined();
    const fcm = loadMobilePushConfig({
      FCM_PROJECT_ID: "capital-q",
      FCM_SERVICE_ACCOUNT_JSON: "not json",
    });
    expect(fcm.fcm).toBeUndefined();
    expect(fcm.fcmMissing).toContain("FCM_SERVICE_ACCOUNT_JSON");
  });

  it("reads FCM from the service account JSON, with the default token address", () => {
    const config = loadMobilePushConfig({
      FCM_PROJECT_ID: "capital-q",
      FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
        client_email: "push@capital-q.iam.gserviceaccount.com",
        private_key:
          "test-key-start\nxyz\ntest-key-end",
      }),
    });
    expect(config.fcm).toMatchObject({
      projectId: "capital-q",
      clientEmail: "push@capital-q.iam.gserviceaccount.com",
      tokenUri: "https://oauth2.googleapis.com/token",
    });
    expect(config.fcmMissing).toEqual([]);
  });
});
