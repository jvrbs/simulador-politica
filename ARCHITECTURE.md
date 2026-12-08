# Arquitetura técnica — Simulador de Nações

> Versão: 0.1.0 · 08/12/2026  
> Referência de design: `GDD.md` v0.1.0, especialmente §§ 2, 8, 12, 14–18.  
> Status: proposta técnica para iniciar P1. Nenhum código de produção, benchmark ou teste foi executado.  
> Decisão do proprietário: React, interface dividida em componentes e motor TypeScript sem API de rede.

## 1. Objetivo e limites

Construir um jogo de estratégia política local, single-player, em um navegador desktop. A simulação é a fonte de verdade da partida; a interface apresenta seu estado e envia intenções do jogador. O motor roda sem DOM, React, Canvas, rede, IndexedDB ou relógio de parede. Deve ser possível executá-lo em testes Node.js com a mesma seed e sequência de comandos usadas pelo navegador.

O GDD define **o que** o jogo faz; este documento define **como** implementá-lo. Em caso de divergência sobre escopo, prevalece o GDD, exceto a escolha de React, expressamente atualizada nesta etapa. Fórmulas e constantes provisórias pertencem à configuração de balanceamento, futuramente descrita em `BALANCING.md`.

Não implementar em P1 todos os módulos listados para o MVP. Não implementar diplomacia formal, sanções, alianças, guerras, alterações territoriais, simulação regional ativa ou atributos fixos do jogador no MVP, conforme a baseline do GDD. Comércio bilateral básico por rotas entra em M2. Províncias são passivas, fronteiras fixas e o exército é abstrato. A campanha do jogador congela o mundo integralmente.

## 2. Stack e decisões de arquitetura

| Tecnologia | Papel | Quando |
| --- | --- | --- |
| TypeScript (`strict`) | Motor, modelos, contratos e UI | P1 |
| React (componentes funcionais e hooks) | Interface | P1 |
| Vite | Servidor de desenvolvimento local e build estático | P1 |
| Canvas 2D | Mapa hexagonal e interação espacial | P1 |
| CSS Modules + CSS global mínimo | Estilos, tokens e layout | P1 |
| IndexedDB nativo | Persistência local assíncrona | P1 |
| Vitest | Testes unitários e de integração headless | P1 |
| ESLint | Qualidade e regras de dependência | P1 |
| Web Worker dedicado | Executar motor fora da thread da UI | Somente após medir necessidade, a partir de P2 |
| Git + npm | Versionamento e dependências | P1 |

Usar versões estáveis compatíveis entre si no bootstrap real, registrar a versão do Node e commitar `package-lock.json`. Não fixamos versões não instaladas neste documento. A aplicação é servida em localhost no desenvolvimento; Vite não é um backend de regras do jogo. Build estático pode ser servido localmente sem internet, depois de instaladas as dependências. Não depender de abrir `index.html` por `file://`. Sem telemetria, CDN, chamadas HTTP de negócio, chaves, autenticação, contas, APIs externas ou multiplayer.

**Estilo arquitetural:** monólito modular, com separação de domínio, aplicação, infraestrutura de navegador e apresentação. Inspiração em arquitetura hexagonal apenas nas fronteiras que importam, sem reproduzir camadas Java para cada entidade. Sem ECS, motor físico, WebGL, Redux, Next.js, microsserviços, ORM ou framework de injeção de dependências no início. Não há benefício em tratar cada hexágono como agente ativo.

## 3. Visão geral e dependências

```mermaid
flowchart TD
    UI[React: telas e componentes] --> APP[Aplicação: sessão e store de leitura]
    MAP[Canvas: renderização e hit test] --> UI
    APP --> PORT[Contrato EnginePort]
    PORT --> LOCAL[Adaptador local]
    PORT -. futuro .-> WORKER[Adaptador Web Worker]
    LOCAL --> CORE[Motor TypeScript puro]
    WORKER --> CORE
    APP --> SAVE[Adaptador de saves IndexedDB]
    CORE --> RULES[Regras, sistemas e catálogo de ações]
    CORE --> MODEL[Estado, eventos e RNG]
    TEST[Testes headless] --> CORE
```

Setas indicam dependência de código ou uso do contrato. Em execução há respostas/snapshots de volta para a aplicação e UI. O Worker é um ambiente de execução alternativo do motor, não um sistema de negócio. IndexedDB é acessado pela aplicação por um adaptador de persistência, nunca pelo domínio.

