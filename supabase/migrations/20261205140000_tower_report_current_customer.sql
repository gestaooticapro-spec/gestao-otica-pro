-- Serialize a validação do titular e a gravação do relatório no PostgreSQL.
-- O upload é privado; o servidor confere o vínculo antes de enviá-lo ao Storage.
CREATE OR REPLACE FUNCTION public.guard_tower_report_current_customer()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM 1
    FROM public.tower_sessions AS session
    WHERE session.id = NEW.tower_session_id
      AND session.tenant_id = NEW.tenant_id AND session.store_id = NEW.store_id
      AND session.customer_id = NEW.customer_id
      AND session.status NOT IN ('discarded', 'expired')
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOWER_REPORT_STALE_CUSTOMER' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tower_report_current_customer ON public.tower_customer_report_shares;
CREATE TRIGGER tower_report_current_customer
    BEFORE INSERT OR UPDATE OF status ON public.tower_customer_report_shares
    FOR EACH ROW
    WHEN (NEW.status IN ('preparing', 'published'))
    EXECUTE FUNCTION public.guard_tower_report_current_customer();
