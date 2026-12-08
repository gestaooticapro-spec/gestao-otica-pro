-- Daily Closing email dispatch attempts, isolated job binding, and verifiable termination.
-- Strictly separates:
--   dispatch_state   : reserved | job_bound | transmission_started | finished | expired_unstarted
--   delivery_outcome : pending | accepted | failed_confirmed | uncertain | not_sent
--   executor_state   : not_created | creating | bound | running | terminated_verified | termination_unverified
-- Rules:
--   * At most 1 blocking attempt per (store_id, closing_date)
--   * creation_identity persisted BEFORE calling external supervisor
--   * Job cannot begin SMTP before binding (job + execution + generation) AND atomic transition reserved/job_bound -> transmission_started
--   * After transmission starts, new send is blocked until authenticated proof of irreversible termination
--   * Timeout, expired lease, callback alone, or cancel_requested NEVER prove termination
--   * Late outcome / termination updates only the exact (id, generation, creation_identity, remote_job_id, remote_execution_id)

create table if not exists public.daily_closing_email_attempts (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  store_id bigint not null,
  closing_date date not null,
  daily_closing_id bigint not null,
  revision_id bigint not null,
  revision_number integer not null,
  recipient_email text not null,
  recipient_revision integer not null,
  attempt_key uuid not null,
  creation_identity uuid not null unique,
  generation integer not null default 1 check (generation > 0),
  dispatch_state text not null check (
    dispatch_state in ('reserved', 'job_bound', 'transmission_started', 'finished', 'expired_unstarted')
  ),
  delivery_outcome text not null check (
    delivery_outcome in ('pending', 'accepted', 'failed_confirmed', 'uncertain', 'not_sent')
  ),
  executor_state text not null check (
    executor_state in ('not_created', 'creating', 'bound', 'running', 'terminated_verified', 'termination_unverified')
  ),
  blocks_new_send boolean not null default true,
  remote_job_id text,
  remote_execution_id text,
  remote_dedup_expires_at timestamptz,
  executor_termination_proof jsonb,
  smtp_response text,
  error_message text,
  requested_by_user_id uuid not null,
  requested_by_employee_id bigint not null references public.employees(id),
  requested_by_employee_name text not null,
  reserved_at timestamptz not null default now(),
  reservation_expires_at timestamptz not null,
  bound_at timestamptz,
  transmission_started_at timestamptz,
  finished_at timestamptz,
  executor_terminated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, store_id, attempt_key),
  unique (store_id, closing_date, generation),
  foreign key (revision_id, tenant_id, store_id)
    references public.daily_closing_revisions(id, tenant_id, store_id) on delete cascade
);

create unique index if not exists daily_closing_email_attempts_one_blocking_idx
  on public.daily_closing_email_attempts (store_id, closing_date)
  where blocks_new_send = true;

create index if not exists daily_closing_email_attempts_store_date_idx
  on public.daily_closing_email_attempts (tenant_id, store_id, closing_date, created_at desc);

alter table public.daily_closing_email_attempts enable row level security;
revoke all on public.daily_closing_email_attempts from public, anon, authenticated;
grant select, insert, update on public.daily_closing_email_attempts to service_role;

