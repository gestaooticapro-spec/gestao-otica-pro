# Prompt de Reauditoria Independente — Fechamento Diário, Indicado por e Recuperação da Venda Expressa

Execute uma **reauditoria independente, adversarial e estritamente somente leitura** na branch `codex/fechamento-diario` do repositório `G:/projetos/gestao-otica-pro`.

## Contexto de Referência (Commits e Contratos)

- **Branch base (`main`):** `43b64c4`
- **Commit da implementação inicial reprovada:** `34b6b9c` (acompanhado do prompt `68daf2b`)
- **Primeira rodada de correções (build + parciais anteriores):** `49db0e8` (prompt `41c92b4`)
- **Segunda rodada de correções (#2–#13):** `f193a2e` (prompt `879583f`)
- **Terceira rodada de correções (#2, #5, #6, #7, #8, #10, #11):** `27b12bd` (prompt `36116d9`)
- **Quarta rodada de correções (#2, #5, #6, #7, #8, #10, #11):** `3728e8f` (prompt `639d09c`)
- **Quinta rodada de correções (#2, #4, #5, #6, #7, #10, #11):** `90c13d6` (prompt `cd6d43e`)
- **Sexta rodada de correções (#5, #6, #7):** `a468ecf` (prompt `1ae8dee`)
- **Sétima rodada de correções (#7):** `ab7a2ca` (prompt `bc7185d`)
- **Oitava rodada de correções (#7):** `572fb01` (prompt `6c574cc`)
- **Nona rodada de correções (#7):** `6fd4f48` (prompt `cc4768d`)
- **Commit final fechando os desvios restantes do achado #7 no controlador do PDV:** `7415aba` (mais este documento no commit seguinte)
- **Especificações obrigatórias:**
  - `AGENTS.md` e `README.md`
  - `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md`
  - `docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md`
  - `docs/MIGRATIONS_FECHAMENTO_DIARIO_E_INDICADO_POR.md`
  - `docs/AUDITORIA_PENDENCIAS.md`
  - `docs/PROMPT_REAUDITORIA_FECHAMENTO_DIARIO_RESERVA_AUSENTE.md`

> **Restrições estritas:** Nao aplique migrations em banco remoto, não dispare e-mails reais, não faça `git push`, `merge` ou `deploy`, e preserve quaisquer alterações locais pré-existentes fora do escopo (como `docs/PROMPT_IMPLEMENTACAO_FECHAMENTO_DIARIO.md`, `docs/DADOS_TESTE_GRUPO_DISCOVERY.*` e `tmp/nlf-center-fix/`). Use um `git worktree` limpo em modo somente leitura para validar o build de produção sem interferência de diretórios temporários ignorados (`/tmp/`).

---

## Matriz de Reauditoria Obrigatória (15 Achados)

Verifique com código, consultas SQL em PostgreSQL em memória (`@electric-sql/pglite`), inspeção de diff contra `43b64c4` e execução de build/testes se **todos** os 15 achados foram corrigidos sem regressão:

### Crítico (P0)
1. **Compilação de Produção Next.js / Server Actions (`daily-closing.actions.ts`)**
   - Confirme que `src/lib/actions/daily-closing.actions.ts` não exporta funções síncronas (`buildRevisionDiffs` sem `export`) e que `npm run build` compila via SWC (`✓ Compiled successfully`) e passa integralmente quando executado sem a pasta não rastreada `./tmp/nlf-center-fix/`.

### Alto (P1)
2. **Liquidação Pix Sicredi no Fechamento Diário**
   - Confirme `extractVerifiedSicrediSettlement` exigindo `txid` compatível mesmo quando o item individual não traz `entry.txid` (conferindo `rawResponse.txid` e rejeitando ausência/divergência), identificação de Pix integrado por `isIntegratedPixPaymentMethod` com colapso de espaços (`/\bpix[\s_-]*sicredi\b/`, cobrindo `'Pix   Sicredi'`) mantendo baixas `Pix Sicredi` sem prova completa fora de `pixVerified`/`monetaryCashInTotal`, uso da coluna `settlement_pagamento_id`, origem `VERIFIED_PIX_SETTLEMENT_ORIGIN = 'sicredi_pix_horario'`, alocação de Pix confirmado pendente (`pixPendingCharges`) em **no máximo um dia civil** (`provider_settled_at ?? paid_at ?? created_at`, buscado também por `paid_at` e sinalizando `date_uncertain`/`dateUncertain` + alerta quando `provider_settled_at` estiver ausente), propagação de `pixCov.status` nos totais e respeito de `pixDepCov` em `pixUnverifiedSettlement` no `byMethod`, `directByMethod` e `installmentsByMethod` (não retornando `zero_no_ops` / `complete` em cobertura parcial/indisponível sem ops).
3. **Preservação de Recebimentos Após Estorno / Devolução**
   - Confirme que `wallet_transactions` (`Uso_Venda`) consulta por `operation_payload->>'date'` no período ou `created_at` apenas quando `operation_payload->>'date'` for nulo (cobrindo lançamentos retroativos após exclusão), que `queryErrors.reversals` se propaga para `appliedPaymentsTotal`, `monetaryCashInTotal`, `directByMethod` e `storeCreditApplied` (impedindo `zero_no_ops` / `complete` em falha de reconstituição), e que parcelas com `reversed_at` permanecem no dia original (`received_on`).
4. **Cobertura Temporal em UTC, Subtotal Parcial, Paginação e Reabertura Legada**
   - Confirme que `evaluateSourceCoverage` aceita `contract_version = 'v1'` (padrão SQL de `daily_closing_coverage_markers`) e rejeita versões inválidas/menores que 1 (`'v0'`, etc.), intervalo UTC (`coverage_started_at` às 12h SP -> `'partial'`, e `0` ops em parcial -> `'unavailable'`), paginação completa via `fetchAllPages` em `caixa_diario`, `daily_closing_coverage_markers` e dentro de `fetchInChunks` (`pagamentos`, `installment_receipt_operations`, `pix_*_charges`, `vendas`, `customers`, `employees`, `venda_itens`, `financiamento_loja`) e desempate determinístico `.order('created_at', { ascending: true }).order('id', { ascending: true })` com deduplicação por `id` em `caixa_movimentacoes`, além de reabertura legada.
5. **Vinculação Transacional Preview ↔ Revisão, Consulta Ao Vivo e Histórico**
   - Confirme que `compute_daily_closing_source_state_hash` (`20261207130000`) gera hash JSONB canônico (`md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text, '[]'))`) sobre **todas as 16 tabelas-fonte** usadas pelo fechamento (`sale_lifecycle_events`, `pagamentos`, `installment_receipt_operations`, `pix_sale_charges`, `pix_installment_charges`, `direct_payment_removals`, `sale_return_operations`, `wallet_transactions`, `vendas`, `venda_itens`, `financiamento_loja`, `daily_closing_coverage_markers`, `caixa_diario`, `caixa_movimentacoes`, `customers`, `employees`) sem risco de colisão de delimitador; confirme dupla checagem do hash na prévia, `allowMissingSavedLinks = true` na consulta ao vivo, e `buildRevisionDiffs` serializando com **`stableStringify`** (imune à reordenação de chaves do JSONB do PostgreSQL) em `pixPendingReconciliation` (com `charges` ordenados por `id`), `indicatedBy`, metadados completos dos vínculos do Livro Caixa (incluindo `link_bucket` e `movement_created_at_snapshot`) e JSON ordenado de `salesDetails`, além de `byMethod`/`directByMethod`/`installmentsByMethod`, `appliedPaymentsTotal`, `monetaryCashInTotal` e gaveta.
6. **Autorizador vs Vendedor, `CPF Nota:` e Hidratação da Expressa**
   - Confirme separação entre `employee_id` e `p_authorized_by_employee_id`, normalização única de `CPF Nota:`, e no `PaymentModal` o travamento síncrono de `isAttemptLocked` e `isReservingAttempt` após persistência local bem-sucedida da chave em **ambos** os fluxos (`handlePrePayment` e carnê `handleSelectCustomer`, liberando seleção se o storage falhar, desativando `isReservingAttempt` no `finally` após a resposta, mantendo `isAttemptLocked` travado em erro/perda de rede e liberando apenas sob `expired: true`), além de `effectivePaidOn`.
7. **Bloqueio de Nova Venda Sob Chave Pendente, Multi-Aba e Descarte Seguro**
   - Confirme no banco (`20261207120000`) o índice único parcial `express_sale_attempts_one_active_reserved_idx` em `(tenant_id, store_id, user_id) where status = 'reserved'`, `lock_express_user_scope` → `lock_express_sale_attempt` serializando **todas** as RPCs da Expressa (incluindo `get_express_sale_attempt` e a assinatura legada `create_paid_express_sale` de 11 argumentos), **`discard_expired_express_attempt_bodies` em passada única globalmente ordenada por `(tenant_id, store_id, user_id, attempt_key)` adquirindo cada lock de escopo contíguo (`lock_express_user_scope`) e cada lock de tentativa (`lock_express_sale_attempt`) no máximo uma vez** (sem inversão nem reentrância entre execuções concorrentes), expiração automática de reservas vencidas antes de reservar/criar venda e erro `ACTIVE_ATTEMPT_EXISTS` também na RPC legada durante reserva ativa v2 na mesma conta/loja; no cliente, confirme armazenamento por chave individual (`:item:<attemptKey>`), revalidação síncrona no `PaymentModal`, **controlador dedicado por chave (`src/lib/express-pending-attempt-controller.ts`) integrado ao `PdvExpressInterface`** com sequência monotônica independente por `attemptKey` (`keySeqMap`), **sem cache de visão antiga (`committedViewByKey` removido, zerando `pendingAttemptState` em erro/falha para nunca ressuscitar `Fechada` após reabertura `Em Aberto`) e evicção imediata de consultas obsoletas (`hasActiveCheck` validando `isLatest`)** ao iniciar encerramento ou nova consulta/reset — garantindo que respostas antigas sejam descartadas antes de alterar qualquer estado e que nenhuma consulta antiga pendente trave `isCheckingAttempt` ou impeça `refreshStoredAttempts`, além de `get_express_sale_attempt` com `sale_status`/`pix_charge_status` e bloqueio de remoção/reset de chave Pix `'Em Aberto'` ou não confirmada.
8. **Colisão Legado vs V2, Fallbacks Não Atômicos e Descarte Pix Seguro**
   - Confirme que `reserve_express_sale_attempt` exige `modality = 'direct'` e match canônico ao reutilizar chave em `express_sale_requests`, que a RPC direta legada `create_paid_express_sale` (11 args) também valida modalidade `'direct'` e `body_hash` antes de responder replay sobre tentativa `v2` confirmada em `express_sale_attempts`, e que `discard_express_pix_sale_atomic` (`20261207110000`) rejeita vendas não provisórias mesmo com `pix_sale_charges` cancelada.
9. **Hardening do Item 25 (`settings` e `ai-suggestion-config`)**
   - Confirme que `updateStoreProfile` (`src/lib/actions/store.actions.ts`) não reescreve `stores.settings` a partir de leitura prévia, e que `/api/tower/remote-config/[publicCode]/ai-suggestion-config` (`POST`) utiliza exclusivamente a RPC `merge_store_settings_service_atomic` (`20261207100000`, restrita a `service_role` sob `for update`), mantendo sessões/ACL de `store.actions.ts`, `settings.actions.ts` e `store-ai-config.internal.ts`.
10. **Invariantes do Supervisor de E-mail e Consulta Privada de Destinatário**
    - Confirme em `20261207140000` e `email-supervisor.ts` que `expire_unstarted_daily_closing_attempt`, `bind_daily_closing_email_job` (incluindo vinculação tardia controlada idempotente com `BIND_CONFLICT` em divergência e recusa no `dispatchDailyClosingEmailAttempt` quando `late_reconciliation` ou `expired_unstarted`), e `confirm_daily_closing_executor_terminated` (exigindo `remote_job_id`, `remote_execution_id` e `generation` não nulos e compatíveis na prova autenticada), e que `reconcileDailyClosingEmailAttempt` (protegido por `try/catch`) retorna `success: true` (`outcome: 'released'`) **somente** quando `blocks_new_send === false` é efetivamente verificado, devolvendo `success: false` (`outcome: 'pending' | 'refused' | 'error' | 'unavailable'`) em todos os demais ramos; confirme ainda `executeBoundDailyClosingEmailJob` sem fallback e replay incerto bloqueado.

### Médio (P2) & Baixo (P3)
11. **Comparativos de Caixa Monetário, Separação Direto x Parcelas e Detalhamento por Venda** (`cash_mtd_vs_prev_month`, `cash_mtd_vs_prev_year`, `directByMethod`/`installmentsByMethod` sem fallback no HTML, `record_sale_close_event_internal` congelando `items_summary` e `installments_summary` — inclusive `null` explícito quando ausentes — em `sale_lifecycle_events.metadata`, `salesDetails` verificando `hasOwnProperty` no snapshot e propagando falhas de `vendas`/`customers`/`employees`/`venda_itens`/`financiamento_loja` para `queryErrors.salesDetails`, `queryErrors.indications` degradando `overallCoverageStatus`/`indicatedBy.coverage`, e `fetchCashboxForDate` propagando erro na consulta do funcionário da contagem).
12. **Livro Caixa e Contagem Manual** (`closing_counted_at` ausente, sem autor ou `saldo_final` nulo em `manual_count` marcados como `comparable: false` / `legacy_unknown`; substituição de lista negra por lista estruturada `isStructuredCashboxCategoryForBucket` exigindo `declared_purpose` + `operator_justification` em categorias arbitrárias como `'Material de limpeza'`).
13. **Expiração Não Lançadora, Limpeza Oportunista e Remoção de Duplicidade Legada** (retorno `{ outcome: 'expired' }`, `discard_expired_express_attempt_bodies` expirando linhas `reserved` vencidas em `expires_at` antes do expurgo, e remoção da cópia legada em `express_sale_requests` na v2).
14. **Imports TypeScript em Testes (`TS5097`)**: zero extensões `.ts` nos imports em `tests/daily-closing-calculator-and-html.test.ts` e `npx tsc --noEmit --incremental false` limpo fora de `./tmp/`.
15. **Revogação de Privilégios `PUBLIC`/`anon`/`authenticated` (ACL)**: checagem efetiva com `has_function_privilege` em PGlite para funções trigger e helpers privilegiados das 5 migrations (`20261207100000` a `20261207140000`).

---

## Comandos de Validação Sugeridos

```powershell
# 1. Typecheck (fora de tmp/) e testes automatizados
npx tsc --noEmit --incremental false
npx tsx --test tests/daily-closing-calculator-and-html.test.ts tests/daily-closing-revisions-and-email.test.mjs tests/express-sale-recovery.test.mjs tests/tenant-features-and-indication.test.mjs

# 2. Suítes de regressão do domínio financeiro/vendas
npm run test:sale-financial-boundary
npm run test:sale-closing
npm run test:sale-store-context
npm run test:express-financing
npm run test:payment-limit
npm run test:payment-removal
npm run test:payment-method
npm run test:sale-return
npm run test:wallet
node --test tests/express-payment-atomic.test.mjs
npm run test:receipt-date
npm run test

# 3. Conferir que release-history não teve alteração de versão sem "mude a versao"
git diff 43b64c4..HEAD -- src/lib/release-history.ts
```

Apresente o parecer final (**Aprovado** ou **Reprovado para homologação**) com evidências objetivas por achado e indicação explícita de riscos residuais (como validação final contra PostgreSQL/Sicredi reais em homologação e ausência de supervisor isolado de e-mail configurado).
