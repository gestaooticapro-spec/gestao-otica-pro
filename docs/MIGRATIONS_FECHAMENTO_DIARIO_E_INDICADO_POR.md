# Guia de Aplicação Manual das Migrations — Fechamento Diário e Indicado por

Este documento descreve a ordem exata, os pré-requisitos, as verificações e o plano de contingência para aplicar manualmente no banco de homologação/produção as migrations da feature **Fechamento Diário** e **Indicado por**.

> **Aviso de responsabilidade:** nenhuma migration foi aplicada em banco compartilhado, homologação remota ou produção durante a entrega desta branch. Os testes automatizados locais utilizaram PostgreSQL em memória via `@electric-sql/pglite` (e não substituem validação em homologação PostgreSQL real com múltiplas conexões simultâneas).

---

## 1. Pré-requisitos no banco de destino

Confirme antes de iniciar que as migrations base abaixo já estão aplicadas no banco alvo:

- `20260811150000_installment_receipt_reversals.sql`
- `20260828193000_exclude_installment_payments_from_sale_balance.sql`
- `20261106140000_reverse_store_credit_payment.sql`
- `20261106150000_atomic_wallet_operations.sql`
- `20261106160000_atomic_integral_sale_return.sql`
- `20261106170000_atomic_direct_payment_removal.sql`
- `20261106180000_guard_direct_payment_sale_balance.sql`
- `20261107140000_atomic_payment_method_change.sql`
- `20261203150000_atomic_express_sale_payment.sql`

---

## 2. Ordem exata de aplicação manual

Aplicar rigorosamente na ordem numérica abaixo (cada etapa depende das funções e tabelas da anterior):

1. `supabase/migrations/20261207100000_tenant_feature_settings.sql`
   - Cria `public.tenant_feature_settings`, `lock_tenant_feature_scope`, `get_tenant_feature_settings`, `update_tenant_feature_settings`, `merge_store_settings_atomic` e `merge_store_settings_service_atomic`.
   - Ambas as preferências começam **desligadas por padrão (`false`)** quando não há registro; `merge_store_settings_atomic` (sessão gerente/admin autorizada) e `merge_store_settings_service_atomic` (rotas autenticadas por dispositivo/Torre via `service_role`) realizam merge JSON atômico em `stores.settings` sob lock `for update` sem sobrescrever chaves concorrentes.
2. `supabase/migrations/20261207110000_sales_indicated_by_and_events.sql`
   - Adiciona `vendas.indicado_por_status`, `vendas.indicado_por` e trigger `trg_guard_vendas_indicated_by_on_insert` (serializado pelo mesmo `lock_tenant_feature_scope`).
   - Cria `public.sale_lifecycle_events` e triggers de captura (`opened`, `closed`, `reopened`, `reclosed`, `cancelled`, `provisional_pix_discarded`, `returned`), além das RPCs `reopen_sale_with_event`, `cancel_sale_with_event` e `discard_express_pix_sale_atomic` (exigindo `p_charge_id` cancelada e comprovação independente de origem provisória expressa Pix via evento `opened`, `express_sale_attempts` ou `pix_express_creation_requests`, com consulta dinâmica protegida por `to_regclass`). `record_sale_close_event_internal` também congela `items_summary` e `installments_summary` em `metadata` no momento de cada `closed`/`reclosed`.
   - Cria `public.daily_closing_coverage_markers` (com `contract_version`, padrão `'v1'`).
   - Adiciona colunas condicionais de comprovação de liquidação Pix (`provider_settled_at`, `provider_end_to_end_id`, `provider_settlement_amount`, `settlement_date_origin`) e procedência da contagem do Livro Caixa (`closing_count_source`, `closing_counted_at`, `closing_counted_by_user_id`, `closing_counted_by_employee_id`).
   - Revoga `EXECUTE` de `public`, `anon` e `authenticated` nas funções trigger e helpers internos (`service_role` apenas).
