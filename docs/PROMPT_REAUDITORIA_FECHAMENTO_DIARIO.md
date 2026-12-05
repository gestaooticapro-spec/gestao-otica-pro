# Prompt de reauditoria independente — Fechamento Diário e Indicado por

Você é um auditor técnico independente. Reavalie a prontidão da especificação para implementação. Não aceite automaticamente nem a especificação original nem o parecer anterior: confirme cada afirmação no código e nos documentos atuais.

## Fontes que devem ser lidas

Leia integralmente:

1. README.md do repositório G:\projetos\gestao-otica-pro.
2. AGENTS.md aplicável no repositório atual.
3. docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md.
4. docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md.
5. O parecer anterior fornecido pelo usuário em C:\Users\Usuario\.codex\attachments\768fdc8a-8517-466c-9742-dfcc109dc83e\Texto colado.txt, se o anexo estiver acessível. Se não estiver, use os oito tópicos resumidos em “Achados a revalidar” abaixo.

Quando necessário, leia a implementação de referência em G:\projetos\otica-gestao. Trate-a como evidência de como o sistema antigo funciona; não presuma que suas tabelas, conceitos financeiros, permissões ou envio possam ser copiados diretamente para o MB Optical.

## Achados a revalidar

Para cada tópico, classifique como confirmado, parcialmente confirmado, não confirmado ou incorreto. Cite evidência do checkout atual, com caminho e linhas, e explique o impacto real.

1. **Cobertura do campo de indicação:** verificar todos os caminhos ativos de criação de vendas, incluindo confirmação direta da Expressa e sua RPC; Expressa por Pix Sicredi pendente; Expressa por carnê; createNewVenda e seus chamadores no Atendimento/Receituário e no Catálogo; criação de venda vinculada à Avaliação; e quaisquer outros caminhos encontrados. Diferencie criação de venda de leitura, atualização, cancelamento e importação histórica. Para cada caminho, trace UI, action/RPC e gravação.
2. **Cálculos e datas:** para cada total proposto no fechamento, identificar tabelas, campos, estados, data de negócio, fuso, filtros e fórmula atualmente usada. Confrontar created_at, data_fechamento e data_pagamento, vendas mistas, entrada/carnê, recebimentos posteriores, devoluções, cancelamentos, estornos e fechamento mensal. Não invente regra financeira ausente: marque como bloqueadora e formule a pergunta exata que o responsável do produto precisa responder.
3. **Destinatário e configurações:** verificar leitores e escritores de stores.settings, incluindo getStoreProfile e updateStoreSettings, permissões, acesso com service role e atualizações concorrentes do JSON. Avaliar se um campo dedicado para o destinatário é necessário. Confirmar como store_operator pode alterar apenas o endereço da própria loja, com validação e autoria, sem permitir alteração de outros recursos ou acesso entre tenants.
4. **RPC Expressa e idempotência:** conferir assinatura, grants, overloads, tabela express_sale_requests e corpo usado para deduplicar tentativas. Definir se a migration proposta mantém ou remove assinaturas antigas, como trata replay de tentativas criadas antes da mudança, clientes antigos, uma ativação/desativação durante uma tentativa e a inclusão do indicador na identidade do pedido. Não recomendar uma sobrecarga que deixe um caminho antigo apto a contornar a regra.
5. **Envio e falhas de e-mail:** conferir a ordem real entre salvar, chamar SMTP e registrar sucesso. Avaliar concorrência, tentativas interrompidas, aceitação SMTP sem confirmação, reenvio, prevenção de duplicidade e qual pessoa pode reconciliar um resultado incerto. Verificar se a mensagem de UX distingue falha confirmada de resultado desconhecido.
6. **Versão do fechamento:** determinar se os campos revisados, a data, o destinatário e o PDF enviado ficam associados a uma revisão imutável. Avaliar edição concorrente, reenvio e como reproduzir ou comprovar o conteúdo exato que foi enviado.
7. **Estado de indicação:** verificar se “nome”, “Não houve indicação” e histórico “Não informado” têm representação sem colisão. Avaliar normalização, limite de texto, vendas antigas/em aberto e mudanças da configuração durante uma venda. Não reescrever nem bloquear retroativamente registros antigos sem regra aprovada.
8. **Autorização e isolamento:** conferir a matriz para gerente/administrador que altera opções da empresa e store_operator que prepara, consulta, envia e altera destinatário do fechamento da própria loja. Inspecionar rotas, server actions, RPCs, RLS e grants; esconder um botão não conta como controle de acesso. Confirmar que o relatório Saúde da Loja e o fechamento fiscal não foram confundidos com este relatório operacional.

## Requisitos funcionais que não devem ser alterados por inferência

- As duas opções são configuradas por empresa/tenant e se aplicam a todas as lojas desse tenant.
- “Indicado por” pode funcionar sozinho. Ativar Fechamento Diário ativa “Indicado por”; não se pode desligá-lo enquanto o fechamento estiver ativo. Desligar o fechamento mantém “Indicado por” ligado.
- Quando “Indicado por” estiver ativo, novas vendas nos fluxos abrangidos exigem um nome ou a opção explícita “Não houve indicação”.
- O funcionário store_operator acessa pelo menu Central de Operações → Loja Vazia → coluna esquerda → Financeiro → abaixo de Caixa. O acesso não depende da Central de Relatórios da gerência.
- O funcionário seleciona destinatário, revisa o fechamento e aciona manualmente o envio de PDF por e-mail. Não criar agendamento diário.

Se algum desses requisitos entrar em conflito com a autorização real, uma regra financeira existente ou uma limitação técnica, reporte o conflito e peça a decisão necessária. Não substitua o requisito silenciosamente.

## Resultado esperado

Entregue:

1. Um veredito claro: pronto para implementação ou precisa de revisão.
2. Uma tabela para os oito achados, com classificação, evidência e se a correção depende de mudança documental, mudança no código ou decisão de produto.
3. Um inventário completo dos caminhos de criação de venda e onde cada um aplicaria a regra.
4. Uma matriz de métricas do fechamento. Para cada métrica, indique fórmula comprovada, fórmula apenas presumida ou decisão de negócio pendente. Não complete as pendentes por conta própria.
5. Uma lista priorizada das mudanças exatas nos dois documentos, inclusive mensagens de UX para falha confirmada e resultado de envio incerto.
6. As perguntas objetivas que o usuário precisa responder antes de tornar a especificação implementável.
7. Limites da auditoria: código, banco, grants, migrations, testes ou comportamento visual que não tenham sido verificados.

Toda conclusão deve incluir evidência reproduzível, com arquivo e linhas ou consulta/comando de leitura. Separe fatos do repositório, inferências e decisões de produto.

## Restrições

- Auditoria somente leitura. Não altere código, migrations, os dois documentos fonte ou configurações de release.
- Não aplique SQL, não consulte nem modifique dados de produção, não envie e-mails e não publique/deploy.
- Preserve todas as alterações locais existentes.
- Não crie nem execute testes nesta auditoria, salvo autorização explícita posterior do usuário. Não apresente typecheck ou testes não executados como validação.
- Não altere número ou estado de versão. A regra de autorização literal “mude a versao” continua valendo.
