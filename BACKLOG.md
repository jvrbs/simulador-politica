# Backlog de evolução — Simulador de Nações

> **Versão:** 0.1.0 · 08/12/2026  
> **Estado:** ideias preservadas, não autorizadas para implementação.  
> **Referências:** `GDD.md`, `ARCHITECTURE.md`, `ROADMAP.md` e `BALANCING.md`, versões 0.1.0 (balanceamento experimental).  
> **Objetivo:** preservar a visão de longo prazo sem comprometer a primeira experiência jogável.

## 1. Como utilizar este documento

Este backlog não é uma extensão automática do roadmap. Ele registra funcionalidades adiadas, hipóteses e possíveis melhorias, com dependências, limites e condições de validação. Não representa um compromisso de implementação, uma estimativa de prazo ou um cronograma de releases.

O projeto é um sandbox político contemporâneo, single-player, executado localmente no navegador. Seu diferencial é disputar o poder, governar e observar um mundo autônomo reagir às decisões. A profundidade deve surgir das interações entre regras simples, e não da quantidade de sistemas independentes.

- `GDD.md`: define o que o jogo faz e o que pertence a cada nível de escopo.
- `ARCHITECTURE.md`: define as fronteiras técnicas e a organização do código.
- `ROADMAP.md`: determina a ordem das entregas autorizadas.
- `BALANCING.md`: define hipóteses matemáticas, invariantes e experimentos.
- `BACKLOG.md`: preserva possíveis expansões e decisões ainda não autorizadas.

Em caso de conflito, registrar a divergência e resolver explicitamente com o proprietário antes da tarefa afetada. Não interpretar este documento como instrução de implementação para o Codex. Não adicionar telas vazias, entidades, tabelas de configuração, ações latentes ou abstrações destinadas exclusivamente a itens futuros.

## 2. Fronteira do MVP

| Marco autorizado | Entrega existente no roadmap |
|---|---|
| P1 | Mapa procedural 32 × 24, oito países, cinco terrenos, províncias passivas, seleção, relógio e persistência local. |
| P2 | Recursos, finanças, economia, população e administração autônoma básica. |
| P3 | Eleição presidencial inicial, campanha de oito semanas, debates, pesquisas, governo e continuidade após derrota. |
| M1 | Parlamento, três modelos de governo, coalizões, ministérios, delegação, oposição ativa e promessas persistentes. |
| M2 | Rotas comerciais temporizadas, reservas nacionais, infraestrutura, tecnologia e poder militar abstrato. |
| M3 | Eventos, notícias, histórico, relatório ideológico e governamental, refinamento e validação. |

O MVP mantém fronteiras fixas, jogador sem atributos pessoais fixos, liderança partidária permanente, campanha do jogador com mundo integralmente congelado, ausência de guerra e ausência de diplomacia formal. Rotas bilaterais simples não dependem de tratados. Poder militar é um indicador abstrato; não deve receber bônus econômicos artificiais para compensar a ausência de guerra.

A exclusão dos tratados comerciais formais, sanções e alianças é a interpretação registrada no GDD §18.2 e reiterada pelos documentos posteriores. Não confundir a antiga proposta de incluir diplomacia no MVP com a baseline atual. Uma eventual antecipação exige decisão expressa e revisão dos documentos.

## 3. Classificação e prioridade

Todos os itens F abaixo começam com estado **ADIADO**. Os itens E são experimentos opcionais, também não autorizados. As prioridades são recomendações de design, não urgência de desenvolvimento.

| Campo | Significado |
|---|---|
| A | Forte aderência ao núcleo político/geopolítico ou alto benefício de qualidade de vida. Avaliar primeiro após o MVP. |
| B | Melhoria relevante, dependente de necessidade demonstrada em partidas ou de outra expansão. |
| C | Ideia de longo prazo, grande incerteza, alto custo ou benefício ainda não demonstrado. |
| Baixa / Média / Alta / Muito alta | Complexidade relativa incluindo regras, IA, UI, persistência, testes e balanceamento; não equivale a horas. |
| Dependências | Marcos e itens que precisam estar estáveis antes de avaliar a expansão. |
| Aceitação | Condição mínima para considerar uma implementação futura concluída; não substitui especificação técnica. |

Estados permitidos para manutenção: ADIADO, EM AVALIAÇÃO, APROVADO, PLANEJADO, EM IMPLEMENTAÇÃO, VALIDADO, DESCARTADO. Aprovação e planejamento devem ocorrer antes de qualquer código. IDs são estáveis; não reutilizar IDs removidos.