3. `supabase/migrations/20261207120000_express_sale_recovery_and_rpc_v2.sql`
   - Cria `public.express_sale_attempts` com índice único parcial `express_sale_attempts_one_active_reserved_idx` `(tenant_id, store_id, user_id) where status = 'reserved'`, bloqueios compartilhados `lock_express_user_scope` (por empresa, loja e conta) e `lock_express_sale_attempt` (por empresa, loja, conta e chave), RPCs `reserve_express_sale_attempt` (expirando reservas vencidas do escopo e recusando segunda reserva ativa com `ACTIVE_ATTEMPT_EXISTS`, além de revalidar `modality = 'direct'` e hash canônico contra replay legado), `get_express_sale_attempt` (sob `lock_express_user_scope` + `lock_express_sale_attempt`, retornando também `sale_status` e `pix_charge_status`), `close_express_sale_attempt`, `discard_expired_express_attempt_bodies` (em passada única globalmente ordenada por `(tenant_id, store_id, user_id, attempt_key)` adquirindo cada lock de escopo contíguo `lock_express_user_scope` e cada lock de tentativa `lock_express_sale_attempt` no máximo uma vez, evitando inversão e reentrância entre execuções concorrentes), `create_paid_express_sale_v2` (14 argumentos, incluindo `p_authorized_by_employee_id` separado do vendedor, normalização canônica de `CPF Nota:` e retorno não lançador para expiração), `create_express_pix_sale_atomic` (10 argumentos com `p_authorized_by_employee_id`), `create_express_carne_sale_atomic`.
   - Atualiza `create_paid_express_sale` (assinatura legada 11 argumentos) para preservar replay autorizado em `express_sale_requests`, exigir modalidade `direct` e correspondência de `body_hash` ao responder replay sobre chave v2 confirmada, respeitar a mesma ordem de lock (`lock_express_user_scope` → `lock_express_sale_attempt`), expirar reservas vencidas, recusar criação paralela quando houver reserva ativa no escopo (`ACTIVE_ATTEMPT_EXISTS`) ou colisão de chave v2, e recusar novas vendas se `indicated_by_enabled = true`.
4. `supabase/migrations/20261207130000_daily_closing_tables_and_revisions.sql`
   - Cria `daily_closing_recipients`, `daily_closing_recipient_history`, `daily_closings`, `daily_closing_revisions`, `daily_closing_lost_sales`, `daily_closing_cashbox_links`, `daily_closing_previews` (incluindo `source_state_hash`) e RPCs `assert_daily_closing_actor`, `compute_daily_closing_source_state_hash` (MD5 determinístico sobre arrays JSON ordenados `jsonb_agg(to_jsonb(t) order by id)` de todas as 16 tabelas-fonte usadas pelo fechamento — incluindo `pix_sale_charges`, `pix_installment_charges`, `venda_itens`, `financiamento_loja`, `customers`, `employees`, `caixa_diario` e `caixa_movimentacoes` — sem colisão de delimitadores e verificando `to_regclass` e `information_schema.columns`), `save_daily_closing_recipient`, `save_daily_closing_revision`.
   - Valida autoria da prévia, `base_revision_number` e igualdade de `source_state_hash` sob advisory lock no momento do salvamento da revisão.
5. `supabase/migrations/20261207140000_daily_closing_email_attempts.sql`
   - Cria `daily_closing_email_attempts` (com `generation` monotônica e unicidade parcial em `blocks_new_send = true`) e RPCs `reserve_daily_closing_email_attempt` (revalidando destinatário e revisão sob lock), `bind_daily_closing_email_job` (incluindo vinculação tardia controlada — idempotente para o mesmo job/execução e com `BIND_CONFLICT` em divergência — para reconciliação de tentativa `expired_unstarted` + `termination_unverified` sem reativar envio), `begin_daily_closing_email_transmission`, `record_daily_closing_email_outcome`, `confirm_daily_closing_executor_terminated` (exigindo identificadores não nulos e compatíveis de job/execução/geração para prova `supervisor_authenticated_terminal`), `expire_unstarted_daily_closing_attempt` (que preserva `blocks_new_send = true` e marca `termination_unverified` quando interrompida com `executor_state = 'creating'`, exigindo prova completa para liberar novo envio).

---

## 3. Verificações anteriores e posteriores

### Antes de aplicar
```sql
-- Confirmar pré-requisitos e ausência de conflito de nomes
select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('create_paid_express_sale', 'receive_installment_payment');

-- Conferir vendas históricas importadas / em aberto existentes
select count(*) filter (where status = 'Em Aberto') as abertas,
       count(*) filter (where coalesce(is_historical_import, false)) as historicas
from public.vendas;
```

