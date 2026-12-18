export type Release = {
  version: string
  date: string
  changes: string[]
}

// A versão visível é a primeira de RELEASE_HISTORY no código publicado.
// A autorização "mude a versao" prepara esse registro antes do próximo push.
export const PENDING_RELEASE_VERSION: string | null = null
export const PENDING_RELEASE_CHANGES: readonly string[] = [
  'Na Venda Experimental, use o botão + ao lado da busca para cadastrar um produto e deixá-lo selecionado para a venda.',
  'Ao trocar o titular da venda, confirme quem usa os óculos em cada OS. Um dependente pode passar a titular e o titular anterior pode ser cadastrado como dependente.',
  'A busca de clientes aceita nomes com ou sem acentos. A ficha e o pagamento mostram saldo e extrato de crédito em loja. A Central de Cobrança atualiza as pendências após recebimentos e ao voltar à tela.',
  'Lojas sem laboratório próprio podem usar três etapas no Kanban e no NFC. Quando os óculos chegam montados, a OS fica disponível para entrega.',
  'Nas lojas que ativarem o pré-atendimento, a Venda Experimental permite reservar produtos, preparar a OS e promover a negociação para venda com o mesmo número e vendedor.',
  'A Busca e o histórico permitem retomar pré-atendimentos. Com o recurso ativo, Vendas Paradas mostra negociações com mais de 21 dias e as quantidades reservadas e a providenciar.',
  'Na tela Loja Vazia, a opção Comissão fica em uma linha compacta no fim do card Financeiro. Cada funcionário pode consultar suas comissões por mês com o próprio PIN.',
  'A ficha de OS da venda e a tela completa de OS preenchem o grau de perto com base no grau de longe e na adição, mantendo os ajustes manuais.',
  'Ao desbloquear um funcionário, a loja pode definir e salvar o novo PIN na mesma etapa.',
  'Em Contratos quitados, é possível buscar pelo número da duplicata em qualquer data.',
  'A tabela de preços identifica lentes vendidas somente por par. A venda impede pedidos avulsos dessas ofertas.',
  'A Torre carrega ofertas e grades de grau em ordem estável para evitar omissões ou repetições em tabelas grandes.',
  'A Central de Operações e as tabelas de preços avisam quando há uma nova tabela de um laboratório ativo. A loja pode conferir os preços antes de trocar a tabela. O painel da Torre também destaca as novidades.',
  'Nas consultas por lente e laboratório, os filtros agrupam nomes equivalentes, indicam quantas ofertas atendem à seleção e mostram as tecnologias fotossensíveis disponíveis.',
  'As tabelas de preços carregam os detalhes ao abrir cada família. A pesquisa por lente prepara os dados ao digitar ou abrir os filtros e mostra os resultados em etapas.',
  'O histórico da Discovery detalha o acréscimo e a forma de pagamento das vendas conferidas no SSÓtica, sem lançar novos recebimentos.',
  'A coluna A receber do carnê mostra o saldo restante após cada pagamento parcial e zero nas parcelas quitadas.',
  'O carnê detalha as parcelas pagas no SSÓtica com valor recebido, data, forma de pagamento e ajustes.',
  'O histórico mostra uma única vez as receitas do SSÓtica vinculadas às ordens de serviço.',
  'O histórico de receitas do SSÓtica distingue a validade da receita da data do exame e indica quando essa data está ausente.',
  'O Histórico de Vendas e a Busca Universal mostram os números do MB Optical e do SSÓtica e permitem buscar por qualquer um deles, inclusive nas vendas importadas que continuam em operação.',
  'A venda histórica mostra “Carnê quitado” quando todas as parcelas estão pagas.',
  'A ficha do cliente permite consultar parcelas antigas do SSÓtica. A Busca Universal localiza vendas históricas pelo número de origem e abre o histórico, inclusive para o cadastro Consumidor Final.',
  'O Portal da Torre ganhou um chat de ajuda com orientações para usar o portal, o tablet e as experiências da Torre.',
  'A impressão libera os controles do recibo, a montagem externa informa quando aguarda retorno e o fechamento finaliza a identificação das comissões da carteira já pagas.',
  'Corrigidos o retorno da montagem externa, a comissão provisória, os encargos na renegociação e a conferência dos valores do recibo.',
  'Cada colaborador pode receber a comissão da carteira conforme a baixa das parcelas. Nas vendas próprias, o principal recebido usa a taxa Garantida. Na comissão global, valem as taxas globais do colaborador.',
  'Cada loja pode configurar multa e juros de mora para novos carnês em um card com o padrão visual de Configurações. As condições aparecem na duplicata e o recebimento calcula os encargos com opção de desconto.',
  'O kanban aceita registrar a chegada das lentes na coluna Lentes chegaram e encaminha a OS de montagem externa para o laboratório. A OS fica disponível para entrega ao confirmar o recebimento na loja.',
  'A impressão e a reimpressão de recibos de parcelas abrem sobre a tela do programa e retornam a ela ao imprimir ou cancelar.',
  'O pré-atendimento do Portal da Torre usa a mesma digitação de graus das ordens de serviço e mostra o resultado junto do botão de envio.',
  'O Portal da Torre permite consultar atendimentos, acessar as medidas do cliente e preparar no computador atendimentos para a Torre.',
  'Criadas as opções por empresa para ativar o campo Indicado por e o módulo de Fechamento Diário (desligadas por padrão), com dependência automática entre os recursos e controle restrito a gerentes de loja e administradores.',
  'Adicionado o campo Indicado por com opção explícita de não indicação em todos os fluxos de venda (PDV Expressa direta, Pix Sicredi, carnê e Experimental pelo Receituário, Catálogo e Avaliação), além de exibição nos detalhes, listagens e relatórios preservando o histórico anterior.',
  'A Venda Expressa registra a tentativa antes da confirmação e permite retomá-la ou encerrá-la após recarregar a tela. Ao começar uma nova venda, o PDV consulta novamente a venda Pix anterior para preservar o acesso se ela tiver sido reaberta.',
  'Fechamento Diário com o padrão visual do Financeiro, vendas do dia e do mês por condição de pagamento, considerando fechamentos e reaberturas, recibos de vendas e de parcelas com total por grupo, caixa do dia e do mês detalhado por forma de pagamento conforme o Livro Caixa, registro de retiradas, gastos, depósitos, garantias e vendas perdidas, identificação do revisor, edição após salvar, prévia do relatório formatado e envio pelo sistema por e-mail para o destinatário configurado no cabeçalho.',
]