## 4. Diplomacia e geopolítica

Esta é a primeira grande família de expansões recomendada após o MVP. O objetivo é dar utilidade concreta às relações internacionais e à defesa abstrata, sem exigir guerras.

| ID | Funcionalidade | Prioridade / custo | Dependências |
|---|---|---|---|
| F-DIP-01 | Relações bilaterais e pessoais entre governantes | A / Média | M3 |
| F-DIP-02 | Propostas diplomáticas e acordos comerciais formais | A / Alta | F-DIP-01, M2 |
| F-DIP-03 | Cooperação econômica e científica | A / Média | F-DIP-02, tecnologia |
| F-DIP-04 | Alianças militares abstratas e dissuasão | B / Média | F-DIP-02, defesa |
| F-DIP-05 | Sanções, restrições e embargos | A / Alta | F-DIP-02, comércio estável |
| F-DIP-06 | Exigências, influência e confiabilidade internacional | B / Alta | F-DIP-01, 02, 05 |
| F-DIP-07 | Organizações e tratados multilaterais | C / Muito alta | F-DIP-02–06 |
| F-DIP-08 | Transferência consensual de territórios | C / Muito alta | F-DIP-02, F-TER-02, F-TER-03 |

### F-DIP-01 — Relações internacionais

Separar relação entre Estados de relação entre líderes. Utilizar uma escala bilateral de −100 a +100 como hipótese inicial, preservando continuidade institucional após eleições. Mostrar relações e seus motivos em um painel internacional. No MVP, as relações políticas domésticas entre personagens relevantes continuam no escopo; não dependem desta expansão.

Aceitação: alternância de governo não zera relações entre países; NPCs mantêm relações entre si; pontuações são limitadas, determinísticas e explicáveis. A interface não confunde amizade pessoal com tratado institucional.

### F-DIP-02 — Propostas e acordos comerciais

Começar com propostas bilaterais de acordo comercial, com aceitação ou recusa, duração e efeito mensurável sobre rotas existentes. Só depois de validar esse fluxo considerar múltiplas ofertas e contrapartidas: dinheiro, recursos, tratados e remoção de restrições. Contrapropostas devem ser predefinidas e limitadas. Não implementar transferência territorial nesta etapa.

Aceitação: apenas personagens com autoridade podem representar o país; ambos os participantes aceitam; benefícios, custos e compromissos são contabilizados uma única vez; acordos expiram e persistem corretamente no save; IA rejeita propostas inválidas ou desvantajosas segundo suas regras; repetir uma oferta recusada tem intervalo mínimo.

### F-DIP-03 — Cooperação econômica e científica

Reutilizar o contrato de tratados para ampliar rendimentos comerciais ou favorecer desenvolvimento científico. Definir bônus limitados e evitar efeitos acumulativos infinitos. Não criar organizações, mercados ou projetos de pesquisa individuais como dependência obrigatória.

Aceitação: benefícios bilaterais explícitos, sem duplicação ou arbitragem; vantagens desaparecem quando o tratado termina; países com capacidades diferentes podem encontrar acordos úteis sem que o mais forte aceite tudo.

### F-DIP-04 — Alianças militares abstratas

Representar compromisso e influência conjunta sem exércitos no mapa. Não somar integralmente o poder militar de todos os aliados. O valor do tratado deve ser limitado e compreensível mesmo sem combate.

Aceitação: alianças não garantem aceitação de exigências nem tornam defesa a estratégia dominante; custos de oportunidade mensuráveis; término e conflitos de compromisso validados. Não pressupõe guerra.

### F-DIP-05 — Sanções e embargos

Começar com restrição ou embargo comercial, aproveitando o motor de rotas. Suspensão de cooperação pode vir após tratados estáveis. Definir tratamento de rotas em trânsito, renovação, recursos já comprometidos e encerramento. Não alterar retroativamente transações concluídas.

Aceitação: efeitos atingem os países envolvidos sem criar ou apagar recursos indevidamente; aplicar uma sanção pode prejudicar o próprio país; IA consegue buscar parceiros alternativos; não há bloqueio permanente sem saída possível.

### F-DIP-06 — Exigências e reputação

Permitir solicitações diplomáticas limitadas a ações existentes: retirada de restrições, encerramento de tratados e mudanças em prioridades autorizadas. Aceitação por utilidade, necessidades, confiança, poder relativo e compromissos. Confiabilidade internacional decorre do histórico de acordos, não de uma moeda artificial de influência.

