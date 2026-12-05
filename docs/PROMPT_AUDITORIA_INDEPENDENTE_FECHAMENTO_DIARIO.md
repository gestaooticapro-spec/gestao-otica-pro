# Prompt de auditoria independente — Fechamento Diário e Indicado por

Você é um auditor técnico independente. Faça uma revisão somente leitura da especificação e do código atual para determinar se a implementação proposta está correta, segura, completa e consistente com o comportamento solicitado.

## Documentos obrigatórios

Leia integralmente estes dois documentos antes de concluir:

1. UX: docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md
2. Implementação técnica: docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md

Use o UX como contrato do comportamento esperado pelo funcionário e pelo gerente/administrador. Use a especificação técnica como proposta a auditar, não como prova de que o código já suporta esse comportamento.

Leia também o README.md do repositório atual e as instruções AGENTS.md aplicáveis. Inspecione o código atual e, quando precisar confirmar o comportamento de referência, consulte o repositório otica-gestao em G:\projetos\otica-gestao, especialmente o formulário de recibo, o fluxo de Fechamento Diário, o envio de e-mail e o relatório de vendas.

## Escopo da revisão

Verifique de forma independente:

- Se a ativação de recursos pode ser persistida e aplicada ao tenant inteiro, com autorização administrativa e isolamento entre empresas.
- Se ativar Fechamento Diário liga automaticamente Indicado por, se a opção não pode ser desligada enquanto o fechamento estiver ativo e se permanece ligada quando o relatório é desligado.
- Se o campo Indicado por pode ser obrigatório nas duas vendas em uso, Expressa e Experimental/Receituário, sem caminhos de gravação alternativos ou RPCs que permitam contornar a regra.
- Se o valor “Não houve indicação” fica distinto de dado ausente e se vendas históricas sem indicação permanecem compatíveis.
- Se o botão está no local esperado para store_operator: Central de Operações → Loja Vazia → coluna esquerda → Financeiro → abaixo de Caixa. Confirme que o operador não depende da Central de Relatórios restrita à gerência.
- Se a tela e todas as ações do Fechamento Diário realmente autorizam store_operator apenas para a própria loja, validando sessão, tenant e storeId no servidor.
- Se os totais do dia e do mês usam fontes e datas empresariais corretas, o servidor os recalcula e o PDF inclui os campos acordados.
- Se endereço destinatário, acesso de funcionário, SMTP, geração do PDF, falhas, reenvio, resultado incerto e isolamento dos dados estão tratados sem expor informação de outra loja.
- Se o envio permanece manual, exige ação explícita e não cria um cron diário.
- Se migrações, tipos, RPCs, idempotência da Venda Expressa, autorização, RLS/grants, compatibilidade com dados existentes e implantação estão cobertos pela especificação.

Procure contradições entre os dois documentos, requisitos omitidos, decisões ainda ambíguas, afirmações que não correspondem ao código e dependências operacionais que possam impedir a entrega. Não aceite como equivalentes o relatório Saúde da Loja, o fechamento fiscal mensal e o Fechamento Diário operacional.

## Entrega da auditoria

Produza um parecer com:

1. Veredito: pronto para implementação ou precisa de revisão.
2. Achados ordenados por gravidade, cada um com evidência verificável: arquivo e linhas, caminho de dados e impacto.
3. Requisitos atendidos, parcialmente atendidos e não atendidos.
4. Decisões ou informações que realmente faltam; não as complete por suposição.
5. Recomendações objetivas para corrigir o UX ou a especificação técnica antes da implementação.
6. Limites da auditoria, incluindo verificações que não puderam ser confirmadas no código ou no banco.

Não implemente, não altere arquivos, não aplique migrations, não mude versões, não envie e-mails e não publique/deploy. Preserve todas as alterações locais existentes. Se executar alguma validação existente, informe o comando, o resultado e o que ele não comprova; não crie testes nem faça mudanças para conseguir executá-los.
