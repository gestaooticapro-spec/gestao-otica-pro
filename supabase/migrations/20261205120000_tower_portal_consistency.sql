
-- Keep the queue transition and the existing sync receipt in the same transaction.
CREATE FUNCTION public.apply_tower_device_sync_event_with_queue(
    p_device_id UUID, p_event_id UUID, p_event_type TEXT, p_entity_id UUID,
    p_payload_hash TEXT, p_payload JSONB
) RETURNS BIGINT LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
    device_row public.tower_devices%ROWTYPE;
    queue_row public.tower_pre_attendances%ROWTYPE;
    result_id BIGINT;
BEGIN
    SELECT * INTO device_row FROM public.tower_devices
    WHERE id = p_device_id AND status = 'active' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_DEVICE_INVALID';
    END IF;

    IF p_event_type = 'tower_customer.upsert' THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('tower-customer-store:' || device_row.store_id::TEXT, 0));
    ELSIF p_event_type = 'tower_session.upsert' THEN
        SELECT * INTO queue_row FROM public.tower_pre_attendances
        WHERE id = p_entity_id AND tenant_id = device_row.tenant_id AND store_id = device_row.store_id
        FOR UPDATE;

        IF queue_row.status = 'cancelled' OR (
            queue_row.status = 'downloaded' AND queue_row.downloaded_by_device_id IS DISTINCT FROM p_device_id
        ) THEN
            RAISE EXCEPTION 'TOWER_SYNC_PRE_ATTENDANCE_UNAVAILABLE' USING ERRCODE = '23505';
        END IF;
    END IF;

    result_id := public.apply_tower_device_sync_event_v4(
        p_device_id, p_event_id, p_event_type, p_entity_id, p_payload_hash, p_payload
    );

    IF queue_row.status = 'queued' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.tower_sessions
            WHERE id = queue_row.id AND store_id = queue_row.store_id AND tenant_id = queue_row.tenant_id
              AND source_device_id = p_device_id AND customer_id = queue_row.customer_id
        ) THEN
            RAISE EXCEPTION 'TOWER_SYNC_PRE_ATTENDANCE_SESSION_MISMATCH' USING ERRCODE = '23505';
        END IF;

        UPDATE public.tower_pre_attendances
        SET status = 'downloaded', downloaded_at = NOW(), downloaded_by_device_id = p_device_id
        WHERE id = queue_row.id;
    END IF;
    RETURN result_id;
END;
$$;

CREATE FUNCTION public.create_tower_portal_customer(
    p_store_id BIGINT, p_tenant_id UUID, p_name TEXT, p_phone TEXT
) RETURNS SETOF public.customers LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id AND tenant_id = p_tenant_id)
       OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 3 AND 160
       OR p_phone IS NULL OR p_phone !~ '^[0-9]{8,20}$' THEN
        RAISE EXCEPTION 'TOWER_SYNC_CUSTOMER_INVALID';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('tower-customer-store:' || p_store_id::TEXT, 0));
    PERFORM pg_advisory_xact_lock(hashtextextended('tower-customer:' || p_store_id::TEXT || ':' || lower(btrim(p_name)), 0));

    IF EXISTS (
        SELECT 1 FROM public.customers
        WHERE store_id = p_store_id AND tenant_id = p_tenant_id
          AND regexp_replace(coalesce(fone_movel, ''), '\D', '', 'g') = p_phone
    ) THEN
        RAISE EXCEPTION 'TOWER_SYNC_CUSTOMER_PHONE_CONFLICT';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.customers
        WHERE store_id = p_store_id AND tenant_id = p_tenant_id AND lower(btrim(full_name)) = lower(btrim(p_name))
    ) THEN
        RAISE EXCEPTION 'TOWER_SYNC_CUSTOMER_NAME_CONFLICT';
    END IF;

    RETURN QUERY INSERT INTO public.customers(tenant_id, store_id, full_name, fone_movel, created_at)
    VALUES (p_tenant_id, p_store_id, btrim(p_name), p_phone, NOW()) RETURNING *;
END;
$$;

CREATE FUNCTION public.search_tower_portal_sessions(
    p_store_id BIGINT, p_tenant_id UUID, p_query TEXT, p_digits TEXT
) RETURNS SETOF public.tower_sessions LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
    SELECT session.*
    FROM public.tower_sessions AS session
    LEFT JOIN public.customers AS customer
      ON customer.id = session.customer_id AND customer.store_id = p_store_id AND customer.tenant_id = p_tenant_id
    WHERE session.store_id = p_store_id AND session.tenant_id = p_tenant_id
      AND (strpos(lower(session.id::text), lower(p_query)) > 0
        OR strpos(lower(customer.full_name), lower(p_query)) > 0
        OR (length(p_digits) >= 3 AND (
            strpos(customer.search_mobile_digits, p_digits) > 0
            OR strpos(customer.search_phone_digits, p_digits) > 0
        )));
$$;

CREATE FUNCTION public.promote_tower_portal_user(
    p_store_id BIGINT, p_tenant_id UUID, p_user_id UUID, p_email TEXT, p_name TEXT
) RETURNS VOID LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    UPDATE public.profiles SET role = 'admin', full_name = p_name
    WHERE id = p_user_id AND role = 'tower_user' AND store_id = p_store_id AND tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_PORTAL_PROFILE_CHANGED';
    END IF;

    UPDATE public.tower_store_full_access
    SET admin_user_id = p_user_id, status = 'active', updated_at = NOW()
    WHERE store_id = p_store_id AND status = 'pending' AND admin_email = p_email;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_PORTAL_RESERVATION_CHANGED';
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION
    public.apply_tower_device_sync_event_with_queue(UUID, UUID, TEXT, UUID, TEXT, JSONB),
    public.create_tower_portal_customer(BIGINT, UUID, TEXT, TEXT),
    public.search_tower_portal_sessions(BIGINT, UUID, TEXT, TEXT),
    public.promote_tower_portal_user(BIGINT, UUID, UUID, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.apply_tower_device_sync_event_with_queue(UUID, UUID, TEXT, UUID, TEXT, JSONB),
    public.create_tower_portal_customer(BIGINT, UUID, TEXT, TEXT),
    public.search_tower_portal_sessions(BIGINT, UUID, TEXT, TEXT),
    public.promote_tower_portal_user(BIGINT, UUID, UUID, TEXT, TEXT)
TO service_role;