Aceitação: recusa é possível mesmo diante de potência maior; motivos são exibidos; repetição abusiva e ciclos de ameaças são limitados; pressão não substitui autoridade nem ignora requisitos de recursos. Exigências territoriais só após F-DIP-08.

### F-DIP-07 — Organizações internacionais

Avaliar blocos econômicos, científicos e militares multilaterais somente após tratados bilaterais funcionarem. Começar, se aprovado, com uma organização de propósito único, regras de entrada e saída e benefícios limitados. Não simular uma ONU completa.

Aceitação: regras de adesão, saída e compromissos concorrentes são claras; nenhum bônus é multiplicado por ciclos de alianças; IA sabe quando participar ou sair; saves antigos permanecem migráveis ou recebem política explícita de incompatibilidade.

### F-DIP-08 — Negociação territorial

Transferências voluntárias de províncias inteiras ou agrupamentos de territórios sem província. Proteger capitais, impedir venda integral do país e verificar continuidade territorial conforme regras futuras. Exige atualização atômica de proprietário, produção, divisão provincial, população e indicadores econômicos associados. Não implica guerra.

Aceitação: negociação só ocorre com consentimento e autoridade; nenhum hexágono tem dois donos; população e recursos não são duplicados; fronteiras e mapa são consistentes; falhas deixam o estado anterior intacto; salvar/carregar após transferência reproduz o mundo.

## 5. Mundo e território

| ID | Funcionalidade e limite inicial | Prioridade / custo | Dependências | Aceitação futura |
|---|---|---|---|---|
| F-MAP-01 | Mais tamanhos de mapa e configuração de países, água e limites provinciais; começar com um novo tamanho, não todos. | A / Média | M3, gerador P1 estável | Seeds reproduzíveis, fronteiras válidas, limites provinciais respeitados, desempenho e legibilidade medidos. |
| F-MAP-02 | Territórios ultramarinos iniciais; permitir componentes terrestres descontínuos do mesmo país. | B / Alta | F-MAP-01 | Ilhas e territórios isolados não violam regras de província; seleção e produção corretas. |
| F-MAP-03 | Histórico pré-partida gerado por simulação headless, não por milhares de anos de geologia. | C / Alta | M3, IA estável | Estado inicial reproduzível, diversidade maior que a geração direta e tempo de criação aceitável. |
| F-TER-01 | Capitais provinciais e identidade regional visual, sem gerenciamento de cidades. | B / Baixa | M3 | Marcadores localizados em território válido; nenhuma nova entidade ativa de cidade. |
| F-TER-02 | População e infraestrutura provinciais agregadas; PIB regional apenas se necessário. | B / Alta | M3, F-TER-01 opcional | Soma regional e territórios sem província reconciliam totais nacionais; nenhum cidadão individual. |
| F-TER-03 | Criar, dividir, unir e reorganizar províncias sem alterar fronteiras nacionais. | B / Alta | F-TER-02 | Contiguidade, limites e propriedade consistentes; distribuição de indicadores conservada. |
| F-TER-04 | Aprovação e tendências eleitorais regionais agregadas. | B / Alta | F-TER-02, M1 | Agregação eleitoral consistente; diferenças regionais geram decisões sem exigir campanha hexágono por hexágono. |

Os tamanhos 48 × 32 e 80 × 50 apareceram em discussões anteriores como exemplos; não são parâmetros aprovados para expansões. Medir custo do motor, tempo de geração, tamanho dos saves e facilidade de navegação antes de escolher limites. Aumentar o mapa não exige automaticamente mais complexidade por hexágono.

## 6. Política, eleições e personagens

