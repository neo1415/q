-- Native app push devices (mobile groundwork, 2026-12-04; Flutter
-- feasibility audit gap 3). Beside communication.push_subscriptions (Web
-- Push, ADR 0030), a person's installed iOS/Android app registers its
-- device token here so a notice fans out to the browser and to the app.
--
-- Additive only. Same shape of protection as push_subscriptions:
--   * tenant-owned and person-owned: tenant_id and user_id on every row;
--   * RLS on and forced; the owner reads their own rows while an active
--     member of the row's tenant; no client writes (the API does);
--   * the device token is a capability for reaching the device: no column
--     grant on it to any client role, and the API never returns it;
--   * one row per (person, token): re-registering refreshes it. A token
--     moved to another person (shared device switching accounts) is
--     removed from the previous person by the API, not left live.
-- Platform and provider are short reference codes held by check
-- constraints, not Postgres enums.

create table communication.push_devices (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references identity.tenants (id) on delete restrict,
  user_id         uuid not null references identity.user_profiles (id) on delete restrict,
  platform        text not null check (platform in ('ios', 'android')),
  provider        text not null check (provider in ('fcm', 'apns')),
  -- FCM registration token or APNs device token. Never granted to a client.
  token           text not null
                    check (length(token) between 16 and 1024 and token ~ '^[A-Za-z0-9_:.-]+$'),
  app_version     text check (app_version is null or length(app_version) <= 40),
  created_at      timestamptz not null default clock_timestamp(),
  last_seen_at    timestamptz not null default clock_timestamp(),
  last_success_at timestamptz,
  failures        integer not null default 0 check (failures between 0 and 1000),
  -- Set when the provider says the token is gone, or after repeated
  -- failures; a fresh registration of the same token clears it.
  revoked_at      timestamptz,
  -- APNs only reaches Apple devices.
  check (provider <> 'apns' or platform = 'ios'),
  unique (user_id, token)
);

comment on table communication.push_devices is
  'Native app (iOS/Android) push device tokens for a person: FCM or APNs. Server-written; the token is never sent back to a client.';

create index push_devices_user_active_idx
  on communication.push_devices (user_id) where revoked_at is null;
create index push_devices_token_idx
  on communication.push_devices (token);

alter table communication.push_devices enable row level security;
alter table communication.push_devices force row level security;

-- Owner reads their own devices' status; the token column is not granted.
create policy push_devices_select_own on communication.push_devices for select to authenticated
  using (user_id = (select private.current_app_user_id()) and (select private.is_tenant_member(tenant_id)));

-- The server connection (postgres, the owner) writes. service_role holds no
-- grant on Capital Q tables (suite 120); neither do browser roles, beyond
-- the owner's status columns.
revoke all on communication.push_devices from public, anon, authenticated, service_role;
grant select (id, tenant_id, user_id, platform, provider, app_version, created_at, last_seen_at, revoked_at)
  on communication.push_devices to authenticated;
