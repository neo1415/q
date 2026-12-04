import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { parseApiConfig } from "@capital-q/config/api";
import { PushDeviceDtoSchema } from "@capital-q/contracts";
import type {
  PushDevice,
  PushDeviceRegistration,
  PushDeviceStore,
  PushSubscriptionStore,
} from "@capital-q/communication";
import {
  AuthUserIdSchema,
  MembershipIdSchema,
  OrganisationIdSchema,
  TenantIdSchema,
  UserIdSchema,
} from "@capital-q/security";

import { createApp } from "../src/app.js";

/**
 * Native app push devices (mobile groundwork, 2026-12-04): a signed-in
 * person registers and unregisters their own installed app; the token is
 * never returned; another person's device is the 404 of a missing one; a
 * re-registration is the same device.
 */

const TENANT = TenantIdSchema.parse("c0000000-0000-4000-8000-000000000001");
const USER_A = "b0000000-0000-4000-8000-00000000000a";
const USER_B = "b0000000-0000-4000-8000-00000000000b";
const APNS_TOKEN = "a".repeat(64);
const FCM_TOKEN = `fcm-token:${"F".repeat(150)}`;

type Row = PushDevice & {
  readonly tenantId: string;
  readonly userId: string;
  readonly token: string;
};

function memoryDevices() {
  const rows: Row[] = [];
  const store: PushDeviceStore = {
    register: (actor, device: PushDeviceRegistration) => {
      // As the SQL: the token leaves any other person; same person refreshes.
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const row = rows[i];
        if (row?.token === device.token && row.userId !== actor.userId) {
          rows.splice(i, 1);
        }
      }
      const index = rows.findIndex(
        (row) => row.userId === actor.userId && row.token === device.token,
      );
      const now = new Date("2026-12-04T10:00:00.000Z");
      const existing = index === -1 ? undefined : rows[index];
      const row: Row = {
        id: existing?.id ?? randomUUID(),
        tenantId: actor.tenantId,
        userId: actor.userId,
        token: device.token,
        platform: device.platform,
        provider: device.provider,
        appVersion: device.appVersion,
        createdAt: existing?.createdAt ?? now,
        lastSeenAt: now,
      };
      if (index === -1) rows.push(row);
      else rows[index] = row;
      return Promise.resolve({
        id: row.id,
        platform: row.platform,
        provider: row.provider,
        appVersion: row.appVersion,
        createdAt: row.createdAt,
        lastSeenAt: row.lastSeenAt,
        created: existing === undefined,
      });
    },
    unregister: (actor, deviceId) => {
      const index = rows.findIndex(
        (row) =>
          row.id === deviceId &&
          row.userId === actor.userId &&
          row.tenantId === actor.tenantId,
      );
      if (index === -1) return Promise.resolve(false);
      rows.splice(index, 1);
      return Promise.resolve(true);
    },
  };
  return { store, rows };
}

const noSubscriptions: PushSubscriptionStore = {
  subscribe: () => Promise.resolve(),
  unsubscribe: () => Promise.resolve(),
  settings: () => Promise.resolve({ push: true, email: true, devices: 0 }),
  saveSettings: () => Promise.resolve(),
};

function appFor(userId: string | null, devices: PushDeviceStore) {
  return createApp(
    parseApiConfig({ NODE_ENV: "test" }),
    {
      authenticator: {
        authenticate: () =>
          Promise.resolve(
            userId === null
              ? null
              : {
                  authUserId: AuthUserIdSchema.parse(`a${userId.slice(1)}`),
                },
          ),
      },
      resolver: {
        resolveHumanContext: () =>
          Promise.resolve({
            status: "RESOLVED",
            context: {
              userId: UserIdSchema.parse(userId ?? USER_A),
              tenantId: TENANT,
              organisationId: OrganisationIdSchema.parse(
                "d0000000-0000-4000-8000-000000000001",
              ),
              membershipId: MembershipIdSchema.parse(
                "e0000000-0000-4000-8000-000000000001",
              ),
              actorType: "HUMAN",
            },
          }),
      },
      identities: { lookup: () => Promise.resolve(null) },
    },
    {
      push: { subscriptions: noSubscriptions, publicKey: null, devices },
    },
  ).app;
}

