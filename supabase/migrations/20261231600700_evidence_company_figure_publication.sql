-- A8 founder publish route (owner decision 116, 7 Dec 2026; ADR 0083).
--
-- A founder may publish one of their own company's figure claims to the
-- network (network_visible) or to one relationship (relationship_shared,
-- bound to that relationship), and withdraw it again. What this adds:
--
--   * evidence.claims.company_published: true only for a figure the
--     company itself published through this route. Investors read it
--     labelled "company-stated"; investor scoring never reads it.
--   * evidence.claims.shared_relationship_id: the one relationship a
--     relationship_shared publication is for (its company must be the
--     claim's own subject).
--   * evidence.claim_revisions.visibility_scope / shared_relationship_id /
--     company_published: each revision records the audience it set, so a
--     publication and a withdrawal are history, never an overwrite. Rows
--     written before this migration leave them null (not recorded then).
--   * A trigger: a claim is never born published; a published figure's
--     audience changes only together with a new revision that records it;
--     only a CURRENT, private USER_CLAIM figure is published; a withdrawal
--     goes back to founder_private only. A private claim's audience is
--     otherwise governed as before.
--   * cq_app (ADR 0082, NOLOGIN, never bypasses RLS) gains read policies:
--     the owning organisation reads its own company's claims; an investor
--     reads a CURRENT company_published network_visible figure of a
--     company they can see, and a relationship_shared one only as the
--     investor side of that very relationship.
--
-- Additive only: no column or row removed, no browser grant, RLS stays
-- enabled. Rows already network_visible (seeded demonstration figures)
-- are untouched and are not company_published.

alter table evidence.claims
  add column company_published boolean not null default false,
  add column shared_relationship_id uuid
    references network.relationships (id) on delete restrict;

comment on column evidence.claims.company_published is
  'ADR 0083: a figure the company itself published (network_visible or one relationship). Shown to investors as company-stated; never an input to investor scoring.';
comment on column evidence.claims.shared_relationship_id is
  'ADR 0083: the one relationship a relationship_shared publication is for; null otherwise.';

alter table evidence.claims
  add constraint claims_shared_relationship_scope_check
    check (shared_relationship_id is null or visibility_scope = 'relationship_shared'),
  add constraint claims_company_published_check
    check (not company_published or (
      claim_key ~ '^(financial|traction)\.[a-z][a-z0-9_]{0,62}$'
      and visibility_scope in ('network_visible', 'relationship_shared')
      and (visibility_scope <> 'relationship_shared' or shared_relationship_id is not null)));

create index claims_company_published_idx
  on evidence.claims (subject_id, claim_key)
  where company_published;

alter table evidence.claim_revisions
  add column visibility_scope text check (visibility_scope is null or visibility_scope in (
    'personal_private', 'organisation_private', 'founder_private',
    'investor_private', 'relationship_shared', 'specifically_shared',
    'network_visible', 'public_external')),
  add column shared_relationship_id uuid
    references network.relationships (id) on delete restrict,
  add column company_published boolean;

comment on column evidence.claim_revisions.visibility_scope is
  'ADR 0083: the audience this revision set or carried; null on revisions written before it was recorded.';

-- ---------------------------------------------------------------------------
-- The audience changes only through a revision that records it.
-- ---------------------------------------------------------------------------

create function evidence.guard_claim_publication() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_scope text;
  v_relationship uuid;
  v_published boolean;
begin
  if tg_op = 'INSERT' then
    if new.company_published or new.shared_relationship_id is not null then
      raise exception 'a claim is never created published; publish it through a revision'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- Only a publication (or its withdrawal) is governed here: a private
  -- claim's audience is otherwise as before this route existed.
  if (new.company_published or old.company_published
      or new.shared_relationship_id is distinct from old.shared_relationship_id)
     and (new.visibility_scope is distinct from old.visibility_scope
          or new.shared_relationship_id is distinct from old.shared_relationship_id
          or new.company_published is distinct from old.company_published) then
    if new.current_revision_id = old.current_revision_id
       or new.current_revision_number <> old.current_revision_number + 1 then
      raise exception 'a published figure''s audience changes only through a new revision'
        using errcode = 'check_violation';
    end if;
    select r.visibility_scope, r.shared_relationship_id, r.company_published
      into v_scope, v_relationship, v_published
      from evidence.claim_revisions r
     where r.id = new.current_revision_id and r.claim_id = new.id;
    if not found
       or v_scope is distinct from new.visibility_scope
       or v_relationship is distinct from new.shared_relationship_id
       or v_published is distinct from new.company_published then
      raise exception 'the new revision must record the audience it sets'
        using errcode = 'check_violation';
    end if;
    if new.company_published then
      if new.lifecycle_status <> 'CURRENT' or new.truth_class <> 'USER_CLAIM' then
        raise exception 'only a CURRENT company-stated figure is published'
          using errcode = 'check_violation';
      end if;
      if not old.company_published and old.visibility_scope not in (
           'personal_private', 'organisation_private', 'founder_private', 'investor_private') then
        raise exception 'only a private figure is published through this route'
          using errcode = 'check_violation';
      end if;
    elsif not old.company_published then
      raise exception 'a relationship is bound to a claim only by publishing it'
        using errcode = 'check_violation';
    elsif new.visibility_scope <> 'founder_private' then
      raise exception 'a withdrawn figure goes back to founder_private'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.shared_relationship_id is not null
     and new.shared_relationship_id is distinct from old.shared_relationship_id
     and not exists (
       select 1 from network.relationships rel
        where rel.id = new.shared_relationship_id and rel.company_id = new.subject_id) then
    raise exception 'that relationship is not this company''s'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function evidence.guard_claim_publication() from public;

create trigger claims_publication_through_revision
  before insert or update on evidence.claims
  for each row execute function evidence.guard_claim_publication();

-- ---------------------------------------------------------------------------
-- RLS for the non-bypass request role (ADR 0082). Browser roles gain
-- nothing. The helpers are SECURITY DEFINER because cq_app has no grant on
-- core or network; each returns a boolean only and reads the transaction's
-- own claims (private.cq_claim_*).
-- ---------------------------------------------------------------------------

-- The transaction's person is an active member of the transaction's
-- organisation in its tenant: a revoked or departed membership reads
-- nothing, whatever claims the transaction carries.
create function private.cq_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from identity.organisation_memberships m
     where m.user_id = private.cq_claim_user_id()
       and m.organisation_id = private.cq_claim_organisation_id()
       and m.tenant_id = private.cq_claim_tenant_id()
       and m.membership_status = 'active'
       and m.left_at is null)
