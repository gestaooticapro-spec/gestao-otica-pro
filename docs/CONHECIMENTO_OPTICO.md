# Conhecimento Óptico · MB Optical e Neosmart

**Retomada em 15/12/2026 · Passo 4, famílias e desenhos · Pesquisa em andamento**

O atendimento precisa funcionar mesmo quando o vendedor só tem a receita. Quando o cliente traz uma dificuldade, o sistema deve aproveitar o que ele contou e explicar qual característica da lente pode ajudar.

**Próxima ação** — validar as [decisões Essilor e Kodak](#essilor) sobre equipamentos e desempate de desenhos. Próxima pesquisa: Haytek. Diretrizes da Hoya, das medições e do [fluxo PC → Torre](#fluxo-avancado) registradas. Consolidar e aprovar a matriz antes de mudar o motor.

[Decisões](#decisoes) · [Entrevista](#entrevista) · [MB Optical](#catalogo) · [Arquitetura](#arquitetura) · [Hoya](#hoya) · [Decisões Hoya e medidas](#pendencias) · [Validação e sequência](#sequencia)

Este é o registro central do projeto nos dois repositórios. Ao concluir uma etapa, atualizar a retomada, registrar a decisão com data e motivo, conservar a decisão substituída como histórico e acrescentar um exemplo verificável. Diferenciar sempre pesquisa, aprovação, implementação e validação. O histórico do Git permite recuperar versões anteriores.

<a id="decisoes"></a>
## Decisões de produto aprovadas

Em 15/12/2026 foram aprovadas as escolhas 1B, 2B, 3A, 4B, 5A, 6B, 7C e 8A sobre a **Indicação Avançada**. São diretrizes para desenvolvimento futuro.

| Aspecto | Convencional | Indicação Avançada |
|---|---|---|
| Entrada | Atendimento curto, perguntas opcionais | Entrevista exclusiva no painel web da Neosmart no PC. Retomada manual no tablet e indicação na Torre |
| Universo | Tabelas instaladas e ativas da loja | Mesma restrição, inclusive para alternativas |
| Classificação | Perfil da loja, preferências comerciais e orçamento participam | Ignorar pesos comerciais, preferência de marca ou laboratório, incentivo de margem e evolução automática |
| Orçamento | Seguir a política de flexibilidade da Torre | Mostrar primeiro a solução técnica e, separadamente, uma alternativa dentro do orçamento quando existir |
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
- Na Torre, normalizar internamente o vocabulário e preservar o contrato atual. Planejar uma cópia local versionada para uso offline. Ainda não foi escolhida a forma de distribuição entre os projetos. Manter o motor local antigo do MB Optical fora desta etapa.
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
| 5 | Priorizar nova medição rápida. O atendimento não deve depender da busca de compras ou medidas antigas. Em aberto apenas o uso automático de medidas já conferidas na mesma sessão e armação na convencional |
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

**Proposta** — configurar uma vez por loja os processos de que dispõe, inclusive acesso externo confirmado pelo laboratório. Distinguir acesso ao processo de medição já realizada para aquele cliente. Sem acesso confirmado, priorizar soluções encomendáveis e identificar condicionais fora da lista principal. Com acesso, informar ao funcionário o que ainda medir. Evitar prometer personalização opcional sem os dados. Verificar também o significado operacional do selo Varilux Especialista antes de criar qualquer bloqueio por selo.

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

**Decisões pendentes** — disponibilidade de Visioffice e EyeRuler nas lojas alvo e política quando desconhecida. Desempate entre gerações com mesmo preço. Confirmar se o selo de especialista restringe a encomenda no canal usado pelos lojistas.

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

1. **A seguir** — Haytek, Gamalab e Optilab, depois marcas próprias com equivalência confirmada. Vision permanece em espera até nova orientação. Usar documentação brasileira, fontes do fabricante, oferta real e simulações controladas.
2. Resolver as pendências por fabricante, consolidar a matriz e submetê-la à aprovação. Definir como compartilhar dados e preservar o acesso offline.
3. Implementar e validar a indicação convencional da Torre primeiro. Depois desenvolver a Avançada com coleta no PC e indicação na Torre. Acompanhamento posterior apenas no PC.
4. A posição da entrega do catálogo inteligente do MB Optical nesse cronograma continua aberta. A primeira experiência proposta é enriquecer os detalhes de uma oferta sem aumentar a carga inicial.

**Frase para retomar em outra conversa** — “Retome o Conhecimento Óptico pelo documento central e continue da próxima ação registrada. Preserve as decisões aprovadas e diferencie as propostas ainda abertas.”
