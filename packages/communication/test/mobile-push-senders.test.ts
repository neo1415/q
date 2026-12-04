import { generateKeyPairSync, verify, type KeyObject } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  createApnsPushProvider,
  createFcmPushProvider,
  type Http2Exchange,
  type MobilePushDevice,
} from "../src/index.js";

const NOW = Date.parse("2026-12-04T19:00:00Z");
const message = {
  title: "Halyard replied",
  body: "They can talk on Tuesday.",
  path: "/relationships",
  tag: "rel-1",
  urgent: true,
} as const;

const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = (key: KeyObject): string =>
  key.export({ type: "pkcs8", format: "pem" }).toString();

const android: MobilePushDevice = {
  id: "d1",
  platform: "android",
  provider: "fcm",
  token: "fcm-device-token",
};
const iphone: MobilePushDevice = {
  id: "d2",
  platform: "ios",
  provider: "apns",
  token: "a".repeat(64),
};

const text = (value: unknown): string =>
  typeof value === "string" ? value : value instanceof URL ? value.href : "";

const decode = (part: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(part, "base64url").toString()) as Record<
    string,
    unknown
  >;

function fcmWith(answer: Response) {
  const doFetch = vi.fn<typeof fetch>((input) =>
    Promise.resolve(
      text(input).includes("oauth2")
        ? Response.json({ access_token: "ya29.test", expires_in: 3600 })
        : answer.clone(),
    ),
  );
  const provider = createFcmPushProvider({
    projectId: "capital-q-test",
    account: {
      clientEmail: "push@capital-q-test.iam.gserviceaccount.com",
      privateKey: pem(rsa.privateKey),
      tokenUri: "https://oauth2.googleapis.com/token",
    },
    fetch: doFetch,
    now: () => NOW,
  });
  return { provider, doFetch };
}

describe("FCM v1 sender (mobile, 4 Dec 2026)", () => {
  it("signs its own assertion, sends once, and reuses the access token", async () => {
    const { provider, doFetch } = fcmWith(Response.json({ name: "m/1" }));
    expect(await provider.send(android, message)).toBe("SENT");
    expect(await provider.send(android, message)).toBe("SENT");
    const calls = doFetch.mock.calls.map(([url]) => text(url));
    expect(calls.filter((url) => url.includes("oauth2"))).toHaveLength(1);
    expect(calls[1]).toBe(
      "https://fcm.googleapis.com/v1/projects/capital-q-test/messages:send",
    );

    const form = new URLSearchParams(text(doFetch.mock.calls[0]?.[1]?.body));
    const [head = "", claims = "", signature = ""] = (
      form.get("assertion") ?? ""
    ).split(".");
    expect(decode(head)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(claims)).toMatchObject({
      iss: "push@capital-q-test.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      iat: NOW / 1000,
      exp: NOW / 1000 + 3600,
    });
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(`${head}.${claims}`),
        rsa.publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);

    const sent = JSON.parse(text(doFetch.mock.calls[1]?.[1]?.body)) as {
      message: Record<string, unknown>;
    };
    expect(sent.message).toMatchObject({
      token: "fcm-device-token",
      notification: { title: "Halyard replied" },
      data: { tag: "rel-1", path: "/relationships" },
      android: { priority: "HIGH", collapse_key: "rel-1" },
    });
  });

  it("reads an unregistered token as GONE and other refusals as FAILED", async () => {
    const gone = fcmWith(
      Response.json(
        {
          error: {
            status: "NOT_FOUND",
            details: [{ errorCode: "UNREGISTERED" }],
          },
        },
        { status: 404 },
      ),
    );
    expect(await gone.provider.send(android, message)).toBe("GONE");
    const bad = fcmWith(
      Response.json({ error: { status: "INTERNAL" } }, { status: 500 }),
    );
    expect(await bad.provider.send(android, message)).toBe("FAILED");
  });

  it("never reports SENT when it cannot get an access token", async () => {
    const provider = createFcmPushProvider({
      projectId: "p",
      account: {
        clientEmail: "a@b.iam.gserviceaccount.com",
        privateKey: pem(rsa.privateKey),
        tokenUri: "https://oauth2.googleapis.com/token",
      },
      fetch: () => Promise.resolve(new Response("no", { status: 400 })),
      now: () => NOW,
    });
    expect(await provider.send(android, message)).toBe("FAILED");
  });
});

function apnsWith(answer: { status: number; body: string }) {
  const exchange = vi.fn<Http2Exchange>(() => Promise.resolve(answer));
  const provider = createApnsPushProvider({
    credentials: {
      keyId: "KEY1234567",
      teamId: "TEAM123456",
      bundleId: "com.capitalq.app",
      privateKey: pem(ec.privateKey),
      environment: "sandbox",
    },
    exchange,
    now: () => NOW,
  });
  return { provider, exchange };
}

describe("APNs sender (mobile, 4 Dec 2026)", () => {
  it("sends to the device path with a valid ES256 provider token", async () => {
    const { provider, exchange } = apnsWith({ status: 200, body: "" });
    expect(await provider.send(iphone, message)).toBe("SENT");
    const request = exchange.mock.calls[0]?.[0];
    expect(request?.origin).toBe("https://api.sandbox.push.apple.com");
    expect(request?.path).toBe(`/3/device/${"a".repeat(64)}`);
    expect(request?.headers).toMatchObject({
      "apns-topic": "com.capitalq.app",
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-collapse-id": "rel-1",
    });
    const [head = "", claims = "", signature = ""] = (
      request?.headers["authorization"] ?? ""
    )
      .replace("bearer ", "")
      .split(".");
    expect(decode(head)).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(decode(claims)).toEqual({ iss: "TEAM123456", iat: NOW / 1000 });
    expect(
      verify(
        "sha256",
        Buffer.from(`${head}.${claims}`),
        { key: ec.publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
    expect(JSON.parse(request?.body ?? "{}")).toMatchObject({
      aps: { alert: { title: "Halyard replied" }, sound: "default" },
      path: "/relationships",
    });
  });

  it("reads 410 and BadDeviceToken as GONE, other refusals as FAILED", async () => {
    expect(
      await apnsWith({
        status: 410,
        body: '{"reason":"Unregistered"}',
      }).provider.send(iphone, message),
    ).toBe("GONE");
    expect(
      await apnsWith({
        status: 400,
        body: '{"reason":"BadDeviceToken"}',
      }).provider.send(iphone, message),
    ).toBe("GONE");
    expect(
      await apnsWith({
        status: 403,
        body: '{"reason":"ExpiredProviderToken"}',
      }).provider.send(iphone, message),
    ).toBe("FAILED");
  });

  it("sends nothing for a token that is not an Apple device token", async () => {
    const { provider, exchange } = apnsWith({ status: 200, body: "" });
    expect(
      await provider.send({ ...iphone, token: "../../3/device/x" }, message),
    ).toBe("GONE");
    expect(exchange).not.toHaveBeenCalled();
  });

  it("reads a transport failure as FAILED", async () => {
    const provider = createApnsPushProvider({
      credentials: {
        keyId: "K",
        teamId: "T",
        bundleId: "b",
        privateKey: pem(ec.privateKey),
        environment: "production",
      },
      exchange: () => Promise.reject(new Error("reset")),
      now: () => NOW,
    });
    expect(await provider.send(iphone, message)).toBe("FAILED");
  });
});
