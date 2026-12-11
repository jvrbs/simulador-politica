# Arquitetura técnica — Simulador de Nações

> Versão: 0.1.0 · 08/12/2026  
> Referência de design: `GDD.md` v0.1.0, especialmente §§ 2, 8, 12, 14–18.  
> Status: P1.0, P1.1 e P1.2 foram concluídos e aprovados pelo proprietário. A versão atual permite gerar partidas, explorar os modos político, terrenos e províncias, inspecionar países pelo mapa ou pela lista e escolher definitivamente uma nação. P1.3 é o próximo marco e ainda não começou.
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
| IndexedDB nativo | Persistência local assíncrona | Planejado para P1.3 |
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
    UI -->|gameFlow compõe| LOCAL[Infraestrutura: adaptador local]
    UI -->|tipos e consultas puras| CORE[Motor TypeScript]
    APP --> PORT[Aplicação: EnginePort]
    APP -->|tipos| CORE
    PORT -->|tipos| CORE
    LOCAL -->|implementa| PORT
    LOCAL --> CORE
```

As setas mostram dependências do código da P1.2. Em execução, a sessão chama o adaptador pela porta e publica respostas e snapshots para a UI. O acesso planejado a IndexedDB passará por um adaptador de persistência. Um eventual Worker hospedará o mesmo motor.

| Camada | Responsabilidade | Não faz |
| --- | --- | --- |
| `engine` | Estado autoritativo, regras, geração, ticks, IA, validação, comandos e eventos | React, DOM, timers reais, armazenamento ou rede |
| `application` | Coordenar sessão, fila de comandos, relógio real, projeções para UI, pausas e salvamento | Inventar regras econômicas ou políticas |
| `infrastructure` | Implementar porta de execução local/Worker, IndexedDB, integração com navegador | Decidir resultados de eleições ou mutar regras |
| `ui` | Exibir snapshots, capturar interações, selecionar ações, Canvas e estado visual | Alterar diretamente países, tesouro, campanha ou RNG |

`main.tsx` monta `App`, que delega a composição e o ciclo de vida da sessão a `gameFlow.ts`. O motor importa somente módulos internos. Sistemas futuros terão uma ordem de execução definida pelo orquestrador. Preferir funções e tipos de dados a heranças e singletons.

## 4. Estrutura do repositório

A árvore alvo abaixo combina a estrutura da P1.2 com módulos planejados. A árvore do checkout consolidado está no [README.md](README.md#estrutura-atual). Os marcadores entre colchetes identificam marcos. Criar arquivos conforme a necessidade de cada entrega.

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
│   │   ├── core/                 # GameEngine e comandos; scheduler em P1.3
│   │   ├── config/               # regras e coeficientes por versão
│   │   ├── random/               # RNG com seed e estado serializável
│   │   ├── world/                # geração, hexágonos e províncias
│   │   ├── actions/              # catálogo/handlers/validação
│   │   ├── events/               # eventos estruturados, calendário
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
│   │   ├── ports/                # EnginePort; SaveRepository em P1.3
│   │   ├── session/              # GameSession e fila de operações
│   │   ├── clock/                # [P1.3] relógio real e velocidades
│   │   ├── store/                # snapshot imutável para React
│   │   └── saves/                # [P1.3] envelopes, validação e migrações
│   ├── infrastructure/
│   │   ├── engine/               # LocalEngineAdapter
│   │   ├── persistence/          # [P1.3] IndexedDbSaveRepository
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
│       │   ├── LoadGame/         # [P1.3]
│       │   └── ElectionScreen/   # [P3]
│       ├── features/
│       │   ├── map/              # MapCanvas, hexLayout, camera, renderer
│       │   ├── country/          # CountryPanel e seleção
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
| GameState | versão do schema, seed, configuração efetiva, RNG, revisão, mundo e país escolhido | P1.2 |
| WorldMap/HexTile | dimensões, q/r, tipo, countryId, provinceId | P1 |
| Country | id, nome, cor, capital; depois população, economia e instituições | P1+ |
| Province | id, nome, countryId; associação derivada dos tiles | P1 |
| Player | actorId, countryId, partyId, quando essas entidades existirem | P3; seleção em P1 |
| PoliticalActor | id, país, partido; perfil e objetivos apenas para NPCs | P2/P3 |
| Party | id, líder, ideologia, popularidade, cadeiras e coesão quando aplicável | P3/M1 |
| Government | ocupantes de cargos, mandatos, delegação, orçamento e regras | P3/M1 |
| Election | participantes, fase, semana, recursos, pesquisas, debates, resultado | P3 |
| Promise | meta, métrica, prazo, responsável e status de avaliação/consumo | M1 |
| Policy | definição de catálogo, alvo, vigência e parâmetros | P2+ |
| TradeRoute | origem/destino, tipo, ciclo, vencimento, rendimento, status | M2 |
| GameEvent | id, tipo, dia, dados, importância e referência de origem | P1+ |
| TermRecord | início/fim, indicadores e decisões atribuíveis ao jogador | P3/M3 |

O ocupante de um cargo é uma referência a um ator, não um segundo objeto de personagem. O líder do partido do jogador nunca é substituído. Cadeiras pertencem aos partidos, e apoio legislativo é calculado conforme a proposta. Não criar parlamentares individuais. PIB per capita, extensão territorial, contagem de terreno, disponibilidade de ações e qualidade de vida derivada são seletores, não cópias editáveis. A associação territorial canônica está no hexágono; listas de tiles por país/província podem ser índices reconstruídos após geração/carregamento. Nenhuma simulação econômica atualiza tiles individualmente.

### 5.2 Estado inicial implementado em P1.2-01

O contrato em `src/engine/model/game.ts` reutiliza `WorldState` de `model/world.ts` e `RandomState` de `random/random.ts`.

```ts
interface GameConfig {
  terrain: TerrainConfig
  provinceSize: ProvinceSize
}

