-- Portal Web da Torre + Fila de Pre-Atendimento PC -> Tablet (Etapa 1).
-- Adiciona o papel 'tower_user' em public.profiles, cria a tabela dedicada
-- public.tower_pre_attendances e a RPC atomica public.ack_tower_pre_attendance.

DO $$
DECLARE
    current_constraint_definition TEXT;
    current_check_expression TEXT;
BEGIN
    SELECT pg_get_constraintdef(constraint_row.oid)
    INTO current_constraint_definition
    FROM pg_constraint AS constraint_row
    WHERE constraint_row.conrelid = 'public.profiles'::regclass
      AND constraint_row.conname = 'profiles_role_check';

    IF current_constraint_definition IS NULL THEN
        RAISE EXCEPTION 'Constraint public.profiles.profiles_role_check nao encontrada.';
    END IF;

    -- pg_get_constraintdef retorna CHECK (<expressao>).
    current_check_expression := substring(
        current_constraint_definition
        FROM 8
        FOR length(current_constraint_definition) - 8
    );

    IF current_check_expression !~* '\mtower_user\M' THEN
        ALTER TABLE public.profiles
            DROP CONSTRAINT profiles_role_check;

        EXECUTE format(
            'ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK ((%s) OR role = %L)',
            current_check_expression,
            'tower_user'
        );
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.tower_pre_attendances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    store_id BIGINT NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    created_by_user_id UUID NULL,
    created_by_name TEXT NULL,
    prescription_snapshot JSONB NULL
        CHECK (prescription_snapshot IS NULL OR jsonb_typeof(prescription_snapshot) = 'object'),
    notes TEXT NULL,
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'downloaded', 'cancelled')),
    downloaded_at TIMESTAMPTZ NULL,
    downloaded_by_device_id UUID NULL REFERENCES public.tower_devices(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tower_pre_attendances_store_status_created
    ON public.tower_pre_attendances(store_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tower_pre_attendances_customer
    ON public.tower_pre_attendances(store_id, customer_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_tower_pre_attendances_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tower_pre_attendances_set_updated_at
    ON public.tower_pre_attendances;
CREATE TRIGGER tower_pre_attendances_set_updated_at
    BEFORE UPDATE ON public.tower_pre_attendances
    FOR EACH ROW
    EXECUTE FUNCTION public.set_tower_pre_attendances_updated_at();

ALTER TABLE public.tower_pre_attendances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tower_pre_attendances FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ack_tower_pre_attendance(
    p_device_id UUID,
    p_session_id UUID,
    p_local_customer_id UUID,
    p_expected_updated_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    resolved_tenant_id UUID;
    resolved_store_id BIGINT;
    pre_row public.tower_pre_attendances%ROWTYPE;
BEGIN
    IF p_device_id IS NULL OR p_session_id IS NULL OR p_local_customer_id IS NULL THEN
        RAISE EXCEPTION 'TOWER_ACK_INVALID';
    END IF;

    SELECT device.tenant_id, device.store_id
    INTO resolved_tenant_id, resolved_store_id
    FROM public.tower_devices AS device
    WHERE device.id = p_device_id
      AND device.status = 'active'
    FOR UPDATE;

    IF resolved_tenant_id IS NULL OR resolved_store_id IS NULL THEN
        RAISE EXCEPTION 'TOWER_DEVICE_INVALID';
    END IF;

    SELECT pre.*
    INTO pre_row
    FROM public.tower_pre_attendances AS pre
    WHERE pre.id = p_session_id
      AND pre.tenant_id = resolved_tenant_id
      AND pre.store_id = resolved_store_id
    FOR UPDATE;

    IF pre_row.id IS NULL THEN
        RETURN 'not_found';
    END IF;

    IF pre_row.status = 'cancelled' THEN
        RETURN 'cancelled';
    END IF;

    IF pre_row.status = 'downloaded' AND pre_row.downloaded_by_device_id IS DISTINCT FROM p_device_id THEN
        RETURN 'already_downloaded_by_other_device';
    END IF;

    IF pre_row.status = 'queued'
       AND p_expected_updated_at IS NOT NULL
       AND ABS(EXTRACT(EPOCH FROM (pre_row.updated_at - p_expected_updated_at))) > 0.001 THEN
        RETURN 'stale_version';
    END IF;

    IF pre_row.status = 'queued' THEN
        UPDATE public.tower_pre_attendances
        SET status = 'downloaded',
            downloaded_at = NOW(),
            downloaded_by_device_id = p_device_id
        WHERE id = pre_row.id;
    END IF;

    INSERT INTO public.tower_sessions(
        id,
        tenant_id,
        store_id,
        source_device_id,
        customer_id,
        status,
        prescription_snapshot,
        started_at,
        device_updated_at
    ) VALUES (
        pre_row.id,
        resolved_tenant_id,
        resolved_store_id,
        p_device_id,
        pre_row.customer_id,
        'active',
        pre_row.prescription_snapshot,
        pre_row.created_at,
        NULL
    )
    ON CONFLICT (id) DO UPDATE
    SET customer_id = COALESCE(tower_sessions.customer_id, EXCLUDED.customer_id),
        prescription_snapshot = COALESCE(tower_sessions.prescription_snapshot, EXCLUDED.prescription_snapshot),
        source_device_id = COALESCE(tower_sessions.source_device_id, EXCLUDED.source_device_id)
    WHERE tower_sessions.tenant_id = resolved_tenant_id
      AND tower_sessions.store_id = resolved_store_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_ACK_SCOPE_INVALID';
    END IF;

    INSERT INTO public.tower_device_customer_mappings(
        device_id,
        local_customer_id,
        tenant_id,
        store_id,
        customer_id
    ) VALUES (
        p_device_id,
        p_local_customer_id,
        resolved_tenant_id,
        resolved_store_id,
        pre_row.customer_id
    )
    ON CONFLICT (device_id, local_customer_id) DO UPDATE
    SET customer_id = EXCLUDED.customer_id,
        tenant_id = EXCLUDED.tenant_id,
        store_id = EXCLUDED.store_id,
        updated_at = NOW();

    RETURN 'acked';
END;
$$;

REVOKE ALL ON FUNCTION public.ack_tower_pre_attendance(UUID, UUID, UUID, TIMESTAMPTZ)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ack_tower_pre_attendance(UUID, UUID, UUID, TIMESTAMPTZ)
    TO service_role;
