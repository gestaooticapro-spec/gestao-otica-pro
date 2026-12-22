# Conhecimento Óptico · MB Optical e Neosmart

**Retomada em 21/12/2026 · [Qualidade da indicação avançada](#qualidade-avancada) · [Ensaio da entrevista](#entrevista-lab) · [Bateria da Neosmart](#bateria-torre) · [Base óptica no Supabase](#supabase-optico) · [Plano](#plano)**

### Indicação avançada · modelo C refinado

O Portal pergunta sobre campo estreito, deformação ou flutuação nas laterais e sobre troca de foco com o cliente parado ou em movimento. As respostas opcionais ficam em `answers.lateralKind` e `answers.focusMotion`. O motor lê o segundo campo quando os dois alvos são vistos bem isoladamente. Entrevistas antigas continuam válidas. O campo de observações permanece livre.

A matriz de calibração em `src/lib/optical-knowledge/advanced-dimensions.json` tem uma cópia embarcada em `torre-neosmart/src/lib/server/advanced-dimensions.json`. Atualizar ambas juntas. O ensaio integrado verifica a igualdade. A chave é o desenho reconhecido pela base instalada. Os dígitos representam D4 movimento, D5 laterais e D6 transição, nessa ordem. Zero indica ausência de acréscimo, um indica benefício complementar, dois indicam suporte e três indicam especialidade. São hipóteses de calibração, sem equivalência clínica entre fabricantes. A matriz atua apenas na indicação avançada, sem mudar o formato da distribuição técnica e editorial pelo Supabase.

Preservar uma tarefa satisfatória não cria uma vaga. O histórico positivo compatível pode desempatar. A primeira escolha fica fixa, depois vem a cobertura de uma queixa ainda sem resposta, seguida do mérito individual. A proximidade permite diferença de um nível na prioridade e até dois na soma para queixas múltiplas. Preço e configuração comercial não classificam as opções. A cobertura conjunta de duas lentes exige explicar as limitações de cada par ao vendedor.

Para repetir o ensaio local, executar `node --require tsx/cjs tests/lens-calibration/advanced-315.cjs` na Neosmart e `node --require tsx/cjs tests/advanced-lab.cjs` no MB Optical. O primeiro percorre 131 casos anteriores, 96 controles, 48 históricos e 40 variações de contexto. O segundo usa Portal, fila simulada, SQLite, tablet e monitor em perfil temporário. Nenhum deles requer envio para a TFT.

### Indicação avançada · postura e alternativas

**Apresentação no simulador, 21/12/2026.** A revisão local do tablet separa motivo, frase para o cliente e limitações. Os detalhes por opção e os fatos comuns são expansíveis. Reapresentar usa o resultado salvo. Recalcular gera outra indicação. O monitor usa o perfil Hoya definido quando não há empate ou personalização pendente. Na convencional, o argumento genérico que só citava o tratamento dá lugar à explicação editorial offline quando disponível.

No histórico, o nome exato Liberty 3.0 com geração compatível pode ser reconhecido nas tabelas Essilor e Optilab sem exigir o fornecedor. Não se deduz uma oferta, identidade técnica, grau permitido ou condição comercial a partir do nome. Revalidar a tela no equipamento físico em ocasião própria.

Na Neosmart, a entrevista existente do PC fornece Q06, a tarefa e as conferências. Erguer os óculos, abaixar a cabeça ou relatar uma posição indefinida pede investigação. Verificar ajuste e altura. Pendências de receita, montagem, centragem ou lentes entregues também suspendem a vantagem postural. Uma correção já realizada sem melhora permite reavaliar o desenho, com aviso de conferência.

- **Acesso vertical**. Comfort Max, sem estender à Comfort tradicional. Conferir tarefa e movimento quando a entrevista antiga só registra postura.
- **Movimentos**. Quick Scan atende ao giro lateral. Hoya 3D Binocular Vision, XR Design, Track e Pro, Gamavision 4K e Quantum oferecem evidência indireta. A Torre usa essa informação para desempate, sem somar novamente o ganho de movimento, lateral ou transição. Não propagar a Lite nem a marcas próprias por equivalência comercial.
- **Trabalho**. WorkSmart Room, WorkStyle 3, Immersia, Digitime e Dynamic Work têm menção explícita a ergonomia. O guia Haytek Office de 2022 serve apenas como referência histórica. Conferir alcance e edição. Preservar o longe se o par servir para dirigir.

Fontes brasileiras de 2026 consultadas na pesquisa de postura — Hoya pp. 21 e 33, Essilor pp. 4–7, Optilab pp. 9–10 e Gamalab pp. 7, 8 e 15. A interpretação é local à indicação avançada. Os pacotes publicados e a classificação convencional permanecem independentes.

A primeira escolha mantém a prioridade técnica. Procurar outra família que acrescente cobertura para uma dificuldade, uma função já satisfatória ou uma atividade da rotina. Quando nenhuma opção combina duas dificuldades, explicitar os limites da alternativa complementar no tablet. Não forçar três desenhos nem usar orçamento na ordenação. Próxima conferência em balcão com a entrevista de leitura, longe e monitor. Regressão na Torre em `tests/lens-calibration/advanced-131.cjs` e `advanced-posture.test.cjs`.

O atendimento precisa funcionar mesmo quando o vendedor só tem a receita. Quando o cliente traz uma dificuldade, o sistema deve aproveitar o que ele contou e explicar qual característica da lente pode ajudar.

### Revisão editorial offline de 18/12/2026

O piloto convencional e a indicação avançada montam a explicação depois da seleção. O monitor reúne as características comuns no cabeçalho e os cartões destacam as diferenças confirmadas. O tablet mantém as conferências de montagem, a variante equivalente e os empates técnicos. O texto público não determina pontuação, ordem ou preço.

**Distribuição editorial automática** — A migração `20261218190000_optical_editorial.sql` e a revisão inicial de 89 desenhos e 19 tratamentos foram aplicadas ao Supabase. O GOP atualizado precisa ser publicado e a Torre precisa receber o leitor compatível. Leitores anteriores mantêm a resposta original. Somente a comunicação autenticada da Torre com pelo menos uma edição técnica revisada pode obter os textos pela API. A função `read_tower_editorial` atende ao servidor com a credencial de serviço.

Na inicialização e na sincronização de configurações a cada 12 horas, a Torre envia o identificador de conteúdo que já possui. Só baixa o texto quando ele muda. Uma revisão válida acompanha o pacote óptico no SQLite por empresa, loja e dispositivo. Sem conexão ou com revisão editorial inválida, continua valendo a última cópia compatível. Na ausência dessa cópia, a Neosmart usa o arquivo embarcado. Revogação de acesso ou de catálogo continua sujeita à remoção da base local. A troca de textos vale para novas indicações.

Para publicar textos, revise o arquivo completo `src/lib/optical-knowledge/editorial.json` no GOP. Execute `node --env-file=.env.local --require tsx/cjs scripts/optical-editorial.cjs --expected N --reason "motivo da revisão"`, substituindo N pela revisão editorial vigente. O padrão ensaia e desfaz a transação. Acrescente `--apply` para gravar o conteúdo aprovado. Para restaurar uma cópia anterior, forneça o JSON completo com `--file` e a revisão vigente com `--expected`. O histórico permanece preservado. Mudanças nas regras de indicação ou no reconhecimento de novos recursos exigem revisão técnica separada.

**Publicação técnica de 18/12/2026** — Foram acrescentadas as revisões 16 (Hoya), 17 (Hoya com PRO LIFE), 18 (Essilor) e 19 (Optilab) ao histórico técnico do leitor 2 no Supabase. Os desenhos próprios PRO LIFE permaneceram intactos. A personalização de MyStyle V+ e MySelf depende de confirmação. A EnRoute prioriza direção, sem afirmar superioridade de campo. Os requisitos de Track continuam separados. Os preços das 4.351 ofertas e das composições foram conferidos antes e depois.

**Conferência de integração** — No GOP, `node --env-file=.env.local --require tsx/cjs scripts/verify-optical-distribution.cjs ../torre-neosmart --fixture --expanded --read-db` conferiu os sete pacotes publicados e 7.435 leituras após reabrir o SQLite descartável. O leitor anterior manteve 441 leituras. A autenticação do dispositivo foi simulada. A opção `--frozen-revisions` aponta para a referência histórica anterior à publicação. Preserve essa captura para comparações. Na Neosmart, `node --require tsx/cjs --test ../gestao-otica-pro/tests/optical-editorial-neosmart.cjs` verifica a troca de frases nos dois motores sem mudar ordem, pontuação ou preço.

As simulações com os pacotes recuperados do Supabase coincidiram com a previsão da auditoria em 160 cenários convencionais e 30 avançados. Em relação à base anterior, mudaram 57 seleções convencionais, mantendo o conjunto elegível em todos os casos, e oito avançadas. As quatro trocas de primeira família na avançada tinham empate técnico na seleção nova. A atualização dos aparelhos ainda depende da sincronização. Próxima conferência em bancada com a revisão publicada e o aviso de empate no tablet.

Na raiz da Neosmart, execute `node --require tsx/cjs ../gestao-otica-pro/tests/optical-editorial-replay.cjs`, primeiro sem a variável `TOWER_AUDIT_EXPANDED` e depois com ela em `1`. O teste usa a captura local de preços. O caso 10 tem duas alternativas na edição congelada e três na ampliada. A referência B24 e o controle C24 refletem que Sigma Blue confirma filtro, inclusive quando a base é incolor. AR azul por cor residual continua separado.

No piloto, as variantes Hoya com e sem BlueControl só compartilham cartão quando forem equivalentes, elegíveis, do mesmo preço e sem escolha explícita de filtro. Confira no tablet a variante e a grade antes de fechar o pedido. A alternativa de índice intermediário em aro metálico grande e a de continuidade após insatisfação continuam sujeitas às prioridades e restrições da seleção comercial.

**Próxima etapa** — [homologação física na simulação Electron](../../torre-neosmart/docs/homologacao-fisica-simulador.md). No PC de desenvolvimento, use `npm run simulation:physical:check` e depois `npm run dev:simulation:physical` no projeto Neosmart. O perfil fisico mantém a touch desligada, instala as sete edições e simula a fila de cinco entrevistas sem usar o servidor da loja. O menu do tablet e a classificação foram ensaiados com SQLite em memória. O motor convencional do monitor permanece o atual. O piloto foi comparado à parte. Com adição zero, a configuração econômica selecionou uma opção entre 770 composições elegíveis. A tela física, a câmera real, a repetibilidade do mapa e a reconexão do tablet ainda aguardam bancada.

**Ensaio físico pendente** — ensaiar no PC de desenvolvimento com monitor de 24 polegadas em retrato, câmera da Torre e controle pelo tablet. O perfil `npm run dev:simulation:geometry` da Neosmart usa os catálogos congelados da calibração. Consultar `SIMULATION.md` nesse repositório. A pedido do operador, deixar o simulador fechado até a montagem. Sem instalador.

**17/12/2026 · Apresentação local** — a Neosmart integra 38 desenhos e 47 vínculos de família e edição no comparativo e nos cartões de indicação. O mapa é opcional e ilustrativo. Manter a classificação sem influência geométrica até nova decisão após o ensaio. Os estudos [Hoya](#matriz-geometrica), [Essilor e Kodak](#geometria-essilor-kodak), [Haytek](#geometria-haytek), [Gamalab e Optilab](#geometria-gamalab-optilab) e [OMEGALUX e PRO LIFE](#geometria-proprias) são as referências. A integração preserva as tabelas e os desenhos originais no banco.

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

### Decisões do Portal e roteiro de balcão · 17/12/2026

As dez escolhas do Portal e as dez escolhas da entrevista (1A a 10A em cada rodada) foram aprovadas. O roteiro abaixo orienta a validação de balcão.

**Implementação local no Portal.** [Pré-atendimentos](../src/components/tower-portal/TowerPreAttendanceTab.tsx) abre a [entrevista](../src/components/tower-portal/AdvancedInterview.tsx) sob demanda. O [contrato v1](../src/lib/tower/advanced-interview.ts) separa o relato, as respostas, os trechos confirmados, o histórico e as conferências. A receita atual continua no campo próprio do atendimento. A [migração](../supabase/migrations/20261217190000_tower_advanced_interview.sql) deve preceder a publicação do Portal. A configuração por PIN permanece independente.

**Integração local na Neosmart.** A consulta de fila sem parâmetros preserva o fluxo convencional. Equipamento compatível deve consultar também `queued-attendances?interviews=1` para entrevistas novas e `queued-attendances?interviews=1&revisions=1` para correções, paginando cada fluxo por `after`. Confirmar uma nova sessão com o ACK original. Para uma correção, oferecer ao vendedor a nova revisão e aplicar localmente na mesma sessão antes de confirmar com `queued-attendances/ack?revisions=1`, mesmo cliente local e `expectedUpdatedAt` da revisão. A revisão não troca a prova do primeiro download. Guardar a entrevista de forma protegida, invalidar a indicação antiga e nunca expor o relato no monitor do cliente. O tablet mostra receita e conferências. A rota local usa a elegibilidade e a classificação técnica em advanced-ranking.ts, sem seleção comercial. O histórico do Portal lê advancedRevision e advancedResult da avaliação sincronizada e oculta resultados divergentes. O ensaio integrado local passou. A sincronização com um ambiente remoto de homologação e a conferência no equipamento físico continuam pendentes. O teste tests/advanced-interview.test.cjs na Neosmart usa uma base SQLite temporária e os catálogos congelados.

<a id="qualidade-avancada"></a>

#### Calibração da qualidade da indicação avançada · 17/12/2026

**Reexecução após as correções locais.** A Neosmart separa a finalidade por par e aceita o alcance máximo em centímetros. No Portal a confirmação de direção é opcional. As sugestões estruturadas da IA precisam de aceite individual. A Torre usa as respostas confirmadas e regras locais para os campos antigos. Divergências de finalidade ou alcance impedem concluir a seleção. A tarefa marcada para outro par fica de fora. T02 excluiu ocupacionais. T01, T04, T06, T11 e X23–25 retornaram alcance documentado de 3 m. Em T05 nenhuma opção confirmou 20 m e o tablet pediu uma conferência com o laboratório.

Cada tentativa entra na leitura do histórico. O desenho anterior, a variante, a dificuldade atual, as experiências insatisfatórias e os benefícios preservados podem afetar a seleção. Mudanças e evolução em texto livre geram pedido de conferência. A Torre suspende benefícios ligados a divergências de montagem e informa a origem da evidência no tablet. A confiança é qualitativa. Não há estimativa de probabilidade de adaptação. Em seis ensaios com catálogos restritos faltava evidência para a melhora solicitada. As opções permaneceram com aviso explícito. O contexto de filtro azul depende de duração de telas informada a partir de três horas. Uma tarefa curta ainda pode ser indispensável.

**Comparação nos mesmos 169 ensaios.** Os dois conflitos explícitos continuaram sem indicação. A repetição de uma família nos três cartões caiu de 37 para 20 nos 94 casos base e de 20 para 5 nas 35 variações prioritárias. As cinco restantes são de postura. B02 apresentou Balansis Pro, XR Design e Smart empatadas. B11 manteve Comfort Max. A diversidade e a preferência por evitar um produto atuam somente no empate técnico, respeitando conferências e histórico. A posição técnica permaneceu em ordem em todos os casos. As quatro inversões mantiveram os cartões. Nenhuma das 458 ocorrências com chave de composição encontrada na execução anterior apresentou mudança de preço.

**Registro original da calibração, antes das correções.** Os números, a assinatura e a lista de pendências a seguir descrevem a versão anterior.

**Escopo.** [Ensaio reproduzível](../tests/advanced-quality.cjs) com entrevistas sintéticas, filtro de respostas do Portal, classificador da Neosmart, conhecimento e catálogos congelados. Executar na raiz da Neosmart com `node --require tsx/cjs ../gestao-otica-pro/tests/advanced-quality.cjs`. Para um subconjunto, acrescentar por exemplo `"^base-(B02|T02|X25)$"`. A saída JSON contém a receita e as diferenças em relação ao roteiro padrão de uso geral e motivo resolver dificuldade. O relatório compara sinais, opções, posição técnica, explicações e avisos. A análise das alternativas empatadas é externa ao motor. Não há dados reais, mapa, ajuste de pesos ou estimativa de sucesso de adaptação. SHA-256 de advanced-ranking.ts na execução e ao fim do estudo em `315B89A80573E8285ABFFA3DC33E9ADCF5ADDBB64A09A47108352DDC4995870F`.

**Amostra.** 94 casos base e 75 reexecuções, totalizando 169. A base usa Hoya comum, Essilor, Haytek, Gamalab, Optilab e OMEGALUX. Receita padrão em ambos os olhos de −2,00 esf., −0,50 cil. a 90°, adição 2,00. V01–V04 usam −3,00 e adição zero. Foram feitas 28 variações de receita, 35 testes com seleção restrita de tabelas, oito com Hoya adicional ou substituída pela edição com PRO LIFE e quatro inversões da ordem dos registros. As inversões preservaram os cartões. As duas contradições explícitas P06 e P13 deram lista vazia. Entre os outros 92 casos base, 37 mostraram a mesma família nos três cartões e 91 mostraram três composições de posição técnica 1. Há cenários deliberadamente parecidos. Essas proporções não estimam a frequência no balcão.

**Sete prioridades bem especificadas.** Cada linha abaixo foi repetida com receita positiva, miopia maior, adição inicial e cilindro maior. Nas 35 execuções, a primeira candidata tinha evidência cadastrada para a prioridade de melhora. Isso mede coerência com o cadastro. Não demonstra que a indicação resolve a queixa. A coluna de empates usa a receita padrão e considera o vetor técnico completo antes do identificador de desempate.

| Caso | Primeira configuração na receita padrão | Composições empatadas no topo | Desenhos no topo | Famílias exibidas |
|---|---|---:|---:|---:|
| B02 · Balanço ao caminhar, estrada boa | Balansis Pro | 40 | 5 | 1 |
| B05 · Centro bom, laterais ruins | Kodak Unique UHD | 54 | 3 | 2 |
| B06 · Papel e tela bons, troca lenta | MySelf Profile Modern | 52 | 6 | 1 |
| B08 · Melhorar celular, preservar monitor | MySelf Profile Detail | 6 | 2 | 2 |
| B09 · Melhorar monitor, preservar leitura | MySelf Profile Detail | 16 | 2 | 2 |
| B11 · Postura após conferência | Varilux Comfort Max | 14 | 1 | 1 |
| B15 · Distinguir detalhes sob iluminação variável | Varilux Physio Extensee | 20 | 2 | 1 |

**Desempate simulado.** Mantendo o primeiro cartão e escolhendo os primeiros identificadores de desenho distintos na mesma posição técnica, 22 dos 35 testes admitiam maior variedade. Em 20 dos 35 a tela atual repetiu uma só família. Em três testes havia apenas um desenho no topo. B02 permitiria Balansis Pro, XR Design e Smart. Em B11 a receita padrão só sustenta Comfort Max no primeiro nível. O preço não foi usado. Alguns empates envolvem conferência de grade, inclusive B02 positivo. Antes de implementar, distinguir pendências de pedido e confirmar a independência dos desenhos entre revendas. Não converter automaticamente três nomes em três alternativas ópticas.

**Dependência das tabelas.** Entre as sete prioridades acima, a primeira opção tinha indicação explícita de benefício em quatro casos só com Hoya, sete só com Essilor, quatro só com Haytek e sete com Gamalab e Optilab juntas. Nos casos sem evidência, o texto informa a limitação mas mantém três cartões. A cobertura documental difere entre fornecedores. Não usar essa contagem como hierarquia de qualidade.

**Pendências em ordem sugerida.**

1. T01–T04, T06, X22–X25 e X32. A resposta de direção no campo R03 manteve uma ocupacional. Marcar Direção como tarefa do mesmo par levou a multifocais. Em X25 o texto “65 cm a 3 metros” reteve somente 65 cm e escolheu WorkStyle 3 Close de 1 m. Com “65 cm até 3 m” saiu Immersia Room de 3 m. R01 não estendeu o alcance e a distância do monitor reservado a outro par continuou ativa. Unificar uso e alcance por par, reconhecer unidades por extenso e pedir confirmação no PC quando faltar segurança. T05 mostrou opções com alcance a conferir para um pedido de 20 m.
2. B10, B11, X08 e B12. Os alertas existem. X08 concedeu vantagem de postura mesmo com divergência de montagem registrada, pois ajuste e altura estavam conferidos. Separar a conferência de uma possível vantagem do desenho. A diferença entre olhos permaneceu informativa, conforme o roteiro.
3. H01–H11, X01–X04, X11–X13. A satisfação favoreceu a Precise Next e a insatisfação a afastou. A origem Essilor do Portal resolveu a referência Kodak. Stable e Modern produziram “Perfil a definir” e a afirmação de manutenção do desenho. H11 com duas edições perdeu o vínculo e recolocou a família insatisfatória em primeiro, com aviso de ambiguidade. H06 e H07 deram os mesmos cartões com três tentativas ou só a melhor. Separar geração, variante, experiência positiva, tentativa problemática e recusa explícita.
4. B07, B18–B19, X14–X20, X31. A negação em “não consigo ler o celular” eliminou o sinal de perto. “Celular” ativou D3. “Nas duas posições” perdeu os dois sinais. Monitor de 30 minutos, três e oito horas gerou a mesma justificativa de filtro azul. Tornar a tarefa indispensável retirou o apoio de rotina. Reconhecer a tarefa com confirmação quando necessário, sem converter silêncio em diagnóstico. Tratar tempo e indispensabilidade separadamente.
5. X05–X07 e X33. Balanço com laterais favoreceu Smart, perto com transição favoreceu Precise Next, balanço com transição favoreceu XR Design. A combinação segue os atributos da base. Conferir a força das evidências entre marcas antes de alterar pesos. “Prefere evitar Balansis” gerou aviso, porém as três opções continuaram Balansis. Considerar a preferência nos empates sem violar a recusa ou a ordem técnica.

<a id="entrevista-lab"></a>

**Reexecução após a calibração avançada.** Passaram 98 verificações no Chromium. A primeira revisão apresentou MySelf Profile, LifeStyle 4 e Kodak Unique Infinite. Na segunda o ensaio enviou a finalidade Trabalho específico, sem direção no mesmo par, com 300 cm. O tablet mostrou alcance documentado de 3 m e o histórico recebeu três composições Immersia Room. A terceira manteve o teste de exigência e recusa simultânea de AR e limpou as indicações. O registro abaixo descreve o primeiro ensaio.

#### Homologação local da entrevista avançada · 17/12/2026

Na raiz do GOP, executar `node --require tsx/cjs tests/advanced-lab.cjs`. O [ensaio](../tests/advanced-lab.cjs) e as [telas no Chromium](../tests/advanced-lab-electron.cjs) dependem do repositório irmão com dependências instaladas, do PGlite de `npm run test:wallet:setup` e da interface virtual privada `vEthernet (WSL)`. A simulação usa perfil temporário, cliente fictício, catálogos congelados e um cadastro efêmero de tablet. Não usar credenciais da loja.

Passaram 97 verificações no Chromium, além das conferências dos dois bancos. O funcionário escolheu uso geral, troca de grau e monitor ou bancada. O menu baixou o atendimento e abriu Indicação sem mapa. A segunda revisão mudou a adição de +2,00 para +2,50. As três composições permaneceram na mesma ordem. As duas primeiras pertenciam à mesma família. O ensaio verificou o transporte dessa classificação, sem avaliar a qualidade óptica da seleção. A terceira revisão exigiu e recusou AR simultaneamente. O vendedor recebeu o aviso, o monitor deixou de mostrar as opções anteriores e o histórico recebeu a lista vazia. Repetir os eventos manteve uma sessão e uma avaliação.

O ensaio usa o formulário, as ações do Portal, a fila, o gateway WebSocket, o controlador React, a rota de cálculo, os cartões do monitor e as funções SQL de confirmação e sincronização. Uma ponte de teste encaminha as mensagens do tablet virtual ao gateway. A identidade do Portal e da Torre, a camada PostgREST, a proteção de dados do Windows e as chamadas de IPC são simuladas. O banco temporário usa um esquema reduzido. Ainda falta validar autenticação e comunicação com um ambiente de homologação isolado, o aplicativo completo e o tablet físico, inclusive uma desconexão durante o atendimento.

- **Entrada.** Em Pré-atendimentos, qualquer funcionário autorizado no Portal escolhe Convencional ou Avançada. O PIN administrativo permanece exclusivo das configurações. A convencional aceita preparação no PC com os campos opcionais do tablet. A entrevista detalhada é exclusiva do PC. O vendedor pode aproveitar os dados já preenchidos.
- **Envio.** Na Avançada, além de identificar o cliente, exigir somente receita válida, finalidade deste par e motivo da avaliação. Permitir salvar rascunho incompleto. Perguntas condicionais são convites, nunca novas barreiras de envio. Não pedir dados da armação anterior, mapa ou medidas para liberar a indicação.
- **Revisão.** Depois do download, uma correção no PC gera nova revisão do mesmo atendimento. Apresentar a atualização ao vendedor no tablet e preservar o que já foi coletado. Uma mudança relevante invalida a indicação anterior para apresentação. Não misturar versões, duplicar sessões ou aplicar silenciosamente a modalidade convencional se faltar a entrevista.
- **Resultado.** A Torre calcula localmente. Manter no histórico do PC a revisão usada, a classificação técnica, os motivos, as limitações, as conferências, as composições e os preços. O vendedor vê justificativas e alertas no tablet. O cliente vê a apresentação habitual, sem relato interno, orçamento ou hipóteses de investigação. Acompanhar a adaptação depois, sem aprendizado automático.

#### Como conduzir

O vendedor começa com uma pergunta aberta, escuta e marca o que já foi dito. Só lê um complemento quando a resposta pode mudar uma decisão. As opções são atalhos internos. Evitar ler listas ao cliente, induzir sintomas ou anunciar produtos no começo. Mostrar primeiro o assunto que levou a pessoa à loja. Os sete blocos organizam o registro, sem obrigar uma sequência de sete telas.

Em todos os campos opcionais distinguir **não perguntado**, **não sabe**, **não se aplica** e **resposta negativa**. Não insistir quando o cliente não lembra. Uma resposta espontânea já confirmada dispensará a pergunta correspondente. Se uma resposta mudar, retirar os desdobramentos incompatíveis do cálculo e sinalizar a revisão ao vendedor. Guardar a origem de cada dado e preservar o relato original.

#### 1 · Cliente e receita

| ID | Para o vendedor | Registro e consequência |
|---|---|---|
| C01 | Confirme se este é o cliente e se a receita é a que ele pretende usar hoje. | Aproveitar o cadastro e a receita existentes. Diferenciar a receita para o novo par dos dados históricos. Nunca substituir a nova pela da venda anterior automaticamente. |
| C02 | Confira OD e OE, esférico, cilíndrico, eixo e adição conforme a receita. | Preservar sinal, decimal e ausência. Usar as validações da Torre. Um zero explícito tem significado diferente de um campo vazio. Se faltarem dados necessários, guardar rascunho e orientar conferência. |
| C03 | A idade já está disponível e confirmada? | Opcional. Aproveitar idade conhecida. Se ausente, manter nula e não estimar pela aparência ou pela adição. Não é preciso interromper a conversa para perguntar. |

#### 2 · Motivo e finalidade deste par

| ID | Pergunta ao cliente | Atalhos e próxima decisão |
|---|---|---|
| M01 | O que fez você procurar outros óculos agora? | Primeiros óculos, primeira multifocal, troca de grau, desgaste ou quebra, repetir uma boa experiência, resolver dificuldade, nova atividade, segundo par, outro motivo descrito. Escolher um motivo principal e aceitar outros. |
| M02 | Em que situações você precisa usar **este par**? | Uso geral, longe, perto, trabalho em distância específica, direção, sol, outra finalidade descrita. Aceitar várias tarefas e identificar se este será o único par. Separar o que pertence a outro par. |
| M03 | Se pudéssemos melhorar uma coisa, qual faria mais diferença no seu dia? | Usar quando há várias queixas ou prioridades incertas. Permitir empate e “ainda não sei”. Guardar a tarefa e a dificuldade juntas. Frequência sozinha não define prioridade. |
| M04 | O que funciona bem hoje e você gostaria de manter? | Perguntar se já usa óculos. Registrar tarefas e condições a preservar, inclusive quando a satisfação geral é baixa. Aceitar “nada em especial”. |

Se M01 e M02 vierem na mesma frase, preencher ambos. Se a pessoa só quer repetir uma boa experiência, seguir para histórico e confirmação de mudanças. Se é a primeira multifocal, não inferir dificuldade, limitação de campo nem preferência por produto de entrada. Uma lente simples anterior ainda pode informar preferências de material e tratamento.

#### 3 · Experiência anterior

| ID | Quando abrir e como perguntar | Atalhos e próxima decisão |
|---|---|---|
| H01 | Ao identificar uso anterior. “Quais óculos você usa hoje para essa tarefa?” | Nenhum, um par, pares diferentes por tarefa, voltou ao antigo, usa só às vezes, desconhecido. Se houver vários, identificar qual par está sendo descrito. |
| H02 | Para o par relevante. “Como foi a experiência com ele?” | Satisfeito, parcialmente satisfeito, insatisfeito, desconhecido. Se parcial, separar o que funciona do que incomoda. Guardar a resposta por par. |
| H03 | Se a experiência atual for ruim ou houver várias tentativas. “Já teve algum óculos que funcionava melhor? Em que situação?” | Marcar a melhor experiência e o benefício correspondente. Pode ser um par mais antigo, de outra marca ou de menor preço. A melhor lente para ler pode não ser a melhor para dirigir. |
| H04 | Para cada referência útil. “Você lembra o nome da lente ou tem algum registro dela?” | Pesquisar fabricante, marca, família, geração e variante, inclusive descontinuadas e externas à loja. Aceitar identificação parcial, cartão, histórico já disponível e nome livre. Não exigir que procure documentos. Não escolher automaticamente a geração mais nova. |
| H05 | Se houve dificuldade. “Desde quando usa esse par? Isso acontecia desde o começo ou começou depois?” | Tempo aproximado, desde a entrega, depois de um período bom, após mudança, varia, não sabe. Registrar frequência e se continua usando. Distinguir tempo de posse de uso efetivo. |
| H06 | Se houve troca ou refação. “O que mudou de uma tentativa para outra? Melhorou alguma coisa?” | Grau, desenho, tratamento, material, armação, ajuste, montagem, tarefa, várias mudanças, desconhecido. Registrar o que melhorou, piorou ou ficou igual. Se várias coisas mudaram, não atribuir o resultado a uma só. |
| H07 | Quando a solução anterior funcionava. “Você quer repetir aquela lente ou aceita outra que preserve o que dava certo?” | Repetição expressa, aberto a alternativas, prefere mudar, sem preferência. Se indisponível, explicar a diferença entre referência histórica e alternativa encontrada. |

Um mesmo par pode ser atual, melhor e última tentativa. Reutilizar um único registro. Em caso de três refações, guardar a sequência e o efeito de cada mudança conhecida, sem criar uma nova ficha completa a cada vez.

#### 4 · Dificuldades visuais

Usar Q01 quando o relato ainda estiver genérico. Escolher o ramo correspondente ao exemplo concreto. Para uma segunda queixa, reaproveitar tudo o que já estiver claro. Uma resposta que não discrimina a dificuldade mantém a investigação aberta.

| ID | Quando perguntar | Pergunta e leitura da resposta |
|---|---|---|
| Q01 | “Não me adaptei”, “não ficou bom” | “Pode me contar a última vez em que isso atrapalhou? O que estava tentando fazer?” Registrar cena, tarefa e par usado. Sem exemplo, conservar a queixa genérica sem distribuir pontos. |
| Q02 | Falta de nitidez | “O que fica difícil de enxergar? Acontece mesmo olhando bem de frente ou quando olha para o lado?” Identificar alvo, distância e posição. Frente pode orientar D1, D2 ou D3. Laterais abrem Q04. |
| Q03 | Balanço, supermercado, escadas | “Parado, olhando para o mesmo lugar, isso também acontece? O que muda quando você anda ou vira a cabeça?” Separar movimento percebido ao deslocar-se (D4), lateral parada (D5) e dificuldade de localizar um degrau. Permitir mais de uma descrição. |
| Q04 | Faixa estreita, laterais ou segunda tela | “Quando olha de frente para aquilo que estava ao lado, como fica? Precisa virar a cabeça para acompanhar uma linha ou a tela?” Distinguir nitidez central, espaço útil da tarefa e periferia (D5). Registrar se acontece de um lado, dos dois ou não sabe. Conferir centragem quando pertinente. |
| Q05 | Demora para achar o foco | “Se ficar olhando só para o papel, enxerga bem? E só para a tela? O que acontece na troca?” Substituir pelos dois alvos reais. Se ambos funcionam separados e a alternância incomoda, investigar D6. Se um nunca fica bom, investigar primeiro aquela distância. |
| Q06 | Queixo, postura, óculos levantados | “Você precisa mudar a posição da cabeça ou dos óculos para enxergar melhor? O que melhora e o que piora?” Anotar movimento espontâneo, tarefa e efeito. Abrir A02 e A03 antes de atribuir a D7. Não pedir uma manobra de teste. |
| Q07 | Cansaço ou desconforto | “Em qual atividade aparece? Começa logo ou depois de algum tempo? O que costuma ajudar?” Separar tarefa, duração contínua, pausa e momento do dia. Não inferir necessidade de filtro, apoio ou adição. |
| Q08 | Iluminação ou direção noturna | “O que mais atrapalha nessa situação? Pode dar um exemplo?” Se necessário distinguir reflexo percebido na lente, faróis, claridade, dificuldade de ver detalhes ou mudança de ambiente. Investigar D8 apenas quando houver relato compatível. Abrir P03 se houver interesse ou recusa de tratamento. |
| Q09 | Cliente relata diferença entre os olhos ou imagens duplicadas | “Isso já foi avaliado? Há alguma orientação do profissional que acompanha você?” Registrar literalmente e sinalizar conferência profissional. Não pedir testes no balcão, inferir diagnóstico ou dar pontos a D9. |
| Q10 | Peso, espessura, aparência ou quebra | “Onde incomoda e em que situação? O que aconteceu com os óculos anteriores?” Direcionar para material, armação, ajuste ou tratamento. Não usar como falha de desenho óptico. |

#### 5 · Rotina e distâncias reais

Abrir somente para atividades relevantes a este par. Para cada tarefa, registrar se é indispensável, desejável, atendida por outro par ou desconhecida. Separar tempo diário do maior período sem pausa. Aceitar estimativa, valor medido e distância desconhecida como informações distintas.

| ID | Quando abrir | Pergunta e uso |
|---|---|---|
| R01 | Tarefa ou alcance indefinido | “O que fica mais perto e mais longe que você precisa enxergar com esses óculos?” Usar exemplos da própria rotina. Registrar distância e unidade quando souber. Diferenciar alcance máximo e largura de campo. |
| R02 | Monitor ou bancada | “Como é seu espaço de trabalho? A que distância fica a tela ou a peça que você usa mais?” Registrar quantidade, posição, altura, distância e tarefa lateral. Aceitar cm ou m. Atalhos de alcance para ambientes de 1, 1,5, 2, 3, 4 e 6 m, com entrada livre para qualquer outra distância. |
| R03 | Trabalho em ambiente interno | “Além da bancada, precisa enxergar alguém à sua frente, uma sala inteira ou a rua? Vai sair ou dirigir com esse mesmo par?” Delimitar tarefas obrigatórias antes de considerar uma ocupacional. Se houver conflito, perguntar qual tarefa ficará em outro par. |
| R04 | Leitura ou celular | “O que costuma ler, a que distância e por quanto tempo seguido? Precisa acompanhar uma página inteira ou consultar coisas rápidas?” Separar uso sustentado, consulta curta, celular e papel. Registrar posição habitual quando relevante. |
| R05 | Direção | “Esses óculos são principalmente para dirigir ou também para o resto do dia? O que precisa enxergar dentro e fora do carro?” Registrar via, painel, espelhos, navegação, dia ou noite. Se a dificuldade for luz, abrir Q08. Se for alternância, Q05. |
| R06 | Alternância entre tarefas | “Entre quais coisas você olha várias vezes seguidas? Em qual troca sente a dificuldade?” Guardar sequência real. Se Q05 já esclareceu a troca, não perguntar de novo. |
| R07 | Duração ainda relevante e desconhecida | “Em um dia comum, quanto tempo passa nessa atividade? E de uma vez só?” Aceitar faixa ou estimativa. Somar usos simultâneos com cuidado. A duração contextualiza a queixa, sem substituir a prioridade expressa. |
| R08 | Atividade específica fora dos exemplos | “Pode descrever o que você precisa acompanhar e como fica posicionado?” Exemplos possíveis incluem instrumento musical, costura, esporte, prateleiras e manutenção. Registrar alvos acima ou abaixo dos olhos, movimentos e restrições de uso. Não forçar enquadramento em escritório. |

#### 6 · Preferências e restrições

| ID | Quando abrir | Pergunta e uso |
|---|---|---|
| P01 | Antes de fechar, se ainda desconhecido | “Tem algo que você faz questão de manter ou que prefere evitar?” Registrar cada item como exigência, preferência, indiferente, prefere evitar ou recusa. Ausência de resposta continua desconhecida. Incluir desenho, marca, material, aparência e tratamentos. |
| P02 | Resposta ambígua com efeito na seleção | “Se outra opção resolvesse melhor a sua dificuldade, você aceitaria mudar isso?” Fazer uma vez apenas quando houver ambiguidade. Não tentar reverter uma recusa clara. Se duas exigências forem incompatíveis, pedir esclarecimento e preservar ambas até a resposta. |
| P03 | Sol, claridade, reflexos ou interesse em tratamento | “Como gostaria que os óculos se comportassem no sol e em ambientes internos? E dentro do carro, se for importante?” Distinguir lente sempre clara, escurecimento variável, solar separado, polarização, reflexos e aspectos de limpeza. Sensibilidade à luz sozinha não equivale a pedido de fotossensível. |
| P04 | Menção a azul, AR ou tratamento anterior | “Quando fala em azul, está pensando na cor do reflexo, em um filtro ou no nome de um produto que já usou?” Oferecer desconhecido. Guardar AR, cor residual e filtro em campos distintos. Perguntar o que agradou ou incomodou no tratamento anterior, quando relevante. |
| P05 | Interesse em espessura, peso ou resistência | “Qual desses pontos tem mais importância para você? Há algum material que já usou e quer manter ou evitar?” Registrar prioridades sem escolher o índice pelo relato isolado. Se houver armação escolhida, abrir A01. |
| P06 | Valor espontaneamente informado ou conversa comercial já iniciada | “Esse valor é uma referência ou um limite que não gostaria de ultrapassar?” Registrar valor, unidade, composição incluída e flexibilidade. Não exigir renda nem orçamento. Na Avançada, manter o ranking técnico e o aviso financeiro reservado ao vendedor. |

#### 7 · Armação, ajuste e montagem

| ID | Quando abrir | Pergunta ou conferência |
|---|---|---|
| A01 | Armação escolhida ou de interesse | “Vai manter esta armação, já escolheu outra ou ainda está decidindo?” O vendedor registra tipo, tamanho, formato e demais características conhecidas. Oferecer medidas atuais na Torre, sem exigir comparação com armação antiga. Sem armação definida, deixar a compatibilidade final pendente. |
| A02 | Postura, deslizamento ou variação conforme posição | “A armação costuma sair do lugar? Quando isso acontece, muda o que você enxerga?” Registrar ajuste relatado, estabilidade e efeito. Se Q06 já cobriu o tema, passar à conferência. |
| A03 | Refação, postura, assimetria relatada ou falha repetida | Ao vendedor. “O que já foi conferido neste par?” Separar ajuste, altura, centragem, receita, lentes entregues e montagem. Para cada item, registrar conferido sem divergência, divergência encontrada, corrigido com ou sem melhora, pendente ou desconhecido. Distinguir relato do cliente de verificação da loja. |
| A04 | Quando uma opção depende de personalização | Ao vendedor. “A loja consegue realizar e enviar os parâmetros exigidos para este produto?” Usar a capacidade já conhecida da loja antes de perguntar. Distinguir requisito de pedido de melhoria opcional. Não presumir equivalência entre medição proprietária e medidas ou mapa da Torre. |

#### Fechamento e revisão humana

**F01 · Devolução ao cliente.** “Pelo que entendi, você quer melhorar ___, sem perder ___, e precisa usar estes óculos para ___. É isso ou faltou alguma coisa?” Omitir partes desconhecidas. Se houver correção, atualizar o campo de origem. Não repetir os sete blocos.

**F02 · Revisão do vendedor.** Antes de enviar, separar em linhas curtas o que melhorar, o que preservar, os usos indispensáveis, as recusas e o que falta conferir. Se houver indício de problema de ajuste, propor conferência antes de uma troca. Quando faltar informação para recomendar produto com segurança, admitir orientação sem proposta de venda. A entrevista pode estar pronta para envio mesmo com uma conferência pendente.

| Estado | Exemplo de mensagem ao vendedor |
|---|---|
| Rascunho | Falta confirmar a finalidade deste par. A receita já está salva. |
| Pronto para enviar | Leitura no celular é a prioridade. Manter o conforto no monitor e a visão de longe. |
| Pronto com limitação | A família anterior foi identificada, mas a geração é desconhecida. Não é possível assegurar que o desenho seja o mesmo. |
| Conferência prioritária | O cliente lê melhor quando ergue os óculos. Confira o ajuste e a montagem antes de propor a troca. |

**Observações e IA.** Preservar o relato, destacar o trecho que originou cada sugestão e oferecer confirmar, corrigir ou descartar individualmente. Uma sugestão não confirmada não altera filtros, elegibilidade, ordem ou justificativas. Uma contradição com dado confirmado exige revisão explícita. Sem IA, permitir preencher e enviar normalmente. Não inferir marca, grau, diagnóstico, capacidade financeira ou decisão de compra. Não converter silêncio em aceitação.

> “Na estrada está ótimo. No supermercado, quando caminho, parece que as prateleiras se mexem. Com o antigo não era assim.”
>
> Sugerir para confirmação a preservação da visão na estrada, a dificuldade ao caminhar e a diferença em relação ao par anterior. Perguntar Q03 se ainda faltar distinguir movimento de desconforto parado. Não concluir que falta campo lateral, que a causa é o desenho ou que o cliente precisa de uma lente para dirigir.

#### Verificação de mesa do roteiro

Percursos ilustrativos excluem cadastro, receita, revisão final e perguntas espontaneamente respondidas. O objetivo é verificar a lógica da conversa. Não são execuções do motor nem testes com clientes.

| Caso fictício | Complementos úteis após M01 e M02 | Resultado esperado |
|---|---|---|
| Primeira multifocal, sem queixa, quer um par para tudo | R01, P01 | Histórico de multifocal desconhecido. Sem pressupor adaptação difícil ou exigir mapa. |
| Cliente satisfeito com “Comfort”, geração desconhecida | M04, H04, H07 | Registrar família parcial e intenção de repetir. Não inventar geração. |
| Três refações, voltou ao primeiro par | H03, H05, H06, A03 | Identificar melhor experiência, mudanças e conferências antes de atribuir falha à marca. |
| Monitor bom por oito horas, celular ruim | M04, Q02, R04 | Melhorar perto e preservar intermediário. Não escolher escritório pelas horas. |
| Papel e tela bons isoladamente, demora na troca | Q05 | Investigar D6 sem penalizar automaticamente D2 e D3. |
| Prateleiras se mexem só ao caminhar | Q03 | Investigar D4. Não assumir D5. |
| Laterais ruins mesmo sentado, centro bom | Q04, A03 | Investigar D5 e centragem. Não assumir D4. |
| Ergue o queixo para o monitor e a armação escorrega | Q06, R02, A02, A03 | Priorizar ajuste e montagem. Adiar proposta se pertinente. |
| Trabalho a 65 cm, atende a 3 m e dirige com o mesmo par | R02, R03, R05 | Exigir cobertura geral. Só considerar par de escritório separado se fizer sentido para o cliente. |
| Ofuscamento, recusa expressa de foto e pedido de AR azul | Q08, P04 | Preservar recusa. Verificar cor residual sem inferir filtro. |
| Cliente não sabe explicar por que não se adaptou | Q01, H05, A03 | Se continuar inespecífico, conservar incerteza sem fabricar prioridade. |
| Visão simples, quer leveza, sem armação escolhida | P05, A01 | Registrar prioridade. Não exigir dados de multifocal ou medidas. |
| Relato de diferença entre os olhos | Q09 | Orientar conferência profissional. D9 permanece informativa. |
| Teto declarado abaixo de todas as opções | P06 | Mesma ordem técnica. Avisar o vendedor sem expor o orçamento ao cliente. |
| IA sugere foto e o vendedor rejeita | P01 se ainda houver dúvida | Descartar sugestão. Não alterar comportamento do motor. |
| Receita corrigida no PC após download | C02, F02 | Oferecer revisão na mesma sessão e invalidar resultado dependente da receita antiga. |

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

<a id="base-ampliada"></a>
### Base ampliada em 16/12/2026 · vínculos implementados e conferidos localmente

As seis publicações da matriz acima continuam somando **146 registros de família com oferta e 3.518 registros de oferta**. Também cobrimos a publicação Hoya sem PRO LIFE para as lojas que usam essa edição. As duas edições reutilizam as 24 descrições Hoya com identificadores comerciais próprios. Nenhum vínculo foi criado para Vision ou para a família Kodak vazia da Optilab.

| Publicação consultada | Famílias com oferta | Ofertas | Leituras por oferta e tratamento |
|---|---:|---:|---:|
| Hoya Novembro 2026 | 24 | 833 | 833 |
| Essilor Setembro 2026, incluindo Kodak | 31 | 1.418 | 1.418 |
| Haytek PVO Novembro 2026 MKP 6 | 12 | 247 | 1.047 |
| Gamalab Março 2026 | 38 | 535 | 1.777 |
| Optilab Abril 2026 | 37 | 366 | 1.408 |
| OMEGALUX Setembro 2026 | 3 | 65 | 65 |
| Hoya Novembro 2026 com PRO LIFE | 25 | 887 | 887 |
| Total com a sobreposição Hoya | 170 | 4.351 | 7.435 |

**O que a cobertura significa.** Cada registro tem vínculo explícito com um desenho e sua fonte de consulta. Uma leitura equivale a uma combinação publicada ou a uma oferta sem composição adicional. O total inclui adicionais e ofertas pendentes de confirmação. Não representa quantidade de lentes elegíveis. A ausência de dimensão favorecida significa que nenhum diferencial foi atribuído nesse campo.

- **Hoya** — perfis LifeStyle e MySelf Profile, alcances WorkStyle, duas restrições de adição WorkSmart e apoios SYNC III. Acesso ao iDentifier permanece a confirmar.
- **Essilor e Kodak** — variantes e exigências de processo por edição, XR Design Lite, degressões Interview, condições da RoadPilot e sequências separadas por marca. Verificar o selo Especialista por oferta antes de automatizar bloqueios.
- **Haytek** — alcances Office confirmados em dois códigos. Nos 18 restantes, confirmar disponibilidade. Separar filtro do residual e identificar as duas solares planas.
- **Gamalab** — Gama HD e acabadas são multifocais. Preservar o AR externo nas 80 ofertas com quatro adicionais e nas oito sem adicional. A grade provisória não transfere tecnologia de outro fabricante.
- **Optilab** — 13 Physio Track e 13 regulares, nove Espace Plus digitais e quatro tradicionais. As 32 iTop têm variantes por oferta, incluindo seis adicionais sem venda avulsa. O cálculo de Ultra Light continua reservado ao motor.
- **OMEGALUX e PRO LIFE** — a referência direta 4K → PRO LIFE VI não se estende à Hoya. As 119 ofertas são sob encomenda. Das 44 com faixa conservadora no estudo, nenhuma tem grade explícita no catálogo exportado. O leitor registra essa ausência e preserva a referência das grades herdadas quando disponível. Nas 11 AR Blue, confirmar filtro. Nas 18 UV Premium, reconhecer AR premium e UV. Nas nove Blue Control, reconhecer LongLife BlueControl. Não prometer marca nas 56 FOTO.

**Carga inicial.** As descrições iniciais ficam em `src/lib/optical-knowledge/editions.ts`. As edições, famílias, exceções de oferta, tratamentos, ausências de grade e resumos técnicos iniciais estão em `edition-links.json`. A [publicação no Supabase](#supabase-optico) passou a ser a referência para manutenção e distribuição. Os nomes do arquivo são chaves editoriais. O leitor resolve pelos identificadores. A síntese de evidência permanece por desenho. A grade, as compatibilidades e os preços vêm do catálogo operacional.

**Compatibilidade e teste.** A Neosmart pede `reader=2` na rota complementar. Sem esse parâmetro, o servidor continua atendendo o piloto anterior. O contrato de configuração v1 permanece intacto. Para gerar o leitor ampliado, usar `node --require tsx/cjs scripts/optical-pilot.ts --expanded tmp/opt-expanded--1.json` e conferir a cópia em `electron/optical-reader.cjs` com `tmp/optical-expanded/reader.cjs`. Para reproduzir a integração, executar `node --require tsx/cjs scripts/verify-optical-distribution.cjs ../torre-neosmart tmp/opt-expanded--1.json --expanded tmp/opt-expanded-`. A captura conjunta usa o sufixo -1 e as individuais usam 0 a 6 na ordem da tabela. São retornos locais de `loadRecommendationCatalogMulti` e não integram a distribuição. O teste com serviço simulado e SQLite descartável comparou a carga conjunta, a individual e a reabertura offline. A validação em equipamento físico continua pendente.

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

<a id="convencional-final"></a>
### 17/12/2026 · Simulação convencional final

Decisões 1A, 2A, 3B e 4A–10A. Comparar dentro da linha e edição, sem comparar marcas sem escala comum. Limite de 10% sobre a composição de referência do empate para influência exclusiva do mapa, sem alterar o orçamento. Preservar atributos, considerar motivo independente quando houver benefício documentado e necessidade relatada, proteger continuidade satisfatória e considerar alternativa superior sem sacrificar funções da lista. Estimativas apenas ilustrativas. Avançada separada. O usuário prevê baixa precisão estrutural do equipamento. O ensaio não certifica o leitor.

[Resultados](CALIBRACAO_CONVENCIONAL_FINAL.json), relatório e pacote em `tmp/calibracao-convencional-final.html` e `tmp/calibracao-convencional-final.zip`. Cópias congeladas e simulador local. 672 controles sem mapa conferidos contra o seletor, 672 leituras nominais reproduzidas. Onze condições por cenário. Ordem das divergências no JSON em relação à nominal, nominal, direita e esquerda 5%, abaixo e acima 5%, perda sistemática de um terço, oscilação até 4%, retirada do lado direito, centro fixo, deslocamento horizontal de 16% e só três pontos. Alvos mantidos. A projeção comercial suaviza posições e não usa os alvos para verificar se foram seguidos.

Hipótese de robustez, exigir a mesma lista interna e vantagem direta acima de três pontos nas sete primeiras condições. Dos 368 cenários principais, sete trocas de Precise para Next a R$ 729 no B14, nenhuma nos 104 controles ou nas 96 hipóteses de continuidade, 13 aumentos em 104 recortes de catálogo, R$ 25 ou R$ 135. Duas listas instáveis, uma mudança nominal suprimida. Em testes extremos, centro fixo alterou 15 listas e três pontos alteraram 12 frente à nominal. Esses números não estimam a precisão do equipamento. Não confiar na estabilidade para detectar viés constante. Até validação independente, proposta de manter a classificação sem mapa. Não induzir o usuário a mudar a postura por causa da imagem.

Cinco recortes adicionais com cinco condições e oito mapas. Queixa de intermediário e monitor favoreceu Unique Infinite (R$ 1.309) sobre UHD (R$ 1.159) já sem mapa. Na comparação restrita dessas duas com queixa de perto, UHD permaneceu mesmo com vantagem gráfica da Infinite. Não contar duas vezes a mesma evidência. Em B26, hipótese de substituir a terceira Precise de R$ 519 pela Infinite de R$ 1.469 em seis mapas, mantendo Next de R$ 889 para perto e Next de R$ 519 econômica. Exige ganho estável global e intermediário, dentro dos R$ 2.200. A Infinite favorece monitor e não tem diferencial confirmado para a queixa principal de perto. Simulação de composição em separado, sem implementação. Com satisfação hipotética, a anterior esteve nas 12 listas sem mapa, mas foi principal só em uma. B22 continua com IN principal e Digital em continuidade, ambas sob confirmação. Rever isso fora da geometria. Não presumir satisfação pelo nome.

<a id="calibracao-geometrica"></a>
### 17/12/2026 · Calibração conjunta offline

Decisões 1A–7A das marcas próprias. Conservar as ilustrações corrigidas separadas da evolução dos originais, neutralizar a diferença gráfica entre 4K e PRO LIFE VI sem herança pela LifeStyle 4. Testar custo e continuidade sem implementação.

[Resumo numérico](CALIBRACAO_GEOMETRICA.json). Relatório e pacote em `tmp/calibracao-geometrias.html` e `tmp/calibracao-geometrias.zip`. Cópia independente do seletor em memória, usando a classificação da Torre no catálogo congelado. A opção principal é o alvo interno. A lista considera identidades e ordem interna antes da apresentação. Não houve modificação dos repositórios de execução ou dos dados operacionais. Os testes estudam sensibilidade, sem estimar satisfação, desempenho clínico ou taxa de venda.

46 atendimentos × 8 mapas de 49 pontos. B13, B41 e B42 sem alvo nos oito mapas de cada. Os 368 incluem esses 24 controles negativos. Separadamente, 13 variações de controle, 13 recortes de catálogos e 12 hipóteses com lente identificada, todos com os mesmos oito mapas. Outros 243 mapas localizados para B22, B23 e par privado. Reproduzidos os alvos de 184 comparações históricas das auditorias. A referência A confere com o seletor sem mapa. A simulação preserva os empates técnicos, faixa de orçamento, economia e rigidez. A regra de três pontos permanece na comparação.

| Modelo | Mudanças de alvo vs. A | Aumentos | Trocas de laboratório | Listas diferentes |
|---|---:|---:|---:|---:|
| A sem mapa | 0 | 0 | 0 | 0 |
| R regra bruta com as propostas, controle | 101 | 88 | 12 | 122 |
| B dentro da linha e edição | 84 | 74 | 0 | 111 |
| C experimental | 93 | 80 | 13 | 113 |
| P0 dentro da linha sem acréscimo | 19 | 0 | 0 | 19 |
| Q0 preservando atributos e preço máximo | 7 | 0 | 0 | 7 |

**B.** Considerar sequências reconhecidas, excluir estimativas privadas e tradicionais sem escala comprovada, evitar mistura de Physio regular e Track e igualar a cobertura de Freeform e Premium pela média. A comparação vale dentro da edição. As opções Haytek ficaram em 128 principais, igual a A, mas trocaram de família em 50. As estimativas privadas ficam sem vantagem, inclusive entre 4K e PRO LIFE. Readmitir os contornos OMEGALUX em desempate interno elevou o maior acréscimo de R$ 920 para R$ 2.688. Nos 243 mapas locais, 47 trocas com essas imagens e nenhuma em B.

**C.** Não existe escala intermarcas validada. Com exigência de evidência, C recai em B. O teste C experimental usa cobertura menos a mediana da linha no mesmo mapa em um painel fixo sem repetir 4i e MySelf Profile. É uma hipótese matemática. Os cinco painéis usam Hoya, Varilux, Kodak, Haytek e Gamalab. Não liberar essa comparação. B01 horizontal, A Liberty 3.0 a R$ 2.059, B Physio Extensee a R$ 2.979 e C experimental Unique Infinite a R$ 2.059.

**Proteções.** L bloqueia o grupo quando o vencedor ultrapassa o teto. P procura alternativa dentro do limite que supere a faixa geométrica da cabeça do grupo. Em P0, B01 permitiu trocar Sapphire HR por Easy Pro para economizar R$ 50. Q exige também igualdade de índice, material, recursos, atributos do tratamento, adicional, confirmação de montagem e preferências atendidas ou ausentes no registro. Q move apenas a alternativa escolhida ao início do grupo. Atributos iguais não certificam produtos idênticos. O teto se aplica ao preço da primeira composição em cada empate e não altera o orçamento. Nos 368 cenários Q0, Q10 e Q15 trocaram apenas Precise por Precise Next em sete mapas B14 a R$ 729. Q25 acrescentou 25 subidas de R$ 240. Nos 104 recortes de catálogo, Q0 não trocou, Q10 subiu 14 vezes em R$ 25 ou R$ 135, Q15 acrescentou duas subidas de R$ 130. Não extrapolar um limiar ótimo.

**Continuidade.** Identificação não significa satisfação. Em 96 hipóteses adicionais a família anterior já era a principal de A apenas em oito, todas Go!. B deslocou cinco delas para Smart. Travar a cabeça do grupo quando já correspondia à anterior evitou as cinco. Q0 também evitou essas trocas. Preservar se houver satisfação declarada e ausência de outra justificativa, sem forçar uma repetição se A já indicou outra família. Testar separadamente as razões dessas escolhas, sobretudo B22, Digital anterior com IN em A. Não criar perguntas obrigatórias. Proposta para discussão, usar Q0 na convencional e exigir benefício independente para justificar aumento. Nada decidido sobre a avançada.

<a id="geometria-proprias"></a>
### 17/12/2026 · OMEGALUX e PRO LIFE · auditoria geométrica local

Decisões 1A a 9A da rodada anterior aprovadas. Usar futuramente os oito vetores Gamalab com a Life correta e preservar históricos. Empatar Freeform e Dynamic Premium nas barras na ausência de outra evidência. A vantagem ilustrada da Quantum sobre 4K concentra-se no intermediário. Aproveitar desenhos de terceiros confirmados por variante, mantendo Espace e iTop sem novas suposições. Aplicar a mesma exigência de evidência entre marcas, inclusive Haytek. Comparar três modelos na calibração, sem geometria, dentro de linhas comparáveis e entre fabricantes com escala validada.

[Matriz das marcas próprias](MATRIZ_GEOMETRICA_OMEGALUX_PROLIFE.json) conferida com quatro vínculos, 65 ofertas OMEGALUX e 54 PRO LIFE VI. [Orientações do proprietário](#decisoes-proprias) prevalecem sobre as referências de preço e de grade. Sem gabaritos próprios identificados em G:/gabaritos. As páginas [IN](https://omegalux.com.br/?page_id=259) e [Digital](https://omegalux.com.br/?page_id=279) descrevem as linhas. Não foi possível verificar os gráficos do site nem a página da 4K. Nenhum valor medido aqui comprova desempenho óptico.

| Família | Desenho comparado na cópia | Interseção / união | Sobreposição original | Preenchimento |
|---|---|---:|---:|---:|
| IN | Liberty 3.0 | 100% | 0,419% | 0,303% |
| Digital | Comfort Max | 100% | 0,063% | 0,293% |
| 4K | PRO LIFE VI | 97,128% | 1,680% | 0,566% |
| PRO LIFE VI | LifeStyle 4 | 100% | 1,073% | 0,675% |

Percentuais na janela da Torre, sobreposição e acréscimo sobre a área da janela. As três coincidências integrais também têm todos os pontos idênticos. A 4K compartilha o longe da PRO LIFE VI. As interseções sobre união dos polígonos completos de intermediário e perto são 92,162% e 92,535%. A [migração antiga](../supabase/migrations/20260912140000_copy_omegalux_4k_geometry_from_prolife.sql) prevê cópia, mas não explica a divergência da fotografia local. Preservar a revisão da 4K. Evitar nova herança automática, inclusive nas futuras atualizações Hoya e Essilor.

Revisão offline das curvas da primeira auditoria. Os 12 polígonos passaram pela Torre. As junções não têm furos ou áreas sobrepostas e a união é igual à do protótipo de divisões retas. A união anterior foi preservada com preenchimento de pequenos vazios. G1–G3 medidos na janela a 20/50/80% da altura. G4/G8 ilustrativos. G5–G7 sem referência física independente. Sem autorização de pontuação nas propostas.

Oito configurações, 96 cenários gerais (B22, B23, B43, B44 e oito recortes do B01 com oito mapas) e 243 localizados (B22, B23 e par 4K/PRO LIFE, 81 centros por recorte, 49 pontos por mapa). Em 48 controles horizontais, a classificação integral reproduziu os itens e a ordem. Encaixes isolados mudaram zero principais gerais e quatro localizadas no B22, três de Digital para 4K e uma inversa. Na posição 26 a vantagem de cobertura passou de 2,93 para 4,00 pontos, rompendo a tolerância de três. Sem os quatro desenhos privados, 13 principais gerais diferiram das propostas isoladas e 17 diferiram no conjunto com os demais fabricantes reconstruídos. A ausência também muda quais posições participam do desempate.

No par 4K/PRO LIFE a diferença após encaixes superou três pontos em 9 dos 81 mapas locais, máximo de 13,09. Simular o contorno comum da PRO LIFE VI eliminou a diferença sem alterar a principal em nenhum dos 339 cenários. Proposta para calibração, preservar desenhos individuais para apresentação e neutralizar vantagem puramente gráfica entre as duas. Não aplicar à LifeStyle 4. Não usar o gráfico como justificativa exclusiva de evolução comercial no B22. Relatório e pacote em `tmp/matriz-omegalux-prolife.html` e `tmp/matriz-omegalux-prolife.zip`. Nenhuma alteração em banco, catálogo ou motor.

<a id="geometria-gamalab-optilab"></a>
### 17/12/2026 · Gamalab e Optilab · estudo geométrico local

Haytek 1A a 6A aprovadas. Preservar originais, adotar futuramente as cinco reconstruções após calibração, uma referência por família, condicionar personalização aos parâmetros enviados, manter Drive, Office e acabadas sem aproximação. Estudar alternativas à tolerância antes da liberação. Hipótese do lojista de que o material Haytek pode exagerar a amplitude. Não descontar pontos por preço. Avaliar a confiança na escala entre marcas separadamente da fidelidade ao traço.

[Matriz](MATRIZ_GEOMETRICA_GAMALAB_OPTILAB.json) com 38 desenhos da Gamalab e 36 da Optilab, 89 variantes somadas. Conferidos 38 e 37 vínculos respectivamente. Na Optilab, Eyezen Start agrupa duas famílias. A família genérica Kodak sem ofertas na cópia não tem vínculo. Relatório e pacote locais em `tmp/matriz-gamalab-optilab.html` e `tmp/matriz-gamalab-optilab.zip`. Cópias congeladas, sem banco ou mudança de aplicativo.

**Gamalab.** Aros e recortes vetoriais das pp. 4–5. G1–G3 seguem os cortes Haytek e G5 mede a área lateral. G4 e G8 ilustrativos, G6 e G7 desconhecidos. As barras são posições aproximadas em uma escala de 0 a 100 do próprio gráfico, sem unidade óptica. Coincidência calculada por interseção sobre união na janela fixa. Polígonos inválidos reparados apenas para essa medição, mantidos intactos no controle do motor.

| Família | Página | Barras longe / intermediário / perto | Área lateral | Coincidência |
|---|---:|---:|---:|---:|
| Gama HD | 5 | 45 / 35 / 45 | 63,07% | 80,29% |
| Life | 5 | 56 / 42 / 52 | 58,68% | 39,18% |
| Dynamic Pro | 4 | 64 / 53 / 63 | 43,32% | 86,24% |
| Gamavision Freeform | 4 | 75 / 66 / 75 | 36,20% | 86,55% |
| Dynamic Premium | 5 | 75 / 66 / 75 | 33,14% | 86,84% |
| Gamavision Pro Individual | 5 | 89 / 80 / 89 | 20,11% | 85,06% |
| Gamavision 4K | 4 | 100 / 90 / 100 | 11,75% | 88,32% |
| Quantum A.I. | 4 | 100 / 100 / 100 | 4,57% | 88,17% |

Life e Quantum têm JPGs idênticos por SHA-256 e o título Quantum. A Life cadastrada coincide 88,49% com Quantum. Priorizar p. 5 para Life e p. 4 para Quantum. Perto da Life e intermediário da Dynamic Pro inválidos no cadastro. As 24 regiões propostas passam na Torre e fecham a área sem furos nem sobreposição. Manter Gama HD acabada separada. Testar neutralidade entre Freeform e Premium quando houver apenas evidência das barras. A vantagem ilustrada da Quantum sobre 4K nas barras é intermediária. Não inferir personalização, corredor em mm ou benefício clínico a partir das áreas.

**Optilab.** Nas pp. 9–10, sete figuras Varilux mantêm a ordem da Essilor. Amostragem a dez pixels por ponto, média RGB abaixo de 210, recuos de 0, 0,3 e 0,6 ponto. Com 0,3 ponto, divergência absoluta máxima de 1,32 ponto percentual em área lateral. Separar Physio regular e 13 exceções Track. Track Lite sem desenho próprio. Evitar herança automática para Kodak Precise UHD, Espace, Plus tradicional, Plus digital ou Short. O JPG Espace não identifica edição. Amplitude não foi vinculada. Na p. 37 há grades e preços. Nas pp. 39–41 a iTop não apresenta mapa lateral específico. Manter Summer e progressiva regular distintas, sem atribuir contornos a adicionais, VS ou acabadas.

**Ensaio.** Seis configurações × 96 cenários, B01, B02, B11, B28, B29, B46, B24 e cinco recortes adicionais do B01 (Gamalab, Optilab, ambas, ambas com Haytek e os cinco catálogos), oito mapas de 49 pontos cada. Os 48 controles originais coincidiram. Reexecução integral de 30 seleções horizontais confirmou as cinco extensões. Só Life mudou oito principais no recorte conjunto Gamalab e Optilab. As oito propostas mudaram 24, incluindo os recortes Gamalab e ambas com Haytek. Life e Dynamic Pro passam a participar do desempate medido, portanto a variação mistura disponibilidade e desenho. O B24 manteve Easy M. Na Optilab isolada as outras propostas multimarcas mudaram três escolhas. O ensaio usa o vínculo por nome do motor, insuficiente para distinguir todas as variantes.

**Haytek.** Retirar apenas os desenhos Haytek das propostas combinadas, mantendo as ofertas, reduz de 30 para 16 as principais Haytek. Das 24 trocas, 14 mudaram de marca e dez ficaram na Haytek. No recorte Gamalab, Optilab e Haytek, mapa horizontal, com todos os traços vence Top, sem os traços Haytek vence 4K e sem geometria vence Dynamic Pro. A retirada também altera as posições com cobertura, logo não mede exagero. Proposta para teste futuro com todas as marcas, manter as posições comerciais entre fabricantes para evidência apenas ilustrativa e usar o mapa dentro da linha comparável. Conferir B01, evitar punição por ausência de desenho e comparar à seleção sem geometria. Nada implementado.

<a id="geometria-haytek"></a>
### 17/12/2026 · Haytek · estudo geométrico local

Decisões Essilor/Kodak 1A a 5A confirmadas. Usar as referências atuais de Precise e Next separadas da histórica UHD. Preservar Liberty e Comfort tradicionais com ajuste das junções e confiança reduzida. XR Track Lite e Design Lite admitem estimativa apenas para apresentação, sem efeito autônomo na classificação. Revisar Sport como esportiva em etapa futura. Separar original, apresentação e avaliação calibrada.

[Matriz Haytek](MATRIZ_GEOMETRICA_HAYTEK.json) conferida com as 12 famílias e 19 variantes congeladas da edição de novembro. Apenas cinco propostas, todas offline e sem autorização de pontuação. Preservar Drive, Office, acabadas, Easy e demais desenhos sem referência própria. O [site Haytek](https://www.haytek.com.br/) descreve benefícios qualitativos. Os cinco JPGs locais sem legendas foram associados pelo nome de arquivo. A edição da imagem e a variante de corredor não foram comprovadas.

O aro foi traçado na Go! e alinhado pelas translações em pixels das quatro outras cenas. Os pontos laterais seguem o centro dos tracejados com prolongamento até o aro. G1–G3 são larguras medianas em nove cortes a ±2 pontos de 20%, 50% e 80% da altura. G5 mede a área lateral sobre o aro. G4 e G8 usam divisões ilustrativas compartilhadas a 35% e 65% com elevação central de 1,5 ponto. G6 e G7 permanecem nulos. Nada disso mede potência, inset, comprimento do corredor ou benefício clínico.

| Desenho | Largura a meia altura, cadastro → proposta | Menor largura entre 50% e 83% | G5 | Interseção / união com cadastro |
|---|---:|---:|---:|---:|
| Go! | 72,5 → 69,7% | 31,8% | 22,21% | 91,8% |
| Light | 53,8 → 87,2% | 36,6% | 17,98% | 87,7% |
| Smart | 85,2 → 89,2% | 48,7% | 11,99% | 90,4% |
| Top | 69,0 → 95,7% | 56,6% | 6,78% | 84,7% |
| Pro ID | 96,5 → 95,7% | 65,3% | 3,61% | 90,5% |

Janela fixa da Torre para o cadastro e aro normalizado para as propostas. O registro vertical afeta muito Light e Top. Não usar G2 isolado como nota. As 15 regiões passaram na validação de polígonos, sem furos ou sobreposição de área nas propostas. Nenhum teste do desfoque real na tela.

Simulação de 48 cenários por configuração, 11 configurações, 49 pontos por mapa, tolerância de três pontos percentuais. As 48 principais de controle coincidiram com o estudo anterior. As trocas individuais foram 0, 5, 3, 2 e 0 na ordem acima. Juntas foram 8, incluindo 5 de Go! para Light no B29, duas de Pro ID para Smart e uma de Smart para Top no B01. Deslocar as laterais em ±3 px por lado não mudou as escolhas conjuntas. Com as propostas Hoya, Essilor e Kodak já presentes, incluir Haytek mudou 11 principais. Os resultados não são aditivos.

Controle adicional com classificação completa no B29 horizontal e B01 superior. No segundo, a Liberty ficou em 97,23% e a Liberty 3.0 em 96,61%. Reduzir o máximo Haytek de 100% a 98,74% permitiu que as duas coubessem na mesma faixa. Alterar somente as coberturas Haytek reproduziu a inversão nos dois sentidos. Criar teste permanente para a dependência de terceiros antes de decidir se o agrupamento deve mudar. Evitar comparação bruta entre fabricantes. Arquivos locais em `tmp/matriz-haytek.html` e `tmp/matriz-haytek.zip`. Nenhuma gravação no banco ou alteração de motor.

<a id="geometria-essilor-kodak"></a>
### 17/12/2026 · Essilor e Kodak · estudo geométrico local

Decisões 1A a 6A da Hoya. Priorizar a ilustração oficial da edição, preservar os gabaritos e distinguir gerações, manter referência geométrica comum quando o material é equivalente, estimar variações internas apenas para estudo, calibrar primeiro dentro de cada marca e consolidar antes de qualquer gravação. Na Hoya, preservar as propostas separadas para Argos HD, Daynamic Pro e Balansis Pro, a base comum LifeStyle 4/4i e os perfis sem traçado específico comprovado.

[Matriz Essilor e Kodak](MATRIZ_GEOMETRICA_ESSILOR_KODAK.json) validada contra 22 famílias e 25 variantes da edição congelada. Fonte brasileira de setembro de 2026, figuras nas pp. 4–7 e identificação de um par nas pp. 20–31. Acervo de 17 imagens em G:/gabaritos. Nenhum desenho ativo, preço, catálogo, base remota, pacote ou banco local alterado. O relatório e o pacote de reprodução ficam em `tmp/matriz-essilor-kodak.html` e `tmp/matriz-essilor-kodak.zip`.

- **Varilux.** Sete propostas de uso geral com curvas vetoriais laterais. Áreas laterais de Liberty 3.0 a XR Pro, na ordem da sequência com desenho disponível, de 37,27%, 24,26%, 12,23%, 8,18%, 4,60%, 2,73% e 1,29%. Medianas absolutas de divergência de largura com os gabaritos entre 0,24 e 1,40 ponto percentual. Manter Liberty e Comfort tradicionais sem substituição pelas versões digitais. Não inventar ilustração para Track Lite nem transferir o traçado de Design para as quatro ofertas de coloração Design Lite.
- **Kodak.** Aro vetorial, laterais traçadas manualmente a partir da foto impressa. Na sequência Precise, Precise Next, Network UHD, Unique UHD e Unique Infinite, as áreas amarelas ocuparam 54,28%, 48,68%, 26,88%, 17,66% e 13,52%. A imagem antiga Precise teve divergência de largura de 13,20 pontos frente à Precise atual e 2,08 frente à Next. A Precise UHD teve 12,67 e 1,88 respectivamente. Não vincular por semelhança. Preservar as referências históricas. Conferir também o [material técnico Kodak](https://www.kodaklens.us/pro/products/technology/).
- **Uso específico.** Roadpilot sem leitura, Sport com perto reduzido e revisão de finalidade no cadastro antigo, Immersia Mid e Room com mesma figura mas alcances distintos. Na Sport, divergência mediana de 8,30 pontos com o gabarito. Manter Digitime separada de Immersia. Não inferir desenhos de uso geral a partir de Interview, Kodak SoftWear ou Easy Sun.
- **Limites.** G1–G3 a 20%, 50% e 80% da altura normalizada por ausência de legendas localizadas. Os métodos da Hoya, Essilor e Kodak não têm escala óptica comum. Não comparar marcas diretamente por G5. G4 e G8 ilustrativos, G6 e G7 nulos. As duas curvas internas foram posicionadas a 35% e 65% com elevação central de 1,5% da altura. As 36 regiões de 12 propostas passaram pela verificação do motor, com fronteiras compartilhadas, zero sobreposição de área e zero furos internos.
- **Sensibilidade.** Onze configurações incluindo o controle, 48 cenários por configuração e tolerância de três pontos. Só a principal do B01 mudou em dois mapas. Superior passou de Liberty 3.0 para Liberty, ambas a R$ 2.059. Esquerda passou de Unique Infinite a R$ 2.059 para Haytek Smart a R$ 2.039,88. Os testes isolados reproduziram as trocas alterando somente Liberty 3.0 ou Unique Infinite. A Precise Next sozinha não mudou nenhuma principal. Deslocamentos horizontais opostos de três pixels por lado nos traços Kodak, a cinco pixels por ponto PDF, mantiveram as 48 escolhas do conjunto ajustado. Adicionar Hoya reproduziu três trocas adicionais no B28. Apenas cenários sintéticos, sem inferência de desempenho óptico ou conversão em loja.

<a id="matriz-geometrica"></a>
### 16/12/2026 · Matriz geométrica compartilhada e primeira aplicação à Hoya

**Escopo** — referência offline para o conhecimento compartilhado. [Dados estruturados da Hoya](MATRIZ_GEOMETRICA_HOYA.json). Nenhuma tabela, pacote distribuído, preço ou tela alterada. A tolerância de 3 pontos percentuais está implementada apenas no motor convencional experimental da Neosmart. Não habilitar as propostas de desenho para pontuação. O carregador atual não lê esta matriz.

**Identidade e procedência.** Resolver edição + família + chave do desenho + variante. Uma ficha de família pode reunir referências ilustrativas. Nunca derivar a geometria individual de uma variante sem referência específica. Preservar arquivo, hash, página, edição, nome original e histórico da geometria anterior. Não usar coincidência de texto como autorização. Exigir classificação independente para cada componente.

| Confiança | Significado e uso previsto |
|---|---|
| Confirmada | Fonte técnica identifica desenho, variante, escala, parâmetros e limites. Validar a correspondência antes de usar no mapa |
| Referenciada | Traçado rastreável a ilustração do fabricante, sem calibração óptica. Comparação visual e estudo |
| Equivalente | Origem e equivalência de geometria documentadas. Não herdar evidência maior que a da origem. Uma equivalência comercial não basta |
| Estimada | Construção por convenção gráfica ou síntese de referências. Exibir em revisão com origem clara, sem pontuação |
| Pendente | Ausência, geração ambígua ou conflito. Manter o dado desconhecido neutro |

| Dimensão | Medição nesta rodada | Limite |
|---|---|---|
| G1, G2 e G3 | Larguras do miolo na posição das legendas de longe, intermediário e perto. Mediana de nove cortes, de −2% a +2% da altura ao redor da legenda, dividida pela largura máxima do aro | Não equivale a abertura física, potência, campo em graus ou qualidade |
| G4 | Transição gráfica compartilhada entre campos, curva central a meia distância entre legendas com elevação ilustrativa de 1,5% da altura | Sem inferência de gradiente óptico |
| G5 | Fração do aro ocupada pelas áreas laterais azuis | Não converter em distorção em dioptrias |
| G6 | Comprimento físico do corredor quando documentado para a variante | Nulo neste estudo. Não substituir por altura de montagem |
| G7 | Inset físico por olho quando documentado | Nulo. O deslocamento do gráfico não comprova inset |
| G8 | Repartição percentual de área entre zonas ilustrativas | Derivada de G4, sem pontuar duas vezes |

**Normalização.** A unidade comum de comparação é a fração do desenho de referência, com método e fonte. Não converter níveis comerciais ou dimensões D1–D9 em largura. Um eventual nível ordinal requer fontes de escala comparável, pontos de referência e revisão independente. Ausência é nula, nunca nota zero. Manter separadas as áreas visuais, a confiança e os diferenciais documentados de uso.

**Hoya.** Foram lidos sete gabaritos de G:/gabaritos e as páginas 21–31 de F:/downloads/HOYA 2026.pdf. As nove progressivas gerais têm figuras vetoriais, com recortes do aro e preenchimentos laterais. Cada curva cúbica foi amostrada em 64 passos. Alinhar cada lateral ao próprio recorte e preservar a área externa comum ao construir as três regiões. As fotografias foram comparadas pela caixa externa do aro com amostragem manual dos tracejados. O registro é aproximado, sem inferir erro de fabricação. Sete nomes anteriores foram preservados para inspeção. As diferenças mais importantes de identificação atingem Argos/HD, Daynamic/Pro, Balancis/Balansis Pro e Mystile/MyStyle V+. Não sobrescrever Argos da Gamalab ou PRO LIFE VI.

| Desenho | Página | Leitura de referência |
|---|---:|---|
| Amplus HD | 31 | Sem foto própria. Nova medição alterou três indicações no ensaio |
| Argos HD | 30 | Divergência mediana de 21,2 pontos da largura entre foto e figura nas faixas comuns. Confirmar geração |
| Daynamic Pro | 29 | Divergência mediana de 19,8 pontos. Confirmar geração |
| Balansis Pro | 28 | Divergência mediana de 13,7 pontos. Preservar estabilidade como diferencial documentado |
| LifeStyle 4 e 4i | 27 e 26 | Laterais ocupam aproximadamente 7,12% em ambas. Não fabricar diferença fixa entre modelos ou perfis Indoor, Urban e Outdoor |
| MyStyle V+ | 25 | Conferir geração. Personalização depende do processo de pedido |
| MySelf e MySelf Profile | 22 e 24 | Aproximadamente 2,62% em ambas. As cinco propostas de uso da página 23 não fornecem cinco gráficos calibrados |

Complementos oficiais sobre [LifeStyle 4](https://www.hoyavision.com/vision-products/progressive-lenses/hoyaluxidlifestyle4/), [MyStyle V+](https://www.hoyavision.com/vision-products/progressive-lenses/hoyalux-id-mystyle/) e [MySelf Profile](https://www.hoyavision.com/vision-products/progressive-lenses/hoyalux-id-myself-profile/). Validar separadamente a disponibilidade brasileira. EnRoute, Sportive e ocupacionais ficam fora deste conjunto de progressivas gerais.

**Validação.** Nove desenhos, 18 vínculos às duas edições Hoya e 17 registros de variante conferidos contra a captura congelada. As 27 regiões propostas passaram por validade geométrica, união sem perda e sem sobreposição. Trocar os quatro nomes coincidentes manteve a principal nos 48 testes. Incluir as nove referências mudou B28 horizontal, direita e dispersa de Amplus HD R$ 899 para Haytek Go! R$ 1.019,88. Adicionar apenas Amplus HD reproduziu as três trocas. O ensaio força a medição apenas em memória e não comprova superioridade da concorrente. Comparar desenhos produzidos por critérios diferentes pode enviesar o desempate.

**Tolerância aplicada.** A faixa é ancorada na maior cobertura restante, inclusiva até 0,03. Não encadear diferenças sucessivas. Manter ordem comercial dentro da faixa, sem deslocar posições não medidas. As 642 seleções coincidiram com a simulação de 3 pontos. Os 236 pares sem mapa mantiveram classificação e apresentação. Arquivos locais de comparação e reprodução em `tmp/matriz-hoya.html` e `tmp/matriz-hoya.zip`.

<a id="tolerancia-mapa"></a>
### 16/12/2026 · Tolerância do mapa visual e apresentação

Decisões registradas para a evolução do editor existente. Aproveitar desenhos, gerar divisões ajustáveis a partir dos limites laterais, separar o contorno útil das divisões visuais e distinguir geometria confirmada, referenciada, equivalente, estimada ou pendente. O autor ainda procura as imagens originais. Nenhuma dessas alterações foi ativada neste ensaio.

No MB Optical e na Torre, `LensVisualizerView.tsx` usa curvas quadráticas para revelar a imagem nítida sobre a cópia desfocada. Praia usa os três campos, Escritório usa intermediário e perto, Livro usa perto, Cidade usa longe. A detecção de posição no visualizador verifica perto, corredor e longe nessa ordem. O comparativo normal da Torre chama `drawVisualizerLens`. A prévia simulada com polígonos tem caminho próprio. O laboratório de mapa usa contorno e guias suavizadas. Manter divisões curvas compartilhadas e suavização visual. Gerar a máscara de nitidez das regiões ativas em conjunto para evitar a emenda por suavização independente. O cálculo atual de cobertura usa a união das regiões por segmentos retos.

Ensaio sem alteração dos dois aplicativos ou do banco. A troca da divisão reta por curva compartilhada dentro do mesmo contorno deu zero diferenças em 3.321 avaliações, com 123 polígonos válidos. As curvas propostas são ilustrativas. A troca da geometria cadastrada pelo encaixe ajustado também muda o contorno e foi avaliada à parte.

Margem simulada em pontos percentuais dentro de cada grupo medido que já podia desempatar. Ancorar cada faixa na maior cobertura restante, preservando a ordem comercial anterior entre empatadas e as posições sem medição. Sem propagação do empate por pares sucessivos. O controle zero reproduziu todas as principais das duas baterias anteriores.

| Margem | Trocas de geometria em 81 pontos isolados | Trocas em 48 mapas | Principal diferente de sem mapa, atual / ajustada | Mudança com deslocamento de 1%, atual / ajustada, em 192 | Perda máxima de cobertura em 48, atual / ajustada |
|---|---:|---:|---:|---:|---:|
| 0 | 29 | 6 | 15 / 18 | 3 / 1 | 0 / 0 |
| 1 | 19 | 3 | 11 / 11 | 1 / 2 | 0,85 / 0,89 |
| 2 | 14 | 3 | 10 / 10 | 2 / 1 | 1,97 / 1,38 |
| 3 | 11 | 2 | 10 / 10 | 2 / 0 | 1,97 / 2,27 |
| 5 | 9 | 3 | 7 / 10 | 0 / 0 | 4,52 / 2,27 |

Recomenda-se testar 3 pontos percentuais no piloto interno. Houve duas trocas B01, horizontal e direita, de Pro ID para Smart. Os mapas de 49 pontos são sintéticos, com seis casos e oito distribuições. Não inferir precisão clínica, faturamento ou desempenho de lentes. A margem ainda não foi aplicada. Relatório e reprodução locais em `tmp/mapa-tolerancia.html` e `tmp/mapa-tolerancia.zip`.

<a id="estudo-geometrias"></a>
### 16/12/2026 · Estudo dos encaixes das geometrias

**Origem informada pelo autor.** As ilustrações dos fabricantes mostravam distorções laterais. O usuário traçou as regiões de longe, intermediário e perto no editor, sem critério óptico fornecido para as divisões. Preservar essa distinção em qualquer evolução. As cores são um recurso de comunicação. Não inferir potência, largura em milímetros, adaptação ou qualidade a partir delas.

**Achado de arquitetura.** O editor usa curvas quadráticas independentes em cada zona. A Torre testa segmentos retos na janela x de 0,24 a 0,76 e y de 0,22 a 0,68. O cálculo de cobertura usa a união das regiões até nas métricas agrupadas por altura. Uma sobreposição não dobra a nota. Uma fresta reduz a cobertura e pode mudar a indicação. As linhas A e B são guias visuais, sem indicação de qual limiar de distorção representam.

**Proposta local.** No arquivo de estudo, preservar as guias, o aro e a união dos campos, corrigir polígonos inválidos, preencher furos e simular pontes verticais de até 0,025 da altura normalizada. Usar um contorno compartilhado, recortado por duas fronteiras visuais comuns derivadas dos encontros centrais. A tolerância e as divisões são heurísticas de revisão. Não carregar os pontos diretamente no editor atual. Suavizar novamente os três campos separados pode reintroduzir o defeito. Nenhuma alteração no banco, no código de produção ou no motor.

**Cobertura.** Dos 55 desenhos, 41 progressivos foram trabalhados, três ocupacionais examinados separadamente e 11 Vision adiados. Os 123 polígonos propostos passaram nas verificações de validade, com fronteiras comuns, sem área de interseção e sem furos internos nas 41 uniões. Analisar em ordem:

1. Hoya — conferir variante da LifeStyle 4 e o encaixe da 4i. MySelf teve a maior diferença mediana entre as guias e o preenchimento no recorte.
2. Essilor e Kodak — priorizar Physio Extensee, XR Pro e as larguras relativas da Precise e Precise UHD. Não inventar área ausente nas ocupacionais.
3. Haytek — Go! e Light invertem a comparação de largura conforme a altura. Manter os desenhos independentes e verificar a sensibilidade a empates.
4. Gamalab e Optilab — conferir Quantum A.I., Gamavision 4K e Espace. A proposta remove o ponto repetido na fronteira da Dynamic Pro e a autointerseção da Life. Conferir o resultado com os originais.
5. OMEGALUX e PRO LIFE — preservar as equivalências confirmadas e a diferença da 4K em relação à PRO LIFE VI. Amplitude sem vínculo seguro na amostra.

**Sensibilidade.** Em 3.321 pares de avaliações com amostras isoladas, 915 variações de cobertura acima de 0,00001 ponto percentual. No B01 houve 29 trocas de principal em 81 posições. Em 26 a antiga e a nova obtiveram 100% após o ajuste. Na segunda simulação, oito distribuições de 49 pontos nos casos B01, B02, B11, B28, B29 e B46, houve seis trocas em 48 pares, todas para Haytek. Os cenários sintéticos não estimam vendas. Antes de liberar, comparar tolerâncias de empate em mapas representativos autorizados e revisar os originais de maior impacto. Não atribuir valor clínico ao desenho.

**Artefatos locais.** Em `tmp/geometrias-estudo.html` e `tmp/geometrias-estudo.zip` ficam o comparativo e o pacote de reprodução, com leitura original, rascunhos, scripts, métricas e testes. São arquivos locais ignorados pelo Git.

<a id="ajustes-piloto"></a>
### 16/12/2026 · Decisões 1A, 2A e 3A aplicadas antes do piloto

O registro abaixo atualiza as conclusões da primeira auditoria. Sem alteração do motor em uso ou das geometrias publicadas.

- **Perfil.** Na falta de orçamento, preferência de investimento e lente anterior, o desempate comercial respeita o perfil configurado. O econômico conserva a regra de economia. Dentro do grupo empatado, o equilibrado usa a mediana inferior dos preços distintos e o premium o terceiro quartil pelo índice arredondado. São parâmetros iniciais de calibração. Não alteram a nota técnica.
- **Mapa.** Na seleção convencional, ordenar por maior cobertura só nas posições de candidatas medidas em empate técnico, respeitando status, prioridades não atendidas, faixa, rigidez e economia. Preservar as posições sem medição. Exigir nome normalizado exato e único e polígonos completos e simples. Uma geometria isolada não decide a disputa. Nenhum bônus na nota ou exclusão por falta de desenho.
- **Faixa.** Sem alternativa dentro do orçamento, permitir até 115% inclusive e informar a diferença ao vendedor. Teto absoluto, modo econômico e orçamento conjunto a esclarecer permanecem protegidos. Com opção dentro do orçamento, o ganho e a reserva da opção continuam exigidos. A extensão opcional até 130% não se aplica à nova exceção.

#### Comparação repetida

Mesmos 46 atendimentos e 13 controles em quatro ordens, sem mapa na bateria original. Nenhuma violação automática nas 236 comparações. As assinaturas do motor atual e do ranking técnico coincidiram com as anteriores. Só três seleções novas mudaram, nas quatro ordens. Nenhum controle mudou em relação à rodada anterior.

| Caso | Antes dos ajustes | Depois |
|---|---|---|
| B01 · somente receita | Haytek Go! R$ 719,88 | Varilux Liberty 3.0 R$ 2.059, com Go! mantida entre as alternativas |
| B21 · desconforto anterior com 1,67 | R$ 120 | HILUX Prontas Esféricas R$ 1.189, com conferência de peso e espessura |
| B25 · iTop | Sem proposta | R$ 3.576, incluindo R$ 720 de Ultra Light a confirmar. Diferença de R$ 376 para o vendedor |

O atual indicou em 44 casos, o novo em 43. B13 continua fora da margem e B41/42 sem composição técnica. Dos 41 resultados novos com valor informado, 40 têm alternativa dentro do valor. O único acima em todas as opções é B25. O total de opções passou de 109 para 111. Entre os 40 pares com principal identificada, mediana atual de R$ 1.604,44 e nova de R$ 954,44. Trinta preços caíram, nove foram mantidos e um subiu. A nova seleção continuou estável nas quatro ordens.

#### Auditoria de desenhos em leitura

Ler somente `family_name, visual_design_type, pins` em `global_lens_geometry`, ordenar por nome e salvar o vetor JSON localmente. Na Neosmart, executar `node -r tsx/cjs tests/lens-calibration/geometry-report.cjs geometrias.json revisao.html` com saída inédita. O relatório mostra os polígonos originais em escala comum.

- 55 desenhos globais, sendo 50 progressivos e cinco ocupacionais. Entre os 55 nomes multifocais distintos da bateria, 36 têm desenho progressivo utilizável por correspondência exata normalizada. São universos diferentes. Não aproximar gerações ou nomes para ampliar cobertura.
- Dynamic Pro repete o ponto 2 no ponto 13 do corredor. Life cruza os segmentos 10–11 e 12–13 de perto. Vision Plus HD cruza 2–3 e 13–14 do corredor. Deixar neutros até revisão. A Vision segue sem intervenção.
- Digitime e Vision Office não têm zona de longe. Roadpilot e Vision Drive não têm perto. Conferir finalidade ocupacional antes de completar qualquer zona. Os seis pares com polígonos idênticos exigem confronto com as equivalências autorizadas, sem presumir erro.
- No ensaio adicional B01 com os desenhos cadastrados, 16 das 22 famílias empatadas tiveram cobertura. Uma amostra sintética central manteve a Liberty 3.0. Uma lateral em x=0,2 e y=0,5 mudou a principal para Physio Extensee. Antes do piloto, repetir com mapas reais autorizados, avaliar sensibilidade a pequenas diferenças e conferir os desenhos com documentação do fabricante. A auditoria estrutural não certifica precisão óptica.

<a id="comparacao-convencional"></a>
### 16/12/2026 · Auditoria convencional e preparação do piloto

**Histórico da primeira rodada** — ensaio local reproduzível anterior às [decisões aplicadas](#ajustes-piloto). A comparação ainda não está ligada à rota, ao atendimento ou às telas.

#### Como repetir

Na raiz da Neosmart, com as dependências instaladas, usar nomes de saída inéditos. Os arquivos contêm apenas simulações. Manter os dados de loja fora desta bateria.

```sh
npm run audit:lens -- auditoria.json
node tests/lens-calibration/audit-report.cjs auditoria.json auditoria.html
npm run test:lens-pilot
npm run test:lens-calibration
npm run test:lens-conventional
npm run typecheck
```

Cada par executa `startRecommendationConversation` e `presentConventional` em cópias independentes do mesmo recorte original. A execução alterna quem começa. A bateria fixa os catálogos, versões, perfis, restrições e preferências. O diagnóstico intermediário `replayWithLegacyRanking` aplica o ranking antigo ao recorte novo e não serve como referência do atendimento atual. O relatório usa oferta e tratamento para correspondência, centavos e posição da principal para detectar mudança. O novo também compara o ranking com identidades completas e a apresentação integral. As 13 variações são controles dos 46 casos, sem aumentar a amostra de balcão.

#### Resultados na captura congelada

Duas execuções de 59 cenários em quatro ordens reproduziram as mesmas assinaturas por cenário e ordem. Nenhuma violação das verificações automatizadas de composição, preço, restrições avaliadas, faixa orçamentária e posição do novo motor. O ensaio não comprova fabricação, aceitação de pedido, margem nem conversão.

| Medida na ordem original | Atual | Novo |
|---|---:|---:|
| Atendimentos com indicação | 44 | 42 |
| Zero / uma / duas / três opções | 2 / 9 / 2 / 33 | 4 / 5 / 7 / 30 |
| Com orçamento e resultado, ao menos uma opção dentro do valor | 34 de 42 | 40 de 40 |
| Principal ausente ou fora da posição prevista entre resultados preenchidos | 5 | 0 |
| Atendimentos que mudam ao reordenar o catálogo | 10 | 0 |
| Controles que mudam ao reordenar | 2 | 0 |
| Mediana de preço da principal nos 40 pares identificáveis | R$ 1.604,44 | R$ 899,00 |
| Mediana / p95 do cálculo em memória, segunda execução, 236 pares | 366,5 / 867 ms | 195,5 / 362 ms |

Tempos locais observacionais, com carga concorrente, sem leitura do SQLite, rede ou renderização. Medir no dispositivo antes de planejar a comparação durante uma venda. Executar ambos em sequência acrescenta latência.

- **Ordem.** No atual variaram B06, 10, 14, 27, 30, 31, 33, 39, 40 e 45 e os controles B10 e B30. B04, 05, 24, 25 e 43 tiveram problema de posição ou principal ausente. A posição é interna, sem selo ao cliente.
- **Substituições.** De 112 opções anteriores, 17 reapareceram pelo mesmo preço, 60 ficaram elegíveis fora da seleção e 32 elegíveis acima da referência, sem atribuir a troca só ao preço. Em B07 saíram três por finalidade. Queixa intermediária isolada não pede automaticamente uma ocupacional ou Drive. Em 27 dos 42 casos com resultado em ambos, nenhuma combinação coincidiu.
- **Sem resultado.** B13 exige foto, com R$ 800 e mínimo de R$ 1.399. B25 tem R$ 3.200 e iTop de R$ 2.856 mais R$ 720, total R$ 3.576. Mesmo dentro de 15% de margem, não há opção de referência dentro do valor para justificar o ganho. Manter o vendedor no controle da renegociação. B41 e B42 já não tinham composição técnica. Não relaxar requisitos.
- **Preferências.** B02, 11 e 36 admitem opção acima do valor com ganho e alternativa dentro dele. Exceções à rigidez em B17 por azul obrigatório, B26 por laboratório solicitado e B37 por ausência de rígido elegível. Os controles que mudaram as opções novas foram B02, 11 e 12 em economia e B14 sem Precise. Nos demais nove, verificar a permanência das opções sem presumir que o parâmetro foi ignorado.
- **Conferências.** Das 109 opções novas, 81 elegíveis, 24 parciais e quatro a confirmar. Rever B08/09 por adaptação, B20 por material da parafusada, B21 por peso e espessura, B22/43/44 pela grade conservadora, B23/24/31/40 por confirmação de grade e B36 por índice. Preservar alertas internos e impedir que uma pendência vire promessa de fabricação.

#### Duas decisões antes da liberação

1. **Empates.** Em 40 principais comparáveis, 30 caíram, nove mantiveram preço e B15 subiu. B01, só receita e loja equilibrada, tem 222 composições em 22 famílias na mesma primeira posição técnica, de R$ 719,88 a R$ 11.695. Venceu Go! de R$ 719,88 frente à LifeStyle 4 de R$ 5.295 anterior. O preço decide após as prioridades técnicas e comerciais empatadas. Avaliar usar o perfil da loja para desempatar dentro da faixa equivalente sem orçamento, preservando economia explícita, sem premiar preço alto como qualidade. Verificar B10, B21, B22, B24 e B46 antes e depois. Não extrapolar para faturamento real.
2. **Mapa.** Prova adicional B01 com mapa sintético único da LifeStyle 4. O atual em modo de filtro retornou LifeStyle 4 e 4i. No novo, cobertura só para correspondência inequívoca, sem alterar as opções. Revisar a correspondência 4/4i e decidir se a cobertura deve desempatar famílias comprovadamente comparáveis. Ausência de geometria não prova incompatibilidade. O mapa sintético testa comportamento do código, sem validar precisão óptica.

#### Ensaio e critérios de liberação

A função local `src/lib/server/conventional-pilot.ts` recebe uma sessão previamente verificada. A comparação exige adesão explícita por empresa, loja e dispositivo. Em SQLite em memória, verificar edições autorizadas, configuração, retirada de catálogo, troca de dispositivo, pacote incompleto, inválido ou alterado durante o cálculo e desligamento. Configuração desatualizada ou edição revogada bloqueia a entrega. Se só faltar conhecimento, conservar o atual para todo o conjunto autorizado. O diagnóstico local contém identificadores técnicos, revisão, motivos e tempos. Nunca encaminhar o objeto de retorno inteiro ao cliente ou a logs.

1. Antes de integrar, aprovar os dois pontos, repetir a bateria sem violações e revisar qualquer nova perda de resultado, divergência de preço ou mudança de laboratório rígido. Manter o pedido real sujeito às conferências. T08 continua reservado à Avançada.
2. Em bancada, validar rota publicada, sessão, sincronização e expiração offline, preços locais, reabertura, troca de atendimento durante o cálculo e revogação. Descartar respostas antigas. Isolar o cálculo comparativo do caminho da venda. Medir p50 e p95 de ponta a ponta com comparação desligada e ligada.
3. No PC, tablet e monitor físicos, testar três, duas, uma e zero opções, recálculo e comparação manual. Sem destaque de recomendação, orçamento, estrelas, rigidez ou alertas internos no monitor. Conferir com o vendedor os motivos, o preço do pedido e a estabilidade das posições.
4. Somente após aprovação, começar com uma loja e um dispositivo identificados, em comparação interna. Revisar os primeiros resultados antes de liberar a apresentação nova. Interromper diante de preço incoerente, violação obrigatória, exposição de dados, resposta de outra sessão ou perda de atendimento. Remover adesão, descartar comparações em curso e refazer pelo atual com escopo autorizado. Não apagar atendimentos nem restaurar catálogos revogados. Validar o retorno antes de expandir.

<a id="convencional-f"></a>
## Motor convencional da Torre · etapa F · 16/12/2026

Em `torre-neosmart/src/lib/server/conventional-eligibility.ts`, `presentConventional` monta a conferência do vendedor sobre a seleção comercial. `replayWithLegacyRanking` mantém também as recomendações anteriores para análise. A camada de apresentação vive em `src/lib/recommendation/conventional-presentation.ts` e os componentes em `src/components/tower/ConventionalPresentation.tsx`. A prévia usa exclusivamente a captura sintética congelada. Nenhuma ativação no fluxo de produção.

1. **Posições.** Conferir identidade, preço integral, teto e presença da alternativa protegida. Com três, manter a principal no centro e a mais cara das outras duas primeiro. Com uma ou duas, principal primeiro. Com zero, remover a apresentação e orientar o profissional.
2. **Vendedor.** Exibir motivo, alerta, valor de referência e excesso quando aplicável. Deixar a conferência detalhada e a consulta das outras opções elegíveis em segundo plano. A consulta é somente leitura. O botão de apresentar não depende de IA.
3. **Cliente.** A projeção pública contém produto, variante, material, índice, tratamento, preço em centavos e explicação local. Preservar a mesma hierarquia visual e omitir papéis, estrelas, preferências comerciais, notas, orçamento e alertas financeiros. Quando há empate entre perfis, sinalizar que o perfil ainda será definido. Mostrar a diferença somente se o vendedor escolher duas posições distintas. Retirar a comparação sem recalcular o atendimento.
4. **Sessão.** `createPresentationSession` invalida a operação anterior ao iniciar outra busca. Vincular atendimento, cliente, revisão de resultado e operação. A restauração de uma conferência serializada exige nova autorização de apresentação. A prévia exercita esse fluxo em memória. A integração com o banco local, IPC, confirmação do monitor e tablet físico permanece para a homologação. Não enviar ao monitor o objeto de conferência do vendedor.

**Validação local.** Em `torre-neosmart`, usar `npm run test:lens-conventional`. Para gerar a demonstração, executar `node -r tsx/cjs tests/lens-calibration/build-presentation-demo.cjs <arquivo-novo.html>`. O HTML reúne as duas superfícies para inspeção interna, contém informações exclusivas do vendedor e não deve ser usado no monitor de atendimento. O ensaio `tests/lens-calibration/check-presentation-demo.cjs` recebe o arquivo como argumento do Electron e verifica nove casos em janela oculta e perfil temporário.

<a id="convencional-e"></a>
## Motor convencional da Torre · etapa E · 16/12/2026

Em `torre-neosmart/src/lib/server/conventional-eligibility.ts`, `selectConventional` devolve a classificação técnica original e a seleção comercial interna. A política fica em `src/lib/recommendation/commercial-selection.ts`. Usar `commercial.targetIdentity` para reconhecer a principal e consultar a linha técnica da composição pela mesma identidade. As funções de cada item estão em `roles`. Uma composição pode acumular funções. A ordem de reserva é interna. A posição na tela fica para a etapa F.

- **Preço integral por par.** Avaliar em centavos. Com referência flexível, preservar a melhor opção dentro do valor e admitir até 15% a mais por um benefício identificado. A faixa acima de 15% até 30% exige abertura expressa e serve somente como alternativa. Na calibração, quando nenhuma oferta cabe, falta a base de comparação para justificar aumento automático. Nesse caso devolver a opção mais próxima em `nearest` ao profissional. Teto absoluto e economia impedem ultrapassagem. Orçamento conjunto com armação, valor inválido e conflito de teto pedem esclarecimento.
- **Cliente e loja.** Restringir laboratório ou marca obrigatória, respeitar recusas e diferenciar marca de laboratório. Usar até dois rígidos como conjunto. Preservar a alternativa externa com vantagem decisiva permitida. A preferência de tratamento permite manter o alvo parcial. Um requisito obrigatório passa pela elegibilidade. Entre opções comparáveis, desempatar por preferência do cliente, estrelas da edição e depois da família exata. Três estrelas são neutras e zero deixa a opção disponível. Sem valor, intenção de investimento ou modelo anterior, o perfil econômico da loja pode iniciar a busca por economia. Nenhuma vantagem por preço maior ou margem.
- **Vagas.** Reservar orçamento e diferencial externo antes das opções livres. Buscar preferência, economia, continuidade e outro laboratório quando acrescentarem uma diferença útil. Limitar a duas composições por família salvo comparação explícita. Evitar duplicar configurações do mesmo desenho e preencher vagas sem motivo. Sem elegíveis, informar a causa. Registrar motivo de saída do rígido, preço, diferença para o valor, ganho e concessão associados à comparação.
- **Integração pendente.** `commercialPolicy` aceita teto, orçamento incluindo armação, abertura excepcional, preferências e recusas, além de vínculos por edição e família. O leitor local reconhece algumas frases completas de teto. Confirmar entrada estruturada e persistência antes do piloto. A captura atual não identifica todas as marcas de distribuidores. Usar identificação explícita em `familyBrands` nos casos sem correspondência segura. Manter dados internos de preço e política comercial fora do monitor do cliente.

**Controles reproduzíveis.** Executar `npm run test:lens-conventional` e `npm run test:lens-calibration` na Torre. Em B02, Amplus de R$ 899 com alternativa até R$ 800. B12 conserva alternativas incolores e registra o menor preço com foto. B13 exige foto e fica sem proposta automática. B16 preserva a Light e reserva a Amplus. B17 transfere o alvo à Amplus por exigência de filtro. B25 registra R$ 3.576 para revisão diante de R$ 3.200. B26 restringe o laboratório solicitado. O teste comercial também varia os limites por centavo, a ordem dos rígidos, estrelas, orçamento conjunto, marca própria e a reserva simultânea de orçamento e diferencial externo.

<a id="convencional-d"></a>
## Motor convencional da Torre · etapa D · 16/12/2026

Em `torre-neosmart/src/lib/server/conventional-eligibility.ts`, usar `classifyConventional` para obter a preparação A a C e a lista `technical.candidates`. Cada linha referencia a composição completa e conserva as avaliações das variantes alternativas. `replayWithLegacyRanking` também devolve a apresentação do motor anterior para comparação interna. O fluxo da loja continua inalterado.

**Como interpretar a ordem.** Em `src/lib/recommendation/technical-ranking.ts`, a política de índice em grau alto separa as exclusões em `technical.exclusions`. A primeira distinção entre as candidatas é a necessidade de confirmação por alcance, variante, altura insuficiente, grade conservadora ou ausência do conhecimento. Dentro de cada grupo, a nota considera somente as evidências aplicáveis. Pendências de montagem e coleta continuam visíveis. Não creditar benefício condicionado à personalização antes da confirmação.

| Evidência | Referência interna de calibração |
|---|---|
| Prioridade explícita com diferencial documentado | 5 por efeito distinto |
| Rotina com benefício pertinente na variante | 2 por dimensão |
| Contexto de telas para filtro azul, material identificado para resistência ou índice na faixa da receita e armação | 1 por efeito. Usar faixas adjacentes perto da transição, com tolerância experimental de 0,55 na escala interna de índice |
| Total de rotina e contexto | Até 4. Registrar as demais evidências mesmo quando o limite já tiver sido alcançado |
| Continuidade, nível comercial, preço, estrelas, rigidez e D9 | Nenhum ponto |

Os valores servem à comparação interna e ainda precisam de calibração no balcão. Após a nota, considerar preservação de tarefas, pedidos atendidos, AR completo, continuidade e revisão de repetição, condições de individualização e menor alcance suficiente. As posições técnicas iguais compartilham `rank`. A identidade completa ordena o empate de forma reproduzível. `tiedVariants` indica quando a primeira variante não tem vantagem sobre as demais. A etapa E deve preservar essa distinção, inclusive quando o cliente traz apenas a receita.

**Justificativas.** Consultar `reasons` para origem, benefício, pontos efetivos e texto local, `unresolved` para prioridades sem vantagem demonstrada, `missingPreferences` para desejos não confirmados e `checks` para conferências. Uma característica documentada para a tarefa não comprova evolução sobre o par anterior. A referência direta entre desenhos permanece separada do vínculo comercial. Mesmo com mapa disponível, a cobertura só é registrada quando a geometria da família é inequívoca. A etapa D não dá pontos pelo mapa. A auditoria da geometria e a decisão sobre sua influência continuam pendentes.

**Verificação.** Na Torre, executar `npm run test:lens-conventional` e `npm run test:lens-calibration`. Os controles em `tests/lens-calibration/ranking.test.cjs` incluem Smart para balanço, Top para contraste, empates da LifeStyle 4, telas, personalização, continuidade, índice, tratamentos e mapa. A bateria compara composição, posição técnica e desempate nas quatro ordens de leitura dos 46 casos e das 13 variações. A tela e as três posições comerciais ainda usam a política anterior.

<a id="convencional-c"></a>
## Motor convencional da Torre · etapa C · 16/12/2026

Em `torre-neosmart/src/lib/recommendation/optical-activation.ts`, a ativação separa cobertura obrigatória, ganho solicitado, preservação e contexto de rotina. A lista de dimensões ativas contém cada efeito uma vez. Os sinais conservam a tarefa e a origem. O perfil não guarda o texto livre. D9 permanece descritiva. Ainda não há pontos por dimensão.

- **Entrada atual.** Usar os sinais do formulário e do atendimento normalizado. A receita sozinha mantém cobertura geral em progressivas. Computador a partir de 3 h ativa D2. Leitura e celular a partir de 2 h cada podem ativar D3 uma única vez. Direção a partir de 2 h ativa D1. Duração, preço, idade, primeira multifocal, dificuldade genérica e preferências de tratamento não provam problemas de estabilidade, lateral, transição, postura ou contraste.
- **Origem.** Para comparar a partir de um formulário, `conventionalInputFromForm` aceita a lista de atividades editadas. Um zero manual substitui o atalho daquela atividade. Em atendimentos já normalizados, usar as tags disponíveis sem reconstruir horas. O contrato atual não persiste a procedência de cada edição. A integração da interface continua futura.
- **Relatos.** Regras locais reconhecem uma lista limitada de frases completas. Por exemplo, “vejo bem o monitor, mas preciso levantar o queixo” preserva D2, ativa D7 e pede conferir montagem. A leitura de observações é conservadora, sem serviço de IA novo. Sinais estruturados adicionais, satisfação anterior, variante confirmada e alcance podem ser fornecidos em `opticalContext` na comparação interna. Não há perguntas novas no tablet.
- **Finalidade.** Pedir escritório separa o histórico de direção das necessidades deste par. Exigir longe no mesmo par conserva cobertura geral e pede revisão. Para 1,8 m, a variante de 1,5 m sai. Uma Haytek Office com 2 m e 4 m mantém ambas com 2 m primeiro. Uma oferta sem alcance documentado exige conferência.
- **Variante.** Em `src/lib/server/conventional-eligibility.ts`, cada composição recebe evidências aplicáveis à variante, exigência de individualização, índice, material e recursos. O perfil registra contexto de armação, resistência e presença de dados de mapa. Disponibilidade do mapa não comprova geometria compatível. Manter a validação de geometria separada. A ausência de diferencial documentado continua neutra.
- **Continuidade.** Resolver referência por edição e família disponíveis. A comparação é de desenho, sem inferir tratamento, variante ou satisfação pelo nome. A ligação direta PRO LIFE VI e OMEGALUX 4K funciona nas duas direções. A referência comercial LifeStyle 4 não herda essa continuidade. Mesmo desenho satisfatório pede preservação, repetição após insatisfação pede revisão. Sem uso comparável ou referência segura, a comparação fica em aberto. Recuperar edições históricas fora do conjunto local ainda depende de integração.

Executar `npm run test:lens-conventional` e `npm run test:lens-calibration` na Torre. Os dez testes de `tests/lens-calibration/activation.test.cjs` incluem os gatilhos de rotina, contexto, queixa, altura e postura, alcance, evidência por variante, relações diretas e troca de finalidade. T07 agora usa o comparador interno. T08 continua reservado à Avançada. A apresentação de comparação ainda usa o ranking anterior. Na etapa D, separar evidência pertinente de ganho comprovado sobre o par anterior e impedir a soma repetida de sinônimos ou de níveis comerciais.

<a id="convencional-ab"></a>
## Motor convencional da Torre · etapas A e B · 16/12/2026

Em `torre-neosmart/src/lib/server/conventional-eligibility.ts`, chamar `prepareConventional` com o catálogo local, as edições selecionadas, o atendimento e o leitor do conhecimento instalado. A função retorna entrada normalizada, catálogo temporário para classificação, composições em centavos, variantes possíveis, conferências e motivos de exclusão. `replayWithLegacyRanking` usa a classificação e a apresentação anteriores sobre esse recorte. Uso interno, sem mudança de tela, IPC, banco ou pedido. O caminho de produção permanece no motor anterior.

1. Manter a idade ausente, distinguir plano de grau ausente, normalizar sinônimos e respeitar recusas. Avaliar a grade publicada de cada olho utilizável, incluindo as faixas segmentadas da Haytek. A faixa conservadora continua identificada quando falta grade multifocal. Filtrar variantes por ADD sem inventar um perfil. Uma queixa intermediária sozinha não autoriza retirar o longe.
2. Separar disponibilidade de equipamento, credenciamento e medidas pendentes. A altura é uma conferência ligada à armação escolhida. Abaixo do mínimo, apontar o olho e revisar Short sem presumir que existe. Descartar medidas de outra armação. Sem leitor, sinalizar falta de conhecimento e impedir cálculo incompleto de iTop em alta miopia. Não homologar restrições específicas de desenho sem revisão válida.
3. Respeitar vínculos de edição e tratamento. O preço final substitui a base. O adicional soma uma vez. Rejeitar composições ausentes, preços inválidos ou conflitantes e adicionais avulsos. A iTop Digital usa Ultra Light do mesmo catálogo, família, índice e tipo abaixo de −14,00 no meridiano negativo. Confirmar par assimétrico e restringir eventual dispensa à oferta do atendimento. A interface ainda não coleta essa autorização.
4. OMEGALUX e PRO LIFE sob demanda. FOTO genérico não comprova marca. AR Blue exige confirmação quando o filtro é obrigatório ou recusado. Distinguir No-Risk simples de BlueControl e Gamavision 4K de Vision.

Executar `npm run test:lens-conventional` na Torre. O leitor local valida as sete revisões congeladas antes dos recortes. Comparar o conjunto de composições em quatro ordenações para os 46 atendimentos e as 13 variações, total de 236 preparações. Conferir a saída do ranking anterior na ordem original dos 46 casos. A estabilidade testada nas quatro ordens é a das composições. A estabilidade das posições será avaliada nas etapas posteriores. Preservar a referência de `npm run test:lens-calibration`.

Resultado sobre a captura de 16/12. B41 e B42 continuam sem solução compatível. Na ordem original, quatro casos mudaram de oferta, preço ou posição em relação a `baseline.json`.

| Caso | Resultado e revisão |
|---|---|
| B06 | A Haytek Office permanece elegível e central. Entram Interview e Kodak Softwear. Conferir alcance na etapa C |
| B07 | As três opções anteriores saíram por finalidade. A queixa intermediária sem pedido de escritório passa a receber multifocais de uso geral |
| B20 | As três opções anteriores continuam elegíveis e com os mesmos preços. O ranking anterior troca a primeira. Rever a influência do conjunto de candidatas e o material da parafusada na calibração |
| B25 | Mesma iTop com Trio Easy Clean. R$ 2.856 mais R$ 720 por par, total de R$ 3.576. A diferença de R$ 376 sobre o orçamento ainda precisa de tratamento comercial |

B31 preserva os identificadores e informa No-Risk embutido sem atribuir BlueControl. T07 foi atendido na etapa C e T08 depende da ordenação avançada. Antes do piloto, integrar o leitor local e as condições reais de pedido ao fluxo do dispositivo, validar a comparação completa, os tempos e as telas físicas.

<a id="bateria-torre"></a>
## Bateria reproduzível da Neosmart · 16/12/2026

Executar **`npm run test:lens-calibration`** no repositório `torre-neosmart` com as dependências instaladas. Execução de referência em Node 22.24.0 e tsx 4.23.1, sobre a árvore local de desenvolvimento da Torre, que incluía mudanças ainda sem commit. Os testes são locais, sem abrir Electron, sem credenciais, rede, IA, dispositivo ou banco operacional. Nenhuma mudança no algoritmo faz parte desta etapa.

| Identificação | O que é verificado |
|---|---|
| B01 a B46 | Formulário de política 2 e motor real. Oferta, tratamento, preço em centavos, papel e ordem. Repetir na ordem da captura, em ordem inversa e sem rigidez com estrelas neutras. Registrar quantidade e resumo da lista de candidatas antes da seleção por diversidade |
| C02, C05, C06, C07, C08, C10 a C14, C22, C24 e C30 | Treze intervenções. Antes e depois em ordem da captura, inversa, ID crescente e ID decrescente. Confirmar que o controle preserva a receita, as exigências e o orçamento |
| T01 a T16 | [Critérios técnicos](#cenarios) com verificações de formulário, contrato, catálogo e comportamento já observável. Os cenários pendentes aparecem como TODO. O sucesso de uma verificação parcial não comprova a homologação de todas as regras de produto |

O bloco B/C faz **242 chamadas** de atendimento (46 × 3 + 13 × 4 × 2) e 46 consultas de candidatas. Os controles reaproveitam os resultados da execução do bloco e não disparam outro conjunto duplicado. As sondagens T são adicionais. Para executar só um caso, por exemplo B06, usar `node --require tsx/cjs --test --test-name-pattern=B06 tests/lens-calibration/counter.test.cjs`. Para os técnicos, usar `node --require tsx/cjs --test tests/lens-calibration/technical.test.cjs`.

### Como interpretar as referências

Na pasta `tests/lens-calibration`, `reference.json` conserva as descrições e saídas da rodada histórica. `catalog.json.gz` contém os seis conjuntos operacionais da captura de catálogos globais e os sete pacotes ópticos. Os custos foram removidos e o SHA-256 do conteúdo descompactado é conferido na abertura. `capture.cjs` prepara os arquivos a partir do MB Optical, somente para uma nova captura deliberada. Nunca usar dados de clientes. O ensaio normal independe do checkout do MB Optical.

Os formulários originais completos e a ordenação da consulta histórica não estavam disponíveis. `cases.cjs` reconstrói os perfis e recortes descritos. Usa a Hoya sem PRO LIFE no grupo padrão, nenhuma Track ou XR Pro na Essilor, e a edição Hoya com PRO LIFE no B23. Não mistura as duas Hoya. B08 e B09 mantêm Top anterior e o segundo informa duas trocas. A entrada atual pode descartar campos ocultos. B23 compara 1,53 No Risk na VI, 1,56 Easy Clean na 4K e 1,50 No-Risk BlueControl na LifeStyle. B24 usa somente Gamalab, sem rigidez adicional, interpretação compatível com a saída histórica sem papel de alvo. B25 restringe a iTop. B33 preserva eixo desconhecido. B46 mantém rigidez Haytek e quatro estrelas. Esses recortes são hipóteses de reconstrução quando o registro não era explícito.

`baseline.json` congela uma nova observação, separada das decisões desejadas. A comparação histórica usa família, valor, ordem e presença de (P), pois o registro de 2026 não conservava todos os identificadores. **40 de 46** resultados coincidiram na ordem da nova captura. B06, B10, B30, B31 e B39 coincidiram ao inverter as ofertas. B45 conservou a principal de R$ 1.269 mas não reproduziu o trio antigo nas quatro ordenações ensaiadas. Foram 33 trios, duas duplas, nove opções únicas e duas listas vazias. Nove resultados mudaram com inversão e 34 com neutralização comercial. Em C06, retirar a referência anterior e as famílias de direção manteve Office nas quatro ordenações.

### Critérios para evoluir o motor

O teste de repetição identifica mudanças, inclusive correções desejáveis. Revisar cada divergência contra o critério de produto antes de substituir uma referência. Conservar o histórico original. `replay.cjs --capture` cria a referência somente se o arquivo de destino não existir. A comparação neutra continua sendo convencional.

T03 evidencia a entrada de Drive no atendimento de escritório. T11 expõe a pronta entrega das marcas próprias. T12 compara R$ 2.856 e R$ 3.576, incluindo o risco de vender Ultra Light avulso. T13 detecta a identificação de Gamavision 4K como Vision. T05 a T08 contêm verificações dos dados disponíveis e aguardam as funções de pedido, medidas, continuidade e ranking avançado. O futuro adaptador de teste em `LENS_CALIBRATION_ADAPTER` deve expor uma função assíncrona recebendo o número do cenário e a entrada, com as respostas indicadas em `technical.test.cjs`. Não usar um retorno fixo para satisfazer os exemplos. Antes de encerrar a etapa correspondente, substituir cada pendência por uma asserção sobre o comportamento real.

<a id="plano"></a>
## Plano de implementação · 16/12/2026

**Estado** — proposta técnica de 16/12, originalmente sem implementação. O [registro do piloto](#piloto-optico) distingue o que já foi implementado das etapas futuras.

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

Seguir os marcos do [plano proposto](#plano). Registrar aqui o resultado de cada marco, alterações de direção e pendências reais.

<a id="piloto-optico"></a>
### 16/12/2026 · Contrato piloto implementado no MB Optical

A pedido do usuário, começamos pela estrutura compartilhada. O módulo `src/lib/optical-knowledge` separa as descrições dos vínculos por edição. O escopo `pilot` restringe o estudo às famílias abaixo. Oferta fora da amostra devolve conhecimento ausente. Isso não determina inelegibilidade.

| Edição conferida em leitura | Famílias | Ofertas | Composições |
|---|---|---:|---:|
| HOYA Novembro 2026 | LifeStyle 4, 4i e WorkSmart Room | 171 | 171 |
| Essilor Setembro 2026 | Varilux XR Design, incluindo quatro Lite | 70 | 70 |
| Haytek PVO Novembro 2026 MKP 6 | Easy e Light | 40 | 200 |
| Total | 6 | 281 | 441 |

**Validação local.** O leitor portátil e o módulo de origem devolveram descrições iguais nas 441 composições com o filtro real `restrictCatalogVersions` da Neosmart, tanto no recorte da carga múltipla quanto na carga individual. A carga individual omite a edição dos tratamentos. O leitor aceita essa lacuna somente com uma origem única, vínculo exato e resumo técnico compatível. A descrição compartilhada não contém preços nem dados de clientes.

- A LifeStyle mantém três alternativas sem atribuir um perfil à oferta. A 4i condiciona o benefício à montagem individual. Em Room, +1,00 nos dois olhos deixa apenas 400.
- As quatro colorações Lite usam IDs específicos. Verniz HC isolado permanece sem AR.
- A grade exportada da Easy 1,61 já representa o limite de soma por faixas. Com apoio +1,00, a faixa de −8,00 admite cilindro plano e rejeita −0,25. Passaram também −7,75 com −0,25 e +5,00 com −3,00. Não aplicar uma segunda regra. Light 1,56 com AR Azul manteve preço final de R$ 1.019,88 no catálogo operacional e não recebeu filtro azul pela cor residual.

**Reprodução no MB Optical**

1. `node --require tsx/cjs --test tests/optical-knowledge.test.cjs` executa os testes sintéticos sem credenciais.
2. `node --env-file=.env.local --require tsx/cjs scripts/optical-pilot.ts` consulta somente os três catálogos globais. Para execução offline, omitir a opção de ambiente e passar o caminho do JSON retornado por `loadRecommendationCatalogMulti` como último argumento. O gerador grava esquema, manifesto, pacotes e leitor local em `tmp/optical-pilot`. O leitor requer Node e Zod 4 e deve acompanhar o aplicativo. Nunca executar código recebido por sincronização.
3. `node --require tsx/cjs scripts/verify-optical-pilot.cjs ../torre-neosmart tmp/optical-sample-dec16.json tmp` reproduz a comparação com os recortes locais desta rodada. O último diretório é opcional e contém as consultas individuais `optical-single-<fabricante>.json`. As capturas temporárias não são distribuídas.

**Limites.** A revisão é identificada por SHA-256 do JSON canônico com chaves ordenadas. Uma divergência técnica exige revisar o vínculo antes de atualizar o resumo em `pilot.ts`. Preços ficam fora desse resumo. O manifesto ainda é local e precisará de origem autenticada. A evidência inicial é uma síntese por desenho. Faltam a edição por atributo, a cobertura das demais famílias, a persistência na Torre e a validação física. Não houve alteração do banco, do payload v1, do ranking ou das telas.

<a id="distribuicao-optica"></a>
### 16/12/2026 · Distribuição autenticada e leitura offline

**Implementado nos dois repositórios.** A rota complementar `GET /api/tower/device/optical-knowledge` autentica o dispositivo e verifica se as edições solicitadas ainda estão publicadas. A sessão identifica empresa, loja e dispositivo. A seleção explícita segue a configuração v1. A rota omite o conteúdo das revisões conhecidas. Na primeira implementação, a origem era o código. A etapa seguinte substituiu essa origem pela consulta ao Supabase.

Na Neosmart, `electron/main.cjs` chama `optical-knowledge.cjs` na instalação ou atualização do catálogo operacional. A descoberta não solicita pacotes. O leitor `electron/optical-reader.cjs` acompanha o aplicativo. Para alterá-lo, regenerar `reader.cjs` com o gerador do MB Optical, atualizar a cópia identificada na Neosmart e repetir o ensaio entre os dois projetos. Os downloads contêm somente dados.

A tabela local `tower_local_optical_knowledge` usa a proteção já configurada para o SQLite. A gravação ocorre na mesma transação do snapshot. A leitura interna por `getOpticalKnowledge(scope)` confere a seleção efetiva e os resumos técnicos antes de permitir `describe(edition, offer, treatment)`. Não há envio da base ao tablet. O chamador deve obter o escopo da sessão autorizada. Em falha temporária, só reaproveitar uma cópia compatível. A remoção confirmada de edição impede seu uso. A ausência de conteúdo válido mantém a operação v1.

**Ensaio local.** No MB Optical, executar `node --require tsx/cjs --test tests/optical-*.test.cjs` e `node --require tsx/cjs scripts/verify-optical-distribution.cjs ../torre-neosmart tmp/optical-sample-dec16.json`. O ensaio usa a rota real com serviço Supabase simulado, credencial fictícia, catálogo capturado e SQLite descartável. Foram três pacotes na primeira consulta, zero na segunda e 441 composições iguais após reabrir o banco. Na Neosmart, `node --test tests/optical-knowledge.test.mjs tests/tower-local-database.test.mjs` cobre também proteção simulada, isolamento, corrupção, interrupção de transação e remoção. Não houve conexão à TFT nem publicação. Faltam homologação em rede, proteção nativa do Windows e validação no EXE instalado.

<a id="supabase-optico"></a>
### 16/12/2026 · Conhecimento óptico no Supabase e distribuição

**Estado confirmado.** A migração `20261216180000_optical_knowledge.sql` foi aplicada e registrada no Supabase. A carga inicial gravou dez publicações. Sete atendem ao leitor ampliado, com 170 vínculos de família entre edições, incluindo a sobreposição Hoya. Três preservam o piloto anterior, com seis vínculos. Há 151 revisões de desenho considerando os dois formatos. Esse número inclui diferenças de evidência e de formato. Não equivale à quantidade de produtos distintos.

| Estrutura privada em `optical_knowledge` | Função |
|---|---|
| `design_revisions` | Conteúdo do desenho, variantes e fontes, reutilizado quando o SHA-256 do conteúdo é igual |
| `publications` | Histórico por edição e leitor, motivo, data, usuário de banco, referências técnicas e tratamentos |
| `publication_designs` | Revisões exatas dos desenhos de cada publicação e sua ordem |
| `family_links` | Família comercial, desenho, variantes e exceções por oferta |

O servidor autentica a Torre e chama `read_tower_optical_packages` com as edições solicitadas, o leitor e os hashes conhecidos. A função verifica o estado publicado do catálogo e escolhe a última revisão do formato solicitado. Somente o serviço do servidor tem permissão de execução entre os papéis da aplicação. A rota valida o formato, a edição e o resumo antes de entregar os dados. Sem credenciais no pacote. Se a consulta falhar, o servidor não retorna a antiga carga em código. A Torre segue a política local de compatibilidade e autorização.

**Manutenção editorial.** A ferramenta atual é administrativa por linha de comando. Não há tela de edição. Usar `node --env-file=.env.local --require tsx/cjs scripts/optical-publication.cjs` com as opções abaixo, em ambiente autorizado.

1. Para corrigir uma descrição, exportar a revisão em uso com `--export <id-da-edição> --output tmp/revisao.json`. O leitor padrão é 2. Guardar o hash retornado. Revisar evidência, data e condições do desenho. Manter os identificadores comerciais e o resumo técnico se o catálogo estiver inalterado.
2. Ensaiar com `--file tmp/revisao.json --expected <hash-anterior> --reason "Motivo da revisão"`. A ferramenta confere os vínculos no catálogo, testa a leitura e reverte a transação. Para publicar, repetir com `--apply`. Uma revisão concorrente divergente impede sobrescrita. Para voltar ao conteúdo anterior, republicar a cópia conferida como nova revisão, preservando o histórico.
3. Uma revisão fixa seus desenhos. Se o mesmo ajuste for válido em outras edições, revisar e publicar cada uma explicitamente. Um reajuste de preço cria outra edição comercial. Reutilizar os desenhos realmente mantidos, conferir os novos IDs, variantes, grades e tratamentos e recalcular `technicalHash` com o catálogo de destino. Para a primeira publicação da edição, omitir `--expected`. O lojista continua escolhendo quando instalar essa tabela.
4. `--bootstrap` destina-se à instalação inicial. A repetição não cria duplicatas e não restaura o conteúdo de código sobre revisões posteriores. A publicação administrativa de dados compatíveis independe de novo build após a entrega da rota. Alterações no formato ou nas regras do motor exigem compatibilização de software.

**Validação.** O teste descartável PostgreSQL em `tests/optical-supabase.test.cjs` usa PGlite do ambiente de testes (`npm run test:wallet:setup`). Exercita histórico, permissões, atualização concorrente, vínculo incorreto e arquivamento. Na integração com dados reais, acrescentar `--env-file=.env.local` ao Node e `--read-db` ao fim do comando de integração de cada leitor. A função real no Supabase forneceu sete pacotes e depois zero para o leitor ampliado, com 7.435 leituras conferidas offline. O piloto recebeu três e depois zero, com 441 leituras. A autenticação de dispositivo foi simulada e o SQLite era descartável. Uma revisão Hoya foi ensaiada com rollback e o hash original foi reconferido. A migração e a carga no banco não publicam o aplicativo nem atualizam os dispositivos instalados.

**Frase para retomar em outra conversa** — “Retome o Conhecimento Óptico pelo documento central e continue da próxima ação registrada. Preserve as decisões aprovadas e diferencie as propostas ainda abertas.”
