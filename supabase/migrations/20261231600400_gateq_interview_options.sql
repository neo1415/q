-- B12 (owner directive 2026-11-13 §5): plan-based interview availability
-- and cost controls.
--
-- 1. Each gateway version carries the interview options its investor
--    permits, and the default. Typing (TEXT) is always permitted: it is the
--    accessible fallback and is never switched off, so it has no column.
--    The defaults permit voice and video with typing as the default, which
--    is exactly what every existing gateway offers today (what is actually
--    offered still depends on the services being switched on). Like the
--    rest of a version's policy, the options are frozen once published:
--    an application is judged under the version it applied to.
--
-- 2. A new billing feature, gateq.video_interviews (MONTHLY), counts the
--    paid video interviews an organisation's gateways start. It is consumed
--    only when an applicant elects to start a room, never on an offer, and
--    given back when the provider fails before a room exists. Limits below
--    are the owner's to confirm (each change is a new plan version).
--
-- Additive. Server-only like every gateq and billing table: RLS stays on,
-- no policy and no browser grant is added.

alter table gateq.gateway_versions
  add column interview_voice_permitted boolean not null default true,
  add column interview_video_permitted boolean not null default true,
  add column interview_default_mode text not null default 'TEXT'
    constraint gateway_versions_interview_default_mode_check
    check (interview_default_mode in ('TEXT', 'VOICE', 'VIDEO'));

-- The default must be one of the permitted options.
alter table gateq.gateway_versions
  add constraint gateway_versions_interview_default_permitted_check
  check (
    (interview_default_mode <> 'VOICE' or interview_voice_permitted)
    and (interview_default_mode <> 'VIDEO' or interview_video_permitted)
  );

comment on column gateq.gateway_versions.interview_voice_permitted is
  'B12: applicants may talk with Q by voice (subject to the service being on). Typing is always permitted.';
comment on column gateq.gateway_versions.interview_video_permitted is
  'B12: applicants may do a face-to-face video interview (subject to the service, the organisation''s plan and cost limits).';
comment on column gateq.gateway_versions.interview_default_mode is
  'B12: the interview option offered first; always one of the permitted options.';

-- The published-version guard, now also freezing the interview options.
create or replace function gateq.protect_published_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'DRAFT' then
      raise exception 'a published gateway version is history and is never deleted'
        using errcode = 'restrict_violation';
    end if;
    return old;
  end if;

  if old.status in ('PUBLISHED', 'SUPERSEDED', 'ARCHIVED') then
    -- Lifecycle may move forward; the policy it carried may not change,
    -- because somebody's qualification result already names this row.
    if new.gateway_id is distinct from old.gateway_id
       or new.version_number is distinct from old.version_number
       or new.inbound_mode is distinct from old.inbound_mode
       or new.public_title is distinct from old.public_title
       or new.public_description is distinct from old.public_description
       or new.qualification_policy_version is distinct from old.qualification_policy_version
       or new.created_by_user_id is distinct from old.created_by_user_id
       or new.published_at is distinct from old.published_at
       or new.published_by_user_id is distinct from old.published_by_user_id
       or new.interview_voice_permitted is distinct from old.interview_voice_permitted
       or new.interview_video_permitted is distinct from old.interview_video_permitted
       or new.interview_default_mode is distinct from old.interview_default_mode then
      raise exception 'a published gateway version is immutable; publish a new version instead'
        using errcode = 'restrict_violation';
    end if;
    if old.status <> 'PUBLISHED' and new.status = 'PUBLISHED' then
      raise exception 'a superseded or archived version is never republished'
        using errcode = 'restrict_violation';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function gateq.protect_published_version() from public;

-- ---------------------------------------------------------------------------
-- Billing: paid video interviews per organisation per month.
-- ---------------------------------------------------------------------------

insert into billing.features (key, name, description, kind, unit_singular, unit_plural) values
  ('gateq.video_interviews', 'GateQ video interviews',
   'Face-to-face video interviews applicants start at your gateways. Talking with Q by voice and typing are not counted.',
   'MONTHLY', 'video interview', 'video interviews');

-- New feature on existing plan versions: rows are added, none changed.
-- OWNER TO CONFIRM: the numbers. Launch is generous (everyone's plan while
-- Capital Q launches); Free is a taste; each session is capped at three
-- minutes by the provider settings.
insert into billing.plan_features (plan_id, feature_key, included, limit_value)
select p.id, v.feature_key, v.included, v.limit_value
  from (values
    ('launch',       'gateq.video_interviews', true, 60),
    ('free',         'gateq.video_interviews', true, 3),
    ('founder_pro',  'gateq.video_interviews', true, 10),
    ('investor_pro', 'gateq.video_interviews', true, 60),
    ('fund',         'gateq.video_interviews', true, 200)
  ) as v (plan_key, feature_key, included, limit_value)
  join billing.plans p on p.key = v.plan_key and p.version = 1;
