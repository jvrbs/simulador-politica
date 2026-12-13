# Simulador de Nações

**Um jogo em desenvolvimento de estratégia política e simulação nacional em um mundo fictício.**


> Projeto pessoal de estratégia política e simulação nacional. O proprietário aprovou a fundação P1 e a **P2 — Mundo vivo**. Já é possível gerar um mundo por seed, explorar o mapa, escolher uma nação, ajustar políticas e acompanhar a economia, a população e as decisões dos países estrangeiros. A P3 é a próxima etapa e ainda não foi iniciada.

## Sobre o jogo

Na experiência planejada, o jogador liderará um partido político, disputará eleições, ocupará cargos nacionais e poderá governar ou participar da oposição. Outros países e governantes tomarão suas próprias decisões no mundo procedural.

Não existe uma condição universal de vitória. Cada partida permite construir um legado diferente, seja pelo desenvolvimento econômico, pela qualidade de vida, pela estabilidade política ou pelo fortalecimento das capacidades nacionais.

A proposta é priorizar decisões interessantes e consequências emergentes, sem exigir microgerenciamento de cidadãos, empresas, cidades ou unidades militares.

## Experiência planejada

- **Mundo procedural:** mapa hexagonal com oito países fictícios na configuração inicial de 32 × 24 hexágonos, cinco tipos de terreno, províncias passivas e geração reproduzível por seed.
- **Carreira política nacional:** liderança permanente do próprio partido, eleições, governo, cargos ministeriais, coalizões e oposição. Perder uma eleição não encerra a partida.
- **Campanhas eleitorais:** interface própria, oito semanas, três ações ordinárias por semana, fundo eleitoral, energia, preparação, pesquisas e debates nas semanas 4 e 8. O mundo fica integralmente congelado durante a campanha do jogador.
- **Economia e população:** PIB, inflação, desemprego, tributação, orçamento, dívida pública, desenvolvimento social e abastecimento de alimentos e materiais.
- **Desenvolvimento nacional:** investimentos em infraestrutura, tecnologia e defesa abstrata; rotas comerciais temporizadas com benefícios para os países envolvidos.
- **Mundo autônomo:** NPCs com ideologias e prioridades próprias, controlados por algoritmos de decisão, sem IA generativa.
- **Eventos e legado:** crises, oportunidades, notícias, histórico da partida e avaliação das decisões governamentais. O jogador não escolhe uma ideologia nem atributos pessoais fixos; seu perfil de governo é derivado de suas ações.

Essa é a visão do protótipo e do MVP. O mundo procedural já pode ser explorado pela interface ou gerado pelo motor em execução headless. Consulte o [roadmap](ROADMAP.md) para acompanhar as demais entregas.

## Escopo

O jogo é single-player e executa localmente no navegador desktop. A fundação inclui mapa interativo, painéis territoriais, pausa, velocidades e armazenamento local no IndexedDB. A execução dispensa backend de jogo, APIs externas, conta de usuário e deploy obrigatório.

O MVP mantém fronteiras fixas, dois recursos físicos (alimentos e materiais), simulação agregada no nível nacional, comércio bilateral básico e poder militar abstrato.

Diplomacia formal, tratados comerciais, sanções, alianças, exigências diplomáticas, negociação territorial, guerras armadas, mapas maiores e outros regimes políticos estão reservados para expansões posteriores. Consulte o [backlog](BACKLOG.md) para a visão de longo prazo.

## Tecnologias

| Tecnologia | Responsabilidade |
| --- | --- |
| React | Interface, componentes funcionais e hooks |
| TypeScript | Motor de simulação, modelos e interface |
| Vite | Desenvolvimento local e build estático |
| Canvas 2D | Renderização e interação com o mapa hexagonal |
| CSS Modules | Estilização de componentes |
| IndexedDB | Salvamento manual e carregamento de partidas em slots locais |
| Vitest | Testes automatizados |
| ESLint | Qualidade e padrões de código |
| Web Workers | Isolamento do motor, somente se medições justificarem |
| Git e npm | Versionamento e gerenciamento de dependências |

## Arquitetura

O projeto adota um monólito modular. O motor em TypeScript encapsula o estado autoritativo da partida. A sessão executa comandos e exportações em ordem por meio de uma porta assíncrona para o adaptador local. O relógio solicita avanços pela sessão. O coordenador de saves usa o repositório IndexedDB para gravar envelopes versionados. A interface React observa as projeções de leitura.

