-- Cada tentativa grava em uma chave exclusiva. Só a confirmação a torna visível no relatório.
ALTER TABLE public.tower_customer_report_assets
    DROP CONSTRAINT tower_customer_report_assets_path_check,
    ADD CONSTRAINT tower_customer_report_assets_path_check CHECK (
        storage_path ~ '^[0-9a-f-]{36}/[0-9]+/[0-9a-f-]{36}/(uploads/)?[0-9a-f-]{36}\.(jpg|png|webp)$'
    );

CREATE TABLE public.tower_report_upload_attempts (
    id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES public.tower_customer_report_assets(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '10 minutes')
);

CREATE INDEX idx_tower_report_upload_attempts_expiry ON public.tower_report_upload_attempts(expires_at);
CREATE INDEX idx_tower_report_upload_attempts_asset ON public.tower_report_upload_attempts(asset_id);
ALTER TABLE public.tower_report_upload_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tower_report_upload_attempts FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.tower_report_upload_attempts TO service_role;

CREATE FUNCTION public.confirm_tower_report_upload(p_attempt_id UUID, p_report_id UUID)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    report public.tower_customer_report_shares%ROWTYPE;
    attempt public.tower_report_upload_attempts%ROWTYPE;
    asset public.tower_customer_report_assets%ROWTYPE;
    result TEXT;
BEGIN
    -- O mesmo relatório é bloqueado na finalização e na expiração.
    SELECT * INTO report FROM public.tower_customer_report_shares
    WHERE id = p_report_id FOR UPDATE;

    SELECT pending.* INTO attempt FROM public.tower_report_upload_attempts pending
    JOIN public.tower_customer_report_assets manifest ON manifest.id = pending.asset_id
    WHERE pending.id = p_attempt_id AND manifest.report_id = report.id FOR UPDATE OF pending;
    IF NOT FOUND OR attempt.expires_at <= clock_timestamp() THEN
        -- A ausência também pode significar que esta chamada já foi confirmada.
        RETURN 'unavailable';
    END IF;

    PERFORM 1 FROM public.tower_sessions session
    WHERE session.id = report.tower_session_id
      AND session.tenant_id = report.tenant_id AND session.store_id = report.store_id
      AND session.customer_id = report.customer_id AND session.status NOT IN ('discarded', 'expired')
    FOR SHARE;

    IF NOT FOUND OR report.status NOT IN ('preparing', 'published') THEN
        result := 'stale';
    ELSE
        SELECT * INTO asset FROM public.tower_customer_report_assets WHERE id = attempt.asset_id FOR UPDATE;
        -- A espera pelas travas da sessão e do asset consome o prazo da tentativa.
        IF attempt.expires_at <= clock_timestamp() THEN
            RETURN 'unavailable';
        END IF;
        IF asset.status = 'uploaded' THEN
            result := 'superseded';
        ELSIF report.status <> 'preparing' THEN
            result := 'stale';
        ELSIF EXISTS (SELECT 1 FROM storage.objects
            WHERE bucket_id = 'tower-customer-reports' AND name = attempt.storage_path) THEN
            UPDATE public.tower_customer_report_assets
            SET status = 'uploaded', uploaded_at = clock_timestamp(), storage_path = attempt.storage_path
            WHERE id = asset.id AND attempt.expires_at > clock_timestamp();
            IF NOT FOUND THEN
                RETURN 'unavailable';
            END IF;
            result := 'confirmed';
        ELSE
            RETURN 'unavailable';
        END IF;
    END IF;

    DELETE FROM public.tower_report_upload_attempts WHERE id = attempt.id;
    RETURN result;
END;
$$;

-- Uma remoção atrasada só pode alcançar objetos sem tentativa ativa e fora do manifesto.
-- A varredura do Storage também encontra objetos que só apareceram após o prazo.
CREATE FUNCTION public.list_abandoned_tower_report_uploads(p_limit INTEGER)
RETURNS TABLE(storage_path TEXT)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    DELETE FROM public.tower_report_upload_attempts WHERE id IN (
        SELECT id FROM public.tower_report_upload_attempts
        WHERE expires_at <= clock_timestamp()
        ORDER BY expires_at LIMIT p_limit FOR UPDATE SKIP LOCKED
    );

    RETURN QUERY SELECT object.name FROM storage.objects object
    WHERE object.bucket_id = 'tower-customer-reports'
      AND object.created_at <= clock_timestamp() - interval '10 minutes'
      AND NOT EXISTS (SELECT 1 FROM public.tower_report_upload_attempts attempt WHERE attempt.storage_path = object.name)
      AND NOT EXISTS (SELECT 1 FROM public.tower_customer_report_assets asset WHERE asset.storage_path = object.name)
    ORDER BY object.created_at, object.name LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_tower_report_upload(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_abandoned_tower_report_uploads(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_tower_report_upload(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_abandoned_tower_report_uploads(INTEGER) TO service_role;

-- Protege a publicação de relatórios preparados por versões anteriores com arquivos ausentes.
CREATE FUNCTION public.guard_tower_report_asset_objects()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.tower_customer_report_assets asset
        WHERE asset.report_id = NEW.id AND asset.status = 'uploaded'
          AND NOT EXISTS (SELECT 1 FROM storage.objects object
              WHERE object.bucket_id = 'tower-customer-reports' AND object.name = asset.storage_path)
    ) THEN
        RAISE EXCEPTION 'TOWER_REPORT_ASSET_MISSING' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tower_report_asset_objects
    BEFORE INSERT OR UPDATE OF status ON public.tower_customer_report_shares
    FOR EACH ROW WHEN (NEW.status = 'published')
    EXECUTE FUNCTION public.guard_tower_report_asset_objects();
