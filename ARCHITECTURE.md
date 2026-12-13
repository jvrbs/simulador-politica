# Arquitetura técnica — Simulador de Nações

> Versão: 0.1.0 · 08/12/2026  
> Referência de design: `GDD.md` v0.1.0, especialmente §§ 2, 8, 12, 14–18.  
> Status. O proprietário aprovou a fundação P1 e o encerramento da P2. O motor TypeScript executa recursos, finanças, economia, demografia e decisões autônomas em fechamentos mensais determinísticos. A sessão serializa comandos e publica snapshots para o mapa Canvas 2D e o painel React. O IndexedDB guarda as partidas. A P3 é a próxima etapa e ainda não foi iniciada.
>
> Decisão do proprietário: React, interface dividida em componentes e motor TypeScript sem API de rede.

## 1. Objetivo e limites

Construir um jogo de estratégia política local, single-player, em um navegador desktop. A simulação é a fonte de verdade da partida; a interface apresenta seu estado e envia intenções do jogador. O motor roda sem DOM, React, Canvas, rede, IndexedDB ou relógio de parede. Deve ser possível executá-lo em testes Node.js com a mesma seed e sequência de comandos usadas pelo navegador.

O GDD define **o que** o jogo faz, e este documento define **como** implementá-lo. Em caso de divergência sobre escopo, prevalece o GDD, com a escolha de React aprovada posteriormente pelo proprietário. Fórmulas e constantes provisórias são registradas em `BALANCING.md`.

Não implementar em P1 todos os módulos listados para o MVP. Não implementar diplomacia formal, sanções, alianças, guerras, alterações territoriais, simulação regional ativa ou atributos fixos do jogador no MVP, conforme a baseline do GDD. Comércio bilateral básico por rotas entra em M2. Províncias são passivas, fronteiras fixas e o exército é abstrato. A campanha do jogador congela o mundo integralmente.

## 2. Stack e decisões de arquitetura

| Tecnologia | Papel | Quando |
| --- | --- | --- |
| TypeScript (`strict`) | Motor, modelos, contratos e UI | P1 |
| React (componentes funcionais e hooks) | Interface | P1 |
| Vite | Servidor de desenvolvimento local e build estático | P1 |
| Canvas 2D | Mapa hexagonal e interação espacial | P1 |
| CSS Modules + CSS global mínimo | Estilos, tokens e layout | P1 |
| IndexedDB nativo | Persistência local assíncrona pelo repositório e pela interface de slots | P1.3-04 e P1.3-05 |
| Vitest | Testes unitários e de integração headless | P1 |
| ESLint | Qualidade e regras de dependência | P1 |
| Web Worker dedicado | Executar motor fora da thread da UI | Somente após medir necessidade, a partir de P2 |
| Git + npm | Versionamento e dependências | P1 |

Usar versões estáveis compatíveis entre si no bootstrap real, registrar a versão do Node e commitar `package-lock.json`. Não fixamos versões não instaladas neste documento. A aplicação é servida em localhost no desenvolvimento; Vite não é um backend de regras do jogo. Build estático pode ser servido localmente sem internet, depois de instaladas as dependências. Não depender de abrir `index.html` por `file://`. Sem telemetria, CDN, chamadas HTTP de negócio, chaves, autenticação, contas, APIs externas ou multiplayer.

**Estilo arquitetural:** monólito modular, com separação de domínio, aplicação, infraestrutura de navegador e apresentação. Inspiração em arquitetura hexagonal apenas nas fronteiras que importam, sem reproduzir camadas Java para cada entidade. Sem ECS, motor físico, WebGL, Redux, Next.js, microsserviços, ORM ou framework de injeção de dependências no início. Não há benefício em tratar cada hexágono como agente ativo.

## 3. Visão geral e dependências

```mermaid
flowchart TD
    UI[UI: React e Canvas] --> APP[Aplicação: GameSession e store]
    UI -->|App e GameFlow compõem| LOCAL[Infraestrutura: adaptadores do navegador]
    UI -->|tipos e consultas puras| CORE[Motor TypeScript]
    APP --> PORT[Aplicação: EnginePort]
    CLOCK[Aplicação: relógio] -->|advance-days| APP
    SAVES[Aplicação: coordenação de saves] -->|exportação em fila| APP
    SAVES --> REPO[Aplicação: SaveRepository]
    UI --> CLOCK
    UI --> SAVES
    PORT -->|tipos| CORE
    LOCAL -->|implementa| PORT
    LOCAL -->|implementa| REPO
    LOCAL --> CORE
```

As setas mostram as dependências principais. A sessão chama o adaptador pela porta e publica respostas e snapshots para a UI. O relógio recebe medição monotônica, agendamento e visibilidade por um adaptador do navegador. O repositório IndexedDB implementa o contrato de saves da aplicação. Um eventual Worker hospedará o mesmo motor.

| Camada | Responsabilidade | Não faz |
| --- | --- | --- |
| `engine` | Estado autoritativo, regras, geração, ticks, IA, validação, comandos e eventos | React, DOM, timers reais, armazenamento ou rede |
| `application` | Coordenar sessão, fila de comandos, relógio real, projeções para UI, pausas e salvamento | Inventar regras econômicas ou políticas |
| `infrastructure` | Implementar porta de execução local/Worker, IndexedDB, integração com navegador | Decidir resultados de eleições ou mutar regras |
| `ui` | Exibir snapshots, capturar interações, selecionar ações, Canvas e estado visual | Alterar diretamente países, tesouro, campanha ou RNG |

`main.tsx` monta `App`, que é responsável pelo repositório compartilhado. `gameFlow.ts` compõe e descarta a sessão e o relógio. O motor importa somente módulos internos. Sistemas futuros terão uma ordem de execução definida pelo orquestrador. Preferir funções e tipos de dados a heranças e singletons.

## 4. Estrutura do repositório