```mermaid
flowchart TD
    UI[React e controlador de navegação] --> SESSION[GameSession]
    UI --> LOCAL[Adaptador local]
    UI --> MAP[Mapa em Canvas 2D e inspeção nacional]
    SESSION --> STORE[Store de leitura]
    SESSION --> PORT[EnginePort]
    LOCAL -. implementa .-> PORT
    LOCAL --> ENGINE[Motor de simulação TypeScript]
```

A execução é local na thread principal. Um adaptador com Web Worker poderá ser introduzido posteriormente sem alterar as regras de domínio.

### Estrutura atual

```text
.
├── index.html
├── public/favicon.svg           # ícone local
├── package.json e package-lock.json
├── .nvmrc e .gitignore
├── eslint.config.js, vite.config.ts e vitest.config.ts
├── tsconfig.json, tsconfig.app.json, tsconfig.engine.json e tsconfig.node.json
├── src/
│   ├── main.tsx
│   ├── engine/
│   │   ├── config/               # perfis e coeficientes
│   │   ├── core/                 # criação da partida, comandos, snapshots e calendário
│   │   ├── model/                # estado serializável
│   │   ├── random/               # PRNG
│   │   ├── selectors/            # indicadores derivados
│   │   ├── world/                # geometria, geração e validação
│   │   └── version.ts
│   ├── application/
│   │   ├── clock/               # velocidades, medição e controle de avanços
│   │   ├── ports/                # EnginePort e SaveRepository
│   │   ├── saves/               # envelope versionado e coordenação de save/load
│   │   ├── session/gameSession.ts
│   │   └── store/sessionStore.ts
│   ├── infrastructure/
│   │   ├── clock/browserSimulationClock.ts
│   │   ├── engine/localEngineAdapter.ts
│   │   └── persistence/         # repositório nativo do IndexedDB
│   └── ui/
│       ├── App.tsx
│       ├── gameFlow.ts          # navegação e ciclo de vida da sessão
│       ├── components/          # cabeçalho compartilhado
│       ├── features/map/        # geometria, câmera, modos e Canvas 2D
│       ├── features/country/    # lista acessível e painel nacional
│       ├── features/time/       # data e controles do relógio
│       ├── features/saves/      # lista, formulário e confirmações de slots
│       ├── hooks/               # leitura da store externa
│       ├── screens/             # MainMenu, NewGame, LoadGame, GameShell e WorldScreen
│       └── styles/              # tokens e layout compartilhado
└── tests/
    ├── engine/                   # fixtures, regressões e benchmark headless
    ├── integration/             # sessão, adaptador local e fluxo das telas
    ├── ui/                      # geometria, componentes e fixtures de navegador
    └── infrastructure.test.ts
```

A lógica de negócio não deve ser implementada dentro de componentes React. O motor deve permitir testes e simulações headless, com aleatoriedade controlada pela seed e pelo estado do gerador. Veja [ARCHITECTURE.md](ARCHITECTURE.md) para os detalhes.

### Proteções do motor

O `tsconfig.engine.json` verifica `src/engine` em modo estrito, com a biblioteca ES2023 e sem carregar automaticamente tipos do navegador ou do Node.js. O `rootDir` rejeita fontes TypeScript externas ao motor. O projeto da aplicação exclui o motor da sua lista inicial de arquivos. Se a aplicação ou os testes importarem código do motor, o TypeScript também poderá analisá-lo no contexto desses projetos. A verificação independente continua sendo executada por `npm run typecheck`, `npm run check` e `npm run build`.

O ESLint permite somente importações e reexportações estáticas por caminhos relativos dentro de `src/engine`, incluindo importações de tipos por `import type`. Isso veda React, React DOM, módulos Node.js e acesso direto a UI, aplicação e infraestrutura. O lint sinaliza globals indefinidos, como `fetch` e `setTimeout`, e restringe acessos a `globalThis`, `Date`, `Temporal`, `Intl` e `Math.random`. Entre os arquivos atuais da aplicação, somente `src/main.tsx` declara `document` como global do ESLint. A configuração TypeScript da interface ainda disponibiliza os tipos do DOM.

As proteções são estáticas. A regra de imports inspeciona o caminho escrito e normalizado, sem resolver links simbólicos. O lint trabalha sem informações de tipos e não rastreia aliases de valores nem propriedades calculadas em runtime. Declarações explícitas podem introduzir nomes ambientes no TypeScript. A revisão de código ainda é necessária para preservar o isolamento.

