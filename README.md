# Simulador de Nações

**Um jogo em desenvolvimento de estratégia política e simulação nacional em um mundo fictício.**


> Projeto pessoal de férias, voltado à diversão, à experimentação e ao aprendizado de React e TypeScript. O nome é provisório. P1.0, P1.1 e P1.2 foram concluídos e aprovados. A versão atual gera partidas com seed manual ou aleatória, permite explorar o mapa em três modos, inspecionar países e confirmar uma nação definitiva para a partida. P1.3 é o próximo marco e ainda não começou.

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

Essa é a visão do protótipo e do MVP. A geração geográfica já está disponível pelo motor em execução headless. Consulte o [roadmap](ROADMAP.md) para acompanhar as demais entregas.

## Escopo

O jogo será single-player, executado localmente no navegador desktop, sem backend de jogo, multiplayer, APIs externas, contas de usuário ou deploy obrigatório. A interface terá mapa interativo, painéis e controles de pausa e velocidade. As partidas serão armazenadas localmente.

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
| IndexedDB | Persistência local de partidas, planejada para P1.3 |
| Vitest | Testes automatizados |
| ESLint | Qualidade e padrões de código |
| Web Workers | Isolamento do motor, somente se medições justificarem |
| Git e npm | Versionamento e gerenciamento de dependências |

## Arquitetura

O projeto adota um monólito modular. O motor em TypeScript encapsula o estado autoritativo da partida. A sessão executa comandos e exportações em ordem por meio de uma porta assíncrona para o adaptador local. A interface React observa a store de leitura da sessão.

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
│   │   ├── core/                 # criação da partida, comandos e snapshots
│   │   ├── model/                # estado serializável
│   │   ├── random/               # PRNG
│   │   ├── selectors/            # indicadores derivados
│   │   ├── world/                # geometria, geração e validação
│   │   └── version.ts
│   ├── application/
│   │   ├── ports/enginePort.ts   # contrato assíncrono
│   │   ├── session/gameSession.ts
│   │   └── store/sessionStore.ts
│   ├── infrastructure/
│   │   └── engine/localEngineAdapter.ts
│   └── ui/
│       ├── App.tsx
│       ├── gameFlow.ts          # navegação e ciclo de vida da sessão
│       ├── components/          # cabeçalho compartilhado
│       ├── features/map/        # geometria, câmera, modos e Canvas 2D
│       ├── features/country/    # lista acessível e painel nacional
│       ├── hooks/               # leitura da store externa
│       ├── screens/             # MainMenu, NewGame, GameShell e WorldScreen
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

Voltar ao menu encerra a partida. Uma nova partida começa sem nação escolhida e sem inspeção, no modo político e com a câmera enquadrada. Ao redimensionar, o mapa preserva a região observada e o zoom relativo dentro dos limites da câmera. Uma área temporariamente oculta retoma a última vista válida. **Enquadrar** volta à vista completa. O salvamento entra em P1.3. Para conferir a build, execute `npm run build` e depois `npm run preview`.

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

### Partidas salvas

A persistência via IndexedDB será implementada em P1.3. Os saves ficarão associados à origem do navegador (protocolo, host e porta). Trocar a origem, o perfil do navegador ou apagar os dados do site pode tornar os saves inacessíveis ou removê-los. Não haverá sincronização em nuvem nem avanço offline no escopo inicial.

## Roadmap

| Marco | Entrega planejada | Estado |
| --- | --- | --- |
| P1.0 | Bootstrap React + TypeScript e verificações | Concluído |
| P1.1 | Geração procedural e testes de invariantes | Concluído |
| P1.2 | Mapa interativo e seleção do país | Concluído e aprovado |
| P1.3 | Relógio e persistência | Próximo marco, ainda não iniciado |
| P2 | Economia, população e mundo autônomo | Pendente |
| P3 | Primeiro ciclo eleitoral e governamental jogável | Pendente |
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