$$;

-- The actor's organisation owns this company.
create function private.cq_owns_company(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from core.companies c
     where c.id = p_company_id
       and c.tenant_id = private.cq_claim_tenant_id()
       and c.organisation_id = private.cq_claim_organisation_id())
    and private.cq_active_member()
$$;

-- An investor may read this published figure: network_visible for a
-- company they can see (listed on the network, or one they have a
-- relationship with); relationship_shared only as the investor side of
-- exactly that relationship of this company.
create function private.cq_reads_published_figure(
  p_company_id uuid, p_scope text, p_relationship_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_scope
    when 'network_visible' then exists (
      select 1 from core.companies c
       where c.id = p_company_id
         and c.company_status = 'active'
         and (c.marketplace_visibility in ('network_visible', 'public_external')
              or exists (
                select 1 from network.relationships r
                  join core.investor_organisations io on io.id = r.investor_organisation_id
                 where r.company_id = c.id
                   and io.organisation_id = private.cq_claim_organisation_id())))
    when 'relationship_shared' then exists (
      select 1 from network.relationships r
        join core.investor_organisations io on io.id = r.investor_organisation_id
       where r.id = p_relationship_id
         and r.company_id = p_company_id
         and io.organisation_id = private.cq_claim_organisation_id())
    else false
  end and private.cq_active_member()
$$;

revoke all on function private.cq_active_member() from public;
revoke all on function private.cq_owns_company(uuid) from public;
revoke all on function private.cq_reads_published_figure(uuid, text, uuid) from public;
grant execute on function private.cq_active_member() to cq_app;
grant execute on function private.cq_owns_company(uuid) to cq_app;
grant execute on function private.cq_reads_published_figure(uuid, text, uuid) to cq_app;

grant usage on schema evidence to cq_app;
grant select on evidence.claims to cq_app;

create policy claims_owner_select on evidence.claims
  for select to cq_app
  using (tenant_id = (select private.cq_claim_tenant_id())
         and subject_type = 'COMPANY'
         and private.cq_owns_company(subject_id));

create policy claims_published_figure_select on evidence.claims
  for select to cq_app
  using (company_published
         and lifecycle_status = 'CURRENT'
         and subject_type = 'COMPANY'
         and private.cq_reads_published_figure(subject_id, visibility_scope, shared_relationship_id));