### Depois de aplicar cada etapa e ao final das 5
```sql
-- 1. Conferir tabelas e RLS ativo (deve retornar relrowsecurity = true em todas as novas tabelas)
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in (
    'tenant_feature_settings',
    'sale_lifecycle_events',
    'daily_closing_coverage_markers',
    'express_sale_attempts',
    'daily_closing_recipients',
    'daily_closing_recipient_history',
    'daily_closings',
    'daily_closing_revisions',
    'daily_closing_lost_sales',
    'daily_closing_cashbox_links',
    'daily_closing_previews',
    'daily_closing_email_attempts'
  )
order by relname;

-- 2. Conferir grants mínimos (public/anon/authenticated não podem ter DML direto)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('tenant_feature_settings', 'daily_closing_revisions', 'daily_closing_email_attempts', 'express_sale_attempts')
  and grantee in ('PUBLIC', 'anon', 'authenticated');

-- 3. Conferir ausência de privilégio EXECUTE efetivo para PUBLIC/anon/authenticated em helpers e triggers internos
select p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as svc_exec
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in (
    'merge_store_settings_atomic',
    'normalize_indicated_by_name',
    'record_sale_close_event_internal',
    'assert_express_store_user_access',
    'lock_express_user_scope',
    'lock_express_sale_attempt',
    'assert_daily_closing_actor',
    'compute_daily_closing_source_state_hash'
  )
order by p.proname;

-- 4. Confirmar preferências desligadas por padrão para todas as empresas
select t.id, coalesce(tfs.indicated_by_enabled, false) as indicated_by, coalesce(tfs.daily_closing_email_enabled, false) as daily_closing
from public.tenants t
left join public.tenant_feature_settings tfs on tfs.tenant_id = t.id;
```

---

## 4. Compatibilidade App x Banco e Estratégia de Rollout

- **Compatibilidade segura com flags desligadas (`false`):** aplique as 5 migrations **antes** (ou junto) da publicação da nova versão da aplicação mantendo `indicated_by_enabled = false` e `daily_closing_email_enabled = false`. Enquanto desligadas:
  - Todas as rotas existentes continuam criando vendas sem exigir `indicado_por_status`.
  - A assinatura legada `create_paid_express_sale` continua compatível enquanto `indicated_by_enabled = false`.
- **Somente ativar as opções por empresa após homologar:**
  1. Nova versão da aplicação em produção/homologação com todos os escritores ativos.
  2. Validação real do campo de data de liquidação efetiva na API/webhook Sicredi (`pix[].horario`) e conciliação Pix de venda/parcela.
  3. Teste de concorrência com duas conexões PostgreSQL reais (`lock_tenant_feature_scope` e `lock_express_sale_attempt`).
  4. Registro de cobertura inicial em `daily_closing_coverage_markers` apenas a partir da data em que migration + escritores + testes estiverem comprovadamente ativos naquele ambiente.
- **Dependência bloqueadora para envio de e-mail:** não existe supervisor real de jobs isolados homologado nesta infraestrutura. Portanto, mesmo com `daily_closing_email_enabled = true`, o envio manual por e-mail permanece **indisponível/fail-closed** (`UnconfiguredDailyClosingSupervisor`) até que um supervisor real com criação idempotente por `creation_identity` e prova autenticada de encerramento irreversível seja implementado e homologado.

---

## 5. Plano de Contingência e Reversão

- **Desativação rápida sem DDL (reversão segura de comportamento):**
  - Se houver qualquer incidente funcional com `Indicado por` ou `Fechamento Diário`, desligue as flags em **Configurações → Recursos da empresa** (ou execute `update public.tenant_feature_settings set daily_closing_email_enabled = false, indicated_by_enabled = false where tenant_id = '<uuid>';`). Isso restaura imediatamente o fluxo legado sem perda de dados nem remoção de histórico.
- **Falha intermediária durante aplicação manual:**
  - Execute cada migration dentro de transação explícita (`BEGIN; ... COMMIT;`). Se falhar antes do `COMMIT`, nada é persistido.
  - Se precisar reverter manualmente `20261207140000`, `20261207130000` ou `20261207120000` após `COMMIT` (antes de haver dados reais): faça `DROP FUNCTION` / `DROP TABLE` na ordem inversa (140000 → 130000 → 120000), lembrando que em `20261207120000` é necessário reaplicar `supabase/migrations/20261203150000_atomic_express_sale_payment.sql` caso tenha substituído `create_paid_express_sale`.
  - Se precisar reverter `20261207110000`, remova antes os triggers (`trg_guard_vendas_indicated_by_on_insert`, `trg_capture_sale_lifecycle_on_insert`, `trg_capture_sale_lifecycle_on_status_update`) antes de remover `sale_lifecycle_events` e colunas adicionadas.