interface GameState {
  schemaVersion: 1
  seed: string
  config: GameConfig
  rngState: RandomState
  revision: number
  selectedPlayerCountryId: CountryId | null
  world: WorldState
}
```

A partida começa na revisão `0` com `selectedPlayerCountryId: null`. A seed é a original, inclusive quando o gerador usa outro lote de terreno. `config` registra as dimensões, os parâmetros de terreno e os limites provinciais efetivamente usados, a partir dos metadados próprios da geração bem-sucedida. Os padrões de mundo, terreno e províncias são congelados em runtime, incluindo `water` e `landTargets`. O estado do PRNG mantém os campos `algorithm`, `version` e `state` existentes. Calendário e jogador político serão acrescentados nos respectivos marcos.

### 5.3 Unidades e precisão

Definir convenções antes de P2: dinheiro em uma unidade monetária comum e escala documentada; população em pessoas; taxas explicitamente anuais ou mensais; índices de 0 a 100; ideologia de -100 a +100; recursos em unidades abstratas; tempo em dias inteiros. Não misturar percentual com fração. Valores inteiros para contagem, cadeiras, energia quando apropriado. Dinheiro e recursos devem ter política explícita de arredondamento e limites de precisão; se usar `number`, testar `Number.isFinite` e limites seguros. Para valores contábeis, preferir unidades inteiras em escala fixa desde que o horizonte simulado caiba em `Number.MAX_SAFE_INTEGER`. Nenhuma fórmula definitiva é estabelecida aqui.

## 6. Motor e comandos

O motor encapsula uma única instância de estado. A interface e a IA não recebem uma referência mutável ao estado. Toda alteração passa por comandos validados ou por transições internas de tick. Preferir funções de regra pequenas, com entradas explícitas, e aplicar mudanças em sequência sob controle do orquestrador. É aceitável mutar o estado privado durante uma transição validada, mas não publicar referências internas nem deixar alterações parciais após falha.

### 6.1 Contrato do motor local em P1.2-01

`src/engine/core/game.ts` expõe uma fábrica e um motor síncronos. Cada chamada bem-sucedida cria uma closure com estado próprio. As três operações públicas acessam esse estado por meio da closure.

```ts
type GameCommand = { readonly type: 'choose-country'; readonly countryId: CountryId }
type GameCreationResult =
  | { readonly ok: true; readonly engine: GameEngine }
  | Extract<GeographicWorldResult, { ok: false }>

type CommandResult =
  | { readonly ok: true; readonly revision: number; readonly events: readonly [] }
  | { readonly ok: false; readonly code: CommandErrorCode; readonly message: string; readonly revision: number }

// Forma pública de GameEngine, inferida a partir da implementação.
interface GameEngine {
  dispatch(command: unknown): CommandResult
  getSnapshot(): GameSnapshot
  exportState(): GameState
}

