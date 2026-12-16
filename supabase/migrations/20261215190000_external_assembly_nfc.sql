begin;

alter table public.nfc_tray_events drop constraint if exists nfc_tray_events_action_check;
alter table public.nfc_tray_events add constraint nfc_tray_events_action_check check (
  action in ('TRAY_CREATED','OS_LINKED','LENS_RECEIVED','ASSEMBLY_COMPLETED','ASSEMBLY_COMPLETED_AT_LAB',
             'RECEIVED_AT_STORE','TRAY_UNLINKED','ORDER_SENT')
);

CREATE OR REPLACE FUNCTION public.advance_nfc_tray(
    p_tray_id TEXT,
    p_store_id BIGINT,
    p_action TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tray public.nfc_trays%ROWTYPE;
    v_os public.service_orders%ROWTYPE;
    v_event_action TEXT;
    v_now TIMESTAMPTZ := now();
BEGIN
    IF p_action IS NULL OR p_action NOT IN ('REGISTRAR_PEDIDO', 'LENTE_CHEGOU', 'MONTAGEM_CONCLUIDA', 'RECEBER_NA_LOJA', 'DESVINCULAR_BANDEJA') THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Ação NFC inválida.';
    END IF;

    SELECT * INTO v_tray
      FROM public.nfc_trays
     WHERE id = p_tray_id AND store_id = p_store_id
     FOR UPDATE;

    IF NOT FOUND OR v_tray.current_service_order_id IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Nenhuma OS vinculada a esta bandeja.';
    END IF;
    IF v_tray.status <> 'active' THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A bandeja está inativa ou perdida.';
    END IF;

    SELECT * INTO v_os
      FROM public.service_orders
     WHERE id = v_tray.current_service_order_id AND store_id = p_store_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'A OS vinculada não pertence a esta loja.';
    END IF;

    IF p_action <> 'DESVINCULAR_BANDEJA' AND EXISTS(
        SELECT 1 FROM public.stores WHERE id=p_store_id AND settings->'has_own_lab'='false'::jsonb
    ) THEN
        IF v_os.dt_entregue_em IS NOT NULL OR v_os.lab_encerrada_em IS NOT NULL THEN
            RAISE EXCEPTION 'Esta OS já foi encerrada.';
        END IF;
        IF (CASE WHEN v_os.os_enviada_ao_lab THEN v_os.dt_recebido_na_loja ELSE v_os.dt_montado_em END) IS NOT NULL THEN
            RAISE EXCEPTION 'O recebimento na loja já foi confirmado.';
        END IF;
        IF p_action = 'REGISTRAR_PEDIDO' THEN
            IF coalesce(v_os.dt_pedido_em,v_os.dt_lente_chegou,v_os.dt_montado_no_lab) IS NOT NULL THEN
                RAISE EXCEPTION 'O pedido já foi registrado.';
            END IF;
            UPDATE public.service_orders SET dt_pedido_em=v_now WHERE id=v_os.id;
            v_event_action := 'ORDER_SENT';
        ELSIF p_action = 'RECEBER_NA_LOJA' THEN
            IF coalesce(v_os.dt_pedido_em,v_os.dt_lente_chegou,v_os.dt_montado_no_lab) IS NULL THEN
                RAISE EXCEPTION 'Registre o pedido antes da chegada.';
            END IF;
            UPDATE public.service_orders SET dt_recebido_na_loja=v_now, dt_montado_em=v_now WHERE id=v_os.id;
            v_event_action := 'RECEIVED_AT_STORE';
        ELSE
            RAISE EXCEPTION 'Nesta loja, confirme apenas o pedido ou a chegada dos óculos.';
        END IF;
    ELSIF p_action = 'REGISTRAR_PEDIDO' THEN
        RAISE EXCEPTION 'A loja usa o fluxo de laboratório próprio.';
    ELSIF p_action = 'LENTE_CHEGOU' THEN
        IF v_os.dt_lente_chegou IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A chegada da lente já foi confirmada.';
        END IF;

        UPDATE public.service_orders
           SET dt_pedido_em = COALESCE(dt_pedido_em, v_now),
               dt_lente_chegou = v_now
         WHERE id = v_os.id;
        v_event_action := 'LENS_RECEIVED';

    ELSIF p_action = 'RECEBER_NA_LOJA' THEN
        IF NOT coalesce(v_os.os_enviada_ao_lab,false) OR v_os.dt_montado_no_lab IS NULL OR v_os.dt_recebido_na_loja IS NOT NULL THEN
            RAISE EXCEPTION 'A OS não aguarda retorno à loja.';
        END IF;
        UPDATE public.service_orders SET dt_recebido_na_loja=v_now, dt_montado_em=v_now WHERE id=v_os.id;
        v_event_action := 'RECEIVED_AT_STORE';
    ELSIF p_action = 'MONTAGEM_CONCLUIDA' THEN
        IF v_os.dt_lente_chegou IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Confirme primeiro a chegada da lente.';
        END IF;

        IF COALESCE(v_os.os_enviada_ao_lab, false) THEN
            IF v_os.dt_montado_no_lab IS NULL THEN
                UPDATE public.service_orders
                   SET dt_montado_no_lab = v_now
                 WHERE id = v_os.id;
                v_event_action := 'ASSEMBLY_COMPLETED_AT_LAB';
            ELSIF v_os.dt_recebido_na_loja IS NULL THEN
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A montagem no laboratório já foi confirmada. A OS aguarda retorno à loja.';
            ELSE
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'O recebimento na loja já foi confirmado.';
            END IF;
        ELSE
            IF v_os.dt_montado_em IS NOT NULL THEN
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A montagem já foi confirmada.';
            END IF;

            UPDATE public.service_orders
               SET dt_pedido_em = COALESCE(dt_pedido_em, COALESCE(dt_lente_chegou, v_now)),
                   dt_lente_chegou = COALESCE(dt_lente_chegou, v_now),
                   dt_montado_em = v_now
             WHERE id = v_os.id;
            v_event_action := 'ASSEMBLY_COMPLETED';
        END IF;

    ELSE
        IF v_os.dt_montado_em IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A bandeja só pode ser esvaziada após a chegada do óculos na loja.';
        END IF;

        UPDATE public.nfc_trays
           SET current_service_order_id = NULL
         WHERE id = v_tray.id;
        v_event_action := 'TRAY_UNLINKED';
    END IF;

    INSERT INTO public.nfc_tray_events (tray_id, store_id, service_order_id, action)
    VALUES (v_tray.id, p_store_id, v_os.id, v_event_action);

    RETURN jsonb_build_object('service_order_id', v_os.id, 'action', p_action);
END;
$$;
revoke all on function public.advance_nfc_tray(text,bigint,text) from public,anon,authenticated;
grant execute on function public.advance_nfc_tray(text,bigint,text) to service_role;
commit;
