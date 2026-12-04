-- Mobile groundwork (2026-12-04) · communication.push_devices: native app
-- (iOS/Android) push device tokens beside Web Push subscriptions.
--
-- A person reads their own devices' status only while an active member of
-- the row's tenant; never another person's or tenant's; never after their
-- membership is revoked; never anonymously. No client writes. The token is
-- never readable by a client. One row per (person, token).
--
-- EXPECTED DB BEHAVIOUR: the privileged server role can read every row.
-- APPLICATION SESSION AUTHORISATION IS STILL REQUIRED: DB BYPASS ≠
-- BUSINESS AUTHORISATION.

begin;

create extension if not exists pgtap with schema extensions;
\ir support/fixture.psql
select pg_temp.rls_setup();

select plan(18);

insert into communication.push_devices (id, tenant_id, user_id, platform, provider, token, app_version) values
  ('00000000-0000-4000-8000-0000000de0a1', pg_temp.rls_id('tenant_a'), pg_temp.rls_id('user_a'), 'ios', 'apns', repeat('a', 64), '1.0.0'),
  ('00000000-0000-4000-8000-0000000de0b1', pg_temp.rls_id('tenant_b'), pg_temp.rls_id('user_b'), 'android', 'fcm', 'fcm-token-b:' || repeat('B', 140), null),
  ('00000000-0000-4000-8000-0000000de0c1', pg_temp.rls_id('tenant_r'), pg_temp.rls_id('user_r'), 'android', 'fcm', 'fcm-token-r:' || repeat('R', 140), null);

-- Shape ------------------------------------------------------------------------
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'communication.push_devices'::regclass),
  'row level security is on and forced');
select ok(not has_column_privilege('authenticated', 'communication.push_devices', 'token', 'select'),
  'no client may read a device token');
select ok(not has_table_privilege('authenticated', 'communication.push_devices', 'insert'),
  'no client may register a device directly (the API does)');
select ok(not has_table_privilege('anon', 'communication.push_devices', 'select'),
  'anonymous holds nothing');
select ok(not has_table_privilege('service_role', 'communication.push_devices', 'select'),
  'service_role holds no grant (suite 120 posture)');

-- Constraints ------------------------------------------------------------------
select throws_ok(
  $$ insert into communication.push_devices (tenant_id, user_id, platform, provider, token)
     values (pg_temp.rls_id('tenant_a'), pg_temp.rls_id('user_a'), 'ios', 'apns', repeat('a', 64)) $$,
  '23505', null, 'one row per person and token');
select throws_ok(
  $$ insert into communication.push_devices (tenant_id, user_id, platform, provider, token)
     values (pg_temp.rls_id('tenant_a'), pg_temp.rls_id('user_a'), 'android', 'apns', repeat('c', 64)) $$,
  '23514', null, 'apns is for ios only');
select throws_ok(
  $$ insert into communication.push_devices (tenant_id, user_id, platform, provider, token)
     values (pg_temp.rls_id('tenant_a'), pg_temp.rls_id('user_a'), 'web', 'fcm', repeat('c', 64)) $$,
  '23514', null, 'platform is ios or android');
select throws_ok(
  $$ insert into communication.push_devices (tenant_id, user_id, platform, provider, token)
     values (pg_temp.rls_id('tenant_a'), pg_temp.rls_id('user_a'), 'ios', 'fcm', 'short') $$,
  '23514', null, 'a token has a sane length and alphabet');

-- Server role ------------------------------------------------------------------
select is((select count(*)::int from communication.push_devices
            where user_id in (pg_temp.rls_id('user_a'), pg_temp.rls_id('user_b'), pg_temp.rls_id('user_r'))),
          3, 'the server role reads every device');

-- Positive: A reads their own status, not the token -----------------------------
select pg_temp.act_as_user_a();
select is((select count(*)::int from communication.push_devices), 1, 'A sees their own device');
select is((select platform from communication.push_devices), 'ios', 'A reads their device status');
select throws_ok($$ select token from communication.push_devices $$, '42501', null,
  'A cannot read even their own token');
select throws_ok($$ update communication.push_devices set app_version = 'x' $$, '42501', null,
  'A cannot write directly');

-- Cross-tenant negative: B ---------------------------------------------------------
select pg_temp.act_as_user_b();
select is((select count(*)::int from communication.push_devices
            where id = '00000000-0000-4000-8000-0000000de0a1'), 0, 'B never sees A''s device');
select is((select count(*)::int from communication.push_devices), 1, 'B sees only their own');

-- Revoked membership ----------------------------------------------------------------
select pg_temp.act_as_revoked_user();
select is((select count(*)::int from communication.push_devices), 0,
  'a person whose membership was revoked reads no device, even their own');

-- Anonymous -------------------------------------------------------------------------
select pg_temp.act_as_anonymous();
select throws_ok($$ select count(*) from communication.push_devices $$, '42501', null,
  'an anonymous visitor cannot read devices');

select * from finish();
rollback;
