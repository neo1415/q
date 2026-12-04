import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseDatabaseConfig } from "@capital-q/config/database";
import {
  createRequestDatabaseClient,
  type RequestDatabase,
} from "@capital-q/database";

import {
  createNotificationDelivery,
  createPushDeviceStore,
  unavailableWebPushSender,
  type MobilePushDevice,
  type MobilePushProvider,
} from "../src/index.js";
import { createFakeAppEmail } from "../src/testing/index.js";

/**
 * Mobile groundwork (2026-12-04): native app push devices against the local
 * database -- register is idempotent per (person, token), a token moves to
 * whoever registers it last, unregister is owner-only, and a notice reaches
 * a connected transport while a gone token is revoked.
 */

const TEST_DATABASE_URL =
  process.env["CQ_TEST_DATABASE_URL"] ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

describe("push devices against PostgreSQL", () => {
  let db: RequestDatabase;
  const tenant = randomUUID();
  const people: { tenantId: string; userId: string }[] = [];

  beforeAll(async () => {
    db = createRequestDatabaseClient(
      parseDatabaseConfig({
        NODE_ENV: "test",
        CAPITAL_Q_ENV: "local",
        DATABASE_URL: TEST_DATABASE_URL,
        DATABASE_POOL_MAX: "2",
        DATABASE_CONNECT_TIMEOUT_SECONDS: "5",
      }),
    );
    await db.sql`insert into identity.tenants (id, name) values (${tenant}, 'Push devices tenant')`;
    for (let i = 0; i < 2; i += 1) {
      const authId = randomUUID();
      await db.sql`insert into auth.users (id, email) values (${authId}, ${`${authId.slice(0, 8)}@devices.example.invalid`})`;
      const [profile] = await db.sql<{ id: string }[]>`
        select id from identity.user_profiles where auth_user_id = ${authId}`;
      people.push({ tenantId: tenant, userId: profile?.id ?? "" });
    }
  });

  afterAll(async () => {
    await db.close();
  });

  it("registers idempotently, moves a token between people, and unregisters only for its owner", async () => {
    const store = createPushDeviceStore(db.sql);
    const [a, b] = people as [(typeof people)[0], (typeof people)[0]];
    const token = `fcm:${randomUUID()}`;
    const first = await store.register(a, {
      platform: "android",
      provider: "fcm",
      token,
      appVersion: "1.0.0",
    });
    const again = await store.register(a, {
      platform: "android",
      provider: "fcm",
      token,
      appVersion: "1.0.1",
    });
    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    expect(again.id).toBe(first.id);
    expect(again.appVersion).toBe("1.0.1");

    // B cannot remove A's device.
    expect(await store.unregister(b, first.id)).toBe(false);

    // The same phone signs in as B: the token leaves A.
    const moved = await store.register(b, {
      platform: "android",
      provider: "fcm",
      token,
      appVersion: null,
    });
    expect(moved.created).toBe(true);
    const owners = await db.sql<{ user_id: string }[]>`
      select user_id from communication.push_devices where token = ${token}`;
    expect(owners.map((row) => row.user_id)).toEqual([b.userId]);

    expect(await store.unregister(b, moved.id)).toBe(true);
    expect(await store.unregister(b, moved.id)).toBe(false);
  });

  it("delivers a notice to a connected transport and revokes a gone token", async () => {
    const store = createPushDeviceStore(db.sql);
    const [a] = people as [(typeof people)[0]];
    const ok = await store.register(a, {
      platform: "ios",
      provider: "apns",
      token: randomUUID().replaceAll("-", "").repeat(2),
      appVersion: null,
    });
    const gone = await store.register(a, {
      platform: "android",
      provider: "fcm",
      token: `fcm:gone:${randomUUID()}`,
      appVersion: null,
    });
    const sent: string[] = [];
    const provider = (transport: "fcm" | "apns"): MobilePushProvider => ({
      transport,
      available: true,
      send: (device: MobilePushDevice) => {
        sent.push(device.id);
        return Promise.resolve(
          device.token.startsWith("fcm:gone:") ? "GONE" : "SENT",
        );
      },
    });
    await db.sql`
      insert into communication.notifications (tenant_id, user_id, kind, title, dedupe_key, priority)
      values (${tenant}, ${a.userId}, 'Q_WORK', 'Q needs you', ${`work:${a.userId}:app`}, 'NEEDS_YOU')`;
    const delivery = createNotificationDelivery({
      sql: db.sql,
      push: unavailableWebPushSender,
      mobile: { fcm: provider("fcm"), apns: provider("apns") },
      email: createFakeAppEmail(),
      emailOf: () => Promise.resolve(null),
      appOrigin: null,
    });
    await delivery.tick();
    expect(sent.sort()).toEqual([ok.id, gone.id].sort());
    const rows = await db.sql<
      { id: string; revoked: boolean; success: boolean }[]
    >`
      select id, revoked_at is not null as revoked, last_success_at is not null as success
        from communication.push_devices where user_id = ${a.userId}`;
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(ok.id)).toMatchObject({ revoked: false, success: true });
    expect(byId.get(gone.id)).toMatchObject({ revoked: true, success: false });
  });
});
