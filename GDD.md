# Game Design Document — Simulador de Nações

> **Nome provisório:** Simulador de Nações  
> **Versão do documento:** 0.1.0  
> **Data:** 08/12/2026  
> **Estado:** baseline de design para iniciar o repositório; implementação e balanceamento ainda não validados.  
> **Plataforma:** navegador desktop, execução local, single-player.  
> **Finalidade:** projeto pessoal de férias, diversão e experimentação.

---

## Sumário

1. [Visão e princípios](#1-visão-e-princípios)
2. [Escopo e versões](#2-escopo-e-versões)
3. [Experiência do jogador](#3-experiência-do-jogador)
4. [Sistema 01 — Geração do mundo](#4-sistema-01--geração-do-mundo)
5. [Sistema 02 — Território e recursos](#5-sistema-02--território-e-recursos)
6. [Sistema 03 — Personagens e ideologias](#6-sistema-03--personagens-e-ideologias)
7. [Sistema 04 — Partidos, instituições e regimes](#7-sistema-04--partidos-instituições-e-regimes)
8. [Sistema 05 — Eleições, cargos e poder](#8-sistema-05--eleições-cargos-e-poder)
9. [Sistema 06 — Economia e população](#9-sistema-06--economia-e-população)
10. [Sistema 07 — Infraestrutura, comércio e tecnologia](#10-sistema-07--infraestrutura-comércio-e-tecnologia)
11. [Sistema 08 — Poder militar e diplomacia](#11-sistema-08--poder-militar-e-diplomacia)
12. [Sistema 09 — Inteligência artificial algorítmica](#12-sistema-09--inteligência-artificial-algorítmica)
13. [Sistema 10 — Eventos e integração](#13-sistema-10--eventos-e-integração)
14. [Interface e tempo](#14-interface-e-tempo)
15. [Diretrizes técnicas](#15-diretrizes-técnicas)
16. [Balanceamento e critérios de validação](#16-balanceamento-e-critérios-de-validação)
17. [Backlog de longo prazo](#17-backlog-de-longo-prazo)
18. [Decisões pendentes e controle de mudanças](#18-decisões-pendentes-e-controle-de-mudanças)

---

## 1. Visão e princípios

### 1.1. Conceito

Um jogo sandbox de estratégia política e simulação nacional contemporânea, ambientado em um mundo fictício gerado proceduralmente. O jogador lidera um partido político, disputa eleições, conquista cargos nacionais, administra o país quando possui autoridade e observa as consequências de suas decisões em um mundo povoado por governantes autônomos.

O jogador não é a nação: representa sua liderança política. Perder o governo não encerra a partida. É possível permanecer na oposição, negociar participação em governos e retornar ao poder.

Não há uma condição universal de vitória. O jogador define seu próprio legado: prosperidade econômica, qualidade de vida, estabilidade institucional, desenvolvimento científico, influência internacional ou outra combinação de objetivos.

### 1.2. Pilares

1. **Política em primeiro lugar.** Disputar o poder e decidir como exercê-lo é o diferencial central.
2. **Mundo vivo.** Países e NPCs possuem interesses próprios e não existem apenas para reagir ao jogador.
3. **Liberdade de governo.** Nenhuma ideologia é escolhida como classe do jogador. Suas decisões definem seu legado.
4. **Complexidade emergente.** Poucas regras compreensíveis devem gerar situações variadas quando combinadas.
5. **Diversão acima de realismo.** A simulação é um modelo de jogo, não uma reprodução científica de economias ou sistemas políticos reais.
6. **Sem microgerenciamento obrigatório.** Rotinas administrativas são automáticas; decisões estratégicas permanecem relevantes.
7. **Desenvolvimento incremental.** Cada entrega deve ser executável, testável e, quando houver um ciclo completo, jogável.
8. **Independência operacional.** Sem backend, multiplayer, APIs externas, IA generativa ou custos recorrentes obrigatórios.

### 1.3. Limites deliberados

- Sem simulação da vida pessoal, família, patrimônio particular ou carreira profissional do personagem.
- Sem cargos municipais ou estaduais.
- Sem gerenciamento individual de cidadãos, empresas, cidades, fazendas, minas ou veículos.
- Sem movimentação de unidades militares, guerras ou alterações de fronteiras no MVP.
- Sem obrigação de deploy, servidores, monetização ou suporte a dispositivos móveis.

## 2. Escopo e versões

O projeto completo não deve ser confundido com sua primeira versão. Este documento distingue três níveis de entrega.

| Nível | Objetivo |
| --- | --- |
| Protótipo jogável (P) | Validar o ciclo eleição → governo → fim do mandato → nova eleição, em um mundo simples. |
| MVP (M) | Transformar esse ciclo em uma experiência política sustentável, com economia, comércio, delegação e oposição. |
| Futuro (F) | Expandir a profundidade geopolítica e os demais sistemas após validar o núcleo. |

As funcionalidades do protótipo permanecem no MVP. Os marcos abaixo são propostas de ordem de implementação, não prazos ou garantias de entrega.

### 2.1. Sequência recomendada

| Marco | Entrega | Critério de saída |
| --- | --- | --- |
| P1 — Mundo | Seed, mapa hexagonal, países, províncias, seleção, relógio e salvamento básico. | Gerar, explorar, salvar e carregar um mundo reproduzível. |
| P2 — Simulação | Recursos, população, finanças públicas, políticas básicas e governantes autônomos. | Avançar vários anos sem intervenção, com indicadores válidos e mudanças compreensíveis. |
| P3 — Ciclo político | Partidos, eleição de oito semanas, debates, pesquisas, mandato e nova eleição. | Jogar uma eleição, governar e disputar novamente o poder. Uma derrota permite avançar até outra disputa. |
| M1 — Profundidade política | Parlamentos, três modelos de governo, coalizões, ministérios, delegação, oposição ativa e promessas. | Vencer ou perder sem interromper a partida; exercer apenas a autoridade do cargo; observar consequências das escolhas. |
| M2 — Desenvolvimento nacional | Rotas comerciais, reservas de recursos, infraestrutura, tecnologia e poder militar abstrato. | Desenvolver países por estratégias distintas, com custos e limitações coerentes. |
| M3 — Mundo consolidado | Eventos, notícias, relatório ideológico, IA refinada, interface, testes e balanceamento. | Completar vários mandatos e partidas distintas, sem bloqueios críticos ou inconsistências de estado. |
| F — Expansões | Diplomacia avançada, regimes adicionais, territórios negociáveis, guerras e demais itens do backlog. | Cada expansão possui sua própria especificação e validação. |

### 2.2. Matriz de escopo

| Sistema | Protótipo jogável | MVP completo | Futuro |
| --- | --- | --- | --- |
| Mundo | Um tamanho, seed, 8 países, 5 terrenos | Geração refinada e interface territorial | Mapas adicionais e história inicial |
| Território | Províncias passivas, fronteiras fixas, dois recursos | Reservas agregadas e consumo integrado | Simulação regional e fronteiras dinâmicas |
| Personagens | Líderes e perfis básicos dos NPCs | Ideologias completas, ministros, relações e legado | Evolução ideológica e memória complexa |
| Política | Partidos e regra eleitoral inicial | Parlamento, coalizões, constituição simplificada | Regimes adicionais, corrupção e rupturas |
| Eleições | Campanha especial, pesquisas e debates | Promessas, penalidades, oposição e cargos | Campanhas delegadas e outras variações |
| Economia | Tributação, orçamento, PIB, emprego e população | Dívida, políticas, indicadores sociais e integração | Moedas, impostos detalhados e migração |
| Infraestrutura/comércio/tecnologia | Estruturas básicas necessárias ao motor | Rotas, índice de infraestrutura e pesquisa | Mercado dinâmico e projetos especializados |
| Defesa/diplomacia | Sem guerra; dados básicos de países | Poder militar abstrato e comércio internacional básico | Sanções, alianças, exigências e negociação territorial |
| IA | Administração e eleições básicas | Utility AI para todas as funções implementadas | Planejamento e comportamentos mais profundos |
| Eventos | Calendário e registro essencial | Eventos emergentes, aleatórios, notícias e histórico | Cadeias narrativas elaboradas |

## 3. Experiência do jogador

### 3.1. Início da partida

1. Criar um mundo com seed aleatória ou informada.
2. Selecionar uma nação e um partido político compatível com seu cenário inicial.
3. Definir a identidade visual e o nome do líder, sem simular sua vida pessoal.
4. Iniciar como principal figura do partido, sem controlar automaticamente o país.
5. Participar de uma eleição ou preparar a entrada no governo conforme a situação inicial.

Para o protótipo, recomenda-se começar imediatamente antes de uma eleição presidencial, evitando implementar todas as formas de acesso ao poder antes de testar o minijogo eleitoral.

### 3.2. Ciclo central

```mermaid
flowchart TD
    A[Liderança permanente do partido] --> B[Campanha eleitoral]
    B --> C[Resultado]
    C --> D[Vitória: assumir o governo]
    C --> E[Derrota: oposição ou negociação de cargo]
    D --> F[Decisões nacionais e passagem do tempo]
    E --> F
    F --> G[Eventos, resultados e fim do ciclo]
    G --> B
```

O jogador alterna entre dois modos principais: administração política em tempo contínuo e campanha eleitoral em semanas discretas. O resultado de um modo afeta o seguinte.

### 3.3. Continuidade e liberdade

- O jogador nunca perde a liderança formal de seu próprio partido.
- Pode perder popularidade, influência, cadeiras, aliados e cargos públicos.
- Pode controlar apenas um ministério, participar de uma coalizão ou permanecer na oposição.
- Pode acelerar a simulação até a próxima oportunidade política.
- Pode encerrar uma partida voluntariamente; uma derrota eleitoral não é uma condição de game over.

## 4. Sistema 01 — Geração do mundo

### 4.1. Mapa

Mundo fictício, contemporâneo, bidimensional, composto por hexágonos. O relevo contém exatamente cinco terrenos iniciais: campo, floresta, deserto, mar e montanha.

O mapa deve apresentar continentes, ilhas, regiões de terreno agrupadas e fronteiras nacionais variadas. Não é necessário simular placas tectônicas, clima, estações ou formação histórica realista.

### 4.2. Configuração inicial proposta

| Parâmetro | Valor de partida |
| --- | --- |
| Dimensões | 32 × 24 |
| Hexágonos totais | 768 |
| Países | 8 |
| Proporção de água | Configurável internamente; calibrar para garantir área terrestre suficiente |
| Tamanhos disponíveis na interface | Um no protótipo/MVP inicial |
| Seed | Aleatória ou informada pelo jogador |

Os tamanhos são parâmetros iniciais, não limites técnicos definitivos. Mapas de 48 × 32 e 80 × 50, com mais países, ficam no backlog. A implementação deve evitar dependências rígidas das dimensões iniciais.

### 4.3. Sequência da geração

1. Gerar terreno e massas terrestres com agrupamentos coerentes.
2. Distribuir países, garantindo áreas terrestres suficientes e território principal conectado.
3. Criar províncias e atribuir capital nacional; permitir sobras sem província.
4. Derivar capacidade produtiva do terreno e inicializar população, economia e desenvolvimento.
5. Gerar nomes, cores/bandeiras simples, regimes, partidos e líderes.
6. Inicializar indicadores, relações básicas, calendário e estado da partida.

A geração deve validar a coerência: um país não pode ficar sem território terrestre ou possuir capital no mar; uma nação populosa precisa ter demanda alimentar correspondente. Desigualdades entre países são desejáveis, desde que não tornem a partida inviável de saída.

### 4.4. Reprodutibilidade

A mesma seed, configuração e versão do gerador devem produzir o mesmo estado inicial. Salvar também o estado do gerador pseudoaleatório para reproduzir o curso da simulação após carregar a partida.

## 5. Sistema 02 — Território e recursos

### 5.1. Hierarquia territorial

Mundo → países → províncias opcionais → hexágonos. Um país também pode possuir hexágonos diretamente, sem província associada.

| Entidade | Dados mínimos de design |
| --- | --- |
| Hexágono | Identificador, coordenadas, terreno, país proprietário (nulo para mar), província opcional |
| Província | Identificador, nome, país e conjunto de hexágonos |
| País | Identidade, capital, território, dados nacionais e referências políticas |

Não existe simulação individual de hexágonos. A produção e a demanda são calculadas no nível nacional. As províncias são agrupamentos geográficos passivos no MVP.

### 5.2. Regras territoriais

- Cada hexágono terrestre tem um único proprietário no mundo inicial.
- Cada província pertence a um país e é formada por hexágonos terrestres conectados.
- O número mínimo e máximo de hexágonos por província depende do tamanho do mapa; os valores exatos ainda serão definidos para 32 × 24.
- Sobras de território, áreas isoladas ou países pequenos podem ficar sem província.
- A capital nacional é uma referência visual e territorial, não uma cidade administrável.
- Nenhuma fronteira muda durante o MVP. Não haverá vendas, conquistas, anexações ou reorganização manual de províncias.

### 5.3. Recursos naturais

| Terreno | Produção ou função |
| --- | --- |
| Campo | Alimentos |
| Floresta | Materiais |
| Montanha | Materiais |
| Deserto | Sem produção natural inicial |
| Mar | Contexto geográfico e comercial; sem recurso extraível inicial |

Existem apenas dois recursos físicos: **alimentos e materiais**. Dinheiro é uma grandeza econômica separada. Não há trigo, madeira, petróleo, ferro ou outros estoques específicos.

A produção mensal deriva da quantidade de terrenos produtivos, multiplicada por produtividade nacional. Tecnologia e infraestrutura podem melhorar a produtividade.

A demanda alimentar depende da população; a demanda por materiais depende principalmente da manutenção e expansão da infraestrutura. Déficits devem gerar consequências, não valores negativos de estoque.

### 5.4. Reservas

O protótipo pode operar com saldo mensal de produção e consumo. Para as rotas comerciais temporizadas do MVP, serão utilizadas reservas nacionais agregadas de alimentos e materiais, permitindo que recebimentos pontuais sejam consumidos nos meses posteriores.

Regra contábil de referência: reserva final = reserva inicial + produção + entradas comerciais − consumo atendido − saídas comerciais. Se a oferta for insuficiente, registra-se demanda não atendida; a reserva nunca fica negativa.

## 6. Sistema 03 — Personagens e ideologias

### 6.1. Jogador

O jogador não recebe uma ideologia pré-definida. Escolhe livremente suas ações dentro dos limites financeiros, políticos e institucionais de seu cargo.

O MVP não atribuirá ao jogador pontos fixos de carisma, inteligência ou diplomacia. A preparação e a energia eleitoral são recursos próprios da campanha, não atributos de RPG. A proposta antiga de bloquear ações do jogador por atributos pessoais é adiada; requisitos de autoridade, recursos, preparação e apoio político continuam válidos.

### 6.2. NPCs

Simular apenas personagens politicamente relevantes: governantes, líderes partidários e ministros. Parlamentares comuns e eleitores são agregados. Um NPC pode acumular cargos sem ser duplicado.

| Atributo do NPC | Efeito pretendido |
| --- | --- |
| Carisma | Comunicação e desempenho eleitoral |
| Competência (inteligência administrativa) | Eficiência na execução de políticas |
| Diplomacia | Negociação e articulação |
| Liderança | Capacidade de mobilizar apoios |
| Ambição | Busca de influência e cargos |
| Integridade | Tendência de respeitar compromissos e limites |
| Experiência | Familiaridade com responsabilidades políticas |
| Temperamento | Reação a conflitos e pressões |
| Pragmatismo | Flexibilidade em relação às preferências ideológicas |

A lista preserva a visão de personagens distintos; para a primeira IA, apenas carisma, competência, diplomacia, ambição e pragmatismo precisam produzir efeitos. Os demais atributos entram quando houver mecânicas que justifiquem seu uso. Evitar campos decorativos sem função.

### 6.3. Eixos ideológicos

Cada NPC e partido possui um perfil de cinco eixos independentes, inicialmente representados de −100 a +100.

| Eixo | Polo negativo | Polo positivo |
| --- | --- | --- |
| Economia | Intervenção estatal | Livre mercado |
| Política social | Progressismo | Conservadorismo |
| Instituições | Limitação do Executivo | Concentração no Executivo |
| Diplomacia | Cooperação internacional | Autonomia nacional |
| Bem-estar | Menor provisão estatal | Maior provisão estatal |

Os valores são tendências de comportamento, não proibições absolutas. NPCs pragmáticos podem agir contra suas preferências diante de uma necessidade nacional urgente. Os eixos sem ações correspondentes no protótipo não precisam influenciar decisões até que essas ações existam.

Ideologia dos NPCs e partidos inicialmente estável. Evolução ideológica ao longo de décadas é futura. Eixos ambientais, de segurança e comércio exterior também ficam para versões posteriores.

### 6.4. Relações

Utilizar uma pontuação de relacionamento entre personagens relevantes, inicialmente de −100 a +100. Mudanças decorrem de nomeações, acordos políticos, conflitos e decisões. A lealdade de um ministro pode ser derivada de sua relação com o governante e da afinidade política, sem criar uma simulação de amizades ou memórias individuais.

### 6.5. Relatório ideológico do mandato

O jogo registra as decisões efetivamente tomadas pelo jogador, seus impactos ideológicos e sua relevância. Ao final do mandato, apresenta:

- resumo dos eixos com evidências suficientes;
- descrição do perfil político praticado no governo fictício;
- principais medidas e resultados nacionais;
- comparação de indicadores entre início e fim;
- promessas cumpridas e não cumpridas, quando aplicável.

Cada ação política pode possuir um vetor ideológico e um peso. Propostas rejeitadas, medidas temporárias e políticas estruturais não devem ter automaticamente o mesmo peso. Decisões autônomas de ministros não são atribuídas ao jogador sem sua participação; seus efeitos nacionais, porém, aparecem no balanço do governo.

Ausência de decisões em um eixo deve ser exibida como evidência insuficiente, não como posição centrista. O relatório descreve o mandato fictício, não classifica politicamente a pessoa que joga. A qualidade do governo é avaliada separadamente do perfil ideológico.

## 7. Sistema 04 — Partidos, instituições e regimes

### 7.1. Partidos

Cada país terá inicialmente de três a cinco partidos, conforme o regime. Cada partido possui nome, cor, líder, perfil ideológico, popularidade, cadeiras parlamentares, coesão e influência política.

O jogador é o líder formal permanente do seu partido. Essa posição não garante obediência de todos os parlamentares. A baixa influência ou coesão pode reduzir votos disponíveis, enfraquecer negociações e limitar sua capacidade de aprovar propostas.

Não haverá eleição interna, administração de filiados nem simulação individual de parlamentares. A popularidade do partido, a aprovação pessoal do governante, a influência interna e a autoridade institucional são grandezas distintas.

### 7.2. Instituições

| Instituição | Representação no MVP |
| --- | --- |
| Executivo | Governo, orçamento, ministérios e decisões administrativas. |
| Legislativo | Cadeiras agregadas, votações, coalizões e fiscalização. |
| Judiciário | Regras e restrições constitucionais; sem juízes ou processos individuais. |
| Forças armadas | Capacidade abstrata e influência institucional limitada. |

A constituição nacional define permissões. Instituições não devem ser apenas barras numéricas: cada parâmetro precisa alterar efetivamente alguma regra disponível no motor.

### 7.3. Regimes iniciais

Um motor institucional compartilhado utilizará parâmetros constitucionais para produzir três configurações iniciais.

| Modelo | Acesso e permanência no governo |
| --- | --- |
| República presidencialista | Eleição direta do governante e representação parlamentar separada. |
| República parlamentarista | Eleição legislativa seguida de formação de maioria; governo depende da confiança parlamentar. |
| Regime de poder concentrado | Executivo com autoridade ampla e competição eleitoral restrita, preservando a possibilidade de jogar após derrotas. |

Parâmetros: forma de escolha do governante, competitividade eleitoral, duração do mandato, limites de reeleição, autoridade executiva, autonomia legislativa e judicial, influência militar. No protótipo, usar apenas uma configuração presidencialista. No MVP, habilitar as demais configurações de forma incremental.

Regras específicas para competição restrita, limites de mandato e perda de confiança devem ser formalizadas antes da implementação de cada regime. O jogo precisa preservar o partido do jogador e oferecer um caminho para continuar participando da política. Monarquias, partido único, regimes militares e sistemas mistos ficam para o futuro.

### 7.4. Parlamento e votações

Proposta inicial: parlamentos de 100 cadeiras. Lei ordinária exige 51 votos favoráveis; reforma constitucional exige 67. Esses limites são regras fictícias padronizadas do jogo, não descrições de sistemas constitucionais reais.

O apoio de cada partido a uma proposta depende de afinidade ideológica, relação política, participação no governo, interesses eleitorais e coesão. Partidos podem votar parcialmente a favor. O cálculo deve respeitar o total de cadeiras de cada legenda.

O jogador pode propor reformas conforme sua autoridade, alterar poderes executivos, duração e limites de mandato ou autonomia institucional. No MVP, restringir a mudanças entre parâmetros já implementados, sem transições complexas para regimes ainda inexistentes.

### 7.5. Coalizões

Partidos podem integrar o governo, atuar de forma independente ou permanecer na oposição. Negociações utilizam três elementos: apoio parlamentar, cargos ministeriais e compromissos sobre políticas predefinidas.

Uma coalizão não garante todos os votos de seus integrantes. Divergências políticas e baixa coesão podem reduzir o apoio ou romper o acordo. Em regimes parlamentares, a perda de maioria pode desencadear formação de novo governo ou eleição, conforme regras institucionais ainda a especificar.

### 7.6. Capital e estabilidade política

Não haverá moeda artificial de pontos políticos. Aprovação popular, influência partidária, autoridade do cargo e apoio parlamentar determinam as possibilidades do jogador. Não são recursos consumidos automaticamente a cada ação.

Um índice nacional de estabilidade de 0 a 100 sintetiza pressões econômicas, sociais e institucionais. Baixa estabilidade pode aumentar a chance de protestos, renúncias e rupturas de coalizão. Não deve gerar colapso automático ao cruzar um limite isolado. Golpes, revoluções e guerras civis ficam fora do MVP.

## 8. Sistema 05 — Eleições, cargos e poder

### 8.1. Calendário e isolamento do modo eleitoral

A campanha do jogador dura **oito semanas**, com **três ações ordinárias por semana** e debates ao término das semanas **4 e 8**. Os debates possuem ações próprias que consomem energia, sem consumir a cota semanal de três ações.

Durante toda a campanha do jogador, **o mundo fica congelado**. A data mundial não avança; economia, população, políticas, rotas, eventos e demais NPCs não envolvidos na disputa não são atualizados. Apenas o estado eleitoral e os candidatos participantes avançam. Ao concluir a votação, o modo de governo retorna e o relógio mundial é retomado.

Eleições estrangeiras nas quais o jogador não participa são resolvidas automaticamente, sem interromper sua interface. A simulação eleitoral automática pode usar a mesma lógica de campanha em lote.

### 8.2. Recursos eleitorais

| Recurso | Regra |
| --- | --- |
| Fundo eleitoral | Valor inicial relacionado à influência e relevância partidária; separado do tesouro nacional. |
| Energia | Limita atividades e respostas nos debates; recupera parcialmente a cada semana. |
| Preparação | Melhora o desempenho nos debates e permite argumentos avançados; pode diminuir após o primeiro debate. |
| Ações | Três por semana; não acumulam entre semanas. |
| Intenção de voto | Estimativa produzida pelo desempenho e apoio político, não recurso consumível. |

As quantidades abaixo são hipóteses de balanceamento para testar o minijogo isolado. Não são valores finais.

| Parâmetro | Exemplo inicial |
| --- | --- |
| Energia máxima / inicial | 100 / 80 |
| Recuperação semanal | 20 |
| Preparação máxima / inicial | 100 / 0 |
| Fundo de referência | 100 unidades, ajustadas pela força partidária |
| Rodadas por debate | 3 |
| Limite de promessas | 3 |
| Margem de erro nominal | ±3 pontos percentuais |

### 8.3. Ações de campanha

| Ação | Custo de referência | Efeito |
| --- | --- | --- |
| Discurso | 10 dinheiro, 15 energia | Melhora apoio eleitoral. |
| Promessa política | 5 dinheiro, 5 energia | Melhora apoio; registra compromisso mensurável. |
| Estudar para debate | 10 energia | +20 preparação (exemplo). |
| Arrecadar fundos | 15 energia | +25 dinheiro (exemplo). |
| Descansar | Uma ação | +30 energia (exemplo). |
| Publicidade | 25 dinheiro | Melhora apoio eleitoral; ação adicional proposta. |

Aplicar retornos decrescentes a ações repetidas para reduzir estratégias dominantes. Proibir operações que deixem dinheiro ou energia negativos. O jogador pode avançar a semana sem gastar todas as ações. A campanha de NPCs respeita as mesmas cotas e recursos.

### 8.4. Debates

Dois debates por campanha, cada um com três rodadas iniciais. Temas são selecionados a partir da situação nacional e das promessas relevantes. O jogador escolhe entre respostas predefinidas, como defender uma proposta, apresentar dados, questionar adversários ou responder brevemente.

Respostas podem exigir preparação mínima e consumir diferentes quantidades de energia. Deve existir uma opção básica disponível mesmo com energia baixa. NPCs usam sua preparação e atributos na avaliação algorítmica. Não haverá texto livre interpretado por IA, simulação de fala, interrupções complexas ou análise de linguagem natural.

### 8.5. Pesquisas e apuração

Gerar uma pesquisa inicial e uma nova pesquisa semanal com pequena variação pseudoaleatória, usando a mesma intenção de voto interna como base. Consultar novamente uma pesquisa não sorteia novos números. A intenção de voto estimada deve ser normalizada e a margem exibida em pontos percentuais.

A pontuação eleitoral considera popularidade pessoal, popularidade do partido, desempenho da campanha, desempenho nos debates, histórico governamental (quando houver) e penalidade por promessas descumpridas. Exemplo inicial de pesos: popularidade pessoal 25%, popularidade partidária 20%, campanha 25%, debates 15% e histórico governamental 15%. A penalidade é separada. Para novos candidatos, redistribuir o peso do histórico proporcionalmente.

Para evitar dupla contagem, campanha e debates são componentes separados: ganhos eleitorais de um debate não devem ser somados também ao componente de campanha ordinária. Avaliar também a correlação entre popularidade e histórico. Converter pontuações não negativas em participações que somem 100%, com tratamento para valores nulos e arredondamento.

No protótipo, usar eleição presidencial de turno único, vencedor por pluralidade de votos e regra de desempate determinística. Essa é uma decisão de implementação sugerida; sistemas de dois turnos podem ser avaliados depois. A conversão de votos em cadeiras e a formação de governo parlamentar serão introduzidas em M1; utilizar distribuição proporcional que preserve o total de cadeiras. Definir e testar essas regras antes de habilitar os regimes adicionais.

### 8.6. Promessas eleitorais

O jogador seleciona promessas de um catálogo mensurável, contextualizado pelo estado nacional, como reduzir o desemprego, melhorar saúde ou infraestrutura, controlar a inflação ou diminuir a dívida. Cada promessa armazena indicador, valor inicial, meta, prazo e candidato responsável.

Prometer é opcional. Avaliar promessas ao fim do mandato: cumprida, parcialmente cumprida ou não cumprida. O descumprimento gera **apenas um debuff na próxima eleição**, sem penalidade contínua durante o mandato. Candidatos derrotados que não receberam autoridade para implementar promessas não devem ser penalizados como se tivessem governado.

As regras de responsabilidade em mandatos interrompidos e ministérios precisam ser definidas antes dessa funcionalidade. No MVP, preferir avaliar compromissos assumidos pelo candidato que efetivamente exerceu a chefia do governo. Consumir a penalidade na próxima disputa, evitando punições repetidas indefinidamente.

### 8.7. Cargos nacionais

O jogador pode exercer diferentes cargos sem perder a liderança partidária. Não haverá cargos locais ou regionais.

| Cargo | Responsabilidades |
| --- | --- |
| Chefe de governo | Prioridades nacionais, orçamento, gabinete e decisões de sua autoridade. |
| Ministro da Economia | Economia, finanças e comércio. |
| Ministro do Desenvolvimento Social | Saúde, educação e população. |
| Ministro da Defesa | Capacidade militar abstrata. |
| Ministro das Relações Exteriores | Representação externa; ações limitadas ao escopo disponível da versão. |
| Ministro da Infraestrutura | Infraestrutura e recursos naturais. |
| Ministro da Ciência e Tecnologia | Desenvolvimento tecnológico. |
| Líder da oposição/partidário | Articulação, propostas legislativas e fortalecimento político. |

São seis ministérios e uma chefia de governo; o posto de Relações Exteriores pode existir com atribuições básicas ou permanecer sem ações próprias até a expansão diplomática, evitando criar um sistema vazio obrigatório.

O motor valida o ator, cargo, autoridade, orçamento e requisitos institucionais antes de executar qualquer ação. O jogador não pode administrar um departamento apenas por selecionar seu menu.

### 8.8. Delegação

O chefe de governo pode administrar diretamente os departamentos ou nomear NPCs. Modalidades propostas:

- **Direto:** jogador decide questões estratégicas; rotinas continuam automatizadas.
- **Supervisão:** ministro administra, mas decisões relevantes exigem aprovação.
- **Autônomo:** ministro age dentro do orçamento e das permissões delegadas.

Se a modalidade intermediária não acrescentar diversão suficiente, pode ser introduzida depois das duas extremas. Ministros possuem competências, interesses e relações próprias.

Delegar muitas responsabilidades permite que ministros ganhem influência política. A perda de poder do jogador deve depender de autonomia, ambição e desempenho, não de uma penalidade arbitrária por delegação. Um ministro leal e competente pode fortalecer o governo e o partido ao mesmo tempo que conquista influência própria. O jogador nunca perde a liderança formal.

### 8.9. Oposição e legado

Após perder eleições, o jogador pode realizar pronunciamentos, propor medidas legislativas quando autorizado, negociar coalizões, buscar ministérios, fortalecer seu partido ou avançar até outra eleição. Não haverá um minijogo separado para oposição.

Ao fim de cada mandato governamental, apresentar comparação de indicadores, decisões relevantes, promessas e perfil ideológico praticado. Relatórios de mandatos ministeriais são uma extensão do mesmo mecanismo, caso a distinção de responsabilidade esteja pronta.

## 9. Sistema 06 — Economia e população

### 9.1. Modelo agregado

A economia não simula empresas, trabalhadores individuais, mercados financeiros, bancos ou produtos específicos. Atualiza indicadores nacionais em ciclos mensais.

| Grupo | Indicadores |
| --- | --- |
| Atividade econômica | PIB, crescimento, inflação, desemprego. |
| Finanças públicas | Tesouro, dívida, arrecadação, gastos e juros. |
| População | População total e crescimento demográfico. |
| Desenvolvimento social | Saúde, educação, igualdade social e qualidade de vida. |
| Recursos | Produção, consumo, reservas e demanda não atendida de alimentos e materiais. |

PIB per capita, dívida/PIB, saldo orçamentário e demais razões devem ser derivados do estado quando possível. Evitar múltiplas variáveis independentes para a mesma informação.

### 9.2. Tributação e orçamento

Utilizar uma única carga tributária e uma unidade monetária universal. O governante define o orçamento ministerial e o departamento administra seus recursos.

Arrecadação inicial pode ser aproximada por PIB anual / 12 × carga tributária. Despesas incluem orçamentos, juros e outras obrigações implementadas. Os gastos de políticas devem ser deduzidos uma única vez, respeitando a divisão entre orçamento autorizado e despesa efetiva.

O resultado mensal é arrecadação menos despesas. Déficits consomem reservas financeiras e, se necessário, geram dívida dentro dos limites do motor. Superávits podem acumular tesouro ou amortizar dívida. O limite de crédito e o tratamento de insuficiência de caixa devem ser definidos antes de ativar o endividamento; não permitir dívida infinita nem falência que encerre automaticamente a partida.

### 9.3. Políticas econômicas

Políticas predefinidas modificam indicadores de forma gradual, com custos, duração e requisitos. Exemplos: estímulo econômico, austeridade, investimento público, incentivos empresariais, expansão de benefícios e alterações simplificadas de juros. Privatizações podem ser acrescentadas caso exista um modelo abstrato de participação estatal capaz de impedir vendas repetidas do mesmo patrimônio.

Cada efeito deve representar um trade-off no jogo. Não pressupor que uma orientação política sempre produz melhores resultados. Introduzir intervalos mínimos entre mudanças e limites de variação, evitando exploração por alternância constante de medidas.

### 9.4. População e qualidade de vida

População cresce por taxa agregada mensal, influenciada pelas condições nacionais. Natalidade, mortalidade, migração, faixas etárias e grupos sociais não são simulados individualmente no MVP.

Saúde e educação são índices de desenvolvimento de 0 a 100. Investimentos e manutenção influenciam sua evolução, com resultados graduais e retornos decrescentes. Educação contribui para produtividade e pesquisa; saúde contribui para qualidade de vida e crescimento demográfico.

A qualidade de vida é um índice derivado. Exemplo de composição inicial: saúde 20%, educação 20%, emprego 20%, poder de compra 15%, abastecimento alimentar 15% e igualdade social 10%. Normalizar cada componente para 0–100. Os pesos e o método de cálculo do poder de compra permanecem em aberto para balanceamento.

A aprovação política é distinta da qualidade de vida. Depende da evolução das condições, decisões, acontecimentos e percepção do governo. Não deve ser igual à qualidade de vida nem repetir integralmente seus efeitos no cálculo eleitoral.

### 9.5. Estabilidade matemática

- Crescimento e deterioração devem ocorrer em ritmos limitados e recuperáveis.
- Investimentos possuem manutenção, custos e retornos decrescentes.
- Taxas anuais e mensais precisam de conversões consistentes; declarar unidade e período de cada variável.
- Valores monetários, população e reservas não ficam negativos; taxas que podem ser negativas, como crescimento e inflação, têm limites próprios.
- A economia não deve divergir indefinidamente por ciclos de reinvestimento ou entrar em espiral irreversível sem caminhos de recuperação.

## 10. Sistema 07 — Infraestrutura, comércio e tecnologia

### 10.1. Rotas comerciais

O comércio é inspirado em Civilization: selecionar parceiro, tipo de rota e aguardar um período. Ao concluir, a rota entrega um benefício ao país de origem e também ao destino.

| Tipo | Benefício predominante |
| --- | --- |
| Econômica | Dinheiro |
| Alimentar | Alimentos |
| Industrial | Materiais |

Cada rota possui origem, destino, tipo, duração, progresso, retorno previsto, benefício do parceiro, estado e opção de renovação automática. Países têm limite de rotas simultâneas ligado à infraestrutura.

Distância e características do parceiro influenciam duração e rendimento. Utilizar cálculo abstrato entre capitais, sem movimentar veículos ou calcular caminhos logísticos complexos. A distância não precisa representar deslocamento físico exato no MVP.

Recursos físicos recebidos devem ser fornecidos por reservas ou capacidade exportadora do parceiro, com contrapartida econômica simplificada. Evitar criar alimentos ou materiais do nada. Rotas econômicas representam atividade comercial e geram renda abstrata, não duplicação de uma transferência financeira. Definir contabilidade explícita para cada tipo de rota.

A conclusão aplica benefícios uma única vez. Renovação revalida condições, espaço disponível, capacidade de fornecimento e eventuais custos. Se não houver recursos suficientes, reduzir entrega ou interromper a rota segundo uma regra única a definir. Não permitir reservas negativas.

Acordos comerciais bilaterais formais com bônus, sanções, embargos e negociações de condições pertencem à expansão diplomática. No MVP, os benefícios bilaterais das próprias rotas permanecem. Essa separação preserva a ideia do comércio sem exigir o motor completo de tratados.

### 10.2. Infraestrutura

Um único índice nacional de 0 a 100 representa infraestrutura. Investimento financeiro e consumo de materiais permitem manutenção, expansão ou modernização; a ausência de manutenção causa deterioração gradual.

Efeitos: produtividade, eficiência econômica e quantidade de rotas disponíveis. Exemplo provisório: capacidade comercial = 1 + piso(infraestrutura / 20). Não haverá estradas, portos, aeroportos ou edifícios construídos individualmente.

### 10.3. Tecnologia

Três índices de 0 a 100, com distribuição do orçamento de pesquisa que totaliza 100%:

| Área | Efeitos |
| --- | --- |
| Produtiva | Eficiência econômica e produção de alimentos e materiais. |
| Civil | Eficiência dos serviços públicos e infraestrutura. |
| Militar | Capacidade militar e influência associada. |

Educação contribui para a velocidade de desenvolvimento. Não haverá árvore tecnológica extensa, invenções históricas ou projetos individuais. Melhorias possuem retornos decrescentes e não eliminam automaticamente limitações territoriais.

## 11. Sistema 08 — Poder militar e diplomacia

### 11.1. Defesa no MVP

O exército é uma fonte abstrata de capacidade e influência, não um sistema de combate. O orçamento de defesa e a tecnologia militar aumentam a capacidade ao longo do tempo; falta de manutenção pode reduzi-la.

Pode-se representar o poder militar como combinação da capacidade e tecnologia, adicionando prontidão apenas se houver uma função própria. O exemplo anterior de 50% capacidade, 30% tecnologia e 20% prontidão é uma hipótese futura de balanceamento, não uma fórmula obrigatória. O protótipo pode manter um único índice ou omitir ações militares até M2.

O poder militar entra no perfil nacional e, quando o motor diplomático existir, influenciará negociações e dissuasão. Não deve gerar benefícios econômicos arbitrários apenas para justificar a despesa. No MVP, seu papel é limitado: não há guerras, tropas, ocupações, armamentos específicos ou conquistas.

### 11.2. Fronteiras

Todas as fronteiras permanecem fixas durante a partida no MVP. Províncias e hexágonos não mudam de proprietário.

### 11.3. Diplomacia futura

A visão de longo prazo inclui relações bilaterais entre países (−100 a +100), relações pessoais entre governantes, reputação internacional e dimensões de poder econômico, militar, científico e diplomático derivadas de indicadores existentes.

O jogador terá acesso a ações diplomáticas oficiais quando ocupar a chefia do governo ou um cargo autorizado. Fora do governo poderá consultar informações internacionais, mas não representar o país.

Funcionalidades reservadas para expansão:

- Acordos comerciais que melhoram rotas, alianças econômicas, científicas e militares, tratados de amizade e neutralidade.
- Negociação por ofertas e contrapartidas: dinheiro, recursos, tratados, retirada de sanções e, posteriormente, território.
- Sanções, restrições comerciais, embargos e suspensão de cooperação, com efeitos bilaterais.
- Exigências diplomáticas e influência baseada em interesses, poder relativo e confiança.
- Transferências territoriais consensuais, com atualização de propriedade, produção e população; não negociar capitais ou eliminar países por venda integral.
- Mais tarde, organizações multilaterais e conflitos armados.

Quando desenvolvida, a diplomacia deverá usar uma estrutura comum de propostas, validação e aceitação/recusa/contraproposta por Utility AI, com explicações predefinidas e intervalos entre ações. Tratados bilaterais precedem organizações multilaterais. As regras detalhadas serão especificadas na expansão, não antecipadas no MVP.

## 12. Sistema 09 — Inteligência artificial algorítmica

### 12.1. Princípios

Todos os NPCs são controlados por regras e algoritmos locais. Não utilizar modelos de linguagem, machine learning, serviços externos ou scripts de eventos que façam o mundo existir apenas em função do jogador.

Governantes, ministros e líderes partidários compartilham as regras de validação de ações com o jogador. Devem agir conforme cargo, ideologia, necessidades, recursos e objetivos, com imperfeições controladas.

### 12.2. Utility AI

Para cada ciclo decisório:

1. Ler estado relevante do mundo e do país.
2. Identificar necessidades urgentes e objetivos estratégicos.
3. Enumerar ações do catálogo disponíveis ao cargo.
4. Excluir ações inválidas por orçamento, autoridade, recursos, vigência ou cooldown.
5. Avaliar utilidade: necessidade, benefício esperado, custo, afinidade ideológica e objetivos.
6. Escolher entre ações suficientemente úteis por seleção ponderada pseudoaleatória.
7. Revalidar a ação no estado atual, executar e registrar resultado.

Pragmatismo controla a importância relativa de necessidades e ideologia. Competência influencia a execução ou avaliação de decisões, conforme o catálogo. Ações sem função na versão atual não entram como candidatas.

Incluir opção de não agir quando nenhuma alternativa é útil. Evitar selecionar sempre a pontuação máxima ou permitir escolhas completamente inadequadas apenas por sorte.

### 12.3. Objetivos e papéis

NPCs podem manter até dois objetivos estratégicos ativos, por exemplo: desenvolvimento econômico, estabilidade fiscal, bem-estar, manutenção do poder, autossuficiência, pesquisa e defesa. Influência internacional complexa entra quando houver diplomacia formal. Objetivos podem ser revistos semestralmente ou em crises relevantes.

Governantes cuidam das prioridades nacionais; ministros, de suas áreas delegadas; partidos, de apoio legislativo, eleições e coalizões. NPCs também gerenciam rotas comerciais e campanhas eleitorais, sem intervenção do jogador.

### 12.4. Frequência inicial proposta

| Atividade | Frequência |
| --- | --- |
| Economia, recursos, população e decisões estratégicas | Mensal |
| Revisão orçamentária | Trimestral |
| Revisão de objetivos | Semestral |
| Reação a eventos e propostas existentes | Por evento |
| Campanhas eleitorais | Semanal, no modo eleitoral |

Limites iniciais sugeridos: até três novas decisões estratégicas por governante por mês e uma por ministro; ajustar conforme quantidade de ações disponíveis. Efeitos de políticas vigentes não exigem novas decisões todos os ciclos.

### 12.5. Robustez

Usar validações de orçamento, estoques, regras políticas, compatibilidade de políticas, limites de dívida e cooldowns. Ações simultâneas devem ser ordenadas e revalidadas antes de serem aplicadas, para impedir que dois NPCs gastem o mesmo recurso.

A IA deve ser observável: registrar necessidades, ações candidatas, utilidades, rejeições, decisão escolhida e efeitos relevantes. O modo de depuração pode inicialmente ser um log estruturado, sem interface própria. Usar simulação headless para testes de longa duração.

## 13. Sistema 10 — Eventos e integração

### 13.1. Categorias

| Categoria | Exemplos |
| --- | --- |
| Emergentes | Escassez alimentar, recessão, crise fiscal, protestos, ruptura de coalizão, renúncia ministerial e recuperação econômica. |
| Aleatórios | Seca, inundação, surto de doença, descoberta científica, colheita excepcional e oportunidade comercial. |
| Programados | Eleições, conclusão de rotas, término de políticas e, futuramente, vencimento de tratados. |

Priorizar acontecimentos emergentes, derivados de condições da simulação. Eventos aleatórios acrescentam variedade, mas não substituem consequências das decisões. O primeiro catálogo do MVP pode conter cerca de 15 a 20 tipos reutilizáveis; o protótipo necessita apenas dos eventos ligados ao seu ciclo principal.

### 13.2. Regras

Cada evento contém identificador, tipo, data mundial, país ou atores envolvidos, condições de ocorrência, prioridade, descrição e efeitos. Eventos ativos podem possuir duração e opções de resposta.

Condições devem considerar gravidade e persistência de problemas, com cooldown para evitar repetição. Eventos positivos também fazem parte do jogo. Uma seca, por exemplo, deve afetar a capacidade produtiva de um país que possua campos, sem introduzir um simulador climático.

As respostas do jogador reutilizam o catálogo de ações existente, obedecendo autoridade e orçamento. Quando um efeito tem duração, seu término também precisa ser processado pelo motor. Não criar ações diplomáticas que dependam de funcionalidades ainda fora do escopo.

### 13.3. Notícias, notificações e histórico

Notícias são geradas por modelos de texto predefinidos, preenchidos com nomes, datas e resultados da partida. Não usar IA generativa.

| Prioridade | Comportamento |
| --- | --- |
| Informativa | Registro no histórico/noticiário. |
| Normal | Notificação discreta. |
| Importante | Notificação destacada. |
| Crítica | Pausa automática, conforme preferências do jogador. |
| Obrigatória | Mudança de modo, como início de campanha do jogador. |

O histórico conserva eleições, mudanças de governo, principais políticas, crises, recuperações, reformas e demais eventos relevantes. Não registrar todos os cálculos mensais como notícias. Dados estruturados do histórico alimentam relatórios e promessas; logs técnicos ficam separados da experiência do jogador.

Durante o modo eleitoral, eventos mundiais, notificações e timers de rotas ficam congelados. O histórico da campanha pode usar sua própria semana de referência.

### 13.4. Exemplo de integração no MVP

Uma seca reduz a produção de alimentos. As reservas diminuem e o abastecimento piora. A inflação e a qualidade de vida são afetadas. O governo pode investir na produção, reorganizar o orçamento ou estabelecer rotas alimentares disponíveis. Os resultados alteram sua aprovação e, na próxima eleição, o desempenho do governo influencia a disputa pelo poder.

Essa cadeia utiliza sistemas já existentes; não precisa de um evento roteirizado para cada possível combinação de decisões.

## 14. Interface e tempo

### 14.1. Interface principal

O mapa interativo é o elemento central fora das eleições. Menus simples permitem consultar países e acessar ações autorizadas.

| Área | Conteúdo |
| --- | --- |
| Barra superior | Data mundial, pausa, velocidade e indicadores resumidos. |
| Mapa | Hexágonos, fronteiras, capitais, zoom, deslocamento e seleção. |
| Painel do país | Nome, regime, população, indicadores econômicos e recursos. |
| Governo e política | Partido, cargo, parlamento, ministérios, ações e coalizões conforme a versão. |
| Economia e sociedade | Orçamento, políticas, indicadores e desenvolvimento social. |
| Comércio e desenvolvimento | Rotas, infraestrutura, tecnologia e defesa abstrata. |
| Notícias | Eventos, histórico, alertas e decisões pendentes. |
| Partidas | Nova partida, salvar, carregar e sair para o menu. |

Começar com mapa político, mapa de terreno e seleção provincial. Modos econômicos, ideológicos ou diplomáticos podem ser adicionados quando seus dados estiverem disponíveis. Não criar painéis de recursos inexistentes.

### 14.2. Interface de campanha

Ao iniciar uma eleição do jogador, substituir temporariamente o mapa por uma interface própria: semana atual, recursos eleitorais, ações disponíveis, pesquisas, candidatos, promessas, preparação e debates. Ao final, apresentar apuração e retornar ao mundo.

A tela deve explicar custos, limitações e resultados de ações. Não exibir probabilidades internas exatas como se fossem pesquisas. O jogador pode consultar as condições nacionais congeladas sem reativar a simulação.

### 14.3. Tempo e relógios

A experiência mundial é em tempo contínuo, mas o motor opera em ciclos discretos. Proposta: calendário diário, atualizações nacionais mensais, eventos por condição ou data e decisões de IA nas frequências do sistema 09. A velocidade altera quantos ciclos são processados por intervalo real, não as fórmulas da simulação.

Controles sugeridos: pausa, 1×, 2×, 5×, 10× e avanço até data ou evento relevante. A relação entre segundos reais e dias do jogo ainda será calibrada. Avanço rápido deve respeitar pausas obrigatórias e não ignorar acontecimentos críticos.

O modo eleitoral possui relógio próprio de oito semanas. Não avançar dias mundiais junto com as semanas da campanha. Campanhas estrangeiras podem ser resolvidas em lote quando agendadas, sem criar um segundo relógio global.

## 15. Diretrizes técnicas

Esta seção registra as restrições técnicas do design; a estrutura de pastas, contratos, dependências e modelo de dados definitivo serão descritos em `ARCHITECTURE.md`.

| Componente | Direção acordada |
| --- | --- |
| Motor | TypeScript independente da interface. |
| Interface | React ou Angular; escolha ainda em aberto. |
| Mapa | Canvas 2D para renderização e interação hexagonal. |
| Concorrência | Web Workers para processamento da simulação quando necessário. |
| Persistência | IndexedDB para partidas locais. |
| IA | Utility AI e regras determinísticas/pseudoaleatórias. |
| Plataforma | Aplicação local em navegador desktop, sem backend, deploy obrigatório ou APIs externas. |

O motor deve funcionar sem renderização gráfica. A interface envia intenções de ação e apresenta estado; não modifica diretamente as regras econômicas, políticas ou eleitorais. O Canvas é uma visualização do mundo, não a fonte de verdade territorial.

Se introduzir Web Workers, manter contratos claros entre interface e motor; a primeira versão headless pode funcionar sem worker para facilitar testes. Não criar microsserviços nem dependências de infraestrutura remota.

### 15.1. Persistência

Salvar estado do mundo, data, modo atual, seed e estado pseudoaleatório, países, personagens, partidos, políticas, rotas, recursos, histórico e campanha em andamento, conforme módulos implementados. Cada save deve possuir versão de formato e identificação da versão do gerador/motor.

Carregar não deve repetir um evento ou pagamento já aplicado. Se houver incompatibilidade de versão, comunicar e preservar o save original. IndexedDB é armazenamento local do navegador, sujeito à remoção pelo usuário ou pelo ambiente; exportação/importação de backups é uma melhoria útil, não requisito do primeiro protótipo.

## 16. Balanceamento e critérios de validação

### 16.1. Princípios

- Coeficientes, custos, taxas, limites e pesos devem ficar documentados e ajustáveis, idealmente em configuração central.
- Validar primeiro mecânicas isoladas, depois suas interações.
- Simular múltiplas seeds, estratégias e horizontes de tempo sem interface gráfica.
- Registrar causas de decisões e efeitos para identificar comportamentos inadequados.
- Não confundir ausência de erros matemáticos com diversão; partidas manuais são indispensáveis.

### 16.2. Critérios mínimos por sistema

| Sistema | Validação |
| --- | --- |
| Mundo | Mesma seed e configuração geram o mesmo mundo; capitais terrestres; países não vazios; províncias válidas. |
| Território | Cada hexágono tem propriedade consistente; nenhuma fronteira se altera no MVP. |
| Recursos | Estoques nunca negativos; consumo não atendido é registrado; transferências físicas não duplicam recursos. |
| Política | Cadeiras totalizam 100 no modelo inicial; votos não excedem cadeiras; ações respeitam autoridade; liderança partidária do jogador permanece. |
| Eleições | Oito semanas, três ações por semana, dois debates; energia e dinheiro válidos; pesquisas estáveis entre atualizações; apuração soma 100%. |
| Congelamento | Data mundial, economia, rotas, eventos e NPCs não participantes permanecem inalterados durante a campanha; retomada sem duplicar ciclos. |
| Promessas | Compromissos mensuráveis; penalidade aplicada uma única vez na próxima eleição elegível. |
| Economia | Receitas e despesas consistentes; ausência de NaN/infinito; dívida limitada; possibilidade de recuperação. |
| Comércio | Respeitar capacidade de rotas; benefício aplicado uma vez por conclusão; renovação revalidada; ambas as partes recebem os efeitos previstos. |
| IA | NPCs podem agir independentemente; ações inválidas são rejeitadas; comportamento reproduzível com o mesmo estado e seed. |
| Eventos | Condições coerentes; efeitos temporários encerram corretamente; notificações sem repetição excessiva. |
| Salvamento | Salvar/carregar preserva estado e calendário, inclusive no meio da campanha; continuar com as mesmas ações reproduz a sequência esperada. |
| Legado | Relatório usa decisões atribuíveis ao jogador, não classifica falta de dados como moderação e separa ideologia de desempenho. |

### 16.3. Testes de jogabilidade

Cenários obrigatórios antes de considerar o MVP pronto:

1. Vencer a primeira eleição, administrar o orçamento, concluir um mandato e disputar a próxima eleição.
2. Perder uma eleição e continuar na oposição; voltar ao poder ou conquistar um cargo nacional.
3. Gerir um país com escassez alimentar e recuperar abastecimento utilizando produção ou comércio.
4. Experimentar delegação, verificar benefícios administrativos e consequências sobre influência política.
5. Assumir compromisso eleitoral e verificar a penalidade correspondente quando não cumprido.
6. Executar partidas com diferentes regimes implementados, verificando que as regras realmente mudam as decisões disponíveis.
7. Simular 10, 50 e, como teste de estresse, 100 anos sem intervenção; investigar explosões de valores, estagnação, ciclos de decisões e estados inválidos.

Os horizontes de simulação são metas de teste, não resultados já obtidos. Nenhum algoritmo ou valor deste GDD foi implementado ou testado ainda.

## 17. Backlog de longo prazo

Itens preservados da visão original, mas não autorizados para implementação no MVP:

| Área | Funcionalidades futuras |
| --- | --- |
| Mapa | Mais tamanhos, territórios ultramarinos iniciais, configuração personalizada, histórico pré-partida. |
| Território | População e infraestrutura provincial, capitais regionais, reorganização e transferência territorial. |
| Personagens | Evolução ideológica, atributos adicionais com efeitos próprios, memória de relações e sucessão de personagens. |
| Política | Monarquias, regimes de partido único, regimes militares, sistemas mistos, grupos de interesse, corrupção, golpes e revoluções. |
| Eleições | Campanha delegada, variantes de sistemas eleitorais, campanhas regionais e refinamento de debates. |
| Economia | Moedas e câmbio, tributação detalhada, migração, crises de crédito e mercado internacional dinâmico. |
| Tecnologia | Projetos específicos, transferência tecnológica e especializações adicionais. |
| Diplomacia | Acordos comerciais formais, alianças, tratados, sanções, exigências, reputação, negociações e organizações internacionais. |
| Militar | Guerras, mobilização, ocupação territorial e eventual controle estratégico de frentes; modelo de combate ainda indefinido. |
| IA | Planejamento mais profundo, histórico de governos e refinamento de comportamento. |
| Eventos | Cadeias narrativas, pandemias geográficas e conflitos institucionais avançados. |

Funcionalidades deliberadamente descartadas para a direção atual: simulação de vida pessoal, cargos municipais/estaduais, cidadãos e empresas individuais, gerenciamento detalhado de cidades, veículos ou unidades produtivas, bolsa de valores, debates livres interpretados por IA generativa, multiplayer, backend obrigatório e APIs externas.

## 18. Decisões pendentes e controle de mudanças

### 18.1. Regras consolidadas

- Jogo pessoal, local, single-player e contemporâneo, com países fictícios procedurais.
- Hexágonos, cinco terrenos, alimentos e materiais, províncias opcionais, sem alterações territoriais no MVP.
- Liderança partidária permanente; derrota eleitoral não encerra a partida; cargos apenas nacionais.
- Liberdade de decisões do jogador e perfil ideológico retrospectivo do governo; NPCs possuem ideologias e comportamento algorítmico.
- Oito semanas, três ações por semana, debates nas semanas 4 e 8, fundo eleitoral, energia, preparação, promessas e pesquisas com margem de erro.
- Mundo completamente congelado durante a campanha do jogador.
- Comércio por rotas temporizadas com benefícios bilaterais; defesa sem combate; diplomacia avançada adiada.
- Desenvolvimento incremental, sem microgerenciamento e com diversão acima de realismo.

### 18.2. Decisões editoriais e propostas a validar

| Tema | Tratamento neste GDD |
| --- | --- |
| Escopo diplomático | A revisão mais recente adia sanções, alianças e diplomacia avançada. Para evitar ambiguidade, também adiei tratados comerciais formais; as rotas e seus benefícios bilaterais continuam no MVP. Acordos comerciais simples podem ser antecipados após o núcleo funcionar, mediante decisão explícita. |
| Atributos do jogador | As conversas iniciais mencionavam desbloqueios por atributos; a direção posterior privilegia decisões livres e ausência de simulação pessoal. Adotei jogador sem atributos fixos no MVP; requisitos de preparação e autoridade continuam. |
| Atributos dos NPCs | Preservados como visão; apenas cinco atributos ativos na primeira IA. Os demais não precisam ser programados imediatamente. |
| Primeiro regime | Presidencialista no protótipo; turno único e pluralidade como simplificação proposta. Os três modelos entram no MVP conforme implementação. |
| Configuração territorial | 32 × 24 e oito países como parâmetros iniciais de teste; limites de província e proporção de água ainda indefinidos. |
| Cargos e delegação | Seis ministérios propostos; supervisão intermediária é opcional até validar as modalidades básicas. Relações Exteriores tem escopo reduzido enquanto diplomacia estiver adiada. |
| Campanha | Custos, recuperação de energia, número de rodadas, limite de promessas, publicidade e retornos decrescentes são hipóteses de balanceamento. |
| Economia e comércio | Coeficientes, contabilidade exata, crédito, juros, estoques, rendimentos e duração das rotas ainda precisam de especificação. |
| Tecnologia e defesa | Índices e fórmulas são propostas; prontidão militar só deve existir se tiver efeito próprio. |
| Arquitetura | React ou Angular ainda não escolhido; introdução dos Workers conforme necessidade; persistência IndexedDB acordada. |
| Identidade visual | Nome definitivo, estilo, cores e detalhes de interface ainda não definidos. |

### 18.3. Documentação complementar prevista

| Arquivo | Finalidade |
| --- | --- |
| `README.md` | Apresentação do jogo e instruções de execução. |
| `GDD.md` | Este documento: design, regras, limites e escopo. |
| `ARCHITECTURE.md` | Estrutura técnica, entidades, comunicação e persistência. |
| `ROADMAP.md` | Entregas pequenas, dependências e critérios de conclusão. |
| `BALANCING.md` | Fórmulas, constantes, unidades e resultados de testes. |
| `BACKLOG.md` | Itens futuros, com prioridade e dependências. |
| `AGENTS.md` | Instruções para Codex e outros agentes de desenvolvimento. |

### 18.4. Regra de manutenção

O GDD é um documento vivo e a referência de escopo do projeto. Não implementar funcionalidades futuras apenas porque estão descritas aqui. Mudanças de escopo, novas regras e decisões que substituem propostas anteriores devem ser registradas explicitamente e refletidas nos documentos complementares. Fórmulas ilustrativas não devem ser tratadas como constantes finais sem validação.

**Próximo passo:** criar o repositório, adicionar este GDD, escolher a arquitetura de interface e detalhar o primeiro marco P1 antes de iniciar a implementação.