| ID | Funcionalidade e limite inicial | Prioridade / custo | Dependências | Aceitação futura |
|---|---|---|---|---|
| F-ELE-01 | Delegação ou resolução rápida da campanha do jogador; preservar decisões relevantes. | A / Média | P3, M1, M3 | Mesmas regras eleitorais e recursos; opção manual permanece; mundo continua congelado conforme contrato. |
| F-ELE-02 | Variantes eleitorais: segundo turno e regras adicionais de representação, uma por vez. | B / Alta | M1 | Votos e cadeiras válidos, empates resolvidos, continuidade após derrota, testes para cada regime. |
| F-ELE-03 | Debates com maior variedade de temas e respostas predefinidas. | B / Média | P3, M3 | Nenhuma resposta dominante em todos os cenários; custo de energia e preparação continuam relevantes. |
| F-ELE-04 | Campanhas regionais agregadas, sem simulação individual de eleitores ou equipes locais. | C / Alta | F-TER-04 | Efeitos nacionais e regionais coerentes; ganho de variedade justifica o tempo adicional de campanha. |
| F-POL-01 | Transformações constitucionais mais profundas e novas regras de alternância. | A / Alta | M1 | Autoridade validada, transições de governo e calendário consistentes; liderança partidária do jogador protegida. |
| F-POL-02 | Regimes adicionais: sistemas mistos, monarquias, partido único e regimes militares. Avaliar separadamente. | B / Muito alta | F-POL-01 | Cada modelo tem ciclo jogável de acesso e perda de poder; não exige novo motor; incompatibilidades com o porto seguro partidário resolvidas antes. |
| F-POL-03 | Grupos de interesse agregados (setores econômicos e organizações sociais). | B / Alta | M1, M3 | Poucos grupos com demandas observáveis; não duplicar apoio popular e partidário; IA reage de forma coerente. |
| F-POL-04 | Corrupção e escândalos com efeitos sobre confiança e instituições. | C / Alta | M1, M3 | Eventos têm causas e consequências verificáveis; não obrigam a simular indivíduos ou processos judiciais. |
| F-POL-05 | Golpes, revoluções e rupturas institucionais. | C / Muito alta | F-POL-01, F-POL-02, eventos | Transições preservam continuidade jogável e estado válido; não introduzir combate implicitamente. |
| F-NPC-01 | Evolução gradual das ideologias dos NPCs e dos partidos. | B / Alta | M1, M3, IA validada | Mudanças explicáveis e limitadas, sem oscilações arbitrárias; perfil retrospectivo do jogador permanece separado. |
| F-NPC-02 | Memória simplificada de favores, compromissos e relações. | B / Média | M3, F-DIP-02 para memória internacional | Histórico limitado, efeitos não duplicados e motivo de decisão visível. |
| F-NPC-03 | Sucessão e renovação de personagens; aposentadoria/envelhecimento apenas se útil. | C / Alta | M1, M3 | Cargos não ficam sem titular indevidamente; sucessão não elimina liderança permanente do jogador; sem simulação de vida. |
| F-NPC-04 | Atributos adicionais dos NPCs (liderança, experiência, integridade, temperamento). | C / Média | M3, necessidade demonstrada | Cada atributo possui efeito distinto e testável, sem redundância com competência, carisma, diplomacia, ambição e pragmatismo. |
| E-NPC-01 | Reavaliar a antiga ideia de atributos fixos e desbloqueios para o jogador. | C / Alta | M3, aprovação explícita para mudar GDD | Só considerar se resolver problema comprovado; preservar decisões livres e relatório ideológico retrospectivo. Não é autorização para RPG. |

Regras de proteção: o jogador não perde a liderança formal do próprio partido; não há cargos municipais ou estaduais; perder eleições não termina a partida; perfis ideológicos descrevem ações do governo fictício, não a identidade política pessoal do usuário. Regras de campanha atuais e requisitos de preparação/autoridade permanecem até mudança explícita.

## 7. Economia, população e desenvolvimento

| ID | Funcionalidade e limite inicial | Prioridade / custo | Dependências | Aceitação futura |
|---|---|---|---|---|
| F-ECO-01 | Tributação mais detalhada, começando por duas ou três categorias com função distinta. | B / Alta | P2, M3, validação fiscal | Receita reconciliada, efeitos compreensíveis, sem estratégia de imposto dominante. |
| F-ECO-02 | Crises de crédito, renegociação e reestruturação de dívida. | B / Alta | P2, M3 | Dívidas não desaparecem sem transação definida; crises oferecem caminho de recuperação; sem mercado de títulos individual. |
| F-ECO-03 | Mercado internacional de alimentos e materiais com preços variáveis. | C / Muito alta | M2, F-DIP-02, F-DIP-05 | Conservação física, preços limitados e não negativos, ausência de arbitragem infinita; comprovar ganho frente às rotas fixas. |
| F-ECO-04 | Moedas nacionais e câmbio. | C / Muito alta | F-ECO-03, economia estável | Unidades e conversões explícitas; nenhuma criação indevida de dinheiro; impacto estratégico claro. |
| F-POP-01 | Separar crescimento demográfico em natalidade e mortalidade agregadas. | C / Média | P2, M3 | Taxas compatíveis e população não negativa; valor de jogabilidade demonstrado. |
| F-POP-02 | Migração internacional agregada. | B / Alta | P2, F-DIP-01 | Fluxos conservam população mundial exceto nascimentos e mortes; mudanças econômicas e alimentares coerentes. |
| F-INF-01 | Especializações de infraestrutura (por exemplo, logística ou serviços). | C / Alta | M2 | Mais escolhas estratégicas sem obras individuais; custos de manutenção e retornos decrescentes. |
| F-TEC-01 | Projetos científicos específicos dentro das três áreas existentes. | B / Média | M2 | Custos, duração e efeitos claros; não criar árvore tecnológica histórica gigantesca. |
| F-TEC-02 | Transferência tecnológica entre países. | B / Alta | F-DIP-03, M2 | Custos e ganhos bilaterais limitados, sem multiplicação infinita de conhecimento por acordos repetidos. |
| F-COM-01 | Refinar rotas por distância, disponibilidade de acesso marítimo ou terrestre. | B / Média | M2, F-MAP-01 opcional | Cálculo consistente, interface transparente; sem veículos ou pathfinding físico obrigatório. |