const RELEASE_10209_CHANGES: readonly string[] = [
  'IMPLEMENTADO O CADASTRO DE CLIENTES PJ COM RAZAO SOCIAL, NOME FANTASIA E CNPJ, COM EMISSAO DE NFC-E PARA EMPRESAS.',
]

const RELEASE_10208_CHANGES: readonly string[] = [
  'A lista de tags NFC do laboratório passou a exibir e permitir copiar a URL da próxima bandeja numerada de cada loja.',
  'IMPLEMENTADA A FAIXA DE DICAS DO DIA NA TELA LIVRO CAIXA, COM UMA ORIENTAÇÃO NOVA A CADA DIA E FECHAMENTO ATÉ O DIA SEGUINTE.',
  'Alterações na forma de pagamento passaram a registrar o funcionário que as autorizou e exibir essa informação no extrato do caixa e do banco.',
]

const RELEASE_10207_CHANGES: readonly string[] = [
  'Pontos de Atenção passou a abrir com uma frase executiva, em linguagem natural, que destaca os problemas mais importantes da varredura diária com suas quantidades e orienta a consultar os detalhes abaixo.',
  'Na leitura NFC do celular logado na loja da tag, a tela de óculos pronto passou a oferecer aviso no WhatsApp da loja, com a mesma mensagem do laboratório para titular ou dependente.',
]

