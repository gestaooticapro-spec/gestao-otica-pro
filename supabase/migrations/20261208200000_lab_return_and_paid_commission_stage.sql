begin;

-- O registro antigo comprova montagem. A loja ainda precisa confirmar o retorno.
update public.service_orders
set dt_montado_no_lab = coalesce(dt_montado_no_lab, dt_montado_em),
    dt_montado_em = null
where os_enviada_ao_lab is true and dt_montado_em is not null
  and dt_recebido_na_loja is null and dt_entregue_em is null and lab_encerrada_em is null;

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
    IF p_action NOT IN ('LENTE_CHEGOU', 'MONTAGEM_CONCLUIDA', 'RECEBER_NA_LOJA', 'DESVINCULAR_BANDEJA') THEN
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

    IF p_action = 'LENTE_CHEGOU' THEN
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

create or replace function public.finalize_collection_commissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.sale_collection_policies where venda_id=new.id) then
    perform public.record_collection_commissions(op) from public.installment_receipt_operations op
      where op.venda_id=new.id and op.state='completed';
    update public.commissions set commission_stage='final'
      where venda_id=new.id and collection_operation_id is not null
        and status='Pago' and commission_stage='provisional';
  end if;
  return new;
end $$;

update public.commissions c set commission_stage='final'
from public.vendas v where v.id=c.venda_id and v.status='Fechada'
  and c.collection_operation_id is not null and c.status='Pago' and c.commission_stage='provisional';

commit;
