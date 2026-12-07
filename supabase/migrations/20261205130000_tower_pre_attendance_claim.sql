-- Corrige o ACK inclusive em ambientes que ja aplicaram a migration inicial.
ALTER TABLE public.tower_pre_attendances ADD COLUMN IF NOT EXISTS claimed_updated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS claimed_local_customer_id UUID;

CREATE INDEX IF NOT EXISTS idx_tower_pre_attendances_queue_cursor
    ON public.tower_pre_attendances(tenant_id, store_id, id) WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_tower_pre_attendances_legacy_claim
    ON public.tower_pre_attendances(downloaded_by_device_id, customer_id)
    WHERE status = 'downloaded' AND (claimed_updated_at IS NULL OR claimed_local_customer_id IS NULL);

CREATE INDEX IF NOT EXISTS idx_tower_pre_attendances_verified_mapping
    ON public.tower_pre_attendances(downloaded_by_device_id, claimed_local_customer_id)
    WHERE status = 'downloaded' AND claimed_updated_at IS NOT NULL;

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

    IF pre_row.status = 'downloaded' THEN
        IF pre_row.claimed_updated_at IS NULL OR pre_row.claimed_local_customer_id IS NULL THEN
            RETURN 'legacy_claim_unverified';
        END IF;
        IF pre_row.claimed_updated_at IS DISTINCT FROM p_expected_updated_at THEN
            RETURN 'stale_version';
        END IF;
        IF pre_row.claimed_local_customer_id IS DISTINCT FROM p_local_customer_id OR NOT EXISTS (
            SELECT 1 FROM public.tower_device_customer_mappings
            WHERE device_id = p_device_id AND local_customer_id = p_local_customer_id
              AND customer_id = pre_row.customer_id AND tenant_id = resolved_tenant_id AND store_id = resolved_store_id
        ) THEN
            RETURN 'customer_mapping_conflict';
        END IF;
        RETURN 'acked';
    END IF;

    IF pre_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN
        RETURN 'stale_version';
    END IF;

    -- Um UUID associado pelo fluxo antigo precisa ser substituido antes de
    -- confirmar um novo atendimento. Um UUID ja comprovado pode ser reutilizado.
    PERFORM pg_advisory_xact_lock(hashtextextended('tower-customer-store:' || resolved_store_id::TEXT, 0));
    IF EXISTS (
        SELECT 1
        FROM public.tower_device_customer_mappings AS mapping
        JOIN public.tower_pre_attendances AS legacy
          ON legacy.downloaded_by_device_id = mapping.device_id
         AND legacy.customer_id = mapping.customer_id
         AND legacy.tenant_id = mapping.tenant_id AND legacy.store_id = mapping.store_id
        WHERE mapping.device_id = p_device_id AND mapping.local_customer_id = p_local_customer_id
          AND mapping.tenant_id = resolved_tenant_id AND mapping.store_id = resolved_store_id
          AND legacy.status = 'downloaded'
          AND (legacy.claimed_updated_at IS NULL OR legacy.claimed_local_customer_id IS NULL)
          AND NOT EXISTS (
              SELECT 1 FROM public.tower_pre_attendances AS verified
              WHERE verified.downloaded_by_device_id = mapping.device_id
                AND verified.claimed_local_customer_id = mapping.local_customer_id
                AND verified.customer_id = mapping.customer_id
                AND verified.tenant_id = mapping.tenant_id AND verified.store_id = mapping.store_id
                AND verified.status = 'downloaded' AND verified.claimed_updated_at IS NOT NULL
          )
    ) THEN
        RETURN 'customer_mapping_conflict';
    END IF;

    IF pre_row.status = 'queued' THEN
        UPDATE public.tower_pre_attendances
        SET status = 'downloaded',
            downloaded_at = NOW(),
            downloaded_by_device_id = p_device_id,
            claimed_updated_at = p_expected_updated_at,
            claimed_local_customer_id = p_local_customer_id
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
      AND tower_sessions.store_id = resolved_store_id
      AND tower_sessions.source_device_id IS NOT DISTINCT FROM p_device_id
      AND tower_sessions.customer_id IS NOT DISTINCT FROM pre_row.customer_id
      AND tower_sessions.prescription_snapshot IS NOT DISTINCT FROM pre_row.prescription_snapshot;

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
    ON CONFLICT (device_id, local_customer_id) DO NOTHING;

    PERFORM 1 FROM public.tower_device_customer_mappings
    WHERE device_id = p_device_id AND local_customer_id = p_local_customer_id
      AND customer_id = pre_row.customer_id AND tenant_id = resolved_tenant_id AND store_id = resolved_store_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P2011', MESSAGE = 'TOWER_ACK_CUSTOMER_MAPPING_CONFLICT';
    END IF;

    RETURN 'acked';
EXCEPTION WHEN SQLSTATE 'P2011' THEN
    RETURN 'customer_mapping_conflict';
END;
$$;

REVOKE ALL ON FUNCTION public.ack_tower_pre_attendance(UUID, UUID, UUID, TIMESTAMPTZ)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ack_tower_pre_attendance(UUID, UUID, UUID, TIMESTAMPTZ)
    TO service_role;