const RELEASE_10206_CHANGES: readonly string[] = [
  'IMPLEMENTADA A INTEGRAÇÃO COM O PIX SICREDI.',
  'Permite gerar cobranças PIX para parcelas, vendas experimentais e vendas expressas.',
  'Acompanha automaticamente a confirmação do pagamento pelo Sicredi e conclui a baixa com a abertura do recibo.',
  'Trata pagamentos parciais, mantendo o saldo correto da parcela e permitindo uma nova cobrança pelo valor restante.',
  'Exibe o estado da cobrança durante o atendimento, com opção de conferir o pagamento ou gerar um novo QR Code quando necessário.',
  'Evita cobranças duplicadas enquanto houver um PIX pendente ou um pagamento confirmado em processo de baixa.',
]
const RELEASE_10205_DETAILED_CHANGES: readonly string[] = [
  'IMPLEMENTAÇÃO DO MÓDULO PONTOS DE ATENÇÃO - A IA VASCULHA OS REGISTROS E AJUDA NA GESTÃO DA EMPRESA.',
  'A pagina Pontos de Atencao ganhou retorno a Central de Operacoes no cabecalho, identificacao Beta e uma descricao da leitura noturna com a referencia do relatorio; a orientacao da lista diaria passou a usar a cor de atencao.',
  'Pendencias de Cadastros passaram a permanecer visiveis diariamente ate receberem uma decisao; a regra de silencio por ausencia de mudanca continua nos modulos analiticos.',
  'O atalho Pontos de Atencao da tela inicial pulsa de forma discreta ate ser aberto uma vez no dia, com controle local por loja e dia.',
  'Quando um modulo diario nao tiver mudanca material, a Central passa a oferecer a ultima atualizacao relevante salva para aquele modulo, buscando o historico alem de ontem.',
  'O acesso discreto a Pontos de Atencao foi incluido abaixo da versao na tela inicial da loja; ele exige PIN de gerente e abre no resumo diario. Marca, versao e acesso recebem brilho somente quando cada um recebe foco do mouse.',
  'Textos visiveis da Central de Pontos de Atencao e de seus modais foram revisados para exibir acentuacao correta em portugues brasileiro.',
  'Resumo de vendas, acumulados e analises de itens passou a considerar a data_fechamento da venda; recebimentos continuam usando a data real do pagamento.',
  'O botao de refazer de qualquer loja pode gerar uma previa mensal com os dados disponiveis antes do fechamento do mes, sem grava-la como snapshot oficial.',
  'A Central de Pontos de Atencao deixou de ficar restrita a Loja 1; a pagina, a previa mensal e o job noturno agora respeitam qualquer loja autorizada.',
  'Atualizacao manual da Central pode recalcular o snapshot atual e substitui-lo somente depois que o novo calculo termina com sucesso.',
  'Radar Operacional deixou de listar OS de vendas canceladas, devolvidas ou com fluxo de laboratorio encerrado.',
  'Relacionamento passou a alertar somente quando existem notas 1 ou 2, reclamacoes, insatisfacao ou dificuldade de adaptacao; informacoes normais de pos-venda continuam fora do resumo.',
  'Sinais de relacionamento passaram a separar ocorrencias de ontem, acumulado do mes e historico antigo; o alerta mensal so aparece ao atingir tres sinais e nao se repete diariamente.',
  'Central passou a salvar snapshots semanais e mensais a partir dos diarios, com consulta somente leitura na tela e sem recalculo pelos botoes de periodo.',
  'A leitura mensal ganhou o modal "Sub-uso do programa", com cards determinísticos por área para funções desabilitadas, nunca utilizadas ou com queda relevante de uso.',
  'Resumo financeiro passou a ocultar comparacoes sem historico disponivel; numeros presentes nas leituras e alertas ganharam destaque visual por prioridade.',
  'Cards de vendas e valores que entraram foram compactados para reduzir o espaco vertical entre as linhas.',
  'Cards de vendas e valores que entraram receberam uma segunda compactacao visual, preservando a legibilidade.',
  'O titulo da secao de pontos de atencao passou a usar uma orientacao mais direta ao gerente.',
  'Cards de atencao passaram a ser exibidos em duas colunas em telas medias e grandes.',
  'Textos narrativos da IA ganharam mais largura e tipografia maior para melhorar a leitura sem alongar excessivamente a tela.',
  'Destaques das narrativas passaram a vincular trechos aos alertas de origem; a prioridade e a cor agora sao definidas pelo motor auditavel, e os modulos ganharam icones da biblioteca Lucide.',
  'Subtitulos de cada modulo passaram a controlar a expansao dos conteudos, fechados por padrao para uma leitura mais limpa.',
  'Controles de expansao dos modulos ganharam indicacao visual de abrir e fechar, com seta, texto e estado de hover.',
  'Correcao: os subtitulos dos modulos passaram a renderizar o botao de expansao funcional, permitindo abrir e fechar cada leitura.',
  'Alerta de montagem passou a informar que a data da montagem local ainda nao foi preenchida, em vez de sugerir um registro separado de atraso.',
  'Central passou a executar faxina cadastral diaria, identificando possiveis duplicidades de clientes e produtos, produtos vendidos sem custo e vendas abertas antigas para revisao.',
  'Estados vazios das varreduras semanal e mensal passaram a informar objetivamente quando a primeira leitura sera disponibilizada.',
  'Operacao passou a acompanhar oculos montados e nao entregues parados na Gaveta por mais de sete dias, destacando permanencias acima de 30 dias, ausencia de telefone e falta de aviso de retirada registrado.',
  'Cards operacionais de OS passaram a abrir uma lista protegida dos casos afetados, com cliente ou paciente, datas relevantes e link direto para cada Ordem de Servico.',
  'Alertas de relacionamento passaram a abrir os pos-vendas afetados com motivo, ultimo resumo e data da interacao; a fila de pos-venda recebe a OS selecionada pelo link do caso.',
  'Cadastros ganhou filas protegidas em lotes de ate 10 para revisar duplicidades, informar custos ausentes e abrir vendas antigas; decisoes e alteracoes ficam auditadas com o gerente responsavel.',
  'A identificacao de produtos duplicados passou a exigir nome, marca e referencia compativeis em conjunto; a referencia ignora apenas espacos e pontuacao, preserva sufixos e nao mistura registros com referencia ausente e informada.',
  'A revisao de duplicidades ganhou uma previa de mesclagem somente leitura: o gerente escolhe o cadastro principal e ve vinculos a transferir, estoque resultante, dados complementares e conflitos bloqueadores antes de qualquer alteracao.',
  'Duplicidades sem conflitos bloqueadores agora podem ser mescladas pelo gerente com confirmacao dupla; a operacao transfere todos os vinculos, complementa campos vazios, consolida estoque e registra auditoria em uma unica transacao reversivel em caso de falha.',
  'Na revisao de duplicidades, a previa de mesclagem passou a ficar dentro de cada card, com o rotulo objetivo "Previa usando este como o principal".',
  'Cards de cadastros suspeitos passaram a exibir o codigo do registro; a previa explica em linguagem operacional quando dependentes serao transferidos ou ja existem no cadastro principal.',
  'Mesclagens recentes agora podem ser desfeitas pelo gerente a partir da auditoria; a recuperacao restaura cadastros e vinculos em uma unica transacao e e bloqueada quando houve alteracoes posteriores.',
  'Comissoes pendentes de agosto da Natalia na Loja 1 foram ajustadas retroativamente para a taxa de 3%, sem alterar as vendas nem a configuracao vigente para os proximos fechamentos.',
  'Resposta ao agradecimento após lembrete de parcela passou a usar uma confirmação humana e específica, sem sugerir recebimento de pagamento ou documento.',
]