create or replace function public.reserve_daily_closing_email_attempt(
  p_tenant_id uuid,
  p_store_id bigint,
  p_closing_date date,
  p_revision_id bigint,
  p_recipient_email text,
  p_recipient_revision integer,
  p_user_id uuid,
  p_employee_id bigint,
  p_attempt_key uuid,
  p_creation_identity uuid,
  p_reservation_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_emp_name text;
  v_rev public.daily_closing_revisions%rowtype;
  v_existing_key public.daily_closing_email_attempts%rowtype;
  v_blocking public.daily_closing_email_attempts%rowtype;
  v_saved public.daily_closing_email_attempts%rowtype;
  v_email text;
  v_now timestamptz := now();
  v_ttl integer := greatest(30, least(coalesce(p_reservation_ttl_seconds, 300), 1800));
  v_next_generation integer := 1;
begin
  v_emp_name := public.assert_daily_closing_actor(p_tenant_id, p_store_id, p_user_id, p_employee_id);

  if p_attempt_key is null or p_creation_identity is null then
    raise exception 'Identidade da tentativa de envio obrigatoria.';
  end if;

  v_email := lower(btrim(coalesce(p_recipient_email, '')));
  if v_email = '' or char_length(v_email) > 254 or v_email ~ '[\r\n\t,;<> ]' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Cadastre um endereco de e-mail valido antes de enviar.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', 'daily_closing_send', p_tenant_id::text, p_store_id::text, p_closing_date::text), 0)
  );

  if not exists (
    select 1
    from public.daily_closing_recipients r
    where r.store_id = p_store_id
      and r.tenant_id = p_tenant_id
      and r.recipient_email = v_email
      and r.revision = p_recipient_revision
  ) then
    raise exception 'RECIPIENT_MISMATCH: O destinatario cadastrado foi alterado ou nao existe nesta empresa. Atualize a tela antes de enviar.';
  end if;

  select *
  into v_rev
  from public.daily_closing_revisions
  where id = p_revision_id
    and tenant_id = p_tenant_id
    and store_id = p_store_id
    and closing_date = p_closing_date;

  if not found then
    raise exception 'Revisao salva do fechamento nao encontrada para envio.';
  end if;

  -- Idempotent replay by attempt_key
  select *
  into v_existing_key
  from public.daily_closing_email_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and attempt_key = p_attempt_key;

  if found then
    if v_existing_key.revision_id <> p_revision_id
      or v_existing_key.recipient_email <> v_email
      or v_existing_key.recipient_revision <> p_recipient_revision then
      raise exception 'ATTEMPT_CONFLICT: Chave de tentativa de envio reutilizada com outros dados.';
    end if;

    return jsonb_build_object(
      'replayed', true,
      'attempt', to_jsonb(v_existing_key)
    );
  end if;

  -- Check if there is an active or uncertain blocking attempt
  select *
  into v_blocking
  from public.daily_closing_email_attempts
  where store_id = p_store_id
    and closing_date = p_closing_date
    and blocks_new_send = true
  for update;

  if found then
    -- Only an unstarted reservation past TTL with no job created can expire automatically
    if v_blocking.dispatch_state = 'reserved'
      and v_blocking.executor_state = 'not_created'
      and v_blocking.transmission_started_at is null
      and v_blocking.reservation_expires_at <= v_now then
      update public.daily_closing_email_attempts
      set dispatch_state = 'expired_unstarted',
          delivery_outcome = 'not_sent',
          executor_state = 'terminated_verified',
          blocks_new_send = false,
          finished_at = v_now,
          error_message = coalesce(error_message, 'Reserva expirada antes da criacao do executor.'),
          updated_at = v_now
      where id = v_blocking.id;
    else
      raise exception 'SEND_IN_PROGRESS: Existe uma tentativa anterior em andamento ou aguardando prova de encerramento da transmissao (estado: % / %).', v_blocking.dispatch_state, v_blocking.executor_state;
    end if;
  end if;

  select coalesce(max(generation), 0) + 1
  into v_next_generation
  from public.daily_closing_email_attempts
  where store_id = p_store_id
    and closing_date = p_closing_date;

  insert into public.daily_closing_email_attempts (
    tenant_id, store_id, closing_date,
    daily_closing_id, revision_id, revision_number,
    recipient_email, recipient_revision,
    attempt_key, creation_identity, generation,
    dispatch_state, delivery_outcome, executor_state, blocks_new_send,
    requested_by_user_id, requested_by_employee_id, requested_by_employee_name,
    reserved_at, reservation_expires_at, created_at, updated_at
  )
  values (
    p_tenant_id, p_store_id, p_closing_date,
    v_rev.daily_closing_id, v_rev.id, v_rev.revision_number,
    v_email, p_recipient_revision,
    p_attempt_key, p_creation_identity, v_next_generation,
    'reserved', 'pending', 'creating', true,
    p_user_id, p_employee_id, v_emp_name,
    v_now, v_now + make_interval(secs => v_ttl), v_now, v_now
  )
  returning * into v_saved;

  return jsonb_build_object(
    'replayed', false,
    'attempt', to_jsonb(v_saved)
  );