## Executar localmente

### Pré-requisitos

- Git, Node.js `26.14.0`, npm `11.21.3` e um navegador desktop moderno.
- NVM é opcional e permite selecionar a versão do Node.js registrada em `.nvmrc`.
- A instalação inicial pode precisar de acesso ao registry npm. Após a instalação, o aplicativo e as verificações rodam localmente.

Com o NVM disponível no terminal, execute na raiz do repositório:

```bash
nvm install
nvm use
node --version
npm --version
```

O NVM lê `.nvmrc` nesses dois comandos. Se o Node.js já estiver instalado por outro método, use as versões de referência acima. Instale as dependências a partir do lockfile e inicie o servidor:

```bash
npm ci
npm run dev
```

Abra o endereço local informado pelo Vite no terminal. Selecione **Nova partida**, escolha uma seed aleatória ou digite `0` no modo manual e clique em **Gerar mundo**. O mapa político abre enquadrado com fronteiras e capitais. Use a roda ou os botões para ampliar; arraste ou use as setas com foco no mapa para mover a câmera. **Enquadrar** restaura a vista completa.

Alterne **Político**, **Terrenos** e **Províncias** sem perder câmera, zoom ou inspeção. Clique em terra para destacar todo o país e consultar seu painel, incluindo a província do hexágono. No mar, a inspeção nacional é limpa. Fora da grade, ambos os destaques são limpos. A lista de países abaixo do mapa oferece a mesma inspeção com Tab e Enter/Espaço e limpa o destaque hexagonal. O painel mostra área, províncias, composição territorial, capital e potencial natural mensal de alimentos/materiais. Potencial não é produção efetiva. Terras sem província aparecem cinzentas e hachuradas no modo provincial.

Para escolher sua nação, inspecione um país, clique em **Jogar com [país]** e confirme no painel. A escolha é definitiva nesta partida. O cabeçalho e a lista identificam sua nação enquanto você continua inspecionando outros países.

**Voltar ao menu** pausa a partida e pede confirmação antes de encerrar a sessão. Uma nova partida começa sem nação escolhida e sem inspeção, no modo político e com a câmera enquadrada. Ao redimensionar, o mapa preserva a região observada e o zoom relativo dentro dos limites da câmera. Uma área temporariamente oculta retoma a última vista válida. **Enquadrar** volta à vista completa. Para conferir a build, execute `npm run build` e depois `npm run preview`.

| Comando | O que executa |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento local com atualização ao editar arquivos. |
| `npm run lint` | ESLint, com falha também em caso de avisos. |
| `npm run typecheck` | Verificação estrita do motor, da interface, da configuração de ferramentas e dos testes. |
| `npm run typecheck:engine` | Verificação independente de `src/engine` com ES2023. |
| `npm run test` | Testes em Node.js em uma única execução. |
| `npm run test:watch` | Testes em modo de observação. |
| `npm run build` | Verificação de tipos e geração da versão de produção em `dist/`. |
| `npm run preview` | Servidor local para inspecionar a build já gerada. |
| `npm run check` | Lint, typecheck, testes e build em sequência, com interrupção na primeira falha. |
| `node tests/engine/benchmarkWorld.ts` | Ensaio headless de 400 mundos com verificação independente e tempos por lote. |

Para gerar e inspecionar uma seed do perfil padrão diretamente no terminal, na raiz do projeto:

```bash
node --input-type=module -e 'import { generateGeographicWorld } from "./src/engine/world/generateGeographicWorld.ts"; const result = generateGeographicWorld("0"); console.dir(result.ok ? result.world.countries : result, {depth: null});'
```

### Versões do bootstrap

| Ferramenta ou dependência direta | Versão validada |
| --- | --- |
| Node.js / npm | 26.14.0 / 11.21.3 |
| React / React DOM | 19.3.1 / 19.3.1 |
| TypeScript / Vite / plugin React do Vite | 7.0.2 / 8.4.2 / 6.3.1 |
| ESLint / `@eslint/js` | 10.16.0 / 10.0.1 |
| `eslint-parser-oxc` / `eslint-plugin-react-hooks` | 0.1.1 / 7.1.1 |
| Vitest | 5.1.2 |
| `@types/node` / `@types/react` / `@types/react-dom` | 26.6.11 / 19.3.3 / 19.3.0 |