const RELEASE_10205_CHANGES: readonly string[] = [
  'IMPLEMENTAÇÃO DO MÓDULO PONTOS DE ATENÇÃO.',
  'Realiza uma varredura diária dos dados financeiros, operacionais, de relacionamento e de cadastros para destacar situações que exigem acompanhamento.',
  'Organiza a leitura em relatórios diário, semanal e mensal, preservando o histórico de cada loja autorizada.',
  'Apresenta alertas priorizados com quantidades, contexto e acesso aos casos afetados, como parcelas vencidas, atrasos de laboratório, retiradas pendentes e interações de pós-venda.',
  'Gera uma leitura em linguagem natural baseada nos fatos encontrados para orientar a gestão, sem substituir os detalhes dos alertas.',
  'Disponibiliza filas protegidas para revisar cadastros duplicados, produtos sem custo e vendas antigas, com ações auditáveis para o gerente.',
  'Inclui uma leitura mensal de subutilização do programa, indicando áreas e recursos que merecem atenção.',
]

// O primeiro registro local pode estar preparado para o próximo deploy.
// Preserve todo o histórico anterior e confirme a publicação separadamente.
// A versao 1.02.00 e o registro mais antigo atualmente disponivel neste repositorio.
// A abertura ou alteração do número pendente exige autorização literal do usuário.
// Alterações de linha/minor (ex.: 1.02.xx -> 1.03.00) exigem solicitação expressa.
export const RELEASE_HISTORY: Release[] = [
  {
    version: '1.02.16',
    date: '03/12/2026',
    changes: [
      'A Venda Expressa só conclui quando a venda, os itens e o pagamento são gravados juntos.',
      'O recibo de carnê enviado pelo WhatsApp mostra todas as parcelas abrangidas pelo recebimento e separa os juros.',
      'Os recibos da Venda Expressa e da Venda de Receituário abrem para impressão na própria tela da venda.',
      'O pós-venda do WhatsApp destaca o nome do beneficiário e informa os dias de calendário desde a entrega dos óculos.',
    ],
  },
  {
    version: '1.02.15',
    date: '25/11/2026',
    changes: [
      'O Histórico de Graus permite cadastrar, editar e apagar receitas avulsas para o titular ou dependente. A digitação segue o padrão da OS e a adição calcula o esférico de perto por olho. A nova OS preenche a receita avulsa mais recente e registra seu uso ao salvar com o mesmo grau.',
      'A tela de login oferece a instalação do MB Optical e orienta o uso do navegador quando a instalação direta não está disponível.',
      'A nova assistência explica as modalidades de garantia ao manter o cursor sobre cada opção.',
      'O novo atendimento do WhatsApp passa a ser o padrao de todas as lojas. Cada loja continua decidindo se usa a automacao e a IA, com seus proprios dados, horarios e pausas de atendimento.',
      'A ajuda por IA explica estoque, cadastros, XML, etiquetas e as telas de gestão, respeitando o perfil e os módulos da loja.',
      'A ajuda por IA explica o pós-venda, a assistência e os envios de WhatsApp, sem tratar tentativa de envio como mensagem lida pelo cliente.',
      'A ajuda por IA explica o laboratório, a gaveta e a entrega, inclusive quando a OS não aparece ou a venda ainda precisa ser fechada.',
      'A ajuda por IA explica como incluir produtos e preencher a OS na venda de óculos, distinguindo a ficha embutida da ficha separada conforme o botão da loja.',
      'A ajuda por IA explica como iniciar e retomar a venda de óculos, inclusive quando o botão está desabilitado, há avaliação aberta ou a loja está bloqueada.',
      'A ajuda por IA distingue recebimento de parcela, reversão, Pix pendente e contato de cobrança, sem tratar lembrete ou WhatsApp como pagamento.',
      'A ajuda por IA explica como gerar e renegociar o carnê, inclusive a entrada pedida depois de uma venda a prazo, sem registrar o mesmo valor duas vezes.',
      'A ajuda por IA orienta o pagamento direto da venda rápida e da venda experimental, a diferença para a parcela do carnê e a correção do valor sem usar o Livro Caixa para apagar o recebimento.',
      'Um recebimento parcial de parcela passa a mostrar Reverter na consulta por cliente e na venda, mesmo com a parcela ainda em aberto.',
      'O recibo em PDF enviado pelo WhatsApp mostra o valor total que o cliente entregou, tambem quando esse recebimento quita mais de uma parcela.',
      'A reimpressao do recibo de parcela mostra o valor total recebido quando esse pagamento quita mais de uma parcela.',
      'O botão Reimprimir Recibo da parcela carimba o recibo como reimpressão. O recibo aberto automaticamente na baixa continua sem esse carimbo.',
      'A baixa da parcela abre o recibo original junto com a confirmação da senha.',
      'Na tela Gerar Recibos e na venda expressa, o recibo sai carimbado quando inclui parcela ou pagamento já impresso. O carimbo do recibo completo fica legível.',
      'Os recibos de parcela passam a mostrar o valor do contrato, o valor pago e o que ainda falta do carnê.',
      'A consulta de OS na Loja 1 reconhece nomes completos informados pelo cliente, localiza pedidos de outro cadastro sem trocar o titular do WhatsApp e pede identificacao quando houver ambiguidade.',
      'Os lembretes automaticos de parcelas a vencer retomam o agendamento com a credencial vigente, preservando a antecedencia configurada e as preferencias dos clientes.',
      'Reacoes a mensagens no WhatsApp deixam de acionar novas respostas ou pausas humanas, incluindo troca e remocao da reacao; emojis enviados como mensagem continuam sendo recebidos normalmente.',
      'Na Loja 1, audios recebem encaminhamento neutro para a equipe, sem interpretar o conteudo ou registrar adaptacao e ajuste a partir de mensagens sem texto; audios adicionais preservam o encaminhamento existente.',
      'Na Loja 1, saudacoes apos um aviso recente da equipe retomam a retirada; confirmacoes como ja vou buscar recebem um agradecimento sem consultar novamente o pedido.',
      'Na Loja 1, arquivos adicionais nao repetem a apresentacao da IAra nem o aviso de encaminhamento quando a equipe ja foi acionada; a fila de envio tambem e conferida antes de criar outra resposta.',
      'Funcionarios desativados deixam de aparecer nas selecoes de Atendimento, PDV Express e Cobranca; editar o cadastro preserva o status inativo.',
      'O WhatsApp retoma acompanhamentos confirmados de pos-venda, distingue cumprimento e ajuste simples de reclamacao e reconhece confirmacoes de pagamento futuro sem registrar baixa. Novas tentativas atualizam o tempo desde a entrega; o painel mostra falhas de envio e explica as pausas em portugues.',
      'O tablet exibe o motivo quando as medidas nao podem ser gravadas na OS e avisa sobre falhas de conexao, preservando a foto e os ajustes na tela para nova tentativa.',
      'As respostas da IA no WhatsApp evitam repetir o nome completo da otica, mantendo a identificacao da IAra e os dados oficiais necessarios ao atendimento.',
      'A opcao IA proxima do WhatsApp libera a pausa humana anterior no novo atendimento, permitindo que a proxima mensagem do cliente entre pelo fluxo da IA.',
      'O WhatsApp operacional prioriza conversas e atendimento, com filtros de pendencias e atendimento humano; manutencao e detalhes tecnicos ficam sob demanda. A limpeza passa a ter rotina diaria para mensagens concluidas com mais de 15 dias, preservando atendimento humano, mensagens pendentes e a memoria do novo fluxo.',
      'O botao das parcelas exibe Receber parcela nas lojas, oferece baixa manual ou Pix nas lojas habilitadas e preserva a consulta de cobrancas Pix existentes.',
      'A renegociacao de carne em vendas abertas permite reduzir o saldo parcelado e receber a diferenca como entrada, preservando os pagamentos anteriores.',
      'O texto de Visagismo explica somente os formatos e as proporcoes das armacoes, sem recomendacoes de cores.',
      'Lembretes de parcela e pos-venda enviados pelo sistema retomam a conversa apos uma pausa humana anterior, mantem a memoria de assuntos anteriores e reconhecem agradecimentos ligados ao lembrete mais recente sem confundi-los com outras conversas.',
      'No WhatsApp da Loja 1, respostas de OS sem previsao oficial deixam de prometer retirada ou recomendar novo contato; o envio concorrente da mesma resposta e bloqueado, e o caminho do atendimento ganha rastreamento sem dados pessoais.',
      'No pos-venda da Loja 1, respostas como "minha nota e 5" encerram a avaliacao com confirmacao contextual; agradecimentos e mudancas de assunto preservam a nota pendente sem repetir a pergunta.',
      'Na Loja 1, a IA redige o pedido de nota e a confirmacao da avaliacao de pos-venda com base na acao aprovada pelo sistema; respostas genericas ou inconsistentes nao sao enviadas.',
      'Na Loja 1, o acompanhamento de pos-venda continua apos perguntas intercaladas sobre OS: respostas de adaptacao e notas seguem o fluxo de pos-venda, enquanto consultas de OS permanecem no piloto seguro.',
      'A busca de recebimentos encontra clientes por nome com ou sem acentos e por documento, mostra todas as parcelas em aberto e permite carregar mais resultados.',
      'Na Loja 1, respostas de OS exigem a consulta pelo identificador correto e validam numero, dependente ou titular e situacao de cada pedido; encaminhamentos sao redigidos e validados pela IA, e o estado so muda depois que a saida e aceita.',
      'A consulta de OS pelo WhatsApp apresenta pela IA ate dois pedidos em aberto, incluindo numero da OS, dependente e situacao; acima de dois ou sem vinculo por telefone, pede um identificador sem escolher pedidos. A resposta e o pedido de identificador atualizam a memoria de OS e mantem o fluxo conversacional.',
      'Encaminhamentos de OS nao localizada usam um modelo OpenAI mais capaz, validam a identificacao da IAra, o contato da equipe e a ausencia de status inventado; a IA e orientada a reformular com palavras proprias em vez de copiar o texto canonico.',
      'Pedidos de status sem OS vinculada aceitam a pergunta natural da IA solicitando um identificador, inclusive formas como “poderia me passar”, sem recorrer ao texto fixo.',
      'Uma resposta automática não silencia perguntas novas durante a janela temporária; somente a repetição da mesma mensagem é suprimida, sem alterar a pausa humana.',
      'Uma OS informada explicitamente no WhatsApp continua sendo consultada pelo agente de IA mesmo que a classificação inicial confunda o assunto.',
      'A consulta de OS usa decisão própria no redesign; saídas confirmadas sincronizam pedido de identificador e status com a memória, e falhas do planejador não repetem o pedido ao cliente.',
      'A resposta humanizada sobre uma OS preserva a etapa oficial do pedido; se a IA desviar do status, o sistema usa a informação confirmada.',
      'As respostas do WhatsApp usam exclusivamente OpenAI; na Loja 1, falhas de geração ou validação semântica não disparam mensagens prontas.',
      'O atendimento do WhatsApp não troca para outro provedor quando o OpenAI falha; na Loja 1, sem uma resposta validada, nenhuma mensagem automática é enviada.',
      'Na Loja 1, se a decisão do redesign falhar, o atendimento não volta ao roteador antigo; fora do expediente, a intenção recebida não é substituída por um aviso genérico de loja fechada.',
      'O atendimento do WhatsApp consulta o status real de OS/retirada quando identifica o pedido com segurança, pede o número da OS quando há mais de um pedido e usa a IA para redigir a resposta com base no estágio cadastrado.',
      'Mensagens repetidas recebidas pelo WhatsApp passam a gerar no máximo uma resposta automática.',
      'Na Loja 1, as respostas do novo atendimento por WhatsApp são redigidas pela IA com base na conversa e nos dados oficiais; falhas de geração ou validação não disparam mensagens prontas.',
      'Na Loja 1, perguntas sobre óculos prontos priorizam consulta de OS, mesmo quando a classificação inicial indica horário; respostas de horário exigem evidência explícita na mensagem.',
      'A IAra passa a se identificar antes de encaminhar a conversa a um atendente ou quando não tiver segurança para responder.',
      'A liberação da pausa humana passa a considerar os formatos equivalentes do telefone, evitando que uma pausa antiga continue bloqueando respostas.',
      'As respostas automáticas seguras do WhatsApp no piloto passaram a acompanhar o idioma detectado na conversa (português, espanhol ou inglês), inclusive saudações como “Buenos días”, horários, endereço, encaminhamentos, avisos de fechamento e chave Pix oficial.',
      'Perguntas em português ou espanhol sobre o horário de amanhã passam a receber o horário oficial do dia solicitado, em vez do horário de hoje.',
      'A pergunta pela chave Pix oficial da loja passou a ser reconhecida de forma deterministica, evitando encaminhamento incorreto para atendente por classificacao ambigua.',
      'O perfil lateral da lente no relatório do cliente passou a ser centralizado e ajustado ao quadro, sem exigir tamanho físico real.',
      'O salvamento de medidas no tablet alerta para ponte ou DNP fora do padrao e bloqueia pontes com desvio critico, orientando refazer a foto quando o rosto estiver desalinhado.',
      'O cadastro de clientes ganhou a exportação em Excel da lista de nomes e telefones da loja atual.',
      'Clientes com apenas um telefone cadastrado passam a ter os dois campos de telefone preenchidos automaticamente na migração.',
      'A tabela de parcelas passou a usar toda a largura disponível para exibir integralmente os botões de comprovante e reversão.',
      'A ativação de tabelas globais passou a aceitar somente versões publicadas, protegendo as lojas contra catálogos em rascunho ou arquivados.',
    ],
  },
  {
    version: '1.02.14',
    date: '08/09/2026',
    changes: [
      'Os botoes iniciais do Hub Gerencial agora destacam o icone, a seta e o traco de cor no hover, preservando o texto alinhado a esquerda.',
      'O atalho Saude da Loja foi removido da grade de opcoes da Gerencia.',
      'No tablet de medidas, depois de confirmar o gabarito, e possivel analisar a foto com IA para ajustar os pontos da armação e ainda corrigi-los na mao.',
      'No tablet de medidas, a captura pela camera ficou em um unico botao, sem guia DNP e sem grade.',
      'No tablet, o atalho das OS pendentes passou a se chamar Fazer medidas antes e informar OS depois e ficou abaixo da lista.',
      'Na lista de OS pendentes do tablet, o subtitulo informa quantas OS faltam pedir no laboratorio.',
      'A tela inicial do medidor no tablet ficou so com o titulo e os botoes de galeria e camera.',
      'A analise com IA no tablet de medidas passou a funcionar tambem pelo acesso local.',
      'No medidor do tablet, a faixa de medidas pode ser arrastada para o lado quando nao cabe na tela.',
      'No medidor do tablet, o tipo de lente ficou Multifocal/VS ou Bifocal, permanece visivel depois da escolha e as medidas so liberam apos marcar uma opcao. O retorno a referencia passou para o botao voltar ao lado do titulo.',
      'A tela inicial do medidor no tablet ganhou um botao voltar para a lista de OS.',
      'A tela de gabarito do medidor no tablet tambem ganhou um botao voltar, que retorna para escolher a foto.',
      'No menu do tablet, o atalho OS passou a se chamar Medidas, com o subtitulo medidas para confeccao das lentes.',
    ],
  },
  {
    version: '1.02.13',
    date: '03/09/2026',
    changes: [
      'Respostas claras a lembretes de parcelas, como "pode parar", agora cancelam somente os próximos lembretes de vencimento por WhatsApp.',
      'O cadastro do cliente passou a permitir escolher quais mensagens automáticas de WhatsApp pode receber, incluindo lembretes de parcelas e pós-venda.',
    ],
  },
  {
    version: '1.02.12',
    date: '03/09/2026',
    changes: [
      'A busca textual do histórico de vendas passou a consultar vendas de qualquer data, sem ficar limitada ao período selecionado.',
    ],
  },
  {
    version: '1.02.11',
    date: '03/09/2026',
    changes: [
      'O botão flutuante de pagamento da mensalidade pode ser arrastado e mantém sua posição por loja quando a faixa de cobrança está fechada.',
      'A revisão de clientes parecidos passou a manter as mesclagens recentes fechadas por padrão e exibir inicialmente somente os cinco registros mais recentes, com opção de expandir o histórico.',
    ],
  },
  {
    version: '1.02.10',
    date: '02/09/2026',
    changes: [
      'Corrigida a emissão de NFC-e para omitir o endereço do destinatário quando o código IBGE não estiver válido e preencher o código automaticamente pelo CEP.',
      'Em caso de confirmação incerta da NFC-e, a emissão passou a orientar a consulta do status da nota antes de uma nova tentativa.',
      'A tela de WhatsApp Operacional passou a carregar a conversa somente quando uma thread é selecionada, com atualização local dos modos Automático, IA próxima e Humano.',
      'O status de handoff do WhatsApp passou a ser gravado na conversa, deixando a lista operacional mais rápida para exibir pendências humanas.',
    ],
  },
  {
    version: '1.02.09',
    date: '31/08/2026',
    changes: [...RELEASE_10209_CHANGES],
  },
  {
    version: '1.02.08',
    date: '29/08/2026',
    changes: [...RELEASE_10208_CHANGES],
  },
  {
    version: '1.02.07',
    date: '29/08/2026',
    changes: [...RELEASE_10207_CHANGES],
  },
  {
    version: '1.02.06',
    date: '28/08/2026',
    changes: [...RELEASE_10206_CHANGES],
  },
  {
    version: '1.02.05',
    date: '26/08/2026',
    changes: [...RELEASE_10205_CHANGES],
  },
  {
    version: '1.02.04',
    date: '25/08/2026',
    changes: [
      'Respostas automáticas de horário passaram a informar os intervalos recorrentes, incluindo o almoço, junto do horário semanal da loja.',
    ],
  },
  {
    version: '1.02.03',
    date: '24/08/2026',
    changes: [
      'Alerta operacional corrigido para montagem local apos a chegada da lente: acima de 24 horas, ou acima de 7 dias quando a loja aguarda a armacao do cliente.',
      'Alerta operacional de montagem local permanece visivel enquanto a pendencia persistir.',
      'Alerta de venda sem OS identificado explicitamente como exclusivo de lentes oftalmicas; lentes de contato ficam fora da verificacao.',
      'Alerta de OS sem data prometida mantido como ponto operacional relevante para acompanhamento de prazo.',
      'Central Diaria passou a identificar OS do fluxo optico sem lente vinculada e OS com lente sem grau preenchido.',
      'Alerta de mais de uma OS aberta por venda removido por ser um fluxo normal; a Central permanece focada em inconsistencias reais.',
      'Historico de versoes passou a preservar todos os deploys e carregar as entradas antigas progressivamente no modal.',
      'Registro de mudancas pendentes passou a ser corrigido quando uma implementacao for removida ou substituida antes do deploy.',
      'Auditoria da Central impediu sobrescrita de snapshots prontos, limitou vendas de lentes a data de referencia, confirmou o tipo de produto nas OS e restringiu a narrativa da IA a fatos suportados.',
      'Testes da Central foram incluidos na suite padrao e ampliados para snapshots, lente de contato e respostas adversariais da IA.',
    ],
  },
  {
    version: '1.02.02',
    date: '24/08/2026',
    changes: [
      'Alerta sonoro de novas mensagens do WhatsApp mantido ativo durante a navegacao entre as telas da loja.',
      'Monitoramento do alerta transferido do Radar Operacional para o layout persistente da loja.',
    ],
  },
  {
    version: '1.02.01',
    date: '24/08/2026',
    changes: [
      'Watchdog de conectividade para instancias WhatsApp.',
      'Persistencia e reconciliacao de mensagens inbound da Evolution API.',
      'Reprocessamento de webhooks com falha e protecao de idempotencia.',
      'Paginacao do historico de mensagens e deduplicacao por provider_message_id.',
      'Estado intermediario sending para entrega de respostas sem reenvio incerto.',
    ],
  },
  {
    version: '1.02.00',
    date: '24/08/2026',
    changes: [
      'Scheduler de pos-venda transferido para a automacao WhatsApp na VPS.',
      'Execucao desacoplada do agendamento da camada serverless.',
    ],
  },
]

// O Dashboard usa a primeira versão do histórico incluído no código publicado.
export const CURRENT_VERSION = RELEASE_HISTORY[0].version