| Camada | Responsabilidade | Não faz |
| --- | --- | --- |
| `engine` | Estado autoritativo, regras, geração, ticks, IA, validação, comandos e eventos | React, DOM, timers reais, armazenamento ou rede |
| `application` | Coordenar sessão, fila de comandos, relógio real, projeções para UI, pausas e salvamento | Inventar regras econômicas ou políticas |
| `infrastructure` | Implementar porta de execução local/Worker, IndexedDB, integração com navegador | Decidir resultados de eleições ou mutar regras |
| `ui` | Exibir snapshots, capturar interações, selecionar ações, Canvas e estado visual | Alterar diretamente países, tesouro, campanha ou RNG |

A raiz `main.tsx`/`App.tsx` compõe as dependências. O motor não importa nenhuma das outras camadas. Módulos de domínio podem depender de tipos compartilhados do próprio motor; sistemas não executam uns aos outros por importações circulares. O orquestrador estabelece a ordem de execução. Preferir funções e tipos de dados a heranças e singletons.

## 4. Estrutura do repositório

Árvore alvo incremental; `[P2]`, `[P3]`, `[M1]`, `[M2]`, `[M3]` e `[opt]` são marcos, não nomes de pasta. Criar somente arquivos que tenham função na entrega atual.

```text
simulador-de-nacoes/
├── GDD.md
├── ARCHITECTURE.md
├── README.md
├── ROADMAP.md                    # a produzir
├── BALANCING.md                  # a produzir
├── BACKLOG.md                    # a produzir
├── AGENTS.md                     # a produzir
├── package.json
├── package-lock.json
├── index.html
├── vite.config.ts
├── tsconfig*.json
├── eslint.config.*
├── src/
│   ├── main.tsx                  # composição e montagem React
│   ├── engine/
│   │   ├── model/                # ids, estado e tipos de domínio
│   │   ├── core/                 # GameEngine, comandos, scheduler lógico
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
│   │   ├── ports/                # EnginePort e SaveRepository
│   │   ├── session/              # GameSession e fila de operações
│   │   ├── clock/                # relógio real e velocidades
│   │   ├── store/                # snapshot imutável para React
│   │   └── saves/                # envelopes, validação e migrações
│   ├── infrastructure/
│   │   ├── engine/               # LocalEngineAdapter
│   │   ├── persistence/          # IndexedDbSaveRepository
│   │   └── worker/               # [opt] protocolo e worker dedicado
│   └── ui/
│       ├── App.tsx
│       ├── hooks/                # useGame, hooks do mapa etc.
│       ├── screens/
│       │   ├── MainMenu/
│       │   ├── NewGame/
│       │   ├── LoadGame/
│       │   ├── WorldScreen/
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
    ├── integration/             # fluxo entre sistemas e saves
    └── scenarios/               # simulação headless de longo prazo
```

Arquivos pequenos podem começar juntos; dividir quando houver responsabilidade distinta, não por quantidade arbitrária de linhas. Não criar `Service`, `Repository`, `DTO`, `Controller` para cada entidade. Repositório se justifica na persistência de saves; porta se justifica na mudança de ambiente de execução.

## 5. Modelo de dados do motor

Dados serializáveis, sem métodos de classe no estado salvo, referências circulares ou objetos DOM. IDs opacos e estáveis, relações por ID e índices derivados reconstruíveis. Evitar números formatados como strings. Datas do jogo são valores do calendário lógico, não `new Date()` do computador. Preferir objetos e arrays simples; `Record` para entidades com acesso por ID. TypeScript verifica tipos em compilação, mas dados carregados exigem validação em runtime.

### 5.1 Entidades e propriedade dos dados

| Entidade | Dados autoritativos mínimos | Marco |
| --- | --- | --- |
| GameState | schema do estado, tick/dia, seed, RNG, mundo, fase e jogador | P1 |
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

### 5.2 Esqueleto ilustrativo de P1

```ts
export type Terrain = 'field' | 'forest' | 'desert' | 'sea' | 'mountain';
export type CountryId = string;
export type ProvinceId = string;
export type HexId = string;

export interface HexTile {
  id: HexId;
  q: number;
  r: number;
  terrain: Terrain;
  countryId: CountryId | null;
  provinceId: ProvinceId | null;
}

export interface Province {
  id: ProvinceId;
  name: string;
  countryId: CountryId;
}

export interface Country {
  id: CountryId;
  name: string;
  color: string;
  capitalHexId: HexId;
}

export interface WorldState {
  width: number;
  height: number;
  tiles: HexTile[];
  countries: Record<CountryId, Country>;
  provinces: Record<ProvinceId, Province>;
}

export interface GameStateP1 {
  schemaVersion: number;
  seed: string;
  rngState: number; // depende do algoritmo escolhido
  day: number; // dias inteiros desde a origem do calendário
  revision: number;
  selectedPlayerCountryId: CountryId | null;
  world: WorldState;
}
```

