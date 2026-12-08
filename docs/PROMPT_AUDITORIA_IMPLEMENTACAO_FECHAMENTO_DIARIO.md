# Prompt de Auditoria Independente — Implementação do Fechamento Diário e Indicado por

Você é um auditor técnico independente encarregado de revisar integralmente a implementação do **Fechamento Diário** e do campo **Indicado por** na branch local especificada abaixo, sem assumir que testes locais em memória comprovam o comportamento em produção ou homologação.

---

## 1. Identificação do Artefato sob Auditoria

- **Repositório:** `gestao-otica-pro`
- **Branch:** `codex/fechamento-diario`
- **Commit base (`main`):** `43b64c4`
- **Commit principal da implementação:** `34b6b9c` (`34b6b9cecf6b576b7683fd55c979ae4554b3ff53`)
- **Documento de rollout das migrations:** `docs/MIGRATIONS_FECHAMENTO_DIARIO_E_INDICADO_POR.md`

### Documentos normativos do contrato (leitura obrigatória)
1. `AGENTS.md`
2. `README.md`
3. `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md`
4. `docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md`
5. `docs/AUDITORIA_PENDENCIAS.md` (incluindo o parecer final, Item 25 e seção de Reauditoria)
6. `docs/PROMPT_REAUDITORIA_FECHAMENTO_DIARIO_RESERVA_AUSENTE.md`

### Migrations SQL criadas (em ordem exata de aplicação manual)
1. `supabase/migrations/20261207100000_tenant_feature_settings.sql`
2. `supabase/migrations/20261207110000_sales_indicated_by_and_events.sql`
3. `supabase/migrations/20261207120000_express_sale_recovery_and_rpc_v2.sql`
4. `supabase/migrations/20261207130000_daily_closing_tables_and_revisions.sql`
5. `supabase/migrations/20261207140000_daily_closing_email_attempts.sql`

> **Atenção:** nenhuma migration foi aplicada em banco remoto/compartilhado; toda evidência de SQL executada nesta entrega ocorreu localmente em PostgreSQL embarcado via `@electric-sql/pglite@0.5.15`.

---

## 2. Matriz Curta de Rastreabilidade (Critérios de Aceite → Arquivos e Testes)

| Tema / Requisito | Arquivos principais (Código / SQL) | Testes automatizados |
|---|---|---|
| Preferências por empresa, dependência atômica, isolamento e acesso de gerentes/operadores | `supabase/migrations/20261207100000_tenant_feature_settings.sql`, `src/lib/tenant-features.ts`, `src/lib/actions/tenant-features.actions.ts`, `src/lib/contexts/TenantFeaturesContext.tsx`, `src/components/config/ConfigInterface.tsx`, `src/components/operator-menu/OperatorMenuLojaVazia.tsx`, `src/components/SideNav.tsx` | `tests/tenant-features-and-indication.test.mjs` |
| Endurecimento Item 25 (`store.actions.ts` e `settings.actions.ts` + preservação de `getAiSuggestionConfig` para rotas Torre) | `src/lib/actions/store.actions.ts`, `src/lib/actions/settings.actions.ts`, `src/app/dashboard/loja/[storeId]/layout.tsx` | `tests/tenant-features-and-indication.test.mjs` |
| `Indicado por` nos 6 caminhos (Expressa direta/Pix/carnê; Experimental Receituário/Catálogo/Avaliação), preservação histórica e relatórios | `supabase/migrations/20261207110000_sales_indicated_by_and_events.sql`, `src/components/vendas/IndicatedByField.tsx`, `src/app/dashboard/loja/[storeId]/atendimento/page.tsx`, `src/components/catalog/CatalogLensSaleActions.tsx`, `src/components/evaluation/EvaluationInterface.tsx`, `src/components/vendas/{PdvExpressInterface,VendaInterfaceExperimental,VendasListInterface}.tsx`, `src/lib/actions/{vendas,evaluation,reports}.actions.ts`, `src/components/relatorios/TabelaVendas.tsx` | `tests/tenant-features-and-indication.test.mjs`, `tests/express-sale-recovery.test.mjs` |
| Eventos de ciclo de vida, reabertura/refechamento/cancelamento/abandono e descarte provisório Pix + liquidação Pix Sicredi | `supabase/migrations/20261207110000_sales_indicated_by_and_events.sql`, `src/lib/actions/{vendas,venda-abandono,pix-sale,pix-installment}.actions.ts`, `src/lib/pix/sicredi-settlement.ts` | `tests/tenant-features-and-indication.test.mjs`, `tests/daily-closing-calculator-and-html.test.ts` |
| Recuperação Expressa (chave opaca escopada por conta+loja, reserva prévia, bloqueio compartilhado, `Encerrar tentativa` sem linha, descarte do corpo sem reuso, replay legado vs assinatura antiga bloqueada) | `supabase/migrations/20261207120000_express_sale_recovery_and_rpc_v2.sql`, `src/lib/express-attempt-storage.ts`, `src/lib/express-attempt-body.ts`, `src/lib/actions/express-attempt.actions.ts`, `src/components/vendas/PdvExpressInterface.tsx`, `src/components/modals/PaymentModal.tsx` | `tests/express-sale-recovery.test.mjs` |
| Cálculo `America/Sao_Paulo`, cobertura por métrica/fonte/intervalo, zero vs líquido zero vs parcial vs indisponível, Crédito em Loja vs caixa monetário, comparativos e Livro Caixa / gaveta | `src/lib/daily-closing/{types,dates,calculator}.ts`, `src/lib/actions/cashflow.actions.ts` | `tests/daily-closing-calculator-and-html.test.ts` |
| Prévia, confirmação com PIN, revisão otimista, vendas perdidas, HTML sem PDF e tela operacional | `supabase/migrations/20261207130000_daily_closing_tables_and_revisions.sql`, `src/lib/server/employee-authorization.ts`, `src/components/modals/EmployeeAuthModal.tsx`, `src/lib/daily-closing/html-renderer.ts`, `src/lib/actions/daily-closing.actions.ts`, `src/app/dashboard/loja/[storeId]/financeiro/fechamento-diario/page.tsx`, `src/components/financeiro/FechamentoDiarioInterface.tsx` | `tests/daily-closing-calculator-and-html.test.ts`, `tests/daily-closing-revisions-and-email.test.mjs` |
| Destinatário único sem fallback, criação idempotente, prova de encerramento irreversível e modo fail-closed sem supervisor real | `supabase/migrations/20261207140000_daily_closing_email_attempts.sql`, `src/lib/daily-closing/{email-validation,email-supervisor}.ts`, `src/lib/actions/daily-closing.actions.ts` | `tests/daily-closing-revisions-and-email.test.mjs` |

