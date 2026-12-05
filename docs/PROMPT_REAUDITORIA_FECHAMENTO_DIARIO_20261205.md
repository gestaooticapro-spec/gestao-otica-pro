# Reauditoria independente — últimas correções do Fechamento Diário

Você é um auditor técnico independente. Verifique se as correções mais recentes das especificações resolveram os achados anteriores, se criaram riscos ou contradições e se o conjunto está pronto para implementação. Não presuma que a funcionalidade, as migrations ou a infraestrutura proposta já existam.

## Fontes obrigatórias

Leia integralmente `README.md`, `AGENTS.md`, `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md` e `docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md`. Leia também, se estiver acessível, o parecer anterior em `C:\Users\Usuario\.codex\attachments\7e6f8f0e-0b00-40cd-ad4a-bf1a2e549b77\Texto colado.txt`. Caso não esteja acessível, use os três achados resumidos abaixo, mas verifique-os independentemente no código e nos documentos.

Consulte `docs/AUDITORIA_PENDENCIAS.md` e os trechos relevantes do checkout atual: Expressa direta, Pix Sicredi, carnê e Experimental; gravação de eventos e pagamentos; autenticação por PIN; fechamento fiscal e configuração SMTP; e migrations locais. Quando necessário, consulte `G:\projetos\otica-gestao` como referência operacional, sem presumir equivalência de dados, segurança ou implantação.

## Três achados a revalidar

1. **Encerramento verificável do executor SMTP.** O plano agora propõe um job isolado por tentativa e um supervisor externo. Avalie a sequência de reserva, criação e identificação do job, início e término da transmissão, cancelamento, prova de encerramento e liberação de novo envio. Considere quedas antes e depois do início, resposta perdida após aceitação SMTP, callback atrasado, retries do provedor, execução suspensa, supervisor indisponível, troca de destinatário e dois funcionários concorrentes. Confirme que nenhuma execução anterior pode transmitir após liberação, e que término do executor não é prova de entrega ou não entrega. Identifique dependências de infraestrutura, credenciais, custo ou operação que não estejam comprovadas no repositório; não afirme que o supervisor já existe nem que as garantias de um provedor específico estão disponíveis sem evidência. Se a prova faltar, verifique se o reenvio permanece bloqueado de forma compreensível e sem envio automático.
2. **Recuperação de vendas quando a chave se perde.** Confira o contrato proposto para Expressa direta, Pix e carnê: reserva e corpo versionado no servidor, chave opaca persistida no navegador, validação de conta/empresa/loja, dados sensíveis, retenção, replay e atomicidade. Analise fechamento do modal, recarga, perda de resposta, alteração de conta ou loja, limpeza de armazenamento, outro dispositivo, chave antiga indisponível e venda ambígua na Busca. Distingua consulta de criação, cobrança Pix de venda e formalização do carnê de sua criação. Não trate coincidência de valor ou cliente como prova de identidade e não prometa recuperação automática de tentativas antigas sem chave.
3. **Zero financeiro e cobertura.** Verifique todas as ocorrências nos dois documentos, critérios de aceite, revisão salva e HTML. Com cobertura completa, +R$ 1.000 de fechamento e −R$ 1.000 de reabertura devem produzir saldo líquido R$ 0 com movimentos, distinto de zero por ausência comprovada de operações. Dados sem cobertura suficiente devem ser parciais ou indisponíveis conforme a regra vigente. Verifique se algum trecho ainda exige ausência de operações para qualquer zero e se o mesmo tratamento vale para comparação mensal e anual.

## Regressões e escopo geral

- Confirme que as decisões vigentes continuam consistentes nos dois documentos: eventos de vendas e suas datas; recebimentos de vendas e parcelas separados, juros destacados e cartão parcelado como venda à vista; crédito em loja separado do caixa monetário; cancelamento, devolução e estorno identificados; comparativos mensais e anuais; dados manuais independentes do Livro Caixa e revisão salva.
- Verifique as regras de indicação nos caminhos de Expressa direta, Pix e carnê, Receituário, catálogo e Avaliação; a transição idempotente; ativação por empresa; e o tratamento de vendas abertas antes da ativação. Distingua os fatos do código atual das exigências para a futura implementação.
- Preserve a regra operacional: qualquer gerente de loja pode alterar as opções da própria empresa; funcionário autorizado acessa a própria loja com PIN e autoria registrada; um único destinatário por loja é cadastrado na tela; envio e reenvio são manuais e não dependem de autorização adicional de gerente.
- O envio é HTML no corpo do e-mail. PDF foi descartado. Não recomende criar PDF, anexo nem agendamento diário; não altere outras decisões de produto por inferência.
- Examine se os contratos de segurança, privacidade, concorrência, fuso, retenção e implantação são executáveis. Separe lacunas técnicas solucionáveis de decisões de produto realmente indispensáveis e não repita perguntas já respondidas.

## Parecer solicitado

Entregue: (1) veredito claro de prontidão para implementação integral; (2) classificação de cada um dos três achados como resolvido, parcial ou não resolvido, com arquivo e linhas; (3) novos achados por gravidade, caminho de dados e impacto; (4) dependências que precisam ser comprovadas em homologação; (5) correções documentais objetivas e eventuais decisões de produto indispensáveis; e (6) limites da auditoria.

## Restrições

Auditoria somente leitura: não altere documentos, código, migrations, dados, versões ou configurações; não consulte dados de produção, envie e-mails ou publique/deploy. Não crie nem execute testes sem autorização explícita posterior. Preserve as alterações locais. A presença de especificação ou migration local não prova implementação nem publicação.
