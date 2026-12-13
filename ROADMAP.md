# Roadmap de desenvolvimento — Simulador de Nações

| Metadado | Valor |
| --- | --- |
| Versão | 0.1.0 |
| Data | 2026-12-08 |
| Estado | Fundação P1 e P2 concluídas e aprovadas pelo proprietário |
| Referências | `GDD.md` v0.1.0; `ARCHITECTURE.md` v0.1.0 |
| Plataforma | Navegador local; React + TypeScript; single-player |
| Próximo marco | P3 — Primeiro ciclo político jogável, ainda não iniciado |

## 1. Objetivo e regras de execução

Construir incrementalmente um jogo de estratégia política no qual o jogador lidera seu partido, disputa eleições, governa ou atua na oposição e observa um mundo autônomo. O núcleo deve ser divertido antes da expansão geopolítica. Este documento organiza entregas e dependências; as regras do jogo permanecem no GDD e as responsabilidades técnicas na arquitetura. Coeficientes experimentais serão registrados em `BALANCING.md`. Itens futuros ficam no `BACKLOG.md`; regras operacionais para agentes, no `AGENTS.md`.

O roadmap não é calendário nem compromisso de prazo. A ordem e a divisão das tarefas são propostas de implementação. Uma tarefa só é concluída após implementação, verificação e revisão. Não marcar como concluído apenas porque um agente gerou código.

### Restrições permanentes

- Uso pessoal, local, sem backend, multiplayer, deploy obrigatório, APIs externas, IA generativa ou custos operacionais obrigatórios.
- React e componentes para interface; TypeScript independente de React para o motor. Canvas 2D para o mapa, IndexedDB para saves; Worker apenas quando uma medição justificar.
- Mundo fictício com fronteiras fixas no MVP; províncias passivas; dois recursos físicos (alimentos e materiais); sem microgerenciamento de cidades, cidadãos ou empresas.
- Jogador é líder permanente do partido, sem ideologia ou atributos pessoais fixos; derrota não encerra a partida.
- Campanha do jogador congela todo o mundo; oito semanas, três ações ordinárias por semana e debates ao final das semanas 4 e 8.
- Diplomacia avançada, alianças formais, sanções, exigências, transferências territoriais e guerras ficam fora do MVP; comércio bilateral básico permanece.
- Sem expansão de escopo sem decisão explícita do proprietário. Não criar estruturas vazias, abstrações especulativas ou implementar marcos futuros por conveniência.

## 2. Visão de entregas e dependências

| Marco | Depende de | Resultado verificável | Estado |
| --- | --- | --- | --- |
| P1.0 | Repositório disponível | Aplicação React local e verificações funcionando | Concluído |
| P1.1 | P1.0 | Mundo procedural reproduzível e validado | Concluído |
| P1.2 | P1.1 | Mapa navegável, inspeção e escolha de país | Concluído e aprovado pelo proprietário |
| P1.3 | P1.2 | Calendário, relógio e persistência local | Concluído e aprovado pelo proprietário |
| P2 | P1.3 | Simulação nacional autônoma por vários anos | Concluída e aprovada pelo proprietário |
| P3 | P2 | Ciclo eleição → governo/oposição → próxima eleição | Próxima etapa, ainda não iniciada |
| M1 | P3 | Política institucional e cargos nacionais | Pendente |
| M2 | M1 | Desenvolvimento nacional e rotas comerciais | Pendente |
| M3 | M2 | MVP integrado e validado em partidas reais | Pendente |
| F | MVP validado | Expansões com especificações próprias | Fora do escopo ativo |

P1 é uma fundação explorável, P2 uma simulação observável e P3 o primeiro protótipo de jogo. M1–M3 acrescentam profundidade ao mesmo motor. Não confundir uma demonstração de mapa ou campanha isolada com MVP completo. É possível testar módulos isoladamente antes de integrá-los, desde que não se abandone o marco ativo.

```mermaid
flowchart LR
    P10[Bootstrap] --> P11[Mundo] --> P12[Mapa] --> P13[Relógio e save]
    P13 --> P2[Simulação] --> P3[Ciclo jogável]
    P3 --> M1[Política] --> M2[Desenvolvimento] --> M3[MVP validado]
    M3 --> F[Expansões]
```

## 3. P1.0 — Bootstrap do projeto

**Objetivo:** criar a base mínima executável sem implementar regras do jogo.

| ID | Tarefa | Depende de | Evidência de conclusão |
| --- | --- | --- | --- |
| P1.0-01 | Inspecionar repositório, documentação, Git, Node e npm; registrar versões reais | — | Documentos preservados, ferramentas compatíveis identificadas |
| P1.0-02 | Inicializar Vite com React e TypeScript estrito sem sobrescrever arquivos existentes | 01 | App abre no navegador local; lockfile presente |
| P1.0-03 | Configurar ESLint, Vitest, typecheck e scripts | 02 | Teste mínimo passa; scripts não dependem de serviços externos |
| P1.0-04 | Criar estrutura mínima `src/ui` e `src/engine` com um componente inicial e teste puro | 03 | Interface renderiza; teste do engine não importa React/DOM |
| P1.0-05 | README mínimo, `.gitignore`, comandos de execução, verificação e commit inicial | 04 | Uma pessoa consegue reproduzir a inicialização seguindo o README |

### Aceitação do marco

- [x] `npm run dev` abre a aplicação localmente.
- [x] `npm run typecheck`, `npm run lint`, `npm run test` e `npm run build` passam (scripts a configurar no bootstrap).
- [x] Nenhum documento existente foi sobrescrito; dependências justificadas; lockfile versionado.
- [x] Não há backend, rede de jogo, banco externo nem sistema de gameplay prematuro.
- [x] O proprietário entende `main.tsx`, componente funcional, JSX/TSX, props, scripts npm e diferença entre desenvolvimento e build.

**Aprendizado React:** componente `App`, composição de componentes e CSS Modules. Comparar componente funcional a um componente Angular, sem tentar reproduzir sua arquitetura de serviços diretamente.

## 4. P1.1 — Geração procedural do mundo

**Objetivo:** gerar um mundo completo no terminal, antes de desenhá-lo.

