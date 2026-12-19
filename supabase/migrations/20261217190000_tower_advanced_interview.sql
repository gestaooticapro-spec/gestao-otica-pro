-- A entrevista é privada e pertence ao mesmo atendimento durante todo o ciclo.
alter table public.tower_pre_attendances
  add column interview jsonb,
  add column interview_revision integer not null default 0,
  add column revision_pending boolean not null default false,
  add column revision_receipt timestamptz,
  drop constraint tower_pre_attendances_status_check,
  add constraint tower_pre_attendances_status_check check (status in ('draft','queued','downloaded','cancelled')),
  add constraint tower_interview_shape check (
    (interview is null and status <> 'draft' and not revision_pending)
    or (interview is not null and jsonb_typeof(interview)='object'
        and interview @> '{"version":1,"mode":"advanced"}'::jsonb
        and (not revision_pending or status='downloaded'))
  );

create table public.tower_interview_revisions (
  attendance_id uuid not null references public.tower_pre_attendances(id) on delete cascade,
  revision integer not null,
  interview jsonb not null,
  prescription_snapshot jsonb,
  notes text,
  created_at timestamptz not null default now(),
  primary key(attendance_id,revision)
);
alter table public.tower_interview_revisions enable row level security;
revoke all on public.tower_interview_revisions from public, anon, authenticated;
grant select,insert on public.tower_interview_revisions to service_role;

create function public.version_tower_interview() returns trigger language plpgsql
set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE' then
    if old.status='draft' and new.status='downloaded' then raise exception 'DRAFT_NOT_SENT'; end if;
    if old.interview is not null and new.interview is null then raise exception 'INTERVIEW_REQUIRED'; end if;
    if old.status='cancelled' then raise exception 'ATTENDANCE_CANCELLED'; end if;
    if row(new.interview,new.prescription_snapshot,new.notes) is not distinct from
       row(old.interview,old.prescription_snapshot,old.notes) then return new; end if;
    if old.status='downloaded' and new.interview is not null then
      if old.interview is null or old.claimed_local_customer_id is null or old.claimed_updated_at is null
        then raise exception 'INVALID_INTERVIEW_CLAIM'; end if;
      new.revision_pending=true;
    end if;
  end if;
  if new.interview is not null then
    new.interview_revision=case when tg_op='INSERT' then 1 else old.interview_revision+1 end;
  end if;
  return new;
end $$;
create trigger tower_interview_version before insert or update on public.tower_pre_attendances
  for each row execute function public.version_tower_interview();

create function public.record_tower_interview() returns trigger language plpgsql
set search_path=public,pg_temp as $$
begin
  if new.interview is not null and (tg_op='INSERT' or old.interview_revision<>new.interview_revision) then
    insert into public.tower_interview_revisions(attendance_id,revision,interview,prescription_snapshot,notes)
    values(new.id,new.interview_revision,new.interview,new.prescription_snapshot,new.notes);
  end if;
  return null;
end $$;
create trigger tower_interview_history after insert or update on public.tower_pre_attendances
  for each row execute function public.record_tower_interview();

-- A revisão não substitui o comprovante original de vínculo entre sessão e cliente.
create function public.ack_tower_interview_revision(p_device_id uuid,p_session_id uuid,p_local_customer_id uuid,p_expected_updated_at timestamptz)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare item public.tower_pre_attendances%rowtype;
begin
  select p.* into item from public.tower_pre_attendances p
    join public.tower_devices d on d.id=p.downloaded_by_device_id and d.store_id=p.store_id and d.tenant_id=p.tenant_id
    where p.id=p_session_id and p.status='downloaded' and d.status='active' and d.id=p_device_id
      and p.claimed_local_customer_id=p_local_customer_id and p.interview is not null for update of p;
  if not found then return 'not_found'; end if;
  if not item.revision_pending and item.revision_receipt=p_expected_updated_at then return 'acked'; end if;
  if not item.revision_pending or item.updated_at is distinct from p_expected_updated_at then return 'stale_version'; end if;
  update public.tower_pre_attendances set revision_pending=false,revision_receipt=p_expected_updated_at
    where id=p_session_id;
  return 'acked';
end $$;
revoke all on function public.ack_tower_interview_revision(uuid,uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.ack_tower_interview_revision(uuid,uuid,uuid,timestamptz) to service_role;