// `config` é opcional. Cada opção omitida usa o padrão da sua etapa.
declare function createGame(seed: string, config?: Partial<GameConfig>): GameCreationResult
```

**Inicialização.** `createGame` usa `generateGeographicWorld`, que inclui a validação final do mundo. Falhas esperadas retornam o próprio resultado do gerador, com `ok: false`, `stage` e `failure`. As etapas são `territorial`, `provincial`, `identities` e `validation`. Seus detalhes preservam os lotes, as causas ou os erros de validação disponíveis. A instância só é publicada depois de concluir a geração, a derivação dos indicadores e a montagem do estado e do snapshot. Exceções inesperadas propagam ao chamador.

**PRNG.** A expressão `createRandom(JSON.stringify(['simulation', 1, seed])).getState()` inicializa o estado da futura simulação sem avançá-lo. A tupla separa o domínio da simulação, a versão dessa derivação e a seed literal, inclusive quando ela contém delimitadores. A derivação mantém a possibilidade de colisões do hash de 32 bits do PRNG. A geração geográfica continua usando suas próprias sequências.

**Comando.** `GameCommand` descreve o payload que o chamador constrói. `dispatch` recebe `unknown` para validar o valor recebido em runtime. O comando deve ser um objeto com propriedades próprias de dados para `type` e `countryId`. A forma do ID segue o modelo geográfico, com prefixo `country:` e sufixo não vazio. Uma consulta ao dicionário confirma que o país existe. A escolha de uma nação é definitiva para a partida. A inspeção visual de outros países pertence à interface.

| Código de rejeição | Condição |
| --- | --- |
| `invalid-command` | Estrutura inválida, tipo não textual ou ausência do campo próprio de dados `countryId` em `choose-country`. |
| `unknown-command` | Tipo textual diferente de `choose-country`. |
| `invalid-country-id` | Identificador presente com formato inválido. |
| `country-not-found` | Identificador bem formado sem país correspondente. |
| `country-already-chosen` | Uma nação já foi escolhida, seja ela o destino do comando ou outro país existente. |

**Atomicidade e revisão.** Após validar todo o comando, o motor prepara o novo estado e seu snapshot e troca o par em uma única atribuição síncrona. Uma escolha aceita incrementa a revisão uma vez. `events` é uma tupla vazia nesta entrega. Toda rejeição retorna código, mensagem e revisão atual, preservando o estado, o PRNG e a identidade do snapshot. Leituras, exportações e a própria escolha dispensam sorteios.

**Snapshots e exportação.** `GameSnapshot` expõe seed, revisão, país escolhido, `world` e `countryTerritorialStats`, com tipagem de leitura em todos os níveis. A geografia de propriedade do motor e os indicadores agregados calculados pelo seletor existente são congelados em profundidade uma vez ao criar a partida. O estado e os snapshots compartilham a geografia congelada. Uma escolha aceita publica um novo snapshot congelado que reaproveita a geografia e os indicadores. Snapshots anteriores continuam legíveis com suas revisões originais. `getSnapshot()` retorna a mesma referência até a próxima publicação. `exportState()` copia os campos autoritativos, inclusive configurações, PRNG, hexágonos, países e províncias. A cópia é serializável em JSON e pode ser alterada independentemente da partida. Indicadores derivados estão disponíveis apenas na projeção de leitura.

**Limites atuais.** A geração síncrona fica sujeita ao orçamento de tentativas do gerador geográfico. A exportação percorre o mundo para criar a cópia. A aplicação e as telas usam os contratos da §10. Calendário, restauração e armazenamento local entram em P1.3.

### 6.2 Catálogo de ações planejado

Para ações de negócio (distintas do controle técnico do relógio), adotar definições com ID estável, alvo permitido, payload tipado, custo, requisitos, efeitos, cooldown e metadados para IA/relatório quando relevantes. A interface pode consultar disponibilidade e motivo de bloqueio, mas a validação final é sempre do motor. O ator do jogador é derivado da sessão/estado e não escolhido arbitrariamente no payload enviado pela UI. NPCs recebem contexto interno autorizado, usando os mesmos handlers.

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

## 7. Relógio, ticks e modos de jogo

O relógio e o calendário são propostas para P1.3. A execução mensal e os modos políticos entram nos marcos seguintes.

### 7.1 Separar três conceitos

- Tempo real: utilizado pelo controlador da aplicação para decidir quando pedir avanço. Não altera regras de simulação.
- Tempo mundial: contador inteiro de dias; sistemas mensais rodam nas fronteiras de mês, no calendário lógico escolhido. O GDD não fixa equivalência segundos/dias nem calendário exato; proposta inicial é calendário gregoriano fictício com origem definida na configuração, sem fusos horários do navegador.
- Tempo eleitoral: semanas de 1 a 8 e rodadas de debate. Não avança dias mundiais.

P1.3 prevê pausa e velocidades configuráveis (1×, 2×, 5×, 10× como proposta). A velocidade determina quantos dias avançar por unidade de tempo. Comandar um dia por vez ou lotes limitados, sem ultrapassar barreiras de decisão. `advance-days` usará tempo lógico, com o relógio da aplicação limitando o trabalho por lote e cedendo o controle ao navegador. Pausar ou descartar tempo real acumulado quando a aba fica oculta. O Canvas e os testes headless seguem independentes do relógio real.

### 7.2 Ordem mensal proposta (revisar com BALANCING)

Cada avanço diário incrementa o calendário e verifica acontecimentos programados. Em uma data de fechamento, executar fases fixas com ordem estável de IDs:

1. Aplicar vencimentos e entregas comerciais do dia (M2; cada ciclo uma vez), revalidando recursos/contabilidade; outros eventos programados definidos como pré-fechamento.
2. Capturar dados de referência do período e calcular produção, consumo e demanda não atendida para todos os países.
3. Atualizar finanças/economia/população com entradas do período explicitadas; calcular efeitos interdependentes em duas fases leitura/cálculo e aplicação para evitar que a ordem de países gere vantagens. Em M2 incluir manutenção, infraestrutura, tecnologia e defesa segundo a mesma convenção.
4. Atualizar qualidade de vida, aprovação e estabilidade; identificar eventos emergentes.
5. Executar decisões estratégicas da IA na ordem definida. Revalidar cada ação no estado atual. Mudanças de políticas/orçamento produzem efeitos recorrentes a partir do próximo ciclo, salvo efeito imediato previsto.
6. Registrar eventos, concluir o tick e verificar barreiras críticas, inclusive início de eleição. Publicar snapshot consistente.

Dias não mensais só executam o necessário. Revisões trimestrais/semestrais são condições no calendário. Não reexecutar fechamento após carregar uma partida; persistir cursor/identificadores dos ciclos processados. A ordem acima é uma decisão técnica proposta, não regra econômica testada. Ações imediatas, vencimentos e eventos devem documentar em qual fase são processados. Eleições do jogador são iniciadas em fronteiras entre ticks completos, nunca no meio de um fechamento mensal. Se uma pausa crítica coincidir com a eleição, conservar decisão pendente e tratar ordem de apresentação explicitamente; nenhuma simulação mundial ocorre até o encerramento da campanha.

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

Utility AI: começar com poucas ações econômicas válidas em P2, ampliar por marco. Separar `enumerateCandidates`, `scoreAction`, `chooseAction` e execução compartilhada com o jogador. A avaliação recebe necessidade, perfil, objetivos, recursos e contexto; não modifica o estado. Seleção ponderada usa RNG do motor. Incluir não agir, evitar repetição e limitar decisões. O log de depuração pode informar ator, ação, fatores de utilidade, rejeição e efeito. Logs detalhados devem ser opcionais e limitados em tamanho; não inundar o histórico do jogo. A IA estrangeira usa o mesmo motor eleitoral em lote, sem mudar a fase do jogador.

Eventos são fatos estruturados, não textos como fonte de verdade: `id`, `type`, `day`, `countryId`, `actorId` quando aplicável, `payload`, `severity`. Notícias e relatórios apresentam projeções desses fatos; eventos que exigem escolha mantêm estado pendente até resolução. Evitar event sourcing completo: o save guarda estado atual e histórico relevante, não precisa reconstruir todo o mundo por replay. Usar referências e marcadores persistidos para evitar aplicar duas vezes uma rota, resultado eleitoral ou penalidade.

## 10. Aplicação e estado React

### 10.1 Sessão, porta e store implementadas em P1.2-02

A `GameSession` é o ponto de entrada das operações de uma partida. A sessão possui a porta de execução, a fila serial e a store de leitura. Relógio e coordenação de saves entram em P1.3. O controlador da interface mantém uma sessão ativa por aba.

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

**Composição e inicialização.** O chamador cria o adaptador e entrega a porta com exclusividade a `createGameSession(port)`. A aplicação depende do contrato e dos tipos de domínio. A infraestrutura implementa o contrato e chama o motor. A sessão só fica disponível quando a primeira leitura termina. Se essa leitura falhar, a fábrica descarta a porta e rejeita com `session-failed` e a causa original.

**Fila e revisão.** Comandos e exportações entram numa fila por ordem de chegada. Um comando aceito ocupa a fila até a leitura, a verificação de que a revisão avançou exatamente uma vez e a publicação do snapshot correspondente. Um comando rejeitado deve devolver a revisão corrente e resolve com seu código e mensagem do motor. A rejeição esperada preserva a referência da store. A exportação aguarda sua vez, confere a revisão publicada e devolve a cópia do adaptador sem notificar observadores.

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

### 10.3 Telas iniciais implementadas em P1.2-03

```text
App
├── MainMenu
├── NewGame
└── GameShell
    └── WorldScreen
