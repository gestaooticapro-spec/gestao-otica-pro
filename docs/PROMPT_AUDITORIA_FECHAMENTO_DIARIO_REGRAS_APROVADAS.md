# Auditoria independente — regras aprovadas do Fechamento Diário

Você é um auditor técnico independente. Faça revisão somente leitura da prontidão dos documentos para implementação. Confirme afirmações no checkout atual; não trate a especificação como prova de recurso implementado.

## Fontes obrigatórias

Leia integralmente `README.md`, `AGENTS.md`, `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md` e `docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md`. Examine os fluxos de venda Expressa e Experimental, relatórios financeiros, Livro Caixa, identificação por PIN, configurações, SMTP, migrations e históricos. Quando necessário, consulte `G:\projetos\otica-gestao`, especialmente o fechamento e suas actions: a referência demonstra comportamento, não prova segurança ou equivalência de tabelas e regras financeiras.

## Decisões aprovadas a conferir

1. Contar abertura, fechamento, reabertura e refechamento na data de cada evento. A reabertura subtrai o valor e a composição do fechamento anterior e o refechamento soma os valores novos. Abertura não integra o valor vendido. Confira também a Expressa direta, que registra criação e fechamento juntos.
2. Separar vendas, pagamentos aplicados e caixa monetário. Cada recebimento segue sua própria data, inclusive cartão anterior ao fechamento da Experimental e pagamentos mistos. Cartão parcelado é à vista e o repasse da operadora fica fora do caixa. Crédito em Loja entra nos pagamentos aplicados e fica fora do caixa monetário. Entrada e carnê são componentes de uma única venda. Identificar parciais e juros, deduplicar baixas e conferir a evidência de data do Pix. Exibir cancelamento, devolução e estorno na data do evento, preservando os registros originais comprovados. Descarte de Pix provisório é evento separado.
3. Comparar mês completo com mês anterior completo. Em período parcial sem dia equivalente no mês ou ano comparado, usar o último dia disponível e exibir ambos os intervalos. Conferir São Paulo e ano bissexto. Cobertura por métrica e intervalo pode ser completa, parcial ou indisponível. Subtotal parcial tem aviso e a diferença do comparativo exige cobertura completa dos dois lados. Percentual também exige referência positiva.
4. Campos manuais são opcionais e compra perdida exige descrição. Confrontar retiradas, gastos e depósitos somente com movimentos compatíveis vinculados explicitamente, sem reutilizá-los. Comparar gaveta apenas com contagem final comprovada. A diferença amarela não bloqueia salvar. Em branco, zero e sem comparação têm significados distintos. Revisões salvas preservam a evidência usada.
5. Qualquer gerente de loja da própria empresa pode ativar/desativar opções para o tenant inteiro; operador não administra recursos empresariais. O funcionário acessa a tela da própria loja com seu PIN; registrar seu nome nas alterações. Funcionários autorizados podem criar e alterar quantas vezes necessário, sem aprovação adicional de gerente, preservando o isolamento.
6. Um único e-mail é cadastrado na UI do relatório por loja. Para outro destinatário, alterar o endereço depois do primeiro envio e iniciar outro envio manual. Não selecionar automaticamente e-mail do gerente nem usar o do contador. Verificar validação, autoria e leitores/escritores de configurações já existentes.
7. Distinguir consulta a fechamento salvo de preparação retroativa. Preservar os dados da revisão salva, mostrar diferenças dos dados atuais e criar nova revisão mediante salvamento explícito. Renderizar no servidor a revisão confirmada em HTML no corpo do e-mail. A retenção de uma cópia exata do HTML fica fora do escopo inicial.
8. O envio e o reenvio são manuais. Conferir autoria por PIN, idempotência, reserva durável por loja e data, concorrência, expiração, resultado incerto e destinatário fixado na tentativa. Outro funcionário autorizado pode decidir reenviar com seu PIN. Aceite SMTP e leitura são fatos distintos.
9. “Indicado por” pode funcionar sozinho. Ativar o fechamento liga a indicação e a mantém obrigatória enquanto o fechamento estiver ativo. Desligar o fechamento mantém a indicação. Venda já aberta na ativação segue como “sem indicação”, com origem histórica preservada. Tentativa confirmada recupera a venda original. Nova gravação obedece à preferência vigente na transação.
10. O operador acessa Central de Operações → Loja Vazia → coluna esquerda → Financeiro → abaixo de Caixa, sem depender da Central de Relatórios. Não confundir o novo relatório com Saúde da Loja ou fechamento fiscal mensal.

## Pontos técnicos e lacunas

- Inventarie Expressa direta/RPC, Pix Sicredi e carnê; Receituário e catálogo via `createNewVenda`; Avaliação e demais escritores identificados. Trace interface → action → gravação; diferencie importações históricas, atualizações e scripts de diagnóstico.
- Confira assinatura e grants locais da RPC Expressa, idempotência, corpo, overloads, replay anterior, clientes antigos e mudança de configuração durante uma tentativa. Não recomende uma assinatura antiga capaz de criar sem a regra. Diferencie evidência local de estado efetivo do banco remoto.
- Para cada métrica, apresente fonte, data, estados, fórmula, identidade para deduplicação, tratamento de alterações posteriores e limites de cobertura. Valide a possibilidade de registrar eventos junto às transições e de preservar a referência original em reaberturas sucessivas. Confira explicitamente os exemplos do plano, inclusive cartão antes do fechamento, Pix sem baixa, venda com carnê, subtotal parcial, comparação com base zero e mudanças após salvar.
- Confira sessão, tenant, loja, PIN e funcionário em cada operação, inclusive chamadas diretas e `service_role`. Avalie RLS/grants, destinatário e concorrência. Um botão oculto não é controle de acesso.
- Identifique contradições entre UX e plano, lacunas de implementação e evidência que depende de homologação. Use os dois documentos atuais como fonte das regras e os pareceres anteriores como contexto. Aponte perguntas de produto apenas quando as regras atuais deixarem uma escolha necessária em aberto.

## Entrega

Na revisão atual, dê prioridade ao vínculo imutável entre reabertura e fechamento revertido, à cobertura de todos os escritores, à prova da liquidação do Pix de venda e de parcela e à deduplicação do estorno da carteira. Confira recuperação da Expressa com corpo legado e autorização de consulta, criação atômica por tentativa e ativação da indicação durante uma criação. Teste a coerência do plano com fevereiro completo de 28 e 29 dias, contagem de gaveta com origem explícita, prévia confirmada antes de salvar e transmissão SMTP sem sobreposição entre executor atrasado e reenvio manual. Diferencie lacuna documental de comprovação que depende de homologação.

Forneça: (1) veredito de prontidão; (2) achados por gravidade com arquivos e linhas; (3) matriz de atendimento das dez decisões; (4) inventário dos caminhos de venda; (5) matriz de métricas comprovadas e pendentes, com exemplos; (6) alterações exatas recomendadas nos documentos; (7) perguntas indispensáveis restantes, sem repetir decisões aprovadas; e (8) limites da revisão.

## Restrições

Auditoria somente leitura. Não altere arquivos, código, migrations, dados ou versões; não consulte dados de produção, não envie mensagens e não faça deploy. Não execute nem crie testes sem autorização explícita posterior. Preserve alterações locais. Não trate código ou migration local como prova de implantação.