end;
$$;

revoke all on function public.reserve_daily_closing_email_attempt(uuid, bigint, date, bigint, text, integer, uuid, bigint, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_daily_closing_email_attempt(uuid, bigint, date, bigint, text, integer, uuid, bigint, uuid, uuid, integer) to service_role;

create or replace function public.bind_daily_closing_email_job(
  p_attempt_id bigint,
  p_creation_identity uuid,
  p_generation integer,
  p_remote_job_id text,
  p_remote_execution_id text,
  p_remote_dedup_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.daily_closing_email_attempts%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(btrim(p_remote_job_id), '') = '' or coalesce(btrim(p_remote_execution_id), '') = '' then
    raise exception 'Identificadores remotos de job e execucao obrigatorios.';
  end if;

  select *
  into v_row
  from public.daily_closing_email_attempts
  where id = p_attempt_id
  for update;

  if not found then
    raise exception 'Tentativa de envio nao encontrada.';
  end if;

  if v_row.creation_identity <> p_creation_identity or v_row.generation <> p_generation then
    raise exception 'BIND_IDENTITY_MISMATCH: Identidade ou geracao divergente ao vincular executor.';
  end if;

  if v_row.dispatch_state = 'finished' then
    -- Late binding NEVER reactivates a finished attempt
    return jsonb_build_object('bound', false, 'reason', 'already_closed', 'attempt', to_jsonb(v_row));
  end if;

  if v_row.dispatch_state = 'expired_unstarted' then
    if v_row.remote_job_id is not null then
      if v_row.remote_job_id = p_remote_job_id
        and v_row.remote_execution_id is not distinct from p_remote_execution_id then
        return jsonb_build_object('bound', true, 'idempotent', true, 'late_reconciliation', true, 'attempt', to_jsonb(v_row));
      end if;
      raise exception 'BIND_CONFLICT: Esta tentativa expirada ja esta vinculada a outro job remoto (%).', v_row.remote_job_id;
    end if;

    if v_row.executor_state = 'termination_unverified' then
      update public.daily_closing_email_attempts
      set remote_job_id = p_remote_job_id,
          remote_execution_id = p_remote_execution_id,
          remote_dedup_expires_at = coalesce(p_remote_dedup_expires_at, remote_dedup_expires_at),
          bound_at = coalesce(bound_at, v_now),
          updated_at = v_now
      where id = p_attempt_id
      returning * into v_row;

      return jsonb_build_object('bound', true, 'late_reconciliation', true, 'attempt', to_jsonb(v_row));
    end if;

    return jsonb_build_object('bound', false, 'reason', 'already_closed', 'attempt', to_jsonb(v_row));
  end if;

  if v_row.remote_job_id is not null and (
    v_row.remote_job_id <> p_remote_job_id or v_row.remote_execution_id <> p_remote_execution_id
  ) then
    raise exception 'BIND_CONFLICT: Tentativa ja vinculada a outro job/execucao.';
  end if;

  update public.daily_closing_email_attempts
  set remote_job_id = p_remote_job_id,
      remote_execution_id = p_remote_execution_id,
      remote_dedup_expires_at = coalesce(p_remote_dedup_expires_at, remote_dedup_expires_at),
      dispatch_state = case when dispatch_state = 'reserved' then 'job_bound' else dispatch_state end,
      executor_state = case when executor_state in ('not_created', 'creating') then 'bound' else executor_state end,
      bound_at = coalesce(bound_at, v_now),
      updated_at = v_now
  where id = p_attempt_id
  returning * into v_row;

  return jsonb_build_object('bound', true, 'attempt', to_jsonb(v_row));
end;
$$;

revoke all on function public.bind_daily_closing_email_job(bigint, uuid, integer, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.bind_daily_closing_email_job(bigint, uuid, integer, text, text, timestamptz) to service_role;

create or replace function public.begin_daily_closing_email_transmission(
  p_attempt_id bigint,
  p_creation_identity uuid,
  p_generation integer,
  p_remote_job_id text,
  p_remote_execution_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.daily_closing_email_attempts%rowtype;
  v_now timestamptz := now();
begin
  select *
  into v_row
  from public.daily_closing_email_attempts
  where id = p_attempt_id
  for update;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'not_found');
  end if;

  if v_row.creation_identity <> p_creation_identity
    or v_row.generation <> p_generation
    or v_row.remote_job_id is null
    or v_row.remote_execution_id is null
    or v_row.remote_job_id <> p_remote_job_id
    or v_row.remote_execution_id <> p_remote_execution_id then
    return jsonb_build_object('allowed', false, 'reason', 'binding_mismatch');
  end if;

  if v_row.dispatch_state <> 'job_bound' or v_row.blocks_new_send is not true then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_state:' || v_row.dispatch_state);
  end if;

  if v_row.reservation_expires_at <= v_now then
    update public.daily_closing_email_attempts
    set dispatch_state = 'expired_unstarted',
        delivery_outcome = 'not_sent',
        error_message = coalesce(error_message, 'Reserva expirada antes do inicio da transmissao SMTP.'),
        finished_at = v_now,
        updated_at = v_now
    where id = p_attempt_id;
    return jsonb_build_object('allowed', false, 'reason', 'reservation_expired');
  end if;

  update public.daily_closing_email_attempts
  set dispatch_state = 'transmission_started',
      executor_state = 'running',
      transmission_started_at = v_now,
      updated_at = v_now
  where id = p_attempt_id
    and dispatch_state = 'job_bound'
    and generation = p_generation
    and remote_job_id = p_remote_job_id
    and remote_execution_id = p_remote_execution_id
  returning * into v_row;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'concurrent_transition');
  end if;

  return jsonb_build_object('allowed', true, 'attempt', to_jsonb(v_row));
end;
$$;

revoke all on function public.begin_daily_closing_email_transmission(bigint, uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.begin_daily_closing_email_transmission(bigint, uuid, integer, text, text) to service_role;

create or replace function public.record_daily_closing_email_outcome(
  p_attempt_id bigint,
  p_creation_identity uuid,
  p_generation integer,
  p_remote_job_id text,
  p_remote_execution_id text,
  p_outcome text,
  p_smtp_response text default null,
  p_error_message text default null,
  p_executor_terminated boolean default false,
  p_termination_proof jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.daily_closing_email_attempts%rowtype;
  v_now timestamptz := now();
  v_exec_state text;
  v_blocks boolean;
  v_proof_valid boolean := false;
begin
  if p_outcome not in ('accepted', 'failed_confirmed', 'uncertain', 'not_sent') then
    raise exception 'Resultado SMTP invalido.';
  end if;

  select *
  into v_row
  from public.daily_closing_email_attempts
  where id = p_attempt_id
  for update;

  if not found then
    return jsonb_build_object('updated', false, 'reason', 'not_found');
  end if;

  if v_row.creation_identity <> p_creation_identity
    or v_row.generation <> p_generation
    or v_row.remote_job_id is distinct from p_remote_job_id
    or v_row.remote_execution_id is distinct from p_remote_execution_id then
    return jsonb_build_object('updated', false, 'reason', 'identity_or_generation_mismatch');
  end if;

  v_proof_valid := p_executor_terminated = true
    and p_termination_proof is not null
    and coalesce(p_termination_proof->>'proof_kind', '') = 'supervisor_authenticated_terminal'
    and coalesce((p_termination_proof->>'irreversible')::boolean, false) = true
    and (p_termination_proof->>'remote_job_id') is not distinct from v_row.remote_job_id
    and (p_termination_proof->>'remote_execution_id') is not distinct from v_row.remote_execution_id
    and (
      case
        when (p_termination_proof->>'generation') ~ '^\d+$' then (p_termination_proof->>'generation')::integer
        else null
      end
    ) = v_row.generation;

  if v_proof_valid then
    v_exec_state := 'terminated_verified';
    v_blocks := false;
  else
    v_exec_state := case
      when v_row.executor_state = 'terminated_verified' then 'terminated_verified'
      when v_row.transmission_started_at is not null then 'termination_unverified'
      else v_row.executor_state
    end;
    v_blocks := (v_exec_state <> 'terminated_verified');
  end if;

  update public.daily_closing_email_attempts
  set dispatch_state = 'finished',
      delivery_outcome = p_outcome,
      executor_state = v_exec_state,
      blocks_new_send = v_blocks,
      smtp_response = coalesce(p_smtp_response, smtp_response),
      error_message = coalesce(p_error_message, error_message),
      executor_termination_proof = case when v_proof_valid then p_termination_proof else executor_termination_proof end,
      finished_at = coalesce(finished_at, v_now),
      executor_terminated_at = case when v_proof_valid then coalesce(executor_terminated_at, v_now) else executor_terminated_at end,
      updated_at = v_now
  where id = p_attempt_id
  returning * into v_row;

  return jsonb_build_object('updated', true, 'attempt', to_jsonb(v_row));
end;
$$;

revoke all on function public.record_daily_closing_email_outcome(bigint, uuid, integer, text, text, text, text, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.record_daily_closing_email_outcome(bigint, uuid, integer, text, text, text, text, text, boolean, jsonb) to service_role;

create or replace function public.confirm_daily_closing_executor_terminated(
  p_attempt_id bigint,
  p_creation_identity uuid,
  p_generation integer,
  p_remote_job_id text,
  p_remote_execution_id text,
  p_proof jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.daily_closing_email_attempts%rowtype;
  v_now timestamptz := now();
  v_proof_kind text;
  v_irreversible boolean;
  v_next_outcome text;
  v_next_dispatch text;
begin
  v_proof_kind := coalesce(p_proof->>'proof_kind', '');
  v_irreversible := coalesce((p_proof->>'irreversible')::boolean, false);

  select *
  into v_row
  from public.daily_closing_email_attempts
  where id = p_attempt_id
  for update;

  if not found then
    return jsonb_build_object('released', false, 'reason', 'not_found');
  end if;

  -- Timeout, lease expiry, cancel_requested, and callback alone are NEVER valid proof.
  -- unstarted_local_abort is ONLY valid when no remote job exists and transmission never started.
  if not v_irreversible then
    raise exception 'PROOF_INSUFFICIENT: A prova fornecida nao comprova encerramento irreversivel do executor.';
  end if;

  if v_proof_kind = 'unstarted_local_abort' then
    if v_row.remote_job_id is not null or v_row.transmission_started_at is not null then
      raise exception 'PROOF_INSUFFICIENT: Apos criar job ou iniciar transmissao, somente prova autenticada do supervisor comprova encerramento.';
    end if;
    if v_row.executor_state in ('creating', 'termination_unverified') and not coalesce((p_proof->>'supervisor_dedup_exhausted')::boolean, false) then
      raise exception 'PROOF_INSUFFICIENT: Apos chamada remota com resposta incerta, libere somente apos esgotar e comprovar a janela de deduplicacao do supervisor.';
    end if;
  elsif v_proof_kind = 'supervisor_authenticated_terminal' then
    if v_row.remote_job_id is null
      or v_row.remote_execution_id is null
      or p_remote_job_id is null
      or p_remote_execution_id is null
      or (p_proof->>'remote_job_id') is distinct from v_row.remote_job_id
      or (p_proof->>'remote_execution_id') is distinct from v_row.remote_execution_id
      or (
        case
          when (p_proof->>'generation') ~ '^\d+$' then (p_proof->>'generation')::integer
          else null
        end
      ) is distinct from v_row.generation then
      raise exception 'PROOF_INSUFFICIENT: A prova autenticada nao corresponde a geracao, job ou execucao desta tentativa.';
    end if;
  else
    raise exception 'PROOF_INSUFFICIENT: A prova fornecida nao comprova encerramento irreversivel do executor.';
  end if;

  if v_row.creation_identity <> p_creation_identity
    or v_row.generation <> p_generation
    or (v_row.remote_job_id is not null and v_row.remote_job_id is distinct from p_remote_job_id)
    or (v_row.remote_execution_id is not null and v_row.remote_execution_id is distinct from p_remote_execution_id) then
    return jsonb_build_object('released', false, 'reason', 'identity_or_generation_mismatch');
  end if;

  -- Preserves uncertain delivery outcome even after execution termination is verified!
  v_next_outcome := case
    when v_row.delivery_outcome = 'pending' and v_row.transmission_started_at is not null then 'uncertain'
    when v_row.delivery_outcome = 'pending' and v_row.transmission_started_at is null then 'not_sent'
    else v_row.delivery_outcome
  end;

  v_next_dispatch := case
    when v_row.transmission_started_at is null and v_row.dispatch_state in ('reserved', 'expired_unstarted') then 'expired_unstarted'
    else 'finished'
  end;

  update public.daily_closing_email_attempts
  set dispatch_state = v_next_dispatch,
      delivery_outcome = v_next_outcome,
      executor_state = 'terminated_verified',
      blocks_new_send = false,
      executor_termination_proof = p_proof,
      executor_terminated_at = coalesce(executor_terminated_at, v_now),
      finished_at = coalesce(finished_at, v_now),
      updated_at = v_now
  where id = p_attempt_id
  returning * into v_row;

  return jsonb_build_object('released', true, 'attempt', to_jsonb(v_row));
end;
$$;

revoke all on function public.confirm_daily_closing_executor_terminated(bigint, uuid, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.confirm_daily_closing_executor_terminated(bigint, uuid, integer, text, text, jsonb) to service_role;

create or replace function public.expire_unstarted_daily_closing_attempt(
  p_attempt_id bigint,
  p_creation_identity uuid,
  p_generation integer,
  p_reason text default 'Expirado antes do inicio da transmissao.'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.daily_closing_email_attempts%rowtype;
  v_now timestamptz := now();
begin
  select *
  into v_row
  from public.daily_closing_email_attempts
  where id = p_attempt_id
  for update;

  if not found then
    return jsonb_build_object('expired', false, 'reason', 'not_found');
  end if;

  if v_row.creation_identity <> p_creation_identity or v_row.generation <> p_generation then
    return jsonb_build_object('expired', false, 'reason', 'identity_or_generation_mismatch');
  end if;

  if v_row.transmission_started_at is not null or v_row.dispatch_state = 'transmission_started' then
    return jsonb_build_object('expired', false, 'reason', 'already_started');
  end if;

  -- Only release blocks_new_send when no remote executor exists AND no remote creation was ever started (executor_state = 'not_created').
  update public.daily_closing_email_attempts
  set dispatch_state = 'expired_unstarted',
      delivery_outcome = case when delivery_outcome = 'pending' then 'not_sent' else delivery_outcome end,
      executor_state = case
        when remote_job_id is null and executor_state = 'not_created' then 'terminated_verified'
        when executor_state = 'terminated_verified' then 'terminated_verified'
        else 'termination_unverified'
      end,
      blocks_new_send = not (
        (remote_job_id is null and executor_state = 'not_created')
        or executor_state = 'terminated_verified'
      ),
      error_message = coalesce(error_message, p_reason),
      finished_at = coalesce(finished_at, v_now),
      updated_at = v_now
  where id = p_attempt_id
  returning * into v_row;

  return jsonb_build_object('expired', true, 'attempt', to_jsonb(v_row));
end;
$$;

revoke all on function public.expire_unstarted_daily_closing_attempt(bigint, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.expire_unstarted_daily_closing_attempt(bigint, uuid, integer, text) to service_role;