A árvore abaixo combina a estrutura da fundação P1 com os módulos planejados. Os marcadores entre colchetes indicam etapas futuras. A estrutura atual está no [README.md](README.md#estrutura-atual).

```text
simulador-de-nacoes/
├── GDD.md
├── ARCHITECTURE.md
├── README.md
├── ROADMAP.md
├── BALANCING.md
├── BACKLOG.md
├── AGENTS.md
├── package.json
├── package-lock.json
├── index.html
├── vite.config.ts
├── tsconfig*.json
├── eslint.config.*
├── src/
│   ├── main.tsx                  # montagem React
│   ├── engine/
│   │   ├── model/                # ids, estado e tipos de domínio
│   │   ├── core/                 # GameEngine, comandos e calendário lógico
│   │   ├── config/               # regras e coeficientes por versão
│   │   ├── random/               # RNG com seed e estado serializável
│   │   ├── world/                # geração, hexágonos e províncias
│   │   ├── actions/              # [P2+] catálogo, handlers e validação
│   │   ├── events/               # [futuro] eventos estruturados
│   │   ├── systems/
│   │   │   ├── resources/        # [P2] produção e consumo
│   │   │   ├── economy/          # [P2] orçamento e economia
│   │   │   ├── population/       # [P2] demografia agregada
│   │   │   ├── politics/         # [P3/M1] partidos e autoridade
│   │   │   ├── elections/        # [P3] máquina de estados própria
│   │   │   ├── trade/            # [M2] rotas comerciais
│   │   │   ├── infrastructure/   # [M2] índice agregado
│   │   │   ├── technology/       # [M2]
│   │   │   ├── defense/          # [M2] sem combate
│   │   │   └── legacy/           # [M3] relatório de mandato
│   │   ├── ai/                   # [P2+] Utility AI
│   │   └── selectors/            # consultas e indicadores derivados
│   ├── application/
│   │   ├── ports/                # EnginePort e SaveRepository
│   │   ├── session/              # GameSession e fila de operações
│   │   ├── clock/                # relógio da aplicação e velocidades
│   │   ├── store/                # snapshot imutável para React
│   │   └── saves/                # coordenação, envelopes e compatibilidade
│   ├── infrastructure/
│   │   ├── engine/               # LocalEngineAdapter
│   │   ├── clock/                # tempo monotônico e visibilidade no navegador
│   │   ├── persistence/          # adaptador de partidas no IndexedDB
│   │   └── worker/               # [opt] protocolo e worker dedicado
│   └── ui/
│       ├── App.tsx
│       ├── gameFlow.ts           # composição da sessão e navegação
│       ├── hooks/                # useGameSessionSnapshot
│       ├── screens/
│       │   ├── MainMenu.tsx
│       │   ├── NewGame.tsx
│       │   ├── GameShell.tsx
│       │   ├── WorldScreen.tsx
│       │   ├── LoadGame.tsx
│       │   └── ElectionScreen/   # [P3]
│       ├── features/
│       │   ├── map/              # MapCanvas, hexLayout, camera, renderer
│       │   ├── country/          # CountryPanel e seleção
│       │   ├── saves/           # slots, salvamento e confirmações
│       │   ├── time/            # data mundial e controles de tempo
│       │   ├── economy/          # [P2]
│       │   ├── politics/         # [P3/M1]
│       │   ├── elections/        # [P3]
│       │   ├── trade/            # [M2]
│       │   └── news/             # [M3]
│       ├── components/          # Button, Modal, Meter, Panel etc.
│       └── styles/              # tokens.css, global.css
└── tests/
    ├── engine/                  # regras e invariantes
    ├── integration/             # sessão e navegação; saves em P1.3
    ├── ui/                      # testes de interface e fixtures de navegador
    └── scenarios/               # simulação headless de longo prazo
```

Arquivos pequenos podem começar juntos; dividir quando houver responsabilidade distinta, não por quantidade arbitrária de linhas. Não criar `Service`, `Repository`, `DTO`, `Controller` para cada entidade. Repositório se justifica na persistência de saves; porta se justifica na mudança de ambiente de execução.

## 5. Modelo de dados do motor

Dados serializáveis, sem métodos de classe no estado salvo, referências circulares ou objetos DOM. IDs opacos e estáveis, relações por ID e índices derivados reconstruíveis. Evitar números formatados como strings. Datas do jogo são valores do calendário lógico, não `new Date()` do computador. Preferir objetos e arrays simples; `Record` para entidades com acesso por ID. TypeScript verifica tipos em compilação, mas dados carregados exigem validação em runtime.

### 5.1 Entidades e propriedade dos dados

| Entidade | Dados autoritativos mínimos | Marco |
| --- | --- | --- |
| GameState | versão do schema, seed, configuração efetiva, RNG, dia lógico, revisão, mundo, país escolhido, estados nacionais e último fechamento | P1.2–P2 |
| WorldMap/HexTile | dimensões, q/r, tipo, countryId, provinceId | P1 |
| Country | id, nome, cor e capital | P1 |
| CountryNationalState | economia, finanças públicas, demografia, indicadores sociais, desenvolvimento e percepção pública por CountryId | P2 |
| Province | id, nome, countryId; associação derivada dos tiles | P1 |
| Player | actorId, countryId, partyId, quando essas entidades existirem | P3; seleção em P1 |
| PoliticalActor | id, país, partido; perfil e objetivos apenas para NPCs | P2/P3 |
| Party | id, líder, ideologia, popularidade, cadeiras e coesão quando aplicável | P3/M1 |
| Government | ocupantes de cargos, mandatos, delegação, orçamento e regras | P3/M1 |
| Election | participantes, fase, semana, recursos, pesquisas, debates, resultado | P3 |
| Promise | meta, métrica, prazo, responsável e status de avaliação/consumo | M1 |
| Policy | definição de catálogo, alvo, vigência e parâmetros | P2+ |
| TradeRoute | origem/destino, tipo, ciclo, vencimento, rendimento, status | M2 |
| GameEvent | id, tipo, dia, dados, importância e referência de origem | Futuro |
| TermRecord | início/fim, indicadores e decisões atribuíveis ao jogador | P3/M3 |

O ocupante de um cargo é uma referência a um ator, não um segundo objeto de personagem. O líder do partido do jogador nunca é substituído. Cadeiras pertencem aos partidos, e apoio legislativo é calculado conforme a proposta. Não criar parlamentares individuais. PIB per capita, extensão territorial, contagem de terreno, disponibilidade de ações e qualidade de vida derivada são seletores, não cópias editáveis. A associação territorial canônica está no hexágono; listas de tiles por país/província podem ser índices reconstruídos após geração/carregamento. Nenhuma simulação econômica atualiza tiles individualmente.

### 5.2 Estado inicial e versão do schema

O contrato em `src/engine/model/game.ts` reutiliza `WorldState` de `model/world.ts` e `RandomState` de `random/random.ts`.

```ts
interface GameConfig {
  terrain: TerrainConfig
  provinceSize: ProvinceSize
  balance: BalanceConfig
}

interface GameState {
  schemaVersion: 8
  seed: string
  config: GameConfig
  rngState: RandomState
  day: number
  revision: number
  selectedPlayerCountryId: CountryId | null
  world: WorldState
  countryNationalStates: AllCountryNationalStates
  governors: Governors
  decisionJournal: DecisionJournal
  lastMonthlyClosing: MonthlyClosing | null
}
```

A partida nova começa em `day: 0` (01/01/2030), com revisão `0` e `selectedPlayerCountryId: null`. O schema 2 da P1 acrescentou `day`, a fonte de verdade temporal. O schema 3 acrescentou a configuração de balanceamento e o dicionário nacional. O schema 4 incluiu o último fechamento mensal, que também serve de cursor. O schema 5 incluiu a qualidade de vida inicial e a evolução registrada no último fechamento. O schema 6 incluiu orientação econômica, cooldowns e contexto da orientação na última abertura mensal. O schema 7 acrescentou o elenco de governantes, suas prioridades, cursores e PRNGs. O schema 8 acrescenta o histórico econômico limitado e a última avaliação por governante. Cada chave do dicionário corresponde a um país existente na geografia. A data legível e os indicadores derivados são calculados para o snapshot.

A seed é a original, inclusive quando o gerador usa outro lote de terreno. `config.balance` registra os parâmetros nacionais efetivos. `balanceVersion: 4` identifica o contrato com os parâmetros fiscais e de evolução, incluindo os coeficientes de orientação. `initializationVersion: 2` identifica a checagem do limite populacional com demanda e produção quantizadas. A versão do domínio aleatório permanece 1. `config` registra as dimensões, os parâmetros de terreno e os limites provinciais efetivamente usados, a partir dos metadados próprios da geração bem-sucedida. Os padrões de mundo, terreno e províncias são congelados em runtime, incluindo `water` e `landTargets`. O estado do PRNG mantém os campos `algorithm`, `version` e `state` existentes.

Antes da escolha da nação, dia e revisão são zero. Depois da escolha, o ID deve existir no mundo. A revisão, descontadas a escolha e a contagem de ações do jogador, representa os avanços de calendário e deve estar entre `ceil(day / 31)` e `day`, inclusive. Cada contagem por ação deve ser compatível com a data da última aceitação e o intervalo mínimo. Na P2-06, a contagem da própria nação representa comandos públicos. As contagens estrangeiras representam decisões internas e são limitadas a uma aceitação por oportunidade mensal.

### 5.3 Unidades e precisão

O motor persiste dinheiro em milhares de unidades monetárias como inteiros seguros. A moeda universal fictícia tem o nome provisório Lúmen (LM). O PIB é real anual, com teto de 10¹² unidades internas. A população é armazenada em pessoas, de 1 a 10⁹, e o PIB per capita é derivado em LM por pessoa. Tributos e orçamento usam frações. Crescimento, inflação, desemprego e juros usam pontos percentuais. Índices sociais e tecnológicos vão de 0 a 100. A representação dos recursos físicos quando materializados usa milésimos inteiros. A P2-02 arredonda os fluxos de alimentos e o potencial material para milésimos inteiros em uma projeção de referência. A escala monetária, conversões e domínios ficam em `nationalUnits.ts` e `balance.ts`. Veja [BALANCING.md](BALANCING.md#3-convenções-e-funções-compartilhadas).

## 6. Motor e comandos

O motor encapsula uma única instância de estado. A interface e a IA não recebem uma referência mutável ao estado. Toda alteração passa por comandos validados ou por transições internas de tick. Preferir funções de regra pequenas, com entradas explícitas, e aplicar mudanças em sequência sob controle do orquestrador. É aceitável mutar o estado privado durante uma transição validada, mas não publicar referências internas nem deixar alterações parciais após falha.

### 6.1 Contrato do motor local

`src/engine/core/game.ts` expõe as fábricas síncronas de criação e restauração. Cada chamada bem-sucedida cria uma closure com estado próprio. As três operações públicas do motor acessam esse estado por meio da closure.

```ts
type GameCommand =
  | { readonly type: 'choose-country'; readonly countryId: CountryId }
  | { readonly type: 'advance-days'; readonly days: number }
  | EconomicActionCommand
type GameCreationResult =
  | { readonly ok: true; readonly engine: GameEngine }
  | Extract<GeographicWorldResult, { ok: false }>
  | { readonly ok: false; readonly stage: 'national'; readonly seed: string; readonly failure: NationalCreationFailure }

type CommandResult =
  | { readonly ok: true; readonly revision: number; readonly events: readonly []; readonly daysAdvanced?: number }
  | { readonly ok: false; readonly code: CommandErrorCode; readonly message: string; readonly revision: number; readonly remainingMonths?: number }

// Forma pública de GameEngine, inferida a partir da implementação.
interface GameEngine {
  dispatch(command: unknown): CommandResult
  getSnapshot(): GameSnapshot
  exportState(): GameState
}

// `config` é opcional. Cada opção omitida usa o padrão da sua etapa.
declare function createGame(seed: string, config?: Partial<GameConfig>): GameCreationResult
declare function restoreGame(input: unknown): GameRestoreResult
```

**Inicialização.** `createGame` usa `generateGeographicWorld`, que inclui a validação final do mundo. Falhas esperadas retornam o próprio resultado do gerador, com `ok: false`, `stage` e `failure`. As etapas são `territorial`, `provincial`, `identities` e `validation`. Seus detalhes preservam os lotes, as causas ou os erros de validação disponíveis. Depois da geografia, o motor valida a configuração nacional, reutiliza as estatísticas territoriais para inicializar cada país e deriva os indicadores. A etapa `national` retorna caminho de configuração ou ID do país quando há falha esperada. A criação publica o primeiro snapshot, de revisão zero, após montar todo o estado. Exceções inesperadas propagam ao chamador.

**Restauração.** `restoreGame(input)` chama `validateGameState`, em `src/engine/core/gameStateValidation.ts`. A validação constrói uma cópia independente do estado. O leitor da geografia compartilha as verificações de `validateWorld`, usa a configuração efetiva do save e entrega a cópia geográfica e os indicadores que calculou. Avisos geográficos válidos seguem no resultado. A validação compara os IDs dos estados nacionais e do último fechamento com os da geografia. Confere ano e mês pelo calendário. Confere o esforço fiscal pelo PIB de abertura e os fluxos de alimentos pela população de abertura. Concilia os saldos finais com o estado nacional e verifica a qualidade de vida com as variáveis finais e a cobertura realizada. A validação preserva as condições registradas e a referência inicial sem executar a evolução econômica, social ou demográfica. O motor abre esse estado validado e suas projeções, preservando os indicadores nacionais salvos independentemente da seed. População mínima de um milhão e cobertura mínima de 85% valem na geração, enquanto os estados salvos usam os domínios permanentes. O motor reconstrói os derivados e a data do dia salvo e mantém a independência entre instâncias.

**PRNG.** A expressão `createRandom(JSON.stringify(['simulation', 1, seed])).getState()` inicializa o estado da futura simulação sem avançá-lo. A tupla separa o domínio da simulação, a versão dessa derivação e a seed literal, inclusive quando ela contém delimitadores. A derivação mantém a possibilidade de colisões do hash de 32 bits do PRNG. A geração geográfica continua usando suas próprias sequências. A inicialização de cada país usa `JSON.stringify(['national-initialization', 1, seed, countryId])`. A versão nesse namespace controla os sorteios independentemente da versão do algoritmo de inicialização econômica. Essa sequência se encerra após montar os dados iniciais, e seu último contador fica fora do save. A sequência da simulação preserva o namespace e o contador original da P1.

Na restauração, `restoreRandom(rngState).getState()` valida o algoritmo, a versão e o contador sem sorteios. O contador pode corresponder a uma sequência já iniciada e tem precedência sobre a posição inicial derivada da seed.

**Comandos.** `GameCommand` descreve o payload que o chamador constrói. `dispatch` recebe `unknown` e exige um objeto com propriedades próprias de dados para `type` e o payload de cada comando. Para `choose-country`, o `countryId` deve ter prefixo `country:` e sufixo preenchido. Uma consulta ao dicionário confirma que o país existe. A escolha é definitiva e preserva o dia lógico. A inspeção visual de outros países pertence à interface.

Para `advance-days`, `days` deve ser um número inteiro seguro de 1 a 31. O motor exige que a nação já esteja escolhida e valida se o dia de destino é um inteiro seguro dentro do calendário. Também verifica se a próxima revisão é um inteiro seguro antes de preparar a transição.

| Código de rejeição | Condição |
| --- | --- |
| `invalid-command` | Estrutura inválida, `type` sem propriedade própria de dados textual ou campo obrigatório ausente como propriedade própria de dados. |
| `unknown-command` | Tipo textual fora do catálogo. |
| `invalid-country-id` | Identificador presente com formato inválido. |
| `country-not-found` | Identificador bem formado sem país correspondente. |
| `country-already-chosen` | Uma nação já foi escolhida, seja ela o destino do comando ou outro país existente. |
| `invalid-days` | Valor de `days` fora do contrato de inteiro seguro entre 1 e 31. |
| `country-not-chosen` | Um avanço foi solicitado antes da escolha da nação. |
| `day-limit-exceeded` | O dia de destino excede o calendário ou a faixa de inteiros seguros. |
| `revision-limit-exceeded` | A próxima revisão excede a faixa de inteiros seguros. |

**Atomicidade e revisão.** Após validar todo o comando, o motor prepara o novo estado e seu snapshot e troca o par em uma única atribuição síncrona. Cada comando aceito incrementa a revisão uma vez, inclusive um lote de 31 dias. Um avanço aceito retorna a quantidade efetiva em `daysAdvanced`, igual à solicitada nesta entrega. `events` é uma tupla vazia. Toda rejeição retorna código, mensagem e revisão atual, preservando o estado, o PRNG e a identidade do snapshot. Leituras, exportações, escolhas e avanços dispensam sorteios.

**Snapshots e exportação.** `GameSnapshot` oferece seed, `day`, `date`, revisão, país escolhido, `world`, `countryTerritorialStats`, `countryNationalStates`, `countryNationalIndicators`, `governors`, `decisionJournal` e `lastMonthlyClosing`, com leitura em todos os níveis. A geografia mantém a mesma referência. Os estados nacionais mudam no fechamento e em decisões sobre a própria nação. Dias sem fechamento reutilizam o dicionário nacional. Uma decisão preserva os dados e identidades dos outros países. A projeção do último fechamento é reutilizada entre meses. A data é derivada de `day` a cada publicação. `getSnapshot()` retorna a mesma referência até a próxima publicação. `exportState()` faz uma cópia dos campos autoritativos, incluindo a configuração e os estados nacionais. A data, as estatísticas territoriais e os indicadores nacionais derivados são reconstruídos na abertura.

**Limites atuais.** A criação inicializa a economia na revisão zero. Cada escolha muda o país ativo e a revisão. Um avanço atualiza o dia e a revisão e aplica os fechamentos alcançados. O último fechamento guarda os dados históricos de abertura, fluxos físicos, lançamentos fiscais e qualidade de vida realizada. Saldo, valores não pagos, índices de financiamento e saldos resultantes são derivados do registro para leitura. O encerramento econômico, demográfico, social e de percepção no snapshot referencia os grupos atuais, que são os resultados do último fechamento nesta etapa. Infraestrutura e tecnologia conservam suas referências.

### 6.2 Catálogo de ações econômicas

`EconomicActionCommand` é uma união discriminada por `actionId`. A forma pública é `{ type: 'economic-action', actionId, payload }`. O motor rejeita campos inesperados na raiz e no payload, inclusive um país ou ator enviado pelo chamador. A validação resolve a autoridade provisória do jogador pela nação selecionada e usa o catálogo de efeitos puros em `systems/economicActions.ts`. A função interna que prepara o efeito de um país recebe o país depois dessa resolução. Na P2-06, a fonte interna de autoridade é a associação válida do governante ao país no elenco autoritativo. O despacho público continua resolvendo a autoridade pela nação escolhida.

`getEconomicActionAvailability(snapshot, command)` devolve `ok: true` ou um código com mensagem. Entre os diagnósticos estão ação desconhecida, payload inválido, domínio, incremento ou delta inválido, falta de autoridade, país ausente, cooldown e decisão sem mudança. No cooldown, `remainingMonths` indica quantos fechamentos faltam. O motor revalida o comando contra o estado atual ao executá-lo na fila da `GameSession`, inclusive se outro comando alterou a disponibilidade desde a consulta.

Cada aceitação grava o número de fechamentos já concluídos e a contagem de aceitações do ID no país. A contagem mensal deriva do calendário e inclui o mês no próprio último dia. Um comando econômico preserva o dia, as referências geográficas, o contador do PRNG e o último fechamento. A restauração valida os marcadores e a intensidade vigente usando o contexto salvo da última abertura. Somente novos avanços processam meses. [Regras e payloads](BALANCING.md#74-ações-econômicas-iniciais)

Fluxo: resolver ator e alvo → validar fase/cargo/autoridade → validar recursos e regras → preparar efeitos → aplicar atomicamente → registrar evento/revisão → publicar snapshot. Falha esperada retorna código, sem efeitos colaterais. Exceção inesperada deve interromper a sessão ou descartar transição não concluída, nunca continuar silenciosamente com estado parcial. Não é preciso construir um framework de transações: calcular e validar mudanças antes de aplicá-las, usando cópia/rollback se uma ação multi-entidade exigir.

```mermaid
sequenceDiagram
    actor J as Jogador
    participant U as React
    participant S as GameSession
    participant E as Motor TS
    J->>U: Escolhe uma ação
    U->>S: Intenção de comando
    S->>E: Dispatch em fila serial
    E->>E: Validar e aplicar regras
    E-->>S: Resultado + snapshot
    S-->>U: Atualiza store / erro
    U-->>J: Mostra consequência
```

### 6.3 Painel nacional e decisões na P2-07

`GameShell` recebe o snapshot por `useSyncExternalStore`. Ele fornece a `WorldScreen` o callback econômico protegido pela sessão e por um marcador síncrono de requisição. `WorldScreen` controla qual país está sendo inspecionado. `CountryPanel` distribui o snapshot entre Visão geral, Economia, Políticas e Histórico. O terreno e a projeção do mapa mantêm as mesmas referências durante mudanças econômicas. A montagem do Canvas e a invalidação do desenho continuam vinculadas à geografia, às interações visuais e ao tamanho do viewport.

`NationalPolicies` mantém o texto dos campos, a confirmação e o feedback como estado local. A disponibilidade da proposta vem de `getEconomicActionAvailability`, e os prazos vêm de `getEconomicActionCooldowns`. O motor revalida contra o estado atual ao processar o comando pela `GameSession`. O formulário e a tela bloqueiam submissões duplicadas imediatamente com referências. Os marcadores da sessão e da montagem do formulário descartam respostas antigas. O callback também respeita o modal de salvamento e a navegação. A política vigente é atualizada quando a sessão publica o snapshot confirmado. A confirmação funciona em pausa.

`NationalFigures` exibe resultados do período realizado e uma seção distinta de projeções. `nationalFormat.ts` centraliza as unidades e o formato pt-BR. `NationalHistory` apresenta as decisões da mais recente à mais antiga e a última avaliação do governante. O snapshot de cada comando preserva o histórico antigo e compartilha as listas que permaneceram iguais.

`GameState.decisionJournal` guarda até 60 decisões efetivadas por país e uma avaliação por governante, incluindo manter ou uma eventual rejeição final. A decisão aceita é gravada junto com a alteração econômica. O ID `decision:<CountryId>:<ordinal>` usa a soma dos comandos aceitos naquele país, já registrada nos contadores por ação. A data é o dia lógico do despacho ou do encerramento para NPCs. O ordinal desempata ações da mesma data e continua após os descartes. O registro guarda origem, valores anterior e novo e os fatores da decisão quando o autor é NPC. A última avaliação guarda escolha, resultado, prioridade, data, utilidade e contagens de candidatos, sem persistir os diagnósticos completos do mês. A restauração valida os IDs, a cadeia retida, o vínculo com os contadores e o estado vigente, e o alinhamento da última avaliação ao cursor mensal.

## 7. Relógio, ticks e modos de jogo

P1.3-01 introduz o calendário mundial e P1.3-02 conecta o relógio da aplicação. A execução mensal e os modos políticos entram nos marcos seguintes.

### 7.1 Calendário lógico e escalas de tempo

- **Tempo lógico.** `day` conta dias inteiros desde 01/01/2030, origem fictícia sem relação com acontecimentos reais. A data gregoriana tem doze meses, durações gregorianas, ano bissexto pela regra 4/100/400 e componentes `year`, `month` e `day`. Mês e dia começam em 1.
- **Tempo real.** O relógio da aplicação usa o intervalo monotônico para decidir quando solicitar um avanço. O calendário independe da data do computador, do fuso horário e do horário de verão.
- **Tick mundial.** É a execução das regras previstas para um dia lógico. Um lote de `n` dias a partir de `d` percorre conceitualmente de `d + 1` até `d + n`, inclusive. O dia zero é a posição inicial. P1.3-01 calcula diretamente o destino, com a execução das regras diárias reservada aos marcos que as introduzem.
- **Tempo eleitoral.** As oito semanas e rodadas de debate terão calendário próprio. A campanha do jogador congela o mundo inteiro.

`src/engine/config/calendar.ts` centraliza a origem congelada, os anos-limite e o máximo de dias por comando. `src/engine/core/calendar.ts` expõe as funções puras `isLeapYear`, `daysInMonth`, `dateToDay` e `dayToDate`. O calendário gregoriano é aplicado de 01/01/0001 a 31/12/9999, inclusive, correspondendo aos offsets de −741.077 a 2.910.981. A partida usa apenas de 0 a 2.910.981. Entradas inválidas ou fora do intervalo causam `RangeError`.

A conversão usa contagem aritmética de dias dos anos completos. `dateToDay` soma os meses anteriores do mesmo ano e subtrai o ordinal da origem. `dayToDate` encontra o ano por busca binária e examina os meses desse ano. Uma mesma seed, versão, configuração e sequência de comandos reproduz o estado. Reagrupar os mesmos dias em lotes aceitos preserva a data, a geografia e o RNG nesta etapa. A revisão acompanha a quantidade de comandos.

### 7.2 Fechamento mensal e ordem de execução

O motor processa cada mês cujo último dia esteja no intervalo `(diaAnterior, diaDestino]`. Assim, janeiro fecha no dia lógico 30 e o dia 31 avança para fevereiro com o mesmo registro. Um lote pode cruzar dois fechamentos. Para cada mês, o motor projeta recursos e liquida as finanças de todos os países sobre a mesma abertura S0, em ordem de `CountryId`. A P2-04 usa os pagamentos, a cobertura e a abertura para calcular primeiro PIB, crescimento, inflação e desemprego. Depois calcula os serviços sociais e a população. A qualidade de vida usa a cobertura realizada e os valores de encerramento. Aprovação e estabilidade usam essa qualidade, a qualidade anterior e o financiamento. O mês seguinte recebe o estado concluído e a qualidade registrada. As decisões vigentes entram na nova abertura. O fechamento fiscal calcula primeiro o gasto efetivo, depois a economia usa a nova intensidade de orientação suavizada e ponderada pelo financiamento da economia. Com todos os indicadores do mês concluídos, o motor planeja as decisões autônomas a partir do mesmo encerramento. Executa em ordem de `CountryId`, deslocada em `(mês econômico − 1) % número de países`, pulando a nação do jogador. As alterações entram na abertura seguinte. O comando publica uma única revisão quando o lote inteiro termina. Falhas inesperadas preservam o estado anterior e chegam à `GameSession` pelo caminho de falha existente.

O par `year/month` em `lastMonthlyClosing` identifica o último ciclo aplicado. Antes de janeiro fechar, o valor é `null`. A restauração verifica o cursor com a data, valida a contabilidade e recompõe as projeções do snapshot. Ao retomar, o intervalo exclusivo à esquerda evita reaplicar meses. O relógio continua apenas pedindo dias.

A sequência prevista para a evolução futura segue BALANCING §5.

1. Aplicar vencimentos e entregas comerciais do dia (M2; cada ciclo uma vez), revalidando recursos/contabilidade; outros eventos programados definidos como pré-fechamento.
2. Capturar dados de referência do período e calcular produção, consumo e demanda não atendida para todos os países.
3. Atualizar finanças/economia/população com entradas do período explicitadas; calcular efeitos interdependentes em duas fases leitura/cálculo e aplicação para evitar que a ordem de países gere vantagens. Em M2 incluir manutenção, infraestrutura, tecnologia e defesa segundo a mesma convenção.
4. Atualizar qualidade de vida, aprovação e estabilidade; identificar eventos emergentes.
5. Executar decisões estratégicas da IA na ordem definida. Revalidar cada ação no estado atual. Mudanças de políticas/orçamento produzem efeitos recorrentes a partir do próximo ciclo, salvo efeito imediato previsto.
6. Registrar eventos, concluir o tick e verificar barreiras críticas, inclusive início de eleição. Publicar snapshot consistente.

Dias não mensais só executam o necessário. Revisões trimestrais/semestrais são condições no calendário. Não reexecutar fechamento após carregar uma partida; persistir cursor/identificadores dos ciclos processados. Na entrega atual, a execução compreende fluxos físicos, liquidação fiscal, evolução dos países, registro e decisões autônomas para o próximo mês. Ações imediatas, vencimentos e eventos devem documentar em qual fase são processados. Eleições do jogador são iniciadas em fronteiras entre ticks completos, nunca no meio de um fechamento mensal. Se uma pausa crítica coincidir com a eleição, conservar decisão pendente e tratar ordem de apresentação explicitamente; nenhuma simulação mundial ocorre até o encerramento da campanha.

### 7.3 Máquina de estados da partida (P3)

```mermaid
stateDiagram-v2
    [*] --> World
    World --> Campaign: eleição do jogador agendada
    Campaign --> Debate: semanas 4 ou 8 concluídas
    Debate --> Campaign: primeiro debate concluído
    Debate --> Result: debate final concluído e apuração
    Result --> World: confirmar resultado e assumir papel
```

Menu inicial e carregamento são estados de navegação da aplicação, não fases do mundo. Pausa manual, velocidade e seleção de mapa são estado de controle visual, separados da fase autoritativa. `Campaign`, `Debate`, `Result` impedem ticks mundiais inclusive quando solicitados diretamente. O engine registra o identificador da eleição agendada como iniciada e só aplica resultado uma vez. Retomar após confirmação na data mundial congelada, sem repetir o disparo. Durante campanha só alteram-se dados eleitorais (incluindo candidatos participantes na campanha); efeitos permanentes no mundo são aplicados na conclusão/confirmação conforme regra de apuração. Campanhas estrangeiras automáticas usam a mesma lógica de ações e apuração em lote, sem mudar a fase global. Usar contexto eleitoral isolado e execução atômica na data programada.

O GDD estabelece 8 semanas, 3 ações ordinárias por semana e debates nas semanas 4 e 8; rodadas próprias não consomem as três ações. Energia, dinheiro, preparação, pesquisas e penalidades são validados pelo módulo eleitoral. Não gerar pesquisa em render, consulta ou reabertura da tela; guardar resultado semanal. O snapshot de estado mundial antes da eleição deve ser preservado para teste de congelamento. Dados de campanha são persistidos inclusive na fase de debate ou resultado.

### 7.4 Relógio da aplicação em P1.3-02

`src/application/clock/clockConfig.ts` reúne as velocidades de 1×, 2×, 5× e 10× em uma configuração imutável. A partida começa pausada em 1×, equivalente a um dia por segundo. A escolha da nação habilita a reprodução manual. O relógio recebe a `GameSession` e uma interface pequena de ambiente. O adaptador em `src/infrastructure/clock/browserSimulationClock.ts` fornece `performance.now()`, `setTimeout`, cancelamento e a leitura e inscrição de visibilidade. A fonte monotônica mede intervalos sem depender de ajustes do relógio civil.

O relógio agenda um único callback para quando espera completar o próximo dia. A cada execução, mede o tempo transcorrido, aplica o limite de 1.000 ms e multiplica pela velocidade. Converte a parte inteira acumulada em dias e preserva a fração até o próximo intervalo. O teto de atraso é provisório e permite no máximo dez dias por intervalo a 10×. A aplicação também respeita o limite de 31 dias do comando e reduz o último lote aos dias restantes até 31/12/9999. Atrasos longos podem desacelerar a simulação.

Depois de enviar `advance-days` à sessão, o relógio espera a Promise resolver ou rejeitar antes de agendar outra execução. Essa forma de backpressure exclui o tempo gasto esperando a operação e evita acumular comandos de recuperação. Um sucesso conserva a fração anterior enquanto a configuração de controle permanecer a mesma. Pausa, retomada e troca de velocidade reiniciam a medição e descartam a fração acumulada. A alteração de velocidade preserva o estado pausado quando aplicável. Um avanço já enviado pode terminar após a pausa.

`visibilitychange` cancela o timer e descarta o tempo acumulado quando a aba fica oculta. O retorno à aba deixa o relógio pausado até o próximo pedido de reprodução. O relógio se bloqueia após uma rejeição, falha da sessão ou ao alcançar o último dia do calendário. A interface exibe o motivo e a sessão conserva o último snapshot confirmado em caso de falha. O descarte cancela o timer, libera inscrições e ignora callbacks ou conclusões tardias. O fluxo de navegação encerra a sessão.

Uma sessão restaurada recebe seu dia e revisão do estado exportado. A futura tela de carregamento poderá vincular um relógio novo a essa sessão, com 1×, sem timer ou fração acumulada e aguardando reprodução explícita se a nação já tiver sido escolhida.

## 8. Geração do mundo e RNG

P1: 32 × 24 hexágonos e oito países como configuração inicial proposta no GDD, parametrizáveis. Algoritmo simples em etapas: gerar massas terrestres por ruído/coerência local; classificar cinco terrenos agrupados; escolher sementes de países em terra; expandir fronteiras com busca em vizinhança e regras de tamanho; agrupar províncias conectadas; selecionar capitais terrestres; validar. Ilhas pequenas e sobras de províncias seguem as regras do GDD; todo hexágono terrestre tem país. Garantir países não vazios e território principal conectado; não simular história geológica ou gerar cidades. Definir água/limites provinciais em configuração e testar várias seeds. Se a geração não conseguir cumprir restrições, usar número limitado de tentativas determinísticas e retornar falha clara; nunca loop infinito.

Usar coordenadas axiais `(q, r)` para vizinhos, distância e conversão espacial; armazenar em array de grid com mapeamento offset definido na geração. Escolher convenção pointy-top e `odd-r` para retângulo visual; conversões e vizinhança em funções puras testadas. Distância hexagonal axial: `max(abs(dq), abs(dr), abs(dq + dr))`. IDs determinísticos, ordenação de vizinhos e entidades estável. Um módulo de geometria axial sem DOM pode ser compartilhado com a UI.

Criar PRNG determinístico pequeno com algoritmo e versão registrados (por exemplo, Mulberry32 após testes). Converter seed textual em estado inicial com hash estável. Não usar `Math.random`, relógio de parede, UUID aleatório ou ordem de resolução assíncrona em regras. Persistir estado do PRNG, não só seed. Uma única fonte de aleatoriedade é suficiente no início; streams separados podem entrar se necessário, com estado e versão próprios. Consultas/seletores/renderização nunca consomem o RNG. Seed + configuração + versão das regras + mesma sequência ordenada de comandos = mesma simulação, na mesma versão/ambiente suportado. Reprodutibilidade entre versões não é garantida; evitar prometer igualdade bit a bit entre todos os motores JS para cálculos transcendentes.

### 8.1 Contrato do PRNG implementado em P1.1-02

`src/engine/random/random.ts` usa **Mulberry32, versão 1 do contrato do projeto**. Cada passo incrementa um contador de 32 bits sem sinal em `0x6d2b79f5`, módulo 2³², e mistura os bits do novo contador para calcular a saída. O incremento ímpar faz o estado percorrer 2³² posições antes de voltar à inicial. O algoritmo é pequeno e adequado ao escopo inicial da simulação. Seu espaço de estados é limitado, a transformação de saída não cobre todos os valores de 32 bits e o gerador é destinado a simulação, sem garantias criptográficas. [Implementação original e nota do autor](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c?permalink_comment_id=4365431).

| Operação | Contrato |
| --- | --- |
| `createRandom(seed)` | Cria uma instância independente a partir de uma string primitiva. Outros valores lançam `TypeError`. |
| `next()` | Avança uma vez e divide a saída inteira por 2³². O resultado pertence a `[0, 1)`. |
| `nextInt(min, max)` | Aceita inteiros seguros em ordem crescente, com até 2³² valores distintos. Ambos os limites são inclusivos. Intervalos inválidos lançam `RangeError` antes de avançar. Um intervalo unitário devolve seu único valor sem avançar. |
| `getState()` | Devolve uma nova cópia JSON do estado, sem avançar o gerador. |
| `restoreRandom(snapshot)` | Valida as propriedades próprias `algorithm`, `version` e `state` em runtime e cria uma instância independente naquela posição. Identificador, versão ou formato incompatível lançam `TypeError`. Estado ausente ou inválido lança `RangeError`. |

A seed é convertida com uma variante do FNV-1a de 32 bits. O hash começa em `0x811c9dc5` e, para cada unidade UTF-16 da string, faz XOR com a unidade inteira e multiplica por `0x01000193`, módulo 2³². A string vazia mantém a constante inicial. Espaços e caixa são preservados. Acentos compostos e decompostos mantêm suas unidades originais, caracteres suplementares contribuem com duas unidades, e unidades substitutas isoladas também são aceitas. A string é usada literalmente, sem normalização Unicode, remoção de espaços ou conversão de caixa. Essa variante difere do FNV-1a aplicado a bytes UTF-8. Diferentes seeds podem colidir e iniciar na mesma posição.

Um estado válido tem formato `{"algorithm":"mulberry32","version":1,"state":0}`. O campo `state` aceita inteiros de 0 a 4.294.967.295, com zero representado de forma canônica. Strings numéricas, `-0`, frações, `NaN` e infinitos são rejeitados. A seed identifica a posição inicial pelo hash. O estado serializado registra a posição atual, suficiente para retomar a sequência com a mesma ordem de chamadas.

Para converter em inteiro, `nextInt` descarta a cauda do domínio de 32 bits que não forma um bloco completo do tamanho do intervalo. Aplicar o resto apenas sobre blocos completos evita o viés introduzido pelo módulo, embora preserve as limitações estatísticas da saída do Mulberry32. Uma chamada pode avançar mais de uma vez quando há rejeição.

### 8.2 Geometria hexagonal implementada em P1.1-03

`src/engine/world/hexGeometry.ts` adota hexágonos **pointy-top** e armazenamento retangular **odd-r**, com linhas ímpares deslocadas à direita. As coordenadas axiais `(q, r)` permitem somar os mesmos vetores de vizinhança em qualquer linha. As coordenadas offset `(col, row)` descrevem colunas e linhas do retângulo e determinam se uma posição pertence ao mapa. Um `q` negativo pode estar dentro dele. [Red Blob Games, Hexagonal Grids](https://www.redblobgames.com/grids/hexagons/) · [Implementation of Hex Grids](https://www.redblobgames.com/grids/hexagons/implementation.html).

- `offsetToAxial` calcula `q = col - floor(row / 2)` e `r = row`. `axialToOffset` calcula `col = q + floor(r / 2)` e `row = r`. As duas conversões também funcionam fora do retângulo.
- `offsetToIndex` e `axialToIndex` calculam o índice em ordem de linha (*row-major*), a partir de zero, por `row * width + col`. `indexToOffset` recupera `col = index % width` e `row = floor(index / width)`. `indexToAxial` converte a posição recuperada. O acesso é direto em tempo constante, sem percorrer o array de hexágonos.
- `getAxialNeighbors` soma os seis vetores em ordem horária a partir de leste, seguida de sudeste, sudoeste, oeste, noroeste e nordeste. Os vetores são `(1, 0)`, `(0, 1)`, `(-1, 1)`, `(-1, 0)`, `(0, -1)` e `(1, -1)`. `getNeighbors` preserva a ordem e mantém os vizinhos dentro do retângulo, com bordas independentes e sem conexão entre lados opostos.
- `hexDistance` calcula `max(abs(dq), abs(dr), abs(dq + dr))`. O resultado conta passos na grade geométrica, sem consultar terreno, custos ou obstáculos.

Coordenadas e índices devem ser inteiros seguros. Dimensões devem ser inteiros positivos e o produto deve caber no comprimento máximo de um array JavaScript (2³² − 1). A geometria calcula posições, sem alocar o array do mapa. Entradas numéricas inválidas ou resultados geométricos fora dos inteiros seguros lançam `RangeError`. Posições válidas fora do retângulo retornam `false` em `isInsideMap` e `null` nas conversões com índice e em `getNeighbors`. Índices inteiros seguros fora de `[0, width * height)` também retornam `null`. Uma posição interna sem vizinhos, como em 1 × 1, retorna `[]`.

### 8.3 Geração de terrenos implementada em P1.1-04

`generateTerrain(seed, config = initialTerrainConfig)` devolve um resultado discriminado. No sucesso, `map` é um `TerrainMap` serializável, acompanhado das métricas e dos diagnósticos de tentativas rejeitadas. `invalid-config` indica entrada geometricamente ou numericamente incompatível antes de sortear. `attempts-exhausted` traz a seed, o número de tentativas e os motivos e métricas de cada mapa rejeitado. Seeds que não sejam strings lançam `TypeError`.

O mapa registra dimensões e `TerrainTile[]` em ordem *row-major*. Cada hexágono tem ID `hex:<índice>`, coordenadas axiais e terreno. O metadado `generation` guarda seed literal, versão do gerador, tentativa aceita e cópia dos parâmetros de entrada além das dimensões. `TerrainMap` representa a etapa anterior à atribuição de países em P1.1-05. `HexTile` e `WorldState` mantêm os contratos definitivos de propriedade.

1. Validar dimensões e cotas inteiras antes da geração. O limite técnico desta etapa é de 65.536 células para restringir as alocações de vizinhança e dos buffers. Escolher o número viável de células de mar mais próximo do alvo, dentro da faixa, respeitando terra e campos suficientes. Inicializar cada cota de bioma no mínimo permitido e acrescentar as células restantes em ordem de maior déficit em relação à meta, sem exceder o limite superior. O mínimo de uma célula por terreno garante presença dos cinco.
2. Construir a vizinhança hexagonal e sortear dois campos com o Mulberry32 existente. Cada campo é um array de escalares, um por posição. Suavizar elevação e umidade pela média da própria célula e dos vizinhos válidos, lendo o buffer anterior e escrevendo em outro a cada passagem. Isso faz células próximas terem valores parecidos. [Red Blob Games — Making maps with noise functions](https://www.redblobgames.com/maps/terrain-from-noise/).
3. Para decidir o mar, reduzir a elevação perto das bordas em proporção à quarta potência da distância normalizada ao centro, medida pelo maior afastamento entre os dois eixos. Essa redução favorece água periférica e permite terra na borda. A classificação por ordenação preenche a cota de água com as menores elevações ajustadas. Na terra, as maiores elevações originais viram montanha. Entre as demais células, as mais secas viram deserto, as mais úmidas viram floresta e as restantes viram campo. Empates usam o índice crescente. [Red Blob Games — Island shaping functions](https://www.redblobgames.com/maps/terrain-from-noise/islands.html).
4. Medir componentes de mar e terra por travessia da vizinhança finita, contando cada célula uma vez. A capacidade estimada soma `floor(tamanho / terra mínima por país)` para cada componente terrestre. Aceitação exige capacidade para os países previstos, massa terrestre principal, corpo de mar dominante, pouca terra em ilhas minúsculas e agrupamento de biomas. As cotas globais de campo e a capacidade por componente são condições necessárias para etapas futuras. A viabilidade de dividir a terra em países com campos suficientes continua pendente.

Cada tentativa usa como entrada do PRNG `JSON.stringify(['terrain', versão, seed, tentativa])`, com tentativa a partir de 1. O array JSON delimita os campos mesmo se a seed contiver aspas ou separadores. O hash de 32 bits mantém a possibilidade de colisões do PRNG. O gerador de versão 1 sempre tenta na mesma ordem e encerra no primeiro mapa aceito ou no limite configurado de até 32 tentativas. Inspecionar o mapa ou seus diagnósticos dispensa o PRNG.

### 8.4 Distribuição territorial implementada em P1.1-05

`distributeCountries(map, config?)` transforma o `TerrainMap` em `WorldState`, com a versão territorial e a tentativa aceita no resultado. Por padrão, usa a quantidade de países e os mínimos de terra e campo registrados no mapa. Uma configuração explícita pode reduzir o limite de tentativas e deve corresponder aos três requisitos de origem. A validação confere dimensões, integridade da grade, ordem *row-major*, IDs únicos, terrenos reconhecidos e metadados necessários à distribuição. O mapa recebido é somente leitura. A saída preserva os hexágonos e materializa a propriedade apenas neles. O mar recebe IDs de país e província nulos e toda terra recebe um país com província nula. `Country` tem ID `country:<ordinal>`, rótulo técnico `País <ordinal>` e cor provisória compartilhada `#808080`. A identidade visual definitiva está em P1.1-07.

1. Encontrar componentes terrestres por vizinhança hexagonal. Para cada componente, a capacidade preliminar é o menor valor entre o piso da área dividida pelo maior dos mínimos de terra e campo e o piso dos campos divididos pelo mínimo de campos. Atribuir as vagas uma a uma pelo maior espaço médio potencial (`área / (vagas + 1)`), dentro dessa capacidade. O primeiro índice do componente resolve empates. A capacidade constitui uma condição necessária para esta estratégia, e cada divisão ainda precisa satisfazer os mínimos localmente.
2. Escolher a primeira origem com o PRNG e as demais pela maior distância na terra à origem mais próxima, com sorteio apenas entre candidatos empatados. Tentativas ímpares aceitam qualquer célula terrestre. Nas pares, as origens são campos, para oferecer uma alternativa quando o terreno produtivo está concentrado. Expandir com uma fila de busca em largura que parte de todas as origens. A primeira fronteira a alcançar uma célula a incorpora usando a ordem das origens e dos vizinhos. A expansão percorre a terra até acabar e nunca transfere uma célula já atribuída. O espaço disponível e a forma das massas geram diferenças de área sem cotas iguais.
3. O território principal é a região que cresceu continuamente a partir da origem do país. Uma segunda travessia visita apenas células do próprio país e confere conectividade, área e campos nessa região. Cada componente restante é atribuído inteiro. A busca parte de todas as células do componente secundário e percorre terra e mar até a menor distância hexagonal a um território principal elegível. Em empate vence o menor ordinal. A região principal precisa ser pelo menos tão grande quanto a secundária, para que a capital fique em um dos maiores componentes. A região secundária dispensa conexão com a capital e não conta para os mínimos exigidos do território principal.
4. Selecionar a capital dentro da região principal. Campos e florestas têm preferência sobre montanhas e desertos. Nessa ordem de preferência, escolher a menor distância axial ao centroide das células do território. Empates favorecem campo e, por fim, o menor índice. A capital referencia um hexágono e a simulação de cidades fica fora desta etapa.

`invalid-config` identifica parâmetros territoriais inválidos. `invalid-terrain` identifica grade malformada, versão incompatível ou requisitos divergentes. `terrain-infeasible` indica capacidade preliminar insuficiente. `attempts-exhausted` indica busca territorial encerrada e registra o primeiro critério violado em cada tentativa. Cada tentativa usa a sub-seed `JSON.stringify(['territory', versão territorial, versão do terreno, seed do terreno, tentativa do terreno, tentativa territorial])`. O limite é de 32 tentativas territoriais por terreno aceito.

`generateTerritorialWorld(seed, config?)` integra as duas etapas. O primeiro lote chama o gerador anterior com a seed original. Se ele esgotar as tentativas ou se o território não puder ser dividido, o lote seguinte chama o mesmo gerador com `JSON.stringify(['territory-terrain', versão territorial, seed original, lote])`. A regeneração é explícita e o resultado registra seeds, contagens e causas por lote, junto do terreno usado no mundo aceito. São até três lotes, cada um com até 32 tentativas de terreno e até 32 territoriais, totalizando até 96 de cada etapa. Erros de configuração ou de compatibilidade encerram a integração. O terreno de entrada de `distributeCountries` é preservado mesmo quando a integração precisa gerar outro.

### 8.5 Geração provincial implementada em P1.1-06

`generateProvinces(world, seed, size?)` recebe um `WorldState` territorial e usa `initialProvinceSize` por padrão. No sucesso retorna um novo mundo e diagnósticos serializáveis com seed, versão, limites, número de províncias, terra total, terra elegível, terra atribuída, componentes pequenos e componentes elegíveis com sobras. A cópia preserva dimensões, terrenos, coordenadas, IDs, ordem, países e capitais. O hexágono permanece a fonte canônica de `provinceId`. Cada entrada no dicionário tem apenas `id`, `name` e `countryId`, com ID `province:<ordinal>` e nome técnico `Província <ordinal>` até P1.1-07.

A validação distingue `invalid-config` para seed ou limites inválidos, `invalid-world` para grade, países ou capitais incompatíveis e `already-subdivided` se houver entradas no dicionário ou referências provinciais terrestres. Isso também protege divisões parcialmente preenchidas. Os países devem ter capital própria em um de seus maiores componentes. Um componente pequeno ou uma sobra legítima produz sucesso com diagnósticos, mesmo quando nenhuma região é elegível.

1. Identificar componentes por país percorrendo apenas vizinhos de mesmo dono, em ordem do menor índice *row-major*. Componentes abaixo do mínimo permanecem nacionais e sem província. Ilhas ou territórios secundários elegíveis são subdivididos separadamente.
2. Criar o PRNG de cada componente a partir de `JSON.stringify(['province', versão, seed, countryId, menor índice do componente])`. Sortear uma âncora na lista obtida por busca em largura. Percorrer a ordem inversa de uma busca a partir da âncora para começar pelos pontos mais distantes. Empates seguem a ordem inversa de visita, determinada pela ordem de vizinhança de §8.2.
3. Crescer agrupamentos por busca em largura até `max(min, ceil(N / ceil(N / max)))`, onde `N` é o tamanho do componente. Esse alvo reduz o risco de sobras causadas por encher uma província até o teto logo no início. Regiões com pelo menos o mínimo viram províncias. Fragmentos menores ficam disponíveis para a segunda passagem.
4. Expandir as províncias para sobras adjacentes até o máximo, percorrendo a fila em ordem de criação e visita dos agrupamentos. Cada célula pode ser incorporada uma vez. A travessia final comprova tamanho e conectividade. Sobras sem encaixe permanecem com seu país e sem província.

`generateProvincialWorld(seed, terrainConfig?, provinceSize?)` chama `generateTerritorialWorld` e passa o território aceito à geração provincial com a seed original. Devolve o terreno, os lotes territoriais e os diagnósticos provinciais junto do mundo. Havendo falha, identifica a etapa. A divisão provincial faz duas passagens de atribuição por componente, sem tentativas aleatórias adicionais ou regeneração. A heurística pode deixar sobras cuja eliminação exigiria reorganizar grupos válidos. A cobertura é diagnóstica.

### 8.6 Identidades e potencial territorial implementados em P1.1-07

`generateWorldIdentities(world, seed)` devolve um novo `WorldState` e diagnósticos da versão de identidades, colisões, reservas de nomes e extensão de cores. Valida a seed, a grade, os identificadores e vínculos usados pelas identidades e a propriedade da capital. A conectividade e os demais invariantes de geração são verificados nas etapas responsáveis por eles. A chamada substitui nomes e cores provisórios ou gerados anteriormente, de forma explícita. A mesma seed reaplica o mesmo resultado. Alterar a seed de identidade modifica apenas os nomes e as cores desse mundo. Seeds ou mundos inválidos retornam `invalid-seed` ou `invalid-world`.

O gerador de nomes v1 concatena um início do vocabulário nacional ou provincial, uma sílaba e uma terminação. Os países são processados primeiro e as províncias depois, cada grupo em ordem lexicográfica dos IDs. A forma exibida é Unicode NFC. A chave de unicidade usa NFC e conversão para minúsculas sem depender do idioma do ambiente. Um conjunto compartilhado descarta duplicatas no mundo inteiro, inclusive entre tipos de entidade. Cada entidade tem até oito sorteios. A reserva usa o prefixo exclusivo `Nava` seguido do ordinal global codificado em até quatro sílabas distintas como dígitos de base 20. Há 160.000 combinações de reserva, suficientes para o limite técnico de células do gerador. Os nomes são fictícios e podem coincidir acidentalmente com nomes reais.

As cores nacionais vêm de uma paleta curada de 24 cores. A vizinhança entre países é obtida dos lados compartilhados pelos hexágonos. Países com mais vizinhos escolhem primeiro, com desempate pelo ID. Cada escolha maximiza a menor distância RGB em relação ao azul de referência do mar (`#245577`) e às cores dos vizinhos já atribuídos. Empates seguem a ordem da paleta, com rotação inicial determinada pela seed. Quando necessário, blocos da extensão RGB finita oferecem candidatos adicionais, com o canal vermelho a partir de 112 e sem repetir cores. A distância RGB é um diagnóstico simples. A interface futura também precisará comunicar fronteiras e nomes, inclusive para leitores com diferentes formas de daltonismo.

Os sorteios usam sub-seeds em tuplas JSON. Nomes usam `['identity', versão, 'country' ou 'province', seed, id]` e cores usam `['identity', versão, 'colors', seed]`. Cada entidade e a paleta têm sua própria sequência. Colisões entre nomes ainda são resolvidas pela ordem do conjunto compartilhado, mas os sorteios de terreno, território e províncias permanecem isolados. `generateGeographicWorld(seed, terrainConfig?, provinceSize?)` chama a geração provincial existente e aplica as identidades ao resultado. O terreno, lotes de regeneração, hexágonos e capitais são preservados.

`getAllCountryTerritorialStats(world)` é um seletor puro. Inicializa um resumo por país e percorre os hexágonos uma vez, incluindo ilhas e excluindo o mar. O resumo contém área, contagem por terreno, províncias distintas, terra sem província e potencial natural mensal. `getCountryTerritorialStats(world, countryId)` usa a mesma derivação e devolve `null` para ID bem formado e ausente. Entradas e referências inválidas para a contagem lançam `TypeError`. O motor calcula os indicadores para o snapshot na inicialização e reutiliza o dicionário congelado nas consultas e revisões. Os hexágonos continuam fonte da propriedade e da composição territorial, enquanto os dicionários guardam as entidades. Alimentos potenciais são `10 × campos` e materiais potenciais são `8 × florestas + 12 × montanhas`, em unidades por mês, antes da simulação de produção.

### 8.7 Validação do mundo geográfico em P1.1-08

`validateWorld(input, terrainConfig?, provinceSize?)` recebe dados `unknown` e usa o perfil inicial e os limites provinciais padrão quando omitidos. Retorna `ok`, `errors`, `warnings` e `diagnostics`. Cada ocorrência tem código estável, mensagem em português e, quando disponível, ID afetado ou posição do dado. O resultado é puro e determinístico. O validador examina os dados sem alterar a entrada ou usar PRNG.

Primeiro verifica os parâmetros e a representação JSON. Objetos devem ser simples e as listas densas. Ciclos, propriedades acessoras, funções e números não finitos são rejeitados antes da leitura dos campos de domínio. A fase estrutural confere dimensões, grade *row-major*, IDs, chaves dos dicionários, referências, nomes Unicode NFC, unicidade e cores hexadecimais. Um erro que impeça interpretação estrutural encerra a análise antes das travessias. Nesse caso `diagnostics` é `null`.

Com a grade interpretável, uma tabela de vizinhos alimenta a medição de terrenos e as travessias nacionais e provinciais. Aplicam-se as faixas de água e biomas, a capacidade territorial, os limites de fragmentação e agrupamento, os mínimos do componente principal e as regras de capital e província. A contagem separada por proprietário verifica o seletor agregado, inclusive os potenciais e a conservação global de terreno. A equivalência com o seletor individual é verificada pela suíte, sem repetir toda a derivação por país no fluxo de geração. O diagnóstico inclui métricas de terreno, cobertura provincial, componentes e indicadores por país. Ausência de potencial natural de materiais gera o aviso `NO_MATERIAL_POTENTIAL`. Ilhas nacionais legítimas e terra sem província são permitidas. Cobertura e distância de cores continuam diagnósticas.

`generateGeographicWorld` valida uma vez após aplicar as identidades. O contrato de sucesso permanece igual. Violações retornam `stage: 'validation'`, com seed, erros e diagnósticos disponíveis, sem entregar o mundo. Falhas das etapas anteriores mantêm suas categorias. Uma rejeição do validador encerra a chamada, sem tentar outro terreno.

As fixtures sintéticas testam dados corrompidos sem depender do gerador. A referência headless usa vizinhança em coordenadas offset e contagens diretas para os lotes. As regressões registram hashes de resultados da P1.1-07 para seeds representativas. O validador descreve mundos geográficos da P1.1. O envelope de saves, a migração e a validação de estado de partida pertencem às etapas posteriores.

A revisão da P1.1 confirmou imports internos sem ciclos, TypeScript estrito, configuração centralizada, propriedade canônica nos hexágonos e tentativas finitas. O motor permanece independente de React, DOM, APIs do Node.js e relógio real. A principal limitação, de gravidade moderada, é a busca territorial heurística, que pode esgotar o orçamento em seeds fora da amostra. A validação final relê parte dos dados verificados em cada etapa. Esse custo de gravidade baixa foi medido em `BALANCING.md`, sem introduzir cache ou mudar o algoritmo. Os hashes de regressão incluem a ordem da representação JSON e precisam de revisão junto com mudanças intencionais no gerador.

## 9. Organização dos sistemas e IA

O motor mantém módulos de regras por assunto, sem autonomia de thread por país ou sistema. Cada módulo recebe um recorte de dados/contexto e retorna mudanças ou resultados, aplicados pelo orquestrador. Os módulos novos só entram nos ticks quando implementados. Exemplo de responsabilidades:

| Sistema | Entrada típica | Saída |
| --- | --- | --- |
| Recursos | Contagem de terrenos, produtividade, população | Produção, consumo, escassez, reservas quando disponíveis |
| Economia | Estado econômico, orçamento, impostos, políticas, abastecimento | PIB, emprego, inflação, tesouro e dívida conforme marco |
| População | População, taxa de crescimento, saúde e condições de vida | População e indicadores sociais atualizados |
| Política | Atores, partidos, instituições, cargos, decisões | Autoridade, apoio, coalizões e alterações institucionais |
| Eleições | Candidatos, histórico, campanha e RNG | Resultado, papel no governo, histórico do ciclo |
| Comércio | Rotas, capacidade, reservas e contrapartidas | Entregas bilaterais e renovação validada |
| Desenvolvimento | Orçamento, materiais, educação e níveis existentes | Infraestrutura, pesquisa e defesa abstrata |
| Legado | Indicadores inicial/final e decisões atribuíveis | Relatório de mandato e síntese ideológica |

Utility AI na P2-06 usa `ai/governors.ts` para gerar e validar perfis, `ai/utility.ts` para avaliar e escolher e `ai/turns.ts` para preparar e revalidar decisões. O item escolhido combina necessidade, benefício, ideologia, objetivo e risco. Cada país tem dois namespaces no PRNG, `governor-profile` e `governor-decisions`, ambos versão 1 com seed original e ID nacional. A escolha pública remove o candidato a governante da nação escolhida. A avaliação recebe somente dados de encerramento, sem mutação ou sorteio. Cada turno concluído grava o cursor mensal, a prioridade e o PRNG do governante. Registros de diagnóstico vivem no lote interno. O ensaio com oito autônomos chama esse lote com o elenco completo, fora de `GameEngine.dispatch`.

Para futuras ações, começar com poucas opções válidas e ampliar por marco. Separar `enumerateCandidates`, `scoreAction`, `chooseAction` e execução compartilhada com o jogador. A avaliação recebe necessidade, perfil, objetivos, recursos e contexto; não modifica o estado. Seleção ponderada usa RNG do motor. Incluir não agir, evitar repetição e limitar decisões. O log de depuração pode informar ator, ação, fatores de utilidade, rejeição e efeito. Logs detalhados devem ser opcionais e limitados em tamanho; não inundar o histórico do jogo. A IA estrangeira usa o mesmo motor eleitoral em lote, sem mudar a fase do jogador.

Eventos são fatos estruturados, não textos como fonte de verdade: `id`, `type`, `day`, `countryId`, `actorId` quando aplicável, `payload`, `severity`. Notícias e relatórios apresentam projeções desses fatos; eventos que exigem escolha mantêm estado pendente até resolução. Evitar event sourcing completo: o save guarda estado atual e histórico relevante, não precisa reconstruir todo o mundo por replay. Usar referências e marcadores persistidos para evitar aplicar duas vezes uma rota, resultado eleitoral ou penalidade.

### 9.1 Projeção de recursos na P2-02

`src/engine/systems/resources.ts` recebe potencial territorial bruto, infraestrutura, tecnologia produtiva e população em pessoas. `projectCountryResources` quantiza produção e demanda de alimentos em milésimos, contabiliza consumo, déficit, descarte e cobertura, e estima a capacidade material em milésimos. `projectAllCountryResources` devolve a projeção por `CountryId` em ordem lexicográfica. `getCountryNationalIndicators` usa a projeção individual no snapshot e apresenta produção, demanda e potencial material em unidades abstratas. A qualidade de vida usa a mesma cobertura. Consultas e avanços de calendário mantêm as referências nacionais e geográficas existentes.

A P2-03 aplica essa projeção por meio de `closeMonth` e registra os fluxos físicos de S0 no último fechamento. `calculateFiscalClosing` recebe a abertura fiscal e devolve um registro de lançamentos em kLM. `getFiscalClosingBalances` concilia caixa e dívida, e `getFiscalClosingIndicators` fornece as medidas de leitura. O registro não cria estoques. Materiais só ganharão demanda e consumo na M2.

### 9.2 Evolução e indicadores temporais na P2-04

`systems/nationalEvolution.ts` recebe as condições nacionais de abertura e os resultados físicos e fiscais da P2-03. A referência de 24% é usada para medir a verba efetiva de serviço. O financiamento do orçamento compara o gasto com o orçamento autorizado. O PIB e a população crescem pela taxa mensal composta e são quantizados uma vez. Resultados além dos domínios permanentes interrompem a publicação do comando.

`lastMonthlyClosing.countries[id].evolution` guarda a abertura necessária para entender o ciclo e a qualidade de vida realizada. O estado nacional mantém `initialQualityOfLife` como referência agregada da percepção pública. Q0 vem do registro do mês anterior, ou da referência inicial no primeiro fechamento. No seletor, `foodCoverage` é a projeção com a população atual, `realizedFoodCoverage` vem do último fechamento e `qualityOfLife` usa a qualidade registrada. Antes do primeiro fechamento, a cobertura realizada é `null` e a qualidade inicial é disponibilizada com os dados iniciais. A restauração valida o último registro e a continuidade temporal antes de publicar o snapshot.

## 10. Aplicação e estado React

### 10.1 Sessão, porta e store implementadas em P1.2-02

A `GameSession` é o ponto de entrada das operações de uma partida. A sessão possui a porta de execução, a fila serial e a store de leitura. A aplicação aciona o motor por essa porta, inclusive para o avanço solicitado pelo relógio. O controlador da interface mantém uma sessão ativa por aba.

```ts
interface EnginePort {
  dispatch(command: GameCommand): Promise<CommandResult>
  getSnapshot(): Promise<GameSnapshot>
  exportState(): Promise<GameState>
  dispose(): void
}

// Forma pública de GameSession, inferida a partir da implementação.
interface GameSession {
  dispatch(command: GameCommand): Promise<CommandResult>
  getSnapshot(): SessionSnapshot
  subscribe(listener: () => void): () => void
  exportState(): Promise<GameState>
  dispose(): void
}

declare function createGameSession(port: EnginePort): Promise<GameSession>
```

**Porta e adaptador.** `EnginePort` pertence a `src/application/ports/` e reutiliza os tipos do motor. Seu contrato exige snapshots protegidos em runtime. Em `src/infrastructure/engine/`, `createLocalEngine(seed, config?)` cria uma única instância síncrona e devolve `{ ok: true, port }` ou o resultado de falha original de `createGame`, com etapa e diagnósticos. Os métodos `async` do adaptador chamam o motor diretamente e mantêm seus resultados. A execução local acontece na thread do chamador. O descarte é idempotente e remove a referência ao motor. Operações posteriores rejeitam com `engine-disposed`.

`restoreLocalEngine(state)` e `restoreLocalEngineFromSave(envelope)` adaptam um motor independente somente após a validação. O chamador passa a porta a `createGameSession(port)`, que assume sua propriedade e a libera se a leitura inicial falhar. A sessão que originou a exportação pode continuar ativa durante a composição headless. Na interface, o carregamento ocorre a partir do menu e publica a partida após compor a sessão e o relógio.

A infraestrutura de saves usa a porta `SaveRepository` e recebe envelopes de uma exportação da fila. O adaptador trabalha com os envelopes e suas chaves físicas. O chamador decide quando exportar, gravar, recuperar e criar outra sessão. A sessão original e o relógio independem de uma falha de armazenamento.

**Composição e inicialização.** O chamador cria o adaptador e entrega a porta com exclusividade a `createGameSession(port)`. A aplicação depende do contrato e dos tipos de domínio. A infraestrutura implementa o contrato e chama o motor. A sessão só fica disponível quando a primeira leitura termina. Se essa leitura falhar, a fábrica descarta a porta e rejeita com `session-failed` e a causa original.

**Fila e revisão.** Comandos e exportações entram numa fila por ordem de chegada. Um comando aceito ocupa a fila até a leitura, a verificação de que a revisão avançou exatamente uma vez e a publicação do snapshot correspondente. Um comando rejeitado deve devolver a revisão corrente e resolve com seu código e mensagem do motor. A rejeição esperada preserva a referência da store. A exportação aguarda sua vez, confere a revisão publicada e devolve a cópia do adaptador sem notificar observadores. Uma exportação enfileirada após `advance-days` inclui o dia da revisão publicada por esse avanço.

**Store externa.** `getSnapshot` e `subscribe` são síncronos e usados por `useSyncExternalStore`. `SessionSnapshot` é um invólucro congelado com `status` e `game`. A store compartilha por referência o snapshot protegido do motor e só muda a própria referência em uma publicação. Cada inscrição recebe uma notificação após a atualização. A função de cancelamento é idempotente. Inscrições removidas durante a notificação são puladas e novas inscrições entram na próxima publicação. Exceções de observadores são registradas no console local e a notificação continua. A escrita da store fica na sessão.

| Status | Significado |
| --- | --- |
| `ready` | `game` é o último snapshot confirmado e a sessão aceita operações. |
| `failed` | `game` guarda o último snapshot confirmado para consulta e pode estar defasado em relação ao motor. `message` descreve a indisponibilidade. |
| `disposed` | `game` é `null`. A sessão libera o snapshot e encerra as inscrições. |

**Falhas e descarte.** Uma exceção inesperada ou divergência de revisão fecha a fila, rejeita as operações com `session-failed` e publica `failed` com o último snapshot confirmado. O descarte publica `disposed` uma vez. Operações enfileiradas e a operação em andamento têm suas Promises públicas rejeitadas com `session-disposed`, mesmo se ainda aguardarem o adaptador. Uma operação já iniciada pode terminar internamente e seu resultado tardio é ignorado. Depois da notificação final, a sessão remove os observadores. A porta é descartada uma única vez, no primeiro encerramento por falha ou descarte explícito. A revisão do motor pertence a `game`. A projeção da aplicação pode mudar apenas pelo status de controle.

### 10.2 O que fica em cada lugar

A divisão abaixo inclui responsabilidades previstas para os marcos posteriores.

| Estado | Dono |
| --- | --- |
| Países, regras, data do jogo, fundos, campanha, histórico | Motor |
| Sessão, status de save, velocidade, pausa manual, snapshot para leitura | Aplicação |
| Aba do painel, país inspecionado, hover, formulário não confirmado | React local |
| Câmera/zoom, ponteiro e buffers de desenho | Componente do mapa (refs/estado visual) |

Escolher uma nação para jogar é comando persistente; clicar em um país para inspecioná-lo é estado visual. O mesmo vale para um orçamento em edição (formulário) versus orçamento aprovado (motor). Não persistir automaticamente toda a interface junto com a partida. Preferências visuais podem ganhar armazenamento próprio se houver necessidade.

### 10.3 Telas e ciclo de vida

```text
App
├── MainMenu
├── NewGame
├── LoadGame → SaveSlots
└── GameShell
    ├── TimeControls → GameDate
    ├── SaveGameDialog → SaveSlots
    ├── Confirmação de saída
    └── WorldScreen
```

`App` renderiza uma tela por vez usando a união `Screen`, com estados de menu, configuração, carregamento e partida ativa. A configuração distingue formulário disponível, inicialização e falha. A tela de carregamento distingue a consulta da lista das operações pendentes de carga e exclusão. O `GameFlow` controla as transições e os eventos são passados por props. Na troca de tela, o foco vai para o título principal para orientar a leitura e a navegação por teclado.

`NewGame` controla o modo da seed e o texto digitado via `useState`. Uma seed manual vazia é rejeitada pelo formulário. Qualquer texto não vazio é entregue literalmente ao motor, inclusive espaços, caixa e acentos. No modo aleatório, o controlador usa `crypto.getRandomValues` para criar 16 dígitos hexadecimais apenas ao submeter. O formulário lê as dimensões, a contagem de hexágonos, os países e o alvo de água da configuração existente.

**Ciclo de vida.** Um efeito de `App` cria o `GameFlow`, o coordenador de saves e uma instância compartilhada de `SaveRepository`. O repositório abre o banco sob demanda. O cleanup descarta o controlador antes do repositório, inclusive no ciclo extra do StrictMode. A composição cria ou restaura o motor local, aguarda a sessão e cria um relógio vinculado a ela antes de publicar a partida. O controlador bloqueia operações concorrentes de gravação, carga e exclusão antes da próxima renderização. Respostas tardias são descartadas quando a tela ou a solicitação mudou. Ao voltar ao menu ou desmontar o `App`, o controlador descarta o relógio antes da sessão. Se a sessão concluir a abertura depois do fim do controlador, ela é descartada antes da criação do relógio.

**Leitura e falhas.** `GameShell` usa `useGameSessionSnapshot(session)`, que passa `subscribe` e `getSnapshot` diretamente a `useSyncExternalStore`. O React cuida da desinscrição na desmontagem. `WorldScreen` recebe o snapshot e um callback de escolha enquanto a sessão está operacional. A tela passa a geografia ao mapa, coordena a inspeção visual e indica o estado da escolha da nação. O formulário preserva a seed e o diagnóstico da falha de geração para permitir uma nova tentativa. Em uma falha da sessão, `GameShell` identifica os dados como o último snapshot confirmado e oferece o retorno ao menu.

**Controles temporais.** `GameShell` passa `game.date` e o relógio a `TimeControls`. O componente usa `useSyncExternalStore` para ler o modo do relógio, a velocidade e o aviso de avanço ainda em conclusão após uma pausa. A projeção conserva sua referência enquanto esses dados forem iguais. `GameDate` formata os campos gregorianos em português sem conversão para horário local. Somente o estado do relógio é anunciado em uma região de status. O Canvas recebe a mesma geografia a cada revisão temporal, e seus efeitos dependem da geografia, do modo e da inspeção.

**Direção visual provisória.** Os tokens em `src/ui/styles/global.css` definem tema escuro azulado, destaque dourado, tipografia de sistema e o azul de referência do oceano `#245577`. Os CSS Modules definem as telas, com painéis que se empilham em janelas estreitas. O globo abstrato do menu é uma ilustração local em SVG.

### 10.4 Guia React para quem vem de Angular

| Conceito familiar | React neste projeto |
| --- | --- |
| Component + template | Função TypeScript com JSX/TSX que retorna a interface |
| `@Input` | Props de leitura recebidas do componente pai |
| `@Output` | Callback passado por props, como `onSelect` |
| Campo de estado do componente | `useState` para valores locais que afetam renderização |
| Serviço compartilhado / observable | `GameSession` + store externa e hook de leitura |
| Lifecycle de montagem/destruição | `useEffect` para sincronizar sistemas externos e cleanup, não para simular o jogo |
| Referência de elemento | `useRef` (Canvas, câmera ou valor imperativo) |
| Provedor compartilhado | Context opcional para fornecer a sessão, não para duplicar o estado |

Exemplo ilustrativo de componente controlado:

```tsx
interface CountryButtonProps {
  name: string;
  selected: boolean;
  onSelect: () => void;
}

export function CountryButton({ name, selected, onSelect }: CountryButtonProps) {
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}>
      {name}
    </button>
  );
}
```

O pai decide qual país está selecionado e passa o callback. A regra de gerar países não vive no botão. React re-renderiza quando props/estado/subscrições mudam. Não alterar props diretamente; manter render puro, sem RNG, geração, ticks, saves ou despacho de comandos no corpo do componente. Effects devem limpar listeners e `requestAnimationFrame`; StrictMode pode executar ciclos adicionais de setup/cleanup no desenvolvimento. Não usar effects para copiar valores derivados em novo estado; calcular diretamente. `useMemo`/`useCallback` somente se houver ganho ou necessidade de identidade estável. Aprender JSX, props, estado, eventos, listas/keys e hooks construindo P1; não estudar todas as bibliotecas antes de começar.

### 10.5 Escolha da nação em P1.2-06

O cabeçalho de `WorldScreen`, o painel e a lista leem `selectedPlayerCountryId` do snapshot. A lista continua usando `aria-pressed` para identificar o país inspecionado. O rótulo **Minha nação** vem separadamente da escolha publicada pelo motor. O painel exibe **Nação estrangeira** quando a inspeção aponta para outro país.

Enquanto a partida estiver sem nação e houver um país válido inspecionado, o painel oferece **Jogar com [país]**. `WorldScreen` guarda o ID em confirmação e limpa a intenção se a inspeção mudar de país ou for encerrada. O painel avisa que a escolha é definitiva nesta partida e oferece confirmação e cancelamento. Confirmar entrega o ID que estava na confirmação a `GameShell`. Abrir, cancelar e inspecionar são ações locais.

`GameShell` consulta a sessão antes de enviar `choose-country`. Uma referência por operação bloqueia cliques repetidos no intervalo antes da renderização do estado pendente. O sucesso publica uma revisão e reaproveita as referências de `world` e dos indicadores. A mesma geografia conserva câmera, zoom, modo e inspeção. Uma rejeição esperada mostra a mensagem de `CommandResult`. Se a sessão passa a `failed`, a interface bloqueia novas escolhas e identifica o último snapshot confirmado, mesmo que a execução tenha ocorrido antes da falha na leitura. O fim da sessão invalida respostas em andamento. Uma nova partida começa sem escolha.

## 11. Canvas e interação do mapa

P1.2-04 introduziu o Canvas 2D, a câmera e o hit test. P1.2-05 estende o mesmo desenho aos três modos. `MapCanvas` recebe a geografia imutável, `mode`, `inspectedCountryId`, `selectedHexId` e os callbacks `onModeChange` e `onInspectHex`. Os módulos gráficos ficam em `src/ui/features/map/`; os componentes nacionais, em `src/ui/features/country/`.

### 11.1 Geometria e hit test

`hexLayout.ts` projeta os centros pointy-top pela relação `x = s × √3 × (q + r/2)` e `y = s × 3/2 × r`, com raio gráfico `s = 1` por padrão. A inversa usa `q = (√3/3 × x − y/3) / s` e `r = (2/3 × y) / s`. O enquadramento usa os vértices extremos, incluindo o avanço de meia largura da linha ímpar quando ela existe. A lógica de índice continua odd-r e row-major, via `offsetToAxial` e `axialToIndex` do motor. [Red Blob Games — Hex to pixel e pixel to hex](https://www.redblobgames.com/grids/hexagons/#hex-to-pixel)

O hit test subtrai a posição do Canvas na janela, desfaz a câmera e converte o resultado para axial fracionário. O cube rounding adiciona o terceiro eixo `t = −q − r`, arredonda os três e corrige o de maior erro para manter a soma zero. Empates exatos favorecem, em ordem, `t`, `r` e `q` na correção. Cada `Math.round` resolve meio inteiro em direção ao maior inteiro. A aritmética em ponto flutuante pode deslocar pontos matematicamente exatos sobre uma aresta ou um vértice. O hexágono discreto escolhido pode estar fora da grade, caso em que o índice é `null`. [Red Blob Games — Hex rounding](https://www.redblobgames.com/grids/hexagons/#rounding)

### 11.2 Câmera e entrada

`camera.ts` aplica `tela = mundo × zoom + deslocamento` por eixo em pixels CSS. A inversa calcula `mundo = (tela − deslocamento) / zoom`. `fitCamera` centraliza os limites gráficos com margem de até 20 px. A escala vai de 100% a 600% do enquadramento. A roda ancora o zoom no cursor, e os botões usam o centro visível. O limite de deslocamento pode ajustar essa âncora perto das bordas. Em cada eixo, a câmera mantém uma faixa visível que leva em conta até 72 px de margem e desconta os cantos vazios do retângulo da grade com um recuo de até 1,5 raio. O botão **Enquadrar** restaura a vista completa. Ao mudar as dimensões CSS, `resizeCamera` calcula o ponto do mundo no centro anterior e o zoom relativo ao enquadramento anterior. Aplica o mesmo zoom relativo ao novo enquadramento e posiciona a câmera usando esse ponto central. Se o limite de deslocamento exigir correção, ele tem prioridade sobre o centro exato. Uma vista integralmente centralizada permanece enquadrada.

O arraste usa Pointer Events, captura do ponteiro e limiar de 5 px CSS. `pointercancel` e `lostpointercapture` encerram o gesto. Uma soltura após arraste preserva o destaque anterior. Resize ou perda das dimensões durante um gesto encerra o arraste, libera a captura e descarta a soltura como clique. Com foco no Canvas, as setas movem a câmera. O clique identifica terra, mar ou área externa e apresenta terreno e coordenadas na própria tela. Esse destaque é local à UI e mantém a partida na mesma revisão.

### 11.3 Projeção, desenho e ciclo de vida

`politicalMap.ts` projeta a geometria, os centros, as cores e as arestas a partir da referência de `world`. Cada instalação do efeito de `MapCanvas` constrói uma projeção e a reaproveita nos desenhos. Reutiliza `getAxialNeighbors` na ordem leste → sudeste → sudoeste → oeste → noroeste → nordeste. Cada lado compartilhado fica com o hexágono de menor índice. As categorias de aresta são grade, limite provincial, costa, fronteira nacional e contorno externo. Limites provinciais incluem o encontro entre uma província e terra sem província do mesmo país. Uma fronteira entre países tem prioridade sobre a divisão provincial.

`renderer.ts` é compartilhado pelos três modos. `cellFill` escolhe o preenchimento sem recalcular a geometria. O modo político reutiliza as cores nacionais do motor; `mapMode.ts` centraliza a paleta de terrenos e seus rótulos: campo `#A8BC79`, floresta `#3F734D`, montanha `#979DA5`, deserto `#DBBA7D`, mar `#245577`. Legenda e composição territorial usam essa mesma paleta. O modo provincial usa a coloração determinística descrita abaixo. Terras sem província ficam cinzentas e hachuradas; mar continua azul. O destaque nacional percorre todas as células com o mesmo `countryId`, incluindo ilhas. O desenho aplica depois grade, limites provinciais, contorno, costas, fronteiras nacionais e destaque hexagonal. As fronteiras nacionais usam 2 px CSS. No modo provincial, a linha provincial usa 1,25 px em cor escura e, nos outros modos, recebe o estilo da grade. Costas usam um traço mais claro contra o azul do oceano. Hachuras claras identificam terra sem província. Cada aresta é desenhada uma vez. Os oito marcadores de capital continuam em todos os modos, identificados por `capitalHexId` e com tamanho legível em pixels CSS.

`MapCanvas` usa `useRef` para acessar o Canvas e encaminhar controles para o efeito, que detém câmera, ponteiro, projeção e frame pendente. Esse efeito depende somente de `world`. `useEffectEvent` permite que desenho e eventos instalados pelo efeito consultem as props atuais, sem closures obsoletas nem reinstalação dos recursos ao trocar modo ou inspeção. Um efeito separado invalida o desenho quando os valores visuais mudam. O zoom exibido e a disponibilidade do contexto são locais ao Canvas. O `ResizeObserver` mede o tamanho CSS. O buffer usa o tamanho arredondado pelo `devicePixelRatio` e a transformação de desenho incorpora a escala efetiva de cada eixo. O ponteiro continua em pixels CSS. Dimensões nulas suspendem o desenho e conservam a última câmera e o último tamanho válido. A restauração reaplica a regra de resize à última vista válida. Mudança apenas de DPR preserva a câmera, e o Canvas só recebe novos valores de largura e altura do buffer se o arredondamento produzir dimensões diferentes.

O mapa redesenha por invalidação em `requestAnimationFrame`, com um frame pendente por vez para câmera, clique, modo, inspeção, resize ou carregamento. A desmontagem cancela o frame, desconecta o observer e a escuta de densidade, remove os listeners e libera a captura ativa. O ciclo extra de StrictMode instala esses recursos de novo. A tela da partida usa um cabeçalho compacto e aproveita até 88 rem de largura. A coluna lateral tem largura fixa no desktop e se empilha abaixo em janelas menores. O tamanho do Canvas independe do conteúdo do CountryPanel. A confirmação mantém o foco no controle ao cancelar e o leva ao título do painel quando o botão Confirmar sai da tela. A lista por teclado continua sendo a alternativa à inspeção espacial.

O roteiro de teclado percorreu menu, formulário, controles do mapa, modos, lista, confirmação, cancelamento e retorno ao menu. A revisão de pares de cores encontrou 12,74:1 entre texto principal e fundo, 8,41:1 para texto secundário, 3,34:1 para bordas dos controles e 10,4:1 entre foco e superfície. Nas amostras gráficas, a fronteira nacional teve contraste mínimo de 3,24:1 com as cores nacionais, a costa teve 3,45:1 com o mar e a hachura teve 4,00:1 com a terra sem província. Esses resultados cobrem os pares amostrados e o roteiro realizado.

### 11.4 Inspeção nacional e estilos provinciais em P1.2-05

`WorldScreen` eleva o estado visual para o ancestral comum de mapa, lista e painel (**lifting state up**). Mantém `mode`, `inspectedCountryId` e `selectedHexId`, associados à referência do mundo. Uma nova geografia reinicializa esses valores; sair ao menu desmonta a tela e descarta também a câmera. Uma publicação autoritativa com a mesma geografia preserva a exploração. `selectedPlayerCountryId` continua sendo lido exclusivamente do snapshot. Nenhum desses eventos visuais despacha `choose-country`, altera revisão ou consome RNG.

`inspection.ts` define transições puras: clicar em terra inspeciona o proprietário e destaca o hexágono; clicar no mar limpa o país e mantém o hexágono marítimo; clicar fora da grade limpa ambos. A lista inspeciona o país e sempre limpa o hexágono, inclusive ao reinspecionar o mesmo país. Assim não fica no painel um hexágono de outro território. Arrastar preserva a inspeção anterior.

`CountryList` e `MapModeSelector` são componentes controlados: recebem o valor atual por props e notificam o pai por callbacks. Os botões nativos da lista funcionam com Tab, Enter e Espaço e usam `aria-pressed`. Os radios dos modos têm um grupo e navegação nativa por setas. `CountryPanel` não guarda cópias dos dados nacionais: lê `game.countryTerritorialStats` e as referências de capital/província no snapshot. A barra segmentada e os percentuais são dados derivados de contagem/área terrestre. Exibição com uma casa decimal pode somar 99,9% ou 100,1% por arredondamento; os dados numéricos não são normalizados artificialmente. Potencial natural mensal é distinto de produção efetiva e zero materiais é um valor válido.

`provinceColors` monta o grafo de adjacência provincial a partir dos tiles, percorre IDs em ordem lexical e atribui o primeiro índice de cor ainda não usado pelos vizinhos já processados. Reutiliza uma paleta de apresentação; índices adicionais têm uma cor HSL determinística. Províncias não vizinhas podem compartilhar cor. Não usa PRNG, nome nacional ou estado do motor. O resultado independe da ordem de inserção dos dicionários e é reconstruído para cada geografia.

Os testes puros verificam paletas, adjacência, arestas únicas, ilhas, inspeção e preservação do estado autoritativo. Os testes TSX do Vitest renderizam os componentes em HTML no Node e exercitam o renderer com um contexto gráfico controlado; `tsconfig.app.json` inclui esses testes para verificar TSX e tipos DOM sem mudar o isolamento do motor.

`tests/ui/mapInteractions.browser.html` executa separadamente 21 verificações de mapa, 16 de escolha e nove de resize e ciclo de vida com React, StrictMode, ResizeObserver e Canvas reais no navegador servido pelo Vite. Cada conjunto monta uma raiz temporária e a remove ao terminar, inclusive em falha. A fixture do mapa cobre transformação gráfica, identidade do Canvas, cliques, arraste, inspeção, nova geografia e preservação do estado. A fixture da escolha cobre confirmação, cancelamento, duplicidade, rejeição, falha de leitura após execução, preservação da câmera e descarte com resultado tardio. A fixture de resize cobre centro e zoom, viewport de altura zero, recuperação, gesto interrompido, agrupamento e cancelamento de frames e preservação do estado. Nas fixtures de mapa e resize, os eventos de ponteiro são sintéticos e a captura é simulada. A aplicação real é verificada separadamente com gestos nativos. A página de testes roda no servidor de desenvolvimento, fora da build e de `npm run check`.

## 12. Persistência local e compatibilidade

### 12.1 Envelope e restauração em memória

`SaveEnvelope`, em `src/application/saves/saveEnvelope.ts`, representa uma partida exportada com metadados de slot. Os contratos públicos são `createSaveEnvelope(state, metadata)`, `validateSaveEnvelope(input: unknown)` e `restoreSave(input: unknown)`. Os dois primeiros retornam um envelope próprio e avisos geográficos. O terceiro retorna um motor novo e avisos. Todos retornam falhas esperadas com `ok: false`, código, caminho e mensagem.

```ts
interface SaveEnvelope {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  saveFormatVersion: 1
  engineVersion: string
  generatorVersion: string
  rulesVersion: string
  state: GameState
}
```

| Versão | Valor reconhecido | Responsabilidade |
| --- | --- | --- |
| Formato do save | `saveFormatVersion: 1` | Estrutura do envelope |
| Schema da partida | `state.schemaVersion: 8` | Campos autoritativos do motor |
| Motor | `engineVersion: "0.0.0"` | Implementação do motor |
| Gerador | `generatorVersion: "terrain-1.territory-1.province-1.identity-1"` | Versões existentes de terreno, território, províncias e identidades |
| Regras | `rulesVersion: "8"` | Calendário, evolução nacional, Utility AI e registro de decisões |
| Balanceamento | `state.config.balance.balanceVersion: 5` | Configuração econômica persistida |
| Banco IndexedDB | Versão estrutural `1` | Estrutura de stores e índices, independente do conteúdo do save |

A versão agregada é calculada a partir das constantes dos quatro estágios em `src/engine/version.ts`, junto das versões do motor e das regras. O schema 8 persiste decisões e avaliações desde a P2-07. Na calibração final da P2-08, as regras passaram de 7 para 8 por causa da faixa de elegibilidade de juros da IA e da fórmula de crescimento. O peso do estímulo mudou no contrato persistido, que passou de balanceamento 4 para 5. Os sorteios nacionais seguem na versão 2. Os envelopes das regras 7 ficam incompatíveis e permanecem nos slots. A restauração preserva a configuração efetiva de saves compatíveis. Migrações automáticas ficam fora do contrato da P2. Alterar somente o cabeçalho de um save antigo não autoriza seu balanceamento.

A fundação P1 usou schema 2 e regras 1. A P2-01 e a P2-02 usaram schema 3 e regras 2. A P2-03 usou schema 4 e regras 3. A P2-04 usou schema 5 e regras 4. A P2-05 usou schema 6 e regras 5. A P2-06 usou schema 7 e regras 6. As versões do envelope são conferidas antes de validar o estado. Os saves antigos continuam nos slots e recebem diagnóstico de incompatibilidade. As versões anteriores têm históricos parciais ou ausentes para a regra atual. A leitura preserva esses registros, e o novo formato exige apenas dados realmente registrados pelo seu motor.

Cada versão acompanha o contrato correspondente. A forma do envelope e a codificação dos metadados pertencem ao formato. Mudanças nos campos ou nas invariantes obrigatórias de `GameState` pertencem ao schema. Uma incompatibilidade de implementação pertence à versão do motor. Mudanças nos resultados da geração para as mesmas entradas pertencem às versões dos estágios do gerador. Mudanças no resultado da simulação para os mesmos comandos pertencem à versão das regras. Algoritmo, sequência e interpretação do contador têm versão própria no PRNG. A versão estrutural do IndexedDB acompanha alterações na store, na chave ou nos índices.

O ID aceita de 1 a 64 caracteres ASCII entre letras, dígitos, hífen e sublinhado. O nome aceita até 100 unidades UTF-16, exige texto além de espaços e preserva o conteúdo fornecido. Os dois timestamps são explícitos, canônicos em UTC, no formato `YYYY-MM-DDTHH:mm:ss.sssZ`. `updatedAt` deve ser igual ou posterior a `createdAt`. A criação recebe os metadados do chamador.

A leitura verifica as versões antes de validar o conteúdo autoritativo. Para versões reconhecidas, exige os campos definidos e rejeita campos extras também em configuração, RNG, geografia e registros nacionais. Só são consideradas propriedades próprias, enumeráveis e de dados. São recusados getters, tipos sem representação JSON estável, ciclos, arrays esparsos e valores fora dos domínios. Entradas válidas podem ser congeladas ou ter protótipo nulo. A fronteira foi projetada para dados serializados. A validação não garante autenticidade do conteúdo nem isola objetos JavaScript hostis arbitrários.

| Diagnóstico | Condição |
| --- | --- |
| `invalid-envelope` | Estrutura, tipo de versão ou metadado inválido |
| `incompatible-save-format` | Versão do formato diferente da reconhecida |
| `incompatible-engine-version` | Versão do motor incompatível |
| `incompatible-generator-version` | Versão do gerador incompatível |
| `incompatible-rules-version` | Versão das regras incompatível |
| `incompatible-state-schema` | Schema do estado incompatível |
| `invalid-state` | Estado incompatível com o schema ou com suas invariantes |

A validação do PRNG inclui o caminho `$.state.rngState`. Sua mensagem distingue algoritmo ou versão incompatível de contador fora do intervalo inteiro de 32 bits. A versão estrutural maior do IndexedDB é reportada pelo repositório como `database-version`, separadamente do diagnóstico de um envelope.

O formato preserva o estado autoritativo. Data, indicadores, câmera, inspeção, relógio, listeners e operações pendentes ficam fora do envelope. A restauração valida o cabeçalho e delega o estado a `restoreGame` em uma única passagem de validação e cópia. Uma rejeição preserva o conteúdo recebido e a sessão de origem.

### 12.2 Repositório IndexedDB em P1.3-04

`SaveRepository`, em `src/application/ports/saveRepository.ts`, define operações assíncronas independentes do navegador. `createIndexedDbSaveRepository()`, em `src/infrastructure/persistence/indexedDbSaveRepository.ts`, fornece a implementação nativa. A configuração padrão usa o banco `simulador-de-nacoes`, versão estrutural `1`, uma object store `saves` com chave primária `id` e envelopes completos por registro.

| Operação | Transação | Resultado |
| --- | --- | --- |
| `list()` | `readonly`, cursor | Metadados, versões, avisos e validade. Projeta seed, data lógica e nome da nação nos slots válidos. Os válidos vêm por data de atualização decrescente e, em empate, por ID ascendente. Os defeituosos vêm depois, pela ordem das chaves físicas do cursor, com `invalid` ou `incompatible` e seu diagnóstico. |
| `get(key)` | `readonly` | `found` com envelope validado e avisos, `not-found`, `invalid` ou `incompatible`. |
| `put(envelope, mode?)` | `readwrite` | Valida e copia o envelope antes de aguardar o banco. Devolve `stored` após confirmação da transação. O padrão `upsert` insere ou atualiza. `create` faz inserção exclusiva e devolve `occupied` em colisão. `{ replace: metadadosEsperados }` exige um registro válido e com o mesmo nome, criação e atualização dentro da transação. Preserva `createdAt` e impede regressão de `updatedAt`. Pode devolver `not-found`, `occupied`, `invalid` ou `incompatible`. |
| `delete(key)` | `readwrite` | Verifica a existência e remove exclusivamente a chave solicitada na mesma transação. Devolve `deleted` ou `not-found`. |
| `dispose()` | — | Encerra a instância. Transações já iniciadas podem terminar. |

O cursor lê os envelopes para validar o conteúdo, sem publicar a geografia na listagem nem construir motores. Chaves físicas mantêm registros defeituosos localizáveis e excluíveis mesmo quando o ID do envelope é inválido. Ler e listar preservam o conteúdo bruto. Cada leitura válida entrega uma cópia independente.

Os handlers são instalados antes dos pedidos. A operação aguarda `complete` da transação, e um `success` individual apenas disponibiliza o resultado do pedido. `abort` reverte a gravação inteira e preserva o registro anterior. Falhas de abertura ou transação rejeitam a Promise com `SaveStorageError`, código, mensagem em português e, quando disponível, a causa original. Isso cobre indisponibilidade, permissão negada, bloqueio, versão ou estrutura incompatível, chave inválida, cota, cópia, aborto e falhas de conexão ou transação. Conteúdo inválido ou incompatível volta como resultado discriminado do domínio do save. [Evento de confirmação da transação no MDN](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event)

Cada instância abre a conexão sob demanda e compartilha uma única tentativa entre operações concorrentes. Erros deixam a instância livre para tentar novamente. Um evento `blocked` rejeita imediatamente com `open-blocked`. Se a fila nativa ficar sem eventos, a espera da API tem prazo inicial de cinco segundos e retorna `open-timeout`. Chamadas feitas enquanto o pedido abandonado ainda está na fila recebem a mesma rejeição. Se ele concluir tarde, a conexão é fechada. Caso uma atualização de estrutura se inicie para um pedido abandonado, ela é abortada. `versionchange` libera a conexão, e `close` inesperado deixa a próxima operação tentar reabrir. Um banco estruturalmente mais recente permanece intacto e produz `database-version`. O descarte idempotente rejeita operações novas e as que aguardam abertura. [Ciclo de conexão do IndexedDB](https://www.w3.org/TR/IndexedDB-3/#opening-a-database-connection)

O IndexedDB pertence à origem, dada por protocolo, host e porta. Recomenda-se usar sempre `http://localhost:5173` no desenvolvimento. `127.0.0.1`, outra porta e outro protocolo selecionam origens diferentes. Os dados locais dependem do perfil e do navegador, e podem ser removidos pelas configurações do site. Sincronização entre abas, backup e nuvem ficam fora do escopo.

### 12.3 Salvamento manual e carregamento em P1.3-05

`GameFlow` pausa o relógio de forma síncrona ao abrir **Salvar partida**. Enquanto o diálogo estiver aberto, a interface bloqueia reprodução, escolha de nação e saída. É possível gravar antes da escolha da nação. Ao confirmar uma gravação, `SaveCoordinator` solicita `GameSession.exportState()`. A fila inclui qualquer avanço já solicitado e fornece o estado autoritativo completo, com RNG. A sessão permanece pausada ao fechar o diálogo, inclusive após cancelar. A saída da partida também pausa e pede confirmação sobre a perda de alterações em memória.

O formulário possui o nome em edição e a confirmação de sobrescrita. O novo slot usa `crypto.randomUUID()` e inserção exclusiva. A composição fornece timestamps UTC com milissegundos. Uma atualização confirmada consulta novamente o slot, preserva ID e `createdAt` e usa o maior valor entre o horário atual e o `updatedAt` anterior. A gravação só é anunciada após `stored`. Uma falha na atualização posterior da lista tem mensagem própria. O diálogo usa a modalidade nativa para conter o foco e devolvê-lo ao controle que abriu a operação.

**Carregar partida** está disponível no menu. A lista mostra a data do mundo e a última gravação real separadamente. Ao confirmar a carga, o coordenador consulta novamente o registro e solicita `restoreLocalEngineFromSave`. O controlador cria uma nova sessão e um relógio pausado em 1×, então publica a partida. O mapa abre enquadrado no modo político. Em falha de composição, a sessão ou porta criada é liberada e a tela de slots continua disponível.

A exclusão exige confirmação e usa a chave física do registro. A tela aguarda o resultado da transação antes de atualizar a lista. Registros inválidos e incompatíveis permanecem identificados e podem ser excluídos. Os erros de armazenamento são traduzidos para mensagens curtas, com nova tentativa pela interface quando aplicável. Uma falha autoritativa desabilita o salvamento. Autosave, sincronização entre abas, migração automática e importação ou exportação de arquivos pela interface ficam fora desta entrega.

Na revisão P1.3-06, uma confirmação de sobrescrita antiga pôde substituir um save mais recente que conservava a mesma criação. O coordenador compara `name`, `createdAt` e `updatedAt` com o slot exibido. O repositório repete a verificação na mesma transação `readwrite` que grava. Ao detectar a mudança, a interface pede uma atualização da lista. Uma alteração que preserve os três campos pode passar despercebida. Se houver suporte a edição concorrente ou múltiplas abas no futuro, avaliar uma versão explícita do registro para condicionar a escrita.

## 13. Web Workers e desempenho

A execução atual usa o adaptador local. A P1.2 mede a interação com o mapa e a P1.3-02 verifica o relógio durante essa interação. A partir de P2, um Worker poderá hospedar o mesmo motor se medições identificarem impacto na responsividade. Nesse desenho, a UI e IndexedDB ficam na thread principal e a instância autoritativa fica no Worker.

O protocolo futuro usa mensagens tipadas com `requestId`, `sessionId`, tipo e payload: `init`, `restore`, `dispatch`, `snapshot`, `export`, `dispose`. Respostas correlacionadas retornam resultado, revisão, estado ou erro. Processar mensagens em ordem, aceitar uma operação por vez; ignorar mensagens de sessões antigas após troca. Dados precisam ser compatíveis com structured clone; não transmitir funções ou classes com comportamento. O adaptador traduz mensagens para `EnginePort`. Uma resposta por lote de avanço é suficiente; não enviar cada hexágono a cada frame. `new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' })` é um padrão suportado pelo Vite. Medir custo de cópia antes de introduzir transferables, buffers ou memória compartilhada. Evitar `SharedArrayBuffer` no MVP.

Definir metas práticas e testar no computador real do proprietário. Como referência, buscar interação de mapa fluida e evitar lotes que bloqueiem a thread principal por períodos perceptíveis; metas quantitativas dependem de perfil e dispositivo. Coletar tempo de geração, custo de tick, duração de batch, tamanho de save e número de eventos. Se acelerar anos, processar lotes limitados e interrompíveis. Não presumir que o navegador aguenta 100 anos em determinado tempo sem medir. `requestAnimationFrame` é para apresentação; o motor opera por tempo lógico, inclusive em testes.

### 13.1 Medição do mapa em P1.2-07

Firefox 161.0.1 headless, Linux x86-64, Intel Core i5-7200U, Vite em desenvolvimento com StrictMode, janela 1440 × 900, DPR 1 e 768 hexágonos. Uma instrumentação temporária envolveu a projeção e a função de desenho com `performance.now()`. O primeiro desenho foi amostrado em 20 partidas. O zoom e o arraste usaram 40 rajadas de oito entradas na seed `0`. A troca de modo percorreu 36 mudanças. P95 por ordem de amostra, com posição `ceil(0,95 × n)`.

| Medida em ms | Amostras | Média | Mediana | P95 | Máximo |
| --- | ---: | ---: | ---: | ---: | ---: |
| Construção da projeção | 40 | 2,55 | 2 | 4 | 8 |
| Desenho do mapa completo | 20 | 6,80 | 7 | 8 | 9 |
| Desenho no zoom | 40 | 5,65 | 6 | 8 | 8 |
| Desenho no arraste | 40 | 4,45 | 4 | 6 | 8 |
| Desenho na troca de modo | 36 | 5,50 | 5 | 7 | 8 |
| Troca de modo até observar o desenho | 36 | 16,83 | 17 | 20 | 21 |

As 320 entradas de zoom e as 320 de arraste pediram 40 frames por fase. As 36 mudanças de modo pediram 36. O máximo observado foi um frame pendente por Canvas, com zero desenhos em 600 ms de repouso. Nenhuma das interações ou a escolha na mesma geografia reconstruiu a projeção. Tempos de desenho cobrem execução JS e chamadas síncronas do Canvas; a última linha inclui a espera para observar a execução. Rastreamento de composição e tempo real até a apresentação ficaram fora do ensaio. A 60 Hz, 16,7 ms é o intervalo nominal do frame completo, compartilhado com eventos, layout, pintura e composição.

O roteiro visual percorreu cinco tamanhos de janela, de 390 × 740 a 1920 × 1080. Na janela de 1024 × 768, a mesma vista usou buffers de 604 × 353, 755 × 442, 906 × 530 e 1208 × 707 para DPRs 1, 1,25, 1,5 e 2. O hit test identificou o mesmo hexágono de referência nos quatro casos. O ensaio usou emulação de DPR, sem transição entre monitores físicos.

Em 20 ciclos com seeds variadas e repetidas, houve uma sessão e um Canvas ativos por partida, 20 descartes de adaptador e 40 inscrições/desinscrições da store devido ao ciclo extra de StrictMode. O balanço final ficou em zero para listeners do Canvas, ResizeObservers, listeners de matchMedia e frames pendentes. Houve 21 cancelamentos de frames. A captura em andamento deixou de existir ao remover o Canvas. A fixture também verificou cancelamento de gesto durante resize e descarte de operação de escolha pendente. As APIs de medição de heap consultadas não estavam disponíveis no Firefox usado. Os contadores verificam o ciclo de vida no ensaio, sem demonstrar ausência geral de vazamentos.

### 13.2 Medição do relógio em P1.3-02

O roteiro da seed `0` no Firefox 161.0.1 com Vite e StrictMode usou instrumentação temporária no adaptador do relógio e no Canvas. Em 3,169 s a 10×, sem interações com o mapa, 30 comandos avançaram 30 dias. Os máximos observados foram um timer futuro e uma operação temporal em andamento. Houve zero desenhos do Canvas e zero reconstruções da projeção nessa janela.

Na etapa de exploração simultânea a 10×, cinco comandos avançaram cinco dias durante a troca de modo, seleção de Celseena, zoom, arraste e redimensionamento de 1440 × 1000 para 1250 × 960. Houve 12 desenhos e nenhuma reconstrução da projeção. O Canvas e a referência geográfica foram preservados, assim como o centro observado, 156% de zoom e o destaque do hexágono `hex:199` após o resize. A amostra cobre o calendário atual. O custo das regras econômicas será medido quando elas integrarem os ticks.

### 13.3 Medição da exportação e restauração em P1.3-03

Node.js 26.14.0, Linux x86-64, Intel Core i5-7200U, seeds `0`, `32`, `64` e `4`, com 768 hexágonos por mundo. Após cinco anos lógicos houve dez aquecimentos e 30 amostras por seed e operação. A medição usou `performance.now()` em operações síncronas com dados em memória. A desserialização do JSON ficou fora dos tempos de validação e restauração.

| Operação | Mediana (ms) | P95 (ms) |
| --- | ---: | ---: |
| Exportação do motor, com cópia profunda | 0,061 | 0,130 |
| Criação do envelope | 3,858 | 6,802 |
| Validação do envelope já interpretado | 3,874 | 6,393 |
| Restauração completa pelo envelope | 4,086 | 6,917 |
| Validação e cópia do estado pela API do motor | 3,886 | 6,049 |
| Verificação estrutural e cópia do mundo isoladas | 2,677 | 4,374 |
| Cálculo isolado dos indicadores territoriais | 0,107 | 0,203 |

Os tempos isolados ajudam a identificar o trabalho executado e variam entre amostras. A restauração completa inclui a criação do motor, o congelamento e a montagem do snapshot. Em JSON compacto UTF-8, os estados ocuparam de 73.906 a 73.920 bytes e os envelopes de 74.159 a 74.173 bytes. Na seed `0`, foram 73.920 e 74.173 bytes respectivamente. A medição serve de referência desta implementação, sem limiar obrigatório.

### 13.4 Medição do IndexedDB em P1.3-04

Firefox 161.0.1 headless em perfil temporário, Vite em `http://127.0.0.1:5196`, Linux x86-64 e Intel Core i5-7200U. A fixture usou as seeds `0`, `32`, `64` e `4`, cada uma com 768 hexágonos, para cinco aquecimentos e 25 amostras por operação. A abertura foi medida de `indexedDB.open` até o evento nativo de sucesso. As demais operações foram medidas pela Promise pública, com a conexão já aberta. Criação de envelope e serialização JSON ficaram fora dessas medições.

| Operação | Mediana (ms) | P95 (ms) |
| --- | ---: | ---: |
| Abertura de banco novo | 59 | 78 |
| Abertura de banco existente | 11 | 11 |
| Gravação confirmada | 7 | 13 |
| Atualização confirmada | 10 | 14 |
| Leitura e validação | 6 | 8 |
| Listagem de quatro saves | 22 | 27 |
| Exclusão confirmada | 1 | 2 |
| Validação isolada de um envelope | 4 | 8 |

Gravação, atualização, leitura e listagem incluem a validação aplicada pelo repositório. A validação isolada foi medida à parte e ajuda a entender o custo da inspeção de conteúdo na listagem. As amostras verificam o comportamento local da implementação, sem limiares de desempenho ou estimativa do espaço em disco.

### 13.5 Medições da P2-01

Linux Mint 22.3, Intel Core i5-7200U e Node.js 26.14.0. Foram 15 aquecimentos e 300 amostras síncronas, com seeds de `0` a `99` para cada alvo de água e o orçamento de 24%. A medição usou o motor real e instrumentação externa temporária pelo relógio monotônico do Node. Exportação copia o estado. Validação e restauração recebem o envelope já em memória. O p95 usa o percentil empírico por ordem. Os valores descrevem este ambiente.

| Operação | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| Criação da partida completa | 9,047 | 14,939 |
| Geração geográfica com validação | 8,685 | 14,571 |
| Sorteio e inicialização do estado nacional | 0,040 | 0,075 |
| Congelamento dos dados e derivação nacional | 0,135 | 0,269 |
| Montagem do primeiro snapshot sobre as referências preparadas | 0,003 | 0,008 |
| Exportação de `GameState` | 0,054 | 0,105 |
| Validação do envelope | 4,003 | 6,064 |
| Restauração do envelope | 4,206 | 6,653 |

O tamanho é o JSON UTF-8 sem compressão e inclui metadados idênticos em todas as amostras. O envelope v1 com schema 3 variou de 79.280 a 83.297 bytes, com mediana de 81.342,5 e p95 de 83.268. O aumento mediano de 7.174 bytes foi calculado comparando a mesma geografia e metadados na estrutura do schema 2. A seed `0` com 45% de água passou de 74.161 para 81.343 bytes. A geração geográfica domina o tempo de abertura nessas amostras.

### 13.6 Medições da P2-02

Node.js 26.14.0 em Linux Mint 22.3, Intel Core i5-7200U. Foram 30 lotes de aquecimento e 300 lotes medidos por operação, usando os 300 mundos inéditos com o perfil padrão carregado em memória. Cada lote repetiu 64 vezes a projeção dos oito países de forma individual ou pela função agregada. A ordem dos modos alternou entre lotes. O relógio monotônico mediu o lote e a duração foi dividida pelo número de chamadas. A amostra contém 153.600 chamadas individuais e 19.200 chamadas agregadas. O p95 é o percentil empírico por ordem.

| Operação | p50 (µs) | p95 (µs) |
| --- | ---: | ---: |
| Projeção individual | 0,163 | 0,370 |
| Lote de oito países | 2,101 | 5,047 |

As medições cobrem a produção da projeção com os dados nacionais e territoriais já disponíveis. Geração geográfica, persistência e renderização ficam fora dessas amostras.

### 13.7 Medições da P2-03

Node.js 26.14.0 em Linux Mint 22.3, Intel Core i5-7200U. Foram usados os quatro mundos de referência e os dois orçamentos, com 30 aquecimentos e 300 amostras por operação. Cada amostra de cálculo puro é a média de 64 chamadas sobre entradas preparadas em memória. As demais operações têm uma chamada por amostra. A montagem de cada motor de entrada foi feita fora da janela de medição. O P95 é o percentil empírico por ordem.

| Operação | Mediana (ms) | P95 (ms) |
| --- | ---: | ---: |
| Cálculo fiscal de um país | 0,014 | 0,023 |
| Fechamento completo de oito países | 0,117 | 0,162 |
| Lote de 29 dias sem fechamento | 0,021 | 0,031 |
| Lote de 31 dias com um fechamento | 0,184 | 0,317 |
| Lote de 31 dias com dois fechamentos | 0,277 | 0,515 |
| Exportação de estado após fechamento | 0,101 | 0,152 |
| Restauração de envelope com fechamento | 4,464 | 6,561 |

O envelope é JSON UTF-8 sem compressão. Antes do primeiro fechamento, a mediana/P95 foi de 81.610/81.614 bytes. Após dois fechamentos, foi de 88.751/88.781 bytes. Na comparação pareada, o acréscimo mediano foi de 7.144 bytes. O save guarda um registro mensal independentemente de quantos meses foram processados.

### 13.8 Medições da P2-04

Node.js 26.14.0 em Linux Mint 22.3, Intel Core i5-7200U. Para as operações individuais, foram usados oito perfis (quatro seeds e dois orçamentos), 30 amostras de aquecimento e 300 medidas por operação. Cada amostra de evolução pura e fechamento de oito países é a média de 64 chamadas. As demais operações têm uma chamada por amostra. Para cada horizonte headless, houve oito aquecimentos e 40 amostras. As simulações partem da nação escolhida e usam lotes de até 31 dias. Geração, preparo dos estados e IndexedDB ficam fora das janelas de medição. P95 é o percentil empírico por ordem.

| Operação | Amostras | Mediana (ms) | P95 (ms) |
| --- | ---: | ---: | ---: |
| Evolução pura de um país, após entradas fiscais e físicas | 300 | 0,0014 | 0,0023 |
| Fechamento completo de oito países | 300 | 0,148 | 0,210 |
| Lote de 29 dias sem fechamento | 300 | 0,020 | 0,032 |
| Lote de 31 dias com um fechamento | 300 | 0,215 | 0,419 |
| Lote de 31 dias com dois fechamentos | 300 | 0,333 | 0,634 |
| Exportação em memória após dois fechamentos | 300 | 0,119 | 0,182 |
| Restauração do envelope em memória | 300 | 4,775 | 7,355 |
| Headless por 10 anos | 40 | 29,28 | 47,91 |
| Headless por 50 anos | 40 | 141,56 | 181,01 |
| Headless por 100 anos | 40 | 295,06 | 348,74 |

O envelope mede JSON UTF-8 sem compressão. Antes do fechamento, a mediana/P95 foi de 83.776/83.782 bytes. Após dois fechamentos, foi de 94.681/94.717 bytes. O acréscimo mediano pareado foi de 10.902 bytes. O tamanho mantém apenas um período econômico.

### 13.9 Medições da P2-05

Node 26.14.0, Linux Mint 22.3, Intel Core i5-7200U. Foram feitas 20 iterações de aquecimento e 100 amostras por operação na seed 0, usando relógio monotônico fora do motor. A consulta é medida por lote de 100 candidatos idênticos. Cada amostra de comando começa com a mesma abertura restaurada. O despacho inclui publicação do snapshot. O fechamento inclui o lote de 30 dias com oito países. A restauração lê o envelope em memória e valida o estado.

| Operação (ms) | Mediana | P95 |
| --- | ---: | ---: |
| Consulta de disponibilidade | 0,0018 | 0,0033 |
| Despacho econômico | 0,030 | 0,053 |
| Lote com fechamento | 0,289 | 0,542 |
| Restauração do envelope | 5,240 | 7,692 |

O mesmo envelope neutro da seed 0 após cinco fechamentos, com os mesmos metadados, passou de 94.715 a 97.490 bytes em JSON UTF-8.

### 13.10 Medições da P2-06

Node v26.14.0 em Linux Mint 22.3, Intel Core i5‑7200U. Relógio monotônico fora do motor, seed 0, com oito governantes no fechamento headless. As avaliações usam o mesmo estado de encerramento, e a escolha usa duas alternativas com sorteio. A execução mede a segunda validação e a preparação da transição. A restauração lê um envelope em memória. Geração e operações do IndexedDB ficam fora da medição.

| Operação (ms) | Amostras | Aquecimento | Chamadas por amostra | Mediana | P95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Avaliação de um governante | 200 | 30 | 30 | 0,0124 | 0,0234 |
| Escolha ponderada | 200 | 30 | 100 | 0,00032 | 0,00058 |
| Validação e preparação da execução | 200 | 30 | 50 | 0,0016 | 0,0024 |
| Fechamento de oito países com IA | 200 | 30 | 12 | 0,206 | 0,353 |
| Headless por dez anos | 20 | 5 | 1 | 23,78 | 31,46 |
| Headless por cinquenta anos | 20 | 5 | 1 | 126,05 | 132,53 |
| Restauração | 100 | 20 | 1 | 5,120 | 6,908 |

O envelope JSON UTF-8 após seis fechamentos na partida padrão da seed 0 tinha 99.375 bytes.

### 13.11 Medições da P2-07

Node v26.14.0 em Linux Mint 22.3, Intel Core i5-7200U, seed 0. O benchmark usa relógio monotônico externo ao motor. O histórico curto usa cinco fechamentos e o denso tem 335 decisões aceitas, com três países no limite de 60. A versão 7 da mesma seed após cinco fechamentos ocupa 99.332 bytes. Os envelopes da versão 8 ocupam 107.218 bytes no cenário curto e 207.316 bytes no cenário denso, em JSON UTF-8 compacto.

| Operação (ms) | Amostras | Chamadas por amostra | Mediana | P95 |
| --- | ---: | ---: | ---: | ---: |
| Fechamento com IA, antes de reter o histórico | 200 | 10 | 0,246 | 0,488 |
| Fechamento com retenção e cursor | 200 | 10 | 0,262 | 0,503 |
| Exportação com histórico curto | 200 | 8 | 0,060 | 0,107 |
| Exportação com histórico denso | 200 | 8 | 0,099 | 0,165 |
| Restauração com histórico curto | 100 | 1 | 5,696 | 8,573 |
| Restauração com histórico denso | 100 | 1 | 8,966 | 13,568 |

Foram 30 amostras de aquecimento nas medidas de fechamento e exportação, e 20 na restauração. As duas variantes de fechamento usam o mesmo estado e alternam a ordem de execução. A diferença pareada de retenção e orquestração foi de 0,011 ms na mediana. Ambas já constroem os registros candidatos durante a fase autônoma, de modo que essa diferença mede a incorporação ao histórico e ao cursor. Os tempos excluem geração e I/O do IndexedDB.

Em Firefox 161.0.1, no viewport 1366×768 e com Economia aberta, o roteiro avançou de 1º a 31 de janeiro em 10×, sem mudar a inspeção. Na build de desenvolvimento, a instrumentação de commits registrou 32 commits React no intervalo entre iniciar e pausar, 30 renderizações de `GameShell`, 31 de `CountryPanel`, 32 de `NationalEconomy` e 32 de `MapCanvas`. A contagem de limpezas do Canvas permaneceu em 3, portanto o avanço e o fechamento somaram zero redesenhos do mapa. As contagens de componentes usam a árvore React de desenvolvimento. Elas medem frequência em um único roteiro, sem estimar a duração do render nem o custo da build de produção.

### 13.12 Medições da P2-08

Node 26.14.0, Linux Mint 22.3, Intel Core i5‑7200U. A seed 0 e o mesmo histórico cheio foram reutilizados. A criação é medida de ponta a ponta. Inicialização nacional, geração de governantes e Utility AI usam entradas já preparadas. Para lotes e comandos, a preparação da instância fica fora da janela. Restauração e validação operam em memória. O headless mede o fechamento interno com oito governantes, sem Canvas e sem I/O. A tabela usa mediana e P95 em ms, com relógio monotônico externo ao motor.

| Operação | Amostras | Aquecimento | Chamadas por amostra | Mediana | P95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Criação de partida | 60 | 10 | 1 | 12,721 | 17,468 |
| Inicialização nacional | 120 | 20 | 8 | 0,025 | 0,058 |
| Inicialização dos governantes | 120 | 20 | 20 | 0,011 | 0,027 |
| Avaliação da Utility AI | 120 | 20 | 25 | 0,009 | 0,025 |
| Fechamento com oito NPCs | 120 | 20 | 10 | 0,261 | 0,527 |
| Lote sem fechamento | 120 | 20 | 1 | 0,014 | 0,023 |
| Lote com um fechamento | 120 | 20 | 1 | 0,472 | 0,835 |
| Lote com dois fechamentos | 120 | 20 | 1 | 0,681 | 1,205 |
| Despacho econômico | 120 | 20 | 1 | 0,040 | 0,068 |
| Exportação com 480 decisões | 120 | 20 | 5 | 0,119 | 0,227 |
| Validação com 480 decisões | 120 | 20 | 1 | 9,647 | 12,589 |
| Restauração do envelope cheio | 120 | 20 | 1 | 11,297 | 14,858 |
| Headless de 10 anos | 22 | 5 | 1 | 29,392 | 37,575 |
| Headless de 50 anos | 22 | 5 | 1 | 138,030 | 154,486 |
| Headless de 100 anos | 22 | 5 | 1 | 295,593 | 570,444 |

O envelope sintético ocupou 235.948 bytes UTF-8. No Firefox, doze ciclos reais de gravar, sobrescrever, restaurar e excluir slots densos, alternando exclusão a cada quatro gravações, ficaram entre 235.939 e 238.703 bytes. Os oito países chegaram a 60 decisões cada. Doze comparações divergiram na ordem de enumeração das chaves, e a comparação canônica confirmou conteúdo igual em todas. A continuidade usa igualdade de dados, com o ordinal definindo a ordem das decisões.

Em dois roteiros de 30 avanços em 10× no Firefox 161.0.1, a contagem de limpezas do Canvas ficou em três antes e depois, tanto no servidor de desenvolvimento quanto na build de produção. Os dois roteiros tiveram 32 commits React no trecho medido. Em desenvolvimento, houve 30 renderizações de GameShell, 31 do CountryPanel e 32 de NationalEconomy e MapCanvas. Na build de produção, o intervalo observado entre alterações de data no DOM teve mediana de 102 ms e P95 de 109 ms. Da mutação do DOM ao callback de pintura, a mediana ficou abaixo da resolução de 1 ms e o P95 foi de 13 ms. Essa última medida cobre a espera por um frame e não isola a duração do render React. Houve três carregamentos e descartes consecutivos na build. Os custos do comando e do fechamento estão bem abaixo dos 100 ms por dia no hardware medido. A evidência atual não indica necessidade de Worker.

### 13.13 Medições da calibração final da P2-08

Linux x86-64, Core i5-7200U, Node 26.14.0, Firefox 161.0.1. As medições Node usaram `performance.now()` com a seed 0. A criação teve 10 aquecimentos, as simulações 5, e as demais operações 20. Preparação de fixtures ficou fora dos intervalos. As operações menores foram repetidas no mesmo intervalo e a duração foi dividida pelo número de chamadas. Os números headless medem o próprio motor por 120, 600 ou 1.200 fechamentos, com oito governantes, sem interface ou auditoria do runner.

| Operação | Amostras | Mediana (ms) | P95 (ms) |
| --- | ---: | ---: | ---: |
| Criação de partida | 60 | 12,535 | 21,939 |
| Inicialização nacional | 120 | 0,032 | 0,060 |
| Inicialização de governantes | 120 | 0,011 | 0,026 |
| Avaliação da Utility AI por governante | 120 | 0,013 | 0,023 |
| Fechamento com oito governantes | 120 | 0,256 | 0,502 |
| Lote sem fechamento | 120 | 0,014 | 0,025 |
| Lote com um fechamento | 120 | 0,475 | 0,867 |
| Lote com dois fechamentos | 120 | 0,708 | 1,228 |
| Despacho de ação econômica | 120 | 0,041 | 0,072 |
| Exportação de estado cheio | 120 | 0,117 | 0,230 |
| Validação de estado cheio | 120 | 9,515 | 12,904 |
| Restauração de envelope cheio | 120 | 10,721 | 13,247 |
| Headless 10 anos | 22 | 31,303 | 40,336 |
| Headless 50 anos | 22 | 128,401 | 135,000 |
| Headless 100 anos | 22 | 272,790 | 281,794 |

O envelope de benchmark com 480 decisões ocupou 235.949 bytes. Doze ciclos nativos de gravação, leitura, sobrescrita e exclusão de históricos cheios registraram 235.940 a 238.713 bytes. No trecho observado a 10×, foram 32 commits React no desenvolvimento e 32 na produção, com zero desenhos adicionais do Canvas em ambos. Na build de produção, 30 amostras entre mudanças de data tiveram mediana de 102 ms e P95 de 118 ms. O tempo observado do fim do commit ao próximo quadro teve mediana de 0 ms e P95 de 17 ms no instrumento do navegador. Essa amostra mede a cadência e a apresentação de quadros no Firefox headless. A medição em produção abrangeu commits e apresentação de quadros. O tempo do fechamento ficou bem abaixo do intervalo nominal de 100 ms por tick a 10×. A cadência de apresentação medida variou em torno desse intervalo. As medições preservam a execução local na thread principal.

## 14. Testes e critérios de conclusão

Vitest executa os testes headless com o motor real e sem JSDOM. `tsc -b` verifica os projetos separadamente da transformação do Vite. `npm run typecheck:engine` verifica o motor com ES2023, sem bibliotecas de navegador ou tipos de Node.js. O ESLint verifica estilo e restringe as importações do motor à própria camada. As fixtures de Canvas rodam no navegador com o Vite e complementam o roteiro na aplicação real.

| Categoria | Exemplos |
| --- | --- |
| Unitário | RNG, conversão hexagonal, vizinhança, calendário, validadores, fórmulas isoladas |
| Invariantes de geração | Várias seeds, 8 países, capitais terrestres, propriedade única, províncias conectadas |
| Integração do motor | Mesmos comandos + seed geram mesmo estado; comando inválido não muda RNG/estado; pausa respeitada |
| Relógio da aplicação | Tempo e agendamento controlados, frações, velocidades, visibilidade, operação pendente, falhas e descarte |
| Restauração em memória | Fronteira da fila, versões, geografia válida, snapshot reconstruído e PRNG preservado |
| Eleições P3 | Oito semanas, três ações, dois debates, votos somam 100%, pesquisas estáveis, mundo congelado |
| Persistência | Ciclo de abertura e operações nativas em banco isolado, recarga, reinício, round-trip, continuidade e preservação do registro após abort |
| Interface de slots | Fila e pausa antes de salvar, confirmação de gravação, composição da sessão restaurada, cancelamento, navegação e descarte de respostas tardias |
| Política/recursos M1/M2 | Cadeiras preservadas, autoridade, liderança permanente, reservas não negativas, efeitos de rota únicos |
| IA | Ação sem autoridade/orçamento rejeitada, diversidade de decisões, reprodutibilidade |
| Longa duração P2+ | Simular várias seeds por 10/50/100 anos; finitude, limites, recuperação e logs de problemas |
| Jogabilidade | Teste manual de ciclo completo, derrota e retorno, legibilidade dos efeitos, ritmo das eleições |

Fixtures pequenas e seeds fixas para falhas reproduzíveis. Testes de propriedades simples podem iterar centenas de seeds sem biblioteca adicional. Comparar snapshots sem timestamps reais, que não pertencem à simulação. Aumentar testes a cada módulo. O objetivo é detectar problemas antes de integrar outros sistemas; testes não demonstram diversão nem substituem partidas manuais.

`npm run check` executa lint, typecheck, testes e build. P1.3-03 passou com 497 testes do Vitest, preservando os dez hashes geográficos de referência e os testes do relógio. As 46 verificações das fixtures passaram no Firefox 161.0.1 headless. Nas seeds `0`, `32` e `64`, restaurar em 01/01/2035 e continuar até 01/01/2040 produziu o mesmo `GameState` de uma partida contínua, com dia 3.652 e revisão 119. A seed `4` preservou seu aviso legítimo de potencial de materiais. A lista de scripts e a execução local estão no [README.md](README.md#executar-localmente).

Na P1.3-04, `npm run check` passou com 510 testes, incluindo 13 novos testes Vitest sobre abertura, prazo, descarte, validação antes de gravar e tradução de erros. A fixture `tests/ui/saveRepository.browser.html` passou em 25 verificações nativas no Firefox, além da preparação do save, da verificação após recarregar, da verificação em outro processo do Firefox com o mesmo perfil e da remoção do banco isolado. O save de persistência manteve o dia 1.826 e a revisão 60. A fixture verificou rollback real após sucesso individual da gravação, preservação de registros inválidos, bloqueio nativo e rejeição de uma versão estrutural mais recente. As seeds `0`, `32`, `64` e `4` preservaram o estado completo e a igualdade após mais 45 dias com os mesmos comandos.

Na P1.3-05, os 16 novos testes de integração controlam as respostas do repositório e usam o motor, a sessão e o relógio reais. No Firefox 161.0.1 em perfil isolado, passaram as 46 verificações de mapa e as 25 verificações nativas de IndexedDB. O roteiro pela interface com StrictMode comparou o estado autoritativo integral ao recarregar a página e ao abrir um novo processo do Firefox na mesma origem e no mesmo perfil. A seed `0` foi restaurada com Arraélia no dia 5, revisão 6, e depois no dia 9, revisão 10, após sobrescrita confirmada. A seed `4` restaurou dia e revisão zero, sem nação, com um aviso geográfico válido. O roteiro cobriu teclado e foco, cinco resoluções na lista, cancelamentos, resposta tardia de listagem, registro removido após listagem, incompatibilidade e exclusão com chave numérica. Uma colisão de ID e um abort nativo durante sobrescrita preservaram o registro anterior. O console ficou sem erros.

### 14.1 Auditoria da fundação na P1.3-06

O Vitest passou com 529 casos, incluindo os 526 de referência, os 23 testes do relógio e os dez hashes geográficos. A revisão do grafo de imports de 69 módulos TypeScript confirmou as fronteiras de camada e a ausência de ciclos, inclusive nos imports de tipos. O typecheck isolado usa ES2023 para validar o motor sem DOM.

As verificações de corrupção em memória incluem campos ausentes e extras, seed, configuração e referências geográficas, combinações impossíveis de dia e revisão, PRNG, valores não serializáveis, ciclos e accessors. A restauração rejeita as cópias alteradas sem publicar um motor, regerar o mundo ou modificar a entrada. A fase `audit` da fixture IndexedDB adiciona nove registros defeituosos de teste, incluindo incompatibilidades independentes de formato, schema, motor, gerador, regras e PRNG, além de dimensões e hexágonos ausentes ou duplicados. A leitura e a listagem preservam o registro bruto. O roteiro pela interface mostra os diagnósticos e mantém a exclusão explícita.

No Firefox 161.0.1, passaram as 46 verificações de mapa e as 25 nativas de IndexedDB. Na fase ampliada, um abort nativo injetado após o sucesso do pedido em cada uma das quatro operações de sobrescrita, leitura, listagem e exclusão impediu o sucesso da transação. O teste comparou o envelope integral antes e depois da sobrescrita abortada. Também comprovou preservação após colisão de ID, gravação inválida, tentativa de sobrescrita obsoleta e exclusão de outro slot. A fixture nativa cobre banco bloqueado e estrutura superior. A conexão fechada rejeitou um pedido real e reabriu após a simulação do evento de encerramento inesperado. Indisponibilidade, permissão, timeout, cota, falha de composição e falha de listagem após gravação confirmada foram exercitados com dependências controladas.

Com motor, sessão e IndexedDB reais, as seeds `0`, `32`, `64` e `4` foram comparadas com partidas contínuas. Cada partida interrompida gravou e restaurou nos dias 730, 1.826 e 2.922. Todas chegaram a **01/01/2040, dia 3.652 e revisão 121** com igualdade integral do estado, da data e dos indicadores territoriais. O aviso legítimo da seed `4` foi preservado. Os estados finais serializados em JSON ocuparam de 73.907 a 73.921 bytes, sem medir ocupação no disco. Também foi gravado e restaurado o dia 2.910.981, **31/12/9999**. O relógio ficou bloqueado sem agendamento e o avanço adicional foi rejeitado com snapshot e revisão intactos. Esses ensaios cobrem as regras existentes.

O roteiro da aplicação em StrictMode exerceu teclado, foco visível, contenção e restauração do foco modal, cinco resoluções da lista, respostas tardias, cancelamentos e confirmações. Após recarregar e reiniciar o Firefox com o mesmo perfil isolado e a mesma origem, o save de Arraélia manteve dia 9, revisão 10, nação, configuração, geografia e RNG. O relógio voltou pausado em 1×, sem agendar timers ou despachar avanços, com mapa enquadrado no modo político. A seed `4` restaurou sem nação escolhida. A amostra de 10× registrou 30 comandos e 30 dias, zero desenhos induzidos pelo calendário, zero projeções novas, até um timer e um avanço pendente. A troca real de aba, a pausa e a exploração concomitante do mapa também passaram.

Vinte ciclos instrumentados variaram criação, reprodução, pausa, gravação, retorno, carregamento e recriação com seeds iguais e diferentes. O pico foi de uma sessão, um relógio, um timer, um avanço pendente e uma conexão do repositório. Após cada saída, os contadores de sessão, relógio, adaptador, inscrições, listener de visibilidade, Canvas e frames voltaram a zero. A ordem de descarte foi relógio, sessão e adaptador. A conexão do repositório foi liberada no unmount do `App`. Nenhum callback temporal tardio foi observado. Esses contadores cobrem os recursos instrumentados. Heap, apresentação de frames, troca de DPR entre monitores físicos e auditoria assistiva completa seguem como verificações complementares.

No WebKitGTK 2.52.6, o MiniBrowser instalado passou nas 25 verificações nativas de IndexedDB. O roteiro complementar pela interface salvou Arraélia no dia 3, revisão 4. Após recarregar, comparou o estado completo, conferiu o relógio pausado a 1× e excluiu o slot mediante confirmação.

### 14.2 Verificações de encerramento

Na consolidação, `npm run check` voltou a passar com 529 testes, incluindo 23 do relógio e os dez hashes geográficos originais. A execução direcionada ampliada passou com 260 testes de calendário, avanço, relógio, restauração, regressão geográfica, persistência, concorrência e fluxo de sessões. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`.

Foram reexecutadas no Firefox 161.0.1 as 46 verificações do mapa e as fases `suite` (25 verificações), `audit`, `prepare`, `verify` e `cleanup` da fixture IndexedDB. Em perfis isolados, os roteiros de interface repetiram troca real de aba, navegação por teclado, gravação, cancelamento, sobrescrita, exclusão, recarga e reinício normal do navegador. A restauração manteve o dia 9 e a revisão 10, com zero timers e zero avanços antes de retomar. No WebKitGTK 2.52.6 foram repetidas as 25 verificações nativas e o roteiro complementar de salvar, recarregar e excluir.

A fase `audit` repetiu as quatro seeds e confirmou igualdade no dia 3.652, revisão 121, após três restaurações por seed. Verificou também o limite de 31/12/9999, a preservação de registros inválidos e incompatíveis e o rollback de solicitações em transações reais. Cota e falhas de ambiente seguem cobertas pelos testes controlados. Na nova observação instrumentada, os 20 ciclos terminaram com saldo zero dos recursos de sessão após cada saída, e a conexão foi liberada na desmontagem da aplicação. A amostra de 30 avanços em 10× registrou zero redesenhos causados pelo calendário. As medições de latência das seções 13.1 a 13.4 pertencem aos respectivos marcos.

### 14.3 Verificações da P2-01

`npm run check` passou com 570 testes. Foram preservados os 529 objetivos anteriores e os dez hashes SHA-256 de geografia. Os novos casos cobrem determinismo, isolamento de países, configuração efetiva, limites, projeção fiscal, integridade dos snapshots e round-trip do estado nacional. O teste de restauração preserva valores diferentes dos sorteados e confirma que a cobertura pode ficar abaixo de 85% em um estado válido.

No Firefox 161.0.1 headless, em perfis e bancos isolados, passaram as 46 verificações de mapa (21 de interação, 16 de escolha e nove de resize e ciclo de vida) e as 25 verificações nativas de IndexedDB. Também passaram as fases de auditoria, preparação, verificação após recarga e novo processo do Firefox, e remoção do banco de teste. A auditoria leu envelopes P1 no schema 2 com regras 1, conferiu o diagnóstico e comparou o registro bruto antes e depois de operações em outros slots. Quatro seeds foram comparadas em partidas contínuas e após três restaurações, até o dia 3.652 e a revisão 121. Na aplicação, o roteiro gerou a seed `0`, escolheu Arraélia, avançou a data, salvou em 02/01/2030 e carregou novamente após recarregar a página. Data e nação coincidiram, o mapa foi exibido e o relógio abriu pausado a 1×. A execução no Firefox terminou sem erros de console.

No WebKitGTK 2.52.6, também passaram as 25 verificações nativas e a auditoria do schema anterior. O roteiro pela interface gravou Arraélia no dia 3, revisão 4, comparou o estado integral após recarregar, conferiu o relógio pausado a 1× e excluiu o slot mediante confirmação.

### 14.4 Verificações da P2-02

A suíte inicial confirmou 570 testes e os dez hashes geográficos. A validação final passou com 595 testes e preservou os dez hashes. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. A regressão da P2-02 cobre as unidades físicas, o cenário de 240/200 unidades, os limites de arredondamento, conservação, ordem estável e o round-trip de configurações anteriores e atuais após cruzar meses sem fechamento. O Firefox 161.0.1 passou pelas 46 verificações de mapa, 25 nativas de IndexedDB, auditoria, recarga e reinício. Em outro banco isolado, quatro envelopes realmente exportados pela P2-01 (seeds `0`, `4`, `32`, `64`) e um envelope novo foram gravados e restaurados com estado integral. Os anteriores conservaram 24% de orçamento e a densidade original. O novo manteve 22% e a faixa adotada. Pela interface, o teste salvou Arraélia em 02/01/2030 e conferiu data, nação, relógio pausado em 1× e mapa após carregar.

### 14.5 Verificações da P2-03

A suíte inicial passou com 595 testes e os dez hashes geográficos originais. A suíte final passou com 630 testes e os mesmos hashes. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. Os testes da P2-03 cobrem os quatro cenários normativos, precisão inteira, maiores restos, limite de crédito, viradas gregorianas, equivalência entre lotes e rollback de um comando com dois fechamentos. A falha no segundo mês preservou o snapshot anterior também pela sessão.

Em perfil isolado, o Firefox 161.0.1 passou nas 46 verificações de mapa, nas 25 de IndexedDB e nas fases de auditoria, recarga e novo processo. A fixture gravou dois slots no dia 29 e no dia 30. Após recarregar, o primeiro produziu exatamente o fechamento do segundo ao avançar um dia. O segundo passou a 01/02 mantendo saldos e registro de janeiro. A auditoria comparou os registros incompatíveis antes e depois de listar, consultar e operar outros slots, incluindo um envelope schema 3 com meses avançados. Também repetiu a continuidade em quatro seeds até o dia 3.652. Na aplicação, o roteiro de salvar Arraélia, recarregar e abrir o slot conservou data, mapa e relógio pausado em 1×.

### 14.6 Verificações da P2-04

A suíte de entrada preservou os 630 testes e os dez hashes geográficos. A validação final passou com 642 testes e os mesmos hashes. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. Os testes da P2-04 cobrem crescimento composto, convergência e recessão, escassez e recuperação, financiamento efetivo, percepção pública, teto de PIB e evolução após restauração. A validação distingue a cobertura realizada da projetada e rejeita um registro de qualidade incoerente.

O Firefox 161.0.1 passou nas 46 verificações de mapa, nas 25 de IndexedDB e nas fases de auditoria, recarga e reinício. A fixture restaurou PIB, população, saúde e percepção evoluídos depois de 60 fechamentos, preservando a qualidade inicial e a realizada. Ela também repetiu a comparação em quatro seeds por dez anos e as verificações na fronteira do primeiro mês. Um envelope realmente gerado com a P2-03 no dia 186 foi gravado em outro banco isolado. Listagem e leitura o identificaram como incompatível, e o registro bruto permaneceu idêntico. O roteiro pela aplicação também preservou mapa, data, nação e relógio pausado em 1× após carregar o slot.

### 14.7 Verificações da P2-05

A entrada passou com 642 testes e os dez hashes geográficos originais. A validação final passou com 686 testes em 34 arquivos, incluindo os hashes. Também passaram a verificação isolada do motor, a inspeção de dependências e `git diff --check`. Os testes cobrem autoridade, limites, repartição inteira, preservação de caixa no despacho, financiamento do estímulo, revisão, fila da sessão, pausa e equivalência entre lotes e dias avulsos após restaurar.

No Firefox 161.0.1, um perfil isolado executou 46 verificações de mapa e 25 nativas de IndexedDB, além de auditoria, recarga e reinício. Os slots foram gravados nos dias 29, 30 e 60. As políticas escolhidas no dia 29 entraram em vigor no primeiro fechamento. No dia 60, após a recarga e também após reiniciar o Firefox, o alvo +1 conservou intensidade efetiva 0,4375 e faltava um fechamento para liberar o tributo. A orientação seguiu em cooldown após o terceiro fechamento. Um envelope real da P2-04 no dia 155 continuou incompatível e com o registro bruto intacto. Na aplicação, o roteiro abriu a seed 0, escolheu Arraélia, avançou, salvou, recarregou e recuperou a data com mapa e relógio pausado em 1×.

### 14.8 Verificações da P2-06

A suíte de entrada passou com 686 testes e os dez hashes geográficos. A validação final passou com 699 testes em 35 arquivos. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. A cobertura inclui contrastes ideológicos com o mesmo sorteio, critérios de manter, política estrangeira aplicada ao mês seguinte, reversão integral diante de falha no segundo mês e equivalência após reagrupamento de dias e restauração.

No Firefox 161.0.1 em perfil isolado, passaram 46 verificações de mapa e 25 nativas de IndexedDB. O roteiro restaurou um slot com decisões estrangeiras já aceitas e preservou os cursores após recarga e reinício. A auditoria comparou com a partida contínua em quatro seeds por dez anos. Um envelope real da P2-05 no dia 155 permaneceu intacto ao ser classificado como incompatível. A interface de mapa, calendário e slots passou pelo roteiro da aplicação na seed 0.

### 14.9 Verificações da P2-07

A suíte de entrada passou com 699 testes. A suíte final passou com 709 testes em 37 arquivos e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. Os novos testes cobrem unidades pt-BR, autoridade, propostas, ordem de registros no mesmo dia, retenção, restauração, último fechamento e rollback do histórico.

Em um perfil isolado do Firefox 161.0.1 passaram 46 verificações de mapa, 25 de IndexedDB e o roteiro da aplicação. Na seed 0, o roteiro inspecionou países antes de escolher Arraélia, validou navegação por seta e foco na confirmação, bloqueou uma proposta de 80% e confirmou 29% em pausa com clique duplicado. A receita realizada em janeiro foi LM 8,71 bilhões. O roteiro passou a autorizar 24% do PIB, destinou 24% do orçamento à economia e escolheu estímulo. Em Ilvaíria, inspecionou o perfil de Orel Dorenal e seu histórico estrangeiro. O save de 28/02/2030 restaurou as três decisões, o cooldown parcial, a intensidade 0,25, indicadores e histórico após recarregar a página e após reiniciar o Firefox com a mesma origem e perfil. Retomar até o fechamento de março liberou a alteração tributária. Sair encerrou o mapa e as atualizações da sessão. Um envelope real do schema 7 permaneceu intacto no banco de teste.

Os viewports 1024×768, 1366×768, 1920×1080 e 390×844 mantiveram as quatro áreas do painel visíveis e a página sem rolagem horizontal. As larguras observadas do Canvas foram 596, 820, 958 e 356 px. O roteiro do aplicativo terminou sem erros JavaScript no console. As capturas e os arquivos do roteiro ficaram fora do repositório.

### 14.10 Verificações da P2-08

A entrada passou com 709 testes com os dez hashes geográficos. A validação final passou com 711 testes, os mesmos hashes, verificação isolada do motor, dependências e diff. Os dois novos casos rejeitam cooldown histórico impossível e verificam restauração, descarte e avanço equivalente com o histórico inicialmente cheio em todos os países. A nota sobre atomicidade continua comprovada pelas fixtures de falha no segundo fechamento fiscal ou na segunda decisão interna. A validação do histórico agora confere o intervalo entre decisões retidas, o trimestre de ações de orçamento e juros de NPCs e a compatibilidade da contagem retida. As jornadas válidas mantêm schema 8, regras 7, balanceamento 4 e envelope e banco 1.

No Firefox 161.0.1, o roteiro de desenvolvimento passou nas 46 verificações de mapa e 25 reais de IndexedDB, com recarga e reinício, legado preservado e auditoria dos slots densos. Na aplicação, verificou as quatro ações, rejeição de proposta, cooldowns, histórico e foco por teclado na seed 0. Um rascunho preparado para Arraélia sumiu ao inspecionar Ilvaíria. A resposta retardada do comando de juros atualizou somente Arraélia e deixou a tela estrangeira sem feedback impróprio. O save de 28/02/2030 conservou as quatro decisões. As quatro dimensões 1024×768, 1366×768, 1920×1080 e 390×844 passaram sem rolagem horizontal. A build de produção repetiu o roteiro funcional e três ciclos de carregamento e descarte. Os roteiros terminaram sem erros da aplicação no console. As capturas e saídas ficaram fora do Git.

### 14.11 Verificações da calibração final da P2-08

A suíte inicial passou com 711 testes. A suíte final passou com 719, incluindo as fronteiras exatas dos candidatos de juros, o uso do peso 1,44 na evolução e a incompatibilidade de save com schema 8 e regras 7. Os dez hashes geográficos foram preservados. `npm run check`, `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check` passaram. Os testes de histórico, equivalência de lotes, atomicidade de dois fechamentos e comparação após restauração continuam cobrindo a validação corrigida na primeira rodada da P2-08.

Firefox com perfil e bancos isolados executou 46 verificações de mapa e 25 nativas de IndexedDB. Na aplicação real, Arraélia recebeu as quatro ações, a arrecadação de janeiro foi LM 8,71 bilhões e os cooldowns, políticas e históricos sobreviveram à recarga e ao reinício com a mesma origem. O roteiro verificou teclado, submissão dupla, troca de inspeção com proposta e resposta pendente, autoridades, controle do tempo e descarte da sessão. Passou nas resoluções 1024×768, 1366×768, 1920×1080 e 390×844, sem erros de aplicação no console. A build de produção repetiu o roteiro representativo e três ciclos de carregamento e descarte.

Um envelope criado nas regras 7 antes de alterar o motor, no dia 155 do schema 8, ficou incompatível e foi conferido byte a byte após leitura e listagem. Os testes também fizeram continuidade de dez anos após salvamentos nas seeds 0, 4, 32 e 64. Os 12 ciclos de capacidade conservaram 60 registros por país, seus ordinais e o estado após restauração. As cinco capturas reais ficaram fora do Git. O proprietário concluiu a revisão final da P2 e aprovou seu encerramento.

### 14.12 Consolidação da P2

A revisão final foi aprovada pelo proprietário. A auditoria de consolidação abrangeu o motor, a interface, as dependências e o conjunto de arquivos das oito tarefas. O `npm run check` da consolidação passou com 719 testes. O typecheck isolado do motor, a listagem de dependências e a verificação de diff também passaram. Os artefatos de benchmark, capturas e bancos de teste ficam fora do repositório. Os contratos desta entrega são schema 8, regras 8, balanceamento 5, envelope 1 e IndexedDB 1, com os quatro estágios da geração geográfica na versão 1. O motor permanece na thread principal, conforme as medições da seção 13.13.

## 15. Implementação incremental

Preservar a ordem macro do GDD. Este quadro é ponte para `ROADMAP.md`, não substitui o detalhamento de tarefas e estimativas.

| Marco | Alterações técnicas | Critério de saída |
| --- | --- | --- |
| P1.0 — Bootstrap | Vite React TS, ESLint, Vitest, CSS, primeiro teste | App local abre; build, typecheck, lint e teste passam |
| P1.1 — Geração | Tipos mínimos, RNG, geometria, gerador e validação | Mundo 32×24 com 8 países e seed reproduzível; fronteiras coerentes |
| P1.2 — Interface | Sessão local, store, Canvas, inspeção e seleção | Explorar mapa, modos e escolher nação sem alterar estado incorretamente |
| P1.3 — Relógio e save | Calendário, velocidades, IndexedDB e slots | Pausar/avançar, salvar, fechar e carregar preservando estado |
| P2 — Mundo vivo | Economia, população, recursos, IA inicial, testes headless | Simular anos com indicadores válidos; medir Worker |
| P3 — Ciclo político | Partidos, eleição isolada, debates, mandato, próxima eleição | Jogar eleição, vitória/derrota e novo ciclo |
| M1 — Política aprofundada | Parlamento, regimes, cargos, coalizões, delegação, promessas | Exercício de autoridade e consequências políticas coerentes |
| M2 — Desenvolvimento | Comércio, reservas, infraestrutura, tecnologia, defesa | Fluxos econômicos consistentes e estratégias distintas |
| M3 — Consolidação | Eventos, notícias, legado, refinamento da IA e testes | Critérios do MVP no GDD satisfeitos |

P1 não é ainda o jogo completo, mas entrega explorável. A primeira prioridade é estabelecer a fundação sem construir sistemas inteiros antes de poder testá-los. Evitar começar pelo gabinete, eleições ou UI completa sem estado de mundo válido. É aceitável prototipar um sistema isoladamente para aprender, desde que isso não desvie a implementação oficial do marco atual.

## 16. Convenções e decisões em aberto

- Identificadores de código e nomes de arquivos preferencialmente em inglês; documentos e interface em português do Brasil. Datas e valores formatados apenas na UI.
- Componentes React `PascalCase`, hooks `useSomething`, funções `camelCase`, tipos claros, sem `any` por conveniência. Comentários explicam decisões e invariantes, não repetem o código. Não introduzir patterns, dependências ou abstrações sem necessidade real.
- Regras e coeficientes em arquivos de configuração tipados do motor. Não colocar números de balanceamento espalhados nos componentes. Mudanças relevantes documentadas e versionadas; save registra versão de regras e parâmetros necessários para reprodução.
- Commits pequenos, cada um com objetivo verificável. `AGENTS.md` reúne as instruções de escopo, verificações, revisão e aprovação de mudanças.

| Decisão | Situação |
| --- | --- |
| React + motor independente em TS | Aprovada pelo proprietário |
| Canvas 2D + IndexedDB | Canvas entregue na P1.2 e persistência local entregue na P1.3 |
| Vite, Vitest, CSS Modules, monólito modular, sessão local e store externa | Em uso na fundação P1 |
| Worker dedicado | Adiado até medição; contrato de execução preparado |
| Coordenadas axial/odd-r, pointy-top, PRNG e geração de água/províncias | Implementados e validados na P1.1 |
| Calendário gregoriano e origem fictícia em 01/01/2030 | Implementados na P1.3-01 |
| Relação entre tempo real e dias, pausa e aba oculta | Implementadas na P1.3-02 |
| Ordem econômica, unidades e fórmulas definitivas | Refinar em P2 e `BALANCING.md` |
| Regimes, contabilidade de comércio, efeitos e penalidades | Conforme GDD e marcos respectivos; especificar antes de implementar |
| Versões de Node/dependências e comandos | Registrados em `.nvmrc`, `package-lock.json` e `README.md` |
| Aparência visual | Tema provisório aprovado na P1.2, com CSS Modules e tokens locais |

## 17. Referências técnicas para estudo

Documentação oficial consultada para as escolhas de integração; não são fontes das regras fictícias do jogo.

- React, hooks: https://pt-br.react.dev/reference/react/hooks
- React, estado externo: https://pt-br.react.dev/reference/react/useSyncExternalStore
- React, estado como snapshot: https://react.dev/learn/state-as-a-snapshot
- Vite, recursos e Web Workers: https://vite.dev/guide/features.html
- MDN, Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN, structured clone: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm
- MDN, IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Vitest, testes e verificação de tipos: https://vitest.dev/guide/learn/writing-tests.html