| ID | Tarefa | Depende de | Evidência de conclusão |
| --- | --- | --- | --- |
| P1.1-01 · **Concluída tecnicamente** | Definir tipos mínimos de hexágono, terreno, país, província e mundo; configuração 32×24 e 8 países | P1.0 | Tipos estritos; IDs e referências consistentes |
| P1.1-02 · **Concluída tecnicamente** | Implementar PRNG com seed e estado serializável | 01 | Mesma seed gera mesma sequência; restauração reproduz sequência restante |
| P1.1-03 · **Concluída tecnicamente** | Implementar geometria e vizinhança hexagonal axial/odd-r conforme convenção documentada | 01 | Testes de vizinhos, limites e conversões |
| P1.1-04 · **Concluída tecnicamente** | Gerar os cinco terrenos com agrupamentos e terra suficiente | 02, 03 | 768 tiles; distribuição coerente; falhas têm limite de tentativas |
| P1.1-05 · **Concluída tecnicamente** | Distribuir os oito países e suas capitais | 04 | Propriedade terrestre única e capitais em terra do próprio país |
| P1.1-06 · **Concluída tecnicamente** | Gerar províncias passivas e territórios sem província | 05 | Províncias conectadas, sem cruzar fronteiras; sobras permitidas |
| P1.1-07 · **Concluída tecnicamente** | Gerar nomes, cores e dados mínimos de identificação; calcular potencial produtivo por terreno | 05 | Identidade legível; contagens nacionais derivadas do mapa |
| P1.1-08 · **Concluída tecnicamente** | Validador de invariantes, fixtures e teste em lote de seeds | 06, 07 | Relatório de seeds e falhas reproduzíveis |

Antes de 04–06, definir proporção de água, limites de província e política de regeneração em configuração. Não usar `Math.random()` ou relógio real na geração determinística. A seed informada deve ser normalizada de forma consistente; versão do gerador registrada. Falhas de geração devem ser explícitas, sem loops infinitos. O gerador não necessita de React, Canvas ou navegador.

### Aceitação do marco

- [x] Gerar duas vezes a mesma seed/configuração/versão produz estado inicial idêntico.
- [x] Testar inicialmente pelo menos 100 seeds fixas (meta proposta); todas geram um mundo válido ou erro controlado investigável. Corrigir falhas antes de liberar ao jogador.
- [x] Existem exatamente oito países com território principal conectado, capital válida e pelo menos um hexágono terrestre por país; mar não tem proprietário.
- [x] Nenhum hexágono terrestre pertence a dois países; províncias respeitam dono, conectividade e limites definidos.
- [x] Campos fornecem potencial de alimentos; florestas e montanhas, de materiais. Nenhuma entidade individual simula produção.
- [x] Testes podem rodar sem navegador; não há economia, IA ou interface complexa nesta entrega.

Os quatro lotes totalizaram 400 mundos válidos e reproduzíveis. Os tempos e resultados estão em `BALANCING.md` §6.2. O proprietário aprovou a conclusão do marco.

## 5. P1.2 — Interface e mapa interativo

**Objetivo:** tornar o mundo explorável sem introduzir políticas ou economia.

| ID | Tarefa | Depende de | Evidência de conclusão |
| --- | --- | --- | --- |
| P1.2-01 | Criar motor local mínimo, comando de seleção de país e snapshot de leitura | P1.1 | Concluída e aprovada pelo proprietário |
| P1.2-02 | Implementar `EnginePort`, adaptador local, `GameSession` e store externa | 01 | Concluída e aprovada pelo proprietário |
| P1.2-03 | Criar `MainMenu`, `NewGame`, `GameShell` e `WorldScreen` | 02 | Concluída tecnicamente e aprovada pelo proprietário |
| P1.2-04 | Implementar geometria de tela, renderer Canvas 2D, câmera e hit test | 01, 03 | Concluída tecnicamente e aprovada pelo proprietário |
| P1.2-05 | Criar modos do `MapCanvas`, `MapModeSelector`, `CountryPanel` e alternativa de inspeção por lista | 04 | Concluída tecnicamente e aprovada pelo proprietário |
| P1.2-06 | Separar inspeção visual de escolha persistente da nação do jogador | 05 | Concluída tecnicamente e aprovada pelo proprietário |
| P1.2-07 | Ajustar resize, densidade de pixels, contraste e liberação de listeners | 04–06 | Concluída tecnicamente e aprovada pelo proprietário. Resize e hit test verificados, com liberação dos recursos observados em 20 ciclos instrumentados |

Não criar um componente DOM para cada hexágono. Canvas desenha o mapa; React compõe painéis e controles. A store deve manter referência estável de snapshot até publicação real. O motor não importa componentes React nem APIs do navegador.

P1.2-01 passou em `npm run check` e `npm run typecheck:engine`. Os 26 testes novos cobrem criação, falhas do gerador, seleção única, revisão, PRNG, proteção das configurações, snapshots e exportação. Os 183 testes anteriores passaram, incluindo os hashes de regressão geográfica.

P1.2-02 passou em `npm run check` e `npm run typecheck:engine`. Os 24 testes de integração cobrem a composição com o motor real, a ordem de comandos e exportações, a publicação consistente, as inscrições, falhas e o descarte com operações pendentes. Os 209 testes anteriores e os hashes geográficos passaram.

P1.2-03 passou em `npm run check` e `npm run typecheck:engine`, com 241 testes, incluindo os 233 anteriores, e os dez hashes geográficos de referência. No Firefox em desenvolvimento com StrictMode, foram conferidos a criação com seed manual e aleatória, o retorno ao menu, a recriação com a mesma seed, os totais do mundo, o foco por teclado, o layout de 1366 × 768 e 390 × 740 e a ausência de erros no console durante o fluxo normal.

P1.2-04 passou em `npm run check` e `npm run typecheck:engine`, com 264 testes, incluindo os 241 anteriores, e os dez hashes geográficos. No Firefox com StrictMode, as seeds `0` e `32` apresentaram mapa enquadrado, cores nacionais e oito capitais nas posições esperadas. Foram conferidos zoom por roda e botões, arraste sem seleção, navegação pelas setas, reenquadramento, cliques em terra e mar, redimensionamento, densidade de pixels 2 e liberação dos recursos ao voltar ao menu.

P1.2-05 passou em `npm run check`, `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`, com 299 testes (264 anteriores e 35 novos) e os dez hashes geográficos preservados. Na retomada foram usados Windows x64 (build 22631), Git `2.55.0.windows.5`, Node `24.18.0` e npm `12.2.1`; as versões diferem das referências do bootstrap. `npm ci` reproduziu o lockfile sem alterar manifesto, dependências ou configurações globais. O proprietário aprovou a P1.2-05 após a retomada no computador principal.