async function call(
  userId: string | null,
  devices: PushDeviceStore,
  method: "POST" | "DELETE",
  url: string,
  payload?: Record<string, unknown>,
) {
  const app = appFor(userId, devices);
  const response = await app.inject({
    method,
    url,
    headers: { authorization: "Bearer test" },
    ...(payload === undefined ? {} : { payload }),
  });
  await app.close();
  return response;
}

describe("push device routes", () => {
  it("registers the person's own device and never returns the token", async () => {
    const devices = memoryDevices();
    const response = await call(
      USER_A,
      devices.store,
      "POST",
      "/v1/push/devices",
      {
        platform: "ios",
        provider: "apns",
        token: APNS_TOKEN,
        appVersion: "1.0.0+12",
      },
    );
    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = PushDeviceDtoSchema.parse(response.json());
    expect(body.platform).toBe("ios");
    expect(response.body).not.toContain(APNS_TOKEN);
    expect(devices.rows).toHaveLength(1);
    expect(devices.rows[0]?.userId).toBe(USER_A);
    expect(devices.rows[0]?.tenantId).toBe(TENANT);
  });

  it("re-registering the same token is the same device (200, same id)", async () => {
    const devices = memoryDevices();
    const payload = { platform: "android", provider: "fcm", token: FCM_TOKEN };
    const first = await call(
      USER_A,
      devices.store,
      "POST",
      "/v1/push/devices",
      payload,
    );
    const again = await call(
      USER_A,
      devices.store,
      "POST",
      "/v1/push/devices",
      {
        ...payload,
        appVersion: "1.0.1",
      },
    );
    expect(first.statusCode).toBe(201);
    expect(again.statusCode).toBe(200);
    expect(again.json<{ id: string }>().id).toBe(
      first.json<{ id: string }>().id,
    );
    expect(again.json<{ appVersion: string }>().appVersion).toBe("1.0.1");
    expect(devices.rows).toHaveLength(1);
  });

  it("refuses an invalid registration with problem details, storing nothing", async () => {
    const devices = memoryDevices();
    for (const payload of [
      { platform: "android", provider: "apns", token: APNS_TOKEN },
      { platform: "ios", provider: "apns", token: "short" },
      { platform: "ios", provider: "apns", token: APNS_TOKEN, userId: USER_B },
    ]) {
      const response = await call(
        USER_A,
        devices.store,
        "POST",
        "/v1/push/devices",
        payload,
      );
      expect(response.statusCode).toBe(422);
      expect(response.headers["content-type"]).toContain(
        "application/problem+json",
      );
    }
    expect(devices.rows).toHaveLength(0);
  });

  it("answers 401 without a signed-in person", async () => {
    const devices = memoryDevices();
    const post = await call(null, devices.store, "POST", "/v1/push/devices", {
      platform: "ios",
      provider: "apns",
      token: APNS_TOKEN,
    });
    const del = await call(
      null,
      devices.store,
      "DELETE",
      `/v1/push/devices/${randomUUID()}`,
    );
    expect(post.statusCode).toBe(401);
    expect(del.statusCode).toBe(401);
    expect(devices.rows).toHaveLength(0);
  });

  it("unregisters the person's own device; another person's is the same 404 as a missing one", async () => {
    const devices = memoryDevices();
    const registered = await call(
      USER_A,
      devices.store,
      "POST",
      "/v1/push/devices",
      {
        platform: "ios",
        provider: "apns",
        token: APNS_TOKEN,
      },
    );
    const id = registered.json<{ id: string }>().id;

    const byB = await call(
      USER_B,
      devices.store,
      "DELETE",
      `/v1/push/devices/${id}`,
    );
    const missing = await call(
      USER_B,
      devices.store,
      "DELETE",
      `/v1/push/devices/${randomUUID()}`,
    );
    const notAnId = await call(
      USER_B,
      devices.store,
      "DELETE",
      "/v1/push/devices/nope",
    );
    for (const response of [byB, missing, notAnId]) {
      expect(response.statusCode).toBe(404);
      expect(response.json<{ code: string }>().code).toBe("RESOURCE_NOT_FOUND");
    }
    expect(devices.rows).toHaveLength(1);

    const byA = await call(
      USER_A,
      devices.store,
      "DELETE",
      `/v1/push/devices/${id}`,
    );
    expect(byA.statusCode).toBe(204);
    expect(devices.rows).toHaveLength(0);
  });
});
