-- Older app versions omit both referral fields. Keep NULL distinct from
-- none_explicit and continue validating referrals sent by newer versions.
do $migration$
declare
  v_function regprocedure;
  v_definition text;
  v_updated text;
begin
  v_function := to_regprocedure('public.guard_vendas_indicated_by_on_insert()');
  if v_function is not null then
    v_definition := replace(pg_get_functiondef(v_function), chr(13), '');
    v_updated := replace(v_definition, replace($old$  if v_indicated_enabled then
    if new.indicado_por_status not in ('informed', 'none_explicit') or new.indicado_por_status is null then
      raise exception 'INDICATED_BY_REQUIRED: Informe quem indicou ou marque "Nao houve indicacao" para salvar a venda.';
    end if;
  else
    if new.indicado_por_status is not null or new.indicado_por is not null then
      raise exception 'INDICATED_BY_DISABLED: O campo Indicado por esta desativado para esta empresa.';
    end if;
  end if;$old$, chr(13), ''), $new$  if not v_indicated_enabled and (new.indicado_por_status is not null or new.indicado_por is not null) then
    raise exception 'INDICATED_BY_DISABLED: O campo Indicado por esta desativado para esta empresa.';
  end if;$new$);

    if v_updated = v_definition and strpos(v_definition, 'if v_indicated_enabled then') > 0 then
      raise exception 'Versão inesperada do gatilho de indicação de vendas.';
    end if;
    if v_updated <> v_definition then
      execute v_updated;
    end if;
  end if;

  v_function := to_regprocedure('public.create_paid_express_sale(bigint,uuid,uuid,bigint,jsonb,numeric,text,integer,date,text,uuid)');
  if v_function is not null then
    v_definition := replace(pg_get_functiondef(v_function), chr(13), '');
    v_updated := replace(v_definition, replace($old$  select coalesce(indicated_by_enabled, false) into v_indicated_enabled
  from public.tenant_feature_settings
  where tenant_id = p_tenant_id;
  if coalesce(v_indicated_enabled, false) then
    raise exception 'INDICATED_BY_REQUIRED: Atualize a tela para informar quem indicou antes de concluir a venda.';
  end if;
$old$, chr(13), ''), '');

    if strpos(v_updated, 'INDICATED_BY_REQUIRED') > 0 then
      raise exception 'Versão inesperada da confirmação de Venda Expressa.';
    end if;
    if v_updated <> v_definition then
      execute replace(v_updated, '  v_indicated_enabled boolean := false;' || chr(10), '');
    end if;
  end if;
end;
$migration$;