Alimentos e materiais continuam sendo os dois recursos físicos centrais. Energia, dinheiro e indicadores econômicos não devem virar dezenas de commodities sem justificativa. O mercado dinâmico e as moedas não são requisitos para a diplomacia inicial.

## 8. Defesa e guerras (visão de longo prazo)

| ID | Funcionalidade | Prioridade / custo | Dependências |
|---|---|---|---|
| F-MIL-01 | Mobilização e prontidão militar com efeitos próprios | C / Alta | M2, F-DIP-04 |
| F-MIL-02 | Conflitos armados abstratos entre Estados | C / Muito alta | F-DIP-04–06, F-TER-02–03, F-DIP-08 |
| F-MIL-03 | Ocupação e acordos de paz com alterações territoriais | C / Muito alta | F-MIL-02, F-DIP-08 |
| F-MIL-04 | Frentes estratégicas e logística agregada | C / Muito alta | F-MIL-02–03 |

Não há decisão aprovada sobre o modelo de combate. A recomendação para avaliação futura é comparar resolução abstrata e controle estratégico de objetivos antes de considerar unidades táticas. Não desenvolver um segundo jogo de combate dentro do simulador político.

Antes de aprovar guerras, escrever uma especificação própria que trate objetivo, início e encerramento, custo, relação com economia e política, autoridade, consequências territoriais, IA, estado de ocupação e caminhos de recuperação. Começar por cenários fechados e testes headless. Nenhum combate deve ser ativado simplesmente porque um indicador militar existe.

Aceitação mínima: conflitos podem terminar; custos e perdas são contabilizados; ocupação não é confundida com propriedade definitiva; fronteiras e população permanecem consistentes; NPCs conseguem agir sem intervenção humana; não há vitória automática de quem maximiza um único índice. Movimentação individual de tropas e combate tático ficam como ideias não aprovadas, não como pré-requisitos.

## 9. Inteligência artificial, eventos e experiência

| ID | Funcionalidade e limite inicial | Prioridade / custo | Dependências | Aceitação futura |
|---|---|---|---|---|
| F-AI-01 | Planejamento estratégico por etapas, com poucos objetivos e ações encadeadas. | B / Alta | M3 | Melhor resultado em cenários de teste frente à Utility AI básica; decisão rastreável; custo de processamento medido. |
| F-AI-02 | Histórico resumido de resultados de governos para ajustar prioridades. | B / Alta | M3, F-NPC-02 opcional | Sem aprendizado externo ou ML; comportamento reproduzível; não tornar todos os NPCs iguais. |
| F-AI-03 | IA para cada expansão diplomática, territorial ou militar. | A / variável | Expansão respectiva | NPCs usam as mesmas validações do jogador; não há expansão exclusiva de jogador por padrão. |
| F-EVT-01 | Cadeias narrativas de eventos e consequências duradouras. | B / Média | M3 | Causas e condições rastreáveis; sem repetição excessiva ou penalidades infinitas. |
| F-EVT-02 | Pandemias com propagação geográfica agregada. | C / Alta | F-TER-02, M3 | Propagação testável, recuperação possível, sem indivíduos; não confundir com surtos abstratos do MVP. |
| F-EVT-03 | Separatismo e guerras civis como eventos políticos avançados. | C / Muito alta | F-POL-05, F-TER-04, F-MIL-02 se houver combate | Consequências territoriais e políticas explícitas; não ativar mecânicas de combate não aprovadas. |
| F-DIP-09 | Espionagem abstrata e informação imperfeita entre países. | C / Alta | F-DIP-01, M3 | Informação útil para decisões, custo e risco limitados; não criar agentes individuais ou minijogo obrigatório. |
| E-UX-01 | Comparação de mandatos, filtros de histórico e gráficos adicionais. | B / Baixa | M3 | Necessidade observada em partidas; gráficos derivados de dados já existentes. |
| E-UX-02 | Perfis de dificuldade e cenários personalizados de balanceamento. | B / Média | M3, runner de simulação | Configurações versionadas e salvas; alterações não quebram replay nem exigem interface de edição irrestrita. |

