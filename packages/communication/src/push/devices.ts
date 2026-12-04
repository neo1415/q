import type { DatabaseExecutor } from "@capital-q/database";

import type { MobilePushTransport } from "./mobile-push.js";

/**
 * Native app push devices (mobile groundwork, 2026-12-04). A person
 * registers and unregisters their own installed app's token; the token is
 * stored for the sender only and never read back to a client.
 *
 * Every call takes the person's own resolved context: tenant and user come
 * from the server's ActorContext, never from the request body.
 */

type Owner = { readonly tenantId: string; readonly userId: string };

export type PushDeviceRegistration = {
  readonly platform: "ios" | "android";
  readonly provider: MobilePushTransport;
  readonly token: string;
  readonly appVersion: string | null;
};

export type PushDevice = {
  readonly id: string;
  readonly platform: "ios" | "android";
  readonly provider: MobilePushTransport;
  readonly appVersion: string | null;
  readonly createdAt: Date;
  readonly lastSeenAt: Date;
};

type DeviceRow = {
  id: string;
  platform: "ios" | "android";
  provider: MobilePushTransport;
  app_version: string | null;
  created_at: Date;
  last_seen_at: Date;
  created: boolean;
};

export function createPushDeviceStore(sql: DatabaseExecutor) {
  return {
    /**
     * Register or refresh. The same token for the same person is the same
     * device (created: false). A token that belonged to someone else moves
     * to this person: a shared phone switching accounts must stop notifying
     * the previous one, so their row is removed, not left live.
     */
    register: async (
      actor: Owner,
      device: PushDeviceRegistration,
    ): Promise<PushDevice & { readonly created: boolean }> => {
      const rows = await sql<DeviceRow[]>`
        with moved as (
          delete from communication.push_devices
           where token = ${device.token} and user_id <> ${actor.userId}
        )
        insert into communication.push_devices
          (tenant_id, user_id, platform, provider, token, app_version)
        values (${actor.tenantId}, ${actor.userId}, ${device.platform},
                ${device.provider}, ${device.token}, ${device.appVersion})
        on conflict (user_id, token) do update
          set tenant_id = excluded.tenant_id, platform = excluded.platform,
              provider = excluded.provider, app_version = excluded.app_version,
              last_seen_at = clock_timestamp(), failures = 0, revoked_at = null
        returning id, platform, provider, app_version, created_at, last_seen_at,
                  (xmax = 0) as created`;
      const row = rows[0];
      if (row === undefined) throw new Error("push device was not stored");
      return {
        id: row.id,
        platform: row.platform,
        provider: row.provider,
        appVersion: row.app_version,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        created: row.created,
      };
    },
    /**
     * Unregister one of the person's own devices. False when it is not
     * theirs or does not exist (the route answers the same 404 for both).
     */
    unregister: async (actor: Owner, deviceId: string): Promise<boolean> => {
      const rows = await sql<{ id: string }[]>`
        delete from communication.push_devices
         where id = ${deviceId} and user_id = ${actor.userId}
           and tenant_id = ${actor.tenantId}
        returning id`;
      return rows.length > 0;
    },
  };
}
export type PushDeviceStore = ReturnType<typeof createPushDeviceStore>;