Exemplo para orientar implementação, não contrato definitivo já existente. P1 pode ter apenas seleção de nação, sem jogador político simulado; seleção para inspeção na UI é separada da escolha persistente de nação. P3 evolui o estado para incluir jogador e fase eleitoral. Não adicionar campos futuros nulos em massa. A versão do gerador, motor e regras será registrada no envelope de save.

### 5.3 Unidades e precisão

Definir convenções antes de P2: dinheiro em uma unidade monetária comum e escala documentada; população em pessoas; taxas explicitamente anuais ou mensais; índices de 0 a 100; ideologia de -100 a +100; recursos em unidades abstratas; tempo em dias inteiros. Não misturar percentual com fração. Valores inteiros para contagem, cadeiras, energia quando apropriado. Dinheiro e recursos devem ter política explícita de arredondamento e limites de precisão; se usar `number`, testar `Number.isFinite` e limites seguros. Para valores contábeis, preferir unidades inteiras em escala fixa desde que o horizonte simulado caiba em `Number.MAX_SAFE_INTEGER`. Nenhuma fórmula definitiva é estabelecida aqui.

## 6. Motor e comandos

O motor encapsula uma única instância de estado. A interface e a IA não recebem uma referência mutável ao estado. Toda alteração passa por comandos validados ou por transições internas de tick. Preferir funções de regra pequenas, com entradas explícitas, e aplicar mudanças em sequência sob controle do orquestrador. É aceitável mutar o estado privado durante uma transição validada, mas não publicar referências internas nem deixar alterações parciais após falha.

### 6.1 Contrato de referência

```ts
// Exemplo incremental; tipos de economia/eleição entram nos respectivos marcos.
type GameCommand =
  | { type: 'choose-country'; countryId: CountryId }
  | { type: 'advance-days'; days: number };

type CommandResult =
  | { ok: true; revision: number; events: readonly GameEvent[] }
  | { ok: false; code: string; message: string; revision: number };

interface GameEngine {
  dispatch(command: GameCommand): CommandResult;
  getSnapshot(): GameSnapshot;
  exportState(): GameState;
}
```

`GameEvent`, `GameSnapshot` e `GameState` são tipos a definir de acordo com o marco. Em P1 `GameState` corresponde à estrutura P1. Inicializar por `createGame(seed, config)` e restaurar por `restoreGame(validatedState, rules)`. Ambos retornam uma instância do motor. `getSnapshot` e `exportState` produzem cópias/projeções que não permitem mutar o motor. A revisão aumenta após uma transição bem-sucedida; uma rejeição não muda estado ou RNG. `advance-days` pode avançar menos dias que o pedido ao atingir uma barreira de modo/pausa obrigatória; retornar a quantidade efetiva via resultado do comando ou metadados do evento.

No P2+, comandos como `change-tax-rate`, `set-budget` e `enact-policy` registram intenção, e não um novo valor arbitrário do indicador. No P3/M1, `campaign-action`, `advance-campaign-week`, `debate-response`, `propose-law`, `appoint-minister` e outros entram à medida que suas regras existem. Não misturar `advance-days` e `advance-campaign-week`.

### 6.2 Catálogo de ações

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

### 7.1 Separar três conceitos

- Tempo real: utilizado pelo controlador da aplicação para decidir quando pedir avanço. Não altera regras de simulação.
- Tempo mundial: contador inteiro de dias; sistemas mensais rodam nas fronteiras de mês, no calendário lógico escolhido. O GDD não fixa equivalência segundos/dias nem calendário exato; proposta inicial é calendário gregoriano fictício com origem definida na configuração, sem fusos horários do navegador.
- Tempo eleitoral: semanas de 1 a 8 e rodadas de debate. Não avança dias mundiais.

P1 oferece pausa e velocidades configuráveis (1×, 2×, 5×, 10× como proposta). A velocidade determina quantos dias avançar por unidade de tempo, não multiplica resultados das fórmulas. Comandar um dia por vez ou lotes limitados, sem ultrapassar barreiras de decisão. `advance-days` não usa timer internamente. O relógio da aplicação limita trabalho por lote e cede o controle ao navegador; nenhuma fila infinita de ticks quando houver lentidão. Pausar ou descartar tempo real acumulado quando a aba fica oculta; sem simulação offline no MVP. Não vincular ticks a frames do Canvas. Simulações headless não usam timers.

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

### 10.1 Sessão, porta e store