No Edge com StrictMode, as seeds `0`, `32` e `64` foram exploradas nos três modos. Foram conferidos zoom por botões e roda, arraste sem troca de inspeção, setas na câmera, lista com Tab/Enter/Espaço, fronteiras e capitais, província real, terras sem província, mar, clique fora da grade e retorno ao menu/recriação. A troca de modo preservou a câmera ampliada a 156%, o deslocamento e o hexágono inspecionado. A seleção por lista limpou o hexágono anterior. O painel de Arraélia (seed `0`) apresentou área 89, seis províncias, terrenos 38/4/41/6 e potenciais 380/524. Velleana (seed `4`) apresentou materiais zero. A ilha `hex:80` de Servaora (seed `32`) destacou o país proprietário e indicou terra sem província. A janela foi conferida maximizada em 1920 × 1032 e restaurada em 754 × 938. Lista e painel se reorganizaram sem impedir a inspeção. Na P1.2-05, o resize ainda reenquadrava o mapa. A P1.2-07 passou a preservar a região observada.

A P1.2-05 acrescentou à página `tests/ui/mapInteractions.browser.html` 21 verificações de identidade do Canvas, câmera, callbacks, cliques, arraste, inspeção, recriação e preservação do estado autoritativo. A fixture usa React e Canvas reais e simula a captura do ponteiro. O gesto nativo foi verificado separadamente na aplicação. Naquele roteiro, o console registrou um `404` de `favicon.ico`. O favicon SVG entrou na P1.2-07.

Capturas reais e relatórios foram mantidos fora do repositório, na pasta temporária `simulador-p1.2-05`: `seed-0-politico.png`, `seed-0-terrenos.png`, `seed-0-provincias.png`, `seed-32-provincias.png`, `seed-64-sem-provincia.png`, `seed-64-janela-menor.png`, `console-sem-erros.png`, `browser-checks.txt` e `seed-4-materiais-zero.txt`. São evidências da sessão, sem garantia de retenção após limpeza do diretório temporário.

P1.2-06 passou em `npm run check`, `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`, com 304 testes e os dez hashes geográficos preservados. No Firefox com StrictMode, a seed `0` permitiu cancelar e confirmar Arraélia pelo teclado, inspecionar Celseena pelo mapa e outro país pela lista, alternar modos e voltar ao menu sem mudar a nação escolhida. Uma nova partida começou sem escolha. As 21 verificações anteriores de mapa e as 16 novas de escolha passaram na fixture de navegador, incluindo duplicidade, revisão única, preservação do PRNG e da câmera, rejeição, falha após execução e descarte com operação pendente. O proprietário aprovou a tarefa.