```

`App` renderiza uma tela por vez usando a união `Screen`, com estados de menu, configuração e partida ativa. A configuração distingue formulário disponível, inicialização e falha. A navegação é local ao React e os eventos são passados por props. Na troca de tela, o foco vai para o título principal para orientar a leitura e a navegação por teclado.

`NewGame` controla o modo da seed e o texto digitado via `useState`. Uma seed manual vazia é rejeitada pelo formulário. Qualquer texto não vazio é entregue literalmente ao motor, inclusive espaços, caixa e acentos. No modo aleatório, o controlador usa `crypto.getRandomValues` para criar 16 dígitos hexadecimais apenas ao submeter. O formulário lê as dimensões, a contagem de hexágonos, os países e o alvo de água da configuração existente.

**Ciclo de vida.** `App` cria o controlador `gameFlow` em um efeito e guarda a instância em `useRef`. O efeito só instala o controlador. A submissão faz a composição `createLocalEngine(seed)` → `createGameSession(port)` e publica a partida após a primeira leitura. O controlador bloqueia submissões concorrentes e o retorno ao menu enquanto aguarda a inicialização. A geração do mundo é síncrona na thread principal. Em StrictMode, o ciclo inicial extra de setup e cleanup ocorre antes de uma submissão, quando ainda não há sessão. Retornar ao menu encerra a sessão ativa. Desmontar o `App` encerra o controlador e libera a sessão ativa ou descarta a sessão que vier a concluir depois.

**Leitura e falhas.** `GameShell` usa `useGameSessionSnapshot(session)`, que passa `subscribe` e `getSnapshot` diretamente a `useSyncExternalStore`. O React cuida da desinscrição na desmontagem. `WorldScreen` recebe o snapshot e um callback de escolha enquanto a sessão está operacional. A tela passa a geografia ao mapa, coordena a inspeção visual e indica o estado da escolha da nação. O formulário preserva a seed e o diagnóstico da falha de geração para permitir uma nova tentativa. Em uma falha da sessão, `GameShell` identifica os dados como o último snapshot confirmado e oferece o retorno ao menu.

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

Esta seção descreve o desenho previsto para P1.3. A exportação de estado implementada em P1.2 fornece uma cópia serializável em memória.

IndexedDB armazena objetos estruturados por chave no navegador, sem servidor. Criar repositório simples com store `saves`, chave `id` e índice por `updatedAt` se necessário. Operações propostas: `list`, `get`, `put`, `delete`. IDs e timestamps de slots podem vir do ambiente real porque não influenciam a simulação. Distinguir versão do banco IndexedDB (estrutura de object stores) de versão do formato do save (conteúdo de jogo).

```ts
interface SaveEnvelope {
  id: string;
  name: string;
  createdAt: string; // relógio real, apenas metadado
  updatedAt: string;
  saveFormatVersion: number;
  engineVersion: string;
  generatorVersion: string;
  rulesVersion: string;
  state: GameState;
}
```

Salvar um estado exportado em fronteira consistente da fila; gravar envelope inteiro em uma transação IndexedDB. Só indicar sucesso após conclusão da transação. Manter save anterior se a operação abortar. Carregar: ler → validar envelope, versões e invariantes → migrar cópia se houver caminho testado → construir nova instância → trocar sessão apenas se sucesso. Se versão incompatível, informar e preservar original. Não persistir timers, funções, conexões IndexedDB, refs React ou Canvas. Persistir estado RNG, data, modo, campanha, pesquisas, marcadores de efeitos aplicados e demais módulos implementados. Salvar/carregar não dispara novos sorteios nem repete ticks.

P1: save manual e lista de slots. Autosave após eventos importantes/intervalos controlados pode entrar depois; não salvar a cada frame. Se erro de quota ou armazenamento indisponível, manter jogo em memória e informar falha. IndexedDB é associado à origem (incluindo porta); manter URL local estável, por exemplo `localhost:5173`, para evitar aparentes perdas ao trocar de porta ou perfil de navegador. Não confundir persistência local com backup durável. Exportar/importar JSON com validação é melhoria futura útil. Não usar múltiplas abas editando a mesma partida simultaneamente no MVP; informar essa limitação e, se necessário, detectar conflito de revisão antes de sobrescrever.

## 13. Web Workers e desempenho

A P1.2 usa o adaptador local e mede a interação com o mapa. A latência de ticks será avaliada quando houver avanço temporal. A partir de P2, um Worker poderá hospedar o mesmo motor se medições identificarem impacto na responsividade. Nesse desenho, a UI e IndexedDB ficam na thread principal e a instância autoritativa fica no Worker.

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

## 14. Testes e critérios de conclusão

Vitest executa os testes headless com o motor real e sem JSDOM. `tsc -b` verifica os projetos separadamente da transformação do Vite. `npm run typecheck:engine` verifica o motor com ES2023, sem bibliotecas de navegador ou tipos de Node.js. O ESLint verifica estilo e restringe as importações do motor à própria camada. As fixtures de Canvas rodam no navegador com o Vite e complementam o roteiro na aplicação real.

| Categoria | Exemplos |
| --- | --- |
| Unitário | RNG, conversão hexagonal, vizinhança, calendário, validadores, fórmulas isoladas |
| Invariantes de geração | Várias seeds, 8 países, capitais terrestres, propriedade única, províncias conectadas |
| Integração do motor | Mesmos comandos + seed geram mesmo estado; comando inválido não muda RNG/estado; pausa respeitada |
| Eleições P3 | Oito semanas, três ações, dois debates, votos somam 100%, pesquisas estáveis, mundo congelado |
| Persistência | Round-trip de save, data/RNG/revisão preservados, continuar produz sequência idêntica, save inválido não destrói anterior |
| Política/recursos M1/M2 | Cadeiras preservadas, autoridade, liderança permanente, reservas não negativas, efeitos de rota únicos |
| IA | Ação sem autoridade/orçamento rejeitada, diversidade de decisões, reprodutibilidade |
| Longa duração P2+ | Simular várias seeds por 10/50/100 anos; finitude, limites, recuperação e logs de problemas |
| Jogabilidade | Teste manual de ciclo completo, derrota e retorno, legibilidade dos efeitos, ritmo das eleições |

Fixtures pequenas e seeds fixas para falhas reproduzíveis. Testes de propriedades simples podem iterar centenas de seeds sem biblioteca adicional. Comparar snapshots sem timestamps reais, que não pertencem à simulação. Aumentar testes a cada módulo. O objetivo é detectar problemas antes de integrar outros sistemas; testes não demonstram diversão nem substituem partidas manuais.

`npm run check` executa lint, typecheck, testes e build. A consolidação da P1.2 passou com 317 testes do Vitest e os dez hashes geográficos de referência. As 46 verificações das fixtures foram repetidas separadamente no Firefox 161.0.1 headless. A lista de scripts e a execução local estão no [README.md](README.md#executar-localmente).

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
| Canvas 2D + IndexedDB | Acordadas no GDD. Canvas entregue na P1.2 e IndexedDB previsto para P1.3 |
| Vite, Vitest, CSS Modules, monólito modular, sessão local e store externa | Em uso na versão consolidada da P1.2 |
| Worker dedicado | Adiado até medição; contrato de execução preparado |
| Coordenadas axial/odd-r, pointy-top, PRNG e geração de água/províncias | Implementados e validados na P1.1 |
| Calendário exato e relação entre tempo real e dias | Definir na P1.3 |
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