A `GameSession` é o ponto de entrada das operações de uma partida. Mantém o adaptador de execução, fila serial, relógio, store de leitura e controle do salvamento. Apenas uma sessão ativa por aba. Comandos da UI, ticks, exportação e restauração passam por uma fila para não intercalar transições indevidamente. Erros de validação são apresentados ao usuário; erros inesperados pausam a sessão e preservam o último save confirmado. Ao sair, cancelar timer, remover listeners e liberar adaptador/Worker. Nenhum componente React cria seu próprio motor.

```ts
// Contrato conceitual de aplicação; adaptadores implementam o mesmo formato.
interface EnginePort {
  dispatch(command: GameCommand): Promise<CommandResult>;
  getSnapshot(): Promise<GameSnapshot>;
  exportState(): Promise<GameState>;
  dispose(): void;
}
```

O adaptador local chama o motor síncrono e resolve a Promise; a aplicação usa uma interface assíncrona desde o início para permitir Worker depois. Após comando aceito, obtém e publica snapshot consistente. Na fila, nenhuma outra operação modifica o motor entre a ação e a leitura correspondente. A troca de adaptador não altera as regras. Não implementar protocolo de mensagens antes de precisar dele.

A store da aplicação mantém a última projeção imutável do jogo, estado de carregamento/erro e controle de sessão. Pode ser implementada com `subscribe`, `getSnapshot` e um hook que usa `useSyncExternalStore` (API React para estado externo). O snapshot da store conserva a mesma referência até uma publicação real; gerar um objeto novo a cada leitura pode provocar renderizações repetidas. Começar com um único snapshot pequeno; otimizar seletores/assinaturas apenas se necessário. Mapas e listas estáticas podem ser compartilhados por referência somente se forem imutáveis e não expuserem memória privada mutável do motor. A UI recebe dados de leitura, nunca faz `setCountry` ou altera o tesouro diretamente.

### 10.2 O que fica em cada lugar

| Estado | Dono |
| --- | --- |
| Países, regras, data do jogo, fundos, campanha, histórico | Motor |
| Sessão, status de save, velocidade, pausa manual, snapshot para leitura | Aplicação |
| Aba do painel, país inspecionado, hover, formulário não confirmado | React local |
| Câmera/zoom, ponteiro e buffers de desenho | Componente do mapa (refs/estado visual) |

Escolher uma nação para jogar é comando persistente; clicar em um país para inspecioná-lo é estado visual. O mesmo vale para um orçamento em edição (formulário) versus orçamento aprovado (motor). Não persistir automaticamente toda a interface junto com a partida. Preferências visuais podem ganhar armazenamento próprio se houver necessidade.

### 10.3 Componentes iniciais

```text
App
├── MainMenu / NewGame / LoadGame
└── GameShell
    ├── WorldScreen
    │   ├── TopBar
    │   │   ├── GameDate
    │   │   └── TimeControls
    │   ├── MapCanvas
    │   ├── MapModeSelector
    │   └── CountryPanel
    └── ElectionScreen [P3; substitui WorldScreen durante campanha]
        ├── CampaignHeader
        ├── CampaignResources
        ├── PollPanel
        ├── CampaignActions / DebatePanel
        └── ElectionResult
```

`GameShell` escolhe a tela com base na fase publicada pelo motor. React Router não é necessário para começar: não há páginas públicas ou navegação dependente de URL. Em P2 adicionar indicadores econômicos e sociais; em M1, parlamento e gabinete; em M2, comércio e desenvolvimento; em M3, notícias e relatório. Não criar todos os menus vazios em P1.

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

## 11. Canvas e interação do mapa

Renderizar 768 hexágonos iniciais em um único Canvas, com CSS dimensionando o elemento e buffer ajustado a `devicePixelRatio`. Coordenadas de mundo são independentes de pixels; `hexLayout` converte axial para centro no mundo e inversamente (cube rounding para escolher hexágono). Transformação de câmera aplica deslocamento e zoom; hit test inverte essa transformação e consulta o tile pelo índice axial. Testar centro, bordas, zoom e redimensionamento. A convenção de fronteira compartilhada evita desenhar linhas internas nacionais como fronteiras internacionais.

Separar geometria (`hexLayout.ts`), interação (`camera.ts`), desenho (`renderer.ts`) e componente `MapCanvas.tsx`. O motor fornece terreno, proprietário e capital, sem coordenadas de tela. A UI define a cor por modo político/terreno/província e destaca seleção. O componente recebe `world`, `selectedCountryId`, `mode`, `onSelectCountry` etc. por props. Preferir desenho por invalidação: redesenhar ao carregar mundo, mudar modo/câmera/seleção ou redimensionar. Agrupar eventos rápidos de ponteiro em `requestAnimationFrame`. Não criar componente React/elemento DOM por hexágono, nem redesenhar o mapa inteiro a cada tick econômico se nenhum dado visual mudou. Sem animações complexas, sprites, WebGL ou OffscreenCanvas no início.

