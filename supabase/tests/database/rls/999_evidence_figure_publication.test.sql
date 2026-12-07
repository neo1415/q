-- A8 founder publish route (owner decision 116, ADR 0083): a company's
-- figure published to the network or to one relationship.
--
-- The trigger: a claim is never born published; a publication changes the
-- audience only with a new revision that records it; a relationship must
-- be the company's own; a withdrawal goes back to founder_private.
-- RLS for cq_app (ADR 0082): positive (the owner; an investor reads a
-- network figure and their own relationship's figure), cross-tenant
-- negative (a private figure), other-relationship negative, revoked
-- negative (a revoked membership reads nothing) and withdrawn negative.

begin;

create extension if not exists pgtap with schema extensions;
\ir support/fixture.psql
select pg_temp.rls_setup();

select plan(22);

insert into pg_temp.rls_fixture (label, id) values
  ('company_a',   '00000000-0000-4000-8000-00000000f0c1'),
  ('company_a2',  '00000000-0000-4000-8000-00000000f0c2'),
  ('investor_b',  '00000000-0000-4000-8000-00000000f0e1'),
  ('investor_r',  '00000000-0000-4000-8000-00000000f0e2'),
  ('rel_b',       '00000000-0000-4000-8000-00000000f0a1'),
  ('rel_r',       '00000000-0000-4000-8000-00000000f0a2'),
  ('rel_a2',      '00000000-0000-4000-8000-00000000f0a3'),
  ('mrr',         '00000000-0000-4000-8000-00000000f101'),
  ('mrr_r1',      '00000000-0000-4000-8000-00000000f102'),
  ('mrr_r2',      '00000000-0000-4000-8000-00000000f103'),
  ('mrr_r3',      '00000000-0000-4000-8000-00000000f104'),
  ('arr',         '00000000-0000-4000-8000-00000000f201'),
  ('arr_r1',      '00000000-0000-4000-8000-00000000f202'),
  ('arr_r2',      '00000000-0000-4000-8000-00000000f203'),
  ('burn',        '00000000-0000-4000-8000-00000000f301'),
  ('burn_r1',     '00000000-0000-4000-8000-00000000f302'),
  ('burn_r2',     '00000000-0000-4000-8000-00000000f303'),
  ('burn_r3',     '00000000-0000-4000-8000-00000000f304'),
  ('cash',        '00000000-0000-4000-8000-00000000f401'),
  ('cash_r1',     '00000000-0000-4000-8000-00000000f402');
grant select on pg_temp.rls_fixture to cq_app;
grant cq_app to postgres;
grant usage on schema extensions to cq_app;

-- Company A (org A, tenant A), listed nowhere; a second company of org A.
-- Investor B (org B, tenant B) has a relationship with company A; investor
-- R (org R, whose only member is revoked) has another.
insert into core.companies (id, tenant_id, organisation_id, canonical_name, slug) values
  (pg_temp.rls_id('company_a'),  pg_temp.rls_id('tenant_a'), pg_temp.rls_id('org_a'), 'Publish Company A',  'publish-company-a'),
  (pg_temp.rls_id('company_a2'), pg_temp.rls_id('tenant_a'), pg_temp.rls_id('org_a'), 'Publish Company A2', 'publish-company-a2');
insert into core.investor_organisations (id, tenant_id, organisation_id, investor_type, display_name) values
  (pg_temp.rls_id('investor_b'), pg_temp.rls_id('tenant_b'), pg_temp.rls_id('org_b'), 'VC', 'Publish Investor B'),
  (pg_temp.rls_id('investor_r'), pg_temp.rls_id('tenant_r'), pg_temp.rls_id('org_r'), 'VC', 'Publish Investor R');
insert into network.relationships (id, tenant_id, company_id, investor_organisation_id) values
  (pg_temp.rls_id('rel_b'),  pg_temp.rls_id('tenant_a'), pg_temp.rls_id('company_a'),  pg_temp.rls_id('investor_b')),
  (pg_temp.rls_id('rel_r'),  pg_temp.rls_id('tenant_a'), pg_temp.rls_id('company_a'),  pg_temp.rls_id('investor_r')),
  (pg_temp.rls_id('rel_a2'), pg_temp.rls_id('tenant_a'), pg_temp.rls_id('company_a2'), pg_temp.rls_id('investor_b'));

-- A private figure claim with its first revision.
create function pg_temp.figure(p_claim text, p_rev text, p_key text, p_amount text) returns void
language plpgsql
as $$
begin
  insert into evidence.claims (id, tenant_id, subject_type, subject_id, claim_type, claim_key, statement,
                               structured_value, asserted_by_type, asserted_by_id, asserted_at, truth_class,
                               evidence_status, lifecycle_status, visibility_scope, current_revision_id)
  values (pg_temp.rls_id(p_claim), pg_temp.rls_id('tenant_a'), 'COMPANY', pg_temp.rls_id('company_a'),
          'financial', p_key, 'The company''s ' || p_key || ' of USD ' || p_amount,
          jsonb_build_object('kind', 'MONEY', 'amount', p_amount, 'currency', 'USD', 'asOf', '2026-10-31'),
          'USER', pg_temp.rls_id('user_a'), '2026-11-01T00:00:00Z', 'USER_CLAIM', 'SELF_REPORTED', 'CURRENT',
          'founder_private', pg_temp.rls_id(p_rev));
  insert into evidence.claim_revisions (id, tenant_id, claim_id, revision_number, statement, structured_value,
                                        truth_class, evidence_status, lifecycle_status, changed_by_type,
                                        changed_by_id, visibility_scope, company_published)
  values (pg_temp.rls_id(p_rev), pg_temp.rls_id('tenant_a'), pg_temp.rls_id(p_claim), 1,
          'The company''s ' || p_key || ' of USD ' || p_amount,
          jsonb_build_object('kind', 'MONEY', 'amount', p_amount, 'currency', 'USD', 'asOf', '2026-10-31'),
          'USER_CLAIM', 'SELF_REPORTED', 'CURRENT', 'USER', pg_temp.rls_id('user_a'), 'founder_private', false);
end;
$$;

-- Set a claim's audience the way the repository does: a new revision that
-- records it, then the projection pointing at it.
create function pg_temp.set_audience(p_claim text, p_rev text, p_number int, p_scope text,
                                     p_relationship text, p_published boolean) returns void
language plpgsql
as $$
begin
  insert into evidence.claim_revisions (id, tenant_id, claim_id, revision_number, statement, structured_value,
                                        truth_class, evidence_status, lifecycle_status, changed_by_type,
                                        changed_by_id, change_reason, visibility_scope, shared_relationship_id,
                                        company_published)
  select pg_temp.rls_id(p_rev), c.tenant_id, c.id, p_number, c.statement, c.structured_value, c.truth_class,
         c.evidence_status, c.lifecycle_status, 'USER', pg_temp.rls_id('user_a'), 'audience', p_scope,
         case when p_relationship is null then null else pg_temp.rls_id(p_relationship) end, p_published
    from evidence.claims c where c.id = pg_temp.rls_id(p_claim);
  update evidence.claims
     set visibility_scope = p_scope,
         shared_relationship_id = case when p_relationship is null then null else pg_temp.rls_id(p_relationship) end,
         company_published = p_published,
         current_revision_id = pg_temp.rls_id(p_rev),
         current_revision_number = p_number
   where id = pg_temp.rls_id(p_claim);
end;
$$;

create function pg_temp.as_cq_app(p_tenant text, p_user text, p_org text) returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('cq.tenant_id', coalesce(p_tenant, ''), true);
  perform set_config('cq.user_id', coalesce(p_user, ''), true);
  perform set_config('cq.organisation_id', coalesce(p_org, ''), true);
  perform set_config('cq.actor_type', 'HUMAN', true);
  execute 'set local role cq_app';
end;
$$;

select pg_temp.figure('mrr',  'mrr_r1',  'financial.mrr',          '120000');
select pg_temp.figure('arr',  'arr_r1',  'financial.arr',          '1440000');
select pg_temp.figure('burn', 'burn_r1', 'financial.burn_rate',    '60000');
select pg_temp.figure('cash', 'cash_r1', 'financial.cash_balance', '900000');

-- The trigger ------------------------------------------------------------------

select throws_ok(
  $$ insert into evidence.claims (tenant_id, subject_type, subject_id, claim_type, claim_key, statement,
                                  asserted_by_type, asserted_by_id, asserted_at, truth_class, evidence_status,
                                  lifecycle_status, visibility_scope, current_revision_id, company_published)
     values (pg_temp.rls_id('tenant_a'), 'COMPANY', pg_temp.rls_id('company_a'), 'financial', 'financial.churn',
             'born published', 'USER', pg_temp.rls_id('user_a'), now(), 'USER_CLAIM', 'SELF_REPORTED',
             'CURRENT', 'network_visible', gen_random_uuid(), true) $$,
  '23514', null, 'a claim is never born published');

select throws_ok(
  $$ update evidence.claims set visibility_scope = 'network_visible', company_published = true
      where id = pg_temp.rls_id('mrr') $$,
  '23514', null, 'publishing without a new revision is refused');

select throws_ok(
  $$ select pg_temp.set_audience('mrr', 'mrr_r2', 2, 'relationship_shared', 'rel_a2', true) $$,
  '23514', null, 'a relationship of another company is refused');

select lives_ok(
  $$ select pg_temp.set_audience('mrr', 'mrr_r2', 2, 'network_visible', null, true) $$,
  'publishing to the network through a revision that records it');

select is(
  (select visibility_scope || '/' || company_published::text || '/' || revision_number::text
     from evidence.claim_revisions where id = pg_temp.rls_id('mrr_r2')),
  'network_visible/true/2', 'the revision records the audience it set');

select throws_ok(
  $$ update evidence.claims set visibility_scope = 'public_external'
      where id = pg_temp.rls_id('mrr') $$,
  '23514', null, 'a published figure''s audience never changes without a revision');

select lives_ok(
  $$ select pg_temp.set_audience('arr', 'arr_r2', 2, 'relationship_shared', 'rel_r', true) $$,
  'publishing to one relationship of the company');

select lives_ok(
  $$ select pg_temp.set_audience('burn', 'burn_r2', 2, 'relationship_shared', 'rel_b', true) $$,
  'publishing burn to investor B''s relationship');

-- RLS: the owner ---------------------------------------------------------------

select pg_temp.as_cq_app(pg_temp.rls_id('tenant_a')::text, pg_temp.rls_id('user_a')::text, pg_temp.rls_id('org_a')::text);
select is((select count(*)::int from evidence.claims where subject_id = pg_temp.rls_id('company_a')), 4,
  'owner: reads every claim of their own company, private ones included');

-- RLS: investor B (tenant B) -----------------------------------------------------

select pg_temp.as_cq_app(pg_temp.rls_id('tenant_b')::text, pg_temp.rls_id('user_b')::text, pg_temp.rls_id('org_b')::text);
select is((select count(*)::int from evidence.claims where id = pg_temp.rls_id('mrr')), 1,
  'investor: reads the network figure of a company they have a relationship with');
select is((select count(*)::int from evidence.claims where id = pg_temp.rls_id('burn')), 1,
  'investor: reads the figure shared with their own relationship');
select is((select count(*)::int from evidence.claims where id = pg_temp.rls_id('cash')), 0,
  'cross-tenant negative: a private figure stays private');
select is((select count(*)::int from evidence.claims where id = pg_temp.rls_id('arr')), 0,
  'other-relationship negative: a figure shared with another investor is not theirs');
select throws_ok($$ select count(*) from evidence.claim_revisions $$, '42501', null,
  'investor: no revision history at all (no grant)');

-- A company they cannot see: not listed and no relationship of theirs.
select pg_temp.as_cq_app(pg_temp.rls_id('tenant_b')::text, pg_temp.rls_id('user_b')::text, gen_random_uuid()::text);
select is((select count(*)::int from evidence.claims), 0,
  'claims for an organisation the person is not a member of read nothing');

-- RLS: revoked ------------------------------------------------------------------

select pg_temp.as_cq_app(pg_temp.rls_id('tenant_r')::text, pg_temp.rls_id('user_r')::text, pg_temp.rls_id('org_r')::text);
select is((select count(*)::int from evidence.claims), 0,
  'revoked negative: a revoked member of investor R reads nothing, not even R''s own relationship figure');

-- No claims at all.
select pg_temp.as_cq_app(null, null, null);
select is((select count(*)::int from evidence.claims), 0, 'no claims: nothing');

-- Withdrawal ----------------------------------------------------------------------

reset role;
select throws_ok(
  $$ select pg_temp.set_audience('burn', 'burn_r3', 3, 'network_visible', null, false) $$,
  '23514', null, 'a withdrawal goes back to founder_private only');
select lives_ok(
  $$ select pg_temp.set_audience('mrr', 'mrr_r3', 3, 'founder_private', null, false) $$,
  'withdrawing: a new revision back to founder_private');
select is(
  (select string_agg(visibility_scope || ':' || company_published::text, ' > ' order by revision_number)
     from evidence.claim_revisions where claim_id = pg_temp.rls_id('mrr')),
  'founder_private:false > network_visible:true > founder_private:false',
  'the publication stays in the history');

select pg_temp.as_cq_app(pg_temp.rls_id('tenant_b')::text, pg_temp.rls_id('user_b')::text, pg_temp.rls_id('org_b')::text);
select is((select count(*)::int from evidence.claims where id = pg_temp.rls_id('mrr')), 0,
  'withdrawn negative: the investor no longer reads it');

reset role;
-- A revoked grant refuses outright.
revoke select on evidence.claims from cq_app;
select pg_temp.as_cq_app(pg_temp.rls_id('tenant_b')::text, pg_temp.rls_id('user_b')::text, pg_temp.rls_id('org_b')::text);
select throws_ok($$ select count(*) from evidence.claims $$, '42501', null,
  'revoked grant: cq_app cannot read claims at all');

reset role;
select * from finish();
rollback;
