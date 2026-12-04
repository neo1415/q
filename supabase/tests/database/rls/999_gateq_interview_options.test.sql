-- B12 · gateq.gateway_versions interview options + billing gateq.video_interviews
-- (migration 20261231600400).
--
-- Existing versions keep today's behaviour (voice and video permitted,
-- typing first); the default must be a permitted option; a published
-- version's options are frozen; the table stays server-only; and the paid
-- video interview feature is MONTHLY on every plan.
--
-- EXPECTED DB BEHAVIOUR: the privileged server role writes drafts.
-- APPLICATION SESSION AUTHORISATION IS STILL REQUIRED: DB BYPASS ≠
-- BUSINESS AUTHORISATION (packages/gateq checks investor.gateway.edit).

begin;

create extension if not exists pgtap with schema extensions;
\ir support/fixture.psql
select pg_temp.rls_setup();

select plan(16);

insert into core.investor_organisations (id, tenant_id, organisation_id, investor_type, display_name) values
  ('00000000-0000-4000-8000-00000000c401', pg_temp.rls_id('tenant_b'), pg_temp.rls_id('org_b'), 'VC', 'Interview Capital B');

insert into gateq.gateways (id, tenant_id, investor_organisation_id, organisation_id, public_id, name, created_by_user_id) values
  ('00000000-0000-4000-8000-00000000c411', pg_temp.rls_id('tenant_b'), '00000000-0000-4000-8000-00000000c401', pg_temp.rls_id('org_b'),
   'gq_c4c4c4c4c4abcdefghjkmnpqrs', 'Interview programme', pg_temp.rls_id('user_b'));

-- Inserted without the new columns: what every existing row now holds.
insert into gateq.gateway_versions
  (id, gateway_id, tenant_id, version_number, status, inbound_mode, public_title, qualification_policy_version, created_by_user_id)
values
  ('00000000-0000-4000-8000-00000000c421', '00000000-0000-4000-8000-00000000c411', pg_temp.rls_id('tenant_b'), 1,
   'DRAFT', 'QUALIFIED', 'Seed-stage fintech', 'gateq-qualification.v1', pg_temp.rls_id('user_b'));

-- Defaults ----------------------------------------------------------------------------
select is(
  (select (interview_voice_permitted, interview_video_permitted, interview_default_mode)::text
     from gateq.gateway_versions where id = '00000000-0000-4000-8000-00000000c421'),
  '(t,t,TEXT)', 'a version without options keeps today''s behaviour: voice and video permitted, typing first');

-- Constraints -------------------------------------------------------------------------
select throws_ok($$
  update gateq.gateway_versions set interview_default_mode = 'AVATAR'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23514', null, 'an unknown interview mode is refused');
select throws_ok($$
  update gateq.gateway_versions set interview_video_permitted = false, interview_default_mode = 'VIDEO'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23514', null, 'video cannot be the default when it is not permitted');
select throws_ok($$
  update gateq.gateway_versions set interview_voice_permitted = false, interview_default_mode = 'VOICE'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23514', null, 'voice cannot be the default when it is not permitted');
select throws_ok($$
  update gateq.gateway_versions set interview_video_permitted = null
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23502', null, 'an option is never unknown');
select lives_ok($$
  update gateq.gateway_versions
     set interview_video_permitted = false, interview_voice_permitted = true, interview_default_mode = 'VOICE'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, 'a draft may permit voice only, with voice first');
select lives_ok($$
  update gateq.gateway_versions
     set interview_video_permitted = false, interview_voice_permitted = false, interview_default_mode = 'TEXT'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, 'a draft may permit typing only (always permitted)');

-- Frozen once published ---------------------------------------------------------------
update gateq.gateway_versions
   set interview_video_permitted = true, interview_voice_permitted = true, interview_default_mode = 'VIDEO'
 where id = '00000000-0000-4000-8000-00000000c421';
update gateq.gateway_versions
   set status = 'PUBLISHED', published_at = now(), published_by_user_id = pg_temp.rls_id('user_b')
 where id = '00000000-0000-4000-8000-00000000c421';
select throws_ok($$
  update gateq.gateway_versions set interview_video_permitted = false, interview_default_mode = 'TEXT'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23001', null, 'a published version''s video option is frozen');
select throws_ok($$
  update gateq.gateway_versions set interview_default_mode = 'TEXT'
   where id = '00000000-0000-4000-8000-00000000c421'
$$, '23001', null, 'a published version''s default is frozen');
select lives_ok($$
  update gateq.gateway_versions set status = 'SUPERSEDED', superseded_at = now()
   where id = '00000000-0000-4000-8000-00000000c421'
$$, 'lifecycle still moves forward with the options unchanged');

-- Server-only -------------------------------------------------------------------------
select ok(not has_column_privilege('authenticated', 'gateq.gateway_versions', 'interview_video_permitted', 'select')
      and not has_column_privilege('anon', 'gateq.gateway_versions', 'interview_video_permitted', 'select'),
  'no client role reads the interview options');
select ok(not has_column_privilege('authenticated', 'gateq.gateway_versions', 'interview_default_mode', 'update'),
  'no client role changes the interview options');

-- Billing feature ---------------------------------------------------------------------
select is((select kind from billing.features where key = 'gateq.video_interviews'),
  'MONTHLY', 'paid video interviews are a monthly meter');
select is(
  (select count(*)::int from billing.plans p
    where not exists (select 1 from billing.plan_features pf
                       where pf.plan_id = p.id and pf.feature_key = 'gateq.video_interviews')),
  0, 'every existing plan states its video interview limit');
select is(
  (select pf.limit_value from billing.plan_features pf join billing.plans p on p.id = pf.plan_id
    where p.is_launch_default and pf.feature_key = 'gateq.video_interviews'),
  60, 'the launch plan is generous');
select is(
  (select count(*)::int from billing.plan_features
    where feature_key = 'gateq.video_interviews' and (not included or limit_value is null)),
  0, 'every plan meters video interviews with a finite limit (cost control)');

select * from finish();
rollback;
