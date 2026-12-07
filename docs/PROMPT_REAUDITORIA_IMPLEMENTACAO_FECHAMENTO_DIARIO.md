# Prompt de Reauditoria Independente — Fechamento Diário, Indicado por e Recuperação da Venda Expressa

Execute uma **reauditoria independente, adversarial e estritamente somente leitura** na branch `codex/fechamento-diario` do repositório `G:/projetos/gestao-otica-pro`.

## Contexto de Referência (Commits e Contratos)

- **Branch base (`main`):** `43b64c4`
- **Commit da implementação inicial reprovada:** `34b6b9c` (acompanhado do prompt `68daf2b`)
- **Commit com as correções dos 15 achados:** `49db0e8` (mais este documento no commit seguinte)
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
   - Confirme o uso da coluna canônica `settlement_pagamento_id` (em vez de `pagamento_id`) em `pix_sale_charges`, busca em lote pelas baixas lidas (`in`), origem compartilhada `VERIFIED_PIX_SETTLEMENT_ORIGIN = 'sicredi_pix_horario'` entre escritor (`src/lib/pix/sicredi-settlement.ts`) e leitor (`src/lib/daily-closing/calculator.ts`), validação de `endToEndId`, `valor`, `expectedTxid` e propagação de falhas de consulta Pix para totais dependentes.
3. **Preservação de Recebimentos Após Estorno / Devolução**
   - Confirme que parcelas com `reversed_at` não somem do dia original (`received_on`) e geram lançamento próprio na data do estorno (`reversed_at`), que `direct_payment_removals` reconstrói o pagamento original por `payment_snapshot->>'data_pagamento'` deduplicado pelo ID original, que `sale_return_operations` lê `result.amount` como devolução em crédito (nunca saída monetária sem comprovação) e que `wallet_transactions` cobre estornos e reconstitui créditos utilizados removidos.
4. **Cobertura Temporal em UTC, Subtotal Parcial, Paginação e Reabertura Legada**
   - Confirme comparação em instantes UTC (`coverage_started_at`, `suspended_from`, `suspended_until`, `contract_version`), que cobertura iniciada às 12h de São Paulo marca `'partial'`, que operações comprovadas sem marcador exibem `partial_subtotal`, que cobertura parcial sem operações (`count === 0`) retorna `unavailable` (nunca `partial_subtotal` de R$ 0), que consultas financeiras usam paginação (`fetchAllPages`) e que reabertura legada com `net_amount_cents = null` rebaixa cobertura para parcial.
5. **Vinculação Transacional Preview ↔ Revisão, Consulta Ao Vivo e Histórico**
   - Confirme em SQL (`20261207130000`) que `save_daily_closing_revision` valida `created_by_user_id`, `base_revision_number` e `compute_daily_closing_source_state_hash` sob advisory lock, que `daily-closing.actions.ts` retorna `freshPreview` em `PREVIEW_BASE_CHANGED`, que `sourceFingerprint` inclui cobertura, links, comparativos e detalhamento, e que `searchSavedDailyClosing` calcula `liveRecalculation` e `diffFromLive`.
6. **Autorizador vs Vendedor, `CPF Nota:` e Hidratação da Expressa**
   - Confirme separação entre `employee_id` (vendedor) e `p_authorized_by_employee_id` (autorizador do PIN) em `create_paid_express_sale_v2` e `create_express_pix_sale_atomic`, normalização canônica única de `CPF Nota:` (`formatExpressCpfNote`) em JS e SQL, e hidratação integral de aba, método, parcelas, data e observação no `PaymentModal`.
7. **Bloqueio de Nova Venda Sob Chave Pendente e Retenção Local Segura**
   - Confirme que `PdvExpressInterface` bloqueia `PAGAR AGORA` e tecla `F2` enquanto `pendingAttemptRef` estiver ativo, que `PaymentModal` aborta se `writeStoredExpressAttemptRef` falhar e bloqueia troca de aba/modalidade sob tentativa reservada, que Pix confirmado encaminha à conciliação separada e que a chave do Carnê permanece até formalização ou saída explícita para a venda existente.
8. **Colisão Legado vs V2, Fallbacks Não Atômicos e Descarte Pix Seguro**
   - Confirme unificação de lock em `create_paid_express_sale` (11 args) com `express_sale_attempts`, remoção dos fallbacks não atômicos em `criarVendaExpressPixPendente` e `criarVendaParcialCarnê`, e obrigatoriedade de `p_charge_id` cancelada + origem provisória comprovada em `discard_express_pix_sale_atomic` / `descartarVendaExpressPixCancelado`.
9. **Hardening do Item 25 (`settings` e `ai-suggestion-config`)**
   - Confirme isolamento em `src/lib/server/store-ai-config.internal.ts` para rotas da Torre autenticadas, exigência de sessão + tenant + loja + papel nas server actions (`store.actions.ts`, `settings.actions.ts`) e endpoint `/api/store/[storeId]/ai-suggestion-config`, projeção restrita em `getStoreSettings`, e uso exclusivo de `merge_store_settings_atomic` RPC (`for update`).
10. **Invariantes do Supervisor de E-mail e Consulta Privada de Destinatário**
    - Confirme que `UnconfiguredDailyClosingSupervisor` permanece fail-closed, que `executeBoundDailyClosingEmailJob` usa `recipient_email` e `revision_id` gravados em `begin.attempt`, que `confirm_daily_closing_executor_terminated` e `record_daily_closing_email_outcome` validam `generation`, `remote_job_id`, `remote_execution_id` e `supervisor_dedup_exhausted`, e que `sendDailyClosingEmailAction` autentica sessão/empresa/loja antes de ler `daily_closing_recipients`.

### Médio (P2) & Baixo (P3)
11. **Comparativos de Caixa Monetário, Separação Direto x Parcelas e Detalhamento por Venda** (`cash_mtd_vs_prev_month`, `cash_mtd_vs_prev_year`, `directByMethod`, `installmentsByMethod`, `salesDetails` na tela, snapshot e HTML).
12. **Livro Caixa e Contagem Manual** (`fecharCaixa` rejeitando saldo vazio e checando erro de update; preservação de `forma_pagamento` nulo sem fallback `'Dinheiro'`; exigência de `declared_purpose` + `operator_justification` em categorias livres; vínculo restrito ao `caixa_id` da data civil; rejeição de `closing_counted_at` de outro dia civil).
13. **Expiração Não Lançadora, Limpeza Oportunista e Remoção de Duplicidade Legada** (retorno `{ outcome: 'expired' }` persistindo `status = 'expired'` nas RPCs v2/Pix/Carnê, `clock_timestamp()` pós-lock, chamada oportunista de `discard_expired_express_attempt_bodies` e remoção da cópia em `express_sale_requests` na v2).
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
