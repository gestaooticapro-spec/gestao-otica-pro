# UX — Fechamento Diário e Indicado por

## Configurações da empresa

**Local:** Área Administrativa → Configurações → Recursos → Recursos da empresa

**Texto de apoio:** Estas opções valem para todas as lojas da empresa.

**Quem pode alterar:** qualquer gerente de loja da própria empresa ou administrador autorizado. O funcionário com perfil store_operator não altera as opções da empresa.

### Usar o campo “Indicado por” nas vendas

Permite registrar quem indicou o cliente. Quando ativo, o campo aparece na Venda Expressa e no Receituário e precisa ser preenchido para salvar a venda.

### Enviar Fechamento Diário por e-mail

Permite preencher e enviar o fechamento diário de cada loja por e-mail. Ao ativar esta opção, “Indicado por” também será ativado e não poderá ser desligado enquanto o fechamento diário estiver ativo.

Se o fechamento diário for desativado depois, “Indicado por” continuará ativo e poderá ser desligado separadamente.

## Campo nas telas de venda

O campo aparece quando “Indicado por” está ativo.

- **Venda Expressa:** na coluna Mesa de Operação, abaixo de Vendedor Responsável e antes de Adicionar Produto.
- **Receituário:** na tela de seleção do cliente e do vendedor, abaixo do vendedor e acima do botão Iniciar Venda.
- **Outras entradas da Experimental:** catálogo de lentes e avaliação devem permitir informar a indicação antes de criar a venda. Na Expressa, a regra também cobre Pix Sicredi e carnê.

**Rótulo:** Quem indicou? *

**Placeholder:** Digite o nome de quem indicou

**Alternativa:** Não houve indicação

**Validação:** Informe quem indicou ou marque “Não houve indicação” para salvar a venda.

Enquanto o recurso estiver ativo, o campo é obrigatório na criação de uma nova venda. Uma venda já aberta antes da ativação pode ser salva e concluída com a indicação histórica ausente.

Vendas sem o campo preenchido aparecem como **“Não indicado” no relatório**, inclusive as anteriores à funcionalidade. Isso não autoriza preenchimento retroativo. A ausência histórica deve ser distinguível da opção explícita “Não houve indicação”.

As vendas já abertas quando a opção for ativada devem ser tratadas como **“sem indicação”** para permitir sua continuidade. Essa regra vale para vendas já criadas e abertas, sem preencher indiscriminadamente as vendas antigas concluídas. A representação persistida deve preservar a distinção entre a ausência histórica e a escolha explícita do funcionário.

## Acesso do funcionário ao fechamento

**Local:** Central de Operações → Loja Vazia → coluna esquerda → grupo Financeiro → botão Fechamento Diário, logo abaixo de Caixa.

O botão e a tela ficam disponíveis para funcionários com perfil store_operator. O funcionário não precisa entrar na Central de Relatórios da gerência.

O funcionário acessa a tela da própria loja com seu PIN e responde por suas ações. Funcionários autorizados podem criar ou alterar o fechamento quantas vezes necessário. Registrar o nome de quem criou ou alterou, vinculado ao funcionário identificado pelo PIN. Administradores e gerentes autorizados também podem acessar conforme os vínculos com a empresa e a loja.

## Tela do Fechamento Diário

No topo, a tela identifica a loja e permite escolher a data do fechamento.

A tela inicia na data do dia. Ao salvar, o fechamento daquela loja e data, inclusive os dados preenchidos manualmente, passa a ser pesquisável pela data. Se não foi salvo um fechamento para uma data, a busca de fechamentos salvos informa que não existe registro; não apresenta dados manuais presumidos. A seleção de data para preparar um fechamento retroativo é distinta dessa busca: ela pode consultar os dados que o sistema conseguir comprovar para o dia, mesmo que ainda não exista fechamento salvo.

Ao pesquisar um fechamento salvo, preservar e mostrar os dados como foram salvos e compará-los com os dados atuais disponíveis. Sinalizar as diferenças e permitir que o funcionário revise e salve uma nova versão; a consulta não substitui automaticamente a versão anterior. A nova versão deve preservar a autoria e o histórico das versões salvas. Se os dados mudarem entre a conferência e o salvamento, mostrar a nova prévia e pedir nova confirmação.

### Destinatário

O campo na tela cadastra e mostra **um único endereço por loja**. O funcionário autorizado pode alterá-lo e salvar para os próximos envios. Para enviar a outra pessoa, altera o endereço depois de enviar ao primeiro destinatário e inicia outro envio manual. Sem endereço válido, solicitar o cadastro antes de enviar. Não selecionar automaticamente o e-mail do gerente nem usar o do contador. Registrar quem alterou o endereço.

### Resumo preenchido pelo sistema