Os itens E-UX são propostas adicionais deste backlog, não decisões previamente aprovadas. Ferramentas básicas de depuração, testes headless, métricas de simulação e central de notícias já pertencem aos marcos existentes e não devem ser adiadas por esta tabela.

## 10. Sequência recomendada após M3

A sequência abaixo é uma hipótese de avaliação, não uma promessa de versão ou prazo. A necessidade encontrada nas partidas tem precedência sobre a ordem proposta.

| Onda | Itens candidatos | Razão para avaliar |
|---|---|---|
| F1 — Diplomacia bilateral | F-DIP-01 → 02 → 03 e 05, acompanhados de F-AI-03 | Recuperar o diferencial geopolítico usando comércio e tecnologia existentes. |
| F2 — Influência e experiência política | F-DIP-04 e 06, F-ELE-01, F-POL-01 | Dar função à defesa e reduzir repetição eleitoral; aprofundar decisões institucionais. |
| F3 — Variedade de mundos e política | F-MAP-01, F-ELE-02/03, F-NPC-01/02, F-POL-02/03 | Aumentar variedade de partidas após validar o núcleo. Selecionar apenas os itens com demanda real. |
| F4 — Território e integração | F-TER-01–04 conforme dependências, F-DIP-08 | Preparar fronteiras dinâmicas consensuais e dados regionais conservados. |
| F5 — Expansões de alto risco | F-MIL-01–04, F-DIP-07/09, F-ECO-03/04, F-POL-05, F-EVT-03 | Somente com especificações próprias e justificativa clara. Podem nunca ser necessárias. |

F1–F5 são rótulos de ondas de avaliação, não marcos do roadmap atual. Itens não citados na tabela continuam disponíveis para avaliação independente conforme suas dependências. Qualidade de vida pode ser priorizada antes de diplomacia se campanhas ou menus estiverem prejudicando a diversão. Não iniciar todas as funcionalidades de uma onda em paralelo.

Dependências críticas: relações → propostas → cooperação/restrições → influência; população provincial e reorganização → transferência territorial → conflitos e ocupação. Não tornar guerra pré-requisito da diplomacia. Não tornar mercado dinâmico pré-requisito de rotas ou tratados comerciais.

## 11. Pendências do MVP que não são expansões

Estas pendências estão no `ROADMAP.md` §14 e no `BALANCING.md` §§16–18. Devem ser resolvidas nos respectivos marcos, não empurradas para depois do MVP. A lista é um índice de riscos, não uma segunda fonte de coeficientes.

| ID | Pendência / risco | Marco responsável | Critério de resolução |
|---|---|---|---|
| R-01 | Versões do Node, dependências, scripts e ambiente | P1.0 | Build, lint, typecheck e teste executados; lockfile versionado. |
| R-02 | Geometria, PRNG, água e limites provinciais | P1.1 | Gerador reproduzível e invariantes verificadas com múltiplas seeds. |
| R-03 | Calendário, escala de tempo, aba oculta e persistência | P1.3 | Relógio consistente; save/load não modifica o resultado das decisões. |
| R-04 | Crescimento populacional e cobertura alimentar de longo prazo sem comércio | P2; reavaliar M2 | Verificar cenários headless e alternativas de recuperação; sem inventar importações em P2. |
| R-05 | Dívida de longo prazo, juros não pagos e sustentabilidade fiscal | P2 | Fechamento contábil correto e crises recuperáveis em experimentos; revisar a deterioração observada na simulação preliminar do BALANCING §17. |
| R-06 | PIB per capita, inflação e sensibilidade das fórmulas | P2 | Trajetórias coerentes em cenários contrastantes; sem NaN, crescimento explosivo ou estabilidade artificial. |
| R-07 | Campanha dominante, pesos eleitorais, histórico, apuração e empate | P3 | Comparar estratégias e candidatos sob seeds controladas; votos válidos e regras iguais. |
| R-08 | Regras dos regimes, coalizões, limites de mandato, promessas interrompidas e delegação | M1 | Permissões explícitas, continuidade política e avaliação correta de compromissos. |
| R-09 | Reservas, duração, compensação e rendimento de comércio | M2 | Conservação de recursos, concorrência por reservas e ausência de arbitragem. |
| R-10 | Manutenção tecnológica e utilidade da defesa abstrata | M2 | Investimento tem custo de oportunidade, efeitos justificáveis e limites; sem inventar guerra ou bônus para forçar utilidade. |
| R-11 | Frequência de crises, ritmo do jogo, relatório e repetitividade | M3 | Partidas completas, notícias compreensíveis, histórico coerente e relatório baseado em decisões efetivas. |
| R-12 | Desempenho e necessidade de Web Worker | A partir de P2, por medição | Comparar responsividade e tempo de tick; migrar execução apenas se necessário; mesma sequência determinística de resultados. |

