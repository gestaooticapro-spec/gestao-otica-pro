# Alterações pendentes: comissão, laboratório e parcelas

Solicitações registradas em 08/12/2026 para análise e implementação **uma a uma**. Nenhuma das alterações abaixo foi implementada ou validada por este documento. Os problemas relatados precisam ser reproduzidos antes da correção.

## 1. Comissão no recebimento de parcelas

**Solicitação:** criar, no cadastro de colaboradores, uma opção individual de comissão paga conforme o recebimento das parcelas de vendas na carteira. Quando aplicável, a parte financiada não deve entrar antecipadamente na comissão do vendedor nem no total de vendas usado para a comissão global dos gerentes; a comissão deve entrar conforme as parcelas forem recebidas.

**Para a implementação:**

- Analisar a configuração atual de comissões individuais e globais e oferecer a opção no cadastro do colaborador, respeitando a configuração por loja e as permissões.
- Verificar os dois fluxos de venda em uso, Expressa e Experimental, inclusive pagamentos diretos e carnês. Evitar comissão em duplicidade entre venda e recebimento de parcela.
- Considerar recebimentos parciais, antecipação de parcelas, estornos, renegociações e repetição de operações; preservar rastreabilidade e revisar comissões já pagas antes de qualquer ajuste.
- Validar relatórios e pagamento de comissão de vendedores e gerentes, incluindo isolamento por loja e tenant.

**Implementado localmente.** A opção “Comissão da carteira no recebimento da parcela” fica no cadastro de cada colaborador e começa desligada. Ao criar uma venda, a loja registra os colaboradores que optaram pelo recebimento e seus percentuais de carteira. A entrada compõe a comissão usual. Para esses colaboradores, cada baixa gera comissão sobre o principal recebido, na data do recebimento. A taxa global de lucro usa a margem proporcional à parcela. A baixa estornada retira a comissão pendente e sinaliza para acerto manual a que já foi paga. A publicação depende da migração `20261208170000_wallet_receipt_commissions.sql`.

## 2. Movimentação do envelope no laboratório e entrega

**Problema relatado:** quando um envelope segue para o laboratório para montagem, o kanban não acompanha a nova lógica; o sistema não reconhece corretamente a passagem entre as etapas e o cartão deixa de aparecer na interface de entrega para baixa.

**Para a correção:**

- Reproduzir o fluxo completo de movimentação entre as etapas e identificar quais estados, vínculos e telas devem ser atualizados.
- Garantir que o cartão apareça na etapa correta e, quando apto à entrega, também na interface de entrega, sem perda ou duplicação.
- Conferir persistência após atualização da página, isolamento por loja e o comportamento da liberação do envelope NFC na confirmação de entrega já descrito no README.
- Validar a movimentação e a baixa de ponta a ponta, inclusive falhas e repetição da operação.

**Implementado localmente em 08/12/2026.** A chegada das lentes ao laboratório inicia a etapa de montagem externa. Quando a montagem termina, o cartão passa para Aguardando retorno. A confirmação do recebimento na loja libera a OS para baixa na tela de Entrega. A conferência no navegador com um envelope físico continua pendente.

## 3. Multa e juros de mora automáticos em parcelas atrasadas

**Solicitação:** adicionar às configurações da loja percentuais de multa por atraso e juros de mora; calcular automaticamente os encargos das parcelas vencidas e permitir que o lojista conceda desconto.

**Para a implementação:**

- Disponibilizar e validar os percentuais por loja. Apresentar separadamente principal, multa, juros, desconto e total efetivamente recebido.
- Aplicar o cálculo ao recebimento das parcelas atrasadas, preservando a distinção entre encargos e amortização do principal. O sistema atualmente permite informar juros/multa manualmente no recebimento; revisar esse fluxo para evitar cobrança em duplicidade.
- Prever descontos autorizados e auditáveis, pagamentos parciais, antecipação, renegociação, estorno, arredondamento e cálculo nas datas corretas. Revisar recibos, relatórios e integrações de cobrança pertinentes.
- Conferir as regras para os dois fluxos de venda e manter isolamento entre lojas e tenants.

**Implementado localmente.** Cada loja pode configurar multa única de 0% a 2% e juros simples de 0% a 1% ao mês. O carnê novo guarda as taxas vigentes na emissão e informa os encargos no documento de assinatura. Os juros incidem sobre o saldo vencido, por dia de atraso, considerando mês de 30 dias. No recebimento, a loja pode descontar parte ou a totalidade dos encargos. Por exemplo, para uma parcela de R$ 300,00 vencida há 15 dias, com multa de 2% e juros de 1% ao mês, os encargos somam R$ 7,50. Com desconto de R$ 2,50, o total para quitação é R$ 305,00. A publicação depende da migração de banco do item 3.

## 4. Fechar a aba de impressão do recibo de parcela

**Solicitação:** ao imprimir ou cancelar a prévia de um recibo de parcela, fechar a aba de impressão do Chrome e retornar ao programa.

**Para a correção:**

- Identificar todos os pontos de abertura e reimpressão do recibo de parcela e reproduzir o comportamento no Chrome.
- Fechar a aba de impressão quando o diálogo terminar, tanto após imprimir quanto após cancelar, e preservar a tela original do programa.
- Validar o comportamento com bloqueio de pop-up e nas condições suportadas pelo navegador. O fechamento da prévia não comprova que o recibo foi impresso fisicamente, conforme a auditoria existente.

## Referências e acompanhamento

- [README do projeto](../README.md): regras financeiras, fluxos de venda, laboratório e versionamento.
- [Pendências de auditoria](AUDITORIA_PENDENCIAS.md): revisar os achados existentes antes de alterar rotinas financeiras ou impressão.
- Ao iniciar cada item, detalhar decisões pendentes, escopo e validação; preservar dados existentes e registrar o resultado da implementação separadamente.