- Movimentos do dia em grupos separados: vendas abertas, fechadas, reabertas e refechadas. Aberturas são identificadas pela data de abertura, independentemente da situação atual; não compõem o total de vendas concluídas. Reaberturas entram como valores negativos e refechamentos como valores positivos, inclusive quando ocorrem no mesmo dia.
- Caixa recebido do dia: soma dos valores recebidos de vendas e dos valores recebidos de parcelas, em grupos separados e por forma de pagamento, sem duplicar a mesma operação. Parcelas incluem juros no total e destacam os juros.
- Mostrar também o total de pagamentos aplicados, incluindo crédito em loja, com o crédito identificado separadamente. O crédito utilizado não entra no caixa monetário recebido; portanto, os dois totais têm significados distintos.
- Vendas à vista e a prazo. Venda em cartão parcelado é classificada como à vista, identificando forma e parcelamento; o recebimento entra no caixa na data em que foi pago, sem contar novamente o repasse da operadora. Venda e recebimentos têm datas independentes; em formas mistas, cada recebimento aparece na respectiva data, e o carnê e suas parcelas não geram recebimento duplicado. Para entrada e carnê, mostrar as partes à vista e a prazo na mesma venda.
- Acumulado até a data escolhida e comparativos com o mesmo período do mês anterior e do ano anterior, com vendas e caixa separados.
- Relação das compras com cliente, produtos, valor, forma de pagamento, vendedor e quem indicou.

Quando não houver dados suficientes para confirmar uma informação histórica, identificar a métrica e o período afetados como incompletos ou indisponíveis. Com cobertura completa, mostrar **zero por ausência de operações** quando essa ausência for comprovada; também mostrar **saldo líquido zero** quando operações comprovadas de sinais opostos se compensarem. Se não houver base suficiente, mostrar **indisponível**, não zero. Usar a mesma distinção na tela, na revisão salva e no HTML do e-mail. Não apresentar o descarte de uma venda provisória de Pix como cancelamento de uma venda concluída.

Quando houver apenas parte comprovada dos dados, mostrar o valor disponível como **subtotal parcial**, com aviso de que não representa o total. Sem base suficiente, mostrar **indisponível**. A diferença entre os períodos só aparece quando os dois períodos tiverem cobertura completa para aquela informação; caso contrário, explicar que o comparativo está indisponível por histórico incompleto. O percentual também exige valor de referência positivo. Esses avisos acompanham o fechamento salvo e o e-mail.

### Informações preenchidas pela equipe

- Retiradas e observações.
- Pequenos gastos.
- Depósitos em dinheiro e cheque e responsável pelo depósito.
- Valores que permaneceram no caixa.
- Responsável pelo almoço.
- Solicitações de garantia e detalhes.
- Observações relevantes.
- Compras perdidas e seus dados.

Os campos manuais são opcionais. Ao registrar compra perdida, exigir uma descrição do que foi perdido; cliente/tipo, atendente, receita, lentes, valor e demais observações são opcionais.

Manter os valores manuais independentes do Livro Caixa. Mostrar os dois e destacar em uma linha amarela as diferenças quando forem comparáveis, sem alterar os registros financeiros nem lançar movimentos automaticamente. A divergência não impede salvar. Em branco significa “não informado”, não zero. Exemplo: retirada de R$ 100 no Livro Caixa e R$ 120 no fechamento mostra os dois valores e diferença de R$ 20; o caixa recebido permanece separado.

Para confrontar retiradas, gastos e depósitos, o funcionário pode vincular os movimentos correspondentes do Livro Caixa; a tela compara o valor manual com a soma dos movimentos vinculados e informa essa base. Sem valor manual ou sem vínculo compatível, mostra “não informado” ou “sem comparação”, sem inventar divergência. A vinculação de uma saída ao depósito não comprova recebimento pelo banco. Para o valor que ficou na gaveta, a comparação só é feita se houver uma contagem final comprovadamente referente à mesma gaveta e data; saldo esperado não substitui contagem. Uma alteração posterior no Livro Caixa é sinalizada na revisão atual, preservando o que foi salvo anteriormente.

### Exemplos de apresentação