Os ensaios preliminares em Python foram complementados pela matriz pareada do motor TypeScript na P2-08. R-04 e R-05 seguem em acompanhamento. A evidência de balanceamento vem de várias seeds, com choques controlados e horizontes distintos.

**Após o encerramento da P2.** O proprietário concluiu a revisão e aprovou o marco. Os itens abaixo ficam registrados para avaliação futura.

- **P3.** Verificar se a vantagem de juros baixos com estímulo permanente persiste na prática. Acompanhar como inflação, emprego e renda de políticas econômicas são percebidos durante mandatos e eleições. O horizonte experimental de quatro anos serve de referência.
- **Fiscal.** Acompanhar dívida acumulada e sustentabilidade depois da recuperação, inclusive a exposição a cortes persistentes no perfil estático de 24%. A exigência de seis meses para expansão fica como variante experimental.
- **M2.** Acompanhar o abastecimento com instrumentos de oferta. O coeficiente demográfico de 2,2 teve efeito modesto sobre cobertura em partidas normais. A capacidade fixa de produção ainda limita a recuperação de escassez sintética.

- **Persistência.** Saves incompatíveis continuam identificados e preservados. Uma eventual migração exige contrato, implementação e verificação próprios.
- **Desempenho.** Web Workers ficam adiados. Reavaliar se medições de futuros marcos mostrarem necessidade.