---

## 3. Testes Executados na Entrega e Resultados Reais

- `npx tsc --noEmit`: **0 erros** em `src/`, `tests/` e `scripts/` (o comando global `npm run typecheck` retorna exit code 1 apenas por arquivos pré-existentes fora do git em `tmp/nlf-center-fix/`).
- `npm run test:tenant-features-indication`: **3/3 passaram** (PGlite SQL + mocks VM de `store.actions.ts` / `settings.actions.ts`).
- `npm run test:express-sale-recovery`: **2/2 passaram** (PGlite SQL + `express-attempt-storage.ts`).
- `npm run test:daily-closing-calc`: **2/2 passaram** (`tsx --test` puro).
- `npm run test:daily-closing-email`: **1/1 passou** (PGlite SQL + `InMemoryEmailSupervisorSimulator` + servidor SMTP TCP local efêmero `node:net` em `127.0.0.1`).
- Regressões executadas com **100% de aprovação**:
  - `npm run test:sale-financial-boundary`
  - `npm run test:sale-closing`
  - `npm run test:sale-store-context`
  - `npm run test:express-financing`
  - `npm run test:payment-limit`
  - `npm run test:payment-removal`
  - `npm run test:payment-method`
  - `npm run test:sale-return`
  - `npm run test:wallet`
  - `node --test tests/express-payment-atomic.test.mjs`
  - `npm run test` (inclui `test:nfce-recipient`)
  - `npm run test:receipt-date`
- Observação sobre `npm run test:sicredi-pix-contracts`: o teste preexistente na `main` (`43b64c4`) falha na asserção `assert.match(salesActions, /valor_renegociado_saida/)` (já ausente em `main:src/lib/actions/vendas.actions.ts`, não introduzida por esta branch); os subtestes 1 e 3 passaram.

---

## 4. Limites e Pontos Dependentes de Homologação Real

1. **Dependência operacional bloqueadora — Supervisor real de jobs isolados:** não existe na infraestrutura autorizada do projeto um supervisor de execução isolada com criação idempotente por `creation_identity`, janela de deduplicação remota e prova autenticada de encerramento irreversível. O código mantém o envio real **estritamente indisponível/fail-closed** (`UnconfiguredDailyClosingSupervisor`), e os testes locais usaram apenas simulador (`InMemoryEmailSupervisorSimulator`) + SMTP TCP mock local. **O envio de e-mail não pode ser habilitado em produção sem integrar e homologar um supervisor real.**
2. **Concorrência real multi-conexão em PostgreSQL:** o Daemon do Docker não estava disponível nesta estação, e o PGlite é single-connection WASM. Em homologação PostgreSQL real com **duas ou mais conexões simultâneas**, validar contenção e ordenação transacional dos locks:
   - `lock_tenant_feature_scope` vs `trg_guard_vendas_indicated_by_on_insert`
   - `lock_express_sale_attempt` em corrida: primeira reserva vs `Encerrar tentativa` sem linha, criação confirmada antes de encerramento, resposta perdida e `create_paid_express_sale_v2` vs ativação simultânea de `indicated_by_enabled`
   - `save_daily_closing_recipient` e `save_daily_closing_revision` concorrentes
   - `reserve_daily_closing_email_attempt` vs `bind_daily_closing_email_job` vs `begin_daily_closing_email_transmission`
