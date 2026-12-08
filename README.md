# Simulador de Nações

**Um sandbox de estratégia política e simulação nacional, em um mundo fictício que evolui independentemente do jogador.**


> Projeto pessoal de férias, voltado à diversão, à experimentação e ao aprendizado de React e TypeScript. O nome é provisório. A documentação inicial está em desenvolvimento e a implementação do jogo ainda não foi iniciada.

## Sobre o jogo

Em Simulador de Nações, você não é o país: é o líder de um partido político. Dispute eleições, conquiste cargos nacionais, administre o governo ou participe da oposição. Enquanto isso, outros países e governantes tomam suas próprias decisões em um mundo gerado proceduralmente.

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

Essas funcionalidades descrevem a visão do protótipo e do MVP, não recursos disponíveis atualmente. Consulte o [roadmap](ROADMAP.md) para saber em qual etapa cada mecânica será introduzida.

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
| IndexedDB | Persistência local de partidas |
| Vitest | Testes automatizados |
| ESLint | Qualidade e padrões de código |
| Web Workers | Isolamento do motor, somente se medições justificarem |
| Git e npm | Versionamento e gerenciamento de dependências |

## Arquitetura

O projeto adota um monólito modular. O motor de simulação em TypeScript é independente da interface React e das APIs do navegador. Ele concentra as regras e o estado autoritativo do jogo; a UI envia comandos e apresenta snapshots de leitura.

```mermaid
flowchart TD
    UI[React: telas e componentes] --> APP[Aplicação: sessão, relógio e store]
    UI --> MAP[Canvas 2D: mapa]
    APP --> PORT[Porta de execução do motor]
    PORT --> ENGINE[Motor de simulação TypeScript]
    APP --> SAVE[Persistência via IndexedDB]
```

A execução inicial será local na thread principal. Um adaptador com Web Worker poderá ser introduzido posteriormente sem alterar as regras de domínio.

Estrutura prevista, a ser criada incrementalmente:

```text
src/
├── engine/          # Estado, regras, geração, sistemas e IA
├── application/     # Sessão, relógio, store e coordenação dos saves
├── infrastructure/  # Adaptadores de execução e persistência
└── ui/              # Telas, componentes, hooks, mapa e estilos

tests/               # Testes conforme as entregas
```

A lógica de negócio não deve ser implementada dentro de componentes React. O motor deve permitir testes e simulações headless, com aleatoriedade controlada pela seed e pelo estado do gerador. Veja [ARCHITECTURE.md](ARCHITECTURE.md) para os detalhes.

## Executar localmente

> **Status:** instruções previstas para após o bootstrap P1.0. O projeto ainda não possui uma aplicação executável nem scripts confirmados. Não execute estes comandos em um repositório que contenha apenas os documentos.

### Pré-requisitos

- Git.
- Node.js em uma versão estável compatível com as dependências selecionadas no bootstrap.
- npm e um navegador desktop moderno.

As versões efetivamente suportadas serão registradas quando o projeto for inicializado. Para verificar o ambiente:

```bash
node --version
npm --version
git --version
```

Após o bootstrap, com o repositório clonado, terminal aberto na raiz e `package-lock.json` versionado:

```bash
npm ci
npm run dev
```

Abra o endereço local informado pelo Vite no terminal. A instalação inicial de dependências pode precisar de internet; o jogo não dependerá de serviços externos durante a execução.

Para verificar o código e gerar uma build:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

Para visualizar a build localmente:

```bash
npm run preview
```

Os scripts acima são parte dos critérios de aceitação de P1.0 e precisam ser configurados e validados antes de serem considerados disponíveis. Não abra o `index.html` diretamente por `file://`.

### Partidas salvas

A persistência via IndexedDB será implementada em P1.3. Os saves ficarão associados à origem do navegador (protocolo, host e porta). Trocar a origem, o perfil do navegador ou apagar os dados do site pode tornar os saves inacessíveis ou removê-los. Não haverá sincronização em nuvem nem avanço offline no escopo inicial.

## Roadmap

| Marco | Entrega planejada | Estado |
| --- | --- | --- |
| P1.0 | Bootstrap React + TypeScript e verificações | Próximo |
| P1.1 | Geração procedural e testes de invariantes | Pendente |
| P1.2 | Mapa interativo e seleção do país | Pendente |
| P1.3 | Relógio e persistência | Pendente |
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
| `AGENTS.md` (pendente) | Instruções operacionais para o Codex e outros agentes |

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
