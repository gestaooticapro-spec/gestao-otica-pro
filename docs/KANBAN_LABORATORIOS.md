# Kanban por laboratório

## Preparação

Antes de publicar o aplicativo, confirme que a migração de promoção do pré-atendimento de 15/12/2026 já está instalada. Aplique em ordem e confira no banco de destino as três migrações abaixo. A consulta de rastreio usa as novas colunas mesmo quando o quadro adicional está desligado.

1. `20261221120000_laboratory_board.sql` cria o cadastro, o vínculo com a OS, o histórico de transferências e a vinculação em lote.
2. `20261221121000_laboratory_pre_sale.sql` leva o laboratório escolhido para a OS criada ao promover o pré-atendimento.
3. `20261221122000_optional_os_laboratory.sql` permite salvar e promover uma OS sem laboratório.

## Ativação por loja

1. Em **Cadastros → Laboratórios**, clique em **Novo**, informe o nome e salve. Para alterar o nome ou desativar um laboratório, selecione-o na lista.
2. Em **Configurações → Recursos**, escolha os padrões para VS e multifocal e ative **Kanban por laboratório**. Em **Cadastros → Laboratórios**, clique em **Conferir OS antigas**. A confirmação em lote vincula apenas nomes coincidentes da própria loja, ignorando maiúsculas e espaços nas extremidades. Os casos restantes ficam em **A definir** até a equipe escolher o destino. Os óculos já finalizados aparecem em **Pronto**.
3. Com o recurso ativo, **Laboratório** abre na aba **Por laboratório**. Selecione **Produção** para consultar o quadro por etapas. Arraste entre laboratórios para transferir ou abra o cartão e selecione o destino. Use os botões do cartão para avançar ou voltar uma etapa. Abra **Transferências** para consultar o percurso.
4. Para interromper novos envios a um laboratório, desative-o no cadastro. A coluna some quando sair o último envelope. Mantenha ao menos um laboratório ativo enquanto o quadro estiver habilitado.

## Conferência na loja piloto

- Em uma loja com o recurso desligado, confira o campo de texto opcional e a tela de produção original.
- Na loja piloto, confira OS com e sem adição, escolha manual e ausência de preferencial. Imprima o protocolo e confira o laboratório. Escolha **A definir** para remover uma sugestão ou salvar sem laboratório. Confira também a promoção de um pré-atendimento sem laboratório e a atribuição posterior pelo quadro.
- Abra a mesma OS em duas sessões. Transfira em uma e tente transferir o cartão desatualizado na outra. Confira a mensagem de conflito, o histórico único e a preservação da data do pedido.
- Compare as duas visualizações ao voltar o foco para a tela. Verifique montagem própria e externa, retorno à loja, retirada e liberação do envelope NFC apenas na entrega.

Para voltar ao quadro original, desligue a opção em **Recursos**. O histórico permanece salvo. Se o nome livre for alterado com o quadro desligado, confira novamente a vinculação dessa OS na próxima ativação.