- Venda de R$ 1.000 concluída em 12/12, com entrada de R$ 200 e carnê de R$ 800: vendas concluídas de R$ 1.000 e recebimento de vendas de R$ 200. Em 12/01, parcela de R$ 200 mais juros de R$ 10 gera recebimento de parcelas de R$ 210, com os R$ 10 destacados, sem gerar nova venda.
- Venda fechada por R$ 1.000, depois reaberta e refechada por R$ 1.200 no mesmo dia: os eventos aparecem separadamente, com fechamento de +R$ 1.000, reabertura de -R$ 1.000 e refechamento de +R$ 1.200. O saldo dos três movimentos é +R$ 1.200; a venda não é tratada como duas vendas independentes de R$ 1.000 e R$ 1.200.
- Venda fechada por R$ 1.000 e reaberta pelo mesmo valor no mesmo dia: com cobertura completa, apresentar os dois movimentos e o **saldo líquido de R$ 0**, identificando que houve operações; isso é diferente de um dia comprovadamente sem movimentos.
- Ao consultar um mês completo, o comparativo com o mês anterior usa também o mês anterior completo. Por exemplo, de 1º a 30/04 é comparado a 1º a 31/03. Em período parcial sem dia equivalente, usar o último dia disponível do período comparado e exibir os intervalos para evidenciar a diferença: 1º a 30/03 contra 1º a 28/02. O mesmo vale para fevereiro no comparativo anual. Mostrar o mês completo de cada ano, com 28 ou 29 dias.
- Venda de R$ 200 paga com R$ 150 em Pix e R$ 50 de crédito em loja: pagamentos aplicados de R$ 200, dos quais R$ 50 em crédito, e caixa monetário recebido de R$ 150, conforme as datas de cada pagamento.
- Fechamento salvo com vendas de R$ 1.000 e dados atuais corrigidos para R$ 1.100: mostrar o valor salvo e sinalizar o valor atual. Uma nova versão só é salva após revisão e ação do funcionário.
- Venda de R$ 1.000 concluída em 12/12 e cancelada em 15/12 permanece apresentada no dia original; mostrar o cancelamento separadamente em 15/12, sem descontá-lo automaticamente das novas vendas do dia.
- Devolução de R$ 1.000 em crédito na loja em 15/12 aparece separadamente nessa data. A venda e o recebimento originais permanecem no dia original; o crédito não é entrada nem saída de dinheiro.
- Pagamento de R$ 200 recebido em 12/12 e estornado em 15/12 permanece apresentado no dia original; mostrar o estorno em 15/12. Uma devolução de dinheiro confirmada aparece também como saída separada. A remoção do registro, sozinha, não comprova devolução de dinheiro.

**Botão principal:** Enviar fechamento por e-mail

O envio é manual, depois que o funcionário identificado pelo PIN revisa o fechamento e confirma o endereço e a versão dos dados que serão enviados. O fechamento pode ser editado e salvo novamente, inclusive após envio, como no NeoManager. Alteração não envia automaticamente: um novo envio exige nova ação manual. Não há envio automático por horário. Enquanto houver tentativa em andamento para a mesma loja e data, mostrar o estado e impedir outro envio simultâneo acidental.

**Sucesso:** Fechamento salvo e envio aceito para [endereço]. A aceitação pelo servidor de e-mail não garante leitura pelo destinatário.

**Falha confirmada:** Fechamento salvo. O e-mail não foi enviado. A tela informa a causa conhecida e orienta o funcionário a corrigi-la antes de tentar novamente.

**Resultado incerto:** Fechamento salvo. Não foi possível confirmar o envio. Confira com o destinatário antes de enviar novamente. Qualquer funcionário autorizado, identificado pelo PIN, pode decidir reenviar; não há exigência de autorização adicional de gerente. O reenvio é explícito e pode duplicar a mensagem anterior. Se uma transmissão anterior ainda puder estar em curso, a opção de reenviar fica indisponível até o sistema confirmar que ela terminou.

Se o serviço responsável não conseguir confirmar o encerramento da transmissão anterior, a tela mantém o reenvio bloqueado e informa que é necessária verificação técnica. O encerramento apenas elimina a possibilidade de duas transmissões simultâneas: ele não prova que o destinatário recebeu ou deixou de receber o primeiro e-mail.

O relatório é enviado como conteúdo HTML no corpo do e-mail, como na referência NeoManager. **Não gerar nem anexar PDF.** Registrar o funcionário responsável, destinatário e resultado de cada tentativa.

## Limites do histórico

O fechamento de datas anteriores à implantação usa as evidências disponíveis por métrica. Tentativa sem venda gravada segue a configuração vigente na criação. O histórico preserva a revisão salva e os metadados da tentativa de envio.

Na Expressa direta, Pix e carnê, uma tentativa pendente deve poder ser consultada na mesma conta e loja após recarregar ou fechar a tela no mesmo navegador, inclusive quando a resposta inicial se perder. Se a venda estiver confirmada, abrir o registro original. Se ainda houver dúvida, orientar a conferência antes de iniciar outra venda. Uma tentativa encerrada com confirmação de que nenhuma venda foi gravada permite começar de novo. Se a identificação se perder, orientar a conferência na Busca. Dados parecidos ajudam na conferência, mas não identificam automaticamente a tentativa.

Se a chave da tentativa estiver disponível e a consulta ainda não encontrar a reserva, oferecer **Encerrar tentativa** sem pedir novamente os dados da venda. Se a reserva aparecer durante a conferência, mostrar seu estado. Se a venda tiver sido confirmada, abrir o registro original. A opção de começar de novo é liberada depois que o sistema confirmar o encerramento sem venda. Se a resposta ao encerramento se perder, manter a tela pendente e consultar pela mesma chave.
