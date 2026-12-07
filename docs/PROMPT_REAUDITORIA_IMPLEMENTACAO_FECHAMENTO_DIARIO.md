# Prompt de Reauditoria Independente — Fechamento Diário, Indicado por e Recuperação da Venda Expressa

Execute uma **reauditoria independente, adversarial e estritamente somente leitura** na branch `codex/fechamento-diario` do repositório `G:/projetos/gestao-otica-pro`.

## Contexto de Referência (Commits e Contratos)

- **Branch base (`main`):** `43b64c4`
- **Commit da implementação inicial reprovada:** `34b6b9c` (acompanhado do prompt `68daf2b`)
- **Primeira rodada de correções (build + parciais anteriores):** `49db0e8` (prompt `41c92b4`)
- **Segunda rodada de correções (#2–#13):** `f193a2e` (prompt `879583f`)
- **Commit com as correções finais dos 7 achados parciais restantes (#2, #5, #6, #7, #8, #10, #11):** `27b12bd` (mais este documento no commit seguinte)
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
   - Confirme `extractVerifiedSicrediSettlement` exigindo `txid` compatível mesmo quando o item individual não traz `entry.txid` (conferindo `rawResponse.txid` e rejeitando ausência/divergência), identificação de Pix integrado por `isIntegratedPixPaymentMethod` com colapso de espaços (`/\bpix[\s_-]*sicredi\b/`, cobrindo `'Pix   Sicredi'`) mantendo baixas `Pix Sicredi` sem prova completa fora de `pixVerified`/`monetaryCashInTotal`, uso da coluna `settlement_pagamento_id`, origem `VERIFIED_PIX_SETTLEMENT_ORIGIN = 'sicredi_pix_horario'` e propagação de `pixCov.status` (junto a `pixQueryFailed`) em `receiptCombinedCoverage`, `directEffectiveCov` e `instEffectiveCov` (impedindo `zero_no_ops` / `complete` sem cobertura Pix certificada).
3. **Preservação de Recebimentos Após Estorno / Devolução**
   - Confirme que `wallet_transactions` (`Uso_Venda`) consulta por `operation_payload->>'date'` no período ou `created_at` apenas quando `operation_payload->>'date'` for nulo (cobrindo lançamentos retroativos após exclusão), que `queryErrors.reversals` se propaga para `appliedPaymentsTotal`, `monetaryCashInTotal`, `directByMethod` e `storeCreditApplied` (impedindo `zero_no_ops` / `complete` em falha de reconstituição), e que parcelas com `reversed_at` permanecem no dia original (`received_on`).
4. **Cobertura Temporal em UTC, Subtotal Parcial, Paginação e Reabertura Legada**
   - Confirme que `evaluateSourceCoverage` aceita `contract_version = 'v1'` (padrão SQL de `daily_closing_coverage_markers`) e rejeita versões inválidas/menores que 1 (`'v0'`, etc.), mantendo intervalo UTC (`coverage_started_at` às 12h SP -> `'partial'`, e `0` ops em parcial -> `'unavailable'`), paginação e reabertura legada.
5. **Vinculação Transacional Preview ↔ Revisão, Consulta Ao Vivo e Histórico**
   - Confirme que `compute_daily_closing_source_state_hash` (`20261207130000`) concatena linha a linha ordenada por `id` todos os campos financeiros relevantes, incluindo `venda_itens` (`descricao`, quantidades/valores), `financiamento_loja` (`quantidade_parcelas`, `valor_total_financiado`), `sale_lifecycle_events.metadata`, `caixa_diario.closing_counted_by_*` e `caixa_movimentacoes.created_at`; confirme verificação dupla do hash na criação da prévia (1 retentativa), `allowMissingSavedLinks = true` na consulta ao vivo, e `buildRevisionDiffs` comparando também meios de pagamento, vínculos por ID/valor, comparabilidade/autoria de gaveta e assinatura por venda (`salesDetails`).
6. **Autorizador vs Vendedor, `CPF Nota:` e Hidratação da Expressa**
   - Confirme separação entre `employee_id` e `p_authorized_by_employee_id`, normalização única de `CPF Nota:`, e no `PaymentModal` o travamento síncrono imediato (`isReservingAttempt` / `isAttemptLocked` / `isProcessing`) de `valorPago`, `parcelas`, `formaPagamento` e `cpfNota` desde o clique de envio da reserva e após retomada/confirmação, além da exibição de `effectivePaidOn`.
7. **Bloqueio de Nova Venda Sob Chave Pendente, Multi-Aba e Descarte Seguro**
   - Confirme armazenamento por chave individual (`:item:<attemptKey>`) em `src/lib/express-attempt-storage.ts` sob `Storage` enumerável (sem read-modify-write que perca escritas intercaladas de outras abas), assinatura de eventos `storage`, `focus` e `visibilitychange` + releitura síncrona no `handleFinalizar` em `PdvExpressInterface`, `get_express_sale_attempt` (`20261207120000`) retornando `sale_status` e `pix_charge_status`, e ocultação de `"Começar nova venda"` enquanto Pix comprometido permanecer `'Em Aberto'` ou pendente.
8. **Colisão Legado vs V2, Fallbacks Não Atômicos e Descarte Pix Seguro**
   - Confirme que `reserve_express_sale_attempt` exige `modality = 'direct'` e match canônico ao reutilizar chave em `express_sale_requests`, que a RPC direta legada `create_paid_express_sale` (11 args) também valida modalidade `'direct'` e `body_hash` antes de responder replay sobre tentativa `v2` confirmada em `express_sale_attempts`, e que `discard_express_pix_sale_atomic` (`20261207110000`) rejeita vendas não provisórias mesmo com `pix_sale_charges` cancelada.
9. **Hardening do Item 25 (`settings` e `ai-suggestion-config`)**
   - Confirme que `updateStoreProfile` (`src/lib/actions/store.actions.ts`) não reescreve `stores.settings` a partir de leitura prévia, e que `/api/tower/remote-config/[publicCode]/ai-suggestion-config` (`POST`) utiliza exclusivamente a RPC `merge_store_settings_service_atomic` (`20261207100000`, restrita a `service_role` sob `for update`), mantendo sessões/ACL de `store.actions.ts`, `settings.actions.ts` e `store-ai-config.internal.ts`.
10. **Invariantes do Supervisor de E-mail e Consulta Privada de Destinatário**
    - Confirme em `20261207140000` que `expire_unstarted_daily_closing_attempt` mantém `blocks_new_send = true` e grava `executor_state = 'termination_unverified'` se expirada em `'creating'`, que `bind_daily_closing_email_job` aceita vinculação tardia controlada apenas de `expired_unstarted` + `termination_unverified` sem reativar `dispatch_state`/`blocks_new_send`, que `confirm_daily_closing_executor_terminated` exige `supervisor_dedup_exhausted` também em `'termination_unverified'`, que `reconcileDailyClosingEmailAttempt` propaga falha quando `bindJob` ou a liberação recusam (sem falso positivo de sucesso), que `executeBoundDailyClosingEmailJob` aborta se `begin.attempt` vier nulo, e que `dispatchDailyClosingEmailAttempt` bloqueia reenvio em replay sem `remote_job_id` com `executor_state !== 'not_created'`.

### Médio (P2) & Baixo (P3)
11. **Comparativos de Caixa Monetário, Separação Direto x Parcelas e Detalhamento por Venda** (`cash_mtd_vs_prev_month`, `cash_mtd_vs_prev_year`, `directByMethod`/`installmentsByMethod` sem fallback enganoso no `html-renderer.ts` com nota explícita em snapshots legados, `record_sale_close_event_internal` congelando `items_summary` e `installments_summary` em `sale_lifecycle_events.metadata`, e `salesDetails` selecionando em `daily-closing.actions.ts` o último evento `reclosed`/`closed` em ordem cronológica e priorizando esses metadados congelados).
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
