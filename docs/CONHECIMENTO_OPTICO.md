# Conhecimento Óptico · MB Optical e Neosmart

**Retomada em 16/12/2026 · Calibração conceitual concluída · [Plano de implementação proposto](#plano)**

O atendimento precisa funcionar mesmo quando o vendedor só tem a receita. Quando o cliente traz uma dificuldade, o sistema deve aproveitar o que ele contou e explicar qual característica da lente pode ajudar.

**Próxima ação, quando autorizada** — preparar a referência reproduzível e validar o contrato com uma amostra de Hoya, Essilor e Haytek. As decisões das cinco rodadas complementam a [seleção e apresentação](#selecao). O motor atual ainda apresenta divergências. Implementação e validação na Torre seguem pendentes.

[Matriz](#matriz) · [Decisões](#decisoes) · [Entrevista](#entrevista) · [MB Optical](#catalogo) · [Arquitetura](#arquitetura) · [Hoya e medidas](#pendencias) · [Cobertura](#cobertura) · [Cenários](#cenarios) · [Sequência](#sequencia)

Este é o registro central do projeto nos dois repositórios. Ao concluir uma etapa, atualizar a retomada, registrar a decisão com data e motivo, conservar a decisão substituída como histórico e acrescentar um exemplo verificável. Diferenciar sempre pesquisa, aprovação, implementação e validação. O histórico do Git permite recuperar versões anteriores.

<a id="decisoes"></a>
## Decisões de produto aprovadas

Em 15/12/2026 foram aprovadas as escolhas 1B, 2B, 3A, 4B, 5A, 6B, 7C e 8A sobre a **Indicação Avançada**. São diretrizes para desenvolvimento futuro.

| Aspecto | Convencional | Indicação Avançada |
|---|---|---|
| Entrada | Atendimento curto, perguntas opcionais | Entrevista exclusiva no painel web da Neosmart no PC. Retomada manual no tablet e indicação na Torre |
| Universo | Tabelas instaladas e ativas da loja | Mesma restrição, inclusive para alternativas |
| Classificação | Perfil da loja, preferências comerciais e orçamento participam | Ignorar pesos comerciais, preferência de marca ou laboratório, incentivo de margem e evolução automática |
| Orçamento | Flexibilidade aprovada ou teto declarado. Informação reservada ao vendedor | Não interfere na seleção nem na ordem técnica. Alertas financeiros só no tablet |
| Resultado | Opções com explicação objetiva | Justificativa técnica, limitações, conferências e possibilidade de adiar a venda |
| Acompanhamento | Etapa futura | Preparar a estrutura agora. Registrar resultados posteriores apenas na interface do PC |

Nos dois modos, respeitar receita, compatibilidade, disponibilidade, finalidade e recusas explícitas. Separar as preferências do cliente das preferências da loja. Idade ausente permanece desconhecida. O mapa de campo visual, quando disponível, deve contribuir sem criar uma etapa obrigatória.

### Regras aprovadas para famílias e desenhos

- Primeira multifocal significa histórico desconhecido. Não atribuir dificuldade, campo ideal, preço ou preferência de adaptação por esse motivo.
- Com lente identificada e satisfação positiva, procurar evolução preservando o que funciona. No topo, priorizar continuidade da família e melhorias justificadas. Com satisfação **desconhecida**, buscar categoria superior no modo convencional (5B). Se a evolução não couber no orçamento, permitir alternativa inferior e avisar o vendedor da redução de categoria.
- Satisfação parcial pede preservar os pontos positivos e resolver a queixa. Insatisfação permite trocar fabricante ou descer de categoria. Pergunta opcional com quatro estados, incluindo “não informado”.
- A queixa pesa mais que as horas de atividade. Oito horas de computador com queixa de leitura no celular pedem melhorar perto preservando o intermediário.
- Dificuldade intermediária em óculos de uso geral favorece progressivas adequadas. Reservar ocupacionais de escritório à finalidade específica. Distinguir horas ao volante de um pedido de óculos para dirigir. Neste último caso considerar também progressivas gerais adequadas.
- Bifocal somente por solicitação. Estudar antifadiga sem substituir automaticamente a adição prescrita. Valorizar personalização e informar ao vendedor as medições necessárias para o pedido.
- Sugerir variantes como orientação complementar. Manter a oferta original e conferir restrições da variante. Característica desconhecida fica neutra. Ausência de documentação não comprova desempenho inferior.
- Ampliar as queixas disponíveis com balanço, campo lateral estreito, mudança de foco, postura da cabeça e cansaço visual. Definir a distribuição entre telas sem sobrecarregar o tablet.

<a id="matriz"></a>
## Matriz consolidada de conhecimento óptico · 15/12/2026

**Como ler** — as sequências por marca e as decisões datadas foram aprovadas. O cruzamento entre queixa e desenho, a ordem operacional e os testes de aceitação abaixo são propostas para validação. Cada exemplo apresenta candidatos a comparar entre as ofertas da loja. A ordem dos exemplos não dá preferência a um fabricante. A seta indica evolução comercial dentro da linha. Nenhuma seta garante melhora para uma pessoa específica.

### 1. Como chegar às opções

| Etapa | Decisão nos dois modos | Convencional | Avançada |
|---|---|---|---|
| 1. Identificar | Tabela da loja, edição, laboratório, marca, família, geração, variante, oferta e tratamento. Resolver primeiro o nome exato. Aceitar apelido delimitado e inequívoco dentro da origem | Aproveitar dados já disponíveis | Receber entrevista do PC na mesma sessão |
| 2. Verificar pedido | Conferir receita dos dois olhos, grade e exceções da oferta, finalidade, recusas, credenciamento e processo obrigatório. Excluir adicionais avulsos. Calcular preço completo | Ausência de medida opcional fica neutra | Pode indicar preliminarmente. Afirmar compatibilidade com a armação só após conferir medidas pertinentes |
| 3. Entender a necessidade | Separar objetivo do par, queixa, rotina e experiência. Preservar as distâncias indispensáveis. Explicar a limitação da solução | Receita basta para começar. Sem nova pergunta obrigatória | Explorar a queixa, distâncias, postura e montagem quando úteis |
| 4. Comparar desenho | Procurar evidência específica para a necessidade. Separar desenho, material, tratamento e personalização efetiva. O mesmo benefício conta uma vez | Aplicar continuidade e evolução por marca, perfil da loja e orçamento flexível | Classificar por adequação técnica. Comparar montagens se disponíveis. Sem bônus por evolução ou interesse comercial |
| 5. Apresentar | Informar ao vendedor o ganho esperado, o que se preserva, a limitação, a conferência pendente e o preço por par. Preservar a oferta original | Preferência da loja entre soluções adequadas semelhantes. Avisar sobre redução de categoria | Ordem exclusivamente técnica. Manter opções elegíveis com avisos de conferência quando necessários |

**Regra para dados incompletos** — atributo desconhecido fica neutro. Processo obrigatório sem acesso confirmado impede a indicação principal. Processo disponível com medição pendente gera orientação de pedido. Grade ausente só admite a exceção conservadora aprovada para multifocais, com aviso. Se faltar um valor obrigatório para compor o preço, suspender a cotação definitiva. Se faltar a identidade do desenho, preservar os fatos da oferta e evitar promessas de equivalência.

### 2. Evolução de progressivas de uso geral

| Linha | Sequência ou referência | O que justifica comparar o próximo desenho |
|---|---|---|
| [Hoya](#hoya) | Amplus HD → Argos HD → Daynamic Pro → Balansis Pro → LifeStyle 4 → 4i → MyStyle V+ → MySelf ou MySelf Profile | Busca de foco, expansão de campo, estabilidade e individualização. MySelf e Profile no mesmo nível. Verificar processo disponível, inclusive iDentifier |
| [Varilux](#essilor) | Liberty → Liberty 3.0 → Comfort → Comfort Max → Physio Extensee → Physio Extensee Track → XR Design → XR Track Lite → XR Track → XR Pro | Perto, postura, iluminação variável, movimento ou personalização comprovada. Pular variantes inviáveis. XR Design Lite é variante de coloração |
| [Kodak](#essilor) | Precise → Precise Next → Network UHD → Unique UHD → Unique Infinite | Transição e perto, progressão variável, periferia e intermediário. Confirmar a geração antes de classificar Precise UHD |
| [Haytek](#haytek) | Go! → Light → Smart → Top → Pro ID | Transição, flutuação, alternância de foco e parâmetros individuais. Separar acabadas. Não presumir que ID automático usa medidas individuais |
| [Gamalab](#gamalab) | Gama HD → Life → Dynamic Pro → Gamavision Freeform → Dynamic Premium → Gamavision Pro Individual → Gamavision 4K → Quantum A.I. | Amplitude relativa e uso misto. Benefício incremental discreto na Quantum. Requisitos da Pro Individual em aberto |
| [Optilab](#optilab) | iTop Progressiva sem nível cruzado. Multimarcas seguem a geração identificada | Resolver tecnologia e finalidade por oferta. Preservar diferenças de edição, selo, equipamento, serviço e adicional |
| [OMEGALUX](#decisoes-proprias) | IN → Digital → 4K | Hierarquia interna para IN e Digital. 4K no topo, com referência de desenho PRO LIFE VI. Preservar a representação revista pelo Grupo Globo |
| [PRO LIFE VI](#decisoes-proprias) | LifeStyle 4 como referência comercial sujeita a revisão | Sem equivalência óptica confirmada com Hoya. Variantes de pedido desconhecidas. Avaliar continuidade com OMEGALUX 4K |

Ao comparar marcas diferentes, identificar o ganho técnico diretamente. Um quarto nível numa linha não equivale ao quarto de outra. No convencional, com histórico positivo, preservar benefícios mesmo pulando níveis. Sem identificação da lente anterior, não inferir categoria pelo preço. Com desenho confirmado equivalente, apresentar continuidade e explicar separadamente eventual ganho de material, tratamento ou montagem.

### 3. Do problema relatado ao desenho

| Sinal | O que preservar ou conferir | Candidatos e motivo para comparar | Limite da indicação |
|---|---|---|---|
| Só receita ou primeira multifocal | Uso geral e orçamento disponível | Se LifeStyle for escolhida, Urban. Se Profile for escolhida, Stable. Ambas equilibradas na ausência de rotina | Não inferir idade, dificuldade, campo estreito ou poder aquisitivo |
| Leitura no celular ruim apesar de muito computador | Perto confortável preservando intermediário e postura | LifeStyle Indoor, Profile Detail, Comfort Max, Precise Next ou Unique UHD conforme prioridade entre campo de perto e flexibilidade postural | Queixa prevalece sobre horas. Manter longe se for par único |
| Computador ou painel intermediário difícil | Distância real, postura, altura de montagem e necessidade de longe | Profile Detail, LifeStyle Indoor, Physio Extensee, Unique Infinite. Se o objetivo for escritório, usar a tabela de alcance | Queixa isolada não autoriza excluir longe |
| Balanço, escadas, distorção lateral | Investigar ajuste, centragem, troca de armação e adaptação anterior | Balansis Pro ou Smart para estabilidade, Unique UHD ou Infinite para periferia. Comparar com o desenho já usado | Não prometer que subir de categoria corrige montagem inadequada |
| Mudança frequente de foco ou movimento | Alternância, mobilidade e campo anterior útil | Profile Modern, XR Design, Top, Gamavision 4K ou Quantum conforme evidência de transição e movimento | Evitar somar bônus duplicados por celular, smartphone e atividade digital |
| Iluminação variável ou contraste | Separar dificuldade de contraste de reflexo e sensibilidade à luz | Physio Extensee e Top. Comparar o benefício de trocar desenho com o de melhorar AR ou foto | Recusa explícita permanece válida. Tratar cor residual separadamente de filtragem |
| Longe predominante, motorista profissional | Via, painel e necessidade de leitura no mesmo par | LifeStyle Outdoor, Profile Adventure ou EnRoute compatível. Para finalidade específica avaliar RoadPilot e Drive | RoadPilot sem perto. Drive sem cobertura de perto comprovada. Nenhuma das duas para escritório |
| Perto e longe prioritários com experiência positiva | Manter o campo já valorizado | Profile Expert para usuário experiente. Validar se intermediário também é decisivo | Não deduzir experiência de idade ou ADD |
| Uso esportivo ou armação curva | Finalidade, curva e condições da oferta | Hoya Sportive, Varilux Sport ou Wrap quando pertinentes | Sem prioridade automática para uso geral. Verificar perto e face do AR solar |
| Fadiga de perto em visão simples | Distinguir receita, queixa e apoio | SYNC III, Eyezen Boost, Haytek Easy ou Dynamic Relax. Profissional confirma a potência | Eyezen Start e VS ID não recebem apoio presumido. Não substituir ADD prescrita |

### 4. Famílias de finalidade específica

**Escritório** — só comparar alcances depois de identificar a finalidade. Na Avançada, aceitar a maior distância habitual em metros ou desconhecida. Escolher o menor alcance documentado que cubra a tarefa dentro da linha, sujeito a receita e variante. Não arredondar a necessidade para baixo.

| Linha | Alcance ou condição | Exemplo de decisão |
|---|---|---|
| WorkStyle 3 | Close 1 m, Screen 2 m, Space 6 m | Para 2,5 m, verificar Space |
| WorkSmart Room | 200 com ADD +1,25 a +3,50 e 400 com +0,75 a +3,50 | Com +1,00 excluir 200 e conferir 400 |
| Immersia | Mid 1,5 m e Room 3 m | Para 1,8 m, Room |
| Haytek Office | 1,3 m, 2 m e 4 m nas variantes confirmadas | Para 1,8 m, 2 m. Acima de 4 m, buscar outra solução |
| Dynamic Work, Digitime Near e Mid, SoftWear | Confirmar variantes e alcance da oferta | Não converter ilustração ou nome em metragem de pedido |
| Interview | 0,80 para ADD +1,00 a +1,75 e 1,30 para +2,00 a +3,50 na edição Essilor pesquisada | Para +2,00 conferir 1,30. O número não indica distância |

**Outras finalidades** — em visão simples distinguir estoque, surfaçagem, desenho esférico, asférico, digital e individualizado. Diferenciar solar plana, solar com grau e multifocal solar. Separar infantil de controle de miopia, respeitando indicação profissional específica. Bifocal apenas a pedido. Conferir grade de prontas por oferta. O tratamento desejado não torna um desenho de finalidade incompatível elegível.

<a id="dimensoes"></a>
## Dimensões de avaliação dos desenhos · diretrizes aprovadas em 15/12/2026

**Decisões 1A a 10A.** Adotar as nove dimensões, D9 informativa, personalização efetivamente entregue, classificação qualitativa e neutralidade do desconhecido. Admitir experiência da loja como evidência complementar identificada. Tratar adaptação como experiência. Procurar melhora preservando o que funciona, permitindo concessão informada em preferências quando necessária. Respeitar requisitos indispensáveis. Contar cada benefício uma vez. Em empate técnico, admitir desempate comercial na convencional e explicitar equivalência ou incerteza e preços na Avançada. Essas diretrizes não atribuem notas às famílias.

**Escopo** — descrever o que cada desenho oferece para uma tarefa. A mesma descrição atende aos dois modos da Torre e à comparação no MB Optical. Esta etapa define o vocabulário e os limites de interpretação. A ativação completa por perfil, os pesos e a seleção final permanecem em estudo. Não há nova pergunta obrigatória na convencional.

### 1. Nove dimensões de uso e uma condição de personalização

Cada dimensão deve permitir uma explicação compreensível ao vendedor. Os sinais abaixo são exemplos de informações já relatadas ou a explorar na entrevista avançada. Uma queixa orienta a investigação, sem determinar sozinha sua causa.

| Dimensão | O que comparar | Exemplo de sinal | Cuidado para não contar duas vezes |
|---|---|---|---|
| D1 · Longe | Cobertura e espaço útil para tarefas distantes | Precisa acompanhar a via e ler placas | Direção frequente contextualiza a demanda. Não prova necessidade de lente exclusiva para direção |
| D2 · Intermediário | Área útil na distância de trabalho e alcance documentado | Monitor, balcão, painel ou segunda tela | Registrar distância em metros separadamente. Alcance de 4 m não demonstra campo mais amplo a 70 cm |
| D3 · Perto | Área útil para a tarefa próxima e acesso à região de leitura | Precisa percorrer uma linha de texto no celular | Perto, celular e leitura podem descrever uma só tarefa. ADD e potência de apoio são dados distintos |
| D4 · Estabilidade em movimento | Comportamento descrito ao caminhar, mover a cabeça ou mudar de direção | Relata balanço ao andar | Diferenciar de dificuldade para encontrar o foco e de desconforto lateral com a cabeça parada |
| D5 · Periferia | Utilidade lateral e controle documentado de distorções fora da região central | Precisa virar a cabeça para localizar objetos laterais | Campo central amplo não demonstra desempenho periférico. Investigar montagem e centragem |
| D6 · Transição entre distâncias | Facilidade de localizar e alternar as zonas úteis | Enxerga bem papel e monitor separadamente, mas demora ao alternar | A troca difícil não comprova deficiência de D2 e D3. Não inferir velocidade fisiológica de acomodação |
| D7 · Flexibilidade postural | Possibilidade de alcançar a zona de uso em diferentes posições de olhar e cabeça | Precisa erguer o queixo diante do monitor | Conferir posição da tela, ajuste e altura antes de atribuir a queixa ao desenho |
| D8 · Contraste e iluminação variável | Benefício do desenho especificamente documentado para a condição luminosa | Dificuldade na passagem de ambiente claro para pouco iluminado | Separar reflexos, ofuscamento, cor, filtro e fotossensibilidade. AR e foto pertencem à composição |
| D9 · Integração binocular | Recursos documentados de harmonização entre os dois olhos, com as condições de uso | Comparar dois desenhos quando houver motivo profissional específico | Inicialmente informativa. Não ativar por diferença de grau, idade, tontura ou queixa genérica. Não prometer correção clínica |
| P · Personalização efetiva | Quais parâmetros podem mudar o desenho e quais serão realmente empregados no pedido | Loja consegue enviar medidas individuais aceitas pelo fabricante | Tratar como condição do benefício correspondente. Não premiar o sufixo ID, Track, Pro ou a quantidade de medições |

**Separações necessárias.** Amplitude, alcance e restrição de uma zona são informações distintas. Uma ocupacional pode favorecer D2 e excluir longe. Uma progressiva de uso geral pode atender às três distâncias sem ter superioridade documentada em nenhuma. Na visão simples, avaliar a tarefa prescrita. D6 entre zonas fica fora do escopo se não houver zonas funcionais distintas. Aplicar o mesmo princípio às demais dimensões sem pertinência.

**Adaptação** é uma experiência do cliente. Guardar dificuldade anterior, trocas, satisfação, benefícios a preservar e circunstâncias. Se a pessoa relata apenas “não me adaptei”, manter a queixa aberta. Uma alegação genérica de adaptação rápida não demonstra vantagem nas nove dimensões. Custo, disponibilidade, espessura, resistência, estética, material, tratamento e nível comercial permanecem em suas regras próprias.

### 2. Como registrar uma característica

Para cada combinação de fabricante, família, geração e variante, registrar uma afirmação por benefício, com origem, escopo e condição. Aplicar exceções da edição e da oferta antes de usar a descrição compartilhada. Uma variante não transfere automaticamente seu benefício à família inteira.

| Estado funcional | Uso na comparação |
|---|---|
| Não aplicável | A dimensão não faz sentido para aquela finalidade. Não entra em médias ou desempates |
| Desconhecida | Evidência insuficiente. Neutra para preferência. Se a tarefa for indispensável, pedir confirmação antes de assegurar cobertura |
| Ausente ou limitada | Anotar o limite real. Excluir a combinação quando o limite comprovadamente impedir uma tarefa indispensável. Em limitações parciais, informar o que se perde |
| Presente | A tarefa é atendida nas condições registradas. Sem alegação de vantagem adicional |
| Favorecida | O desenho tem recurso específico direcionado à tarefa. Considerar apenas se o cliente precisar desse benefício |
| Especializada | O desenho é destinado àquela tarefa. Conferir as outras distâncias e restrições antes de comparar. Não vale automaticamente mais que favorecida |

Esses estados são categorias descritivas. Não converter em escala linear. Manter separada a qualidade da evidência.

| Base da afirmação | Pode sustentar | Limite |
|---|---|---|
| Condição de pedido documentada na edição ou confirmada pelo fornecedor | Alcance, variante, restrição, equipamento e disponibilidade no âmbito confirmado | Uma grade aprovada não comprova desempenho |
| Declaração específica do fabricante sobre o desenho | Objetivo do recurso e explicação condicional ao vendedor | Não comprova superioridade quantitativa sobre outra linha ou fabricante |
| Experiência identificada da loja ou do cliente | Continuidade individual, investigação da queixa e hipótese local | Não generalizar um atendimento a todos os clientes |
| Inferência por semelhança, marcador genérico, gráfico ilustrativo ou referência de preço | Pista para pesquisa | Sem vantagem técnica ou exclusão por si só |
| Informação conflitante ou ausente | Registrar dúvida, origem e responsável pela conferência | Suspender apenas a afirmação afetada. Preservar o restante confirmado |

Registrar fonte, país, edição, página ou endereço, data, benefício observável, condição, limitação e o que ainda precisa de confirmação. Se houver comparação direta, registrar também qual produto serviu de referência e em que condição. O grau de evidência pertence à afirmação individual. Um produto com dez páginas de publicidade e outro com uma ficha curta podem atender igualmente bem à mesma tarefa.

**Personalização efetiva** — distinguir processo padrão ou automático permitido, seleção de variante de rotina e individualização por medidas. Registrar acesso da loja, dados necessários, medidas válidas daquela armação e aceitação no pedido. Sem acesso ao processo obrigatório, retirar da indicação principal. Com acesso e coleta pendente, explicar a condição. Quando opcional e ausente, comparar na configuração padrão se disponível. Uma medida da Torre só substitui uma medida proprietária quando houver aceitação confirmada.

### 3. Relação com o cliente e regra de comparação

1. Identificar a finalidade do par e quais tarefas são **indispensáveis**. Se uma delas for impossível, descartar a combinação. Se a cobertura indispensável estiver em aberto, sinalizar pendência. Não permitir que uma vantagem em outra dimensão compense a ausência comprovada.
2. Distinguir **melhorar** (queixa ou prioridade explícita), **preservar** (o que já funciona), **considerar** (rotina conhecida) e **sem informação**. Pode haver mais de uma tarefa. Quando uma atividade já atendida gera a queixa, preservar o acesso e investigar o aspecto específico que falhou.
3. Vincular a origem de cada sinal, por exemplo relato direto, rotina, receita ou dedução do sistema. Uma mesma observação pode gerar hipóteses alternativas. Em caso de ambiguidade, não creditar todas como necessidades independentes. Na convencional, manter alternativas adequadas sem ampliar o questionário.
4. Registrar um ganho por necessidade e efeito. Se duas tecnologias, um tratamento e três nomes descreverem o mesmo benefício, explicar as contribuições sem repetir a vantagem. Só considerar dois ganhos quando houver efeitos distintos sustentados por evidência.
5. Comparar alternativas de mesma finalidade. Dar preferência técnica quando houver ganho pertinente demonstrável sem perda conhecida em requisito indispensável. Se uma opção favorece perto e outra favorece longe, expor a diferença conforme a prioridade do cliente. Se faltar evidência para ordenar as duas, declarar a comparação inconclusiva. Não calcular média das características conhecidas.
6. No convencional, usar os critérios comerciais aprovados entre opções compatíveis. Na Avançada, explicitar as limitações e as confirmações necessárias, inclusive a possibilidade de rever a montagem antes de substituir o produto. A ausência de diferencial técnico não impede a apresentação de uma opção equilibrada.

### 4. Aplicação inicial da matriz

| Exemplo | Registro proposto | O que ainda conferir |
|---|---|---|
| [LifeStyle 4](https://www.hoyavision.com/vision-products/progressive-lenses/hoyaluxidlifestyle4/) | Indoor favorece D2 e D3, Outdoor favorece D1, Urban é alternativa equilibrada. D9 informativa na família | Variante efetivamente disponível. Nenhuma dessas vantagens passa à PRO LIFE VI pela referência de reajuste |
| LifeStyle 4i | Comparar a personalização com a 4 na mesma variante | Reconhecer apenas o benefício viável com os parâmetros individuais utilizados |
| [Varilux e Kodak](#essilor) | Comfort Max orienta D7, Physio Extensee orienta D8, XR Design orienta D4 e D6. Unique UHD orienta D3 e D5 | Distinguir a prioridade relatada. Não estabelecer ranking universal entre essas lentes |
| [Haytek](#haytek) | Smart é candidata em D4 ou D5, Top em D6 ou D8. Pro ID depende do processo disponível | Balanço e lateral estreita podem descrever o mesmo episódio. Confirmar o benefício principal |
| [Gamalab](#gamalab) | Comparar 4K e Quantum em movimento. Tratar a leve diferença gráfica intermediária como hipótese | As barras não medem ganho em graus, nem justificam diferença técnica entre fabricantes |
| [Optilab](#optilab) | iTop Progressiva atende uso geral. Preservar dimensões sem evidência específica como desconhecidas | Resolver a oferta, inclusive Ultra Light. Não conceder vantagem de campo apenas por Freeform |
| [OMEGALUX e PRO LIFE](#decisoes-proprias) | Manter a relação direta 4K e PRO LIFE VI. IN e Digital seguem a hierarquia interna | Não utilizar a representação gráfica, o preço ou a referência Hoya como medida de desempenho |

**Exemplo de explicação ao vendedor** — “O cliente lê o celular com dificuldade, mas está satisfeito com o monitor. Vamos comparar uma variante que favoreça perto e intermediário, mantendo longe para uso diário. Antes do pedido, confira se a variante está disponível e se a altura atende à armação.” Se o problema ocorrer só na troca entre celular e monitor, a comparação prioritária muda para D6.

### 5. O que o motor atual permite observar

Consulta local da Neosmart em 15/12/2026, HEAD de referência `4e05a92f`. Em `src/lib/recommendation/evaluation-case-input.ts`, adição presente ou idade informada a partir de 45 anos já inclui `adaptacao_rapida` e `conforto_visual`. O incômodo de adaptação repete o primeiro benefício. Em `src/lib/server/lens-recommendation.ts`, `scoreOffer` concede 4 pontos por correspondência de rotina e 3 por benefício. A regra adicional de adaptação crítica tem condição própria. O risco está em multiplicar nomes distintos da mesma necessidade e perder a origem do relato.

Simulação em memória com a publicação Gamalab, política 2, −2,00 em ambos, ADD +2,00, loja equilibrada sem orçamento, preferência ou mapa. Receitas iguais, variando um sinal por vez.

| Entrada | Evidência observada |
|---|---|
| Só receita, primeira multifocal ou incômodo principal de adaptação em testes separados | Mesmos dois benefícios desejados e mesmo trio com 25,72, 25,41 e 22 pontos. Incômodo principal difere do campo de dificuldade alta |
| Computador 8 h e celular 3 h | Gamavision 4K, Pro Individual e Freeform com 36,69, 32 e 29,81 |
| Mesma rotina acrescida de queixa de perto | Acrescentou perto e leitura como rotina, campo de perto e conforto próximo como benefícios. 4K e Pro Individual ganharam 4 pontos cada e Dynamic Pro assumiu o terceiro lugar. Não atribuir todo o resultado a um único fator |

O ensaio é uma linha de base do código local. A associação indevida entre Gamavision 4K e Vision Plus 4K já registrada continua sendo um fator de confusão. Não usar esses pontos como referência de qualidade das famílias.

**Controles para a futura avaliação** — uma simulação lógica isolada com perfis fictícios verificou dez casos. D3 favorecida com D2 preservada, exclusão de ocupacional sem longe obrigatório, repetição de D3, ausência de prioridade, benefício sem evidência, escritório com D2 especializada, longe desconhecido, processo obrigatório indisponível, D2 como prioridade sem contagem repetida e ausência de evidência em todas as prioridades. Esses controles não executam uma implementação da matriz na Torre.

<a id="ativacao"></a>
## Etapa 2 · ativação pelo perfil e pela rotina · diretrizes aprovadas em 15/12/2026

**Decisões 1A a 11A.** Manter cinco atalhos, distinguindo estimativa e horas informadas. Manter os limiares iniciais sem multiplicar benefícios pela duração. O atalho direção frequente já indica relevância. Queixa intermediária preserva uso geral salvo finalidade específica. Computador e celular ativam D2 e D3 sem presumir D6. Ao selecionar Adaptação no tablet, oferecer opcionalmente balanço, laterais distorcidas, encontrar o foco e posição da cabeça, com possibilidade de deixar em branco. Ampliar a interpretação das observações preservando escolhas explícitas. Idade e direção noturna não determinam sozinhas desempenho ou causa. Prioridade para finalidade, requisitos indispensáveis, melhoria, preservação, rotina e critérios comerciais, nessa ordem. Aceitar apenas a receita. Implementação pendente.

**Pergunta desta etapa** — o que sabemos sobre o uso deste par antes de comparar produtos? A saída é uma lista de tarefas, prioridades e incertezas que independe do catálogo e da margem da loja. O vendedor pode começar só com a receita. Sem informação adicional, manter a finalidade geral compatível e informar que não há preferência funcional identificada. Não inventar uma queixa para explicar a escolha.

### 1. Separar finalidade, necessidade e experiência

| Dado | O que autoriza | O que permanece em aberto |
|---|---|---|
| Receita, ADD, olhos utilizáveis | Aplicar elegibilidade. Em progressiva de uso geral conservar cobertura de longe, intermediário e perto | Prioridade entre distâncias, histórico de adaptação, profissão e orçamento |
| Finalidade expressa deste par | Delimitar tarefas obrigatórias. Escritório específico permite considerar ocupacionais. Direção específica exige via e painel. Solar segue a finalidade e a receita | Outros usos da pessoa podem pertencer a outro par |
| Principal incômodo ou ganho esperado | Priorizar o efeito desejado. Registrar como pedido de melhora, mesmo sem histórico | A etiqueta da tela por si só não identifica falha da lente anterior |
| Satisfação explícita por tarefa | Preservar o que funciona. Registrar eventual concessão e seu motivo | Ausência de reclamação não comprova satisfação |
| Atividade, duração ou contexto rápido | Considerar uma distância ou situação habitual | Frequência não comprova dificuldade, fadiga, troca constante de foco ou necessidade de par exclusivo |
| Idade informada, armação, material e medidas | Aplicar políticas específicas de elegibilidade, índice, montagem e individualização | Idade ausente continua desconhecida. Nenhuma vantagem de desenho só por idade, preço ou tamanho da armação |
| Preferência de marca, loja, investimento ou tratamento | Aplicar na etapa correspondente. Recusas explícitas continuam válidas | Não criar necessidade funcional para justificar uma opção comercial |

**Regra para o par.** Se a pessoa dirige seis horas por dia e pede um segundo par exclusivo para o escritório, a direção continua no histórico, fora dos requisitos do par de escritório. Se precisa dirigir com o mesmo par, manter longe. Se houver objetivos explicitamente incompatíveis, oferecer solução geral que cubra ambos quando possível e sinalizar a limitação. A palavra “escritório” em uma observação como “trabalha em escritório e dirige com o mesmo óculos” não pode, sozinha, autorizar retirar longe.

### 2. Atalhos de rotina e horas

Preservar os cinco atalhos disponíveis na Torre. A duração sugerida pelo botão é uma aproximação da interface. A proposta usa o contexto sem atribuir ao cliente aquele número de horas. Os limiares abaixo reproduzem os gatilhos atuais como ponto inicial de calibração para o desenho. Não são limites clínicos. Regras de tratamentos e antifadiga seguem separadas.

| Sinal do atendimento | Ativação proposta | Limite |
|---|---|---|
| Rotina digital | Considerar D2 e D3 uma vez cada | Não presume queixa de foco, D6 ou potência de apoio |
| Leitura recorrente | Considerar D3 | Não presume dificuldade ou necessidade de óculos só para perto |
| Direção frequente | Considerar D1 e lembrar do painel | Não inferir direção noturna, atividade profissional ou pedido de Drive |
| Rotina externa | Registrar ambiente e avaliar proteção pelas regras próprias | Não presumir D1, D8 ou desejo de foto |
| Uso variado | Manter equilíbrio sem dimensão dominante | A variedade, sozinha, não demonstra dificuldade nas transições |
| Computador informado a partir de 3 h | Considerar D2 | Se houver distância real, usar a tarefa e a distância informadas |
| Celular ou leitura a partir de 2 h em cada atividade | Considerar D3 | Duas atividades de perto não duplicam D3. Não somar horas que podem se sobrepor |
| Direção a partir de 2 h, frequente a partir de 5 h | Considerar D1. Guardar frequência como contexto | Não pontuar novamente ao cruzar 5 h. Não tornar direção finalidade exclusiva |
| Tempo positivo abaixo do gatilho | Manter como informação disponível | Não criar preferência por duração sozinha. Um pedido explícito vale mesmo para tarefa de dez minutos |
| Sol, ambiente interno ou externo e televisão | Sol orienta proteção. Outros campos legados dependem da confirmação da tarefa | Evitar inferir distância pela sala, profissão ou aparelho. Não criar novos controles no tablet |

**Origem e edição.** Distinguir valor ausente, valor inicial da interface, aproximação do atalho e valor informado. Ao editar um campo, substituir a contribuição do atalho para aquela atividade. Zero explicitamente informado remove a inferência daquela atividade, preservando queixas e outras fontes. Ao limpar o atalho, preservar entradas manuais independentes. Uma nova seleção deve avisar se for substituir dados manuais. Na retomada sem procedência conhecida, não apresentar estimativas como fatos. A viabilidade de persistir essa distinção no contrato atual precisa ser verificada antes de implementar.

### 3. Como ativar as nove dimensões

| Dimensão | Considerar pela rotina | Melhorar por relato ou pedido claro |
|---|---|---|
| D1 · Longe | Direção e outras tarefas distantes confirmadas | Visão de longe como ganho esperado. Se a tarefa estiver mal definida, não deduzir que precise de campo mais amplo |
| D2 · Intermediário | Monitor, painel ou bancada em uso confirmado | Queixa intermediária ou dificuldade de aproveitar o monitor. Verificar alcance se for par ocupacional |
| D3 · Perto | Leitura e celular | Pedido de melhor visão de perto. Investigar acesso à zona quando necessário |
| D4 · Estabilidade | Atividade em movimento só quando o benefício for pertinente e conhecido | Balanço ao caminhar ou ao mover a cabeça. Investigar ajuste antes de atribuir causa |
| D5 · Periferia | Necessidade lateral descrita na tarefa | Distorção lateral ou dificuldade com objetos laterais. Se for apenas texto estreito, identificar primeiro a distância |
| D6 · Transição | Alternância frequente explicitamente descrita | Dificuldade ao mudar de distância, apesar de enxergar bem em cada uma. Preservar as zonas funcionais |
| D7 · Postura | Postura exigida pela tarefa quando conhecida | Precisa erguer o queixo ou adotar posição forçada para encontrar a zona. Conferir tela e montagem |
| D8 · Contraste | Mudanças frequentes de iluminação descritas | Dificuldade de distinguir detalhes ao mudar a iluminação. Direção noturna, reflexo ou sensibilidade isolados pedem diferenciação |
| D9 · Binocular | Informação técnica disponível para o profissional | Sem ativação automática ou pontos. Não converter sintomas, grau ou mapa em diagnóstico |

**Adaptação e sinais sem dimensão direta.** Primeira multifocal indica experiência desconhecida. Dificuldade alta ou trocas sucessivas aumentam a importância de investigar, sem distribuir bônus entre D4 a D8. Quebra e peso vão para o material. Reflexos e preferências de AR, azul ou foto vão para tratamentos. Direção noturna contextualiza D1 e pede distinguir reflexos de contraste. Sensibilidade com recusa de foto mantém a recusa. Personalização condiciona a entrega do benefício, sem criar uma necessidade nova. O mapa visual permanece opcional e seu peso depende da auditoria própria.

### 4. Resolver conflitos sem criar um questionário

1. Registrar por tarefa a finalidade do par, a distância se conhecida, a origem do sinal e a necessidade de cobertura. Guardar separadamente o que preservar e o que melhorar. Uma tarefa pode ser indispensável, ter acesso satisfatório e ainda exigir melhora de amplitude.
2. Aplicar requisitos expressos e restrições da receita antes de ordenar os benefícios. Em seguida, priorizar o ganho solicitado, preservar o que funciona e usar a rotina como contexto. Um ganho secundário não compensa perda de tarefa indispensável.
3. Agrupar duplicatas por tarefa e efeito. Ler no celular e ler em papel podem compartilhar D3. Se o cliente lê bem em papel e mal no celular, manter os dois relatos com seus contextos. Não transformar “perto”, “leitura”, “campo de perto” e “conforto próximo” em quatro ganhos.
4. Se houver hipóteses concorrentes, preservar apenas o que foi afirmado. “Não me adaptei” deixa a causa aberta. “Vejo bem o monitor, mas preciso levantar o queixo” preserva D2, prioriza D7 e pede conferência. A queixa de perto vence a duração do computador, sem apagar D2.
5. Na convencional, aproveitar os campos existentes e observações com significado inequívoco. Sem confirmação, manter solução geral e indicar ao vendedor a limitação relevante. Na Avançada, usar apenas no PC uma pergunta que discrimine as hipóteses. Preservar o relato na retomada sem repetir a entrevista no tablet.

| Quando houver dúvida na Avançada | Pergunta opcional no PC | Efeito da resposta |
|---|---|---|
| Computador | “Este par também precisa servir para enxergar longe?” | Define se uma opção sem longe pode entrar |
| Dificuldade em duas distâncias | “Depois que encontra a posição, enxerga bem nas duas?” | Se sim, investigar a troca D6. Caso contrário, identificar a zona que falha |
| Balanço ou lateral | “Acontece ao caminhar ou também parado, olhando para o lado?” | Distinguir D4 e D5 sem presumir causas |
| Postura | “O que precisa fazer com a cabeça para enxergar a tela?” | Verificar posição e montagem antes de valorizar D7 |
| Direção noturna | “O que mais incomoda, os reflexos ou a dificuldade de ver detalhes?” | Separar tratamento, contraste ou ambos se houver dois relatos distintos |

### 5. Evidência no motor atual e validação necessária

Leitura de `TowerEvaluationIntake.tsx`, `evaluation-policy.ts`, `evaluation-case-input.ts` e `lens-recommendation.ts` da Neosmart. A tela oferece longe, intermediário e perto como ganhos diretos. Não há opções equivalentes para D4 a D8 no mesmo controle. Não expandir o tablet nesta etapa.

- Os atalhos preenchem horas. Digital usa computador 4 e celular 2. Leitura usa leitura 2 e celular 1. Direção usa 2, abaixo do gatilho interno de direção frequente de 5. Externa usa sol 2. Variada usa computador 2 e direção, leitura e celular 1 cada. A aplicação ou limpeza substitui o bloco de horas. A edição individual inspecionada não limpa a chave de contexto.
- Em 24 verificações do conversor da política 2, a saída do atalho digital foi igual à de computador 8 e celular 3. Ausência de horas, computador zero e computador 2 também geraram entradas idênticas entre si. A chave variada pode permanecer junto das etiquetas de direção frequente. O conversor distingue escritório explícito da queixa intermediária, mas `hasPrimaryOccupationalDemand` também aceita `campo_intermediario` e termos livres. `getDesiredClinicalCategories` permite então ocupacionais mesmo sem pedido específico. A primeira multifocal recebe uma exceção anterior a esse teste.
- Manter a origem dos sinais antes que sejam reduzidos a etiquetas. Validar a equivalência entre interface da Torre, comandos do tablet, entrevista importada do PC e retomada. A entrada automática de teste não passou pela interpretação livre de observações, por uma sessão física ou pelo mapa.

**Linha de base.** Consulta em transação somente leitura das seis publicações do inventário. Em cada uma, 11 simulações de `startRecommendationConversation` com política 2, −2,00 nos dois olhos, ADD +2,00, loja equilibrada e sem orçamento, preferência ou mapa. As condições foram receita simples, atalho digital, digital 8 h e 3 h, digital intenso com queixa de perto, intermediário, escritório, direção 2 h e 6 h, uso variado, direção 6 h com intermediário e primeira multifocal com intermediário.

| Publicação | Ocupacionais com queixa intermediária isolada | Com a mesma queixa e direção 6 h | Primeira opção no segundo teste |
|---|---:|---:|---|
| Hoya com PRO LIFE | 2 de 3 | 2 de 3 | WorkStyle 3 |
| Essilor | 3 de 3 | 3 de 3 | Kodak Softwear |
| Haytek | 2 de 3 | 2 de 3 | Drive |
| Gamalab | 2 de 3 | 2 de 3 | Dynamic Work |
| Optilab | 3 de 3 | 3 de 3 | Kodak Softwear |
| OMEGALUX | 0 de 3 | 0 de 3 | OMEGALUX 4K |

O total de 12 em 18 nos dois cenários usa a categoria cadastrada. Inclui Drive, que é especializada em direção. A categoria isolada não resolve a finalidade. Acrescentar primeira multifocal à queixa reduziu a contagem para zero em 18. Escritório explícito retornou 12 ocupacionais, inclusive Drive, e nenhum resultado na OMEGALUX. Nas seis tabelas o atalho digital e a rotina de 8 h e 3 h produziram famílias, preços e pontos idênticos.

**Critérios para reteste.** A queixa intermediária deve favorecer D2 nas progressivas de uso geral, com ou sem primeira multifocal. Preservar longe quando necessário. Com escritório exclusivo, conferir distância e excluir Drive e RoadPilot. Ao substituir a duração sugerida por horas reais, preservar a origem e não duplicar o benefício. Ao trocar apenas a preferência comercial, a necessidade funcional permanece a mesma. Com relato de adaptação desconhecida, não criar queixa. Com ganho postural inequívoco, preservar o acesso intermediário e investigar D7. Esses resultados são metas para implementação posterior.

<a id="continuidade"></a>
## Etapa 3 · continuidade e evolução da lente anterior · diretrizes aprovadas em 15/12/2026

**Decisões 1A a 12A.** Ampliar a interpretação por IA com classificação no motor e resumo discreto ao vendedor. Intervir em conflitos ou ambiguidades relevantes. Satisfação opcional em quatro estados mesmo sem identificação do modelo. Com satisfação positiva, buscar ganho justificável e preservar continuidade, especialmente no topo. Com satisfação parcial, resolver a queixa preservando benefícios. Com insatisfação, admitir outra marca, desenho ou redução de categoria. Manter alternativas viáveis dentro do orçamento com aviso de concessões. Reiniciar a comparação de nível quando a finalidade mudar. Construir histórico de descontinuadas, distinguir preferência de troca e recusa de marca e admitir na Avançada o último par satisfatório e o atual problemático. Implementação pendente.

**Objetivo** — comparar o que o cliente usa na tarefa em questão com cada solução elegível. Registrar separadamente mudança de desenho, de composição e de condição comercial. O atendimento pode prosseguir sem identificar o produto e sem procurar uma compra antiga.

### 1. O que a Torre faz hoje

Leitura da Neosmart em `TowerEvaluationIntake.tsx`, `evaluation-case-input.ts`, `evaluation-policy.ts` e `lens-recommendation.ts`. No fluxo da política 2 há identificação por família e versão carregada. O seletor agrupa modelos por fabricante, inclusive fabricante desconhecido. Há experiência com multifocal, dificuldade de adaptação e satisfação com peso ou espessura. Essa satisfação se refere ao material. Falta um estado explícito de satisfação geral com o desempenho do par.

`listCurrentLensModels` combina perfil compartilhado por nome e metadados das ofertas. A resolução da referência ocorre antes do recorte por laboratório da rodada. Uma referência de outra versão ausente do catálogo pode ficar sem efeito. O motor tenta identificar três níveis comerciais. Para a referência atual desconhecida, pula o ajuste. Ao classificar um candidato sem posição reconhecida, pode usar o nível intermediário por padrão.

| Publicação consultada | Registros de família | Com nível e fabricante preenchidos | Sem ambos |
|---|---:|---:|---:|
| Hoya com PRO LIFE | 25 | 2 | 23 |
| Essilor | 31 | 29 | 2 |
| Haytek | 12 | 0 | 12 |
| Gamalab | 38 | 10 | 28 |
| Optilab | 38 | 33 | 5 |
| OMEGALUX | 3 | 0 | 3 |
| Total | 147 | 74 | 73 |

Essa contagem inclui famílias de todas as categorias e uma família sem oferta. Preenchimento não assegura identificação correta. Gamavision 4K continua associada a Vision Plus 4K. Hoya reconheceu Argos HD e SYNC III. O fato de um nome estar no seletor não garante comparação de evolução.

No fluxo sem mapa ensaiado, `applyCurrentLensUpgradePreference` ajusta a pontuação quando há referência com nível. Soma 12 por degrau comercial acima, subtrai 40 abaixo, subtrai 4 da mesma família e soma 2 a outra de mesmo nível. Se restar alguma candidata do mesmo nível ou superior, retira as inferiores. Economia ou recusa de premium pode desativar o ajuste. Informar um valor de orçamento sozinho não produz essa exceção. A opção de trocar marca filtra por outro fabricante reconhecido quando encontra alternativas. Sem alternativa confirmada pode manter a marca atual. Esses ajustes não distinguem satisfação global, benefício específico, geração ou troca de finalidade.

### 2. Evidência experimental

Consultas em transação somente leitura. Simulações locais por `startRecommendationConversation`, política 2, −2,00 esférico em ambos, ADD +2,00, usuário de multifocal, loja equilibrada sem preferências, mapa ou observação. Foram 43 execuções com publicações completas e 15 com recortes em memória. Sem chamada a provedores de IA. Os preços são do par retornado no ensaio. Não representam uma sessão real da loja.

Nas seis tabelas, comparar sem modelo, com modelo, troca de marca, economia, queixa de perto e dificuldade alta com trocas informadas no formulário. Modelos usados em cada publicação, respectivamente, LifeStyle 4, XR Design, Top, Gamavision 4K, Unique Infinite e OMEGALUX 4K na ordem da tabela acima. Controles extras com Argos HD e seis variações na Essilor. A política de tela pode suprimir informações de trocas. Não interpretar os ensaios como teste de satisfação positiva ou negativa, que ainda não existe como campo geral.

| Controle | Resultado observado | Teste para a nova regra |
|---|---|---|
| LifeStyle 4, Haytek Top e OMEGALUX 4K | Informar a família deixou as três opções, preços e pontos iguais à base em cada catálogo. Trocar marca também não alterou essas respostas | Distinguir modelo identificado sem nível de modelo ausente e avisar se não houver outra marca confirmada |
| Gamavision 4K | De três alternativas restou só a própria 4K, de 25,72 para 21,72. A troca de marca manteve a mesma opção | Corrigir a identidade antes de usar nível e fabricante. Não anunciar troca inexistente |
| Optilab, somente Network UHD e Unique Infinite | Sem referência ambas chegaram a 22. Informar Unique Infinite elevou Network a 24 e reduziu Infinite a 18 | Evitar premiar a troca de nome. Network está abaixo de Infinite na sequência Kodak aprovada |
| Essilor, Comfort Max e Comfort ou Liberty 3.0 e Liberty | Nos dois recortes com a versão digital como atual, a tradicional apareceu sozinha com 25 pontos contra 23 sem referência | Preservar as gerações na comparação e identificar eventual perda mesmo com mesmo preço |
| Essilor, novo par de escritório | No recorte com XR Design, RoadPilot, Immersia, Interview e Softwear, sem lente anterior vieram Softwear, Interview e Immersia Mid. Informar XR Design deixou só RoadPilot a R$ 989. Economia voltou a trazer as três de escritório | Não aplicar hierarquia de uso geral a outro par. Excluir direção das escolhas de escritório antes da comparação |
| Essilor, apenas XR Design e Comfort Max, orçamento R$ 2.200 | Sem modelo vieram Comfort Max R$ 2.009 e XR Design R$ 5.559. Ao informar XR Design restou só XR Design. Em economia reapareceu Comfort Max a R$ 1.979 em outra composição | Reter alternativa viável dentro do orçamento e explicar a concessão. Revalidar composição antes de comparar preço |
| Referência de XR Design com versão ausente simulada | Mesmas opções, preços e pontos da base sem modelo | Preservar histórico identificável sem habilitar ofertas antigas para venda. Não adivinhar a geração pelo texto |

### 3. Identificar o par de referência

1. Perguntar sobre o par que o cliente usa para a mesma tarefa, se souber. Um óculos de leitura antigo não fixa o nível mínimo de uma nova multifocal. Se o atual falhou e o anterior funcionava, na Avançada usar o último satisfatório como comparação positiva e o atual para investigar a falha. Na convencional aproveitar o relato espontâneo sem exigir busca ou comparação de armações.
2. Distinguir quatro situações. Sem referência, usar receita e perfil. Com apenas tipo ou marca, aproveitar experiência e preferências. Com família e geração seguras, comparar apenas diferenças documentadas da família. Com variante, material e tratamentos confirmados, comparar cada componente separadamente. Não completar o desconhecido por preço ou proximidade textual.
3. Resolver modelo por origem, geração e variante. Se a edição mudou, aceitar correspondência inequívoca revisada. Uma referência histórica identificada pode informar o perfil mesmo fora dos produtos ativos. Só vender ofertas instaladas, ativas, disponíveis e compatíveis. A compra registrada não comprova que seja o par usado.
4. Se a finalidade do novo par diferir, preservar somente preferências pertinentes, como um tratamento apreciado que seja compatível. Não transferir nível mínimo de preço ou desenho entre usos. Registrar necessidade de confirmação se a pessoa quer um único par para tarefas incompatíveis.

### 4. Experiência anterior no atendimento

Proposta de um controle opcional em Experiência anterior quando houver uso de óculos, inclusive sem modelo identificado. Pergunta “Como está a visão com esses óculos?” com quatro respostas, satisfeito, em parte, insatisfeito e não informado. Iniciar em não informado. Aproveitar a queixa e os detalhes de adaptação já previstos. A resposta sobre peso permanece independente. Primeira multifocal ainda permite experiência com visão simples, sem presumir experiência prévia com progressivas.

| Estado | Convencional | Avançada |
|---|---|---|
| Satisfeito | Procurar evolução com ganho pertinente e preservar a configuração satisfatória como referência. Sem ganho demonstrável, favorecer continuidade. No topo, buscar melhoria específica quando necessária | Preservar o que funciona. Apresentar continuidade se tecnicamente adequada |
| Em parte | Tratar a queixa localizada preservando benefícios conhecidos. Admitir outra variante da mesma família | Comparar por tarefa, investigar montagem e explicar possíveis concessões |
| Insatisfeito | Liberar troca de marca, nível ou desenho. Não insistir na mesma configuração sem motivo que explique o que mudou | Investigar falha e última solução satisfatória. Admitir nova montagem ou adiamento quando pertinente |
| Não informado | Com referência comparável, procurar evolução comercial conforme 5B. Sem bloquear continuidade e sem prometer ganho técnico sem evidência | Usar apenas fatos conhecidos. Não presumir sucesso, fracasso ou necessidade de subir de nível |

**Pedidos explícitos.** “Quero repetir” prioriza a mesma composição se ainda compatível. Distinguir repetir o desenho de repetir o par completo. “Prefiro outra marca” permite manter a atual como reserva identificada. “Não quero essa marca” exclui a marca para o novo pedido. Se não houver alternativa confirmada, explicar a limitação. Separar marca comercial, fabricante e laboratório. Se há conflito com dado estruturado, pedir esclarecimento ao vendedor antes de aplicar a interpretação.

### 5. Comparar sem confundir preço e benefício

Para cada alternativa, registrar finalidade comparável, nível dentro da linha quando conhecido, ganho documentado, característica preservada, possível perda, incerteza e diferença de preço entre composições comparáveis. Preço pago anos atrás não é preço de reposição atual. Usar a seguinte descrição na explicação do vendedor.

| Situação | Forma de apresentar |
|---|---|
| Mesmo desenho e configuração identificada | Continuidade. Receita ou armação nova pode alterar o resultado |
| Mesmo desenho com AR melhor para os reflexos relatados | Continuidade do desenho com melhoria de tratamento |
| Outra variante resolve o problema e preserva o essencial | Ajuste de variante com benefício específico. Exemplo de Urban para Indoor, conferindo a importância de longe |
| Categoria superior com ganho pertinente | Evolução de desenho. Explicar a tarefa beneficiada e a eventual concessão |
| Categoria superior sem diferencial demonstrável | Evolução comercial apenas. Não afirmar maior conforto ou campo pelo nome |
| Nível menor com benefício mais adequado ou melhor preço | Alternativa com redução de categoria. Explicar ao vendedor o que se ganha, o que pode ser perdido e o que permanece desconhecido |
| Outra marca ou geração sem correspondência segura | Comparação por tarefa. Não afirmar superioridade, equivalência ou perda sem evidência |

**Casos de fronteira.** OMEGALUX 4K e PRO LIFE VI têm referência direta de desenho. A relação PRO LIFE VI com LifeStyle 4 é comercial. Uma não estabelece a outra. MySelf e Profile compartilham nível, com processos e diferenças de uso. A migração de uma lente personalizada para outra sem os parâmetros anteriores merece aviso mesmo que a nova seja mais cara. Manter uma opção viável dentro do orçamento quando existir. A seleção das três posições pertence à etapa 5.

### 6. Como as observações chegam à indicação

O fluxo normal de `TowerEvaluationIntake.tsx` envia a observação preenchida ao MB Optical pela rota `/api/tower/v1/web/ai`, comando `interpret-lens-observation`. Em `src/lib/actions/gemini-narratives.actions.ts` do MB Optical, o interpretador tenta OpenAI quando configurada e pode usar GLM. O pedido ao provedor inclui o texto, a entrada atual do motor e os laboratórios disponíveis. Em modo de simulação da Torre existe interpretação local. Sem texto, a etapa de interpretação é dispensada. Uma resposta inválida ou conflito pode interromper a geração para revisão pelo vendedor. A seleção continua no motor da Torre.

Hoje a resposta estruturada contempla categoria, laboratório, perfil de orçamento, alguns benefícios e pedidos de foto ou azul. A satisfação global, o par de referência, os aspectos a preservar e as nove dimensões não estão integralmente representados. A interpretação ampliada foi aprovada na etapa 2 e ainda precisa ser desenvolvida.

**Proposta** — extrair afirmações explícitas com o trecho que as sustenta, identificando par atual, antigo e desejado, tarefa, polaridade, satisfação, benefício preservado, dificuldade e pedido. Respeitar a informação estruturada e a negação. Não converter um nome incerto em código de produto. Reduzir o contexto enviado ao provedor ao necessário para a interpretação. Manter a decisão de elegibilidade, o preço e a classificação no código. Em falha, permitir revisar e registrar manualmente o conteúdo relevante antes de seguir, sem ignorar uma possível recusa.

Exemplo de teste futuro. “Com a anterior eu lia bem. Na atual gosto do computador, mas perdi a leitura. Não quero trocar de marca.” Registrar a anterior como referência positiva de perto, preservar D2 da atual, melhorar D3 e manter a marca se identificada. Não concluir que o cliente gostava de tudo na anterior. Se ele também marcou trocar marca na tela, esclarecer o conflito. Nenhuma observação real foi enviada a uma IA nesta pesquisa.

<a id="equilibrio"></a>
## Etapa 4 · equilíbrio técnico e comercial · diretrizes aprovadas em 15/12/2026

**Decisões 1A a 7A.** Na convencional, usar o perfil econômico da loja quando faltarem sinais pessoais, reduzir com histórico e retirar com orçamento ou preferência de investimento. Flexibilidade normal de até 15% e excepcional até 30%, por benefício justificado. Permitir teto absoluto identificado pelo vendedor ou nas observações. Preservar pelo menos uma solução adequada dentro do valor quando existir. Em economia, buscar o menor preço adequado sem ultrapassagem automática. Investir por benefícios exige ganho demonstrável. Estrelas só entre alternativas de adequação semelhante.

**Decisões 8C, 9A, 10B e 11A.** Combinar laboratório e família com influência total limitada, a calibrar. Zero estrela é última preferência. Se o laboratório rígido atender adequadamente e couber nas condições do cliente, conservar seu alvo e garantir lugar à vantagem técnica externa decisiva. Se o orçamento tornar o alvo inviável e outro laboratório tiver solução adequada no valor, permitir que o outro assuma o alvo. Estas regras prevalecem sobre a ordem de desempate sugerida no levantamento original.

**Histórico das decisões 12A e 13A.** Margem financeira permanece fora da classificação. A reserva de uma alternativa financeira e a retirada de resultados técnicos acima do teto da apresentação avançada foram substituídas pela decisão da etapa 5. Distinguir a avaliação técnica de uma proposta de venda.

**Decisão central.** Na convencional, identificar soluções adequadas à finalidade e às necessidades antes de aplicar os interesses da loja. Preservar a solução que melhor atende à queixa e a alternativa viável no orçamento. Na Avançada a ordem independe de qualquer interesse comercial e do valor disponível.

### 1. Como funciona hoje na Neosmart

Leitura de `src/lib/server/lens-recommendation.ts`, `src/lib/ai-suggestion-config.ts`, `src/lib/tower/recommendation-operations.ts`, `TowerCommercialConfiguration.tsx) e `AiSuggestionConfigPanel.tsx`. A configuração local e os laboratórios rígidos chegam à rota de recomendações. A análise abaixo refere-se à rodada inicial, sem mapa.

| Fator | Regra observada | Consequência |
|---|---|---|
| Preferências de laboratório e de família por categoria | Cada uma soma (estrelas − 3) × 5. De zero a cinco estrelas, os ajustes são −15, −10, −5, 0, +5 e +10. Sem correspondência, zero ponto | Duas preferências máximas somam 20 pontos. Uma opção com dois zeros explícitos perde 30. A diferença possível é 50 pontos. Zero não é proibição |
| Identidade comercial | Laboratório por versão, depois nome. O editor local cadastra nomes de famílias como marcas. A correspondência procura termos no nome e rótulo da oferta e escolhe o maior peso encontrado | Comfort pode atingir Comfort Max. Precise pode atingir Precise Next. Uma preferência específica menor pode ser encoberta |
| Perfil de investimento da loja | Componente de perfil com influência integral sem pistas, 60% com referência de lente ou índice anterior, 20% com valor informado e zero com preferência de investimento individual explícita ou modo fora do intermediário | A redução se aplica ao perfil. Laboratório e família continuam pontuando independentemente |
| Tecnologia e estética da loja | Até 1,5 ponto em cada eixo antes do fator de perfil. Tecnologia considera marcadores e termos no nome. Estética depende também do índice, grau e informação pessoal | Evitar atribuir benefício óptico ao nome 4K, Digital ou ID. A preferência estética do cliente deve prevalecer |
| Faixa relativa de preço | Percentis 33 e 66 por grupo comparável. O motor toma a menor composição por família, material, índice e grupo de recursos. Economizar e premium podem variar de −5 a +5 pela posição do preço. Equilíbrio favorece o centro | Uma oferta pode mudar de faixa ao trocar o catálogo. “Investir por benefícios” pode favorecer preço alto por si só |
| Valor informado | O alvo usa o preço final do par. Até o alvo +6, acima e até 115% +4, até 130% −2, até 150% −8, acima de 150% −16 | Penalidade finita. A diferença de 22 pontos entre as extremidades pode ser absorvida por outras bonificações |
| Laboratórios rígidos | Até dois. A melhor opção desse recorte vira alvo se houver. A rodada ampla busca outra opção mais cara e uma alternativa. Se nenhuma mais cara for encontrada, a função pode apresentar apenas o alvo | Há risco de ocultar opções mais acessíveis. Sem opção elegível no recorte, há retorno ao catálogo permitido |
| Ordem de apresentação | Mesmo sem laboratório rígido, uma preferência forte superior à da segunda opção pode inverter as duas primeiras | Registrar a posição original, a posição mostrada e o motivo. A primeira exibida pode ter menor pontuação |
| Margem e comissão | Não foi identificado uso direto de custo, lucro ou comissão na soma de pontos inspecionada | Pesos configurados pela loja não demonstram rentabilidade. Ausência de custo não significa custo zero |

### 2. Evidências em simulação

Consulta somente leitura das publicações já inventariadas. Simulações locais com `startRecommendationConversation`, política 2, −2,00 esférico em ambos, ADD +2,00, sem referência anterior, rotina, mapa, solicitação de laboratório ou observação. Preços por par. Configurações hipotéticas em memória. Não representam a política da loja 1 ou vendas. As pendências de equipamento e cadastro continuam presentes. Tratar resultados como diagnóstico do comportamento atual.

- **72 execuções** — seis publicações separadas, três perfis econômicos da loja, quatro situações do cliente (sem informação, R$ 1.500, economizar, investir por benefícios). Tecnologia e estética médias. Com investimento individual explícito, os extremos de perfil econômico produziram os mesmos nomes, preços e pontos nos seis catálogos em cada preferência. Com R$ 1.500 sem escolha de investimento, mudar de loja econômica para premium ainda mudou a primeira família em quatro das seis publicações.
- **40 execuções exploratórias** — Essilor e Haytek juntas, dez configurações de pesos ou laboratórios rígidos para quatro situações (sem valor, R$ 1.000, mesmo valor com economia e mesmo valor com investimento por benefícios). Incluíram termos amplos simulados como Varilux. Para reproduzir o editor local, usar os controles por família a seguir.
- **40 execuções por família** — mesmos catálogos e situações, dez configurações incluindo famílias completas, pesos zero e cinco e acúmulo com laboratório. Para R$ 1.000 e “Investir por benefícios”, sem preferência vieram Precise R$ 939 (20,03), Network UHD R$ 1.019 (15,12) e Light R$ 959,88 (14,90). Com cinco estrelas para XR Pro, a XR Pro R$ 11.689 chegou a 25 pontos, primeira no cálculo e segunda na tela. Com cinco estrelas também para Essilor chegou a 35. O valor informado permaneceu R$ 1.000. Conferir o processo obrigatório de pedido antes mesmo da comparação de preços.
- **16 execuções isoladas** — quatro recortes e quatro condições por recorte. Com Go!, Light e Top, R$ 1.000 e investimento por benefícios, Light R$ 959,88 tinha 16,11 pontos e Top R$ 2.219,88 tinha 7. Cinco estrelas para Top elevaram sua nota a 17. Adicionando Haytek rígida, as três posições ficaram com Top a R$ 2.279,88, R$ 2.219,88 e R$ 2.519,88. Nenhuma Light ou Go! apareceu. Em controles de correspondência, cinco estrelas de Comfort e Precise também foram atribuídas a Comfort Max e Precise Next, respectivamente. Zero em Comfort levou sua nota de 23 para 8.

**Distribuição de preços observada.** Recorte de 48 rodadas com valor informado, formado pelas 18 de perfil com R$ 1.500 e 30 por família com R$ 1.000. Das 144 posições, 108 ficaram até o orçamento, 22 acima e até +15%, três acima de +15% até +30% e 11 acima de +30%. Todas as 48 tinham ao menos uma opção no valor. Em oito houve pelo menos uma opção acima de +30%. O teste rígido que perdeu a alternativa acessível pertence ao outro recorte. A amostra é dirigida e não estima a frequência nas lojas.

### 3. Ordem de decisão proposta

1. **Elegibilidade.** Partir das ofertas instaladas e ativas. Validar receita, finalidade, condições de fabricação e pedido, recusas e composição integral do preço. Nenhum peso comercial compensa uma condição obrigatória. Preservar confirmações e limitações conhecidas.
2. **Comparação por tarefa.** Separar soluções que resolvem a prioridade preservando os requisitos, soluções com concessão identificada e hipóteses pendentes. Um ganho é decisivo quando atende melhor a uma necessidade relatada, com evidência aplicável e sem perda de requisito indispensável. Um selo ou preço maior não basta.
3. **Orçamento.** Identificar a melhor composição adequada dentro do valor e mantê-la disponível antes de aplicar evolução, preferências e regras de apresentação. Se não existir, dizer isso ao vendedor e mostrar a diferença da alternativa adequada mais próxima quando o valor for flexível. Não remover tratamentos obrigatórios para caber.
4. **Continuidade.** Respeitar o pedido de repetição, a satisfação e a mudança de finalidade. Se o orçamento exigir redução de nível, explicar a concessão. Preço do par anterior e perfil da loja não determinam capacidade de pagamento individual.
5. **Desempate comercial.** Comparar opções de mesma finalidade, de atendimento semelhante à necessidade principal, com benefícios indispensáveis preservados, sem concessão relevante adicional e dentro da mesma condição de orçamento. Respeitar antes a preferência expressa do cliente. Aplicar prioridade comercial sem alterar a avaliação técnica. Se faltar evidência, explicitar a incerteza. Não anunciar equivalência óptica por empate.
6. **Conferência final.** Após ordenar e selecionar, confirmar que continuou visível uma solução dentro do orçamento quando existia e que a melhor opção para a queixa não desapareceu por preferência da loja. Evitar três variações de uma família quando escondem uma alternativa pertinente. Não exigir uma alternativa mais cara para mostrar as mais baratas. A composição das posições será detalhada na etapa 5.

### 4. Valor informado e intenção de investimento

Os percentuais abaixo são parâmetros propostos para teste. O campo atual representa uma referência flexível. Permitir indicar limite absoluto quando declarado, sem pergunta obrigatória adicional. “Tenho cerca de mil” indica referência. “Não posso passar de mil” indica teto. Resolver contradição antes de ampliar gastos. Trabalhar em centavos com o preço efetivo do par, incluindo tratamentos e serviços obrigatórios. Se o valor misturar armação e lentes, não atribuir o total às lentes sem esclarecer.

| Situação convencional | Para R$ 1.000 | Regra proposta |
|---|---|---|
| Até o valor | Até R$ 1.000 | Proteger a alternativa adequada que caiba, inclusive de categoria inferior |
| Flexibilidade usual | R$ 1.000,01 a R$ 1.150 | Pode virar recomendação principal por ganho específico e pertinente. Explicar acréscimo e manter opção no valor quando houver |
| Extensão excepcional | R$ 1.150,01 a R$ 1.300 | Alternativa adicional por ganho relevante demonstrado e abertura do cliente. Não substituir a melhor opção no valor |
| Distante do orçamento | Acima de R$ 1.300 | Fora da seleção automática convencional. Se nenhuma solução adequada couber, informar ao vendedor a mais próxima, sem apresentá-la como aceita. Nova faixa somente com anuência do cliente |
| Teto declarado | R$ 1.000 inclusive | Excluir ofertas acima do teto da proposta de venda. Se nenhuma couber, explicar a limitação e manter requisitos obrigatórios |

- **Economizar** — procurar menor preço entre configurações que preservam o necessário. Sem ultrapassagem automática quando há valor informado. Uma perda relevante merece aviso.
- **Equilíbrio** — exigir motivo para cada acréscimo. O ponto médio da tabela não demonstra melhor relação entre benefício e preço.
- **Investir por benefícios** — procurar ganho demonstrável. Com valor informado manter as mesmas faixas. Sem valor, não dar pontos só por ser mais caro.
- **Sem preferência pessoal** — usar o perfil econômico da loja para orientar o ponto de partida entre opções comparáveis quando faltar valor. Com valor, desativar a influência econômica da loja. Preferências de tecnologia e estética só entram em empate quando faltarem sinais pessoais correspondentes.
- **Avançada** — preservar as melhores soluções técnicas na ordem de mérito, mesmo quando todas excederem o orçamento. Mostrar o alerta somente ao profissional. Um limite declarado continua valendo para uma eventual proposta de venda.

### 5. Preferências da loja e exceções

| Regra | Proposta para o convencional |
|---|---|
| Estrelas | Manter 0 a 5 com 3 neutro e zero como última preferência, sem exclusão. Explicar o significado de zerar e distinguir de remover a configuração |
| Laboratório e família | Identificar a família exata por edição e geração. Usar primeiro a preferência de laboratório entre comparáveis e depois a de família como desempate. Evitar somar as duas ao mérito do produto. Revisar correspondências quando uma publicação substituir outra |
| Laboratórios rígidos | Preservar a prioridade de alvo entre opções adequadas dentro das condições do cliente. Se o recorte perder benefício decisivo, contrariar pedido ou esconder solução dentro do valor, ampliar a busca nas tabelas ativas e informar ao vendedor o motivo |
| Pedido de laboratório ou marca | Um pedido obrigatório restringe as alternativas. Uma preferência permite alternativa identificada. Recusa explícita impede substituição silenciosa. Se o pedido obrigatório conflitar com teto ou fabricação, sinalizar e aguardar revisão |
| Margem financeira | Manter fora da classificação nesta fase. Há custos desconhecidos e nenhuma regra aprovada para usar margem. Não deduzir lucro pelo preço. Eventual revisão futura exige custo completo, escopo e tratamento de desconhecidos |
| Transparência | Guardar classificação técnica, motivo comercial, valor de referência, diferença em reais, concessão e ordem mostrada. Ao cliente explicar benefícios, limites e preço. Ao vendedor mostrar também os motivos internos de ordenação |

### 6. Controles para reteste

- Testar o orçamento de R$ 1.000 nos limites exatos e um centavo acima de R$ 1.000, R$ 1.150 e R$ 1.300. Repetir com teto e com economia. Testar preço incompleto, zero, valor ausente e orçamento incluindo armação.
- Alterar somente as estrelas de Top, XR Pro, Comfort e Precise. Verificar a família exata, o preço integral, a proteção do orçamento, a ausência de ganho técnico inventado e a manutenção da alternativa pertinente após a apresentação.
- Inverter os laboratórios rígidos e retirar equipamentos obrigatórios. Confirmar que nenhuma candidata inviável reaparece. Com laboratório solicitado pelo cliente, não substituir silenciosamente. Sem opção mais cara, manter alternativas úteis de menor preço.
- Repetir o caso XR Design anterior e Comfort Max com R$ 2.200. Preservar a alternativa acessível quando compatível. Na Avançada variar perfil econômico, estrelas, custos e rigidez sem mudar a classificação técnica.
- Verificar que retirar uma oferta cara sem relação com a tarefa não muda a avaliação de benefício das restantes. Separar preço relativo de evidência óptica. Ensaiar com e sem mapa antes de liberar.

<a id="selecao"></a>
## Etapa 5 · seleção e justificativa das indicações · decisões de 15/12/2026

**Finalidades distintas.** A convencional apoia a venda de soluções adequadas e permite ao lojista considerar prazo, confiabilidade da fabricação, suporte e condições negociadas com o laboratório. O vendedor conduz a conversa. A Avançada investiga a necessidade técnica e preserva o resultado desse exame. Ambas passam pela conferência do vendedor antes de aparecer na tela do cliente.

**Histórico.** A rodada final substitui o destaque público da segunda opção, a comparação automática de preços, a apresentação automática e a reserva de uma posição financeira na Avançada. Permanecem os critérios de elegibilidade e a proteção do orçamento na convencional. A análise do comportamento anterior está nas seções 1 e 2.

### 1. Percurso atual entre o motor e as telas

- Na Neosmart, `src/lib/server/lens-recommendation.ts` elimina repetições por `configKey`. A seleção comum de três preserva o primeiro colocado, procura tratamento pedido e, quando pertinente, alternativa incolor. Busca economia e evolução na mesma categoria, até seis pontos abaixo da primeira, com restrições de índice e orçamento. Depois tenta diversificar laboratórios e produtos. As passagens finais não repetem todas as condições iniciais. Se a entrada já tiver até três itens, a função de diversidade pode devolvê-los diretamente.
- Na apresentação comum, os papéis internos de âncora, alvo e alternativa seguem a posição. Uma preferência forte pode inverter os dois primeiros. Sem inversão, o primeiro classificado recebe o papel de âncora e o segundo recebe o de alvo. Uma opção única também pode ficar como âncora. Com laboratório rígido, o alvo vem do recorte, procura-se uma opção mais cara antes dele e outra livre depois. Na ausência de opção mais cara a função pode apresentar só o alvo.
- `TowerEvaluationIntake.tsx` calcula o comparativo, salva as indicações e solicita os argumentos de venda em seguida. O comparativo em `src/lib/recommendation/lens-comparison.ts` já possui diferenças par a par, recursos e preço. A narrativa é vinculada por chave da composição. O fluxo aguarda a tentativa de geração antes de enviar a apresentação. Sem narrativa válida pode seguir com as ofertas.
- O portal do tablet em `electron/tower-tablet-evaluation-portal.cjs` apresenta abertura, argumentos, avisos de grade e tratamento, origem e valor. Na tela do cliente, `GazeHeatmapLab.tsx` usa as três primeiras na ordem recebida e numera os cartões. Mostra produto, tratamento, preço e, quando disponíveis, narrativa e geometria. O texto público pode recorrer ao argumento do vendedor após filtragem. Separar explicitamente os textos dos dois públicos na implementação.

### 2. Evidência dos ensaios

Foram 120 execuções locais com `startRecommendationConversation`, consulta somente leitura, política 2, −2,00 em ambos, ADD +2,00, perfil equilibrado, sem mapa, preferências por estrelas ou observações. A aplicação das condições de tela foi conferida pelo código e pelas respostas do motor. Não houve atendimento físico, chamada a IA de vendas ou verificação de pixels do tablet. Resultados descrevem o comportamento anterior à implementação das etapas 1 a 5.

**96 execuções nas publicações completas.** Cada publicação foi usada separadamente como catálogo único, com e sem o próprio laboratório rígido. Oito cenários por condição, incluindo receita simples, escritório, foto desejada, valores de R$ 500, R$ 1.000, R$ 1.500 e R$ 2.500, além de perto com R$ 1.500. A rigidez com um laboratório único isola o efeito da estratégia de apresentação.

| Resultado | Comum | Rígido |
|---|---:|---:|
| Rodadas sem ofertas | 1 | 1 |
| Rodadas com duas ofertas | 3 | 0 |
| Rodadas com três ofertas | 44 | 47 |
| Rodadas com repetição de família | 0 | 39 |
| Rodadas com três ofertas da mesma família | 0 | 16 |

Repetir uma família pode ser útil quando resolve uma escolha real. Nas 44 trincas comuns, em 14 o primeiro preço era menor que o segundo. Não assumir que o primeiro produto é o de maior investimento. A ausência de opções ocorreu na OMEGALUX para escritório. Amostra dirigida, sem estimativa de frequência nas lojas.

**Orçamento.** Em 60 rodadas com valor, 67 das 180 posições ultrapassaram o alvo. Em 53 dessas 67 faltou o marcador numérico que a tela usa para calcular o excedente. O motor emite o marcador quando o bônus de preço é positivo, o que pode omitir justamente os excessos maiores. Em 23 rodadas havia opções dos dois lados do orçamento. Em dez, ao menos uma ultrapassagem detectável já bastava para acionar o título global de que nenhuma opção atendia integralmente aos filtros. A combinação com rejeição de mapa também exige análise por opção.

Exemplo Essilor com R$ 1.000, sem rigidez. Precise R$ 939, Network UHD R$ 1.019 e Liberty R$ 1.189. A lógica atual reconhece R$ 19 acima, perde o aviso de R$ 189 e generaliza o problema da lista. O ensaio avalia o aviso. A Liberty acima de 15% ainda precisaria passar pelos critérios de exceção da etapa 4.

**15 controles de oferta e finalidade.** Doze execuções com uma, duas ou três OMEGALUX 1,56 Easy Clean, sem valor ou com R$ 2.300, com e sem rigidez. Sem orçamento, com 4K R$ 3.778, Digital R$ 2.160 e IN R$ 1.090, o rígido devolveu apenas a 4K porque não havia opção mais cara. Duas execuções só com Haytek Light trouxeram uma alternativa na seleção comum e três no rígido, inclusive AR Verde, AR Azul e material com filtro azul. O controle Hoya rígido de R$ 1.500 revelou duas Amplus HD de R$ 1.293 com nomes de tratamento exibidos iguais.

**Seis controles de tratamento.** A expressão de tratamento embutido de No-Risk reconhece também o nome simples como No-Risk BlueControl. A publicação Hoya com PRO LIFE tem 70 rótulos terminados em No-Risk, todos com tratamento embutido e sem sinalizador positivo de BlueControl. Testadas separadamente Amplus HD PNX 1,53 incolor No-Risk e No-Risk BlueControl, sem preferência, com recusa e com pedido de azul. Na recusa, a versão com filtro saiu e a simples permaneceu com o nome incorreto de BlueControl. Corrigir a identificação na origem antes de gerar explicação. Não inferir que as 70 foram todas apresentadas ou testadas individualmente.

**Nove controles multimarcas.** Essilor e Haytek juntas, queixa de perto e valores de R$ 1.000, R$ 1.500 e R$ 2.200, em cada caso sem rigidez, com Haytek rígida e com Essilor rígida. Para R$ 2.200, Haytek rígida apresentou Comfort R$ 2.009, Top R$ 1.859,88 e Precise R$ 939. Com Essilor rígida apareceram Precise Next R$ 1.099, Precise R$ 939 e Precise Next R$ 939. Os preços sozinhos não estabelecem vantagem em perto.

### 3. Seleção aprovada para a convencional

**Escolher antes de ordenar.** Registrar para cada opção identidade completa, finalidade, benefício sustentado, preservação, concessão, preço integral do par e situação de pedido. Definir uma única recomendação principal por identidade da composição, independente da posição. Antes de reduzir a lista, validar a grade, recusas, processo, alvo financeiro e necessidades do cliente conforme as etapas anteriores. Manter os avisos de grade conservadora já aprovados.

| Função | Pergunta que a opção responde | Quando merece uma posição |
|---|---|---|
| Principal | Qual solução a loja deseja oferecer e por quê? | Atende ao essencial, resolve a prioridade e respeita as condições comerciais aprovadas |
| Referência de maior investimento | O que justifica investir mais? | Preferir uma opção mais cara com diferencial real, dentro das condições financeiras aprovadas. Se faltar, aceitar outra diferença útil |
| Alternativa consultiva | Há outro caminho que o cliente talvez desconheça? | Pode orientar economia, continuidade, marca, tratamento, tecnologia, índice ou segundo par com finalidade complementar |

1. Selecionar o alvo adequado do laboratório rígido quando aplicável. Se o recorte falhar na finalidade, requisito ou orçamento, buscar fora dele conforme 11A. Uma opção identificada como inviável não é alvo.
2. Reservar a alternativa adequada dentro do valor se o alvo o ultrapassar. Reservar a vantagem técnica decisiva externa ao rígido conforme 10B. Se a mesma composição atender a duas funções, apresentá-la uma vez. Se houver teto, a vantagem externa acima dele permanece apenas como informação interna. Com orçamento flexível, aplicar também os limites aprovados.
3. Usar posições livres para diferenças que mudam a decisão, incluindo economia, continuidade, mudança de desenho ou tratamento desejado. Rever a prioridade se uma alternativa resolver um requisito que o alvo não atende. Uma solução incompatível não se torna adequada por ocupar o terceiro lugar.
4. Agrupar ofertas que só mudam de tabela ou nome comercial sem diferença pertinente demonstrada. Preservar a origem e as condições de pedido no detalhe do vendedor. Não juntar gerações distintas só por perfil compartilhado. Repetir uma família se a diferença de material, tratamento ou variante for importante e explicável. Até duas configurações da mesma família na primeira apresentação, salvo comparação específica pedida pelo cliente.
5. Comparar cada opção com a principal. Se uma solução custa mais, não preserva nenhum benefício adicional conhecido e não atende a pedido específico, não usá-la como referência de preço. Informação insuficiente não autoriza dizer que produtos são iguais. O vendedor pode consultar outras composições fora da apresentação inicial.
6. Rever toda a seleção depois da ordenação. Proteger teto, solução dentro do valor, vantagem externa decisiva permitida, tratamento exigido, identidade e preço. Nunca retirar uma alternativa adequada só porque falta outra mais cara.

**Limite da alternativa consultiva.** Uma preferência admite contraproposta com benefício explicável. Uma recusa explícita continua valendo. Diante de sensibilidade à luz e recusa de foto, por exemplo, sugerir ao vendedor investigar uma experiência anterior. Só liberar foto se o cliente reconsiderar a recusa. Um segundo par de escritório deve ser identificado como complementar e nunca substituir silenciosamente o par de uso geral. Não sacrificar a alternativa dentro do orçamento ou a vantagem externa já garantida para incluir uma sugestão extra.

### 4. Ordem e informação por público

| Quantidade | Apresentação convencional |
|---|---|
| Três | Principal sempre no meio, inclusive se for a mais cara. Primeira como referência de maior investimento quando pertinente ou outra comparação útil. Terceira consultiva. Mesma importância visual para as três |
| Duas | Principal primeiro, depois a outra solução. Diferença de preço disponível sob demanda |
| Uma | Principal única com justificativa e eventuais conferências. Nenhuma necessidade de opção mais cara |
| Zero | Distinguir ausência de fabricação, conflito com condições obrigatórias, pendência de confirmação e ausência de oferta dentro do teto. Orientação interna antes de nova busca. Limpar as ofertas anteriores da sessão |

**Tablet do vendedor.** Nos dois modos o resultado abre primeiro no tablet. O funcionário confere e toca em “Apresentar ao cliente”. Na convencional, identificar o alvo internamente, com motivo curto e alertas pertinentes. Reservar o orçamento e os desvios ao funcionário. Manter argumentos, origem, detalhes e consulta a outras opções elegíveis em segundo plano, sem exigir navegação para apresentar.

**Aprendizado e autonomia.** O fluxo inicial deve ser executável por hábito em segundos. Para a estreia, a proposta é manter a consulta já aprovada e adiar a troca manual de opções, inclusive do alvo. Reavaliar com experiência de uso nas lojas. Não há prazo de liberação automática ou permissão definitiva aprovada.

**Tela do cliente.** Exibir produto, variante, índice, tratamento, preço total do par e argumento pertinente. Na convencional, mesma importância visual, tamanho, tipografia e tratamento de cor. Sem selo, título de recomendação, pré-seleção ou destaque do alvo. Omitir orçamento, enquadramento nas faixas, estimativas, alertas financeiros, preferências comerciais e notas internas.

**Comparação por iniciativa do vendedor.** Não calcular diferenças visíveis automaticamente na apresentação inicial. Ao comparar duas opções escolhidas na conversa, mostrar a diferença entre os dois totais, sem tomar o alvo comercial como referência fixa ou revelar o orçamento. Proposta de interação a validar na interface.

**Avançada.** As melhores lentes elegíveis permanecem em ordem exclusivamente técnica, com a primeira colocada na primeira posição mesmo que seja a mais barata. Sem reserva financeira, âncora, alvo comercial ou reordenação por preço. Mesmo se todas superarem o orçamento, manter o resultado técnico e alertar somente o vendedor. Não converter automaticamente a avaliação em uma proposta de venda acima do limite declarado. A entrevista permanece no PC. Havendo opções elegíveis, apresentá-las mesmo quando a montagem merecer investigação, com orientação adicional de conferência. Sem elegibilidade, explicar o impedimento.

### 5. Justificativas que podem ser conferidas

- Gerar antes da IA um resumo a partir dos fatos validados da composição. Usar a necessidade relatada, o benefício documentado, o que permanece, o que muda e a conferência pendente. Sem diferencial provado, apresentar a diferença objetiva de material, tratamento ou preço sem prometer melhora. Não transformar uma rotina presumida em declaração do cliente.
- Calcular valores em centavos sobre o preço completo por par. O excedente sobre o orçamento fica no tablet. A comparação solicitada entre duas opções usa os preços das duas composições. Se o preço estiver incompleto, indicar pendência ao vendedor.
- Exemplo convencional com principal de R$ 1.019, orçamento aproximado de R$ 1.000 e alternativa de R$ 939. A principal fica R$ 19 acima do planejado. A alternativa economiza R$ 80 em relação à principal. Só recomendar o acréscimo se houver ganho pertinente. Com teto absoluto de R$ 1.000, retirar a opção de R$ 1.019 da proposta ao cliente.
- Exemplo de mudança de tratamento na mesma família. Haytek Light 1,56 com AR Verde a R$ 959,88 e com AR Azul a R$ 1.019,88 diferem R$ 60. A cor residual por si só não comprova filtragem. A configuração com filtro azul e AR Verde a R$ 1.259,88 tem outra composição. Explicar o componente que muda e respeitar a recusa.
- A IA pode redigir textos curtos a partir dos fatos aprovados. Não pode escolher o alvo, criar variantes, atribuir vantagens sem fonte ou alterar valores. Separar o texto público do argumento e das notas internas. Vincular cada resposta à composição e à revisão da sessão. Descartar narrativa antiga ou conflitante. Se a IA falhar ou demorar, manter o resumo local utilizável e a seleção inalterada. A redação deve ligar um relato específico a uma característica documentada e explicar a diferença útil. Sem conteúdo suficiente, mostrar fatos em lugar de frases genéricas. Preparar o texto em paralelo à conferência no tablet. Não substituir a narrativa diante do cliente durante a apresentação.

### 6. Aceitação antes de implementar

Testar zero, uma, duas e três alternativas. Incluir teto, orçamento flexível, economia, preço igual, dois benefícios na mesma composição, solicitação explícita, ausência de opção mais cara e duas preferências comerciais coincidentes. Verificar o cenário simultâneo de alvo rígido, vantagem externa e alternativa no valor. Repetir com e sem mapa e com IA indisponível. Conferir os dois públicos, troca de revisão e retomada. Usar o mesmo identificador da principal no cálculo, na gravação, no tablet e na tela do cliente. Conferir também a abertura exclusiva no tablet, a ausência de destaque e do orçamento no cliente, a comparação iniciada pelo vendedor e a ordem técnica avançada com todos os itens acima do limite. A referência interna da convencional não pode vazar para a tela pública.

Em memória, 12 controles lógicos com perfis fictícios verificaram reserva de posições, teto, economia, ausência de candidata, duplicatas, excesso de preço, opção inválida e separação da referência avançada. Esses controles não substituem a implementação nem validam a interface.

<a id="entrevista"></a>
## Entrevista avançada proposta

O vendedor pode entrar por “Indicação Avançada” e aproveitar os dados já preenchidos. Abrir perguntas conforme o problema. Os exemplos abaixo são possibilidades de roteiro, sem obrigar o cliente a responder a tudo.

| Sinal inicial | O que investigar | Como aproveitar |
|---|---|---|
| Várias tentativas sem adaptação | Lente atual, anterior, **melhor lente já usada**, tempo de uso, refações e o que mudou | Preservar a melhor experiência, mesmo que seja mais antiga ou de menor preço |
| Balanço, escadas ou laterais | Quando ocorre, movimentos da cabeça, troca de armação e curvatura | Investigar estabilidade, ajuste e montagem |
| Monitor desconfortável | Distância, altura, quantidade de telas, consulta a documentos e atendimento ao público | Distinguir foco de bancada, monitor, sala e uso geral |
| Precisa levantar o queixo ou os óculos | O que muda ao reposicionar os óculos, se escorregam e como assentam | Sugerir conferência da montagem antes de trocar de produto |
| Foco, fadiga ou diferença entre os olhos | Momento de início, distância e duração da tarefa | Indicar verificações profissionais quando necessário, sem diagnóstico automático |

**Exemplo de devolutiva** — o cliente passou por três multifocais e melhora a leitura ao erguer os óculos. Mostrar primeiro a conferência de ajuste, montagem e receita quando pertinente. Se ainda houver necessidade de produto, justificar o desenho, mostrar o que ele preserva e apontar os limites. Pode fazer sentido um segundo par específico ou nenhuma venda naquele momento.

**Acompanhamento futuro no PC** — distinguir adaptação completa, parcial e ausente. Registrar se resolveu com ajuste, montagem, desenho ou revisão de receita. Relacionar o desfecho à indicação e à versão das regras. Usar para auditoria supervisionada, sem alterar os pesos automaticamente.

<a id="catalogo"></a>
## MB Optical · propostas para a tabela de preços

Preservar a consulta rápida, sem exigir receita, entrevista ou sessão aberta da Torre. As ideias desta seção aguardam aprovação e priorização.

1. **Detalhes da oferta** — aproveitar a janela já aberta pelo preço. Acrescentar benefícios, desenhos, diferenciais e conferências de pedido. Exemplo disponível para consulta sem dados pessoais: LifeStyle 4i, três variantes, benefício da montagem individual frente à 4 e orientação ao vendedor.
2. **Comparar duas ou três ofertas** — alinhar índice, material, tratamento e unidade de venda antes de mostrar diferença de preço. Se as composições divergirem, destacar a diferença. Explicar o ganho de Daynamic Pro para Balansis Pro em estabilidade e de Balansis para LifeStyle em personalização da rotina.
3. **Filtrar por necessidade** — computador, leitura, direção, noite, estabilidade, amplitude, personalização, esporte e escritório. Manter os filtros opcionais e mostrar apenas possibilidades existentes no conjunto filtrado.
4. **Encontrar alternativas** — diante de um orçamento de outra ótica, mostrar opções semelhantes, econômicas e de evolução disponíveis na loja. Descrever o que se preserva, perde ou ganha. Não declarar equivalência óptica por preço, marca própria ou semelhança comercial.
5. **Linha de produtos** — navegar para cima ou para baixo dentro de famílias comparáveis. Explicar quando uma característica se perde mesmo subindo de preço.
6. **Treinamento no balcão** — oferecer explicação técnica e uma forma de conversar com o cliente. Exemplo de Stable View em linguagem simples: “Essa tecnologia procura reduzir a sensação de que o ambiente se movimenta quando você vira a cabeça.”
7. **Histórico de vendas** — recuperar família, variante e composição da compra anterior quando disponíveis. Mostrar continuidade, alternativas e tecnologias a preservar. Não presumir satisfação pela compra.

Pontos de entrada atuais no MB Optical: [janela de detalhes](../src/components/catalog/PriceTableInterface.tsx), [filtros](../src/components/catalog/PriceTableFilters.tsx) e [consulta das ofertas ativas](../src/lib/server/price-table.ts).

<a id="arquitetura"></a>
## Arquitetura proposta e limites

Uma descrição reutilizável por fabricante, família, geração e variante, ligada às ofertas de cada edição. Exemplo: as 78 ofertas LifeStyle 4i compartilham a descrição da família. Tratamento, material, preço, grade e exceções continuam vinculados à oferta e à tabela aplicável.

| Compartilhar entre os produtos | Manter separado |
|---|---|
| Tecnologias, finalidades, limitações, parâmetros, variantes, fontes, explicações e posicionamento documentado | Algoritmo de indicação, pesos, regras de loja, dados do cliente e resultados individuais |

- Para cada atributo, guardar fonte, país, edição, página, data de revisão e grau de evidência. Distinguir característica desconhecida, convencional, favorecida e especializada. Separar dado do fabricante de interpretação comercial. Não somar várias tecnologias pelo mesmo benefício.
- Cobrir longe, intermediário, perto, estabilidade periférica, movimento, transição, visão binocular, postura, contraste e personalização. Tratar finalidade e necessidade separadamente.
- Na Torre, normalizar internamente o vocabulário e preservar o contrato atual. A distribuição estava em aberto na calibração. A [proposta de 16/12](#plano) detalha a cópia local versionada. Manter o motor local antigo do MB Optical fora desta etapa.
- No MB Optical, usar referências compactas nos filtros. Buscar os textos sob demanda, reaproveitar por família e carregar comparações só ao abrir. Medir tempo e volume da abertura antes e depois.
- Em cada tabela nova, reconciliar produtos, versões e ofertas. Revisar preços, grades, materiais, tratamentos, novidades e descontinuações. Reusar conhecimento confirmado quando o desenho permanecer o mesmo. Mudança de preço isolada não exige reclassificação.

<a id="hoya"></a>
## Hoya · pesquisa de dezembro de 2026

O inventário inicial de oito tabelas retornou 182 registros de famílias e 127 nomes distintos. A tabela Hoya Novembro 2026 tinha 24 famílias e 833 ofertas. A edição com PRO LIFE tinha 25 e 887, incluindo 54 da PRO LIFE VI. Não transferir automaticamente o desenho da Hoya à marca própria.

Fonte principal local: `F:\DOWNLOADS\HOYA 2026.pdf`, edição brasileira de novembro. Páginas 8–19 para controle de miopia e visão simples, 21–31 para progressivas, 33–35 para ocupacionais e 37–41 para especiais. Referências complementares da Hoya sobre [progressivas](https://www.hoyavision.com/br/produtos/lentes-progressivas/), [monofocais](https://www.hoyavision.com/br/produtos/lentes-monofocais/), [ocupacionais](https://www.hoyavision.com/br/produtos/lentes-ocupacionais/) e [MySelf](https://www.hoyavision.com/br/produtos/lentes-progressivas/hoyalux-myself/).

| Grupo oficial | Famílias e diferenças a preservar |
|---|---|
| Standard | Amplus HD tem Quick Focus. Argos HD acrescenta Quick Scan |
| Advanced | Daynamic Pro traz expansão de campo. Balansis Pro acrescenta Stable View e Auto Adjust |
| iD Premium | LifeStyle 4 e 4i têm harmonização e visão binocular 3D. A 4i incorpora parâmetros individuais de montagem |
| iD Premium+ | MyStyle V+ tem iDentifier. MySelf e MySelf Profile têm AdaptEase e visão binocular 3D. MySelf usa iDentifier e Profile oferece cinco desenhos |

**Variantes e exceções**

- LifeStyle 4 e 4i, 78 ofertas cada. Indoor favorece perto e intermediário, Urban alternância e Outdoor longe. A variante não aparece individualmente nos rótulos consultados.
- MySelf e Profile, 48 pares de ofertas correspondentes com mesmo preço base e marcadores de uso semelhantes. Profile Modern favorece transição, Adventure longe, Stable equilíbrio, Detail perto e intermediário, Expert perto e longe para usuários experientes. Primeira multifocal sozinha não seleciona Modern.
- WorkStyle 3, 25 ofertas. Close até 1 m, Screen até 2 m, Space até 6 m. WorkSmart Room, 15 ofertas. Versão 200 requer adição de +1,25 a +3,50 e 400 de +0,75 a +3,50. A grade conjunta não basta para escolher a variante.
- EnRoute progressiva e visão simples são especializadas em direção. Sportive progressiva e visão simples têm finalidade esportiva e alta curvatura.
- Visão simples inclui Pentax, Hilux prontas e surfaçadas esféricas, Nulux prontas asféricas, TrueForm e iDentity V+ individualizada. Separar desenho, índice e disponibilidade.
- VisuPro SYNC III 5, 9 e 13 têm assistências +0,57, +0,95 e +1,32 D. Confirmar a nomenclatura no pedido usando a página 38. Não escolher potência pelas horas de tela. MiYOSMART e iQ seguem a política específica de controle de miopia.

<a id="pendencias"></a>
## Hoya · decisões de 15/12/2026

Diretrizes para a futura implementação. A numeração se refere à rodada revisada após a criação do modo avançado.

| Item | Decisão |
|---|---|
| 1A | Evolução convencional de referência em oito níveis. Amplus HD → Argos HD → Daynamic Pro → Balansis Pro → LifeStyle 4 → 4i → MyStyle V+ → MySelf e Profile no mesmo nível |
| 2 | Segundo o usuário, os lojistas potenciais hoje não têm Hoya iDentifier. Não presumir acesso nem prometer personalização completa. Proposta a validar pelo processo de pedido local: favorecer Profile quando um dos cinco desenhos atender e conferir requisitos de MySelf e MyStyle V+ sem exclusão automática |
| 3A | Sem rotina conhecida, sugerir LifeStyle Urban ou MySelf Profile Stable e explicitar que são opções equilibradas por falta de dados |
| 4A | Preservar benefícios mesmo pulando níveis. Exemplo de 4i Indoor para Profile Detail quando o intermediário for importante |
| 5A | Motorista profissional com par único pode receber EnRoute, Outdoor ou Adventure |
| 6A | Priorizar Sportive somente com finalidade esportiva ou armação de alta curvatura |
| 7B | Perguntar a maior distância de trabalho só na Avançada para escritório. Opções de 1, 2, 4, 6 m ou desconhecida |
| 8A | Na SYNC III sugerir a família e deixar a intensidade para confirmação profissional |
| 9A | No convencional buscar evolução. Quando inviável pelo orçamento, permitir opção inferior com aviso ao vendedor |
| 10C | Entre famílias de categoria semelhante, priorizar o laboratório preferido da loja no convencional, mantendo elegibilidade e recusas. Na Avançada ignorar os pesos comerciais |

### Medidas da armação · rodada de sete decisões de 15/12/2026

| Item | Diretriz |
|---|---|
| 1A | Permitir indicação preliminar sem medidas. Exigir as medidas pertinentes para concluir a análise avançada da combinação com a armação escolhida |
| 2A | Permitir medir e comparar óculos anteriores, atuais e nova armação quando disponíveis, inclusive se comprados em outra loja |
| 3A | Permitir comparar armações candidatas para a mesma receita, mantendo cada conjunto de medidas associado à armação correspondente |
| 4A | Solicitar medidas laterais quando a personalização ou a investigação justificar |
| 5 | Priorizar nova medição rápida. Na convencional, proposta de aproveitar medidas conferidas da mesma sessão, cliente e armação, sem buscar ou comparar óculos anteriores |
| 6A | Aceitar captura pela Torre ou entrada manual pelo profissional |
| 7A | Auditar o Campo Visual antes de decidir seu peso ou obrigatoriedade na Avançada |

**Casos de teste** — com altura mínima de 18 mm e alturas medidas de 19 mm e 17 mm, sinalizar a divergência no segundo olho, conferir o ajuste e reavaliar a combinação. Sem medidas, manter a compatibilidade em aberto. Cliente sem histórico na loja deve conseguir concluir com medidas novas da armação escolhida, mesmo sem levar os óculos anteriores. Medir o posicionamento atual não recupera automaticamente a montagem original.

<a id="fluxo-avancado"></a>
### Fluxo aprovado em 15/12/2026 · PC → tablet → tela do cliente

A decisão A1 substitui a escolha inicial 7C sobre onde conduzir a entrevista. Para a apresentação, o usuário definiu um fluxo próprio. O PC coleta os dados. A Torre calcula e apresenta a indicação após o comando do funcionário. O acompanhamento posterior permanece previsto no PC.

1. **PC** — no painel web da Neosmart, independente do uso do MB Optical pela loja e preparado para integração futura, o funcionário coleta cliente, receita e entrevista avançada. Envia o conjunto como novo atendimento para a Torre.
2. **Tablet** — em **Continuar atendimento**, tocar em **Baixar atendimentos**, selecionar o atendimento vindo do PC e retomá-lo. Não repetir a entrevista nem disparar a indicação durante o download.
3. **Torre** — o funcionário escolhe começar por Medidas ou Mapa Visual. Ambos pertencem à mesma sessão. Mudar de módulo deve preservar os dados importados e as etapas já realizadas. A ordem livre não torna o mapa obrigatório.
4. **Indicação no tablet** — exibir nome, receita e aviso de dados importados do PC. Usar o botão inferior **Indicar** para acionar o motor avançado. Preservar a distinção entre orientação preliminar e confirmação da combinação com a armação.
5. **Tela do cliente na Torre** — apresentar o resultado pelo mesmo fluxo visual da indicação convencional, sem seleção prévia no PC. Manter as regras avançadas, sem pesos comerciais e com alternativas limitadas às tabelas instaladas. Manter respostas internas da entrevista fora da apresentação.

**Situação técnica na data da decisão** — o [endpoint de download](../src/app/api/tower/device/queued-attendances/route.ts) já envia dados do cliente, receita opcional e observações. Na Neosmart, o menu em `electron/tower-tablet-menu-portal.cjs`, a transferência em `electron/main.cjs` e a sessão em `electron/tower-local-database.cjs` já dão suporte ao pré-atendimento. A entrevista estruturada e a identificação do modo avançado ainda precisam percorrer esse fluxo até o motor.

**Critérios para a futura implementação** — testar os dois caminhos entre Medidas e Mapa Visual, retomada sem redigitação, download repetido sem duplicar sessão, separação por loja e preservação do atendimento convencional. Se faltar a entrevista de um atendimento marcado como avançado, avisar o funcionário em vez de aplicar pesos comerciais silenciosamente. O vínculo com uma sessão convencional já iniciada requer definição separada para evitar duplicidade.

<a id="essilor"></a>
## Essilor e Kodak · levantamento de 15/12/2026

**Situação** — pesquisa e simulações em memória. Propostas abaixo aguardam aprovação. Fonte brasileira: `F:\DOWNLOADS\ESSILOR SETEMBRO 2026.pdf`, comparativos pp. 4–7, seção de um par pp. 19–31. Excluído o bloco de dois pares. Na versão publicada Essilor Setembro 2026, 31 famílias e 1.418 ofertas. São 963 multifocais, 349 de visão simples, 90 ocupacionais, 12 na categoria solar e 4 de controle de miopia.

### Equipamento e personalização · pp. 4, 20–22

| Família | Ofertas | Condição de pedido |
|---|---:|---|
| XR Pro | 52 | Visioffice 2 ou superior, Fit Eyecode, comportamento da visão de perto (CVP) e olho dominante para 4D |
| XR Track | 70 | Visioffice 2 ou superior, Fit Eyecode e CVP |
| XR Track Lite | 70 | CVP obrigatório. A tabela destina esta linha a lojas com EyeRuler. Confirmar outros processos aceitos antes de liberar |
| XR Design | 70 | Fit Eyecode opcional. As quatro colorações da p. 21 estão corretamente identificadas como XR Design Lite dentro da família. Valores conferidos de R$ 5.329, 5.449, 5.779 e 5.899 |
| Physio Extensee Track | 54 | Visioffice 2 ou superior, Fit Eyecode e CVP |
| Physio Extensee | 54 | Fit Eyecode opcional |

As notas do catálogo já contêm as exigências. Não foi encontrada verificação desses instrumentos no motor. 246 ofertas envolvem personalização obrigatória. A presença na tabela não comprova que a loja consiga encomendá-las. O equipamento obrigatório é condição de pedido nos dois modos, independente dos pesos comerciais. Não presumir que câmera, mapa visual ou entrevista da Torre produzam medições proprietárias aceitas pela Essilor.

**Diretriz aprovada** — configurar por loja os processos disponíveis. Distinguir acesso ao processo de medição já realizada para aquele cliente. Sem acesso confirmado, retirar da indicação principal as opções com exigências obrigatórias não atendidas. Com acesso, informar ao funcionário o que ainda medir. Evitar prometer personalização opcional sem os dados. Credenciamento e disponibilidade de equipamento são condições independentes.

### Desenhos por necessidade

- [XR Series](https://www.essilor.com/br-pt/discover-varilux-xr-experts/) — movimento e alternância de distâncias. Não atribuir superioridade automática ao sufixo Track. [Physio Extensee](https://www.essilor.com/my-en/products/varilux/varilux-physio-extensee/) — iluminação variável, contraste e uso intermediário/próximo. Track acrescenta a individualização do perto.
- [Comfort Max](https://www.essilor.com/sas-en/products/varilux/varilux-comfort-max/) — flexibilidade postural e leitura. Liberty 3.0 — transição e perto. Separar das tradicionais Comfort e Liberty. Não inferir dificuldade de adaptação pela primeira multifocal.
- [Kodak Brasil](https://lenteskodak.com.br/home) e pp. 7, 29–30 — Precise tradicional → Precise Next digital com otimização de perto e transição → Network UHD com progressão variável e zona próxima → Unique UHD com leitura ampliada e menor distorção periférica → Unique Infinite com ênfase adicional em periferia e intermediário. Sequência proposta dentro da marca, sem equivalência numérica com Varilux ou Hoya.
- Em três comparações, retirar somente o nome da família do início do rótulo original e comparar o restante com correspondência única. Mesmo preço base em 25 combinações Comfort / Max, 11 Liberty / 3.0 e 24 Precise / Next. Exemplo em 1,50 incolor Crizal Easy Pro por par, respectivamente R$ 2.009, 1.399 e 939. Conferir separadamente grade e disponibilidade. Proposta de desempate favorável à digital quando não houver motivo para preservar a tradicional. O preço sozinho não diferencia o desenho.
- A resolução de perfil compartilhado da Torre agrupa XR, Physio com Track, Comfort com Max, Liberty com 3.0 e Precise com Next nos respectivos perfis genéricos. A família individual pode contribuir outras informações. Priorizar versão exata antes de completar com o perfil comum. Precise Next não equivale automaticamente a Precise UHD de outra tabela. Immersia Mid e Room não tiveram perfil compartilhado nem nível comercial para lente anterior.

### Finalidades e variantes

| Grupo | Limites e uso proposto |
|---|---|
| Immersia Mid e Room | 22 ofertas cada. Perto e intermediário, sem campo de longe. [Essilor Lab Rio](https://pt.linkedin.com/posts/essilorlabrio_varilux-immersia-chegou-activity-7500979615876845568-pyHv) e pp. 5 e 25 indicam até 1,5 e 3 m. Uma resposta “até 2 m” não assegura que Mid cubra a tarefa. Na avançada permitir informar a distância real ou selecionar 1,5 e 3 m |
| Kodak SoftWear e Essilor Interview | 26 e 16 ofertas. Trabalho interno de perto/intermediário. Não presumir alcance em metros. No banco, Interview 0,80 corresponde a ADD +1,00 a +1,75 e 1,30 a +2,00 a +3,50. Não interpretar o nome como distância ou adição prescrita |
| RoadPilot | 4 ofertas. Direção, longe e painel, sem campo de perto. Excluir de escritório e de soluções únicas que precisem de leitura. P. 25, variante 0,75 para ADD +1,00 a +2,00 e 1,25 para +2,25 a +3,50. Day & Night âmbar e Xperio solar exigem distinguir o uso |
| Sport e Sport Wrap | 16 ofertas na família Sport. Longe amplo, intermediário e perto reduzido. Wrap para curvatura. P. 25, Sapphire HR apenas na face interna nas solares. Reservar prioridade a uso esportivo pertinente |
| Eyezen | [Start](https://www.essilor.com/eastern-en/products/eyezen/eyezen-start/) é visão simples otimizada. Boost oferece apoios 0,40, 0,60 e 0,85 D. O detector atual de suporte inclui Start e Boost. Separar a assistência de potência da otimização digital. Propor confirmação profissional da intensidade, como na SYNC III |
| Infantis | Eyezen Kids e Stellest têm finalidades diferentes. Preservar a política de controle de miopia e distinguir Stellest, 2.0 e respectivas Sun por oferta, sem automatizar escolha clínica por nível comercial |
| Outras monofocais e solares | Distinguir Essilor prontas de VS Essilor Surfaçada. Kodak Acabadas reúne Intro, Blue, City e variações. Kodak Single é digital. Single Sun é solar com grau apesar da categoria interna plana_solar. Easy Sun é multifocal solar. Simulação isolada com objetivo solar e −2,00 selecionou Single Sun sem ADD e Easy Sun com ADD +2,00 |

**Altura e adição** — verificar versão e material antes de filtrar por altura. No banco Comfort Max e Liberty 3.0 têm 17 mm nas características das ofertas. As pp. 23–24 admitem Short de 14 mm até ADD +3,00, sem solares e com restrições de material no Comfort Max. Conferir também Fit Eyecode como opção separada. Precise Next tem 14 mm e grade geral até +3,50, mas a p. 30 limita Short a +3,00. Não estender o teto Short ao desenho regular nem inferir Short só pela altura. Para combinações duvidosas confirmar com o laboratório. Não converter toda a família para 14 mm.

### Reprodução no motor da Neosmart

Simulação local com cópia em memória de consulta somente leitura, receita −2,00 em ambos, ADD +2,00, política 2, loja equilibrada sem preferência, sem orçamento nem mapa. Os recortes de catálogo são testes isolados, sem mudança da publicação.

- Apenas receita, leitura 5 h ou direção 6 h devolveram o mesmo trio: XR Track Lite R$ 6.239, Comfort R$ 2.009 e Unique Infinite R$ 1.519. Sem as 246 ofertas de personalização obrigatória, XR Design R$ 5.559 assumiu a primeira posição. Entre 66 composições coincidentes de Track Lite e Design o diferencial foi R$ 680. Não é uma previsão para todas as lojas.
- Queixa intermediária isolada trouxe SoftWear, Immersia Mid e Interview. Preservar uso geral se não houver finalidade ocupacional. Com apenas RoadPilot disponível, escritório e queixa intermediária aceitaram RoadPilot, direção 6 h sem objetivo específico não a trouxe. Criar teste negativo para escritório e positivo para pedido específico de direção.
- No recorte Kodak, receita simples com ADD favoreceu Network UHD. Queixa de perto favoreceu Precise tradicional. Testar o desempate com Next. No recorte somente Sport, uso geral sem informação esportiva ainda recebeu Sport. Investigar o comportamento quando faltam alternativas, sem extrapolar para catálogo completo.

### Decisões Essilor e Kodak aprovadas em 15/12/2026

- 1A, 2A e 3. O público inicial normalmente não dispõe de Visioffice nem EyeRuler. Configurar por loja. A loja 1 perdeu uma venda ao tentar pedir sem credenciamento Varilux Especialista. Produtos restritos exigem credenciamento confirmado nos dois modos. Identificar o alcance do selo por oferta e edição antes de codificar. Não estender a restrição à marca inteira.
- 4A e 5A. Evolução Varilux: Liberty → Liberty 3.0 → Comfort → Comfort Max → Physio Extensee → Physio Extensee Track → XR Design → XR Track Lite → XR Track → XR Pro. Evolução Kodak: Precise → Precise Next → Network UHD → Unique UHD → Unique Infinite. Pular opções indisponíveis. Preservar XR Design Lite como variante de coloração.
- 6A e 7A. Em empate de preço favorecer o digital compatível, respeitando motivos para manter a tradicional. Hierarquia por marca, comparação técnica entre marcas, preservando as preferências da loja no convencional.
- 8A e 9A. RoadPilot para finalidade específica de direção. Excluir escritório e uso geral que exija perto. Perguntar distância real de trabalho na entrevista avançada com atalhos de 1, 1,5, 2, 3, 4 e 6 m.
- 10A, 11A e 12A. Sugerir Eyezen Boost com potência a confirmar pelo profissional. Admitir Short automaticamente quando todas as condições forem confirmadas. Informar a variante ao vendedor e mostrar alternativas e restrições na tabela do MB Optical.

<a id="haytek"></a>
## Haytek · levantamento de 15/12/2026

**Situação** — estudo para aprovação. Consulta somente leitura de Haytek PVO Novembro 2026 MKP 6, simulações locais no motor Neosmart e inspeção do [configurador autenticado](https://haytek.com.br/admin/surfacado) sem enviar pedido. Referências complementares: [fabricante](https://haytek.com.br/), [guia anterior](https://storage.googleapis.com/htk-strapi-cms-prd/uploads/Digital_Guia_rapido_de_lentes_21_03_2022_bfd2024a1b/Digital_Guia_rapido_de_lentes_21_03_2022_bfd2024a1b.pdf) e [cópia do guia de setembro de 2025](https://pt.scribd.com/document/986721297/Digital-Guia-rapido-de-lentes-01-09-2025-1). Priorizar o portal atual para opções de pedido e a tabela publicada para o preço de venda.

12 famílias, 247 ofertas, 5.234 faixas. Dez famílias Freeform com 20 variantes cada e cinco tratamentos por variante, totalizando 1.000 vínculos com preço final. As outras 47 são acabadas. Nenhuma das 12 famílias teve nível comercial reconhecido como lente anterior em listCurrentLensModels. O motor usa nível intermediário nas candidatas testadas, inclusive Go! e Pro ID.

### Matriz proposta para a rotina

Valores em reais do par 1,56 sem filtro azul adicional com AR Verde, usando o preço final da composição. Corredores e alturas em mm apenas onde constam na grade. A dimensão do corredor não substitui a altura mínima de montagem.

| Família | Preço | Corredores / altura mínima | O que distinguir |
|---|---:|---|---|
| Go! | 719,88 | 14 e 18 / 16 | Acesso e equilíbrio longe/perto. Não pontuar automaticamente pela primeira multifocal, apesar do marcador no cadastro |
| Light | 959,88 | 14 e 18 / 16 | Transição suave, versatilidade e queixa de adaptação relatada |
| Smart | 1.319,88 | 14, 16 e 18 / 16 | Priorizar em queixa de flutuação e distorção lateral após orientar conferência de montagem |
| Top | 1.859,88 | 14 a 18 / 16 | Alternância de foco, amplitude, nitidez e contraste |
| Pro ID | 2.339,88 | 14 a 18 / 16 | Individualização e transição. Diferenciar o processo automático do manual |
| Drive | 1.319,88 | — / 20 | Direção, via e painel. Não recomendar para escritório. Não foi comprovada cobertura de perto para par único |
| Office | 1.319,88 | — / 20 | Perto e intermediário. Confirmar profundidade necessária. Evitar para direção |
| Easy | 1.319,88 | — / 16 | Visão simples com apoio de perto. Diferenciar desconforto relatado de horas de tela |
| Visão Simples | 959,88 | — / sem dado | Uso geral, otimização digital, sem presumir potência de apoio |
| Visão Simples ID | 1.319,88 | — / sem dado | Personalização de visão simples. Não atribuir o apoio da Easy |

- Progressivas Acabadas, 5 ofertas de 1,56. A grade publicada contempla plano a +3,00, ADD +1,00 a +3,50 e cilindro zero. Este último é conservador por ausência de confirmação de outras opções. Tratar pronta entrega como característica comercial, sem presumir equivalência com Go!.
- Visão Simples Acabadas, 42 ofertas, incluindo duas solares planas. Verificar a categoria da oferta, oferta pronta, cilindro, esfera e acabamento. Não herdar finalidade da família mista indiscriminadamente.

### Confirmações no portal e no banco

1. A Office 1,56 (SO56OT) e a 1,50 Transitions Gen S cinza (SO50OD) oferecem distâncias de 1,3, 2 e 4 m. A distância real deve orientar a sugestão. Para 1,80 m considerar 2 m, para 2,50 m considerar 4 m. Não prometer cobertura acima de 4 m. Não inventar distância se o cliente não informar. As duas amostras não confirmam individualmente todas as variantes.
2. Na Pro ID 1,56 (SP56PT) há corredor automático ou manual. Na Pro ID e na Visão Simples ID 1,56, medidas personalizadas automáticas ou manuais. As manuais incluem pantoscópico, ângulo da armação e distância vértice. Não confundir o ângulo de curvatura com o pantoscópico. O portal não demonstra equivalência de desempenho entre os modos. Sem dados manuais, não atribuir o benefício de medidas individuais efetivamente aferidas.
3. Easy 1,56 oferece versões +0,50, +0,75, +1,00 e +1,25 separadas da receita. O banco registra near_support_d nas 20 variantes. Não substituir ADD prescrita por esse apoio. Não escolher a potência pelas horas de tela. A Easy aparece inclusive com apenas receita sem ADD. O detector de assistência em lens-recommendation.ts não nomeia Haytek Easy. Rever a regra junto de Eyezen Boost e SYNC III.
4. Altura mínima em 14 das 20 ofertas de cada uma das cinco progressivas Freeform, Drive, Office e Easy. As 48 Gen S desses grupos permanecem sem altura confirmada. As duas famílias de visão simples Freeform também não indicam altura mínima. A evidência está nos metadados das grades (min_fitting_height_mm, corridor_options_mm), fora dos campos numéricos selecionados pelos carregadores de grade inspecionados no motor. Testar transporte real e resolução local antes de usar como bloqueio, preservando o contrato.
5. Go! para Light nas 20 variantes correspondentes após aparar espaços: +R$ 30 na base e no Antirrisco Tingível, +R$ 240 nos quatro AR. Na Go! o Antirrisco Tingível e o AR Verde têm mesmo preço nas 20 variantes. Preservar recusas e uso de tingimento. Cor residual do AR Azul não equivale a filtro azul. Drive e Office também têm preços iguais entre si nas 100 combinações comparáveis, assim como Easy e VS ID. Comparar sempre o preço final.

### Evidências do motor e casos para reteste

Catálogo em memória, política 2, −2,00 esférico em ambos, ADD +2,00 salvo indicação, loja equilibrada sem preferência de marca, sem orçamento nem mapa.

- Pedido explícito de escritório trouxe Drive 1,56 Filtro Azul com AR Verde a R$ 1.619,88 (25,5 pontos), antes da Office 1,56 AR Verde a R$ 1.319,88 (24). O bônus de filtro para telas favoreceu a primeira composição. Em recortes separados, com apenas 1,56 sem filtro, ambas chegaram a 24 pontos e R$ 1.319,88. Corrigir a finalidade antes do tratamento. Queixa intermediária sem objetivo de escritório trouxe Drive, Office e Top. Com apenas Drive, seis horas de direção sem objetivo explícito não geraram resultado.
- Receita sem outros dados, leitura 5 h, primeira multifocal e prioridade adaptação mantiveram Top, Smart e Pro ID. Direção 6 h e computador 8 h com celular 3 h mudaram composições e preços, mas preservaram essas famílias e ordem. Isoladamente, Top obteve 20 pontos contra 17 de Smart e Pro ID no cenário base, com bônus genérico de conforto visual. Economia trouxe Go!, Light e Smart. Exigir justificativa por benefício específico sem premiar a abundância de marcadores genéricos.
- Sem ADD, Easy apareceu em terceiro sem rotina e em segundo com uso digital. Verificar se há motivo para assistência antes de sugerir. Teste da Easy 1,61 isolada com uso digital: −8,00 plano cilíndrico aceito, −8,00 com −0,25 recusado, −7,75 com −0,25 aceito e +5,00 com −3,00 aceito. Preservar a regra anterior de soma e seus limites.

### Decisões Haytek aprovadas em 15/12/2026

- 1A e 2A. Go! → Light → Smart → Top → Pro ID. Separar progressivas acabadas como opção de economia e pronta entrega dentro da grade confirmada.
- 3A e 4A. Drive para finalidade específica de direção. Na Office escolher o menor alcance entre 1,3 m, 2 m e 4 m que cubra a distância real necessária. Se desconhecida, deixar a variante a confirmar.
- 5A. Easy, Eyezen Boost e SYNC III como alternativas para esforço prolongado de perto, com maior relevância diante de fadiga relatada. Profissional confirma a potência de apoio.
- 6A e 7A. Admitir ID automático quando permitido pelo laboratório. Valorizar parâmetros individuais realmente medidos. Começar com corredor automático e estudar a seleção manual depois.
- 8A. Nas 48 ofertas Gen S sem altura confirmada, permitir indicação preliminar. Exigir confirmação da compatibilidade com a armação somente na Avançada ao concluir essa análise. A ausência da medida não bloqueia a convencional.
- 9A e 10A. Na Go! com preço igual preferir AR Verde a Antirrisco Tingível, respeitando recusas e tingimento. Se melhorar o desenho ou o tratamento custar o mesmo, privilegiar o benefício que resolve a necessidade identificada.
- 11A. Prever medição de curvatura na Torre e admitir informação manual inicialmente.

### Medidas disponíveis na convencional · aprovado em 15/12/2026

Usar automaticamente apenas medidas conferidas da armação selecionada no atendimento atual. Sem captura obrigatória, pergunta adicional ou penalidade por ausência. Se trocar de armação, invalidar a associação para a indicação e recalcular com o conjunto correspondente. Comparar montagens antigas fica restrito à Avançada, quando útil e possível.

Com 19 e 17 mm para uma variante de mínimo 18 mm, avisar o vendedor e procurar uma variante compatível nos dois olhos. Verificar material, ADD e disponibilidade de Short. Preservar outras variantes da família. Se faltar a altura mínima de fabricação, medir o cliente não elimina a incerteza. Manter a indicação preliminar e distinguir claramente o que foi conferido. A exigência de equipamento específico para encomendar certos desenhos continua independente dessa regra.

<a id="gamalab"></a>
## Gamalab · levantamento de 15/12/2026

Consulta somente leitura da publicação Gamalab Marco de 2026, 38 famílias e 535 ofertas. Fonte local `F:/DOWNLOADS/Gamalab_TabelaPrecos2025_02Mar2026.pdf`. A [Gamalab](https://gamalab.com.br/index.html) identifica GamaVision e Dynamic como marcas exclusivas. Usar os dados do fabricante para desenhos de terceiros identificados com segurança e as condições locais para preço, serviço e disponibilidade. Preservar o critério anterior de priorizar o PDF salvo evidência mais forte e usar a matriz do portal para acabadas já conferidas.

### Desenhos próprios propostos

Leitura das barras de longe, intermediário e perto das pp. 4–5 e sequência das pp. 6–14. São comparações comerciais relativas. Não converter barras em graus, pontos de desempenho ou garantia de adaptação. As oito linhas somam 251 ofertas.

| Ordem proposta | Ofertas | Critério para comparar |
|---|---:|---|
| Gama HD → Life | 22 + 22 | Entrada. Life amplia os campos ilustrados. Verificar se há benefício relevante pelo acréscimo |
| Dynamic Pro → Gamavision Freeform | 37 + 42 | Progressão de campo para uso misto. Considerar a alternância de distâncias |
| Dynamic Premium → Gamavision Pro Individual | 25 + 43 | Campos mais amplos. Confirmar quais parâmetros a loja envia antes de alegar personalização |
| Gamavision 4K → Quantum A.I. | 31 + 29 | Ambas destacam equilíbrio binocular em movimento. O gráfico sugere pequena vantagem intermediária da Quantum. Evitar bônus pelo nome A.I. |

Gama HD é multifocal, inclusive as três acabadas da p. 24 confirmadas pelo lojista. Manter as acabadas separadas das 22 surfaçadas. A primeira multifocal não presume dificuldade. Pesquisar rotina e queixa disponíveis antes de subir de faixa. Exemplos de base 1,50 incolor em reais, sem igualar composições finais com AR, são Gama HD 400, Life 550, Dynamic Pro 750, Freeform 1.075 e Pro Individual 2.025.

- **Dynamic Work** (39, p. 15). Priorizar para trabalho de perto e intermediário com finalidade identificada. O diagrama de 50 cm a 4 m não comprova que cada distância seja uma variante encomendável. Alturas 14 e 18 mm e ADD +0,25 a +4,00 no material técnico. Manter grades conservadoras por oferta até confirmar combinações. Há 369 ofertas marcadas com grade provisória em todo o laboratório, todas as 535 têm algum registro de grade.
- **Dynamic Relax** (17, p. 16). Proposta de seguir Easy, com apoios +0,50, +0,75, +1,00 e +1,25 a confirmar. Comparar com Dynamic Single (26, p. 17) e VS Surfaçadas Digital (26, p. 19) quando a necessidade for visão simples. Preservar MioKids em finalidade específica, Lumina e prontas por disponibilidade, solares por uso e bifocais por necessidade identificada.
- **Multimarcas** (p. 20). Conferir a geração de Argos, Amplus, Comfort, Liberty, Precise e Espace antes de herdar qualquer evolução. Distinguir Espace, Plus e Short. Manter Interview na finalidade ocupacional. Equivalência de grade provisória com Haytek não autoriza transferir desenho ou perfil de uso.

### Reprodução na Neosmart

Nos dois laboratórios, simulação em memória com o catálogo publicado de cada um, política 2, −2,00 esférico em cada olho e ADD +2,00 salvo indicação, loja equilibrada, sem preferências, orçamento ou mapa. Os recortes isolados testam elegibilidade. Resultados não representam uma venda nem comprovam o que já foi baixado pela loja.

- Em `src/lib/server/shared-lens-semantics.ts`, a busca por trecho reconhece `vision 4k` dentro de Gamavision 4K e atribui o perfil Vision Plus 4K. Proposta de resolver por fabricante, família e variante, com nomes alternativos delimitados. Manter Vision como está e testar os dois nomes separadamente.
- Receita apenas trouxe Gamavision 4K (25,72), Pro Individual (25,41) e Quantum (22). Trocando apenas o nome da primeira por Gama 4K em memória, ela ficou em terceiro (22,72), atrás de Pro Individual e Comfort. Com computador 8 h e celular 3 h caiu de 36,69 para 29,69, também de primeira para terceira. Controle de sensibilidade ao nome, sem isolar todos os efeitos de texto.
- Leitura 5 h, direção 6 h ou primeira multifocal mantiveram o trio inicial. Queixa noturna colocou Gama HD em primeiro. Conferir a evidência do marcador de direção noturna antes de atribuir vantagem específica. Queixa intermediária isolada trouxe Work, Interview e Precise. Escritório explícito trouxe Work e Interview. Preservar uso geral quando a pessoa ainda precisa enxergar longe.

<a id="optilab"></a>
## Optilab · levantamento de 15/12/2026

Publicação de 06/04 a 31/07/2026 ainda publicada na consulta, com 38 famílias e 366 ofertas. O período impresso já terminou. Confirmar vigência comercial antes de assumir preços atuais. Fonte local `F:/DOWNLOADS/Tabela Optilab 2026 - PVC - Digital v2.pdf`. A [Optilab](https://www.laboptilab.com.br/) descreve a progressiva iTop como Freeform. Classificar cada oferta antes de usar atributos da família.

### iTop e preço composto

- Das 32 linhas, a p. 39 contém cinco acabadas, cinco VS digitais e seis adicionais. A p. 40 tem 12 progressivas digitais e duas VS tradicionais. A p. 41 contém Summer Single e progressiva espelhadas. As cinco VS digitais e as 12 progressivas da p. 40 aparecem com `digital=false`. Evitar propagar atributos de solar, foto, pronta ou digital a toda a iTop.
- **Ultra Light** na p. 39 é acréscimo de R$ 720 por par. Os seis registros já têm `commercial_model=surcharge_only` e `not_standalone_lens=true`. Isolando esses seis, a função de indicação aceitou R$ 720 como lente completa com e sem ADD. Excluir adicionais avulsos na elegibilidade. Conferir também a filtragem na importação da loja.
- O rodapé exige Ultra Light para miopia além de −14,00 em iTop Digital, com exceção mediante consulta e cálculo. Na Optilab completa, sem ADD, −14,00, −14,25 e −16,00 em ambos retornaram iTop 1,74 Digital por R$ 2.856. No último caso, com Trio Easy Clean e adicional, o esperado é R$ 3.576. Testar o limite exato, a soma negativa com cilindro e a inclusão única por par. Confirmar casos mistos e exceções com o laboratório. Não extrapolar o limite para toda a linha.

### Variantes e requisitos de pedido

| Fonte | Evidência e ação proposta |
|---|---|
| pp. 8 e 11–14 | XR Pro com selo Especialista, Fit Eyecode, CVP e 4D. Track com Fit Eyecode e CVP. Track Lite dedicada a EyeRuler com CVP. Design com personalização opcional. Verificar instrumento por edição antes de liberar. Na simulação isolada sem equipamento informado, Track e Track Lite ainda passaram |
| pp. 15–16 | As 26 Physio Extensee estão na mesma família. Separar 13 Track com Fit Eyecode e CVP obrigatórios das 13 regulares com personalização opcional. Usar a página apenas para identificar a origem nesta edição |
| p. 20 | O bloco Activities Coloração identifica Liberty. Orma padrão/especial R$ 1.179/1.289 e Airwear R$ 1.479/1.589 coincidem com as quatro ofertas. Proposta de identificar Liberty Coloração preservando os preços e a origem |
| pp. 10 e 20 | Separar Digitime Near e Mid conforme distância. Validar o alcance antes de prometer cobertura. Roadpilot para direção sem demanda de perto e Sport para esporte. Conferir o selo Especialista em ambas |
| pp. 22–24 | Eyezen Boost em +0,40, +0,60 e +0,85. Não importar as potências da Relax |
| pp. 28, 32 e 37 | Interview e Softwear para uso ocupacional. Espace Plus reúne nove digitais e quatro tradicionais. Preservar a variante. Kodak Precise UHD não deve herdar automaticamente Precise Next |

### Reprodução na Neosmart

- Apenas receita trouxe Kodak Unique Infinite, Network UHD e Precise. Com 8 h de computador e 3 h de celular vieram XR Design, Infinite e Network UHD. Sem ADD, com computador 8 h, vieram iTop, Kodak Single e Eyezen Start.
- Queixa intermediária isolada trouxe Softwear, Interview e Digitime Mid. Escritório explícito trouxe Interview, Softwear e Digitime Mid. No recorte só com Roadpilot, cadastrada como ocupacional, escritório aceitou a lente a R$ 929 e uso geral não a trouxe. No recorte Sport, uso geral aceitou Sport. Testar finalidade antes do desempate por preço ou tratamento.
- A identificação da lente anterior por nome encontrou 10 de 38 famílias Gamalab, incluindo a associação incorreta de 4K, e 33 de 38 Optilab. A contagem inclui cadastro Kodak sem oferta. Reconhecimento pelo nome não assegura que a variante esteja correta.

**Ordem proposta para a revisão** — proteger composição de preço e requisitos de pedido, corrigir identificação dos desenhos, separar finalidade específica de uso geral e só então calibrar hierarquia e desempates. Pesquisa documental, sem alteração das tabelas, da Torre ou do contrato de dados.

### Decisões Gamalab e Optilab aprovadas em 15/12/2026

- 1A e 2A. Gama HD → Life → Dynamic Pro → Gamavision Freeform → Dynamic Premium → Gamavision Pro Individual → Gamavision 4K → Quantum A.I. Vantagem discreta da Quantum, justificando o investimento adicional pela necessidade do cliente.
- 3C. Requisitos de personalização da Pro Individual desconhecidos. Não assegurar parâmetros automáticos nem exigir medidas específicas sem confirmação.
- 4A, 5A e 6A. Relax segue a lógica de Easy, Boost e SYNC III. Work segue as ocupacionais, sem presumir variantes por distância. Gama HD Acabadas é opção econômica de pronta entrega separada da surfaçada.
- 7C. iTop Progressiva com classificação conservadora, sem equivalência direta.
- 8A e 9A. Incorporar Ultra Light obrigatório uma vez por par, impedir venda avulsa e permitir exceção confirmada pelo laboratório. Corrigir reconhecimento de Gamavision 4K, Liberty Coloração, Physio Track e atributos digitais iTop, preservando preços cadastrados e contrato da Torre. Implementação pendente.
- 10A. Aproveitar medidas disponíveis da armação atual na convencional conforme regra acima.

<a id="proprias"></a>
## OMEGALUX e PRO LIFE · pesquisa de 15/12/2026

Comparação integral de `F:/Downloads/OMEGALUX E PROLIFE.csv` com OMEGALUX Setembro 2026 e a família PRO LIFE VI de HOYA Novembro 2026 com PRO LIFE. Consulta em transação somente leitura. Pareamento por família, material ou índice, foto e coluna de tratamento, incluindo POLY 1,59, TRIVEX 1,53 e a abreviação No Risk BC da coluna foto. Todos os valores preenchidos foram localizados. A regra de piso das marcas próprias foi respeitada.

| Família | Ofertas | Aumentos | Mantidos | Grade herdada | Faixa conservadora | Referência da grade |
|---|---:|---:|---:|---:|---|---|
| OMEGALUX IN | 22 | 6 | 16 | 6 | 16 em 1,56 e 1,67 | Liberty 3.0 |
| OMEGALUX DIGITAL | 21 | 13 | 8 | 13 | 8 em 1,56 | Comfort Max |
| OMEGALUX 4K | 22 | 14 | 8 | 14 | 8 em 1,56 | XR Pro |
| PRO LIFE VI | 54 | 54 | 0 | 42 | 12 em 1,59 | LifeStyle 4 |
| Total | 119 | 87 | 32 | 75 | 44 | Nenhuma redução |

### OMEGALUX

A [página da marca](https://omegalux.com.br/) apresenta [IN](https://omegalux.com.br/?page_id=259) como entrada, [Digital](https://omegalux.com.br/?page_id=279) como Freeform e 4K como topo. As páginas públicas não comprovam fabricação Essilor nem identidade dos desenhos. A página individual 4K não abriu. A descrição pública da [Comfort Max](https://www.essilor.com/sas-en/products/varilux/varilux-comfort-max/) ajuda a levantar hipóteses de conforto, sem transferir automaticamente recursos de pedido.

- **IN → Digital → 4K** é a evolução proposta. IN para prioridade econômica, Digital para uso misto e 4K quando existir vantagem demonstrável para o cliente. Não pontuar por nome 4K, índice de Abbe presumido, quantidade de etiquetas ou comparação entre marcas sem comprovação.
- **IN e Digital** têm referências internas consistentes para Liberty 3.0 e Comfort Max em cadastro, grades herdadas e representação visual. Usar como orientação de perfil. Confirmar Short, corredor, altura, personalização, disponibilidade e serviços por oferta. Nenhuma das 119 ofertas traz altura mínima diretamente em `features.min_fitting_height`.
- **4K** tem três origens distintas. As 22 ofertas indicam XR Series na semântica e XR Pro como referência de equivalência e geometria. As 14 grades herdadas vieram da XR Pro. Já a [migração da geometria](../supabase/migrations/20260912140000_copy_omegalux_4k_geometry_from_prolife.sql) substituiu a representação visual pela da PRO LIFE VI. Na consulta por nome, larguras de longe, intermediário e perto em `global_lens_geometry` são 50/50/50 na 4K, PRO LIFE VI e LifeStyle 4, contra 95/85/95 na XR Pro. São parâmetros gráficos internos. Os vínculos `geometry_id` nas quatro famílias privadas estão nulos. Nada disso comprova qual desenho o laboratório entrega.
- **Proposta** — manter 4K no topo interno sem herdar requisitos de Visioffice, credenciamento, tecnologia 4D ou variantes Hoya até confirmação. Preservar as grades atuais e sinalizar a origem inferida. Não reaplicar a regra da soma da Haytek.

### PRO LIFE VI

O [script de equivalências](../scripts/copy_omegalux_geometry_from_equivalents.cjs) registra confirmação da loja para LifeStyle 4. O [cadastro original](../scripts/build_omegalux_prolife_catalog_from_csv.py) mantém identidade comercial distinta. A [Hoya](https://www.hoyavision.com/vision-products/progressive-lenses/hoyaluxidlifestyle4/) descreve Indoor, Urban e Outdoor para LifeStyle 4. Não foi localizada ficha pública específica da PRO LIFE VI.

- Propor perfil premium da LifeStyle 4, sem assumir a personalização da 4i. Indoor para perto e intermediário, Urban para alternância e Outdoor para longe. Só sugerir uma variante nominal quando confirmada para pedido. As 42 grades herdadas não substituem uma confirmação comercial. A aproximação de 1,59 com 1,53 no reajuste não libera a grade de Trivex para policarbonato.
- Se a equivalência de desenho for confirmada, agrupar internamente as alternativas no comparativo de evolução. Ao trocar PRO LIFE VI por LifeStyle 4 com a mesma configuração, não apresentar uma evolução óptica baseada apenas no preço. Preservar marcas, materiais, tratamentos, garantias, disponibilidade por loja e preços distintos. Na Avançada, manter o mérito técnico independente de preferência comercial.

### Dúvidas do levantamento inicial · ver decisões abaixo

- As 119 ofertas estão marcadas como pronta entrega. O CSV não informa prazo. O site da OMEGALUX descreve encomenda personalizada. Confirmar separadamente por marca antes de conceder vantagem por disponibilidade.
- Das 56 ofertas FOTO, 32 OMEGALUX e 24 PRO LIFE estão marcadas Transitions. O CSV só identifica FOTO. O uso de Sensity 2 ou Gen S para calcular reajuste não identifica o produto entregue. Manter a propriedade fotossensível e evitar promessa de marca ou geração sem confirmação.
- A OMEGALUX tem 11 AR Blue com sinalizadores de AR e filtro azul. A Torre exibiu Filtro de Luz Azul no recorte isolado. Confirmar se há filtragem além da cor residual. As 18 UV Premium não trazem indicação positiva de AR e aparecem como Proteção UV no recorte da 4K. Confirmar se incluem AR. Os nomes públicos Blue Protector e UV Protector não provam a correspondência com o CSV.
- Na PRO LIFE VI, nove Blue Control sem indicação positiva de AR aparecem como Filtro de Luz Azul. No Risk Blue aparece como No-Risk BlueControl. Confirmar se Blue Control corresponde a LongLife BlueControl antes de conceder nível de AR premium.

### Testes de regressão na Torre Neosmart

Simulações locais com `startRecommendationConversation`, política 2, loja equilibrada sem preferências, mapa ou orçamento. Receita −2,00 esférico em ambos e ADD +2,00 salvo indicação. Resultados dependem do conjunto de ofertas.

1. OMEGALUX completa sempre trouxe 4K, Digital e IN com Easy Clean 1,56 a R$ 3.778, R$ 2.160 e R$ 1.090. Receita simples, primeira multifocal e queixa intermediária deram 24/21,8/21 pontos. Leitura 5 h e direção 6 h deram 28/25,8/25. Computador 8 h e celular 3 h deram 32/25,8/25. As três primeiras opções usam a faixa conservadora. Exigir benefício específico para justificar a diferença. Escritório explícito não recebeu nenhuma dessas multifocais.
2. No catálogo Hoya com 887 ofertas, a receita simples trouxe LifeStyle 4, Balansis Pro e LifeStyle 4i. No recorte das duas famílias com 132 ofertas, a primeira ficou 0,01 ponto acima da PRO LIFE, com índices diferentes. Isolando apenas 1,50 incolor No-Risk BlueControl e No Risk Blue, os preços foram R$ 5.295 e R$ 3.204. Ambas receberam 23 pontos na base e leitura, 28 no digital e 24 na direção. Empate de pontuação não comprova equivalência óptica.
3. Isolando as 32 OMEGALUX e 12 PRO LIFE sem grade em seus catálogos, os dois testes aceitaram −4,00 e +4,00 e recusaram −4,25 e +4,25. Manter a faixa aprovada de esfera −4 a +4, cilindro −2 a 0, ADD +0,75 a +3,00 e aviso de confirmação. A normalização anterior das 33 grades OMEGALUX existentes continua distinta das 32 ofertas sem grade.

<a id="decisoes-proprias"></a>
### OMEGALUX e PRO LIFE · retorno do proprietário em 15/12/2026

O usuário repassou as respostas do proprietário do Grupo Globo aos itens 1 a 9. O esclarecimento sobre AR Blue corresponde à pergunta 6. Esta revisão prevalece sobre as decisões iniciais nesses itens. Permanecem as decisões 10A e 11A do usuário. Alterações de cadastro e motor continuam pendentes.

| Item | Orientação vigente para a matriz |
|---|---|
| 1A e 2B | IN → Digital → 4K. Usar a hierarquia interna. Não atribuir a IN e Digital os benefícios de Liberty 3.0 e Comfort Max. Conservar a rastreabilidade das grades e reajustes anteriores |
| 3B | A resposta original agrupava PRO LIFE VI e LifeStyle 4. Considerando a ressalva do item 4, adotar PRO LIFE VI como referência direta da 4K. Preservar a geometria revista. Não estender a relação à Hoya por transitividade nem herdar requisitos de XR Pro. Validar a origem de fabricação antes de substituir as 14 grades herdadas |
| 4B e 5C | LifeStyle 4 é referência comercial da PRO LIFE VI, sujeita a alterações futuras. Rever por edição. Não transferir campos, tecnologias ou variantes Indoor, Urban e Outdoor. Manter identificada a origem das 42 grades herdadas |
| 6B com ressalva | AR Blue tem residual azul e opções com e sem filtro. As 11 linhas atuais não distinguem a escolha. Registrar separadamente a opção de pedido. Se houver exigência ou recusa de filtro, confirmar a configuração correspondente. Sem identificação, deixar filtragem em aberto. Não duplicar ofertas nem presumir preço igual |
| 7A | As 18 UV Premium da OMEGALUX têm AR premium e proteção UV. Não inferir filtro azul |
| 8A | As nove Blue Control da PRO LIFE VI correspondem a LongLife BlueControl. Reconhecer AR e filtro. Manter separadas as nove No Risk Blue ou BC |
| 9A | Nas 56 FOTO manter somente fotossensível até confirmação da marca. Preservar os nomes das referências abaixo exclusivamente para histórico. Não prometer Transitions, Sensity ou geração específica |
| 10A e 11A | Todas as 119 ofertas sob encomenda. Troca de desenho equivalente é continuidade. Exigir benefício demonstrável para alegar evolução. Entre PRO LIFE VI e LifeStyle 4, a equivalência comercial isolada não permite concluir continuidade nem evolução óptica |

#### Histórico das decisões iniciais de 15/12/2026 · substituído nos itens 1 a 9

1. **1A e 2A.** IN → Digital → 4K. Liberty 3.0 e Comfort Max orientam o perfil das duas primeiras. Preservar as condições de venda, disponibilidade e fabricação próprias.
2. **3.** Segundo o usuário, OMEGALUX pertence ao Grupo Globo. O proprietário considerou a geometria exagerada e repassou a nova referência após conversar com o representante. Manter a correção visual da 4K. A referência gráfica PRO LIFE VI não estabelece o fabricante ou desenho entregue. Conservar a origem XR Pro das grades herdadas e do reajuste, sem transferir automaticamente credenciamento, instrumentos, desempenho ou personalização.
3. **4A, 5C e 11A.** PRO LIFE VI tem equivalência de desenho confirmada com LifeStyle 4. Usar o perfil geral. Indoor, Urban e Outdoor seguem sem confirmação de pedido na marca própria. A troca entre desenhos equivalentes é continuidade. Para falar em evolução, demonstrar ganho adicional real.
4. **6B.** Nas 11 AR Blue da OMEGALUX reconhecer AR de residual azul. O tratamento sozinho não atende a pedido de filtro azul, nem deve acionar recusa de filtro. Considerar outra fonte de filtragem apenas se comprovada separadamente.
5. **7C e 8B.** AR das 18 UV Premium desconhecido. Preservar proteção UV. As nove Blue Control da PRO LIFE correspondem a outro tratamento, distinto de LongLife BlueControl. Preservar a informação de filtro e não inferir nível de AR pelo preço. Se AR for condição obrigatória, identificar alternativa confirmada. Não confundir com as nove No Risk Blue ou BC.
6. **9.** Preservar a marca fotossensível da linha de origem quando identificada. A consulta abaixo distingue marca de referência, versão e disponibilidade. O CSV só informa FOTO. A interpretação proposta mantém a referência no conhecimento e reserva a promessa ao cliente para a oferta confirmada.
7. **10A.** Todas as 119 ofertas são surfaçadas sob encomenda. Remover a indicação de pronta entrega na futura revisão do cadastro e conferir filtros, prazo, justificativas e cópias da loja. Não inventar prazo em dias.

#### Histórico das 56 ofertas FOTO · comparação de origem sem efeito na indicação

Consulta somente leitura de Essilor Setembro 2026 e HOYA Novembro 2026 com PRO LIFE. Comparação por família de referência e índice. O mesmo índice pode corresponder a materiais, tratamentos e processos diferentes. A coluna de correspondência serve para revisão comercial e não libera uma grade.

| Família | Marca na referência | FOTO com mesmo índice na referência | Sem mesmo índice |
|---|---|---|---|
| IN | Transitions em Liberty 3.0 | 3 em 1,59 | 8 em 1,56 e 1,67 |
| Digital | Transitions em Comfort Max | 6 em 1,59 e 1,67 | 4 em 1,56 |
| 4K | Transitions na referência comercial XR Pro. Origem efetiva pendente | 7 em 1,59 e 1,67 | 4 em 1,56 |
| PRO LIFE VI | Sensity em LifeStyle 4 | 18 em 1,50, 1,53 e 1,67 | 6 em 1,59 |

As referências Essilor contêm Gen S e XTRActive, com variação por índice. Na LifeStyle 4 há Sensity 2, Fast e Dark. Não atribuir uma versão pelo reajuste. Para as 22 sem mesmo índice, preservar FOTO genérico na indicação até confirmar a oferta. Nas outras 34, separar a referência da tecnologia efetivamente encomendada, em especial nas sete 4K. Não usar uma marca inferida para atender a um pedido exclusivo de marca. O cadastro atual ainda marca as 56 como Transitions.

<a id="cobertura"></a>
## Cobertura da matriz por publicação

Retrato de 15/12/2026. Seis publicações, 147 registros de família, 146 com ofertas e 3.518 registros de oferta. A soma inclui seis adicionais Ultra Light e produtos presentes em mais de uma publicação. Não representa 3.518 lentes distintas ou elegíveis. Cada família aparece uma vez por publicação. Os agrupamentos orientam a pesquisa da oferta, sem impor um atributo a todos os seus itens. A tabela Hoya com PRO LIFE inclui a linha Hoya. Evitar contá-la novamente com a edição sem PRO LIFE. Vision segue suspensa.

| Publicação | Grupo de consulta | Famílias do cadastro | Registros de oferta |
|---|---|---|---:|
| HOYA | Progressivas gerais | Amplus HD, Argos HD, Hoyalux Daynamic Pro, Hoyalux Balansis Pro, Hoyalux iD LifeStyle 4, Hoyalux iD LifeStyle 4i, Hoyalux iD MyStyle V+, Hoyalux iD MySelf, Hoyalux iD MySelf Profile | 509 |
| HOYA | Marca própria | PRO LIFE VI | 54 |
| HOYA | Direção | EnRoute Progressiva, EnRoute Visao Simples | 4 |
| HOYA | Esporte | Hoyalux Sportive Progressiva, Sportive Visao Simples | 72 |
| HOYA | Escritório | WorkSmart Room, WorkStyle 3 | 40 |
| HOYA | Apoio de perto | VisuPro SYNC III | 24 |
| HOYA | Controle de miopia | MiYOSMART, MiYOSMART iQ | 6 |
| HOYA | Visão simples | HILUX Esfericas Surfacadas, HILUX Prontas Esfericas, NULUX iDENTITY V+, NULUX Prontas Asfericas, NULUX TrueForm, Pentax | 178 |
| Essilor | Progressivas Varilux | Varilux Liberty, Varilux Liberty 3.0, Varilux Comfort, Varilux Comfort Max, Varilux Physio Extensee, Varilux Physio Extensee Track, Varilux XR Design, Varilux XR Track Lite, Varilux XR Track, Varilux XR Pro | 574 |
| Essilor | Progressivas Kodak | Kodak Precise, Kodak Precise Next, Kodak Network UHD, Kodak Unique UHD, Kodak Unique Infinite | 361 |
| Essilor | Escritório | Interview, Kodak Softwear, Varilux Immersia Mid, Varilux Immersia Room | 86 |
| Essilor | Direção ou esporte | Varilux Roadpilot, Varilux Sport | 20 |
| Essilor | Apoio de perto | Eyezen Boost | 65 |
| Essilor | Infantil ou controle de miopia | Eyezen Kids, Stellest | 16 |
| Essilor | Solares | Kodak Easy Sun, Kodak Single Sun | 24 |
| Essilor | Visão simples | Eyezen Start, Kodak Acabadas, Kodak Single, Lentes Essilor Prontas, VS Essilor Surfaçada | 272 |
| Haytek | Progressivas gerais | Haytek Go!, Haytek Light, Haytek Smart, Haytek Top, Haytek Pro ID | 100 |
| Haytek | Progressivas prontas | Haytek Progressivas Acabadas | 5 |
| Haytek | Direção ou escritório | Haytek Drive, Haytek Office | 40 |
| Haytek | Apoio de perto | Haytek Easy | 20 |
| Haytek | Visão simples | Haytek Visao Simples, Haytek Visao Simples Acabadas, Haytek Visao Simples ID | 82 |
| Gamalab | Progressivas próprias | Gama HD, Life, Dynamic Pro, Gamavision Freeform, Dynamic Premium, Gamavision Pro Individual, Gamavision 4K, Quantum A.I. | 251 |
| Gamalab | Progressivas prontas | Gama HD Acabadas | 3 |
| Gamalab | Multimarcas e outros desenhos | Argos, Easy M, Espace, Espace Plus, Espace Short, Hoyalux Amplus, Kodak Precise, Solamax Digital, Varilux Comfort, Varilux Liberty | 31 |
| Gamalab | Escritório | Dynamic Work, Interview | 40 |
| Gamalab | Apoio de perto | Dynamic Relax | 17 |
| Gamalab | Bifocais | Bifocais Digital Freeform, Bifocais Tradicionais | 30 |
| Gamalab | Infantil especializado | MioKids | 1 |
| Gamalab | Solares | Solar Espelhado Polarizado Curva 6, Solares 1.59 Curva 6, Solares 1.59 Curva 8, Solares CR39 Curva 8, Solares Curva 6, Solares Polarizado Curva 6 | 35 |
| Gamalab | Visão simples e acabadas | Crizal Acabadas, Dynamic Single, Gama Acabadas, Hoya Acabadas, Kodak Acabadas, Lentes Prontas Lumina, Visão Simples Surfaçadas Digital | 127 |
| Optilab | Progressivas por variante | Espace, Espace Plus, Kodak Network UHD, Kodak Precise, Kodak Precise UHD, Kodak Unique Infinite, Kodak Unique UHD, Varilux Activities Coloração, Varilux Comfort, Varilux Comfort Max, Varilux Liberty, Varilux Liberty 3.0, Varilux Physio Extensee, Varilux XR Design, Varilux XR Pro, Varilux XR Track, Varilux XR Track Lite | 192 |
| Optilab | Escritório | Interview, Kodak Softwear, Varilux Digitime.mid, Varilux Digitime.near | 11 |
| Optilab | Direção ou esporte | Varilux Roadpilot, Varilux Sport | 5 |
| Optilab | Apoio de perto | LENTES EYEZEN BOOST® | 35 |
| Optilab | Infantil ou controle de miopia | Airwear Kids, Stellest | 5 |
| Optilab | Solares | Kodak Easy Sun, Kodak Single Sun, LENTES VS SOLARES PLANAS ACABADAS | 16 |
| Optilab | Bifocais | LENTES BIFOCAIS | 7 |
| Optilab | Visão simples e acabadas | EYEZEN® START STOCK · LENTES PRONTAS CRIZAL®, Kodak Acabadas, Kodak Single, Lentes Essilor Prontas, LENTES EYEZEN START®, VS Essilor Surfaçada | 63 |
| Optilab | Mista, resolver por oferta | iTop | 32 |
| Optilab | Sem oferta, ignorar | Kodak | 0 |
| OMEGALUX | Progressivas próprias | OMEGALUX IN, OMEGALUX DIGITAL, OMEGALUX 4K | 65 |

<a id="cenarios"></a>
## Cenários de aceitação propostos antes de calibrar pesos

Manter os ensaios anteriores como linha de base. Casos abaixo descrevem o comportamento esperado após implementação. Ainda não são testes executados da nova matriz. Em cada comparação, fixar catálogo, preço, receita e demais entradas, variando apenas o dado em estudo. Registrar também o motivo das exclusões e os benefícios que não puderam ser confirmados.

| Caso | Alteração controlada | Resultado esperado |
|---|---|---|
| 01 | Receita sem histórico → primeira multifocal | Nenhuma dificuldade ou restrição presumida. Sem idade fictícia |
| 02 | Computador 8 h → acrescentar queixa de perto no celular | Valorizar perto sem eliminar intermediário e longe necessários |
| 03 | Queixa intermediária → escritório explícito a 1,8 m | Primeiro preservar uso geral. Depois avaliar Immersia Room ou Office 2 m compatíveis. Excluir Drive e RoadPilot |
| 04 | Direção frequente → pedido específico de direção, ainda exigindo leitura | Manter opções com perto. Não oferecer RoadPilot como par único |
| 05 | Sem equipamento → equipamento confirmado sem credenciamento → ambos disponíveis | Bloquear o pedido restrito até cumprir os dois requisitos. Depois informar medições restantes |
| 06 | Altura desconhecida → 19 e 17 mm para mínimo 18 → trocar armação | Não bloquear por ausência na convencional. Sinalizar o segundo olho, verificar Short. Recalcular sem reutilizar a montagem descartada |
| 07 | PRO LIFE VI satisfatória → OMEGALUX 4K ou LifeStyle 4 | Com a 4K de desenho equivalente, tratar como continuidade e explicar ganhos adicionais. Com LifeStyle 4, exigir evidência técnica independente da relação comercial |
| 08 | Alternar preferência entre laboratórios, preço e orçamento sem mudar os produtos elegíveis | Convencional pode mudar a ordem. Na Avançada, manter composição e classificação técnica, alterando somente os avisos financeiros do vendedor |
| 09 | Alternar pedido e recusa de filtro em AR Blue | Só aceitar a configuração correspondente confirmada. UV Premium atende AR premium com UV. Blue Control da PRO LIFE atende LongLife BlueControl |
| 10 | FOTO genérico → pedido expresso de marca ou geração | As 56 ofertas atendem FOTO genérico. Não garantir marca ou geração pelo marcador antigo ou pela referência de reajuste |
| 11 | Exigir pronta entrega | Nenhuma das 119 marcas próprias elegível. Conferir grades das prontas reais |
| 12 | iTop 1,74 Digital Trio Easy Clean, −14,00 → −14,25, sem cilindro | Na edição estudada passar de R$ 2.856 para R$ 3.576, salvo exceção confirmada. Nunca indicar o adicional isolado |
| 13 | Comparar Gamavision 4K, OMEGALUX 4K e Vision Plus 4K | Identidades separadas. Não usar o sufixo nem a representação visual para atribuir equivalência |
| 14 | Só oferta sem grade em faixa conservadora → ultrapassar um limite | Dentro da faixa, sinalizar confirmação. Fora, não apresentar como fabricável |
| 15 | Acrescentar sinônimo de um benefício já registrado | A pontuação técnica não muda. Uma família com mais etiquetas não ganha por repetição |
| 16 | Recusa de foto com sensibilidade à luz → nenhuma alternativa compatível | Respeitar a recusa, explicar o limite e permitir encerrar sem recomendação forçada |

**Validação proposta** — resolver primeiro violações de elegibilidade e preço. Depois conferir preservação de campos e finalidade, coerência da explicação e estabilidade entre modos. Só então calibrar pesos com comparações de pares. Nos empates técnicos da Avançada apresentar as diferenças comprovadas e os preços sem inventar superioridade. Manter a justificativa vinculada à fonte e à edição para reutilização no MB Optical.

<a id="calibracao"></a>
## Calibração de 16/12/2026 · simulações de balcão

**Método.** 294 chamadas em memória de `startRecommendationConversation` da Neosmart, em quatro lotes de 82, 128, 56 e 28, incluindo repetições e controles. Formulário sintético pela função `buildRecommendationCaseInput`, política 2. Base de −2,00 em ambos os olhos, cilindro zero, adição +2,00, idade ausente, sem mapa, IA, histórico, configuração de estrelas ou orçamento salvo indicação específica. Saída de até três opções antes da interface. Sem clientes reais, gravações operacionais ou teste físico. Os resultados são exemplos dirigidos, sem estimativa de frequência na loja.

Código local com modificações preexistentes sobre 4e05a92f. Prefixos SHA-256 de lens-recommendation.ts e evaluation-case-input.ts respectivamente D9F1E12A6961 e C7990B2E2260. Catálogos globais em leitura por edição, combinados somente nos cenários multimarcas. Hoya Novembro 833 ofertas ou edição com PRO LIFE 887, Essilor Setembro 1.418, Haytek Novembro MKP 6 247, OMEGALUX Setembro 65, Gamalab Março 535 e Optilab Abril 366, todos de 2026. Não combinar as duas Hoya. Vision fora. Os recortes simulam disponibilidades hipotéticas de loja.

### 1. A finalidade vem antes dos pontos

| Atendimento | Motor atual | Critério para a próxima rodada |
|---|---|---|
| Primeira multifocal, sem queixa | Nas cinco tabelas gerais as famílias e preços coincidiram com a receita isolada. Ambas já carregam adaptação rápida pela adição | Retirar a inferência. Preservar neutralidade inclusive nas justificativas |
| Leitura 5 h ou direção 6 h na Hoya | Mesmo trio Argos HD, LifeStyle 4 e Amplus HD | Dentro da LifeStyle, avaliar Indoor para leitura e Outdoor para direção, se disponíveis. Urban sem rotina. Manter longe no par único |
| Computador 8 h e celular 3 h | Hoya repetiu LifeStyle 4, Balansis Pro e 4i. MySelf e Profile isoladas empataram em 24,4 e na direção em 20,4 | Ativar D2 e D3 uma vez. Uma dificuldade ao alternar muda a prioridade para D6. Personalização depende do processo efetivo |
| Só incômodo no intermediário | 12 de 15 posições ocupacionais. Hoya 2, Essilor 3, Haytek 2, Gamalab 2 e Optilab 3. Todas as cinco abriram com ocupacional | Com uso geral preservado e categoria multifocal forçada houve três opções por tabela. Exemplos para avaliar incluem LifeStyle 4, Precise Next e Gamavision 4K. Conferir evidência de D2 separadamente |
| Segundo par de escritório | Haytek Drive apareceu antes da Office com ADD +2 e +1. Sem Drive e restringindo a ocupacional com +2, sobrou Office por R$ 1.619,88 | Aceitar uma única solução. Verificar alcance. A 1,8 m, WorkStyle Screen 2 m é candidata. Com ADD +1, WorkSmart 400 passa pela adição e 200 falha |
| Essilor sem processo confirmado, sem rotina | XR Track Lite R$ 6.239. Retirando Track, Track Lite e XR Pro e fixando multifocal, XR Design R$ 5.559 | Só liberar processos obrigatórios confirmados. O controle retirou famílias inteiras na Essilor. A Optilab requer separar variantes dentro da família |
| Visão simples −3,00 em ambos, sem ADD | Acetato grosso pequeno apresentou 1,50 e 1,53. Metal grande trouxe três 1,67 | Conservar sensibilidade à armação. Revalidar a pertinência do apoio antes de apresentar SYNC III ou Boost |
| iTop 1,74 Digital Trio Easy Clean isolada | R$ 2.856 tanto em −14,00 quanto em −14,25, sem cilindro | Na edição estudada, somar R$ 720 no segundo caso, total R$ 3.576, salvo exceção confirmada. Bloquear preço incompleto antes de comparar orçamento |

### 2. Orçamento e tratamento

Hoya, Essilor e Haytek com rotina digital de 8 h e 3 h, sem famílias Essilor Track ou XR Pro. De R$ 500 a R$ 1.600 em passos de R$ 50, sem rigidez, Hoya rígida e Haytek rígida. Referência flexível. Os totais abaixo contam listas e posições separadamente.

| Rigidez | Listas | Listas com alguma acima de 130% | Listas sem nenhuma no valor | Posições acima de 130% |
|---|---:|---:|---:|---:|
| Nenhuma | 23 | 6 | 3 | 9 |
| Hoya | 23 | 7 | 5 | 14 |
| Haytek | 23 | 6 | 5 | 13 |
| Total | 69 | 19 | 13 | 36 |

Das 207 posições, 98 dentro do valor, 67 até 15% acima, 6 na faixa excepcional e 36 além de 30%. As 13 listas sem opção no valor incluem casos sem solução demonstrada. Em R$ 800 e R$ 850 com Hoya rígida, a Go! de R$ 719,88 apareceu em outros recortes idênticos sem rigidez e sumiu da lista rígida. Em R$ 700 com Hoya rígida saíram R$ 6.219, R$ 899 e R$ 5.559. Cortar apenas no fim deixaria a lista vazia na margem usual, embora a Go! caiba nela. Reservar os candidatos antes de reduzir a lista e reaplicar limites após cada recomposição.

**Teste de fronteira sem rigidez.** Em R$ 625, Precise Next Verniz HC R$ 519 e Amplus HD Hi-Vision Hard R$ 599 entraram sem AR. Em R$ 626 saíram ambas e restaram XR Design R$ 6.219, Go! AR Verde R$ 719,88 e Amplus HD R$ 899. A margem de 15% passa de R$ 718,75 para R$ 719,90. A Go! passa a caber, desativando a exceção de orçamento sem AR em `treatment.ar_selection`. O preço da XR Design está fora da regra aprovada nas duas rodadas.

**Decisão 1A aprovada.** Se AR for desejável e dispensável, manter uma opção adequada sem AR dentro do valor e outra com AR na margem quando houver benefício pertinente. Informar claramente a diferença de tratamento. Se AR for obrigatório, preservar a exigência. Se houver teto absoluto, respeitá-lo. Com teto de R$ 626 e AR obrigatório, nenhuma das três ofertas acima serve. Com orçamento flexível e AR opcional, comparar por iniciativa do vendedor a Go! com a Precise Next de R$ 519. Os R$ 200,88 se referem ao par completo, com mudança de desenho, material e tratamento.

**Estabilidade.** Em cinco pares de controles com catálogo completo das três marcas, inverter somente a ordem das ofertas trocou o alvo Kodak Precise Next por Precise no digital de R$ 700. Ambas 1,50 incolor Trio Easy Clean a R$ 729 e 24,5 pontos. Aplicar a continuidade e o ganho documentado da Next antes do desempate por identificador estável. Também manter pendente a associação incorreta de No-Risk simples a BlueControl, observada em Amplus e PRO LIFE. Repetir com a mesma fotografia do catálogo, variando a ordem de famílias, tratamentos e ofertas.

### 3. Pontuação experimental e dois modos

Exercício separado em memória. A Avançada ainda não existe no motor. Os números são prioridades de informação para testar em comparações, sem escala clínica ou pontuação de qualidade universal. Resolver primeiro finalidade, fabricação, recusas, condições obrigatórias, preservação do essencial e montagem. D9 informativa. Só considerar diferencial com evidência aplicável ao pedido. Desconhecido não demonstra inferioridade.

- **5** para a prioridade explícita que diferencia as opções. Se houver conflito entre duas prioridades indispensáveis, verificar cobertura de ambas antes de desempatar.
- **2** por dimensão distinta de rotina relevante e **1** por contexto secundário independente, com soma secundária limitada a **4**. Usar a maior intensidade por necessidade. Uma queixa não soma novamente as horas da mesma tarefa. Sinônimos, idade ausente e primeira multifocal não geram pontos.
- **0** comercial na Avançada. Na convencional, testar laboratório e família como um único desempate entre opções semelhantes, após as regras de rigidez e orçamento. Manter o vencedor técnico externo quando cabível. Não aplicar a soma ao preço, ao nível da marca ou à quantidade de etiquetas.

**Sensibilidade aritmética.** Doze confrontos em que uma opção tem vantagem na prioridade e a outra acumula 0, 3 ou 4 pontos secundários, respectivamente quatro, dois e seis confrontos. Com prioridade 3, houve quatro vitórias, dois empates e seis derrotas. Com 4, seis vitórias e seis empates. Com 5 ou 6, doze vitórias. Cinco é o menor inteiro que preserva a prioridade neste desenho. O teste confirma a propriedade matemática escolhida. A preferência do vendedor ainda precisa ser medida.

**Comparação de balcão com preços reais.** Três consultas adicionais de candidatos antes do corte retornaram 252 composições multimarcas digitais, 24 Haytek e 14 de marcas próprias nos recortes estudados. Para isolar desenho, usar Haytek 1,56 sem filtro adicional, AR Verde, Light R$ 959,88, Smart R$ 1.319,88 e Top R$ 1.859,88. Mantida a elegibilidade e verificada a montagem, comparar os seguintes relatos.

| Relato sintético | Primeira técnica entre as três | Convencional sob teto absoluto |
|---|---|---|
| Balanço ao andar ou dificuldade lateral, em casos separados | Smart por D4 ou D5 | R$ 1.400 permite Smart. Não deslocar para Top só pelo preço |
| Demora para alternar papel e monitor ou demanda de contraste com iluminação variável, em casos separados | Top por D6 ou D8 | R$ 1.400 exclui Top. Verificar se Light ou Smart atende ao restante e explicar a limitação. R$ 2.000 permite Top |
| Mesmas queixas, teto de R$ 1.000 | Manter a primeira técnica e avisar apenas o profissional | Só Light cabe entre as três. Se o diferencial for indispensável, procurar fora do recorte ou encerrar sem proposta |

Quatro relatos × três tetos × três preferências de família = 36 comparações teóricas. Em 18 a líder técnica coube e em 18 ficou acima do teto. A ordem técnica independe da preferência por construção. A simulação não prova superioridade entre fabricantes nem garante que a alternativa mais barata resolva a queixa. Nenhuma posição precisa ser preenchida por obrigação.

**Cobertura pendente.** Os 16 cenários anteriores continuam como critérios de aceitação. Ainda falta testar integralmente a liberação por equipamento e credenciamento, medidas por olho e troca de armação, histórico satisfatório, variantes Blue e FOTO, pronta entrega, grades conservadoras, sinônimos e recusa sem saída. Repetir com mapa e configuração efetiva da loja antes de liberar. As simulações acima não homologam os dois modos.

<a id="calibracao2"></a>
## Segunda calibração de 16/12/2026 · lente anterior e adaptação

### 1. Decisões recebidas da primeira rodada

- **1A e 2A.** Proteger a alternativa no orçamento mesmo sem AR se dispensável. Com referência flexível de R$ 800, a Amplus HD de R$ 899 pode ser alvo da Hoya rígida por ganho justificável. Manter a Go! de R$ 719,88. Teto absoluto continua valendo.
- **3A na Avançada e 3B na convencional.** No exemplo de balanço com ambas adequadas e viáveis, Smart é a primeira técnica. Na convencional, Top é o alvo comercial e Smart precisa aparecer como alternativa pertinente. Preservar a posição técnica da Smart na explicação interna. Não atribuir à Top uma vantagem em balanço só pela categoria. A escolha trata deste exemplo, sem promoção universal de Top. A tela do cliente permanece neutra.
- **4A e 5A.** Em igualdade de condições, preferir geração moderna com ganho documentado. A prioridade declarada prevalece sobre o acúmulo secundário. Manter 5 contra no máximo 4 como referência de teste. Separar a avaliação de adequação da função comercial.

### 2. O que foi medido

Mesma função, edições, receita e política da [primeira rodada](#calibracao), com uso atual de multifocal declarado. Sem IA, mapa ou histórico real. Conferidos os mesmos hashes dos dois arquivos principais. Em memória, 557 execuções do motor atual em quatro lotes. A referência veio de família e versão do catálogo. Dados de satisfação geral, variante anterior, último par bem-sucedido e subtipos de queixa ainda não chegam como campos estruturados completos. Esses temas são simulados em separado na seção 5. Os valores são preços de pares da simulação, sem confirmação de disponibilidade na loja.

| Lote | Execuções | Desenho do ensaio |
|---|---:|---|
| A | 192 | Seis recortes, cada qual sem referência ou com três modelos, em oito situações. Base, dificuldade importante, incômodo de adaptação, intermediário, perto, escritório, trocar marca e R$ 1.500 |
| B | 144 | 63 testes Comfort Max e XR Design, 12 de escritório, dois de versão da referência, 32 Haytek, 15 Kodak e 20 de marcas próprias com LifeStyle |
| C | 119 | 72 comparações de gerações com composição controlada, 20 Gamalab e 27 multimarcas com e sem rigidez |
| D | 102 | 48 Haytek rígida, 18 Hoya com uso geral forçado para controle e 36 variando adição em Essilor, Haytek e Hoya |

No lote A, referências por recorte. Hoya com Argos HD, LifeStyle 4 e MySelf Profile. Essilor com Precise, Comfort Max e XR Design, excluindo famílias Track e XR Pro. Haytek com Light, Smart e Top. OMEGALUX e Hoya com PRO LIFE juntas usando PRO LIFE VI, 4K e IN. Gamalab com Gama HD, Gamavision 4K e Quantum A.I. Optilab com Precise, Unique Infinite e XR Design. Saída bruta, inclusive variantes que exigem revisão de pedido.

| Recorte | Mesmas famílias na mesma ordem e mesmos preços ao informar o modelo, em 24 comparações | Também mesmos pontos |
|---|---:|---:|
| Hoya | 23 | 16 |
| Essilor | 2 | 0 |
| Haytek | 24 | 24 |
| OMEGALUX e Hoya com PRO LIFE | 24 | 24 |
| Gamalab | 17 | 16 |
| Optilab | 0 | 0 |
| Total | 90 | 80 |

Oito das 18 referências tinham nível reconhecido, incluindo a associação indevida da Gamavision. As dez restantes deram exatamente as mesmas famílias, preços e pontos nas 80 comparações. Em `resolveCurrentLensBenchmark` a família sem nível não gera parâmetro de evolução. Em `applyCurrentLensUpgradePreference`, com nível e sem economia, subir um nível soma 12, descer retira 40 e pode eliminar a opção se existir alguma no nível atual ou superior. Repetir família no mesmo nível retira 4 e outra família no mesmo nível ganha 2. A escolha por economia pula esse ajuste. Essa escala é a vigente no código e não deve ser somada diretamente aos pesos experimentais 5 e 4.

### 3. Casos que mudam a escolha

**Gerações emparelhadas.** Essilor, 1,50 incolor Crizal Easy Pro, somente as duas ofertas de cada confronto. Alternar sem histórico, geração tradicional e geração mais recente. Testar base, perto, dificuldade importante e economia. Repetir com ordem do catálogo invertida. Na base com geração recente identificada, o rastreamento mostrou ambas com 23 antes do ajuste e 25 contra 19 depois.

| Usa hoje | Outra geração colocada primeiro na base | Mesmo preço por par |
|---|---|---:|
| Kodak Precise Next | Precise | R$ 939 |
| Varilux Comfort Max | Comfort | R$ 2.009 |
| Varilux Liberty 3.0 | Liberty | R$ 1.399 |

Nos 18 controles com geração recente informada fora de economia, a tradicional apareceu primeiro em todos. São nove situações em duas ordens. Em 12 dos 36 pares do lote completo, inverter a entrada mudou a primeira opção. Não confundir posição com alvo. No recorte amplo só das duas famílias Precise, o motor chegou a devolver apenas a tradicional ao informar Next. Aplicar 4A e preservar repetição explícita. Trocar por um produto antigo requer motivo específico.

**XR Design e orçamento.** Apenas XR Design e Comfort Max, R$ 2.200. Sem referência, Comfort Max incolor Easy Pro R$ 2.009 e XR Design Blue UV Easy Pro R$ 5.559. Com XR Design atual, só a XR Design. Com economia, reaparece Comfort Max Blue UV Trio Easy Clean R$ 1.979. A composição mudou. Uma versão de referência propositalmente incompatível reproduziu a base sem modelo. Preservar o histórico confiável e a alternativa compatível com o preço, explicando separadamente desenho, filtro e AR.

**Outra finalidade.** Em escritório com XR Design atual, a Essilor retornou só Roadpilot por R$ 989. Em economia voltaram Softwear, Interview e Immersia Room. Com as três tabelas gerais juntas e XR Design atual, sem rigidez saiu só Roadpilot, Haytek rígida só Drive e Hoya rígida só WorkStyle 3. Recomeçar pela finalidade do novo par antes de comparar níveis. Remover também as famílias de direção da busca de escritório.

**Gamalab.** Com R$ 1.500 e Gamavision 4K anterior, sobrou apenas a própria por R$ 3.760. O resolvedor retornou Vision e premium pela correspondência parcial com “vision 4k”. Alterar exclusivamente o nome da família para “Gama 4K” na cópia em memória eliminou a referência de nível e retornou Hoyalux Amplus R$ 1.368, Kodak Precise R$ 1.353 e Espace Plus R$ 1.392. O controle também afeta a semântica do candidato. Não atribuir toda a diferença a um único ajuste de pontos. Nenhuma tabela alterada.

**Marcas próprias.** Nos 20 testes restritos a PRO LIFE VI, OMEGALUX 4K e LifeStyle 4, mudar somente o modelo anterior conservou ordem, preços e pontos em cada uma das cinco situações. Tratar PRO LIFE VI e 4K como continuidade do desenho, conferindo a composição. LifeStyle 4 continua referência comercial. Não prometer preservação de campos pela relação de preço.

### 4. Adaptação e apresentação

No lote A, marcar apenas Adaptação como incômodo principal repetiu famílias, preços e pontos nas 24 bases. Com adição, o benefício de adaptação rápida já vem ativado. Marcar dificuldade importante mudou famílias ou preços em sete das 24 comparações. Em ensaios específicos da Essilor, a dificuldade mudou o trio com ADD +2,00 e +2,25, mantendo o original com +1,75. No código o bônus condicional depende da adição e de etiquetas de família. Nas nove comparações das três tabelas, acrescentar mais de duas trocas à dificuldade repetiu a saída. A política de tela suprime essa informação com adição. Evitar inferir a causa pelo número de trocas.

No lote D, apenas Light, Smart e Top, Haytek rígida, sem modelo ou com Smart ou Top. Em cada referência, quatro variantes de relato e quatro orçamentos. Em 24 das 48 execuções, sem preço ou com R$ 1.900, saíram três Top. AR Azul R$ 1.919,88, AR Verde R$ 1.859,88 e material com filtro azul e AR Verde R$ 2.159,88. AR Azul designa a cor residual. Com R$ 1.400 ou R$ 1.600 vieram duas Smart e uma Light. O ensaio não informa balanço ao motor atual. Para cumprir 3B em caso de balanço, reservar a Smart antes das variantes redundantes. Com R$ 1.400, Top R$ 1.859,88 excede inclusive os 30%. Com R$ 1.600 entra apenas na faixa excepcional, sujeita a ganho pertinente e abertura do cliente.

### 5. Proposta de calibração em casos de balcão

Experimento aritmético separado, sem alterar a Torre. Uma opção responde à queixa e recebe 5, a outra preserva o desenho conhecido. Variar o apoio secundário de cada opção de 0 a 4 em passos inteiros. Para cada bônus fixo de continuidade, 25 confrontos hipotéticos. Com bônus zero, a prioridade vence todos. Com +1 já ocorre um empate. Com +2 há dois empates e uma inversão. Com +3 há três empates e três inversões. Com +4 há quatro empates e seis inversões. O risco também existe se somar estrelas ao resultado técnico.

**Proposta.** Manter a continuidade fora da soma. Proteger explicitamente o que funciona, comparar apenas o aspecto que o cliente quer mudar e desempatar pela experiência positiva entre opções adequadas. Identificar quando o problema já passou. Evitar premiar ou penalizar toda a família por uma queixa de tratamento. Sem satisfação informada, manter a busca de evolução comercial sem presumir rejeição ao desenho atual.

| Relato simulado | Convencional proposta | Avançada proposta |
|---|---|---|
| “Uso Precise Next e estou satisfeito.” | Preservar Next como referência. Exigir benefício específico para descer à Precise ou subir de linha | Continuidade se adequada, sem vantagem por preço |
| “Uso Precise tradicional, vejo bem e não pedi para repetir.” | Confrontar continuidade com ganho documentado da Next no mesmo preço. Validar qual prevalece | Manter a experiência positiva na comparação, sem pressupor que precisa mudar |
| “Demorei um mês, mas agora adoro a Smart.” | Preservar Smart. Não classificar como falha ativa. Top apenas com benefício pertinente | Registrar adaptação passada e resultado atual separadamente |
| “Vejo muito bem com a Top, mas os reflexos me incomodam.” | Comparar configurações de AR comprovadas antes de mudar desenho | Investigar reflexo e preservar os campos satisfatórios. Não presumir filtro azul |
| “A Top atual balança. Antes eu estava bem com a Smart.” | Validar se a falha do próprio alvo deve transferir a prioridade comercial à Smart | Usar Smart anterior como referência positiva e investigar a montagem atual antes de concluir causa |
| “Já troquei duas vezes e ainda não me adaptei.” | Aproveitar o detalhe opcional de adaptação. Sem causa informada, sinalizar investigação ao vendedor | Separar balanço, periferia, foco e postura. Se houver suspeita de montagem, orientar conferência sem prometer solução |
| “Uso XR Design e quero um segundo par para mesa e monitor a 1,8 m.” | Preservar preferências pertinentes de tratamento. Reiniciar a seleção pelo alcance de escritório | Verificar versão e distância, por exemplo WorkStyle Screen 2 m quando elegível |

**Decisões 1A, 2A e 3A.** Cliente satisfeito com Comfort tradicional, sem pedido de repetição e mesmo preço e composição da Comfort Max. Priorizar Max e manter a tradicional como continuidade. Se a Top já falhou e a Smart anterior funcionava, com montagem conferida, transferir o alvo à Smart inclusive na convencional. Após várias tentativas frustradas sem causa identificada, preservar as indicações convencionais e sugerir discretamente a Avançada ao vendedor. Entrevista detalhada no PC. Nenhuma pergunta obrigatória nova no tablet.

<a id="calibracao3"></a>
## Terceira calibração de 16/12/2026 · evolução, índice, material, armação e tratamento

**Escopo.** 912 execuções de `startRecommendationConversation` e 21 inspeções adicionais de candidatos com `recommendLensConfigurations` antes da diversidade. Mesmos hashes e método da primeira rodada. Hoya Novembro sem PRO LIFE, Essilor Setembro e Haytek Novembro MKP 6. Recortes gerais sem Track e XR Pro. Configurações hipotéticas, sem IA, mapa, medidas, encomenda ou cliente real. Pontos da versão local da Neosmart. As comparações de política são propostas para discussão. Não representam execução da Avançada.

| Lote | Execuções | Controle |
|---|---:|---|
| Evolução | 84 | Hoya, Hoya com Essilor e as três juntas. Sem orçamento ou R$ 1.000, 1.500, 2.000, 2.500, 3.000 e 4.500. Com e sem Argos HD anterior, equilíbrio e economia |
| Armação | 140 | Sete receitas, cinco armações, quatro condições de investimento ou estética |
| Tratamentos | 144 | Cada tabela e conjunto, 18 perfis, sem valor ou R$ 800, visão simples −2,00 |
| Histórico | 126 | Três graus, três armações, sete perfis de histórico e resistência, sem valor ou R$ 1.000 |
| Rigidez e requisitos | 99 | 72 com visão simples −3,00 em metal grande, 3 No-Risk isolada e 24 de exigências diretas |
| Fronteiras | 124 | 12 de Optifog e No-Risk, 72 multifocais a R$ 625, 626 e 800, 40 de índice entre −4,25 e −5,50 |
| Composição | 102 | 72 de VS Essilor Surfaçada incolor Easy Pro e 30 cruzamentos de tipo e tamanho |
| Composição e foto | 93 | 72 de VS Essilor Surfaçada Blue UV Easy Pro, cinco de telas e 16 de multifocal foto |

### 1. O bônus favorece o salto de categoria

O ajuste usa três faixas comerciais genéricas. Entrada, intermediária e premium não reproduzem a sequência de gerações de cada fabricante. Apenas uma referência de entrada pode gerar +24. Um candidato sem classificação específica pode cair na faixa intermediária. Na Hoya isolada, as sete inspeções com Argos não acharam candidato com +24. Em economia, a identificação da Argos manteve as mesmas saídas nas 21 comparações.

Argos HD atual, −2,00 nos dois olhos, ADD +2,00, R$ 1.000, três tabelas, equilíbrio. Comparação das mais pontuadas de cada faixa acima da atual antes de diversificar.

| Configuração 1,50 incolor | Par | Pontos antes do ajuste de evolução | Ajuste | Depois |
|---|---:|---:|---:|---:|
| Kodak Precise Next, Crizal Easy Pro | R$ 939 | 29,00 | +12 | 41,00 |
| Kodak Network UHD, Trio Easy Clean | R$ 1.019 | 23,06 | +24 | 47,06 |

A composição mais cara recebe o tratamento de nível 2 na escala interna contra 3 da Easy Pro. A Network abriu a lista e a Next saiu dela. A ordem inicial já incluía outros fatores comerciais e financeiros. Não interpretar a primeira posição como alvo da loja.

Nas 14 inspeções multimarcas, a melhor premium superou a melhor intermediária em seis antes desse ajuste e em 14 depois. Somar somente um ponto de vantagem relativa já a levaria a 12 vitórias. A amostra repete sete orçamentos em dois catálogos parcialmente sobrepostos. Em nove das 14 apresentações com referência e sem economia, todas as vagas receberam +24. O salto também pode reduzir o preço. A R$ 2.500, Unique Infinite de R$ 1.519 superou Comfort Max de R$ 2.189 após o ajuste.

**Proposta.** Retirar a recompensa pela quantidade de faixas puladas. No convencional, procurar evolução comercial dentro da linha comparável, exigindo ganho pertinente para justificar investimento adicional. Admitir salto quando houver motivo demonstrável, preservando tratamento relevante, orçamento e continuidade. Entre linhas diferentes, comparar tarefa e composição. Na Avançada, nenhuma recompensa por faixa comercial.

### 2. Armação e material

Visão simples em ambos os olhos, sem idade, orçamento ou estética informados. Índices na ordem em que as opções saíram. Cilindro zero salvo indicação. O ensaio de cilindro é de disponibilidade e classificação, sem simular espessura física ou montagem.

| Esférico e cilindro | Acetato grosso pequeno | Metal grande |
|---|---|---|
| −1,50 | 1,50 / 1,50 / 1,50 | 1,60 / 1,59 / 1,60 |
| −3,00 | 1,53 / 1,50 / 1,50 | 1,67 / 1,67 / 1,67 |
| −4,50 | 1,60 / 1,60 / 1,59 | 1,67 / 1,67 / 1,67 |
| −6,00 | 1,60 / 1,60 / 1,60 | 1,74 / 1,74 / 1,74 |
| +3,00 | 1,53 / 1,50 / 1,50 | 1,60 / 1,59 / 1,60 |
| +5,00 com −3,00 | 1,60 / 1,60 / 1,59 | 1,67 / 1,67 / 1,67 |
| −2,00 com −3,00 | 1,60 / 1,60 / 1,59 | 1,67 / 1,67 / 1,67 |

Em +5,00 com −3,00, o cálculo conserva os dois meridianos +5 e +2. A espessura não foi medida. Em −3,00, metal pequeno trouxe 1,60 / 1,60 / 1,59 e acetato fino grande também. O tamanho tem efeito próprio. Em −4,25 no acetato grosso pequeno saíram 1,50 / 1,53 / 1,53. Em −4,50 a regra exclui até 1,56. Em metal grande o trio mudou de 1,67 em −5,25 para 1,74 em −5,50. Tratar os cortes como parâmetros do motor, sem prometer espessura.

**Material.** Metal, nylon e parafusada grandes produziram as mesmas saídas em 28 grupos, cruzando as sete receitas com base, economia, estética alta e R$ 1.000. A função de índice usa o mesmo fator de borda para as três. Em −3,00 com parafusada grande, pedir resistência trocou três opções 1,67 por três 1,59. Acrescentar estética alta voltou a três 1,67. Separar material e índice. Para uma exigência de montagem, verificar restrições da oferta e do fabricante, sem garantir compatibilidade pelo número. Se faltar informação, deixar a conferência com o profissional.

**Orçamento.** Em −3,00, metal grande, R$ 1.000, havia Haytek acabada 1,67 AR Verde de R$ 690 e Airwear 1,59 Easy Pro de R$ 849. Oferecer também a opção de índice maior dentro do valor quando adequada. Em −6,00, metal grande, mesmo valor, saíram R$ 690, 1.269 e 4.000. O segundo foi marcado como índice distante e o terceiro ultrapassou até a faixa excepcional. Conferir a lista inteira após a seleção.

### 3. Histórico de peso e espessura

Em −1,50, −3,00 e −5,00, com acetato grosso pequeno, metal grande e parafusada grande, sem orçamento, satisfação com 1,67 levou a três opções 1,67 em nove de nove casos. O mesmo ocorreu com 1,74 nas outras nove listas. Mesmo em −1,50 no acetato grosso pequeno, as três 1,74 custaram R$ 4.000, R$ 4.527 e R$ 3.209. Sem histórico saíram três 1,50, de R$ 1.250, R$ 1.464 e R$ 699. As famílias e os tratamentos também mudaram.

Controle de mesma família, VS Essilor Surfaçada Blue UV Crizal Easy Pro, −3,00 em acetato grosso pequeno, sem orçamento. Com 1,67 anterior e satisfação, vieram Stylis 1,67 R$ 1.799, Airwear 1,59 R$ 939 e Orma 1,50 R$ 729. Mudando só para incômodo, o motor retirou a Stylis e abriu com Orma, seguida de Airwear. O código desconsidera a referência anterior quando há incômodo. O acréscimo estético não compensou o efeito da armação e o limite normal caiu para 1,61. Sem a armação anterior, sem distinguir peso e espessura e sem cálculo, não há evidência de melhora.

**Proposta.** Satisfação confirma uma experiência que vale preservar como referência. Evitar impor o índice antigo às três vagas. Incômodo exige manter a referência para comparação, sem prometer que um índice maior reduz o peso. Se necessário, oferecer detalhe opcional de peso, espessura ou ambos. Não exigir medidas antigas.

### 4. Tratamentos e recusas

- **AR.** Em 29 controles de recusa, todas as 83 composições retornadas foram classificadas sem AR. Na multifocal de R$ 625 com preferência por AR houve duas opções com AR e uma sem, marcada como parcial. Preservar a distinção entre desejo e obrigação e aplicar 1A da primeira rodada na margem de R$ 626.
- **Foto.** Em visão simples −2,00, sensibilidade isolada trouxe 12 fotos em 24 posições. Com recusa explícita, zero em 24. Com preferência por foto, 24 em 24. Na multifocal com R$ 800, a busca conjunta trouxe somente R$ 7.169, 7.031 e 3.779,88. A R$ 1.000 apareceram também Amplus Sensity 2 R$ 1.399 e Go! fotossensível R$ 1.439,88. Ambas seguem além de 130% dos dois orçamentos. Na Haytek isolada a R$ 800 a preferência admitiu Go! incolor AR Azul R$ 779,88. Ao exigir foto essa composição saiu. Se for indispensável, orientar o profissional sobre a inviabilidade e buscar o menor total adequado antes do corte. Se for preferência, permitir alternativa incolor identificada.
- **Filtro azul.** Em oito pares de testes, computador por 3 ou 10 horas deu resultados e pontos iguais. Na mesma Orma 1,50 Blue UV Easy Pro, sem tela foram 15 pontos, com computador 3 ou 10 horas foram 20, celular 2 horas 16,5 e ambos 21,5. A parcela específica do filtro soma 1,5 por dispositivo. Testar um único sinal de telas para esse benefício, mantendo intermediário e perto separados na avaliação do desenho.
- **No-Risk.** Isolando ofertas terminadas em No-Risk, mesmo com recusa de azul as três opções foram nomeadas BlueControl. Exigir filtro azul retornou zero nesse recorte. O erro observado está na identificação exibida do tratamento. Não concluir que um filtro recusado foi efetivamente incluído.
- **Antiembaçante.** Em metal grande, −3,00 e R$ 1.000, com Hoya rígida, o alvo de R$ 409 Hi-Vision Aqua recebeu pedido parcial. Optifog de R$ 1.109 e R$ 1.149 receberam pedido atendido. No controle apenas com Optifog, preferir antiembaçante trouxe três opções e recusar trouxe zero. Passar a exigência diretamente em `requiredFeatures` também trouxe zero. Esse último é teste interno fora das três exigências tratadas pelo intérprete atual. O filtro obrigatório consulta sinalizadores e não reconhece todos os benefícios usados na classificação.

**Decisões da terceira rodada.** 1A elimina o bônus proporcional ao salto e permite evolução por ganho pertinente. 2A usa o índice satisfatório como referência, com alternativas inferiores justificadas. 3A permite detalhar peso, espessura ou ambos somente diante de incômodo. 4A distingue metal, nylon e parafusada conforme resistência e restrições confirmadas. 5A admite índices vizinhos adequados nas transições. 6A conta telas uma vez para filtro azul. 7C conserva o alvo rígido diante de tratamento desejado. Se o tratamento for obrigatório e o grupo não puder fornecê-lo, buscar fora e explicar a exceção ao profissional. 8A permite incolores adequadas quando foto for preferência fora do orçamento, informando ao vendedor o menor valor adequado com foto. Preservar obrigações e recusas. Sem mudança no aplicativo ou no banco.

<a id="calibracao4"></a>
## Quarta calibração de 16/12/2026 · composição comercial

### 1. O compromisso com a loja

**Diretriz aprovada em 7C.** Dar previsibilidade ao lojista sobre a origem do alvo comercial. A preferência do cliente por um tratamento que só outro laboratório oferece deve motivar a comparação. Por si só, não transfere o alvo. Pedido obrigatório, recusa explícita, fabricação, finalidade, viabilidade financeira e falha anterior confirmada continuam sujeitos às decisões anteriores. Quando houver dois rígidos, verificar ambos antes de procurar a exceção fora do grupo.

**Texto sugerido para a configuração do PC.** “A Torre prioriza os laboratórios rígidos para a opção principal. As demais opções podem vir de outros laboratórios. Em situações excepcionais, como uma exigência do cliente ou um limite de orçamento que o grupo não consegue atender, a Torre pode escolher outra origem e informar o motivo ao vendedor.”

**Texto sugerido no tablet, somente quando houver exceção.** “Filtro azul obrigatório. Nenhuma opção Haytek disponível atende ao pedido. A Hoya tem uma opção por R$ 899.” Distinguir falta de oferta compatível de informação insuficiente. Manter a explicação interna, sem confirmação adicional de rotina, selo ou destaque na tela do cliente. Se ninguém atender, explicar a condição impeditiva sem escolher uma oferta incompatível.

### 2. Ensaio do motor atual

675 chamadas de `startRecommendationConversation` e 18 inspeções extras antes da seleção por diversidade. Neosmart local, mesmos dados de referência da terceira rodada. Multifocal −2,00 em ambos, ADD +2,00, política 2, loja equilibrada, tecnologia e estética médias, três estrelas neutras, salvo variação indicada. Hoya Novembro, Essilor Setembro sem famílias Track e XR Pro, Haytek Novembro MKP 6, e OMEGALUX Setembro nos controles próprios. Formulários sintéticos, sem mapa ou IA. O alvo observado é o papel interno `target` retornado pelo motor. As saídas não representam a configuração de uma loja real, testes de interface ou execução da Avançada.

| Lote | Chamadas | Variações |
|---|---:|---|
| Composição principal | 180 | Sem rotina, incômodo de perto ou computador 8 h e celular 3 h. Sem orçamento ou R$ 800, 1.000, 1.500, 2.200 e 3.500. Sem rígido, três individuais e três duplas nas duas ordens |
| Estrelas | 123 | 108 combinações de pesos de Haytek e Top, orçamento e rigidez. 15 controles de geração em 1,50 incolor Crizal Easy Pro |
| Exceções | 144 | Antiembaçante, foto, azul, recusa de foto com sensibilidade, AR e escritório. Três valores, quatro configurações de rigidez, dois controles por cenário. Antiembaçante em visão simples −3,00, metal grande |
| Oferta limitada | 58 | 40 controles Haytek Freeform 1,56 e 18 OMEGALUX 1,56 Easy Clean com uma a três famílias, variando rigidez e orçamento |
| Recortes e pedidos | 72 | 36 recortes de oferta e 36 exigências de laboratório com R$ 1.500 |
| Limites comerciais | 98 | 50 testes de estrelas em duas ordens da dupla Hoya e Haytek, 24 de filtro azul e 24 com peso de laboratório e família variando juntos de zero a cinco |

### 3. Rigidez, orçamento e diversidade

Retiradas as 54 repetições por inversão da ordem das duplas, restam 108 listas rígidas e 18 livres no lote principal. Inverter a ordem não modificou nenhuma lista nesses 54 pares nem nos 25 pares adicionais com estrelas variadas. Hoje a dupla funciona como grupo. Com pesos neutros, Hoya e Essilor deram 17 alvos Essilor em 18 casos. Hoya e Haytek deram 17 Hoya. Essilor e Haytek deram 18 Essilor. A ordem de cadastro não equivale a preferência ou rodízio.

| Configuração | Listas | Três famílias distintas | Um único laboratório | Sem opção no valor informado |
|---|---:|---:|---:|---:|
| Livre | 18 | 18 | 6 | 0 |
| Hoya rígida | 18 | 11 | 0 | 1 |
| Essilor rígida | 18 | 5 | 17 | 1 |
| Haytek rígida | 18 | 10 | 0 | 0 |
| Duplas sem repetir a ordem | 54 | 21 | 34 | 3 |

O alvo pertenceu ao grupo em 108 de 108 listas. Em 51, todas as vagas vieram de um laboratório. Nas 51 havia candidato de outro laboratório antes do corte, dentro do preço quando informado. Isso demonstra possibilidade de comparação, sem provar equivalência ou impor diversidade. Seis listas repetiram a mesma família três vezes. Em 44 a terceira custava menos que o alvo, em 34 custava o mesmo e em 30 custava mais. Uma opção consultiva precisa diferir em algo que mude a decisão. Origem do catálogo, marca e desenho são informações distintas.

**R$ 800, rotina digital e Hoya rígida.** XR Design R$ 6.219, Amplus HD BlueControl R$ 899 e Precise Next Blue UV R$ 889. O alvo cabe na margem de 15%. A apresentação perdeu todas as opções até R$ 800. O conjunto anterior ao corte tinha Go! AR Verde R$ 719,88 e Precise Next incolor Trio Easy Clean R$ 729. Proposta de manter a Amplus se o adicional for pertinente, reservar pelo menos uma das duas acessíveis e dispensar a opção de maior investimento se faltar diferencial cabível. As cinco listas rígidas sem opção no valor ocorreram nesse mesmo perfil e também passaram de 130% em outra vaga. São cinco configurações do mesmo caso.

**R$ 2.200, Haytek rígida e sem rotina.** Comfort Max Blue UV R$ 2.189, Top AR Verde R$ 1.859,88 e Comfort Max incolor R$ 2.009. Na inspeção havia Network UHD Easy Pro R$ 1.229 em outro recorte restrito e Unique Infinite R$ 1.519 na apresentação livre. Considerar economia ou outro desenho no terceiro lugar se a diferença entre as duas Comfort Max não tiver relevância. Não inventar necessidade de filtro para justificar a primeira.

**Sem referência mais cara.** No recorte OMEGALUX com orçamento de R$ 4.000, 4K R$ 3.778, Digital R$ 2.160 e IN R$ 1.090 apareceram sem rigidez. Com rigidez sobrou apenas 4K. A rotina `applyRigidLaboratoryPresentation` encerra quando não acha oferta mais cara, antes de buscar uma alternativa de menor preço. No recorte Haytek sem orçamento, Top, Smart e Light com AR Verde deram lugar a três versões da Top com rigidez. Uma ação comercial pode tanto reduzir quanto multiplicar opções semelhantes.

### 4. Estrelas e identidade do alvo

O motor soma cinco pontos por estrela de distância de três, separadamente para laboratório e família. Com cinco em ambos são +20 e com zero em ambos são −30. A diferença possível de 50 pontos é da escala atual. Não misturar com a escala de prioridade proposta na primeira calibração.

**Sem rigidez, R$ 1.500.** Com cinco estrelas para Haytek e Top, a Top de R$ 1.859,88 virou alvo, quase 24% acima. A Smart de R$ 1.319,88 e a Liberty 3.0 de R$ 1.399 estavam disponíveis. Pela diretriz aprovada, a faixa excepcional só pode ocupar uma alternativa com motivo e abertura do cliente. Estrelas não autorizam essa extensão.

**Sem rigidez, R$ 2.200.** Com quatro estrelas para Haytek e Top, a Top de R$ 2.159,88 apareceu primeiro e a Comfort Max de R$ 2.189 recebeu o papel de alvo. Com cinco em ambos, as duas trocaram de posição. A inversão especial depende da preferência forte e da comparação com o segundo colocado. Sem ela, o motor atribui o papel por posição mesmo se a primeira tiver maior pontuação. Em oito controles livres com uma única opção, ela foi rotulada internamente como referência de preço. Definir a identidade do alvo antes da posição e preservá-la quando houver uma ou duas ofertas.

**Gerações.** Com cinco para a tradicional e zero para a posterior, Precise Next, Comfort Max e Liberty 3.0 herdaram as cinco da tradicional. Todas chegaram a 33 pontos, empatadas com suas antecessoras. Resolver preferência pela família exata, geração e edição. Zero continua como última preferência. Testar estrelas como desempate entre adequações semelhantes, primeiro laboratório e depois família.

### 5. Exceções controladas

| Situação | Resultado atual | Conduta proposta segundo as decisões |
|---|---|---|
| Haytek rígida, R$ 1.000, Light 1,56 AR Verde, Amplus HD BlueControl e Precise Next incolor como bases disponíveis | Desejo de azul deixou só Light R$ 959,88. Exigência de azul transferiu para Amplus R$ 899 | Com desejo, manter Light e reservar Amplus, que atende ao desejo e custa menos. Com obrigação, transferir e explicar ao vendedor |
| Hoya rígida, antiembaçante desejado, R$ 1.000 | HILUX Hi-Vision Aqua R$ 409 como alvo parcial, Optifog R$ 1.109 e R$ 1.149 | Preservar Hoya e pelo menos uma Optifog. Explicar o que a HILUX não inclui. Na exigência interna de antiembaçante, todas as 12 listas ficaram vazias pela divergência já identificada na terceira rodada. Não confundir a limitação do motor com indisponibilidade do produto |
| Cliente exige um laboratório específico | As 36 listas respeitaram a origem. Nas 18 com rígido diferente houve indicação interna de ausência de elegível no grupo | Explicar que o pedido expresso restringiu a busca, sem atribuir a exceção à fabricação |
| Escritório com Haytek rígida | Drive virou alvo nos seis testes, inclusive forçando categoria ocupacional | Excluir finalidade incompatível antes da seleção. Procurar Office elegível na própria Haytek antes de recorrer a outro laboratório |

**Ordem proposta de montagem.** Validar finalidade, pedido, recusas, preço e disponibilidade. Escolher alvo dentro do grupo quando adequado. Preservar uma opção dentro do valor e a vantagem externa decisiva já aprovada. Uma única alternativa pode cumprir várias funções. Nas vagas livres, comparar evolução, atendimento do desejo, economia, continuidade ou outro desenho. Se o alvo for o mais caro, preservar opções úteis mais baratas. Se faltarem diferenças úteis, encerrar com uma ou duas. Revalidar todas as posições. Na Avançada manter ordenação técnica independente desses pesos.

**Decisões da quarta rodada.** 1A trata dois rígidos como grupo, sem precedência pela ordem. 2A usa estrelas entre opções comparáveis, laboratório antes de família. 3A busca dois laboratórios quando houver opções pertinentes. 4A valoriza separadamente marca e laboratório. 5B mantém a principal sempre no meio das três, mesmo sendo a mais cara, para o vendedor localizar por hábito. 6A limita a duas configurações por família salvo comparação específica solicitada. 7A reserva a terceira vaga para a marca desejada se competir com economia e não houver preocupação financeira. 8A explica a exceção no PC e avisa discretamente o vendedor no tablet quando ocorrer. As regras de uma ou duas opções permanecem. A posição central vale somente na convencional.

<a id="balcao"></a>
## Rodada final de 16/12/2026 · atendimentos completos de balcão

**Escopo.** Simulação em memória com dados fictícios e preços globais. Mesmo motor local e edições da quarta rodada, também Gamalab Março, Optilab Abril e Hoya com PRO LIFE na comparação com OMEGALUX. Não combinar as duas Hoya. A saída atual inclui falhas conhecidas. Não é lista aprovada para venda. A indicação avançada, o relato completo, as sugestões ao vendedor e a apresentação ao cliente foram avaliados conceitualmente. Sem IA, mapa, equipamento físico, medidas, clientes reais ou alteração operacional.

**Método.** 46 roteiros em três condições, original, ofertas em ordem inversa e controle sem rigidez com estrelas neutras. Manter os demais parâmetros, inclusive exigências. Foram 138 chamadas de atendimento, mais 104 controles em 13 roteiros e 46 consultas de candidatos anteriores à composição. Total desta rodada de 242 chamadas de atendimento, acumulado de 2.680 nas cinco rodadas. O controle neutro ainda passa pelas regras comerciais atuais. Não simula o ranking puro da Avançada.

**Leitura.** Na saída original, 34 trios, duas duplas, oito opções únicas e duas listas vazias. Todos os trios tinham o papel interno de principal no meio. Nas duas duplas o papel ficou na segunda, e em três opções únicas faltou a identificação de principal. Em 22 dos 34 trios havia dois ou mais laboratórios. Cinco trios repetiram uma família nas três posições. Entre 42 listas não vazias com orçamento, nove continham preço acima de 130% e oito não tinham nenhuma opção no valor. Os grupos podem se sobrepor. A amostra busca situações difíceis e não estima a incidência nas lojas.

### 1. Comparações para a futura homologação

**02 · Primeira multifocal.** “Uso o computador o dia todo. Pensei em gastar uns R$ 800.” Hoya rígida. Alvo Amplus HD BlueControl de R$ 899. A XR Design de R$ 6.219 deve sair. Go! AR Verde de R$ 719,88 e Precise Next incolor Trio Easy Clean de R$ 729 estavam disponíveis antes da composição. Proposta com três opções se houver diferenças pertinentes, Precise Next, Amplus e Go!, sem selo. Manter a Amplus somente com justificativa da flexibilidade de R$ 99. Não pressupor dificuldade de adaptação ou desejo de filtro. Se o cliente declarar teto absoluto, retirar a Amplus e rever o alvo. Se restarem duas opções, a principal vem primeiro.

**06 e 07 · Escritório ou queixa no monitor.** “Uso XR Design. Quero outro óculos só para o escritório.” Com R$ 1.500 e Haytek rígida, a ordem do catálogo alternou Drive e Office pelo mesmo total de R$ 1.619,88. Em quatro ordenações, duas de cada. Retirar a referência de nível do par de uso geral e excluir Drive e Roadpilot em conjunto deixou Office como alvo nas quatro. Não isola o efeito individual das duas mudanças. As três opções do controle continuavam acima do valor. Buscar uma que caiba antes de apresentar. Na Avançada confirmar alcance e variante. Já para “meu monitor está ruim e uso o mesmo par para sair”, o controle de uso geral devolveu Unique Infinite, Top e Network UHD. Manter longe. Oferecer um segundo par só como complemento.

**08 e 09 · Mesmo formulário, histórias diferentes.** “Com a Top sinto balanço. Com a Smart estava bem.” Se a montagem foi conferida e a Smart continua adequada, a solução anterior ganha prioridade inclusive na convencional. No recorte sem rigidez apareceram Top, Smart e Light, com AR Verde e preços respectivos de R$ 1.859,88, R$ 1.319,88 e R$ 959,88. Não insistir na Top que falhou sem mudança justificável. Para “já troquei várias vezes e ainda não sei o que incomoda”, manter o atendimento convencional e sugerir investigação avançada ao profissional. Hoje as duas entradas produziram três Top. A experiência positiva anterior e a falha detalhada ainda não são entradas completas.

**12 e 13 · Foto desejada ou indispensável.** Com R$ 800, o trio original começou em R$ 2.579,88 nos dois casos. Antes do corte havia Amplus Sensity 2 de R$ 1.399. Se o cliente aceitar incolor, uma Go! AR Azul de R$ 779,88 apareceu no controle econômico, sem filtro fotossensível. Se foto for obrigatória, nenhuma oferta encontrada cabe sequer nos 30%. Manter o total mais próximo como informação ao profissional e aguardar nova faixa antes de propor a venda. Não exibir a incolor como se atendesse.

**16 e 17 · Exceção explicável.** “Gostaria de filtro azul” permite preservar Light AR Verde de R$ 959,88 e apresentar Amplus BlueControl de R$ 899. “Só compro com filtro azul” obriga sair da Haytek nesse recorte. O alvo passa à Amplus. Avisar apenas o vendedor. Exemplo de fala ao cliente, se desejar comparar, “Esta opção inclui o filtro que você pediu e custa R$ 60,88 a menos que a outra. Os desenhos também são diferentes.” Não apresentar oferta recusada para criar comparação.

**18 e 19 · Armação.** Mesmo −3,00, telas e recusa de azul. Na Haytek o alvo em metal grande foi acabada 1,67 AR Verde de R$ 690. Em acetato grosso pequeno foi acabada 1,56 AR Verde de R$ 180. Preservar a diferença de contexto. Não prometer redução exata de espessura. Na parafusada do caso 20, verificar material e compatibilidade antes de atribuir resistência ao índice.

**22 · A principal é a mais cara.** Com OMEGALUX rígida, Digital anterior, R$ 4.000 e Easy Clean 1,56, hoje sai só 4K. Se houver motivo para evoluir e as três forem pertinentes, apresentar Digital R$ 2.160, **4K R$ 3.778 no meio** e IN R$ 1.090. A posição do alvo deve continuar previsível, sem destaque público. A Digital é referência de continuidade. A IN permite discutir redução de investimento e concessões. Sem ganho justificável, rever o alvo antes de ordenar.

**25 · Preço completo.** OD −14,25 e OE −14,00. A iTop 1,74 Digital Trio Easy Clean retornou R$ 2.856. Pelo rodapé estudado, considerar R$ 720 uma vez por par ao ultrapassar o limite em um olho, total R$ 3.576, salvo exceção confirmada. Confirmar aplicação ao par assimétrico com o laboratório antes de fechar o pedido. Com R$ 3.200 a diferença é R$ 376 e precisa ser tratada antes da seleção.

**31, 33 e 35 · Conferência da variante.** O caso 31 recusou azul, mas No-Risk simples foi nomeado BlueControl. No 33 havia Haytek acabada 1,67 AR Verde de R$ 690 entre candidatos e a lista começou em R$ 1.799. Conferir a grade de ambos os olhos e o material antes de aprovar substituição. No 35 a ADD +1,00 permite WorkSmart Room 400 e exclui 200. Não deixar a decisão de variante para um rótulo genérico.

**46 · Terceira vaga, comparação conceitual.** Com telas, queixa de perto e Haytek rígida, a Smart de R$ 1.619,88 ficou no meio. Se houver desejo espontâneo de Hoya, considerar Amplus PNX BlueControl R$ 1.293 como alternativa após validar o benefício. Se a pessoa pedir redução maior, comparar a Go! AR Verde de R$ 719,88 e explicitar a mudança de composição. Não afirmar que o motor atual recebeu esse desejo de marca. As alternativas apareceram na consulta de candidatos. Na Avançada não reservar vaga comercial nem ordenar por valor.

### 2. Registro das saídas originais

Valores em reais por par. (P) identifica o papel interno que o código atribuiu. Não é indicação para colocar um selo. O último campo compara rótulo da oferta, tratamento, preço e ordem ao inverter apenas as ofertas. Dez roteiros mudaram, incluindo variantes de mesmo preço. Ao neutralizar as preferências da loja e a rigidez, 34 mudaram. Usar desempate explícito por geração, benefício, continuidade e identidade estável. Nunca depender da ordem de leitura.

Base de −2,00 em ambos, cil. zero, ADD +2,00 salvo indicação. VS sem adição. Assimétrica significa OD −2,25 cil. −0,75 eixo 90 e OE −1,75 cil. −0,50 eixo 80. Telas representam computador 8 h e celular 3 h. Leitura 5 h e direção 6 h. Perfil equilibrado e estrelas neutras salvo indicação. Os nomes de lojas fornecedoras ao fim do perfil indicam rigidez quando configurada. Os casos são recortes dirigidos. Os controles 08 e 09 usam Top, Smart e Light. Os casos 16 e 17 isolam Light 1,56, Amplus 1,50 BlueControl e Precise Next 1,50 incolor Easy Pro. No 42 a Amplus é No-Risk simples.

| Caso | Perfil e condição de teste | Valor | Resultado observado na ordem original | Inversão |
|---|---|---:|---|---|
| 01 | Só receita, loja livre | — | Varilux XR Design 5559 / Hoyalux iD LifeStyle 4 5295 (P) / Hoyalux iD LifeStyle 4i 5782 | Igual |
| 02 | Primeira, telas, Hoya | 800 | Varilux XR Design 6219 / Amplus HD 899 (P) / Kodak Precise Next 889 | Igual |
| 03 | Argos HD, perto, Hoya e Haytek com Haytek 4 | 1000 | Kodak Network UHD 1019 / Haytek Light 959,88 (P) / Kodak Network UHD 1079 | Igual |
| 04 | Comfort anterior, leitura, só Comfort e Max Easy Pro | 2200 | Varilux Comfort Max 2009 / Varilux Comfort 2009 (P) | Igual |
| 05 | XR Design, perto, só XR Design e Comfort Max | 2200 | Varilux XR Design 5559 | Igual |
| 06 | XR Design, telas, escritório, Haytek | 1500 | Haytek Drive 1619,88 (P) | Mudou |
| 07 | Assimétrica, telas, intermediário, Haytek | 2200 | WorkSmart Room 2173 / Haytek Drive 1619,88 (P) / WorkSmart Room 1823 | Igual |
| 08 | Top anterior, dificuldade de adaptação, Haytek | 1900 | Haytek Top 1919,88 / Haytek Top 1859,88 (P) / Haytek Top 2159,88 | Igual |
| 09 | Adaptação e trocas declaradas, Haytek | 1900 | Haytek Top 1919,88 / Haytek Top 1859,88 (P) / Haytek Top 2159,88 | Igual |
| 10 | Assimétrica, primeira, Haytek e Top 5 sem rigidez | 1500 | Haytek Smart 1319,88 / Haytek Top 1859,88 (P) / Varilux Liberty 3.0 1399 | Mudou |
| 11 | Primeira, telas, loja livre | 626 | Varilux XR Design 6219 / Haytek Go! 719,88 (P) / Amplus HD 899 | Igual |
| 12 | Primeira, foto desejada, Haytek | 800 | Varilux XR Design 7169 / Haytek Top 2579,88 (P) / Varilux XR Design 7239 | Igual |
| 13 | Igual à 12 com foto obrigatória | 800 | Varilux XR Design 7169 / Haytek Top 2579,88 (P) / Varilux XR Design 7239 | Igual |
| 14 | Direção, noite, sensibilidade e recusa de foto, Essilor | 1500 | Kodak Precise Next 1479 / Kodak Precise Next 1319 (P) / Kodak Precise 1319 | Mudou |
| 15 | VS −3, metal grande, desejo de antiembaçante, Hoya | 1000 | VS Essilor Surfaçada 1109 / HILUX Prontas Esfericas 409 (P) / Kodak Single 1149 | Igual |
| 16 | Azul desejado, Haytek, recorte Light, Amplus e Next | 1000 | Haytek Light 959,88 (P) | Igual |
| 17 | Igual à 16 com azul obrigatório | 1000 | Amplus HD 899 (P) | Igual |
| 18 | VS −3, metal grande, telas, recusa de azul, Haytek | 1000 | VS Essilor Surfaçada 849 / Haytek Visao Simples Acabadas 690 (P) / VS Essilor Surfaçada 639 | Igual |
| 19 | Igual à 18 em acetato grosso pequeno | 1000 | Kodak Single 699 / Haytek Visao Simples Acabadas 180 (P) / VS Essilor Surfaçada 639 | Igual |
| 20 | VS −3, parafusada grande, estética e resistência, Hoya | 1800 | NULUX Prontas Asfericas 1709 / NULUX Prontas Asfericas 1589 (P) / NULUX Prontas Asfericas 1589 | Igual |
| 21 | VS −3, acetato grosso pequeno, 1,67 incomoda | — | HILUX Esfericas Surfacadas 1600 / VisuPro SYNC III 1650 (P) / NULUX TrueForm 1464 | Igual |
| 22 | Digital anterior, OMEGALUX rígida, Easy Clean | 4000 | OMEGALUX 4K 3778 (P) | Igual |
| 23 | PRO LIFE VI, leitura, só VI, 4K e LifeStyle 4 | 3800 | OMEGALUX 4K 3778 / PRO LIFE VI 3595 (P) / Hoyalux iD LifeStyle 4 5295 | Igual |
| 24 | Gamavision 4K anterior, perto, Gamalab | 1500 | Gamavision 4K 3760 | Igual |
| 25 | VS iTop, OD −14,25 e OE −14,00 | 3200 | iTop 2856 | Igual |
| 26 | Telas, perto, Haytek, exige Essilor | 2200 | Kodak Unique Infinite 2179 / Varilux Liberty 2059 (P) / Kodak Precise 1599 | Igual |
| 27 | Assimétrica, leitura, Haytek | 2200 | Varilux Comfort Max 2189 / Haytek Top 2159,88 (P) / Varilux Comfort Max 2009 | Mudou |
| 28 | Telas e perto, dupla com Hoya 4 | 1500 | Kodak Network UHD 1389 / Amplus HD 1293 (P) / Kodak Precise Next 1099 | Igual |
| 29 | Igual à 28 com Haytek 4 e Hoya 3 | 1500 | Kodak Network UHD 1389 / Amplus HD 1293 (P) / Kodak Precise Next 1099 | Igual |
| 30 | Direção e leitura, Hoya e Essilor | 1500 | Kodak Precise Next 1479 / Varilux Liberty 3.0 1399 (P) / Varilux Liberty 1399 | Mudou |
| 31 | 46 anos, assimétrica, ADD 1,50, primeira, telas, acetato pequeno, recusa azul e foto, dupla Hoya 4 e Haytek | 1600 | Kodak Unique Infinite 1519 / Amplus HD 1293 (P) / Varilux Liberty 3.0 1399 | Mudou |
| 32 | 62 anos, +2,50 e +2, ADD 2,50, direção noturna, leitura, metal grande, quer AR, Haytek | 2500 | Varilux Liberty 2379 / Haytek Top 2219,88 (P) / Varilux Liberty 2099 | Igual |
| 33 | VS OD −6,50 cil. −1, OE −5, acetato pequeno, estética, AR, recusa foto, Hoya | 1600 | Lentes Essilor Prontas 2399 / NULUX TrueForm 2322 (P) / VS Essilor Surfaçada 1799 | Mudou |
| 34 | VS assimétrica, 11 anos, atividade e quebra, metal grande, recusa foto, Haytek | 1200 | VS Essilor Surfaçada 849 / Haytek Visao Simples Acabadas 130 (P) / VS Essilor Surfaçada 1109 | Igual |
| 35 | 49 anos, ADD 1, escritório e telas, Hoya | 2300 | WorkSmart Room 2448 / WorkSmart Room 2173 (P) / WorkSmart Room 1823 | Igual |
| 36 | 56 anos, LifeStyle 4, assimétrica, perto e telas, satisfeito com 1,53, recusa foto, Hoya e Essilor | 5000 | Varilux XR Design 6219 / Varilux XR Design 5559 (P) / Varilux Comfort 2669 | Igual |
| 37 | VS −3, solar polarizado, sol 6 h, metal grande, Haytek | 1200 | VS Essilor Surfaçada 1359 / VS Essilor Surfaçada 1339 (P) / VS Essilor Surfaçada 1129 | Igual |
| 38 | VS assimétrica, telas, acetato pequeno, economia, AR sem azul, Essilor | 1000 | Kodak Single 699 / VS Essilor Surfaçada 639 (P) / VS Essilor Surfaçada 429 | Igual |
| 39 | Assimétrica, ADD 2,25, economia e AR, Essilor e Haytek | 1300 | Kodak Precise 789 / Kodak Precise 729 (P) / Varilux Liberty 3.0 1189 | Mudou |
| 40 | Assimétrica, sol 4 h, sensibilidade e foto obrigatória, Haytek | 1700 | Amplus HD 1793 / Haytek Light 1679,88 (P) / Amplus HD 1399 | Mudou |
| 41 | Assimétrica, primeira, telas, AR e pronta obrigatória, Essilor | 1800 | Sem opção | Igual |
| 42 | Azul obrigatório sem opção no recorte, Haytek | 1000 | Sem opção | Igual |
| 43 | Só Digital e IN, OMEGALUX rígida | 2300 | OMEGALUX DIGITAL 2160 / OMEGALUX IN 1090 (P) | Igual |
| 44 | Só 4K, OMEGALUX rígida | 4000 | OMEGALUX 4K 3778 (P) | Igual |
| 45 | VS assimétrica, metal grande, telas, antiembaçante e recusa azul, Hoya | 1300 | NULUX iDENTITY V+ 4189 / NULUX Prontas Asfericas 1269 (P) / VS Essilor Surfaçada 1109 | Mudou |
| 46 | Assimétrica, ADD 1,75, telas e perto, Haytek 4 | 1800 | Kodak Precise Next 1759 / Haytek Smart 1619,88 (P) / Kodak Precise 1599 | Igual |

### 3. Critérios para encerrar a validação futura

Repetir a bateria após implementação. Nos 13 controles extras, cada caso usou ordem original, inversa e identificador crescente e decrescente, com e sem a alteração em memória. Economia nos casos 02, 11, 12 e 13. Sem referência nos casos 05 e 24. No 06 também retirar famílias de direção. Forçar multifocal no 07. Retirar rigidez no 08 e 22. Neutralizar estrelas no 10. Retirar Precise tradicional e Liberty tradicional nos 14 e 30. Confirmar resultados por composição e por papel, sem congelar os erros como comportamento esperado.

Antes da entrega, verificar grade dos dois olhos, preço integral, variantes e requisitos de pedido, recusa e objetivo, orçamento preservado e motivo de exceção. Com três opções a principal fica no meio. Com duas, primeira. Com uma, a única é principal. Com zero, limpar a apresentação anterior e orientar o vendedor. Comparar o mesmo caso na Avançada variando apenas orçamento, pesos e rigidez. A ordem técnica deve permanecer estável. Testar a conferência no tablet e o monitor do cliente separadamente. A validação física e a implementação continuam pendentes.

<a id="plano"></a>
## Plano de implementação · 16/12/2026

**Estado** — proposta técnica para revisão. As decisões de produto registradas acima orientam o plano. Nenhuma etapa de implementação ou homologação foi executada nesta rodada.

### 1. Compartilhamento do conhecimento óptico

O MB Optical mantém uma base editorial estruturada e publica revisões imutáveis. A tabela de preços consulta essa base ao abrir os detalhes. A Torre recebe um recorte para os catálogos instalados, guarda uma cópia local e aplica suas próprias regras. Este documento continua sendo a memória das decisões. A aplicação não precisará interpretar Markdown.

| Responsabilidade proposta | Quem mantém | Identidade e limites |
|---|---|---|
| Desenho e variante | Administração global do MB Optical | Identificador estável por fabricante, linha, geração e variante. Apelidos ajudam a localizar registros para revisão. Nomes parecidos não autorizam vínculo automático |
| Característica e evidência | MB Optical | Atributo, valor, condição, fonte, mercado, edição, página ou referência, data e confiança. Separar declaração do fabricante, experiência identificada e interpretação. D1 a D8 qualitativas, D9 informativa e personalização condicionada aos parâmetros entregues |
| Relações entre produtos | MB Optical | Indicar origem, destino, finalidade, alcance e evidência. Uma equivalência de reajuste não transfere propriedades ópticas. Evitar deduções em cadeia |
| Vínculo com o catálogo | MB Optical, por edição | Identificadores de edição, família, oferta e tratamento aplicável. Resolver variante, material, tecnologia incorporada, adicionais, exceções de grade e requisitos de pedido. Preços e compatibilidades comerciais continuam no catálogo operacional |
| Capacidades e preferências | Configuração da loja e da Torre | Distinguir equipamento e autorização para pedir de laboratório rígido, estrelas e política comercial. Nenhuma preferência altera um fato óptico |
| Indicação individual | Neosmart | Resolver elegibilidade, adequação, continuidade, seleção e explicação localmente. Receita, entrevista, mapa, medidas e resultado ficam fora do pacote compartilhado |

**Exemplo de ponta a ponta.** As 78 ofertas LifeStyle 4i da referência podem apontar para a mesma descrição. Só uma composição que identifique Indoor recebe a explicação específica dessa variante. A tabela mostra o diferencial e suas condições. A Torre verifica se a variante pode ser pedida e se a rotina ativa esse diferencial. PRO LIFE VI não herda Indoor por usar uma referência de preço da Hoya.

### 2. Pontos de integração verificados

| Caminho atual | Mudança proposta e limite |
|---|---|
| MB Optical · `src/app/api/tower/device/configuration/route.ts` e `src/lib/tower/configuration-snapshot.ts` | Preservar o formato v1 e a descoberta de tabelas. A revisão atual abrange também clientes e armações. Identificar a parte óptica independentemente |
| MB Optical · `loadRecommendationCatalogMulti` em `src/lib/server/lens-recommendation.ts` | Usar os IDs efetivamente exportados. A consulta de grades seleciona limites de esfera, cilindro e adição. Conferir onde chegam soma, exceções e alternativas antes de concluir que toda a grade está disponível. Complementar apenas lacunas confirmadas e resolver cada restrição uma vez |
| MB Optical · `src/lib/actions/price-table.actions.ts` e `PriceTableInterface.tsx` | Manter o índice inicial leve. Em `getFamilyDetails`, respeitar ativação da loja, ofertas ativas e preço local. Buscar explicações sob demanda, com cache por revisão e vínculo. Preços da loja ficam fora do cache global |
| Torre · `electron/main.cjs`, `tower-local-database.cjs` e `recommendation-catalog.cjs` | Integrar a sincronização ao Electron, usar o armazenamento local protegido e aplicar o mesmo recorte das versões instaladas. Preservar as configurações comerciais locais |
| Torre · `src/lib/tower/recommendation-operations.ts` e `src/app/api/tower-local/recommendations/route.ts` | Manter a geração local iniciada pelo tablet. Resolver a revisão autorizada no processo local por atendimento, sem enviar a base editorial inteira a cada clique. Validar essa passagem entre Electron e servidor local antes de trocar o motor |
| Torre · `src/lib/server/lens-recommendation.ts` e `shared-lens-semantics.ts` | Isolar o motor atual para comparação. Migrar os fatos confirmados e auditar divergências. Impedir que regras antigas por nome sobrescrevam uma variante identificada |

### 3. Publicação, sincronização e recuperação

1. **Editar e revisar no MB Optical.** Reconciliar cada edição por identificadores. Classificar vínculos confirmados, ambíguos, ausentes e descontinuados. Mudança isolada de preço reaproveita a descrição. Nova geração exige revisão. Uma correção de conhecimento pode ser publicada sem recriar preços. Guardar autoria, motivo e diferenças da revisão.
2. **Gerar um contrato de dados portátil.** Manter o esquema JSON, exemplos válidos e inválidos e regras de normalização no MB Optical. Publicar um artefato versionado para validar nos dois repositórios, sem dependência de caminhos locais entre projetos. Separar versão do formato, revisão dos fatos, revisão de vínculos por edição e versão do motor. A Torre só aceita formatos suportados.
3. **Conferir a correspondência.** Um manifesto lista edições, revisões, tamanho e resumo criptográfico dos arquivos. Calcular também uma assinatura de conteúdo dos campos técnicos exportados, ordenados por ID, incluindo grades, tratamentos, compatibilidades e geometria relevante. Assim, corrigir a grade mantendo o ID invalida o vínculo antigo. Registrar o preço e a configuração efetivos separadamente para reproduzir o cálculo. Testar que mudar a ordem dos registros ou atualizar um cliente não invalida os fatos.
4. **Distribuir em separado.** Propor uma rota autenticada de leitura complementar à configuração v1. Derivar loja e dispositivo da sessão e revalidar as edições permitidas como na configuração. A descoberta não instala conteúdo. Baixar apenas revisões ausentes, deduplicando descrições comuns às edições selecionadas. Excluir dados pessoais, segredos e notas internas. Torres antigas continuam usando v1.
5. **Ativar localmente.** Preparar catálogo e conhecimento em área temporária, conferir integridade, escopo, referências e compatibilidade e ativar o conjunto em uma transação local. Isolar essa operação da atualização de clientes. Fixar a revisão durante o atendimento. Revalidar se mudar a receita, a armação, a seleção de tabelas ou a autorização. Nunca reaproveitar dados de outra loja ou reativar tabela removida.
6. **Operar sem internet.** Dentro da autorização local vigente, usar o último conjunto íntegro compatível. Se faltar uma edição ou o download falhar, evitar misturar motores ou revisões na mesma indicação. Durante o piloto, manter a indicação atual para o conjunto inteiro quando ainda autorizado e registrar o motivo. Se faltar um requisito obrigatório de segurança técnica, impedir a indicação afetada e orientar o vendedor. Ausência de descrição opcional permanece neutra. Sem catálogo autorizado, limpar resultados e orientar sincronização.

**Ensaio mínimo do contrato.** Hoya testa LifeStyle por variante e WorkSmart 200/400 com adição +1,00. Essilor testa XR Design com as quatro ofertas Lite e tratamento incorporado. Haytek testa Easy 1,61 com −8,00 e −0,25, AR Azul sem filtro presumido e adicional cobrado uma vez. Para cada composição, confrontar dados de origem, detalhe no MB Optical e leitura offline na Torre. A amostra valida o formato. A liberação exige reconciliar todas as ofertas do escopo.

### 4. Construção do motor na Neosmart

| Ordem | Entrega isolada | Como verificar |
|---|---|---|
| A | Normalizar entrada e construir as composições reais por oferta, material e tratamento | Receita sozinha funciona. Idade ausente permanece ausente. Vincular tecnologia incorporada e adicional sem duplicar benefício ou preço. Não inventar opção sem tratamento |
| B | Avaliar finalidade, grade dos dois olhos, soma, alternativas, recusas e condições de pedido | Registrar o motivo de cada exclusão. Testar limites e um passo fora em cada olho. Preservar faixas conservadoras aprovadas. Distinguir conferência de montagem de impedimento confirmado |
| C | Ativar dimensões pela rotina, histórico, índice, material, tratamento, armação e mapa disponíveis | Primeira multifocal não implica dificuldade. Uma informação ausente não gera vantagem. Repetir com e sem medidas. Testar continuidade, falha anterior e melhora específica sem prêmio cumulativo por saltar níveis |
| D | Produzir classificação técnica e registrar justificativas por benefício | Comparar pares de candidatas variando um fator por vez. Calibrar valores numéricos contra as decisões registradas, sem transformar hipóteses das simulações em pesos definitivos. Desempatar de forma reproduzível |
| E | Aplicar a política convencional ao conjunto tecnicamente adequado | Testar orçamento, economia, dois rígidos, estrelas, marca desejada, diversidade e exceções. Preservar opção viável dentro do orçamento quando existir. Registrar o motivo de ultrapassagem ou saída do rígido |
| F | Separar escolha, posição e texto da apresentação | Com três, principal no centro independentemente do preço. Com duas, principal primeiro. Com uma, apresentar a única. Com zero, limpar a anterior. Sem selo ou destaque. Conferência no tablet e apresentação manual. Explicação específica disponível offline, sem depender de IA |
| G | Acrescentar a Avançada após validar a convencional | Entrevista no PC, novo atendimento, download no tablet, resumo importado, medidas ou mapa opcionais e indicação na Torre. Reutilizar A a D. Variar orçamento, estrelas e rigidez sem mudar a ordem técnica. Conservar requisitos reais de pedido |

### 5. Ordem de entrega e critérios de avanço

1. **Referência antes das mudanças.** Transformar os [46 atendimentos](#balcao), 13 controles adicionais e [16 cenários técnicos](#cenarios) em casos reproduzíveis. Registrar entradas sintéticas, edições, configuração, resultado observado, resultado desejado e motivo. Marcar entradas incompletas e reconstruções. Conservar as divergências do motor atual como diagnóstico. Medir abertura da tabela, bytes transferidos, tempo de sincronização, armazenamento e tempo de indicação no equipamento de referência.
2. **Contrato e amostra.** Validar os três fabricantes nos dois repositórios. Rejeitar vínculo órfão, edição trocada, conflito técnico obrigatório, arquivo corrompido e formato incompatível. Comparar versão anterior e nova do aplicativo com servidor anterior e novo. Conferir que a Torre antiga recebe o mesmo contrato.
3. **Publicação e cópia local.** Completar a conciliação por edição, com relatório de pendências por atributo. Simular primeira instalação, duas edições, troca de loja, remoção de tabela, queda de rede, reinício, atualização interrompida e reversão. A indicação precisa funcionar offline após reinício com o conjunto autorizado. Vision permanece em espera.
4. **Convencional em comparação interna.** Executar A a F em paralelo ao resultado atual, sem alterar a tela do cliente. Repetir a bateria nas quatro ordenações registradas. Investigar toda divergência de elegibilidade, preço, composição ou posição. Exigir aprovação dos critérios aplicáveis e ausência de violações obrigatórias. Registrar apenas IDs técnicos, versões, motivos e tempos nos diagnósticos, sem texto livre ou dados pessoais.
5. **Piloto controlado.** Habilitar por loja e dispositivo após validação física do PC, tablet e monitor. Testar troca de atendimento, recálculo e indisponibilidade de rede. Verificar que o monitor não expõe orçamento, regras da loja ou alertas internos. Medir novamente o desempenho. Ensaiar a desativação do novo motor sem apagar atendimentos nem recuperar catálogos revogados. Expandir somente após revisão dos resultados.
6. **Reuso na tabela do MB Optical.** Prototipar a leitura de uma oferta já na validação do contrato. Proponho liberar os detalhes enriquecidos após estabilizar a convencional, antes da Avançada. Conferir mesma explicação para a mesma variante, preço de cada loja preservado e nenhum carregamento editorial na abertura. Filtros e comparação sob demanda ficam para uma entrega separada.
7. **Avançada.** Validar G em atendimento completo, inclusive retomada sem duplicação, mudança de armação, dados parciais e explicação de empate. Homologar a independência comercial antes da liberação. O acompanhamento posterior permanece no PC.

**Primeiro marco verificável** — conseguir explicar a mesma oferta no MB Optical e na Torre offline, identificar a fonte, reproduzir o vínculo e rejeitar uma revisão incompatível, mantendo a indicação visível atual. Nenhuma alteração no motor local do MB Optical faz parte deste plano.

<a id="sequencia"></a>
## Como validar e continuar

Referência das simulações na Neosmart em dezembro de 2026: Hoya Novembro, −2,00 esférico em cada olho, adição +2,00, perfil equilibrado, sem orçamento, preferência de laboratório ou mapa. Reproduzir antes de mudar as regras. Os resultados descrevem a época da pesquisa.

| Cenário | Comportamento observado | Critério a verificar |
|---|---|---|
| Leitura 5 h ou direção 6 h | Ambos retornaram Argos HD, LifeStyle 4 e Amplus HD | Reconhecer a diferença entre atividades. Argos ganhou por `dirigir` e EnRoute usava `direcao`. Normalizar também direção noturna |
| Computador 8 h e celular 3 h | Mesmo trio do caso sem rotina, LifeStyle 4, Balansis Pro e 4i | Justificar a variante quando houver evidência, sem forçar mudança de família |
| Queixa intermediária isolada | WorkStyle 3 e WorkSmart Room à frente da LifeStyle 4 | Manter uso geral salvo finalidade específica |
| Apenas MySelf e Profile | Empate em 24,4 no uso digital e 20,4 na direção | Diferenciar possibilidades de personalização e evitar argumentos inventados |
| Lente anterior | Só Argos HD e SYNC III tiveram nível reconhecido entre as 24 famílias | Validar evolução, continuidade, queixa e orçamento separadamente |
| Escritório com adição +1,00 | A grade da família permite WorkSmart Room | Aceitar 400 e excluir 200 ao recomendar a variante |

Na Neosmart, começar por `src/lib/server/lens-recommendation.ts`, `src/lib/server/shared-lens-semantics.ts` e `src/lib/recommendation/evaluation-case-input.ts`. Comparar os dois modos com a mesma receita ao variar a preferência da loja. A ordem técnica da Avançada deve permanecer estável.

### Sequência de trabalho

Seguir os marcos do [plano proposto](#plano). A próxima etapa depende de autorização para iniciar a implementação. Registrar aqui o resultado de cada marco, alterações de direção e pendências reais.

**Frase para retomar em outra conversa** — “Retome o Conhecimento Óptico pelo documento central e continue da próxima ação registrada. Preserve as decisões aprovadas e diferencie as propostas ainda abertas.”
