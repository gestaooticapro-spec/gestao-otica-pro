BEGIN;

ALTER TABLE public.service_orders
  ADD COLUMN IF NOT EXISTS dt_aviso_pronto_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS aviso_pronto_count INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'service_orders_aviso_pronto_count_nonneg'
      AND conrelid = 'public.service_orders'::regclass
  ) THEN
    ALTER TABLE public.service_orders
      ADD CONSTRAINT service_orders_aviso_pronto_count_nonneg
      CHECK (aviso_pronto_count >= 0);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.record_service_order_ready_pickup_notice(
  p_os_id BIGINT,
  p_store_id BIGINT,
  p_tenant_id UUID
)
RETURNS TABLE (
  dt_aviso_pronto_em TIMESTAMPTZ,
  aviso_pronto_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.service_orders AS so
  SET
    dt_aviso_pronto_em = NOW(),
    aviso_pronto_count = COALESCE(so.aviso_pronto_count, 0) + 1
  WHERE so.id = p_os_id
    AND so.store_id = p_store_id
    AND so.tenant_id = p_tenant_id
  RETURNING so.dt_aviso_pronto_em, so.aviso_pronto_count;
END;
$$;

REVOKE ALL ON FUNCTION public.record_service_order_ready_pickup_notice(BIGINT, BIGINT, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_service_order_ready_pickup_notice(BIGINT, BIGINT, UUID)
  TO service_role;

COMMENT ON COLUMN public.service_orders.dt_aviso_pronto_em IS
  'Data/hora do último aviso de óculos pronto enviado pelo botão de WhatsApp (VPS ou fallback externo).';

COMMENT ON COLUMN public.service_orders.aviso_pronto_count IS
  'Quantidade de avisos de óculos pronto registrados para esta OS pelo botão de WhatsApp.';

COMMIT;