[Evidências e alternativas](BALANCING.md#179-p2-08--calibração-integrada)

## 12. Fora da direção atual

Estes itens não são simplesmente adiados para a próxima versão. Foram descartados ou contradizem as restrições do projeto. Só reconsiderar mediante mudança explícita de visão, não por decisão técnica de um agente.

| Área | Exclusões |
|---|---|
| Plataforma | Multiplayer, backend obrigatório, serviços externos, autenticação online, telemetria, monetização obrigatória e deploy como requisito. |
| IA | IA generativa, APIs de modelos de linguagem, machine learning como motor de decisões, interpretação de argumentos livres e notícias geradas externamente. |
| Personagem | Simulador de vida pessoal, família, patrimônio pessoal e carreira profissional; cargos municipais ou estaduais. |
| Economia e população | Cidadãos, empresas ou bancos individuais; bolsa de valores; cadeias industriais detalhadas e dezenas de produtos. |
| Território | Gerenciamento de cidades, escolas, hospitais, minas e fazendas individuais; obras e estradas hexágono por hexágono. |
| Logística | Caminhões, navios e trens individuais com gerenciamento obrigatório. |
| Tecnologia | Árvore histórica extensa e pesquisa de tecnologias já estabelecidas no mundo contemporâneo. |
| Instituições | Burocracia individualizada e simulação judicial detalhada. |

Suporte móvel, parlamentares individuais, cultura/idiomas detalhados, clima e estações são ideias não priorizadas e sem especificação aprovada. Não confundir com os eventos climáticos abstratos, a representação parlamentar agregada ou a identidade visual de países que já pertencem ao design atual. Clima/estações foram descartados na revisão do escopo inicial; não constituem compromisso futuro. Parlamentares individuais só poderiam ser reconsiderados se a agregação se provasse insuficiente, o que não foi demonstrado.

## 13. Processo para aprovar uma expansão

### 13.1. Gate de maturidade

Por padrão, avaliar funcionalidades futuras somente depois de M3 validado pelos critérios do `ROADMAP.md` e do GDD. Isso inclui jogar ciclos eleitorais completos com vitória e derrota, verificar salvamento/reprodução, executar testes do motor e observar estabilidade econômica, política e comercial. Não exigir números perfeitos, mas não expandir enquanto falhas críticas impedem jogar.

Uma exceção antes de M3 exige decisão expressa do proprietário, justificativa, redução ou troca de escopo equivalente quando apropriado e atualização dos documentos. Não tratar a prioridade A como exceção automática.

### 13.2. Checklist de avaliação

- [ ] Problema ou oportunidade observado em partidas reais, não apenas hipótese de realismo.
- [ ] Benefício direto para uma decisão do jogador ou para a variedade de histórias do mundo.
- [ ] Alternativa mais simples avaliada e dependências identificadas.
- [ ] Regras e limites compreensíveis, incluindo permissões, efeitos e condições de saída.
- [ ] Impactos sobre economia, política, IA, eventos, relógio e persistência analisados.
- [ ] Contabilidade, invariantes, testes determinísticos e casos extremos definidos.
- [ ] Comportamento de NPCs e interface mínima incluídos no escopo da expansão.
- [ ] Estratégia de save versionado, migração ou incompatibilidade documentada.
- [ ] Plano de balanceamento com baseline, seeds compartilhadas, métricas e comparação de estratégias.
- [ ] Proprietário aprova a mudança e roadmap recebe tarefas pequenas e testáveis.

Se dois itens resolvem o mesmo problema, preferir o menor. Se a expansão não melhorar a experiência, reduzir ou remover. Uma alteração na fórmula existente é uma tarefa de balanceamento, não necessariamente uma nova funcionalidade.

### 13.3. Modelo para registrar uma nova ideia

```markdown
### F-AREA-NN — Nome
- Estado: ADIADO
- Origem: conversa, partida, teste ou decisão do proprietário
- Problema observado:
- Benefício para o jogador:
- Menor versão útil:
- Fora desta proposta:
- Prioridade / complexidade:
- Dependências e sistemas afetados:
- Regras, invariantes e riscos:
- Critérios de aceitação:
- Estratégia de testes e balanceamento:
- Impacto em saves:
- Decisão do proprietário: pendente
- Tarefas no roadmap: nenhuma
```

### 13.4. Regra de execução para agentes

Ao iniciar uma tarefa, ler o GDD, arquitetura, roadmap e as partes relevantes do balanceamento. Consultar o backlog para verificar exclusões e dependências, não para escolher trabalho autônomo. Implementar apenas a tarefa do marco ativo. Registrar ideias descobertas durante desenvolvimento como itens adiados; não incluí-las na mesma alteração sem autorização.

Ao aprovar uma expansão, revisar GDD (regra e escopo), ARCHITECTURE (se houver impacto), ROADMAP (tarefas e critérios), BALANCING (fórmulas e experimentos) e este backlog (estado e referência). Atualizar AGENTS.md apenas se instruções permanentes mudarem. Nenhuma funcionalidade passa a existir só porque um documento foi atualizado.

## 14. Registro inicial de decisões

| Data | Decisão | Origem / status |
|---|---|---|
| 08/12/2026 | Preservar ideias retiradas do MVP sem autorizar implementação. | Solicitação do proprietário e GDD §17. |
| 08/12/2026 | Diplomacia formal, fronteiras dinâmicas e guerras permanecem futuras. | Baseline dos quatro documentos anteriores. |
| 08/12/2026 | Priorizar avaliação da diplomacia bilateral após M3; guerras por último. | Recomendação de organização deste backlog, a validar. |
| 08/12/2026 | Separar riscos do MVP de funcionalidades futuras. | Proposta deste documento, baseada no ROADMAP e BALANCING. |
| 08/12/2026 | React e TypeScript puro permanecem a base técnica. | Escolha do proprietário registrada em ARCHITECTURE.md. |

Nenhuma implementação foi realizada nesta etapa. Não houve inspeção do repositório remoto, teste de build ou validação dos custos das expansões. Prioridades, complexidades, ondas e critérios detalhados são propostas editoriais de planejamento, não aprovações do proprietário. Este documento não modifica os quatro documentos de referência.

**Próxima ação:** preparar `AGENTS.md` para orientar o Codex a respeitar o marco ativo e não antecipar itens deste backlog; depois, iniciar P1.0 conforme `ROADMAP.md`.
