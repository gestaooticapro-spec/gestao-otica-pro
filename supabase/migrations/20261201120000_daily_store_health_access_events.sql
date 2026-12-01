CREATE TABLE IF NOT EXISTS public.daily_store_health_access_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id BIGINT NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  employee_id BIGINT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daily_store_health_access_events_store_date_idx
  ON public.daily_store_health_access_events (store_id, accessed_at DESC);

ALTER TABLE public.daily_store_health_access_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daily_store_health_access_events FROM anon, authenticated;
