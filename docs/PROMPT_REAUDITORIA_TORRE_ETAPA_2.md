# Reauditoria independente da Etapa 2 do Portal da Torre

Audite as alterações locais da Neosmart em `C:\Users\Usuario\.codex\worktrees\torre-portal-etapa-2\torre-neosmart` e do backend em `C:\Users\Usuario\.codex\worktrees\torre-portal-etapa-1\gestao-otica-pro`. Compare também com a main atual da Neosmart. Leia README e AGENTS aplicáveis e o plano em `G:\projetos\torre-neosmart\docs\plano-portal-torre-e-integracao.md`. Preserve os arquivos existentes e use apenas dados fictícios em ambiente isolado. Nesta revisão, relate achados sem aplicar correções.

1. Execute o GET paginado e o ACK com duas Torres e conexões independentes. Inclua mais de 50 registros, HTTP 503 com confirmações parciais, cancelamento e edição concorrente, troca de credencial durante o GET/POST e resposta perdida após a gravação no servidor.
2. Verifique que o token do ACK mantém microssegundos, que somente o ACK da versão correta reivindica a fila e que um GET antigo ou um ACK atrasado não altera grau e observação confirmados. Aplique a nova migration em banco sintético que já recebeu a versão original. Confira o replay legado e conflitos de mapeamento com a v4 real.
3. Confirme que atendimentos sem relação com a fila continuam sincronizando, que eventos dependentes aguardam confirmação e que uma rejeição preserva o trabalho iniciado em modo local, sem publicar relatórios. Investigue em especial dados criados antes da correção, incluindo rascunhos já associados incorretamente e estado reaproveitado com novo dispositivo.
4. Valide no tablet a busca local durante falha do download, o estado de progresso, a observação no card e na sessão, falha de Safe Storage e números parciais da receita. Repita na versão integrada à main, com a touch desligada, incluindo reconexão do tablet e as rotas atuais do menu.
5. Informe o que passou no SQLite, PostgreSQL, HTTP e no equipamento ou simulador. Diferencie reprodução de risco inferido. Para cada falha, informe gravidade, consequência, evidência e passo mínimo de verificação. Conclua se a etapa pode ser integrada e homologada.

A pasta de código pode conter alterações ainda não commitadas. Inclua também arquivos novos não rastreados ao capturar o estado para a auditoria.

## Regressões da revisão anterior

- Reproduza uma confirmação pelo ACK original antes de executar a migration corretiva. Use a v4 real e teste evento de cliente com ID central nulo e com ID preenchido, ACK de revisão divergente e evento de sessão legado. Confira que a associação central e os dados do cliente permanecem iguais, que o trabalho local fica disponível para revisão e que um ACK novo e comprovado ainda funciona.
- Atrase o download enquanto outro atendimento é aberto e verifique seleção, estado persistido e retorno após reconexão. Simule também requisição sem resposta para confirmar o encerramento do download e a liberação de nova tentativa.
- Faça três ciclos com 51 ACKs, mantendo o primeiro lote em falha. Confirme a tentativa do item 51 e a continuidade da outbox comum. Em um conflito de mapeamento, confirme que o próximo download usa outro UUID e o antigo não volta a atualizar cliente.
- Simule uma receita protegida por outro perfil do Windows e verifique o restante da lista. Na Avaliação e Espessura, teste receita parcial original, rascunho antigo com zeros implícitos e zeros escolhidos explicitamente. Complete os campos, reabra a sessão e confirme o cálculo no fluxo normal.

A próxima revisão precisa separar as correções confirmadas localmente dos testes de concorrência em duas conexões PostgreSQL, Auth/PostgREST de homologação e Android físico com a touch desligada.

## Regressões da terceira auditoria

- Abra com o código corrigido um SQLite criado antes da correção, com ACK confirmado e recibo de sincronização. Confirme que a sessão fica acessível localmente, entra na fila de verificação e não publica enquanto o vínculo estiver sem prova. Teste a resposta de backend antigo, com ACK confirmado sem prova, e os retornos da RPC atual para uma reivindicação válida e uma legada.
- Tente preparar, enviar imagem e finalizar um relatório legado com os endpoints reais em ambiente isolado. Inclua um relatório preparado antes da atualização, falha na consulta ao vínculo, alteração de Torre e divergência de cliente. Faça o fluxo completo de publicação com um atendimento da Torre, um novo atendimento confirmado na fila e um relatório legado que deve ser recusado.
- Use a v4 real para testar duas sessões do mesmo cliente e da mesma Torre, uma com vínculo legado e outra com UUID local novo. Verifique que o UUID legado não passa em outro ACK nem altera o cadastro, que o vínculo novo aceita atualização com o ID central correto e que ID nulo ou divergente é recusado.
- No tablet, compare cilindro e eixo em branco com zeros explícitos no card da Avaliação e nos seletores. Abrir e fechar o seletor de um campo vazio deve preservar o campo. Repita a jornada na Espessura após preencher os campos.

## Regressões da quarta auditoria

- Prepare um relatório para A e troque o titular para B pela sincronização real. Repita para atendimento comum e da fila. Confirme que upload e finalização recusam a preparação antiga, que o Storage não recebe a imagem quando a troca já ocorreu e que o link fora do vínculo vigente fica indisponível. Dispute a atualização do titular com a publicação usando duas conexões independentes e teste a gravação que já passou pela validação HTTP. Confirme a publicação normal com o titular vigente.
- Reabra SQLite do código original com UUID legado incorreto. Confira a busca, a seleção por UUID previamente retornado, a fila de uma sessão comum já vinculada, uma avaliação e uma revisão antiga após trocar para um vínculo válido. A sessão original deve continuar acessível localmente. Use a v4 real para confirmar que sessão e avaliação não propagam o UUID legado, enquanto um vínculo válido avança.
- Registre Auth e PostgREST de homologação separadamente dos adaptadores simulados. Use uma pilha local ou ambiente isolado já disponível.

## Regressões da quinta auditoria

- Confirme o preparo, upload e publicação para o titular vigente após transferir um pré-atendimento com reivindicação comprovada. Repita com vínculo legado sem prova e relatório antigo.
- Interrompa o envio durante a troca de titular, após a revalidação, durante a remoção e em reinício do servidor. Simule falhas de Storage e uploads concorrentes do mesmo asset. Avalie se imagens obsoletas ficam no bucket e se a remoção pode afetar outro envio. A revalidação após upload é uma mitigação e ainda não garante atomicidade entre Storage e PostgreSQL.

## Regressões da sexta auditoria

- Pause a remoção de um envio recusado, conclua outro envio do mesmo asset e libere a remoção antiga. Confirme que a exclusão alcança só a chave da primeira tentativa e que o relatório finalizado serve a imagem confirmada. Inclua dois envios válidos concorrentes e perda de resposta após o commit da confirmação.
- Simule troca de titular antes de confirmar o upload e interrupção após a gravação no Storage. Confira o vencimento da tentativa, o objeto escrito com atraso e a retomada da rotina de limpeza após falha no Storage. A rotina deve preservar todas as imagens referenciadas por relatórios.
- Tente finalizar uma preparação antiga com imagem marcada como enviada e objeto ausente. Confirme que a gravação da publicação retorna conflito. Rode os casos de confirmação, expiração e troca de titular com duas conexões PostgreSQL independentes e com Auth, PostgREST e Storage de homologação.