-- O evento operacional nunca substitui a confirmacao exata do pre-atendimento.
CREATE OR REPLACE FUNCTION public.apply_tower_device_sync_event_with_queue(
    p_device_id UUID, p_event_id UUID, p_event_type TEXT, p_entity_id UUID,
    p_payload_hash TEXT, p_payload JSONB
) RETURNS BIGINT LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
    device_row public.tower_devices%ROWTYPE;
    queue_row public.tower_pre_attendances%ROWTYPE;
    result_id BIGINT;
    event_local_customer_id UUID;
BEGIN
    SELECT * INTO device_row FROM public.tower_devices
    WHERE id = p_device_id AND status = 'active' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_DEVICE_INVALID';
    END IF;

    IF p_event_type = 'tower_customer.upsert' THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('tower-customer-store:' || device_row.store_id::TEXT, 0));
    END IF;

    event_local_customer_id := CASE
        WHEN p_event_type = 'tower_customer.upsert' THEN p_entity_id
        WHEN p_event_type IN ('tower_session.upsert', 'tower_evaluation.upsert')
            THEN NULLIF(p_payload->>'localCustomerId', '')::UUID
    END;

    -- Um UUID ambíguo pode aparecer em eventos de outra sessão, inclusive em
    -- uma avaliação que atualizaria a titularidade da sessão pela v4.
    IF event_local_customer_id IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.tower_device_customer_mappings AS mapping
        JOIN public.tower_pre_attendances AS pre
          ON pre.downloaded_by_device_id = mapping.device_id
         AND pre.customer_id = mapping.customer_id
         AND pre.tenant_id = mapping.tenant_id AND pre.store_id = mapping.store_id
        WHERE mapping.device_id = p_device_id AND mapping.local_customer_id = event_local_customer_id
          AND mapping.tenant_id = device_row.tenant_id AND mapping.store_id = device_row.store_id
          AND pre.status = 'downloaded'
          AND (pre.claimed_updated_at IS NULL OR pre.claimed_local_customer_id IS NULL)
          AND NOT EXISTS (
              SELECT 1 FROM public.tower_pre_attendances AS verified
              WHERE verified.downloaded_by_device_id = mapping.device_id
                AND verified.claimed_local_customer_id = mapping.local_customer_id
                AND verified.customer_id = mapping.customer_id
                AND verified.tenant_id = mapping.tenant_id AND verified.store_id = mapping.store_id
                AND verified.status = 'downloaded' AND verified.claimed_updated_at IS NOT NULL
                AND (p_event_type <> 'tower_customer.upsert'
                     OR verified.customer_id = NULLIF(p_payload->>'remoteCustomerId', '')::BIGINT)
          )
    ) THEN
        RAISE EXCEPTION 'TOWER_SYNC_LEGACY_CLAIM_UNVERIFIED' USING ERRCODE = '23505';
    END IF;
    IF p_event_type = 'tower_customer.upsert' THEN
        IF EXISTS (
            SELECT 1 FROM public.tower_pre_attendances
            WHERE downloaded_by_device_id = p_device_id AND claimed_local_customer_id = p_entity_id
              AND customer_id IS DISTINCT FROM NULLIF(p_payload->>'remoteCustomerId', '')::BIGINT
        ) THEN
            RAISE EXCEPTION 'TOWER_SYNC_CUSTOMER_MAPPING_CONFLICT' USING ERRCODE = '23505';
        END IF;
    ELSIF p_event_type IN ('tower_session.upsert', 'tower_measurement.created', 'tower_heatmap.upsert', 'tower_evaluation.upsert') THEN
        SELECT * INTO queue_row FROM public.tower_pre_attendances
        WHERE id = CASE WHEN p_event_type = 'tower_session.upsert' THEN p_entity_id
                        ELSE (p_payload->>'towerSessionId')::UUID END
          AND tenant_id = device_row.tenant_id AND store_id = device_row.store_id
        FOR UPDATE;

        IF queue_row.status = 'queued' THEN
            RAISE EXCEPTION 'TOWER_SYNC_PRE_ATTENDANCE_ACK_PENDING';
        END IF;
        IF queue_row.status IN ('cancelled', 'downloaded')
           AND (queue_row.status = 'cancelled' OR queue_row.downloaded_by_device_id IS DISTINCT FROM p_device_id) THEN
            RAISE EXCEPTION 'TOWER_SYNC_PRE_ATTENDANCE_UNAVAILABLE' USING ERRCODE = '23505';
        END IF;
        IF queue_row.status = 'downloaded'
           AND (queue_row.claimed_updated_at IS NULL OR queue_row.claimed_local_customer_id IS NULL) THEN
            RAISE EXCEPTION 'TOWER_SYNC_LEGACY_CLAIM_UNVERIFIED' USING ERRCODE = '23505';
        END IF;
    END IF;

    result_id := public.apply_tower_device_sync_event_v4(
        p_device_id, p_event_id, p_event_type, p_entity_id, p_payload_hash, p_payload
    );

    RETURN result_id;
END;
$$;