Acessibilidade mínima: controles de zoom por botão, lista/painel de países como alternativa ao clique espacial, foco visível, texto para dados importantes e cores com contraste. O mapa não é fonte de verdade, e a câmera não afeta o RNG nem a economia.

## 12. Persistência local e compatibilidade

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

P1 usa adaptador local e mede a latência de geração, ticks e interação. P2 pode introduzir Worker se lotes de simulação ou geração comprometerem a responsividade. Não mover código por antecipação. O engine continua puro e idêntico. A UI e IndexedDB ficam na thread principal; o Worker detém a instância autoritativa do motor quando ativo. Não manter um segundo motor concorrente no React.

O protocolo futuro usa mensagens tipadas com `requestId`, `sessionId`, tipo e payload: `init`, `restore`, `dispatch`, `snapshot`, `export`, `dispose`. Respostas correlacionadas retornam resultado, revisão, estado ou erro. Processar mensagens em ordem, aceitar uma operação por vez; ignorar mensagens de sessões antigas após troca. Dados precisam ser compatíveis com structured clone; não transmitir funções ou classes com comportamento. O adaptador traduz mensagens para `EnginePort`. Uma resposta por lote de avanço é suficiente; não enviar cada hexágono a cada frame. `new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' })` é um padrão suportado pelo Vite. Medir custo de cópia antes de introduzir transferables, buffers ou memória compartilhada. Evitar `SharedArrayBuffer` no MVP.

Definir metas práticas e testar no computador real do proprietário. Como referência, buscar interação de mapa fluida e evitar lotes que bloqueiem a thread principal por períodos perceptíveis; metas quantitativas dependem de perfil e dispositivo. Coletar tempo de geração, custo de tick, duração de batch, tamanho de save e número de eventos. Se acelerar anos, processar lotes limitados e interrompíveis. Não presumir que o navegador aguenta 100 anos em determinado tempo sem medir. `requestAnimationFrame` é para apresentação; o motor opera por tempo lógico, inclusive em testes.

## 14. Testes e critérios de conclusão

Usar Vitest com testes headless que importam `engine`, sem JSDOM para lógica pura. `tsc --noEmit` verifica tipos separadamente da transformação do Vite. ESLint verifica estilo e pode impedir importações indevidas do motor. Testes de integração de navegador/IndexedDB/Canvas podem usar ferramenta dedicada quando houver necessidade; em P1, também executar roteiro manual no navegador alvo. Não apresentar mocks como prova de persistência real.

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

Scripts desejados no bootstrap (nomes a configurar): `npm run dev`, `npm run build`, `npm run preview`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:watch`. Não afirmar que já existem. Configurar `typecheck`, lint e testes sem depender de internet após instalação. Não exigir CI remoto para jogar localmente; CI pode validar pull requests futuramente.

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
- Commits pequenos, cada um com objetivo verificável. Não alterar GDD silenciosamente. O Codex deve respeitar o marco ativo, rodar verificações e explicar mudanças; `AGENTS.md` futuro consolidará instruções operacionais.

| Decisão | Situação |
| --- | --- |
| React + motor independente em TS | Aprovada pelo proprietário |
| Canvas 2D + IndexedDB | Acordadas anteriormente no GDD |
| Vite, Vitest, CSS Modules, monólito modular, sessão local e store externa | Propostas técnicas deste documento |
| Worker dedicado | Adiado até medição; contrato de execução preparado |
| Coordenadas axial/odd-r, pointy-top e algoritmo PRNG | Propostas a validar em P1 |
| Calendário exato, taxa tempo real/dias, geração de água/províncias | Definir no P1 |
| Ordem econômica, unidades e fórmulas definitivas | Refinar em P2 e `BALANCING.md` |
| Regimes, contabilidade de comércio, efeitos e penalidades | Conforme GDD e marcos respectivos; especificar antes de implementar |
| Versões de Node/dependências e comandos exatos | Confirmar no bootstrap do repositório |
| Aparência visual | Definir durante P1; sem framework de design obrigatório |

Nenhum módulo foi implementado por este documento. Não houve acesso ao repositório nem teste de compilação. A próxima etapa é detalhar o marco P1 em `ROADMAP.md`, consolidar instruções em `AGENTS.md` e inicializar o projeto React TypeScript com a estrutura mínima.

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