P1.2-07 passou nas mesmas verificações com 317 testes, incluindo os 304 anteriores e os dez hashes geográficos. No Firefox, houve 46 verificações da fixture (21 de mapa, 16 de escolha e nove de resize e ciclo de vida) e um roteiro na aplicação real com seeds `0`, `32`, `64` e `4`, cinco resoluções e quatro DPRs. O favicon local retornou HTTP 200 e o roteiro terminou sem erros de execução no console. A consolidação repetiu as 46 verificações com sucesso no Firefox 161.0.1 headless. Os resultados de desempenho e os 20 ciclos instrumentados de criação e descarte estão em [ARCHITECTURE.md](ARCHITECTURE.md#131-medição-do-mapa-em-p12-07).

### Aceitação do marco

| Critério | Resultado técnico | Evidência |
| --- | --- | --- |
| Criação do mundo pela interface | Atendido | Fluxo com seed manual ou aleatória validado na P1.2-03 e criação das quatro seeds do roteiro final. |
| Navegação e exploração | Atendido | Zoom por botão e roda, arraste, setas no Canvas e retorno ao enquadramento. |
| Alternância de camadas | Atendido | Modos político, terrenos e províncias com câmera e inspeção preservadas. |
| Inspeção nacional | Atendido | Mapa e lista por teclado, ilha de Servaora e potencial de materiais zero em Velleana. |
| Escolha autoritativa | Atendido | Cancelamento, confirmação única de Arraélia, revisão 0 → 1 e inspeção posterior de Celseena. |
| Painel correspondente ao snapshot | Atendido | Identidade, terreno, província e potenciais derivados da geografia da sessão. |
| Hit test | Atendido | Terra, mar e exterior; hit após zoom, pan, resize e quatro DPRs. |
| Preservação da câmera | Atendido | Resize real de 1440 × 900 para 1024 × 768 com o mesmo centro observado e 156% de zoom. Limites de pan têm prioridade quando necessário. |
| Encerramento e recriação | Atendido | Vinte ciclos com saldo zero de recursos instrumentados ao fim de cada partida. A fixture também exercitou descarte com comando pendente. |
| Isolamento do estado interno | Atendido | Câmera, resize e inspeção mantiveram snapshot, revisão e PRNG. Uma nova partida começou sem país escolhido. |

### Débitos de validação

- Ampliar a auditoria de acessibilidade com tecnologias assistivas e configurações de contraste.
- Testar a versão consolidada em outros navegadores e verificar a mudança de DPR entre monitores físicos.
- Medir heap e apresentação real de frames quando uma investigação de memória ou fluidez exigir esses dados.

São verificações complementares e o proprietário aprovou o encerramento do marco.

**Aprendizado React:** props, callbacks, `useState`, renderização condicional, `map()` e keys; `useRef` e `useEffect` para Canvas e limpeza; `useSyncExternalStore` para estado externo. Comparar formulário em edição (estado local) com comando aceito pelo motor (estado de domínio).

## 6. P1.3 — Tempo e persistência

**Estado final.** As seis tarefas da P1.3 e os sete critérios de aceitação foram aprovados pelo proprietário. A P1.3 encerra a fundação P1.

**Objetivo:** fechar a fundação técnica com calendário, controle de tempo e salvamento real.

| ID | Tarefa | Depende de | Evidência de conclusão |
| --- | --- | --- | --- |
| P1.3-01 | Definir calendário lógico, data inicial e avanço em dias com `advance-days` | P1.2 | Concluída e aprovada pelo proprietário. Viradas de mês e ano, avanços em lote e exportação em fila verificados |
| P1.3-02 | Criar relógio da aplicação, pausa, velocidades e `TimeControls` | 01 | Concluída e aprovada pelo proprietário. Avanço independente de FPS, lotes limitados, pausa e visibilidade verificadas |
| P1.3-03 | Implementar exportação/restauração de estado e envelope versionado | 01 | Concluída e aprovada pelo proprietário. Round-trip em memória preserva estado, RNG e independência de referências |
| P1.3-04 | Criar repositório IndexedDB com list/get/put/delete | 03 | Concluída e aprovada pelo proprietário. Confirmação após a transação, rollback e persistência após reinício verificados |
| P1.3-05 | Criar tela de slots, save manual, carregamento e mensagens de erro | 04, 02 | Concluída e aprovada pelo proprietário. Criação, recarga, sobrescrita, exclusão e restauração após reinício verificados |
| P1.3-06 | Testar save corrompido/incompatível, falhas de armazenamento e troca de sessão | 05 | Concluída e aprovada pelo proprietário. Continuidade de dez anos em quatro seeds, rollback nativo, reinício do Firefox e 20 ciclos de criação e descarte verificados |

P1.3-01 passou em `npm run check` com 389 testes, incluindo os 317 anteriores e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. As 46 verificações de mapa, escolha e redimensionamento passaram no Firefox 161.0.1 headless. O ensaio headless da seed `0` avançou 36.524 dias em 1.179 lotes, de 01/01/2030 a 01/01/2130, com revisão final 1.180 e preservação do RNG e da geografia.

P1.3-02 passou em `npm run check` com 413 testes, incluindo os 389 anteriores e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. No Firefox 161.0.1, passaram as 46 verificações da P1.2 e o roteiro da partida com StrictMode, teclado, virada de mês, troca real de aba, exploração e recriação. A amostra de 10× avançou 30 dias em 30 comandos com até um timer e uma operação temporal em andamento. A medição e as evidências do mapa estão em [ARCHITECTURE.md](ARCHITECTURE.md#132-medição-do-relógio-em-p13-02).

P1.3-03 passou em `npm run check` com 497 testes, incluindo os 413 anteriores, os testes do relógio e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0`, `git diff --check` e as 46 verificações no Firefox 161.0.1 headless. Nas seeds `0`, `32` e `64`, exportar e restaurar em 01/01/2035 preservou o estado final de 01/01/2040. A seed `4` manteve os avisos geográficos válidos. O formato 1 e o schema 2 funcionam em memória. Os dados de tamanho e latência estão em [ARCHITECTURE.md](ARCHITECTURE.md#133-medição-da-exportação-e-restauração-em-p13-03).

P1.3-04 passou em `npm run check` com 510 testes, incluindo os 497 anteriores, os 23 testes do relógio e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. No Firefox 161.0.1 headless, passaram as 46 verificações da P1.2, as 25 verificações nativas do IndexedDB e as verificações após recarga e após abrir um novo processo com o mesmo perfil e a mesma origem. Um abort real após o sucesso do pedido preservou o save anterior. As quatro seeds de referência restauraram data, revisão, RNG e geografia e permaneceram equivalentes após mais 45 dias. A persistência está disponível pela API do navegador. [Medições do IndexedDB](ARCHITECTURE.md#134-medição-do-indexeddb-em-p13-04)

P1.3-05 passou em `npm run check` com 526 testes, incluindo os 510 anteriores, os 23 testes do relógio e os dez hashes geográficos originais. Também passaram `npm run typecheck:engine`, `npm ls --depth=0` e `git diff --check`. No Firefox com StrictMode, passaram as 46 verificações da P1.2 e as 25 nativas de IndexedDB. Pela interface, Arraélia foi restaurada nos dias 5 e 9 após recarga. O dia 9 e a partida da seed `4` sem nação persistiram após reiniciar o Firefox na mesma origem e no mesmo perfil. Uma colisão de ID e um abort em sobrescrita preservaram o save anterior. Foram verificadas confirmação de saída, exclusão seletiva, teclado, foco, cinco resoluções na lista e console sem erros. [Verificações da interface de slots](ARCHITECTURE.md#14-testes-e-critérios-de-conclusão)

P1.3-06 passou em `npm run check` com 529 testes. Também passaram `npm run typecheck:engine`, `npm ls --depth=0`, `git diff --check` e os 173 casos direcionados de calendário, relógio, restauração e geografia. Uma confirmação obsoleta de sobrescrita podia substituir um save mais recente, com impacto de perda no slot afetado. A reprodução com repositório controlado mostrou que só a data de criação era comparada. A correção valida os metadados exibidos novamente na transação, com verificação nativa de que o registro mais novo é preservado. [Auditoria da fundação](ARCHITECTURE.md#141-auditoria-da-fundação-na-p13-06)

Na consolidação, passaram novamente os 529 testes, os dez hashes originais e as 46 verificações de mapa e 25 de IndexedDB no Firefox. A execução direcionada ampliada passou com 260 testes. Foram repetidos os roteiros de relógio, slots e reinício, a auditoria de dez anos nas quatro seeds e os 20 ciclos de criação e descarte. No WebKitGTK, passaram as 25 verificações de IndexedDB e o roteiro complementar de salvar, recarregar e excluir. [Verificações de encerramento](ARCHITECTURE.md#142-verificações-de-encerramento)

A partida inicia pausada em 1× e oferece 1×, 2×, 5× e 10×. O tempo offline fica fora da simulação. As futuras campanhas do jogador congelam o mundo por inteiro.

Fixar a origem local de desenvolvimento para manter o acesso aos dados do IndexedDB ao retomar a partida. Autosave, sincronização entre abas, backup na nuvem e exportação JSON ficam para avaliação posterior.

### Aceitação P1 (fundação explorável)

| Critério | Resultado aprovado | Evidência e alcance |
| --- | --- | --- |
| Gerar mundo, escolher país, avançar e pausar | Atendido | Roteiro com Arraélia na seed `0`, incluindo 10×, mapa e troca real de aba |
| Save sobrevive ao fechamento e à reabertura na mesma origem | Atendido | Encerramento normal e novo processo do Firefox com o mesmo perfil isolado e origem |
| Estado e RNG são preservados após restauração | Atendido | Comparação integral após recarga e reinício. Relógio volta pausado em 1× e câmera volta enquadrada |
| Sequência restaurada equivale à partida contínua | Atendido | Seeds `0`, `32`, `64` e `4` com três restaurações cada. Igualdade no dia 3.652, revisão 121, dentro das regras atuais |
| Erros de armazenamento preservam sessão e save anterior | Atendido | Rollback nativo após sucesso individual, colisão, escrita inválida, exclusão seletiva e sobrescrita obsoleta. Cota e outras falhas de ambiente exercitadas de forma controlada |
| Build, testes, lint e typecheck | Atendido | 529 testes, dez hashes originais, build, lint e typecheck isolado do motor. Navegadores verificados separadamente |
| Roteiro de mapa, relógio e save registrado | Atendido | Roteiro reproduzível e fixtures no [README](README.md#salvar-e-carregar-partidas) |

### Débitos remanescentes

- **Melhorias futuras.** Avaliar CI automatizada em entrega própria. Considerar uma versão explícita de registro caso haja suporte a edição concorrente ou múltiplas abas.
- **Validação complementar.** Ampliar auditoria assistiva e de contraste, cobertura em outros navegadores, troca de DPR entre monitores físicos, medição de heap e apresentação real de frames.
- **Funcionalidades adiadas.** Migrações de saves, sincronização entre abas, importação e exportação de arquivos, autosave e backup externo.
- **Limite operacional.** Saves pertencem à origem e ao perfil do navegador. A proteção contra sobrescrita obsoleta usa `name`, `createdAt` e `updatedAt`. Mudanças que preservem os três podem passar despercebidas.

Esses débitos não bloqueiam o encerramento da fundação P1 no escopo aprovado.

**Aprendizado React:** sincronização de efeitos, cleanup, carregamento assíncrono, tratamento de erros, formulários e composição de telas. Explicar por que o timer fica na aplicação e não no render.

## 7. P2 — Mundo vivo

**Estado final.** O proprietário concluiu a revisão e aprovou o encerramento da P2. As oito tarefas estão concluídas. A configuração aprovada usa orçamento inicial de 22% do PIB, faixa de juros da IA de 4,5–5,5% e coeficiente de estímulo de 1,44. Os parâmetros formam a referência para os próximos ensaios.

**Objetivo:** simular países por meses e anos sem intervenção humana, antes de introduzir a disputa eleitoral.

| ID | Tarefa | Depende de |
| --- | --- | --- |
| P2-01 | Definir unidades e configuração inicial de PIB, população, tesouro, tributos e recursos | P1 |
| P2-02 | Projetar produção, demanda, consumo, déficit e descarte de alimentos e potencial de materiais, sem reservas | 01 |
| P2-03 | Implementar fechamento mensal, arrecadação, gastos, saldo, tesouro e dívida básica conforme necessidade do protótipo | 01, 02 |
| P2-04 | Implementar crescimento, inflação, desemprego e população; saúde/educação/qualidade de vida em versão mínima | 03 |
| P2-05 | Catálogo inicial de ações econômicas e validação compartilhada de orçamento e autoridade | 03, 04 |
| P2-06 | Criar líderes NPCs com perfis básicos e Utility AI inicial, incluindo ação de manter políticas | 05 |
| P2-07 | Implementar logs de decisões, políticas vigentes, cooldowns e painel nacional React | 04–06 |
| P2-08 | Testar simulação longa, parâmetros e desempenho; avaliar necessidade de Worker | 07 |

Antes de implementar fórmulas, registrar parâmetros experimentais em `BALANCING.md`, com unidade, faixa válida, frequência, efeitos e teste. Separar estado persistido de indicadores derivados (PIB per capita, dívida/PIB, saldo). Fixar ordem mensal conforme arquitetura, evitando vantagens pela ordem de processamento. Mudanças automáticas valem para o ciclo seguinte salvo efeito imediato explicitamente definido. Não simular mercado global, moedas, câmbio, empresas ou indivíduos.

P2-01 implementou o estado nacional inicial, a configuração efetiva, os seletores e a persistência no schema 3. Passaram 570 testes, os dez hashes geográficos originais, 46 verificações de mapa e 25 de IndexedDB no Firefox. Nos 300 mundos iniciais, todos os países atingiram o piso alimentar de 85%. A meta exploratória de seis países a pelo menos 95% ocorreu em 26 mundos. A comparação fiscal recomendou 22% para reduzir a pressão de caixa inicial. A P2-02 adota 22% como padrão experimental, com referência de financiamento e perfil alternativo em 24%. [Resultados de balanceamento](BALANCING.md#171-p2-01--300-mundos-e-seus-dois-perfis-orçamentários) · [Verificações e persistência](ARCHITECTURE.md#143-verificações-da-p2-01)

P2-02 passou em 595 testes e preservou os dez hashes geográficos. Os 300 mundos inéditos, nos dois perfis demográficos, conservaram as quantidades físicas e cumpriram os pisos obrigatórios. A faixa de 0,25–0,50 milhão por hexágono passou a ser o padrão experimental após atingir a meta alimentar em 218/300 mundos. O Firefox passou nas 46 verificações de mapa, nas 25 nativas de IndexedDB e na restauração de envelopes P2-01 e P2-02. [Comparação demográfica](BALANCING.md#172-p2-02--densidade-e-recursos-em-300-mundos-inéditos) · [Verificações de compatibilidade](ARCHITECTURE.md#144-verificações-da-p2-02)

P2-03 implementou o fechamento físico e fiscal, publicação atômica por lote e persistência do último período no schema 4. Passaram 630 testes, incluindo os 595 anteriores e os dez hashes geográficos, além de 46 verificações de mapa e 25 nativas de IndexedDB no Firefox. Os ensaios de 1, 5 e 10 anos compararam 22% e 24% com o mesmo estado de abertura em quatro seeds. O cenário sintético confirmou pagamento parcial de juros, corte operacional e recuperação fiscal após ajuste controlado. [Resultados fiscais](BALANCING.md#173-p2-03--fechamento-fiscal-por-1-5-e-10-anos) · [Validação](ARCHITECTURE.md#145-verificações-da-p2-03)

P2-04 passou com 642 testes e os dez hashes geográficos. Foram executadas as 46 verificações de mapa e as 25 nativas de IndexedDB no Firefox, incluindo a restauração de indicadores evoluídos. Os perfis de 22% e 24% foram comparados nas quatro seeds de referência por 1, 5, 10, 50 e 100 anos e no smoke de 20 seeds por dez anos. O padrão de 22% mostrou menor exposição a crises fiscais persistentes. A cobertura alimentar de longo prazo e o efeito de decisões fiscais ainda estão em avaliação. [Ensaios de evolução](BALANCING.md#174-p2-04--evolução-no-motor-typescript-real) · [Verificações](ARCHITECTURE.md#146-verificações-da-p2-04)

P2-05 implementou quatro ações econômicas, autoridade provisória da nação escolhida, cooldown por fechamentos e persistência no schema 6. Passaram 686 testes, os dez hashes geográficos, 46 verificações de mapa e 25 nativas de IndexedDB. Os ensaios pareados testaram cinco estratégias em quatro seeds por dez anos e encontraram uma trajetória de recuperação com ajuste fiscal, juros e estímulo. A resposta demográfica à escassez permanece 1,8, com 2,2 registrado como hipótese para a P2-08. [Estratégias e recuperação](BALANCING.md#175-p2-05--decisões-econômicas-por-dez-anos) · [Verificações](ARCHITECTURE.md#147-verificações-da-p2-05)

A P2-06 acrescentou governantes estrangeiros e decisões econômicas mensais com Utility AI. Passaram 699 testes, dez hashes geográficos, 46 verificações de mapa e 25 nativas de IndexedDB. Os ensaios compararam quatro seeds em 10 e 50 anos e 20 seeds adicionais em dez anos. O cenário fiscal mostrou recuperação autônoma. A frequência de reversões e a estratégia de juros menores com estímulo permanente seguem como questões de balanceamento para P2-08. [Ensaios e exemplos](BALANCING.md#176-p2-06--mundos-estáticos-e-autônomos) · [Verificações](ARCHITECTURE.md#148-verificações-da-p2-06)

A P2-07 acrescentou o painel nacional com quatro áreas, ações econômicas pela sessão e histórico de até 60 decisões por país no schema 8. Passaram 709 testes, dez hashes geográficos, 46 verificações de mapa e 25 verificações nativas de IndexedDB. O roteiro com Arraélia confirmou a receita do fechamento, decisões autônomas, cooldowns e continuidade após recarga e reinício. [Painel e histórico](ARCHITECTURE.md#63-painel-nacional-e-decisões-na-p2-07) · [Verificações](ARCHITECTURE.md#149-verificações-da-p2-07)

A P2-08 auditou os fechamentos em partidas de 10, 50 e 100 anos e consolidou os parâmetros do balanceamento 5. A calibração final comparou 1.344 partidas, com 6.604.800 transições país-mês verificadas. [Calibração integrada](BALANCING.md#179-p2-08--calibração-integrada)

### Aceitação P2

| Critério | Classificação | Evidência ou pendência |
| --- | --- | --- |
| Oito países por dez anos, com investigação de 50 e 100 anos | Aprovado com evidência | 1.120 partidas pareadas na matriz da calibração, 224 na reserva e nas seeds independentes. O ensaio anterior também verificou 32 partidas a 35% e 55% de água. |
| Domínios, contabilidade fiscal e conservação física | Aprovado com evidência | 5.529.600 transições país-mês na matriz pareada e 1.075.200 nas coortes adicionais, sem falhas detectadas. As emissões respeitaram o PIB de abertura. |
| Autoridade, regras comuns e rejeição sem alteração de estado ou RNG | Aprovado com evidência | Nenhuma ação autônoma inválida aplicada. 719 testes cobrem também atomicidade, identificação de adulteração do histórico, cooldown e restauração. O Firefox confirmou bloqueio de comandos estrangeiros e descarte da resposta tardia. |
| Diversidade de perfis e decisão explicável pelo histórico | Aprovado com evidência | As dez escolhas autônomas foram observadas na matriz de cinquenta anos. Teste de ideologias com o mesmo sorteio e histórico estrangeiro consultado no Firefox. |
| Painel acompanha a evolução da partida | Aprovado no escopo da P2 | O roteiro em Firefox verificou quatro resoluções, ações, histórico e restauração. O proprietário aprovou o marco após a revisão final. |
| Desempenho e necessidade de Worker | Aprovado com evidência | Fechamento de oito governantes com P95 de 0,50 ms no ensaio Node. O trecho a 10× teve zero redesenhos adicionais do Canvas em desenvolvimento e produção. Worker adiado. |
| Recuperação de crises macroeconômicas e ausência de crescimento matemático descontrolado | Aprovado com evidência | Recuperação de financiamento, emprego, inflação e crescimento nas fixtures de 50 anos. Comandos autorizados e rota de ajuste fiscal preservados. Nenhum país da matriz excedeu dez vezes o PIB per capita inicial em 50 anos. |
| Sustentabilidade e equilíbrio entre políticas | Limitações em acompanhamento | A calibração foi aprovada para a P2. Permanecem dívida mais alta em perfis autônomos, cortes no perfil estático de 24% e vantagem de renda com juros baixos e estímulo. |
| Saves compatíveis e tratamento de versões anteriores | Aprovado no escopo da P2 | Continuidade após restauração e 25 verificações nativas de IndexedDB. Saves incompatíveis são identificados e preservados. Migrações automáticas ficam fora da P2. |
| Correção direta de escassez física persistente | Limitação deliberadamente adiada | A sensibilidade demográfica modera a demanda. Comércio e investimento produtivo pertencem à M2. |

[Metodologia e resultados](BALANCING.md#179-p2-08--calibração-integrada) · [Verificação final](ARCHITECTURE.md#1411-verificações-da-calibração-final-da-p2-08)

**Aprendizado:** funções puras, testes de integração headless, estado derivado, formulários controlados e comunicação de comandos com o motor. React não calcula as regras econômicas.

## 8. P3 — Primeiro ciclo político jogável

**Objetivo:** disputar eleições, administrar o país ou permanecer na oposição e chegar à eleição seguinte. Este é o primeiro ponto de validação da diversão.

| ID | Tarefa | Depende de |
| --- | --- | --- |
| P3-01 | Gerar partidos, líderes e apoio inicial; vincular jogador permanentemente ao partido | P2 |
| P3-02 | Implementar agenda de mandato e fases World/Campaign/Debate/Result | 01 |
| P3-03 | Criar estado eleitoral isolado com fundo, energia, preparação e três ações semanais | 02 |
| P3-04 | Implementar discursos, estudo, arrecadação, descanso e publicidade proposta; retornos decrescentes | 03 |
| P3-05 | Implementar debates predefinidos nas semanas 4 e 8; três rodadas iniciais e alternativa de baixa energia | 04 |
| P3-06 | Gerar pesquisas armazenadas semanalmente; apuração normalizada e desempate determinístico | 03–05 |
| P3-07 | Implementar ações eleitorais NPC e resolução automática de eleições estrangeiras | 04–06 |
| P3-08 | Criar `ElectionScreen` e componentes de recursos, pesquisas, ações, debates e resultado | 03–07 |
| P3-09 | Aplicar resultado uma única vez, autoridade básica de governo e avanço em oposição até nova eleição | 06–08 |
| P3-10 | Persistir campanha em qualquer fase e testar ciclo completo, vitória e derrota | 09 |

Usar inicialmente eleição presidencial de turno único e pluralidade conforme proposta do GDD; mandatos de referência de quatro anos, sujeito à configuração acordada. Parlamento, coalizões e regimes adicionais entram em M1. Promessas mensuráveis e penalidades entram em M1, não criar uma promessa sem mecanismo real de avaliação. No protótipo, podem existir ações de campanha sem compromissos persistentes. O histórico de governo pode iniciar com uma avaliação mínima de desempenho para a segunda eleição, sem relatório ideológico completo.

### Aceitação P3

- [ ] Campanha dura exatamente oito semanas; máximo de três ações ordinárias por semana, sem acumular.
- [ ] Debates após semanas 4 e 8 não consomem a cota ordinária; dinheiro e energia nunca negativos; sempre há opção válida de resposta ou avanço.
- [ ] Data mundial, produção, economia, rotas futuras e NPCs não participantes ficam congelados até confirmar o resultado; teste compara estado antes/depois dos passos eleitorais.
- [ ] Pesquisas não mudam ao reabrir o painel; votos somam 100% na precisão escolhida; resultado aplicado exatamente uma vez.
- [ ] NPCs seguem limites equivalentes; derrotas preservam liderança partidária e permitem avançar até nova disputa.
- [ ] Campanha pode ser salva no meio de um debate e retomada sem novos sorteios ou ações duplicadas.
- [ ] Jogador consegue vencer, governar por um mandato, observar consequências e disputar a próxima eleição; consegue também perder e continuar.
- [ ] Fazer partidas manuais antes de iniciar M1; registrar ritmo, clareza, ações dominantes e pontos de tédio. Se o ciclo não for divertido, corrigir antes de ampliar.

## 9. M1 — Profundidade política

**Objetivo:** fazer o poder depender de instituições, apoio político e delegação, sem simular indivíduos desnecessários.

- [ ] M1-01 — Consolidar cinco eixos ideológicos dos NPCs, competências, relações e coesão partidária conforme GDD; sem atributos fixos do jogador. Dep.: P3.
- [ ] M1-02 — Parlamento agregado de referência com 100 cadeiras; conversão de votos em cadeiras preserva total. Dep.: 01.
- [ ] M1-03 — Votações ordinárias e constitucionais (51 e 67 votos, parâmetros propostos), autoridade e registro de propostas. Dep.: 02.
- [ ] M1-04 — Motor institucional compartilhado e três modelos: presidencialista, parlamentarista, poder concentrado; especificar formação/queda de governo e competição eleitoral antes de habilitar. Dep.: 03.
- [ ] M1-05 — Coalizões e negociação de cargos/apoio; ministros de seis departamentos e permissões por cargo. Dep.: 03–04.
- [ ] M1-06 — Delegação direta/supervisionada/autônoma; competência e influência ministerial, sem penalizar toda delegação automaticamente. Dep.: 05.
- [ ] M1-07 — Oposição ativa, pronunciamentos, propostas legislativas e articulação; liderança formal permanente. Dep.: 03–06.
- [ ] M1-08 — Promessas mensuráveis, responsável, prazo, avaliação ao fim de mandato e debuff apenas na próxima disputa. Definir mandatos interrompidos antes de habilitar. Dep.: P3, 04–05.
- [ ] M1-09 — Completar indicadores e políticas nacionais previstos no GDD, incluindo dívida/juros e desenvolvimento social, quando ainda incompletos. Dep.: P2, 05.
- [ ] M1-10 — Painéis de parlamento, gabinete, oposição e promessas; testes de autoridade, cadeiras, transições e saves. Dep.: 01–09.

**Gate:** três regimes realmente alteram a experiência; nenhum cargo excede permissões; coalizões podem falhar sem corromper o estado; derrota não encerra jogo; delegação traz benefício administrativo e possíveis custos políticos; compromissos não punem candidato sem autoridade para cumpri-los nem aplicam debuff indefinidamente. Testar troca de governo e de ministro, votos rejeitados, mandato interrompido e restauração de save.

## 10. M2 — Desenvolvimento nacional e comércio

**Objetivo:** permitir estratégias econômicas, sociais e tecnológicas diferentes, sem construir um mercado realista.

- [ ] M2-01 — Reservas nacionais agregadas e contabilidade de entradas, saídas e consumo não atendido. Dep.: M1/P2.
- [ ] M2-02 — Índice de infraestrutura 0–100, manutenção, expansão e consumo de materiais; capacidade limitada de rotas. Dep.: 01.
- [ ] M2-03 — Rotas temporizadas de dinheiro, alimentos ou materiais; destino, duração, retorno, benefício bilateral e renovação automática. Dep.: 01–02.
- [ ] M2-04 — Validar capacidade de fornecimento, contrapartida econômica e entrega única; definir competição por estoques e interrupção/renovação sem saldo negativo. Dep.: 03.
- [ ] M2-05 — Tecnologia produtiva, civil e militar com orçamento e retornos decrescentes. Dep.: 02.
- [ ] M2-06 — Defesa abstrata e influência nacional; investimento e tecnologia, sem unidades, guerras ou ações diplomáticas formais. Dep.: 05.
- [ ] M2-07 — NPCs escolhem rotas e investimentos com as mesmas restrições; painéis de comércio, infraestrutura e pesquisa. Dep.: 03–06.
- [ ] M2-08 — Testar fechamento mensal, entregas concorrentes, reservas, saves no meio de uma rota e integração com aprovação/população. Dep.: 07.

**Gate:** rotas não criam alimentos/materiais do nada; conclusão paga apenas uma vez; renovação é revalidada; recursos recebidos podem ser consumidos nos meses seguintes; capacidade de rota é limitada; investimento sem manutenção pode deteriorar infraestrutura; pesquisa não cresce infinitamente. Comércio gera benefícios a ambos os países, mas não exige tratados formais, sanções ou fronteiras dinâmicas. Nenhum sistema naval/logístico individual.

## 11. M3 — Consolidação do MVP

**Objetivo:** transformar as funcionalidades integradas em uma experiência estável e compreensível.

- [ ] M3-01 — Eventos emergentes, programados e aleatórios com condições, duração e cooldown; catálogo inicial pequeno (15–20 tipos como referência, não obrigação). Dep.: M2.
- [ ] M3-02 — Respostas a eventos reaproveitam catálogo de ações; notificações, níveis de importância e pausas críticas. Dep.: 01.
- [ ] M3-03 — Central de notícias e histórico nacional/mundial por templates; nenhum serviço generativo. Dep.: 01.
- [ ] M3-04 — Relatório de mandato: resultados, histórico e síntese ideológica ponderada das ações próprias efetivamente implementadas. Dep.: M1, 03.
- [ ] M3-05 — Refinar Utility AI: objetivos estratégicos, decisões ministeriais, eleições e comércio; logs e prevenção de estratégias absurdas. Dep.: M1–M2.
- [ ] M3-06 — Revisar UX, mensagens de erro, acessibilidade mínima, clareza de indicadores e navegação; remover telas/controles sem função. Dep.: 02–05.
- [ ] M3-07 — Rodar regressão em múltiplas seeds por 10/50/100 anos; avaliar desempenho real, tamanho de save, migrações compatíveis e recuperação após falhas. Dep.: 01–06.
- [ ] M3-08 — Jogar partidas manuais completas, documentar problemas, refinar coeficientes e congelar versão de regras para a primeira release local. Dep.: 07.

**Gate final:** cumprir os critérios do GDD §16, não apenas contar funcionalidades. Campanha, mandato, oposição, ministérios, comércio e eventos devem se integrar sem bloquear partida. Relatório não classifica ideologia pessoal do usuário nem toma ausência de ação como neutralidade; atos ministeriais autônomos não são automaticamente atribuídos ao jogador. Testes de longa duração não substituem partidas manuais. Nenhum recurso futuro é obrigatório para declarar o MVP.

## 12. Critérios transversais de qualidade

### Verificações a cada tarefa

1. Conferir documentos e marco ativo; listar dependências e dúvidas de regra antes de editar.
2. Implementar a menor mudança testável, incluindo casos de falha pertinentes.
3. Rodar testes do módulo e, antes de concluir a tarefa, typecheck, lint, suíte de testes e build; scripts serão configurados em P1.0.
4. Exercitar no navegador as mudanças visuais ou de persistência; registrar procedimento e resultado, sem apresentar mock como teste real.
5. Revisar diff, atualizar documentação se necessário e registrar limitações. Commit pequeno após revisão humana.

### Invariantes que não podem regredir

| Invariante | A partir de |
| --- | --- |
| Seed/configuração/versão determinam geração | P1.1 |
| Motor não importa React, DOM, Canvas, IndexedDB ou timers | P1.0 |
| Uma sessão, um estado autoritativo, comandos validados | P1.2 |
| Pausa e saves não repetem ticks nem avançam RNG | P1.3 |
| Indicadores válidos e contabilidade sem valores inválidos | P2 |
| Campanha congela mundo; apuração e efeitos aplicados uma vez | P3 |
| Liderança permanente e autoridade por cargo | P3/M1 |
| Cadeiras e recursos preservados conforme regras | M1/M2 |
| Fronteiras fixas; sem guerra ou diplomacia avançada | Todos |

Antes do bootstrap, verificar versões realmente instaladas. Após instalação e criação do lockfile, priorizar reprodução via `npm ci`; atualizar dependências deliberadamente. Não exigir internet para jogar ou testar após instalação. Nenhuma medição de desempenho é declarada neste roadmap.

## 13. Fluxo de trabalho com Codex e aprendizado

O Codex será um implementador colaborativo, não o responsável por alterar o design. Para cada tarefa, fornecer o ID e pedir leitura de `GDD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `BALANCING.md` quando relevante e `AGENTS.md` quando criado. Evitar prompts como “implemente o jogo inteiro”. Não delegar a aprovação do próprio trabalho ao agente.

Modelo de pedido:

```text
Execute somente a tarefa P1.0-01 do ROADMAP.md.
Leia os documentos do projeto e inspecione o repositório antes de alterar arquivos.
Não sobrescreva documentação, não implemente funcionalidades de outros marcos.
Informe o que verificou, problemas encontrados e próximos passos estritamente ligados à tarefa.
Se houver alterações, mostre arquivos modificados, verificações realizadas e resultados reais.
Explique os conceitos de React/TypeScript relevantes para alguém familiarizado com Angular e Java.
Não marque a tarefa concluída se algum critério de aceitação estiver pendente.
```

A cada mudança de UI, o proprietário deve ser capaz de explicar o componente, suas props, seu estado local e o caminho de um comando até o motor. A cada mudança de simulação, deve conseguir descrever as entradas, efeitos e testes. Não é necessário dominar React antes de começar. Aprender os conceitos quando forem utilizados:

| Marco | Conceitos de React e desenvolvimento |
| --- | --- |
| P1.0 | TSX, componentes funcionais, imports, Vite, CSS Modules |
| P1.2 | Props, callbacks, estado local, listas/keys, condicionais, refs e efeitos, store externa |
| P1.3 | Ciclo de vida, cleanup, operações assíncronas e erros |
| P2 | Formulários controlados, dados derivados, separação UI/motor |
| P3 | Composição de telas, máquina de estados e componentes de campanha |
| M1–M3 | Custom hooks quando houver repetição real; testes de integração e otimização orientada por medição |

## 14. Backlog e decisões ainda abertas

A lista completa será detalhada no `BACKLOG.md`. Nenhum item abaixo deve ser iniciado enquanto o núcleo não for validado: diplomacia formal, alianças econômicas/científicas/militares, sanções e exigências; transferência de territórios, guerras, unidades e ocupação; mapas adicionais; regimes extras; simulação regional; moedas/câmbio; memória e evolução ideológica detalhada; espionagem, corrupção e revoluções. A estrutura pode preservar IDs e contratos extensíveis, mas não implementar funcionalidades latentes.

| Decisão aberta | Resolver antes de |
| --- | --- |
| Versões Node/dependências e scripts reais | P1.0 |
| Convenção geométrica, PRNG, proporção de água e limites de províncias | P1.1 |
| Unidades, parâmetros, limites de dívida e fórmulas econômicas | P2 |
| Custos e pesos eleitorais, regras de apuração e empate | P3 |
| Configuração de regimes, coalizões, delegação e promessas | M1 |
| Duração de rotas, compensações e consumo de reservas | M2 |
| Critérios do relatório ideológico, frequência e gravidade de eventos | M3 |
| Worker | Depois de medir desempenho; não obrigatório no bootstrap |

As metas de 100 seeds, etapas finas, gates, sequência de aprendizado e sugestão de commit/revisão são decisões propostas neste documento. Valores de jogo continuam experimentais. Se GDD e arquitetura divergirem, não escolher uma regra silenciosamente: registrar conflito e resolvê-lo antes da tarefa afetada.

## 15. Próxima ação

- [x] Confirmar que `GDD.md`, `ARCHITECTURE.md` e este `ROADMAP.md` estão na raiz do repositório.
- [x] Preparar `AGENTS.md` com regras de execução e revisão; iniciar `BALANCING.md` e `BACKLOG.md` como referências enxutas antes de suas respectivas tarefas.
- [x] Começar por **P1.0-01**, inspecionando o ambiente e repositório. Não inicializar Vite por cima de arquivos existentes sem revisar o diretório.
- [x] Encerrar a fundação P1 após a aprovação das seis tarefas da P1.3 e dos sete critérios de aceitação.

- [x] Encerrar a P2 após a revisão final e a aprovação do proprietário.

A P3 é a próxima etapa e ainda não foi iniciada. A revisão independente do marco publicado vem antes de iniciar a próxima tarefa.

Atualizar este documento conforme cada entrega for verificada. O marco ativo deve representar o trabalho real, e não uma estimativa automática de progresso.