Na retomada em Windows x64 (build 22631), Git `2.55.0.windows.5`, foram encontrados Node.js `24.18.0` e npm `12.2.1`. `npm ci` reproduziu as dependências do lockfile, e a validação inicial passou com os 264 testes anteriores e os dez hashes geográficos. São versões diferentes das referências do bootstrap acima; `.nvmrc`, manifesto e lockfile foram preservados. Não houve atualização de dependências ou alteração global. No PowerShell, `npm.cmd` permite chamar o npm sem mudar a política de execução de scripts.

### Verificação do mapa e da sessão

A consolidação da P1.2 passou em `npm run check` com 317 testes e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. Com o Vite ativo, abra `http://127.0.0.1:5173/tests/ui/mapInteractions.browser.html` para executar 21 verificações de mapa, 16 de escolha e nove de resize e ciclo de vida com React e Canvas reais. As 46 passaram novamente no Firefox 161.0.1 headless. As fixtures de mapa e resize simulam a captura de ponteiro. Os gestos nativos foram conferidos separadamente na aplicação.

No Edge, foram conferidos os três modos nas seeds `0`, `32` e `64`, lista/teclado, zoom, câmera, arraste, resize e reinício de partida. Arraélia (seed `0`) apresentou os valores de referência, a ilha `hex:80` de Servaora (seed `32`) manteve o proprietário e a indicação de ausência de província, e Velleana (seed `4`) exibiu zero unidades potenciais de materiais. O console não apresentou erro de execução da aplicação; uma nova janela registrou `404` para `favicon.ico`, arquivo já ausente no commit de referência. A P1.2-07 acrescentou um favicon SVG local e confirmou HTTP 200 no Firefox. As cinco resoluções de janela e os DPRs 1, 1,25, 1,5 e 2 passaram. A validação abrangeu o fluxo por teclado, contraste de pares de cores e 20 ciclos instrumentados de abertura e descarte. Medições, metodologia e limites do ensaio estão em [ARCHITECTURE.md](ARCHITECTURE.md#131-medição-do-mapa-em-p12-07).

### Parser TypeScript do ESLint

O bootstrap usa provisoriamente `eslint-parser-oxc` para analisar a sintaxe de TypeScript e TSX e permitir que o ESLint aplique suas regras e as regras de React Hooks. Na seleção das dependências, o `typescript-eslint` 8.75.0 declarava suporte a TypeScript `>=4.8.4 <6.1.0`, faixa que exclui o 7.0.2 do projeto. O lint atual funciona sem informações de tipos do compilador e, por isso, não oferece regras do `typescript-eslint` que dependem delas. O `tsc` continua responsável pela checagem estrita dos tipos. A escolha pode ser revista quando houver suporte oficial à versão adotada.

### Data mundial e controles de tempo

Cada partida começa em **01 de janeiro de 2030**, pausada em 1×. Escolha uma nação e use **Reproduzir** para avançar. A velocidade 1× pede um dia por segundo real. Também estão disponíveis 2×, 5× e 10×. **Pausar** suspende novos avanços. Se houver um comando em andamento, a barra indica enquanto ele termina. Ao ocultar a aba, a partida pausa e aguarda uma retomada explícita ao retornar.

O relógio envia `advance-days` pela sessão e espera a publicação da nova data. O calendário mundial vai até 31/12/9999, e o dia lógico integra a exportação do estado. O relógio descarta o excedente de um segundo por intervalo observado e todo o tempo de espera pela sessão.

Na P1.3-01, o teste headless de 100 anos conferiu a data de cada lote com uma referência independente. Na P1.3-02, passaram 413 testes automatizados, incluindo os dez hashes geográficos de referência, e as 46 verificações da fixture no Firefox 161.0.1. Também foram verificados os controles temporais, a troca real de aba e a exploração do mapa durante o avanço. Os resultados estão registrados no [roadmap](ROADMAP.md#6-p13--tempo-e-persistência).

### Exportação e restauração em memória

A API headless exporta o estado pela fila da sessão e permite criar um envelope de formato 1 com o `GameState` de schema 8. A sessão restaurada preserva seed, configuração, PRNG, dia lógico, revisão, nação, geografia, o estado nacional salvo e o último fechamento. O motor deriva a data e os indicadores de leitura na abertura. Os metadados do envelope são fornecidos pelo chamador.

Para testar um round-trip, use `createSaveEnvelope(await session.exportState(), metadata)`. Serialize o envelope aceito com `JSON.stringify`, interprete o texto com `JSON.parse` e passe o valor a `restoreLocalEngineFromSave`. Um resultado aceito fornece a porta para abrir outra sessão com `createGameSession`. Em caso de falha, o retorno indica código, caminho e mensagem.

As seeds `0`, `32` e `64` produziram estados finais idênticos após dez anos, restaurando no quinto ano. As verificações passaram com 497 testes automatizados e os dez hashes geográficos originais. Veja o [contrato de compatibilidade](ARCHITECTURE.md#121-envelope-e-restauração-em-memória) e a [medição](ARCHITECTURE.md#133-medição-da-exportação-e-restauração-em-p13-03).

### Salvar e carregar partidas

1. Na partida, selecione **Salvar partida**. O mundo pausa imediatamente e o próximo save inclui qualquer avanço já solicitado. É possível salvar antes de escolher uma nação.
2. Dê um nome ao novo slot e selecione **Criar slot**. Para atualizar um save existente, selecione **Sobrescrever** no slot correspondente e confirme. Aguarde a mensagem de sucesso. Ao fechar o diálogo, use **Reproduzir** para voltar a avançar.
3. No menu principal, selecione **Carregar partida**. Cada slot válido exibe seed, data do mundo, nação e a última gravação real. Ao carregar, a partida abre pausada em 1×. O mapa começa enquadrado no modo político.
4. Use **Excluir** e confirme para remover apenas o slot selecionado. Registros inválidos e incompatíveis continuam visíveis com motivo e ação de exclusão. A saída da partida encerra a sessão, com confirmação, e alterações posteriores ao último save podem ser perdidas.

Use a mesma origem local para acessar os saves. Recomendamos `http://localhost:5173`. Trocar para `127.0.0.1`, mudar a porta do Vite ou alterar o protocolo seleciona outro armazenamento. Os saves ficam no perfil do navegador usado.

`createIndexedDbSaveRepository()` disponibiliza `list`, `get`, `put` e `delete`. A interface confirma a gravação após a transação inteira. Se os metadados do slot mudarem após a listagem, a sobrescrita pede uma nova consulta. Sincronização, migrações, backup externo, autosave e importação ou exportação de arquivos pela interface ficam fora do escopo atual.

A fixture `tests/ui/saveRepository.browser.html?run=verificacao-local` cria somente bancos isolados com o prefixo `simulador-de-nacoes-test-p1304-`. Ela cobre gravação, listagem, restauração, atualização, exclusão, incompatibilidade e reversão após abort. Com o mesmo identificador `run` e a mesma origem, a fase `phase=prepare` grava o save de referência e os slots antes e depois do primeiro fechamento. A fase `phase=verify` confere a persistência e a retomada após recarga ou reinício e `phase=cleanup` remove esse banco isolado. O [contrato de armazenamento](ARCHITECTURE.md#122-repositório-indexeddb-em-p13-04) descreve os retornos e a política de conexões.

Para repetir a auditoria da P1.3-06 no navegador, acesse `http://localhost:5173/tests/ui/saveRepository.browser.html?run=auditoria-local&phase=audit`. A fase usa e remove um banco próprio. Ela compara quatro seeds ao longo de dez anos, com três gravações e restaurações intermediárias por seed. Também verifica o dia terminal, transações abortadas e a preservação de registros alterados, inválidos ou incompatíveis.

Para repetir o roteiro pela interface, use um perfil de teste e mantenha a URL. Crie a seed `0`, explore o mapa e escolha Arraélia. Rode o relógio em 10×, abra **Salvar partida** e confirme a pausa antes de criar o slot. Feche o navegador, reabra no mesmo perfil, carregue o slot e confira data, nação, relógio pausado em 1× e mapa enquadrado no modo político. Avance, confirme a sobrescrita e carregue novamente. Crie e exclua um segundo slot para conferir a preservação do primeiro. A troca de perfil ou origem dá acesso a outro armazenamento. Dados locais podem ser removidos pelo navegador ou pelo usuário.

A consolidação da P1 passou com 529 testes automatizados, dez hashes geográficos originais, 46 verificações de mapa no Firefox e 25 verificações nativas de IndexedDB no Firefox e no WebKitGTK. O ensaio de quatro seeds confirmou a continuidade após três gravações e restaurações por seed. [Verificações de encerramento](ARCHITECTURE.md#142-verificações-de-encerramento)

### Economia, população e serviços

Cada país começa com um estado nacional ligado ao próprio território. O motor guarda PIB real anual, população, saldos públicos, políticas iniciais, indicadores sociais, tecnologias e percepção pública. Deriva PIB per capita, dívida/PIB, produtividade, cobertura alimentar, materiais potenciais e qualidade de vida. No último dia de cada mês, o motor registra os fluxos físicos, arrecada impostos, paga juros e financia a operação. O caixa e a dívida mudam com os pagamentos, emissões e amortizações. A P2-04 evolui PIB real, emprego, inflação, população, saúde, educação, igualdade e percepção pública. Infraestrutura e tecnologia permanecem nos níveis iniciais. A qualidade de vida usa a cobertura alimentar realizada. O snapshot também projeta o abastecimento com a população atual. A moeda fictícia se chama provisoriamente **Lúmen** (LM) e os saldos são inteiros em milhares de unidades. As novas partidas começam com orçamento experimental de 22% do PIB e densidade de 0,25–0,50 milhão por hexágono antes do limite alimentar. O perfil de 24% continua disponível e o financiamento dos serviços mantém essa referência. As projeções em milésimos incluem produção, demanda, atendimento, déficit e excedente alimentar. O material é capacidade potencial. Veja [parâmetros e resultados](BALANCING.md#172-p2-02--densidade-e-recursos-em-300-mundos-inéditos).

Pela API headless, uma sessão com nação escolhida pode alterar tributos, orçamento, juros de política e orientação econômica. Uma decisão aceita muda a política vigente e a revisão. O calendário aplica os efeitos na próxima abertura mensal. A orientação pode levar vários fechamentos para se aproximar do alvo.

```ts
await session.dispatch({
  type: 'economic-action',
  actionId: 'tax.set',
  payload: { taxRate: 0.30 },
})
```

O painel consulta a disponibilidade das ações pelo mesmo catálogo que valida os comandos. O cooldown conta meses fechados e é preservado no save. [Catálogo](BALANCING.md#74-ações-econômicas-iniciais) · [Estratégias e recuperação](BALANCING.md#175-p2-05--decisões-econômicas-por-dez-anos)

Depois da escolha da nação, os governantes estrangeiros podem ajustar tributos, orçamento, juros ou orientação, ou manter as políticas. Cada opção válida recebe uma pontuação conforme as necessidades do país, o perfil do governante e seu objetivo atual. As decisões passam a valer no próximo fechamento. [Regras e ensaios](BALANCING.md#176-p2-06--mundos-estáticos-e-autônomos)

O painel tem quatro áreas. **Visão geral** reúne indicadores e o perfil do governante estrangeiro. **Economia** mostra o último fechamento e as projeções de abastecimento. **Políticas** exibe os valores em vigor e os prazos em fechamentos. Na sua nação, escolha uma ação, revise a proposta e confirme. **Histórico** conserva até 60 decisões aceitas por país e separa a última avaliação autônoma, inclusive quando o governante manteve as políticas.

Novas partidas usam schema 8, regras 8 e balanceamento 5. O formato do envelope e a versão estrutural do IndexedDB continuam em 1. Saves de versões incompatíveis, inclusive os de schema 8 com regras 7, permanecem nos slots e recebem um aviso. A P2 não faz migrações automáticas. O último fechamento é recuperado com a partida. Ao retomar, o motor fecha apenas os meses novos alcançados pelo calendário. Veja [verificações de navegador e restauração](ARCHITECTURE.md#149-verificações-da-p2-07) e [resultados econômicos e sociais](BALANCING.md#174-p2-04--evolução-no-motor-typescript-real).

### Limites e verificações da P2

A disponibilidade estrutural de alimentos fica para a M2. A vantagem de estímulo permanente com juros baixos e a sustentabilidade fiscal de longo prazo seguem em acompanhamento. O motor roda na thread principal, conforme os tempos medidos de fechamento e de avanço a 10×.

A calibração final passou com 719 testes, dez hashes geográficos originais, 46 verificações de mapa e 25 verificações nativas de IndexedDB no Firefox. [Aceitação da P2](ROADMAP.md#aceitação-p2) · [Verificações e medições](ARCHITECTURE.md#1411-verificações-da-calibração-final-da-p2-08)

## Roadmap

| Marco | Entrega planejada | Estado |
| --- | --- | --- |
| P1.0 | Bootstrap React + TypeScript e verificações | Concluído |
| P1.1 | Geração procedural e testes de invariantes | Concluído |
| P1.2 | Mapa interativo e seleção do país | Concluído e aprovado |
| P1.3 | Calendário, relógio e persistência | Concluída e aprovada. Encerra a fundação P1 |
| P2 | Economia, população e mundo autônomo | Concluída e aprovada pelo proprietário |
| P3 | Primeiro ciclo eleitoral e governamental jogável | Próxima etapa, ainda não iniciada |
| M1 | Parlamento, regimes, coalizões, ministérios e oposição | Pendente |
| M2 | Comércio, infraestrutura, tecnologia e defesa | Pendente |
| M3 | Eventos, legado, refinamento e validação do MVP | Pendente |

**P3** representa o primeiro protótipo efetivamente jogável; **M3**, a conclusão prevista do MVP após validação. Os marcos não são compromissos de prazo. A conclusão exige código funcionando, testes e revisão, não apenas a geração de arquivos.

Acompanhe tarefas, dependências e critérios de aceitação em [ROADMAP.md](ROADMAP.md).

## Documentação

| Documento | Finalidade |
| --- | --- |
| [README.md](README.md) | Visão geral, situação do projeto e instruções de execução |
| [GDD.md](GDD.md) | Design, regras e escopo do jogo |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Decisões técnicas, estrutura e contratos do motor |
| [ROADMAP.md](ROADMAP.md) | Ordem de implementação e critérios de aceitação |
| [BALANCING.md](BALANCING.md) | Fórmulas experimentais, parâmetros, referências e testes |
| [BACKLOG.md](BACKLOG.md) | Expansões futuras e pendências de validação |
| [AGENTS.md](AGENTS.md) | Instruções operacionais vigentes para o Codex e outros agentes |

O README é uma porta de entrada, não uma nova especificação de regras. Em caso de divergência, consulte o documento responsável pelo assunto e resolva a inconsistência antes da implementação. O backlog não autoriza funcionalidades futuras automaticamente.

## Desenvolvimento e aprendizado

A implementação será feita em pequenos passos, com apoio do Codex e revisão do proprietário. O projeto também serve como aprendizado prático de React: composição, props, estado, hooks, renderização condicional, integração com Canvas e conexão com o estado externo do motor.

Princípios de trabalho:

- Respeitar o marco ativo do roadmap e evitar abstrações especulativas.
- Manter regras e parâmetros fora dos componentes da interface.
- Preferir código legível, tipagem estrita e commits pequenos.
- Testar comportamentos determinísticos, invariantes e cenários de crise e recuperação.
- Centralizar coeficientes em configuração tipada e registrar alterações de balanceamento.
- Não adicionar dependências ou funcionalidades futuras sem justificar e revisar seu impacto.

Os valores de balanceamento são hipóteses de design, não resultados garantidos de políticas reais nem um modelo macroeconômico validado. A calibração depende de simulações automatizadas e partidas reais. As referências de pesquisa estão em [BALANCING.md](BALANCING.md).

## Licença

Projeto de uso pessoal. A licença de distribuição ainda não foi definida. A publicação do repositório não constitui, por si só, autorização de reutilização ou redistribuição; uma licença deverá ser escolhida explicitamente caso o projeto venha a ser distribuído.


## Ensaios reproduzíveis da P2-08

```bash
npm run sim -- --seeds 100:119 --years 10 --strategy static,ai --budget 22,24 --profile previousP2,baseline --out /tmp/p2-smoke.json
node scripts/p2-summary.mjs /tmp/p2-smoke.json > /tmp/p2-resumo.json
```

Os experimentos usam o motor TypeScript no Node, com as versões efetivas e a impressão digital da fonte registradas no JSON. Use `--csv` para exportar os pontos por país e horizonte. A IA considera aumentar juros acima de 5,5% de inflação e reduzir abaixo de 4,5%, respeitando o gatilho de desemprego. O peso do estímulo no crescimento é 1,44 para os dois tipos de governante. `previousP2` reproduz os parâmetros anteriores durante o ensaio e `baseline` usa os vigentes. [Metodologia e resultados](BALANCING.md#179-p2-08--calibração-integrada)