3. **Payload real Sicredi em homologação (`pix[].horario`):** confirmar no ambiente oficial de produção/homologação Sicredi se o campo de horário efetivo de liquidação está presente e preenchido consistentemente tanto para cobranças Pix de venda (`pix-sale.actions.ts`) quanto de parcela (`pix-installment.actions.ts`) antes de certificar cobertura completa da métrica `pix_settlement`.
4. **Certificação inicial de cobertura (`daily_closing_coverage_markers`):** nenhuma linha nasce marcada como ativa; só deve ser inserida por loja após aplicar as 5 migrations, publicar o app compatível e concluir os testes em homologação.
5. **Regras de versão (`AGENTS.md` / `README.md`):** conferir se `PENDING_RELEASE_VERSION` permanece `null` e `RELEASE_HISTORY` intacto em `src/lib/release-history.ts`, com apenas `PENDING_RELEASE_CHANGES` atualizado.

---

## 5. Roteiro de Revisão para o Auditor Independente

Inspecione criteriosamente e reporte qualquer achado por severidade (`Crítico`, `Alto`, `Médio`, `Baixo`):

1. **SQL, Permissões, RLS e Grants (migrations `100000` a `140000`):**
   - Verifique `RLS enable` + `revoke all from public, anon, authenticated` em todas as novas tabelas e funções `SECURITY DEFINER`, confirmando `set search_path = public` e ausência de escalação de privilégio.
   - Verifique se `create_paid_express_sale` legada (11 args) preserva apenas replay preexistente autorizado em `express_sale_requests` e bloqueia novas vendas quando `indicated_by_enabled = true`.
   - Verifique se `save_daily_closing_revision`, `save_daily_closing_recipient` e funções de `daily_closing_email_attempts` derivam autoria exclusivamente de `profiles` + `employees` validados e não aceitam injeção de tenant/store/employee de outra empresa ou loja.
2. **Concorrência e Idempotência:**
   - Revise `lock_tenant_feature_scope`, `lock_express_sale_attempt` e `close_express_sale_attempt` (cenários sem linha, com reserva ativa, com venda confirmada, com corpo descartado e com transição durante ativação da preferência).
   - Confirme no navegador (`express-attempt-storage.ts`, `PdvExpressInterface.tsx`, `PaymentModal.tsx`) se o armazenamento local guarda apenas `attemptKey` + `(storeId, userId, modality, createdAt)` sem PIN, token, CPF, itens ou valores.
3. **Acesso Web, Actions e Item 25:**
   - Revise `daily-closing.actions.ts`, `tenant-features.actions.ts`, `store.actions.ts`, `settings.actions.ts`, `cashflow.actions.ts` e `fechamento-diario/page.tsx`: sessão, papel (`admin` / `manager` / `store_operator`), `tenant_id`, `store_id`, vínculo de funcionário ativo e escopo exato da finalidade/contexto do PIN (`daily_closing_access`, `daily_closing_save`, `daily_closing_recipient`, `daily_closing_send`).
4. **Cálculos Financeiros, Cobertura, Livro Caixa e HTML:**
   - Audite `dates.ts`, `calculator.ts`, `daily-closing.actions.ts` e `html-renderer.ts` contra todos os exemplos do `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md`: fuso `America/Sao_Paulo`, mês completo vs parcial/bissexto, vendas abertas vs fechadas vs reabertas/refechadas, cartão parcelado à vista, carnê entrada + principal, juros em parcelas sem dupla contagem com `pagamentos`, Pagamentos Aplicados (com Crédito em Loja) vs Caixa Monetário (sem Crédito em Loja), Pix pendente de conciliação e Pix sem instante verificado excluído do total diário, `provisional_pix_discarded` fora de cancelamentos, distinção `zero_no_ops` vs `zero_net_ops` vs `partial_subtotal` vs `unavailable`, seleção manual do Livro Caixa + destaque amarelo + comparação exclusiva contra `closing_count_source = 'manual_count'`, escape HTML e ausência total de PDF.
5. **Envio e Segurança Fail-Closed:**
   - Verifique que `getConfiguredDailyClosingSupervisor()` permanece fail-closed em produção, não há cron em `vercel.json`, não há fallback para `contador_email`, `creation_identity` é persistida antes da chamada remota, SMTP exige vínculo prévio + transição atômica para `transmission_started`, timeout/lease/cancelamento não liberam reenvio após início, `uncertain` é preservado após prova irreversível autenticada e notificações tardias são limitadas à geração exata.
6. **Regressões e Controle de Versão:**
   - Confirme que `vendas.actions.ts`, `evaluation.actions.ts`, `pix-sale.actions.ts`, `pix-installment.actions.ts` e `reports.actions.ts` não quebraram contratos existentes e que `src/lib/release-history.ts` alterou somente `PENDING_RELEASE_CHANGES`.
   - Ao concluir sua auditoria (caso encontre correções a fazer), produza parecer estruturado e inclua um **novo prompt de reauditoria** específico para a rodada de correções.
