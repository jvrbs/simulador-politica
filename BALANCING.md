# Balanceamento e regras matemáticas — Simulador de Nações

**Versão:** 0.1.0 experimental | **Data:** 2026-12-08  
**Documentos de referência:** `GDD.md` v0.1.0, `ARCHITECTURE.md` v0.1.0, `ROADMAP.md` v0.1.0.  
**Status:** especificação inicial para implementação e experimentação; não é um modelo macroeconômico validado nem um conjunto de números definitivamente balanceados.

## 1. Finalidade e contrato de escopo

O objetivo é produzir decisões políticas interessantes, crises recuperáveis, países distintos e eleições disputadas com um motor determinístico em TypeScript. A fidelidade à economia real é secundária. Os coeficientes neste documento são **hipóteses próprias de design**, não dados extraídos de jogos comerciais ou estimativas empíricas.

O GDD determina o que existe; a arquitetura determina onde e como executar; o roadmap determina quando implementar; este documento define a primeira calibração e como validá-la. Em conflito, não ampliar escopo silenciosamente: registrar a divergência e revisar os documentos. A configuração inicial não precisa ser ajustável pelo usuário na interface.

| Marco | Regras habilitadas |
|---|---|
| P1 | Geração, limites territoriais, seed, relógio; sem economia ativa |
| P2 | Produção/consumo mensal, finanças, economia/população, IA básica; sem estoque comercial ou investimento ativo em tecnologia/infraestrutura |
| P3 | Campanha e eleição presidencial, governo/oposição básicos; sem promessas persistentes |
| M1 | Partidos, parlamento, regimes, gabinete, delegação, promessas e políticas adicionais |
| M2 | Reservas, rotas bilaterais, infraestrutura, tecnologia, defesa abstrata |
| M3 | Eventos completos, histórico, relatório de mandato e refinamento |

**Regras não negociáveis:** fronteiras fixas; nada de guerras, diplomacia formal (inclusive tratados comerciais, sanções, alianças), câmbio, cidadãos/empresas individuais ou APIs externas no MVP; liderança partidária permanente do jogador; jogador sem ideologia ou atributos pessoais fixos; oito semanas eleitorais, três ações ordinárias por semana e debates nas semanas 4/8; mundo integralmente congelado nessa campanha. A influência militar no MVP é um indicador, não um bônus econômico inventado. O GDD §11.3 reserva as negociações formais para o futuro.

## 2. Pesquisa e aplicação ao projeto

| Referência | Princípio observado | Aplicação proposta (nossa) |
|---|---|---|
| [R1] Positech, Democracy 4 Modding | Políticas têm equações de efeito e inércia temporal | Efeitos graduais por aproximação a um alvo; separar catálogo de ações de parâmetros |
| [R2] Joris Dormans, *Simulating Mechanics to Study Emergence in Games* (2011) | Modelagem e simulação de fluxos para estudar comportamento emergente | Registrar fontes, estoques, transferências e sumidouros; testar loops antes de integrar |
| [R3] Freeciv, rulesets públicos | Arquivos de regras e efeitos configuram mecânicas | Centralizar valores e regras em configuração TS tipada; não copiar regras de cidades |
| [R4] OpenTTD, Cargo income | Receita depende da quantidade, distância e duração do transporte | Comparar rendimento por dia/slot, não só prêmio por conclusão; não simular veículos |
| [R5] Kevin Dill e Dave Mark, GDC, Utility Theory | Modelar decisões por utilidade | Normalizar fatores, aplicar curvas simples, selecionar ações válidas e registrar justificativas |
| [R6] NetLogo, BehaviorSpace | Experimentos repetidos variando parâmetros e seeds | Runner headless próprio em TS, exportação CSV/JSON e comparação pareada |
| [R7] fast-check | Testes gerativos reproduzíveis | Propriedades e sequências de comandos; conservar seed e caminho do contraexemplo |

Essas fontes justificam métodos, não os pesos ou coeficientes abaixo. Não copiar código, assets ou datasets de terceiros; se futuramente reutilizar código, verificar a licença e atribuição. Nenhuma dessas ferramentas será necessária para jogar. A documentação de Democracy 4 é uma referência de modding, não uma auditoria do seu código-fonte.

## 3. Convenções e funções compartilhadas

### 3.1 Unidades

| Grandeza | Unidade persistida | Domínio inicial |
|---|---|---|
| Dinheiro, PIB anual, tesouro, dívida | inteiro em milhares de unidades monetárias (kUM); 1 bilhão UM = 1.000.000 kUM | não negativo, inteiro seguro; PIB > 0 |
| Valores das equações/exemplos monetários | bilhões UM (B), converter para kUM no lançamento | mesma base de poder de compra fictícia constante |
| População | pessoas, inteiro | >= 1; teto de segurança 1 bilhão por país no MVP |
| Recursos físicos | unidade abstrata, precisão 0,001 (milésimos inteiros) | não negativos |
| Taxa tributária, dívida/PIB e distribuição de orçamento | fração 0..1 (dívida/PIB pode exceder 1) | conforme regra |
| Crescimento, inflação, desemprego e juros | pontos percentuais (ex.: 4 = 4%) | ver tabelas |
| Índices de desenvolvimento e apoio | número real 0..100 | não arredondar para exibição antes do cálculo |
| Ideologia e relação pessoal | -100..100 | 0 neutro, ou ausência de evidência separadamente |
| Tempo mundial | `day` inteiro, com 0 em 01/01/2030 no calendário gregoriano fictício | de 0 a 2.910.981 (31/12/9999) na partida, sem fuso ou horário de verão |
| Campanha | semana 1..8; rodada 1..3 | calendário separado |

Todos os valores em dinheiro neste modelo são reais (unidade constante); inflação é indicador de pressão sobre preços e bem-estar. Não aplicar inflação automaticamente sobre PIB real, impostos ou estoques. Não introduzir PIB nominal/CPI como segundo estado sem necessidade. Taxas anuais são anualizadas; crescimento populacional e PIB usam composição mensal; juros anuais nominais do modelo são divididos por 12 (regra linear deliberada).

### 3.2 Funções

```ts
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const c01 = (x: number) => clamp(x, 0, 1);
const c100 = (x: number) => clamp(x, 0, 100);
const step = (old: number, target: number, alpha: number, maxDelta: number) =>
  old + clamp(alpha * (target - old), -maxDelta, maxDelta);
const monthlyRate = (annualPct: number) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;
const safeRatio = (a: number, b: number, fallback = 0) => b > 0 ? a / b : fallback;
```

`step` usa alpha de 0 a 1, `maxDelta` na unidade do indicador por mês; alvos devem ser limitados ao domínio antes da aproximação. Por exemplo: inflação 4%, alvo 10%, alpha .25, máximo 2 p.p. → 5,5% no primeiro mês. Crescimento anual de 12% composto por 12 meses leva a 12%, não a 12,68%. Não usar `clamp` para esconder um saldo incorreto, NaN, referência inexistente ou overflow; validar antes de calcular e falhar com diagnóstico. Limitar quantidades de forma explícita **antes** da contabilização.

Arredondamento de dinheiro: calcular em kUM usando inteiros seguros, `Math.round` uma vez por transação (partidas negativas como diferença de positivos); distribuir divisões de orçamento pela técnica de maiores restos para conservar total. Recursos: converter para milésimos e arredondar produção/demanda uma vez; transferir o mesmo inteiro de origem a destino. População: arredondar para pessoa mais próxima no fechamento. Taxas e índices: `number`, arredondamento somente na interface. Teste de segurança com `Number.isSafeInteger`, `Number.isFinite` e limites de configuração. Teto operacional de PIB: 1 milhão de bilhões UM por país (10^12 kUM); atingir teto gera diagnóstico, não truncamento silencioso de contabilidade. Validar o tamanho de intermediários, inclusive produtos de inteiros; usar cálculo por fração antes de multiplicar e distribuição conservativa de restos.

### 3.3 Configuração e replay

`src/engine/config/balance.ts`: objeto tipado imutável com `balanceVersion`, subdivisões `world`, `resources`, `economy`, `social`, `politics`, `election`, `trade`, `development`, `ai`, `events`. Não espalhar números mágicos em UI/handlers. Metadados de cada parâmetro: unidade, faixa, padrão, fase, justificativa, teste. Validar pesos, limites, denominadores e somas ao carregar a configuração. Salvar a versão e a configuração efetiva ou hash + perfil resolvível com o save, junto da versão do engine e estados RNG. Carregar partida antiga com mesmas regras; migração deliberada, nunca silenciosa.

Randomização só pelo PRNG serializável da arquitetura; geração, eleições, eventos e decisões da IA podem usar streams determinísticos separados derivados de seed + namespace (proposta para reduzir acoplamento). Iterar IDs em ordem estável; ler snapshot não consome RNG. Ação rejeitada também não consome RNG. Mesma versão/configuração/seed/sequência de comandos = mesmo resultado no ambiente suportado; não prometer identidade binária entre engines JS distintos sem teste específico.

## 4. Geração e condições iniciais (P1/P2)

| Parâmetro | Valor experimental | Faixa para investigação |
|---|---:|---|
| Mapa | 32 × 24, 768 hexágonos | fixo no MVP |
| Países | 8 | fixo no MVP |
| Água | alvo 45% | 35–55% |
| Terra mínima por país | 18 hexágonos | 12–24 |
| Província | 5–15 hexágonos | 4–20 |
| Campo / floresta / montanha / deserto (entre terras) | 45 / 25 / 20 / 10% | variar em ±10 p.p., normalizando |
| Tentativas de geração | 32 | 8–64 |

Proporções são metas aproximadas, não exigência exata para cada país. Gerar agrupamentos contínuos de biomas e territórios principais conectados; capital em terra própria; mar sem proprietário. Toda terra tem dono; sobras de província permitidas; províncias não cruzam países. Validar cada seed, repetir deterministicamente com sub-seed por tentativa, falha explícita ao esgotar limite. Não gerar todos os atributos independentemente.

### 4.1 Inicialização P2 (ordem)

Para cada país, `F` = campos, `W` = florestas, `M` = montanhas, `L` = terra total. Gerar desenvolvimento `D` uniforme 30..70, depois `infra = c100(D + U[-10,10])`, `techProd`, `techCivil`, `techMil` = `c100(D + U[-15,15])`. Saúde e educação = `c100(D + U[-8,8])`; igualdade 40..65. Esses índices são fixos até seu sistema estar habilitado, exceto saúde/educação/igualdade que mudam em P2. Não exibir controles inoperantes.

População em milhões: `P = min(L * U[0.35,0.75], F * productivity * 10 / (10 * 0.85))`, com produtividade definida em §6. Se `F=0` ou P < 1 milhão, rejeitar configuração inicial P2 sem rotas; garantir pelo menos 2 campos por país. Essa restrição deliberada evita iniciar com fome estrutural sem comércio; não cria alimentos artificiais. M2 pode relaxar após testar capacidade comercial. Na configuração inicial preferir cobertura >= .95 para pelo menos 6 dos 8 países; gerar alguns países vulneráveis com cobertura .85..1.0. Testar frequência de rejeição e ajustar gerador, não manipular economia a posteriori.

PIB per capita inicial em UM = `5000 + 250*D + U[-1500,1500]`. PIB anual B = `P * PIBpc / 1000`. Inflação 3..7%, desemprego 5..12%, dívida = PIB × U[.20,.65], tesouro = PIB × U[.03,.06]. Carga tributária .25, juros de política 5%, orçamento recorrente total .24 do PIB anual, parcelas abaixo. Crescimento anual inicial 2%, taxa demográfica .7%; aprovação 45..65, estabilidade 55..80; histórico de governo ausente para novos candidatos. Calcular qualidade de vida e produção a partir do estado, não sortear separadamente. Usar `U[a,b]` inclusivo para inteiros e contínuo semiaberto para floats conforme PRNG documentado.

### 4.2 Parâmetros efetivos e ensaio de terrenos em P1.1-04

O perfil inicial usa 32 × 24, oito países futuros, pelo menos 18 células de terra e dois campos por país na contagem agregada. A água tem alvo de 45% e faixa de 35–55%. Na terra, as metas são campo 45%, floresta 25%, montanha 20% e deserto 10%, com desvio admissível de até 10 pontos percentuais por bioma. O arredondamento respeita as cotas inteiras e aproxima as metas, de modo que as proporções globais são iguais nas seeds de uma mesma configuração. O limite de geração é de 32 tentativas. A faixa de 5–15 hexágonos por província está registrada como configuração futura.

Os parâmetros técnicos da versão 1 são 12 passagens de suavização da elevação, sete da umidade e redução costeira máxima de 0,075, aplicada como peso da distância à quarta potência. Os critérios abaixo são obrigatórios, além das cotas. Os valores foram escolhidos como critérios experimentais desta etapa.

| Critério | Limite e finalidade |
| --- | --- |
| Capacidade territorial estimada | Pelo menos oito no perfil inicial, para rejeitar mapas cuja fragmentação inviabiliza a capacidade mínima. |
| Maior componente terrestre | Pelo menos 50% da terra para haver uma massa principal, permitindo outras massas. |
| Ilhas de até quatro células | No máximo 5% da área terrestre, para limitar a fragmentação em ilhotas. |
| Maior componente de mar | Pelo menos 65% das células de mar, para ter um corpo de água dominante. |
| Agrupamento de biomas | Pelo menos 65% das arestas entre duas células terrestres unem o mesmo terreno. A métrica conta cada par uma vez e dá uma medida global de continuidade. |

No ensaio headless, o gerador real v1 produziu três lotes de 100 mapas com seeds textuais de `"0"` a `"99"`, alterando apenas o alvo de água. Foram medidos os mapas aceitos e as tentativas anteriores. Os intervalos abaixo mostram **mínimo / média / máximo**. Nas proporções com valor único, os três coincidem. Água usa o mapa inteiro como denominador e os biomas usam só terra.

| Medida | Alvo 35% | Alvo 45% | Alvo 55% |
| --- | ---: | ---: | ---: |
| Válidos / falhas | 100 / 0 | 100 / 0 | 100 / 0 |
| Tentativas | 1 / 2,60 / 12 | 1 / 1,56 / 5 | 1 / 1,21 / 3 |
| Água | 35,03% | 45,05% | 54,95% |
| Campo | 44,89% | 45,02% | 45,09% |
| Floresta | 25,05% | 25,12% | 24,86% |
| Montanha | 20,04% | 19,91% | 19,94% |
| Deserto | 10,02% | 9,95% | 10,12% |
| Componentes terrestres | 1 / 1,56 / 5 | 1 / 1,79 / 4 | 1 / 2,22 / 5 |
| Maior componente terrestre, em células | 290 / 487,36 / 499 | 235 / 395,99 / 422 | 179 / 304,13 / 346 |
| Maior componente de mar, em % da água | 65,06 / 78,14 / 99,26 | 65,61 / 84,82 / 100 | 65,64 / 91,67 / 100 |
| Terra em ilhas de até quatro células, em % | 0 / 0,08 / 1,00 | 0 / 0,09 / 0,95 | 0 / 0,14 / 1,16 |
| Arestas terrestres do mesmo bioma, em % | 73,34 / 77,84 / 82,07 | 72,34 / 77,20 / 83,30 | 69,97 / 76,69 / 83,81 |
| Capacidade territorial estimada | 26 / 26,93 / 27 | 21 / 22,72 / 23 | 16 / 18,30 / 19 |

Nenhuma seed esgotou o limite nesses lotes. As maiores contagens de tentativas ocorreram nas seeds `66` a 35%, `64` e `70` a 45%, e `6`, `15`, `37` e `57` a 55%. No alvo padrão, 39 seeds repetiram a geração e houve 56 rejeições por fragmentação do mar. A 35%, houve 160 rejeições pelo mesmo critério. A 55%, foram 20 por fragmentação do mar e uma por tamanho da massa terrestre principal. Os números de componentes, áreas e taxas também servem como diagnósticos. A capacidade territorial medida continua sendo uma estimativa agregada, sem validar fronteiras, capitais ou disponibilidade de campo em cada futuro país.

### 4.3 Parâmetros efetivos e ensaio territorial em P1.1-05

O mínimo aplicado ao território principal de cada país é de 18 terras e dois campos no perfil padrão. A posição dos campos e os mínimos de conectividade foram verificados novamente após a divisão. Dois campos são uma hipótese de viabilidade inicial para P2. A avaliação de suficiência alimentar depende da população e das regras de produção. O motor usa até 32 tentativas territoriais sobre cada terreno. A integração usa até três lotes, com o limite anterior de 32 tentativas de terreno por lote.

O ensaio headless usou 100 seeds textuais de `"0"` a `"99"` para cada alvo de água de 35%, 45% e 55%. Um verificador independente, baseado na paridade offset, recontou componentes e conferiu referências, propriedade, mínimos e capitais. As médias de tentativas incluem todos os lotes consumidos pela seed, inclusive os rejeitados. As estatísticas de área, campos, componentes e capital usam os 800 países aceitos em cada perfil.

| Medida | Alvo 35% | Alvo 45% | Alvo 55% |
| --- | ---: | ---: | ---: |
| Primeiro lote de terreno aceito | 100 | 100 | 100 |
| Divisões bem-sucedidas sobre o primeiro terreno | 100 | 99 | 100 |
| Mundos válidos ao final / falhas definitivas | 100 / 0 | 100 / 0 | 100 / 0 |
| Tentativas de terreno por seed, média / máximo | 2,60 / 12 | 1,59 / 5 | 1,21 / 3 |
| Tentativas territoriais por seed, média / máximo | 1,38 / 6 | 2,19 / 36 | 2,58 / 22 |
| Área por país, mínimo / média / máximo | 18 / 62,38 / 162 | 18 / 52,75 / 145 | 18 / 43,25 / 102 |
| Campos por país, mínimo / média / máximo | 2 / 28,00 / 83 | 2 / 23,75 / 86 | 2 / 19,50 / 64 |
| Razão maior/menor área por mapa, mínimo / média / máximo | 1,98 / 4,07 / 7,35 | 1,58 / 3,83 / 7,67 | 1,63 / 3,34 / 5,61 |
| Compactação do principal, mínimo / média / máximo | 0,226 / 0,459 / 0,638 | 0,227 / 0,463 / 0,653 | 0,223 / 0,471 / 0,655 |
| Países com secundários / máximo de componentes por país | 45 / 4 | 54 / 3 | 80 / 3 |
| Capital em campo / floresta / montanha / deserto | 592 / 208 / 0 / 0 | 576 / 224 / 0 / 0 | 596 / 204 / 0 / 0 |
| Costeiros / sem litoral | 786 / 14 | 798 / 2 | 796 / 4 |
| Enclaves diagnósticos / violações finais | 0 / 0 | 0 / 0 | 0 / 0 |

A única regeneração foi a seed `33` no alvo de 45%. O primeiro terreno passou na primeira tentativa. As 32 divisões desse terreno tiveram área principal insuficiente como primeiro motivo de rejeição. O segundo lote aceitou o terreno na terceira tentativa e a divisão na quarta, com quatro tentativas de terreno e 36 territoriais acumuladas. Os mapas das seeds `0`, `32` e `64` mantiveram o primeiro terreno aceito.

Os diagnósticos de área, razão, compactação, litoral e enclave não impõem cotas de aceitação. A compactação mede `4π × área geométrica / perímetro²` no componente principal, com arestas hexagonais unitárias e perímetro em lados expostos. Um país costeiro toca mar em pelo menos um hexágono de qualquer componente. O diagnóstico de enclave marca uma região principal sem contato com mar ou borda e com fronteira inteiramente com um único país. O resultado observado de zero enclaves vale para estes lotes. As fixtures também mostram que um corredor pode ter área e campos agregados suficientes e ainda ser indivisível sob os mínimos.

### 4.4 Ensaio provincial em P1.1-06

O gerador provincial v1 usa a faixa inicial de 5 a 15 hexágonos. O ensaio headless executou as seeds textuais `0`–`99` com alvos de água de 35%, 45% e 55%. Um verificador independente em offset conferiu propriedade, referências, tamanhos e conectividade. A suíte também comparou cada saída com a geração territorial anterior, removendo apenas as novas associações provinciais, e conferiu os terrenos e lotes da integração.

As medidas com três valores mostram **mínimo / média / máximo**. O denominador da cobertura total é a terra. Na cobertura elegível, excluem-se os componentes nacionais com menos de cinco células. As médias de cobertura dão o mesmo peso a cada mundo. Os resultados são observações, sem meta rígida de cobertura.

| Medida | Água 35% | Água 45% | Água 55% |
| --- | ---: | ---: | ---: |
| Mundos válidos / falhas | 100 / 0 | 100 / 0 | 100 / 0 |
| Províncias por mundo | 36 / 37,20 / 39 | 30 / 32,17 / 34 | 24 / 26,96 / 30 |
| Províncias por país | 2 / 4,65 / 11 | 2 / 4,02 / 10 | 2 / 3,37 / 8 |
| Área por província | 5 / 13,37 / 15 | 5 / 13,07 / 15 | 5 / 12,79 / 15 |
| Cobertura total, em % | 98,00 / 99,68 / 100 | 97,87 / 99,67 / 100 | 97,69 / 99,68 / 100 |
| Cobertura elegível, em % | 98,59 / 99,75 / 100 | 97,87 / 99,75 / 100 | 98,27 / 99,82 / 100 |
| Hexágonos sem província por mundo | 0 / 1,62 / 10 | 0 / 1,40 / 9 | 0 / 1,11 / 8 |
| Hexágonos sem província no lote | 162 | 140 | 111 |
| Países sem província | 0 | 0 | 0 |
| Componentes abaixo do mínimo / células | 22 / 39 | 23 / 35 | 25 / 48 |
| Componentes elegíveis com sobras / células | 77 / 123 | 55 / 105 | 36 / 63 |
| Violações de invariantes | 0 | 0 | 0 |

As menores coberturas totais ocorreram na seed `27` a 35% (três células em componentes pequenos e sete de sobra), na `90` a 45% (nove de sobra) e na `98` a 55% (quatro em componente pequeno e quatro de sobra). A menor cobertura elegível a 55% ocorreu na seed `93`, com seis células de sobra. Nessas quatro inspeções, os fragmentos residuais tinham de uma a quatro células e as províncias nacionais adjacentes já tinham 15. O algoritmo preservou essas regiões como terra nacional.

A seed `33` no alvo de 45% manteve os dois lotes territoriais anteriores, com 1/32 e 3/4 tentativas de terreno/território. O gerador provincial conservou o segundo terreno aceito e suas capitais. As seeds `0`, `32` e `64` do perfil padrão tiveram 32 províncias cada e cobertura total de 100%, 99,76% e 99,29%.

## 5. Relógio e ordem de execução

Em P1.3-01, `advance-days` aceita de 1 a 31 dias inteiros após a escolha da nação. Um lote iniciado no dia `d` percorre conceitualmente de `d + 1` até `d + n`, inclusive. O dia zero é a posição inicial. Nesta etapa, o motor atualiza o contador e a revisão. A execução diária e o fechamento serão integrados em P2.

Em P1.3-02, a partida começa pausada em 1×. As opções são 1×, 2×, 5× e 10×, com um dia lógico por segundo real em 1×. A contribuição real por intervalo observado é limitada inicialmente a um segundo. A fração de dia continua válida durante a execução normal. Pausa e mudança de velocidade descartam o acúmulo. O relógio descarta o intervalo enquanto aguarda um avanço e mantém a partida pausada após o retorno de uma aba oculta. Ao carregar, o jogo recupera o dia e a revisão do save e começa pausado em 1×. O tempo offline fica fora da simulação. O horário civil é usado nos metadados do slot.

Na execução mensal planejada, o fechamento ocorre no último dia de cada mês após os vencimentos diários. São doze fechamentos por ano, seguindo as durações gregorianas dos meses. A velocidade do relógio determina a frequência de avanço. As magnitudes das fórmulas continuam definidas por dia ou fechamento, conforme o sistema. Durante `Campaign`, `Debate` e `Result`, mundo e calendário ficam congelados, e NPCs participantes só alteram o estado da campanha. Eleições estrangeiras serão processadas em contexto isolado, com aplicação única em lote e sem congelamento global.

Ordem de fechamento (cada `monthId` uma vez):

1. Entregas/vencimentos do dia e efeitos programados pré-fechamento, na ordem estável dos IDs; revalidar e lançar transações. Em M2 o fornecedor só oferece estoque excedente disponível de produção já contabilizada, não produção futura.
2. Snapshot S0 de todos os países, políticas válidas, estoques e indicadores. Calcular produção/demanda e realizar consumo; em P2 excedente físico não utilizado é descartado explicitamente. Em M2 manter reserva; material usado por infraestrutura é debitado nesta fase com base no gasto financiável calculado a partir de S0.
3. Calcular plano fiscal, gasto efetivo e indicadores econômicos/populacionais usando S0 e resultados do período; desenvolvimento usa gastos efetivos e materiais atendidos. Aplicar em lote. Não usar PIB recém-calculado para receita do mesmo mês. Em implementação, plano fiscal pode ser calculado antes do consumo de materiais, sem modificar S0.
4. Calcular qualidade de vida, aprovação, estabilidade com novos indicadores nacionais e detectar condições de eventos; aplicar efeitos de eventos com duração futura no próximo ciclo, salvo efeitos imediatos explicitamente marcados.
5. IA decide com estado consistente. Planejar candidatos em snapshot; executar em ordem rotativa estável por mês e ID (reduz vantagem do primeiro); revalidar custos/permissões. Políticas e orçamento aprovados valem a partir do próximo fechamento. Comandos de gasto pontual/transferência são imediatos, não repetidos no orçamento.
6. Registrar histórico, publicar snapshot, verificar pausas e eleição agendada. Pausas críticas coincidentes com campanha ficam pendentes; nenhum fechamento parcial.

Renda de comércio entregue no dia é lançamento separado e não entra novamente em arrecadação. Eventos modificadores têm intervalo [início, fim) em dias/meses explícitos; ao expirar não subtrair novamente um efeito já contabilizado. Não avançar o mundo quando a aba estiver fechada. Persistir cursores de fechamento, IDs de entrega e eleição.

## 6. Recursos: produção e consumo

`P` em milhões de habitantes, índices 0..100. Produtividade `prod = clamp(0.70 + 0.004*infra + 0.006*techProd, .70, 1.70)`. Em P2 infra/tech ficam fixos em valores iniciais. Modificadores temporários de produção (seca etc.) são multiplicadores: produto dos modificadores limitado a [.40,1.30].

| Fluxo mensal | Fórmula |
|---|---|
| Produção alimentar | `foodMade = 10*F*prod*foodModifier` |
| Produção material | `matMade = (8*W + 12*M)*prod*matModifier` |
| Demanda alimentar | `foodNeed = 10*P` |
| Demanda de materiais | `matNeed = P*(.30 + .01*infra)*spendInfra` (M2; spendInfra = índice de financiamento, 0..2) |
| Atendimento | `served = min(available, need)` |
| Cobertura | `coverage = need==0 ? 1 : served/need` |
| Déficit | `unmet = need - served` |

Campo 10, floresta 8, montanha 12 são unidades por tile/mês antes da produtividade. A diferença floresta/montanha é proposta, não uma nova categoria de recurso. Deserto e mar não produzem. P2 não há estoque e material é indicador de potencial; não cobrar demanda infra até M2. No P2 `available=production`; excedente descartado, não convertido em dinheiro.

M2: `available = reserveOpening + production` após entregas diárias já incorporadas à abertura. `reserveClosing = available - served - waste`, `waste=max(0, available-served-cap)`. Limites: 3 meses da demanda alimentar atual e `max(3*matNeed, 2*matMade, 1)` para materiais. Estoques iniciais: 1 mês de demanda alimentar e 1 mês de demanda material no cenário inicial M2; lançar como saldo inicial, não a cada load ou atualização. Na migração de partida P2, começar com zero ou procedimento de migração explícito (preferência zero). Armazenar descartes; não eliminar estoque por `clamp` invisível. Exportação já debitada antes do snapshot não é debitada novamente. Cada transferência conserva quantidade física, cada produção/consumo/descarte entra uma única vez no ledger.

Exemplo: 20 campos, 10 florestas, 5 montanhas, população 20 milhões, infra/techProd 50 → prod=1,20; alimentos 240, demanda 200, excedente 40; materiais 168. Uma seca de 40% reduz alimento para 144, cobertura 72% sem reservas. Com 50 em estoque, atende 194/200 = 97% e falta 6. Recursos negativos são erro, déficit é uma métrica legítima.

### 6.1 Ensaio geográfico em P1.1-07

Os seletores aplicam os coeficientes experimentais de §6 diretamente ao terreno. O potencial natural mensal de alimentos é `10 × campos`. O de materiais é `8 × florestas + 12 × montanhas`. Mar e deserto contribuem com zero. A produção efetiva dependerá dos sistemas econômicos posteriores. O ensaio usou as seeds textuais `0`–`99` em cada alvo de água. As somas nacionais de terreno e potencial coincidiram com uma contagem independente dos hexágonos em todos os 300 mundos. A seed `33` a 45% preservou os dois lotes anteriores, com tentativas de terreno/território `1/32` e `3/4`.

As medidas com três números mostram **mínimo / média / máximo**. Os potenciais usam unidades naturais por mês. A distância RGB é euclidiana entre os canais de 0 a 255 e conta cada par de países vizinhos uma vez por mundo.

| Medida | Água 35% | Água 45% | Água 55% |
| --- | ---: | ---: | ---: |
| Mundos válidos / falhas / violações | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 |
| Países / províncias identificados | 800 / 3.720 | 800 / 3.217 | 800 / 2.696 |
| Colisões nacionais / provinciais resolvidas | 1 / 16 | 1 / 9 | 1 / 6 |
| Nomes de reserva / cores de extensão | 0 / 0 | 0 / 0 | 0 / 0 |
| Comprimento nacional em caracteres | 7 / 8,03 / 9 | 7 / 8,03 / 9 | 7 / 8,03 / 9 |
| Comprimento provincial em caracteres | 7 / 8,03 / 9 | 7 / 8,04 / 9 | 7 / 8,04 / 9 |
| Nomes nacionais / provinciais distintos entre mundos | 696 / 2.083 | 696 / 1.937 | 696 / 1.751 |
| Mundos com cores nacionais únicas | 100 | 100 | 100 |
| Pares de países vizinhos | 1.208 | 1.107 | 1.044 |
| Distância RGB entre vizinhos | 105,04 / 166,01 / 223,77 | 105,04 / 166,90 / 223,77 | 112,03 / 167,69 / 223,77 |
| Distância RGB ao azul de referência do mar | 116,31 / 181,54 / 243,17 | 116,31 / 183,13 / 243,17 | 97,91 / 184,65 / 243,17 |
| Área por país | 18 / 62,38 / 162 | 18 / 52,75 / 145 | 18 / 43,25 / 102 |
| Campos por país | 2 / 28,00 / 83 | 2 / 23,75 / 86 | 2 / 19,50 / 64 |
| Florestas por país | 0 / 15,63 / 73 | 0 / 13,25 / 62 | 0 / 10,75 / 54 |
| Montanhas por país | 0 / 12,50 / 86 | 0 / 10,50 / 62 | 0 / 8,63 / 58 |
| Desertos por país | 0 / 6,25 / 46 | 0 / 5,25 / 38 | 0 / 4,38 / 30 |
| Potencial de alimentos por país | 20 / 280,00 / 830 | 20 / 237,50 / 860 | 20 / 195,00 / 640 |
| Potencial de materiais por país | 0 / 275,00 / 1.272 | 0 / 232,00 / 920 | 0 / 189,50 / 720 |
| Países sem potencial de materiais | 18 | 34 | 43 |

As colisões contam candidatos sorteados e rejeitados. Todos foram resolvidos com novos sorteios dentro do limite. Nos 300 mundos houve 696 nomes nacionais e 2.083 provinciais distintos ao consolidar os três perfis. As mesmas seeds são reaproveitadas entre perfis e o nome inicial de cada identidade deriva da seed e do ID. O nome não é um identificador entre mundos. A reserva de nomes e a extensão de cores foram exercitadas por testes dedicados. As distâncias de cores medidas não representam validação de acessibilidade.

### 6.2 Validação final da geografia em P1.1-08

O ensaio `node tests/engine/benchmarkWorld.ts` gerou 100 mundos por perfil e incluiu 100 seeds novas no perfil padrão. O validador integrado e a referência independente aceitaram todos os 400 mundos. A segunda geração de cada mundo foi idêntica à primeira. O verificador em offset confirmou os componentes nacionais e provinciais e as contagens diretas confirmaram a conservação de terras, biomas e potenciais. A seed `33` a 45% foi a única a usar outro lote, com as mesmas tentativas de terreno/território `1/32` e `3/4`. O primeiro terreno passou na geração de terreno, mas esgotou as divisões por área principal insuficiente. Nenhuma seed foi rejeitada definitivamente.

| Medida | 35% · 0–99 | 45% · 0–99 | 55% · 0–99 | 45% · 100–199 |
| --- | ---: | ---: | ---: | ---: |
| Válidos / falhas / violações / replay idêntico | 100 / 0 / 0 / 100 | 100 / 0 / 0 / 100 | 100 / 0 / 0 / 100 | 100 / 0 / 0 / 100 |
| Tentativas de terreno, média / máximo | 2,60 / 12 | 1,59 / 5 | 1,21 / 3 | 1,50 / 4 |
| Tentativas territoriais, média / máximo | 1,38 / 6 | 2,19 / 36 | 2,58 / 22 | 1,84 / 16 |
| Países / províncias | 800 / 3.720 | 800 / 3.217 | 800 / 2.696 | 800 / 3.217 |
| Área nacional, mín. / média / máx. | 18 / 62,38 / 162 | 18 / 52,75 / 145 | 18 / 43,25 / 102 | 18 / 52,75 / 161 |
| Províncias por mundo, mín. / média / máx. | 36 / 37,20 / 39 | 30 / 32,17 / 34 | 24 / 26,96 / 30 | 30 / 32,17 / 34 |
| Área provincial, mín. / média / máx. | 5 / 13,37 / 15 | 5 / 13,07 / 15 | 5 / 12,79 / 15 | 5 / 13,08 / 15 |
| Cobertura provincial média | 99,68% | 99,67% | 99,68% | 99,71% |
| Potencial alimentar, mín. / média / máx. | 20 / 280 / 830 | 20 / 237,50 / 860 | 20 / 195 / 640 | 20 / 237,50 / 800 |
| Potencial de materiais, mín. / média / máx. | 0 / 275 / 1.272 | 0 / 232 / 920 | 0 / 189,50 / 720 | 0 / 232 / 1.144 |
| Nomes nacionais / provinciais distintos | 696 / 2.083 | 696 / 1.937 | 696 / 1.751 | 694 / 1.928 |
| Conjuntos de cores distintos entre mundos | 56 | 61 | 59 | 48 |
| Colisões de nomes / reservas usadas | 17 / 0 | 10 / 0 | 7 / 0 | 15 / 0 |

**Desempenho.** Node.js v26.14.0, Linux x64, Intel Core i5-7200U @ 2,50 GHz, processo sequencial com 20 seeds de aquecimento. A geração cronometrada vai até o fim das identidades. A validação é cronometrada separadamente com `performance.now()` no runner. A soma das duas fases não inclui o verificador, a serialização nem o replay, que entram no tempo de parede. O P95 usa a posição `ceil(0,95 × n)` na amostra ordenada. O tamanho é do `WorldState` em JSON UTF-8, com os caracteres Unicode contabilizados em bytes. Tempos em milissegundos, sem limiares de aprovação por velocidade.

| Lote | Geração média / mediana / P95 / máx. / soma | Validação média / mediana / P95 / máx. / soma | Lote completo (s) | JSON mín. / média / máx. (bytes) |
| --- | ---: | ---: | ---: | ---: |
| 35% · 0–99 | 10,66 / 9,91 / 19,41 / 27,09 / 1.065,56 | 4,37 / 4,39 / 6,77 / 9,70 / 436,78 | 3,89 | 75.134 / 75.301 / 75.403 |
| 45% · 0–99 | 6,52 / 6,21 / 10,38 / 15,69 / 652,13 | 3,25 / 2,86 / 4,72 / 5,99 / 324,66 | 2,55 | 73.259 / 73.456 / 73.626 |
| 55% · 0–99 | 5,81 / 5,36 / 8,31 / 17,94 / 580,69 | 3,15 / 2,89 / 4,63 / 6,02 / 314,78 | 2,37 | 71.380 / 71.618 / 71.857 |
| 45% · 100–199 | 6,23 / 5,89 / 9,06 / 15,63 / 623,43 | 3,41 / 3,14 / 5,06 / 6,05 / 341,49 | 2,48 | 73.283 / 73.457 / 73.623 |

Observações para etapas futuras. Houve 14, 2, 4 e 12 países sem litoral entre 800 por lote. Os territórios principais de 10, 13, 10 e 14 países tinham exatamente dois campos. Houve 18, 34, 43 e 27 países sem potencial de materiais. Em cada perfil, as cotas mantiveram praticamente fixas as proporções globais de terreno. A água efetiva foi 35,03%, 45,05%, 54,95% e 45,05%. Essas observações descrevem a diversidade dos lotes. O equilíbrio econômico e a qualidade da interface ficam para os marcos responsáveis.

## 7. Economia e finanças públicas (P2)

### 7.1 Parâmetros básicos

| Parâmetro | Padrão/limites | Teste de sensibilidade |
|---|---|---|
| Carga tributária `tax` | .25; [.05,.50] | ±.05 |
| Orçamento anual autorizado `spendRate` | .24 do PIB; [.08,.40] | ±.04 |
| Juros de política `policyRate` (estímulo econômico) | 5%; [0,20] | ±2 p.p. |
| Juros da dívida `debtRate` | `clamp(3 + 4*debtRatio, 3, 12)` % a.a. | coeficiente 2–6 |
| Limite de nova emissão | 1,50 × PIB anual de referência | 1,0–2,0 |
| Reserva fiscal alvo | 3% PIB anual | 1–5% |
| Amortização de superávit acima do alvo | 70% | .50–1 |
| Revisão de tax/orçamento/juros | a cada 3 meses no mínimo | 1–6 |
| Crescimento PIB alvo | [-8,8]% a.a. | estresse [-12,12] |
| Inflação alvo/estado | [-2,30]% a.a. | não capar sem log de saturação |
| Desemprego alvo/estado | [2,30]% | idem |

Orçamento de referência por ministério: economia 20%, desenvolvimento social 35%, defesa 15%, relações exteriores 0%, infraestrutura 20%, ciência 10%. Soma 100%. Relações Exteriores sem ação e sem custo até expansão formal. Antes de M2, defesa/infraestrutura/ciência são **manutenção abstrata sem progressão ativa**: manter a despesa como custo de funcionamento de fundo, identificada na interface, não permitir aumentar orçamento dessas áreas para obter benefício fictício. Em P2 a parcela pode ser agrupada como manutenção nacional 45%, ajustável apenas a partir de M2. P2 permite ajustar total, economia e social, mantendo a proporção de manutenção dentro de limites (proposta: alocação de manutenção fixa em 45% do total). Dividir social em 45% saúde, 45% educação, 10% proteção social. Financiamento de cada área = gasto efetivo / gasto de referência (.24 * PIB anual / 12 * parcela padrão), limitado [0,2] para os efeitos; gastar acima disso é permitido somente se a interface avisar que não gera benefício marginal no modelo. Zero referência (exteriores) → sem efeito.

### 7.2 Fechamento financeiro e limite de crédito

Todos os fluxos nesta seção em B antes de quantizar em kUM. `Y` é PIB anual no início do mês, `T` tesouro e `D` dívida de abertura (após transações diárias). `R=Y/12*tax`, `B=Y/12*spendRate`, `I=D*debtRate/1200`. `debtRatio=D/Y`. Juros de política e dívida são distintos: o primeiro afeta crescimento/inflação; o segundo é obrigação fiscal. Não simular banco central separado.

```text
credit = max(0, 1.50*Y - D)
funds = T + R + credit
interestPaid = min(I, funds)
operatingPaid = min(B, max(0, funds - interestPaid))
expense = interestPaid + operatingPaid
borrow = max(0, expense - T - R)  # limitado por credit
cash = T + R + borrow - expense
surplus = max(0, R - expense)
repay = min(D + borrow, .70 * surplus, max(0, cash - .03*Y))
Tnext = cash - repay
Dnext = D + borrow - repay
unpaidInterest = I - interestPaid
unfundedOperating = B - operatingPaid
funding = (B==0 ? 1 : operatingPaid/B)
```

Ratear `operatingPaid` conforme orçamento autorizado, em maiores restos. Não lançar gasto de política recorrente uma segunda vez: seus custos são parcelas do orçamento existente; políticas sem verba não produzem efeito pleno. Investimento pontual futuro usa comando separado validado e registrado. Principal amortizado não é gasto operacional; emissão não é receita tributária. Equações de conservação: `Tnext=T+R+borrow-expense-repay`, `Dnext=D+borrow-repay`. Fluxo comercial líquido não está nesses R/B; já foi lançado na abertura e aparece no demonstrativo próprio.

**Teto de emissão, não teto de saldo:** se PIB cair, dívida/PIB pode exceder 150%; não apagar dívida. Nesse caso emissão nova zero. Se caixa acabar, limitar despesas, registrar juros não pagos e corte forçado; o MVP simplifica juros não pagos como perda do credor no período (default abstrato, sem passivo acumulado/credores). Mostrar explicitamente no histórico, não chamar de juros pagos nem simular credibilidade real. A pressão fiscal usa essa falta, gerando penalidades e incentivo à recuperação. Este é um compromisso de design a validar em M1, não contabilidade soberana real. Não encerrar partida nem emitir dívida ilimitada.

Exemplo de déficit financiado pelo caixa: Y=240, T=12, D=120, tax=.25, spend=.24, debtRate=5 → R=5, B=4,8, I=.5; déficit .3; T'=11,7, D'=120. Se T=0, emitir .3 e D'=120,3. Se D=360, T=0, tax=.10 → R=2, I=2,7, crédito=0; pagar juros 2, operar 0, juros não pagos .7, corte 4,8, dívida permanece 360. Não inventar dinheiro para pagar a diferença.

### 7.3 Crescimento e política econômica

Todos os alvos usam S0 e funding/coverage do período. `u=unemployment`, `pi=inflation`, `g=realGrowth` anualizado. `p=policyRate`, `f=foodCoverage`, `dr=D/Y`, `e=edu`, `i=infra`, `t=techProd`. Definir `stress = c01((dr-.65)/.85)`, `shortage=1-f`, `fiscalStress=max(stress,1-funding,unpaidInterest/max(I,epsilon))` (se I=0, termo zero). `stim` é orientação de política econômica [-1,1] efetiva suavizada; sem política ativa 0. `business` é incentivo 0..1, só M1; antes 0. `stim` e `business` multiplicados pelo financiamento da economia, limitado a 1; não cobrar separado.

```text
potentialPc = 5000 + 100*e + 120*i + 160*t   # UM/pessoa, escala fictícia
pc = Y*1000/P                              # P em milhões
catchup = clamp(ln(potentialPc/max(pc,1)), -4, 2)

gTarget = clamp(2 + 3*catchup + .025*(e-50) + .025*(i-50)
          + .020*(t-50) - .16*(p-5) - 8*(tax-.25)
          + 1.8*stim + .8*business - 6*shortage - 2*fiscalStress, -8, 8)
gNext = step(g, gTarget, .25, 1.5)
Ynext = Y*(1 + monthlyRate(gNext))

piTarget = clamp(3 + .45*gNext + 1.7*stim - .45*(p-5)
           + 18*shortage + 2*(1-funding), -2, 30)
piNext = step(pi, piTarget, .25, 2)

uTarget = clamp(8 - .9*(gNext-2) - .035*(e-50) + 5*shortage, 2, 30)
uNext = step(u, uTarget, .20, 1.2)
```

O termo de convergência reduz o crescimento relativo quando o PIB per capita ultrapassa a capacidade estimada; não é teto rígido de riqueza. Avaliar trajetória de 100 anos; uma taxa positiva constante ainda cresce exponencialmente, mesmo limitada. A hipótese exige teste de convergência de longo prazo; se houver disparada persistente, reforçar a convergência, não apenas aumentar teto de PIB. Crescimento negativo permitido; não truncar PIB a zero. A soma de termos não é uma previsão econômica real. Não usar essa fórmula para decisões fora do jogo.

Poder de compra derivado em §8; não existe mercado de preços. Taxa tributária aumenta receita no curto prazo, mas pressiona o crescimento; não existe curva de Laffer empiricamente estimada. Estímulo tem custo inflacionário, juros afetam crescimento, austeridade pode aliviar orçamento e reduzir demanda. Coeficientes podem ser reduzidos se decisões parecerem excessivamente punitivas.

### 7.4 Ações econômicas iniciais

| ID estável | Efeito/limite | Regra de custo / duração |
|---|---|---|
| `tax.set` | [.05,.50], passo .01, mudança <= .05 por ação | 3 meses cooldown |
| `budget.set` | [.08,.40], alteração <= .04; alocações totalizam 1 | 3 meses cooldown |
| `rate.set` | [0,20], passo .5, mudança <= 2 p.p. | 3 meses cooldown |
| `policy.stance` | `stimTarget` -1 austeridade / 0 neutra / +1 estímulo | 6 meses mínimo; efeito aproxima com alpha .25, max .30; orçamento economia existente |
| `policy.business` (M1) | `businessTarget` 0/1; efeito alpha .20 | 6 meses; exige financiamento economia >= .75; destinar 20% de seu orçamento; sem receita adicional |
| `social.allocate` | repartir orçamento saúde/educação/proteção, total 1 | 3 meses; cada saúde/educação >= .20 |

As duas políticas podem compartilhar orçamento, mas não prometer a mesma parcela para mais de uma aplicação. Para business, reduzir a verba disponível para estímulo em 20% quando ativo. Mudança tem efeito no fechamento seguinte. Ativar e desativar não gera bônus de caixa. Privatização/receita extraordinária fica fora até existir ativo vendável único (GDD §9.3). Alterações legislativas em M1 podem exigir votação; o catálogo compartilhado valida autoridade. P2 pode usar apenas tax/budget/rate/stance. Não somar penalidade de austeridade fixa e os mesmos efeitos de redução de despesas repetidamente no mesmo indicador.

## 8. População, serviços e percepção pública (P2)

### 8.1 Desenvolvimento contínuo

Use `spendHealth`, `spendEdu`, `spendWelfare` como razões de gasto efetivo/referência da seção 7, cada uma 0..2. `civilFactor = .75 + .005*techCivil` (em P2 constante). A função de evolução abaixo é reutilizada pelos sistemas de desenvolvimento; `gain` e `decay` são pontos de índice por mês.

```text
improve(x, spend, gain, decay, efficiency=1) =
  c100(x + gain*min(spend,2)*efficiency*(1-x/100) - decay*x/100)
healthNext = improve(health, spendHealth, .35, .30, civilFactor)
eduNext    = improve(edu, spendEdu, .30, .25, civilFactor)
equalNext  = step(equal, c100(45+20*(spendWelfare-1)+30*(tax-.25)-.8*(u-8)), .10, 1)
popTarget  = clamp(.7+.018*(health-50)-1.8*(1-foodCoverage), -2, 2.5)
popRateNext = step(popRate, popTarget, .15, .30)
popNext = round(pop*(1+monthlyRate(popRateNext)))
```

Não simular mortalidade ou migração separadamente. O limite do crescimento populacional não impede escassez: crescimento acima de produção cria demanda. Para evitar espiral alimentar estrutural em P2, a condição de cobertura reduz crescimento antes de permitir perda persistente da população. P2 sem comércio deve ser avaliado separadamente de M2. Coeficientes de saúde/educação visam melhorias de alguns pontos por mandato, não saltos de dezenas de pontos mensais. Investimento sem financiamento não gera efeito. Em `improve`, ausência de gasto provoca deterioração gradual; em 100, manutenção isolada não garante crescimento.

### 8.2 Qualidade de vida (derivada)

```text
employmentScore = c100(100 - 2.5*uNext)
priceScore = c100(75 - 2.5*max(0,piNext-3) - 2*max(0,-piNext))
incomeScore = c100(50 + 25*ln(max(1,pcNext)/15000))
purchasingPower = .65*incomeScore + .35*priceScore
quality = .20*healthNext + .20*eduNext + .20*employmentScore
        + .15*purchasingPower + .15*(100*foodCoverage) + .10*equalNext
```

PIB per capita em UM/pessoa; `pcNext = PIB anual B × 1000 / população em milhões`. O poder de compra é proxy lúdico, não índice real de salários. Exemplo com saúde 70, educação 65, emprego normalizado 80, poder de compra 60, alimentos 95, igualdade 45 → qualidade 70,75. Não persistir índices derivados como fontes independentes de verdade (podem constar no histórico). Educação/saúde entram com valores atualizados; qualidade anterior provém do fechamento anterior, não de reavaliação retroativa.

### 8.3 Aprovação e estabilidade

`approval` é aprovação do governante, distinta do apoio ao partido. `Q0` qualidade anterior, `Q1` atual; `qStart` qualidade no início do mandato. `politicalShock` é contribuição de acontecimentos distintos no mês, limitada a ±4 pontos no total; não duplicar queda de qualidade como choque do mesmo fato. Em P2 sem mandato formal, `qStart` = qualidade inicial. `support` em P2 = 50; M1 usa % de cadeiras esperadas favoráveis a uma lei ordinária padrão (ou índice neutro 50 se não aplicável).

```text
approvalTarget = c100(50 + .45*(Q1-50) + .9*(Q1-qStart)
                    + .50*(Q1-Q0) - 8*(1-funding))
approvalNext = c100(step(approval,approvalTarget,.15,2) + politicalShock)
stabilityTarget = c100(.45*Q1+.25*approvalNext+.30*support
                     - 15*(1-funding) - 10*(1-foodCoverage))
stabilityNext = step(stability,stabilityTarget,.20,3)
```

Reinicializar `qStart` na posse, não a cada alteração de política. Aprovação não soma indefinidamente ganhos de qualidade; tende a alvo. Satisfação alta não elimina automaticamente descontentamento político. Oposição não controla aprovação governamental; usa popularidade pessoal própria (ver seção 9). Choques registrados uma vez por evento; efeitos persistentes são modificadores de estado e não repetição de bônus.

## 9. Eleições — minijogo independente (P3/M1)

Esta é a mecânica central. Manter poucos recursos e escolhas com custo de oportunidade. Os candidatos disputam com as mesmas regras; vantagens de NPC são comportamentais, não dinheiro/energia gratuitos. Os valores são iniciais e serão calibrados com estratégias automatizadas e partidas manuais.

### 9.1 Estado, inicialização e limites

| Parâmetro | Padrão | Faixa/teste |
|---|---:|---|
| Semanas / ações ordinárias | 8 / 3 | regra fixa |
| Debates / rodadas | semanas 4,8 / 3 cada | regra fixa / 2–4 rodadas experimentais |
| Energia | inicial 80, teto 100, recuperação 20/semana | 15–25 recuperação |
| Preparação | inicial 0, teto 100 | ganho 20/estudo, reduz metade após primeiro debate |
| Fundo inicial | `round(70+0.6*partyStrength)` | 70..130, unidade eleitoral abstrata |
| Fundo máximo | 250 | 150–350 |
| Campanha C e debate B | inicial 0, teto 100 cada | não misturar |
| Promessas | 0..3, somente M1 | 1–4 experimental |
| Margem nominal pesquisa | ±3 p.p. | 2–4 |

`partyStrength` é índice independente de 0..100 (`.6*partyPopularityScore + .4*partyInfluence`); apoio eleitoral partidário é uma fração de votos, transformada em score conforme §9.4. Antes de M1 influência=50. Fundo eleitoral não usa o tesouro nacional. Não transportar dinheiro/energia entre campanhas. Congelar apoio inicial e histórico na entrada, não recalcular a partir do mundo congelado. Ações ordinárias não acumulam; avançar sem usar tudo é válido. NPC executa até três ações antes de cada fim de semana; estudo/descanso também consomem slot. No fim de semanas 4/8, debate primeiro, recuperação semanal somente ao iniciar semana seguinte; após semana 8 não recuperar nem agir novamente.

### 9.2 Ações e retornos decrescentes

| Ação | Dinheiro | Energia | Efeito base | Disponibilidade |
|---|---:|---:|---|---|
| Discurso | -10 | -15 | +11 C | P3 |
| Promessa | -5 | -5 | +13 C e compromisso único | M1 |
| Estudo | 0 | -10 | +20 preparação | P3 |
| Arrecadação | +25 | -15 | fundos | P3 |
| Descanso | 0 | +30 | energia | P3 |
| Publicidade | -25 | 0 | +18 C | P3 |

Para discurso, publicidade e promessa: `deltaC = base * 0.82^n`, onde `n` = usos anteriores da **mesma ação nesta campanha**; C limitado a 100; registrar ganho efetivo. Estudo/descanso recuperam até teto; ação sem efeito (já no teto) indisponível. Arrecadação: `round(25*0.90^n)` até o limite de fundo; fundos nunca negativos. Não cobrar ação inválida nem RNG. Promessa exige meta não duplicada (um compromisso por indicador), condição inicial ainda não satisfaz meta e autoridade prevista de chefia. C nunca negativo; apoio percentual vem da apuração, não de somar votos diretamente. Exemplo: discursos 11 + 9,02 + 7,3964 = 27,4164 C; a quarta repetição vale ~6,07 C. Publicidade tem eficiência de energia, mas depende de dinheiro. Descanso compete por slot com campanha.

### 9.3 Debate

Cada debate tem três rodadas com um tema comum (economia, social, instituições; temas habilitados conforme o marco). Catálogo predefinido, sem texto livre. O adversário também escolhe uma resposta válida; não exige simular diálogos combinatórios. A pontuação é um desempenho abstrato, não um juízo sobre ideologia. Para P3, cada rodada seleciona um tema por RNG eleitoral uma vez, salva o contexto e apresenta um modificador de relevância 0,8..1,2 previamente definido por tema/tipo de argumento (visível como dica). Se não houver catálogo temático, usar 1.0 inicialmente.

| Resposta | Energia | Preparação mínima | Pontos base (antes de fatores) |
|---|---:|---:|---:|
| Resposta breve | 0 | 0 | 2 |
| Defender proposta | 12 | 0 | 9 |
| Questionar histórico | 18 | 20 | 12 |
| Apresentar dados | 25 | 60 | 17 |

`gainB = base * relevance * (.75 + .25*prep/100) * repeatFactor`, `repeatFactor = .85^n` para repetição da mesma resposta dentro do debate; acumular em B 0..100. Preparação não é gasta por resposta; decai 50% após debate 1. A alternativa breve existe sempre, inclusive energia zero. Nenhum bônus de atributo fixo para jogador. Para NPC, carisma e competência afetam **escolha** (utilidade), não multiplicador de resultado nesta primeira versão; caso futuramente se adote multiplicador, calibrar simetria competitiva. Preparação é comum a todos. A pontuação de debate não altera C nem popularidade de abertura. Ganhos só acontecem depois de ação confirmada; não sortear repetidamente ao visualizar uma rodada.

### 9.4 Apoio, apuração e pesquisas

Apoio partidário é distribuído entre partidos (total 100%); popularidade pessoal é um índice independente 0..100. Não usar a mesma grandeza como duas entradas. No começo P3, gerar 3–5 partidos com pesos positivos e normalizar; assegurar ao jogador participação inicial viável (15–35% para quatro partidos, ajustar proporcionalmente). Popularidade pessoal inicial 45..65. `partyPopularityScore = c100(50 + (partyShare - 100/nParties)*1.5)`; é um score relativo à média, não percentual de votos. `partyInfluence` não entra novamente na apuração, apenas no fundo e apoio institucional. Para candidato sem histórico H, renormalizar pesos ativos.

```text
weights = { personal:.25, party:.20, campaign:.25, debate:.15, history:.15 }
score_i = max(1, sum(w_k*score_ik)/sum(w_k ativos) - promisePenalty_i)
rawVote_i = 100 * score_i^2 / sum_j(score_j^2)
```

`score_ik` em 0..100. Expoente 2 é hipótese que amplia diferenças de desempenho (sensibilidade 1..2.5); evita que todos fiquem próximos a 25% num campo de quatro. C e B começam zerados para todos; não usar o valor final estimado em nenhuma entrada. Candidato novo sem H redistribui 15% de peso, não recebe nota zero. Comparar candidatos com e sem histórico em cenários simétricos, porque a ausência de H pode favorecer/desfavorecer dependendo de C/B. Piso 1 evita divisão por zero. Não somar margem de erro à apuração final; imprevisibilidade vem de campanha dos adversários, RNG em temas/decisões e pesquisas, não de segunda loteria de votos. Empate em votos **na precisão oficial de 0,01 p.p.**: maior pontuação bruta e depois ID estável. Vencedor por pluralidade em P3 (não exige 50%). M1 tem apuração legislativa e formação parlamentar distinta.

Converter votos em 10.000 pontos-base inteiros com método de maiores restos: calcular quotas, aplicar pisos, distribuir diferença pelos maiores restos e usar ID estável para desempate. Para cadeiras usar total 100 em vez de 10.000. Nunca arredondar cada percentual independentemente e perder soma. Exemplo scores 60/50/40 → 46,75% / 32,47% / 20,78% (arredondamento conservativo). Verificar implementação por teste.

**Pesquisa inicial e semanal:** `poll_i` começa em `rawVote_i`. Para produzir ruído que conserve soma, repetir 2*n pares sorteados de candidatos distintos (com RNG de pesquisa): transferir até 0,75 p.p. de um para outro, limitado por voto disponível e desvio acumulado de cada candidato em relação a rawVote dentro de ±3. Converter a 10.000 pontos-base com maiores restos, erro de arredondamento <= .01 p.p. Guardar pesquisa, não ressortear em UI/save. Isso é margem fictícia nominal, não intervalo estatístico inferencial. Gerar pesquisa inicial, semanas 1..7 após ações/debate aplicável, semana 8 antes de apuração após debate final se a interface exibir última pesquisa. Não ocultar erro sistemático mudando votos após a pesquisa. Apuração independente da estimativa publicada.

### 9.5 Histórico e promessas (M1)

Histórico H de um governante = `c100(50 + .9*(Qend-Qstart) + .8*(stabilityEnd-stabilityStart) - .25*max(0,100*(debtRatioEnd-debtRatioStart)))`. O histórico não inclui aprovação nem C/B; qualidade e estabilidade são correlatas da percepção, portanto medir dupla contagem com ablação (H=0 peso e renormalização). P3 pode usar esta fórmula com estabilidade disponível. Líder sem governo prévio não tem H. Para ministro sem chefia não atribuir automaticamente desempenho nacional. Guardar fotografia de início/fim; não usar evolução em período de oposição. Se não exercer governo por pelo menos 12 meses, considerar H ausente (proposta), mas não apagar histórico anterior válido.

Promessas têm `id`, candidato, mandato elegível, métrica, direção, baseline, meta, prazo e status. Exemplos: desemprego -2 p.p., inflação até 4% se >6%, saúde +5 pontos, educação +5, dívida/PIB -5 p.p., infraestrutura +5 (somente M2). Oferecer somente metas com distância mínima >0 e compatíveis com horizonte e fase. `progress=clamp((actual-baseline)/(goal-baseline),0,1)` funciona em ambas direções. Cumprida >=1 (tolerância .01 na unidade); parcial >=.5; não cumprida abaixo disso. `penalty = min(12, sum(4*(1-progress)))` em pontos de score, não percentuais de voto. Para cumprimento por tolerância, progress=1. Penalidade somente na primeira eleição elegível após mandato, armazenada e consumida atomicamente ao confirmar resultado; não penalizar durante governo. Derrota sem cargo: nenhuma cobrança. Mandato interrompido: antes de 12 meses sem penalidade; após 12 meses, meta proporcional ao tempo efetivo (baseline + delta * fração de mandato, limitado 1), comparar no fim efetivo; esta regra proposta precisa validação M1. Promessas só para chefia no MVP. Não retroagir penalidade quando perdedor volta anos depois de promessa que nunca teve autoridade. Não permitir promessa duplicada, impossível por teto ou já cumprida. Resultado de promessa não concede bônus extra automático além do histórico/ausência de debuff.

### 9.6 Cenários de balanceamento eleitoral

Rodar candidatos idênticos com seeds variadas (IDs alternados); depois estratégias: só discurso, arrecadação+publicidade, estudo+debate, mista, aleatória válida e inativa. Usar mesmas condições e seeds pareadas. Meta provisória: nenhuma estratégia não adaptativa vence >70% das disputas simétricas contra todas as demais; estratégia mista deve superar inativa na maioria dos casos, mas não garantir vitória contra partido forte. Candidato com base menor pode virar com campanha superior; bom mandato não garante reeleição. A análise deve separar vantagem de fundo inicial, força partidária e histórico. Comparar taxa de vitória, C/B médios, energia residual, frequência de cada ação, custo por ponto, diferença de votos e casos de teto. Medir se 24 ações + 6 rodadas continuam divertidas após 3 eleições; se não, ajustar custo/ritmo antes de introduzir delegação futura. Não reduzir oito semanas ou três ações sem revisão do GDD.

## 10. Política e instituições (M1)

### 10.1 Partidos e apoio

Gerar 3–5 partidos por país; ideologias em cinco eixos conforme GDD, 0..100 para coesão, influência, popularidade pessoal. Popularidade partidária persistida como pontos-base total 10.000; não somar apoio positivo sem retirar dos demais. A cada mês, calcular alvos de apoio por score de atuação (50 base, +.3*(popularidade do líder-50), +.2*(coesão-50), + efeitos de governo/oposição limitados ±10) e normalizar scores positivos; mover 5% da diferença para alvo e renormalizar em pontos-base. Esse índice não determina cadeiras atuais; só a eleição legislativa redistribui cadeiras. Líder do partido do jogador permanece mesmo a zero de influência. Popularidade pessoal em oposição aproxima-se de `50 + .4*(100-approvalGov-50) + .3*(partyInfluence-50)` com alpha .10; pronunciamentos válidos podem adicionar até 3 pontos por trimestre e têm cooldown de 90 dias. Não alterar aprovação nacional por mera abertura de menus.

Ideologias NPC/partido inicialmente fixas -100..100. Gerar partido com vetor base; líder/ministros com variação ±20 em eixos, limitados. Valores em extremos não são superiores a outros; nenhum eixo aumenta PIB diretamente. Relação pessoal -100..100 inicia conforme afinidade e Ruído [-20,20], sem confundir afinidade com identidade. Mudanças pontuais por cooperação (+5), ruptura (-15), desacordo relevante (-3), com cooldown por ocorrência; não degradar todas as relações automaticamente.

### 10.2 Votações e coalizão

100 cadeiras; leis 51, reformas 67. Proposta tem vetor ideológico `v` (cada componente -1..1, apenas eixos relevantes), custo/efeito e aprovação institucional. `affinity = .5+.5*weightedMean(ideologyAxis/100 * vAxis)` (se nenhum eixo, .5; pesos não negativos). Relação normalizada `(relationship+100)/200`. `benefit` ∈[0,1] vem de impacto esperado para agenda/eleitorado; começar .5 quando não há cálculo. `coalition` 1 se participante do governo, .5 independente, 0 oposição, salvo compromisso explícito sobre proposta. `supportProbability=c01(.45*affinity+.20*relation+.20*coalition+.15*benefit)`. Coesão aproxima adesão à orientação do líder (não sempre favorável): `leaderStance=1 se supportProbability>=.55 senão 0`; `yesShare = cohesion/100*leaderStance + (1-cohesion/100)*supportProbability`. Para partido do proponente, `leaderStance=1`, influência do líder limita mobilização: `yesShare = (influence/100)*yesShare + (1-influence/100)*supportProbability`. `yesSeats=round(seats*yesShare)`; resto = não favoráveis (sem abstenção separada inicialmente). Proposta não pode ser reapresentada por 90 dias após rejeição. Resultado conhecido por votação, não comprar votos individualmente. Revalidar número de cadeiras e autoridade antes de confirmar. A fórmula é ilustrativa e pode necessitar reduzir efeito de coalizão se maiorias forem impossíveis.

Coalizão: proposta simples de cargos livres + compromisso de política; aceitar se utilidade do partido >= .60, com utilidade `.35*affinity+.25*relation+.25*roleBenefit+.15*policyBenefit`, cada componente 0..1. `roleBenefit=min(1, offeredSeatsInCabinet/max(1, ceil(partySeats/25)))`; `policyBenefit` .5 sem compromisso, 1 se compromisso favorável, 0 se desfavorável. Evitar oferecer ministério inexistente, ocupado sem demissão ou exterior sem competência útil. Um partido só integra uma coalizão de governo. Alterar acordo tem cooldown 90 dias; dissolução quando relação < -40 por 3 meses ou compromisso estrutural explicitamente rompido, não por sorte a cada tick. Parlamento pode rejeitar lei sem automaticamente derrubar Executivo presidencialista.

### 10.3 Regimes e delegação

| Configuração experimental | Eleição | Duração | Legislativo | Regra de permanência |
|---|---|---|---|---|
| Presidencialista | direta por pluralidade; legislativa proporcional separada | 48 meses | 100 cadeiras, 51/67 | mandato fixo; sem impeachment complexo |
| Parlamentarista | legislativa proporcional | 48 meses no máximo | 100 cadeiras | governo investido por maioria de 51; perda de confiança explícita |
| Poder concentrado | direta por pluralidade | 48 meses | 100 cadeiras; ordinárias administrativas dispensam lei quando permitidas | mandato fixo, competição restrita abstrata |

No parlamentarismo, testar formação: partido mais votado tem primeira tentativa de coalizão, demais em ordem de cadeiras/ID; uma rodada de propostas por partido; aceitar quando coalizão soma >=51 e acordo válido. Se falhar, governo interino mantém orçamento e políticas anteriores por 3 meses; após prazo, nova eleição, com player participando se elegível. Limitar repetição de impasse: após duas eleições sem maioria, permitir governo interino até nova votação de confiança a cada 3 meses, com ações administrativas básicas, preservando oposição jogável. Perda de confiança: maioria de 51 votos contrários em votação explícita, aciona tentativa de nova coalizão antes de eleição. Não encerrar partida por derrota ou impedimento. Limite de mandatos: inicialmente ilimitado em todos para reduzir transições; reformas com limite de dois mandatos consecutivos entram somente com regra de substituição de candidato (NPC do partido), jogador permanece líder e pode atuar na oposição/ministério. Para regime concentrado, vantagem de incumbente provisória +5 score antes da normalização apenas se competição restrita; eleição legislativa continua proporcional. Não alterar direito do jogador de concorrer salvo limite de mandato válido. Se regra não criar experiência diferente ou romper caminhos políticos, adiar modelo ao invés de simular incompleto. Estas regras institucionais são propostas novas sujeitas à aprovação antes de M1 (GDD §7.3).

Delegação: direto 0, supervisionado .5, autônomo 1; rotinas sempre automáticas. NPC `competence` 0..100 modifica eficiência de políticas de seu departamento por fator `.85+.30*competence/100` (jogador 1.0, não atributo). Aplicar a um único efeito de desenvolvimento por departamento, não multiplicar orçamento/receita. `ministerGain = autonomy * (.2+.008*ambition) * c01(.5+departmentResult/20)` ponto/mês, com `departmentResult` = variação em índice de desempenho do setor no trimestre (limitado ±10). No mesmo partido, perda de influência do líder = `.35*ministerGain*(1-loyalty/100)`; lealdade derivada `.7*relationNorm+.3*affinity`, em 0..100 após multiplicar por 100. Ministros de outros partidos podem fortalecer seu próprio líder/apoio (pequeno efeito no alvo de apoio, máximo +3 score por trimestre). Não subtrair influência automaticamente só por nomear; ganhos de influência e relações têm limites, e líderes podem recuperar influência por ação política com cooldown. Se não houver resultado de setor mensurável, não criar ganho automático. Controle direto não exige cliques mensais. Supervisão pode ser adiada até ter fila de decisões realmente útil.

## 11. Infraestrutura, tecnologia, defesa (M2)

Reutilizar `improve` da seção 8. Valores de gasto são razões do realizado/referência, com materiais atendidos para infraestrutura. `materialFactor = matCoverage` (1 se demanda zero); multiplicar somente ganho, não manutenção/decaimento. `infraNext=improve(infra,spendInfra,.55,.45,materialFactor*civilFactor)`; modo manter (padrão), expandir (até 1.5× gasto ref) e modernizar (até 2×) são prioridades de alocação orçamentária, não bônus adicionais gratuitos. Capacidade `1+floor(infra/20)` de 1 a 6 slots; reduzir capacidade não cancela rotas em andamento, mas impede iniciar/renovar até caber. Em P2–M1 esse índice é fixo, usado na produtividade inicial, sem ações de melhoria.

Pesquisa: dividir o orçamento de ciência em três frações que somam 1 (padrão .45/.35/.20). `researchFunding_k = clamp(spendScience * share_k / referenceShare_k,0,2)`; cada área recebe somente sua parcela. `educationFactor=.75+.005*edu`. `techNext_k=improve(tech_k,researchFunding_k,.42,.32,educationFactor)`; não converter tecnologia em renda direta. Nível de educação aumenta eficiência uma vez, não multiplicar cada estágio adicional. Defesa: `capacityNext=improve(capacity,spendDefense,.40,.35)`; `militaryPower=.7*capacity+.3*techMil` (sem prontidão no MVP). Não criar influência que concede benefícios inexistentes; mostrar poder militar e registrar evolução. A influência diplomática efetiva pertence à expansão. Manter custo de oportunidade no orçamento; se defesa parecer ação morta no MVP, deixar controle passivo até expansão, não inventar recompensa econômica.

Em todos os índices, investimentos proporcionais ao PIB permitem evolução semelhante de países com tamanho diferente, mas nível inicial, população, produtividade e capacidade fiscal geram trajetórias distintas. A ausência de material impede ganho de infraestrutura; não deixar material negativo nem gastar duas vezes. Ganhos abaixo de .01 podem ser exibidos como tendência, sem arredondar internamente.

## 12. Rotas comerciais (M2)

Não existe mercado global nem tratado formal. Distância axial entre capitais `d=(abs(dq)+abs(dr)+abs(dq+dr))/2`; rota pode cruzar mar sem pathfinding. Duração fixa por ciclo `days=clamp(30+5*d,45,150)`; não mudar ETA no meio da viagem. Uma rota ocupa um slot da origem; destino recebe benefícios, mas não ocupa slot (limitar exposição por capacidade real de fornecimento e teto de renda). Uma rota por par ordenado e tipo; recíprocas físicas só se forem fluxos efetivamente distintos; proibir origem=destino. Cada rota tem `routeId`, `cycleId`, origem/destino, tipo, preço/quantidade estimados, data inicial/final, estado, opção renovar e razão de interrupção. Não acumular rendimento por dia além da conclusão.

### 12.1 Transferências físicas

Fixar oferta de referência com dados de criação: `durationMonths=days/30`, `exportableMonthly=max(0,productionForecast-needForecast)`, `wanted = min(.30*originNeed*durationMonths, .50*exportableMonthly*durationMonths, .5*originStorageCap)` (se necessidade zero não criar rota física). Oferta é previsão, não garantia. Preço unitário fixo em UM (constante real): alimento 2.000.000 UM/unidade (0,002 B), material 3.000.000 UM/unidade (0,003 B). Ajustar magnitude em comparação com receita tributária; não implementar preço dinâmico. Custo estimado visível. Na entrega, calcular estoque do fornecedor protegido `protected=min(stock, forecastNextMonthNeed)`, exportável `max(0,stock-protected)`. Quantidade entregue = mínimo entre wanted, exportável, espaço de reserva do comprador e poder de compra (`cash/price`), arredondado para baixo em milésimos. Se zero, encerrar sem custo e mostrar motivo; se parcial, cobrar apenas quantidade entregue. Sem crédito novo automático para comércio. Atualização atômica: estoque comprador +q; fornecedor -q; tesouro comprador -valor; fornecedor +valor. O benefício do destino é a receita pela venda (não ganho financeiro adicional). Não contar uma compra como consumo instantâneo, nem a venda como produção. Não permitir revenda lucrativa do mesmo recurso com preço fixo; ela não cria excedente nacional. Renovação revalida slot, saldo, previsão de excedente e nova duração/quantidade. Não garantir compra se estoque mudou; UI distingue retorno previsto do realizado.

### 12.2 Rotas econômicas

São **fontes abstratas de valor de intercâmbio**, não transferências do tesouro do parceiro. Para cada rota, `monthlyValue=.005*min(Yorigin,Ydest)/12 * (.75+.005*infraOrigin) * (.75+.005*infraDest)`, com Y anual em B. `totalValue=monthlyValue*days/30`; origem recebe 70%, destino 30% (soma exata após arredondamento). Fonte explícita de dinheiro de jogo, não debitar e creditar o mesmo valor duas vezes. Rendimento de cada país por dia tem teto nacional: receita total de rotas econômicas em cada ano até 1% do PIB de abertura daquele ano, considerando ambas as pontas; em caso de teto, reduzir o total proporcionalmente ao espaço restante de ambos, preservando split 70/30. Guardar acumulador anual; não reiniciar por troca de governo ou save. Custos de abertura não recorrentes ficam fora do MVP; a limitação de slots, teto de receita e alternativas físicas já fornecem custo de oportunidade. Não adicionar receita das rotas ao cálculo de crescimento ou impostos no mesmo mês. Se a rota econômica dominar, reduzir .005 e não inventar custo de manutenção arbitrário antes de medir.

Exemplo: dois países com PIB de 240 B, infraestrutura 50 cada, duração 60 dias → total 0,20 B; origem 0,14 e destino 0,06. Origem ganharia 0,07 B/mês em média versus 5 B/mês de impostos no exemplo fiscal. O comércio é deliberadamente complementar, não principal fonte de orçamento. Testar se vale a pena escolher uma rota de recursos em crise em vez de acumular dinheiro. Bônus de acordos comerciais formais é futuro, conforme GDD. Sem moeda diplomática nem sanções neste marco.

### 12.3 Concorrência e invariantes

Vencimentos do mesmo dia são serializados em ordem rotativa determinística (dia lógico + IDs) para reduzir vantagem permanente; revalidar cada entrega. Não prometer o mesmo estoque a duas rotas como se estivesse reservado; entregar parcial se necessário. Guardar receipt `routeId:cycleId` após conclusão atômica; mesma conclusão novamente é no-op sem RNG. Renovação usa novo ciclo e novo ETA; falha não repete cobrança. Em save mid-route, o relógio congela na campanha, retoma progresso original. Teste contábil: duas rotas querem 80 cada, fornecedor tem 150 unidades, demanda protegida 50: total transferido <=100, estoque final >=50, destinos recebem o mesmo total que fornecedor perdeu. Exemplo de fluxo financeiro: 50 alimentos × 0,002 B = 0,1 B, débito e crédito idênticos; não pagar bônus adicional para fornecedor.

## 13. Utility AI e comportamento autônomo

Método inspirado nas referências [R5], aplicado exclusivamente ao mundo fictício. Usar mesmo catálogo de ações e regras de autoridade que jogador. Não usar modelo generativo, machine learning, planejamento de árvore gigante nem simulação profunda de futuro. A IA pode estimar um efeito simples por ação a partir de estado atual, sem mutação nem sorteio. A pontuação deve permanecer explicável.

### 13.1 Normalização e decisão

- `urgency`: necessidade de agir (0..1), função de indicadores relevantes. Ex.: déficit alimentar `c01((.98-foodCoverage)/.35)`, inflação alta `c01((pi-4)/10)`, desemprego `c01((u-6)/12)`, dívida `c01((debtRatio-.60)/.70)`; não usar urgência de desemprego para ações sem efeito sobre emprego.
- `benefit`: efeito esperado da ação em relação à necessidade, 0..1, inicialmente constante definida no catálogo por magnitude e direção (ex.: reduzir juros em crise de emprego .7 se inflação baixa, .3 se alta).
- `affinity`: compatibilidade com perfil ideológico `0.5+0.5*mean(axis/100*actionVector)`; neutralidade .5 quando sem vetor. Pesos de eixos relevantes somente.
- `objective`: compatibilidade com até dois objetivos, .5 se neutra; 1 se promove objetivo, 0 se contradiz. Antes de M3 usar apenas uma prioridade de necessidade; não criar campo sem efeito.
- `cost`: penalidade 0..1 relativa à disponibilidade financeira/energia, efeitos negativos e risco. Uma ação proibida não recebe score; validar antes. Ex.: política expansionista durante pressão fiscal alta aumenta custo.
- `pragmatism` `p` de 0..1; redistribuir pesos para urgência conforme p.

```text
U = c01((.25+.20*p)*urgency + .25*benefit + (.25-.20*p)*affinity
        + .15*objective + .10*(1-cost))
```

Soma dos pesos 1. `noAction` score `clamp(.60-.35*maxUrgency,.20,.60)`; impede alterar políticas só porque há ação válida. Se todas as alternativas pontuam abaixo de noAction, manter. Senão, escolher dentre top 3 ações válidas com score >= noAction e >=0.65*topScore, por peso `U^3`; incluir noAction se preencher esses critérios. Ordenar candidatos por score e ID; PRNG somente na escolha efetiva. Não dar vantagem de execução a NPC por ser autônomo. Valores provisórios; nunca usar seleção ponderada para permitir ação inválida. Registrar fatores, pesos, candidatos excluídos, escolha e resultado. Exemplo p=.5, urgência .8, benefício .7, afinidade .6, objetivo .5, custo .2 → U=.70. Verificar numericamente.

### 13.2 Catálogo inicial P2

| Ação candidata | Condição para avaliar | Benefício base / risco |
|---|---|---|
| aumentar imposto 2 p.p. | déficit >0 ou dívida >.7 PIB | fiscal .8; custo em desemprego/crescimento |
| reduzir imposto 2 p.p. | superávit ou tesouro >.05 PIB, desemprego >8 | crescimento .7; custo fiscal |
| reduzir gasto 2 p.p. | dívida >.7 ou corte forçado | fiscal .8; custo social |
| aumentar gasto 2 p.p. | financiamento disponível, saúde/educação abaixo de 55 | social .7; custo dívida |
| aumentar juros 1 p.p. | inflação >5 | inflação .8; custo crescimento |
| reduzir juros 1 p.p. | desemprego >9, inflação <8 | emprego .7; custo inflação |
| alternar orientação econômica | política sem cooldown e necessidade distinta | urgência relevante; custo trade-off |
| manter | sempre | score especial acima |

Respeitar limites e cooldown da seção 7, comando válido mesmo para candidato que já atingiu limite (mas não gerar ação sem alteração). `maxUrgency` usa maior urgência do escopo do papel. Carisma, competência, diplomacia, ambição e pragmatismo são NPC-only; usar competência no departamento a partir de M1, carisma para preferência por discurso, competência por estudo/dados, ambição por assumir cargos, pragmatismo na fórmula. Diplomacia passa a influenciar coalizão (proposta: +.05*(diplomacy/100-.5) em utility de ofertas válidas; não muda regra de autoridade). Não habilitar atributos apenas decorativos antes do marco correspondente. Política social/institucional/diplomática do perfil só recebe peso quando há ação representada.

### 13.3 Frequência e campanha

P2: uma decisão estratégica por governante por mês; M1 pode chegar a três por governante e uma por ministro por mês, mas começa em 1/1. Reavaliar orçamento e taxa trimestralmente, objetivos semestralmente ou crise nova; resposta a evento conforme evento; políticas vigentes continuam automaticamente. Revalidar ações concorrentes. Campanha: usar utility para ações válidas, incluir planejamento curto de energia/fundo (em semanas 3/4 e 7/8, priorizar energia suficiente para pelo menos duas respostas de 12; preparação alvo 60; estudo se ainda houver energia e slot). Ganho eleitoral marginal com retornos decrescentes é benefício; fundo baixo aumenta urgência de arrecadar; energia baixa aumenta urgência de descansar. NPC não vê resultados ocultos futuros nem usa RNG de pesquisa para prever sorteios. Eleições estrangeiras em lote usam mesmas regras, sem congelar mundo. Testar se estratégia de fundos infinitos ou estudo inútil domina; registrar ações escolhidas por semana. Não simular diplomacia avançada neste motor até expansão.

## 14. Eventos e modificadores (M3)

Catálogo pequeno, reuso de comandos existentes. `eventId`, tipo, origem, país, mês/dia inicial, fim, severidade, cooldown, status e efeitos. Evento ativo por par `(tipo,país)`; rearmar apenas após condição de recuperação ou cooldown, o que for mais tarde. Efeitos já representados nas equações não são cobrados novamente por evento emergente; notícia explica o estado. Choques políticos específicos (ex.: escândalo) podem afetar aprovação uma vez, limite ±4 por mês. Pausa crítica não gera efeito adicional.

| Evento | Gatilho proposto | Recuperação / duração | Efeito adicional |
|---|---|---|---|
| Escassez | cobertura <.8 por 3 meses | >.9 por 2 meses, cooldown 6m | notícia/pausa; nenhum débito adicional |
| Recessão | crescimento anualizado <0 por 3 meses | >1 por 3 meses, cooldown 6m | notícia |
| Crise fiscal | funding <.8 ou juros não pagos por 2 meses | funding >=.95 e juros pagos por 3 meses, cooldown 6m | notícia/pausa |
| Protesto | qualidade <40 e estabilidade <40 por 3 meses | estabilidade >50 por 3 meses, cooldown 6m | notificação; sem duplicar queda de qualidade |
| Ruptura | condições da seção 10.2 | novo acordo válido | remover coalizão uma vez |
| Renúncia | relação ministro-governante <-50 por 3 meses | substituição; cooldown 6m por personagem | cargo vago, rotinas básicas mantidas |
| Expansão | crescimento >4% por 6 meses | <=3%, cooldown 12m | notícia positiva |
| Seca | país com campos, probabilidade .005/mês | 3 meses, cooldown 12m | multiplicador alimentar .60 |
| Colheita excepcional | país com campos, .005/mês | 2 meses, cooldown 12m | multiplicador alimentar 1.25 |
| Surto | .003/mês | 3 meses, cooldown 12m | -20% eficiência de saúde, não população individual |
| Inundação | terra suficiente, .003/mês | efeito imediato, cooldown 12m | -3 infraestrutura, limitado ao valor disponível |
| Escândalo | .004/mês, governante em cargo | efeito único, cooldown 12m | -4 aprovação |
| Descoberta | techProd >=40, .003/mês | imediato, cooldown 12m | +2 techProd, teto 100 |
| Rota concluída | ETA atingido | uma vez por cycleId | lançamento conforme §12 |
| Eleição | data programada | conforme fase | campanha isolada ou automática |

Probabilidades por país/mês, não por frame. Em 8 países × 12 meses, p=.005 implica 0,48 ocorrências esperadas/ano antes de elegibilidade/cooldown; calibrar frequência total, não só evento isolado. Se múltiplos eventos aleatórios sorteados para o mesmo país/mês, aceitar no máximo um, por prioridade estável/sorteio explícito, logar rejeição. Multiplicadores com limite global, duração explícita. Evento de descoberta e inundação só se M2 ativo. Efeitos imediatos de índice contabilizados antes do snapshot do próximo fechamento, ou explicitamente na fase de evento; não aplicar ganho novamente ao expirar. Não fazer evento surpresa remover automaticamente todo tesouro, acabar com partida ou alterar fronteiras. Oferecer respostas mediante ações já implementadas, não opções de texto que prometem efeitos sem handler.

## 15. Relatório ideológico e de governo (M3)

Cada ação efetivamente aplicada tem vetor de eixos -1..1 e peso (ordinária 1, estrutural 3, medida temporária .5). Só registrar decisão deliberada do jogador; autor, data, status de execução, mandato e efeito. Medida rejeitada = intenção não implementada, peso 0 no perfil; exibir separadamente. Ações delegadas não são automaticamente atribuídas. Não somar a mesma política recorrente a cada mês; registrar uma vez por decisão e, se posteriormente revogada, registrar reversão distinta com peso apropriado. Limitar spam pela regra de cooldown. Exemplos: aumento de provisão pública = vetor bem-estar +1, economia -0.3; ampliação de autoridade executiva = instituições +1; privatização futura = economia +1. Os vetores são escolhas de design do universo fictício, não classificação científica.

`axisScore=100*sum(weight*vectorAxis)/sum(weight)` considerando apenas ações que afetam aquele eixo; eixo sem evidência ou peso total <2 → “evidência insuficiente”. Eixo calculado entre -100..100. Faixas ilustrativas: <=-40 tendência ao polo negativo; >=40 ao positivo; entre -40/40 “misto/moderado nas ações registradas”. Relatório indica número de ações e exemplos. Evitar classificar a pessoa real ou usar rótulo ideológico rígido; síntese do mandato fictício por eixos. Qualidade do governo aparece em painel separado (PIB real, dívida/PIB, desemprego, inflação, população, qualidade, estabilidade, aprovação, promessas). Mostrar valores início/fim, duração e acontecimentos relevantes. Não confundir variação nominal com real. Não atribuir efeitos nacionais de eventos aleatórios ao jogador como decisões ideológicas.

## 16. Plano de validação experimental

### 16.1 Pirâmide de testes e gates

| Camada | Casos obrigatórios | Ferramenta |
|---|---|---|
| Unidade | conversões, step, normalização, maiores restos, contabilidade, payoff, cooldown, fórmula em extremos | Vitest |
| Propriedades | valores aleatórios válidos, invariantes, permutação de ordem, conservação, comandos inválidos sem mutação/RNG | Vitest; fast-check opcional como devDependency |
| Integração | fechamento mundial, save/load, campanha congelada, derrota, rotas concorrentes, troca de governo | Vitest |
| Simulação headless | seeds e estratégias, 10/50/100 anos, ablações, sweeps | script TS usando engine real |
| Playtest | UX, percepção de justiça, ritmo, decisões interessantes | humano; logs e anotações |

Nunca substituir teste de integração por reimplementação das fórmulas em outro script. O ensaio da seção 17 é uma verificação inicial independente, não substitui o engine. A implementação deve fazer testes dourados com entradas/saídas conhecidas, e depois usar o motor real para simular. Guardar a menor sequência que reproduz erro, seed/path do fast-check se usado, rulesVersion e estado antes/depois. Testes gerativos devem cobrir extremos e não só médias.

**Invariantes (falha bloqueante):** nenhum NaN/Infinity, inteiro monetário seguro, população/PIB positivos, dívida/estoque/tesouro >=0, transferência conservativa, cadeiras 100, votos 10.000 pontos-base, energia e fundo válidos, fronteiras fixas, campanha não avança data mundial, entrega/eleição/penalidade aplicada uma vez, ações inválidas sem efeitos, saves reproduzem continuação, UI não muta motor. Não exigir dívida/PIB <=150% se PIB caiu: limite de emissão, não de saldo. Não exigir que todo país cresça nem que todo mandato seja vitorioso.

### 16.2 Experimentos por etapa

- P1: 100 seeds fixas (0..99) e casos extremos de água; contar rejeições/tentativas. Meta: 100/100 geram mundo válido dentro do limite antes de liberar UI. Registrar seed rejeitada e causa.
- P2: 20 seeds × 10 anos no smoke; 100 seeds × 50 anos na revisão; 20 seeds × 100 anos para estresse. Se desempenho permitir, ampliar. Comparar políticas estáticas e IA simples; começar sem eventos aleatórios.
- P3: no mínimo 100 disputas por par de estratégias (simétricas e assimétricas), com IDs/seed alternados. Campanha com zero energia/fundo, empate, novo candidato, derrota, salvamento em cada fase. Verificar cota de ações e ausência de bloqueio. Rodar sem React.
- M1: coalizão com/sem maioria, baixa coesão, parlamentarismo em impasse, reeleição, mandato interrompido, debuff consumido uma vez, ministério sem autoridade. Testar partidos e pessoas distintos.
- M2: reserva vazia, rotas simultâneas, destino sem estoque, redução de slots, teto de renda, preço quantizado, renovação, pausa eleitoral no ETA. Repetir 50/100 anos com comércio.
- M3: mesmos cenários com eventos, frequência, recuperação e não duplicação; regressão final em todas as seeds de referência.

### 16.3 Métricas (alvos exploratórios, não garantias)

| Métrica | Alvo / alerta provisório |
|---|---|
| Estados inválidos e duplicações | 0 em qualquer cenário |
| Saturação de índice nos limites | alerta se >10% dos país-meses em teto/piso sem crise planejada |
| Crescimento persistente | alerta se PIB real per capita >10× em 50 anos no cenário base; investigar causa |
| Crise fiscal contínua | alerta se corte forçado por >24 meses em cenário base; verificar recuperação ativa |
| Cobertura alimentar | cenário base: mediana >90%, alertar país <50% por 12 meses sem choque |
| Recuperação de choque | ao remover choque, política de recuperação deve melhorar pelo menos um indicador em 12 meses; avaliar todos os trade-offs |
| Eleições | jogador ativo pode ganhar e perder; estratégia inativa não domina; relatório de estratégias conforme §9.6 |
| IA | ações inválidas executadas = 0; repetição extrema/cooldown violado = 0; observar diversidade de decisões |
| Comércio | estoque físico conservado, limite de fonte monetária respeitado, lucro por slot não domina todas as rotas |
| Eventos | registrar taxa anual e duração; alerta >1 pausa crítica por mês de jogo em cenário normal |
| Desempenho | medir ms/tick, p50/p95, tempo de geração e tamanho de save; nenhuma meta numérica antes de medir em máquina real |

Não usar indicadores agregados para esconder um país inviável. Guardar mínimo/máximo, mediana, p10/p90 por país e por horizonte. Metas são hipóteses; revisar com evidência, não declarar equilibrado por cumprir um número arbitrário.

### 16.4 Sensibilidade e estratégias de controle

Utilizar as mesmas seeds e condições iniciais em variantes, mudar um grupo de parâmetros por vez. Base; -20%/+20% dos coeficientes de crescimento, convergência, inflação, alimentação, manutenção, resposta da aprovação, ganho de campanha, multiplicador de repetição, expoente de voto, custo comercial, utilidade IA. Depois testar combinações (ex.: crescimento e juros; produção e população; campanha e peso do histórico). Se usar aleatoriedade diferente, registrar. Não comparar uma seed boa com uma seed ruim e atribuir diferença ao parâmetro. Fazer ablação de cada feedback para verificar causalidade. Variar estratégias: sem ação, austeridade contínua, estímulo contínuo, investimento social, tecnologia, adaptativa e aleatória válida. Preferir um conjunto pequeno de estratégias a centenas de combinações antes de ter motor.

| Cenário sintético | Estado inicial / intervenção | Resultado esperado, não número obrigatório |
|---|---|---|
| Base | PIB 240 B, P20m, alimentos 240/200, dívida 120 B, caixa 12 B | estabilidade relativa, nenhum erro |
| Seca | produção ×.6 por 6 meses | cobertura menor; inflação sobe e qualidade cai; recuperação após fim |
| Fiscal | dívida perto/acima de limite, caixa 0, imposto .10 | corte/juros não pagos registrados; elevar tributo e reduzir gasto pode recuperar, dívida não some |
| Desemprego | 18%, inflação 4%, política neutra | estímulo/juros menores têm benefício e custo; efeitos graduais |
| Desenvolvimento | saúde/educação 25, orçamento financiado | índice melhora lentamente, não excede 100 |
| Tecnologia | nível 95 e gasto 2× | retornos decrescentes, sem crescimento linear infinito |
| Eleição | quatro candidatos iguais, comparar estratégias | simetria sem vantagem sistemática de ID; vantagem inicial não garante vitória |
| Comércio | duas entregas concorrentes | soma física preservada, entrega parcial sem dívida implícita |

### 16.5 Runner e governança

Proposta de scripts após P2: `npm run sim -- --seeds 0:19 --years 10 --profile baseline --strategy ai`; `npm run sim:compare -- --profile base --variant growth-low --seeds 0:99 --years 50`. Nomes de comandos são especificação, ainda não existem no repo. Exportar CSV com `rulesVersion,seed,scenario,month,countryId,gdp,pop,foodCoverage,treasury,debt,unpaidInterest,funding,inflation,unemployment,quality,approval,stability,...` e JSON de metadados/ações. Evitar guardar snapshots diários completos; registrar mensal e eventos. Resumo: p50/p90, extremos, primeiro erro e seed. Não versionar saídas gigantes; versionar configurações, pequenas fixtures e relatórios resumidos.

Cada alteração de balanceamento exige registro: hipótese, parâmetro antigo/novo, versão, seeds/horizonte/estratégias, métricas antes/depois, efeitos adversos, decisão (manter/reverter), notas de partida manual. Não ajustar múltiplos parâmetros sem registrar; não calibrar exclusivamente para seeds de teste (reservar 20 seeds inéditas como validação final). Revisar este documento em P2, P3, M1, M2 e M3. Se teste falhar, corrigir primeiro a causa, não ampliar limites às cegas.

## 17. Verificação numérica preliminar — realizada nesta elaboração

Executei uma transcrição independente em Python de um subconjunto das fórmulas mensais de P2 (finanças, crescimento, inflação, desemprego, população e índices sociais), sem engine TypeScript, IA, comércio, PRNG, eventos completos, quantização em kUM ou interface. Usou um país sintético com PIB 240 B, 20 milhões de habitantes, produção alimentar 240 unidades/mês, educação/saúde/infraestrutura/tecnologia produtiva 50, inflação 4%, desemprego 8%, crescimento 2% a.a. e taxa populacional .7% a.a. Orçamento distribuído nas proporções de referência, política econômica neutra, juros de política 5%. Os três cenários são determinísticos. Os testes verificaram finitude, PIB/população positivos, caixa/dívida não negativos e limite de nova emissão, usando tolerância de ponto flutuante. Resultados do ensaio reduzido, não do futuro jogo completo:

| Cenário / momento | PIB real (B) | Pop. (milhões) | Dívida/PIB | Inflação | Desemprego | Cobertura alimentar | Gasto operacional financiado |
|---|---:|---:|---:|---:|---:|---:|---:|
| Base, 12 meses | 248,54 | 20,14 | 48,28% | 4,71% | 6,48% | 100% | 100% |
| Base, 10 anos | 343,54 | 21,49 | 40,40% | 4,50% | 6,71% | 100% | 100% |
| Base, 50 anos | 770,56 | 28,09 | 32,44% | 6,00% | 9,54% | 85,48% | 100% |
| Base, 100 anos | 880,01 | 33,68 | 115,85% | 7,75% | 11,88% | 71,28% | 100% |
| Seca, mês 6 | 242,66 | 20,05 | 49,45% | 8,17% | 8,87% | 71,85% | 100% |
| Seca encerrada, mês 12 | 246,67 | 20,14 | 48,65% | 5,21% | 7,26% | 100% | 100% |
| Fiscal crítico, mês 1 | 240,46 | 20,01 | 149,71% | 4,51% | 7,94% | 100% | 0% |
| Fiscal após ajuste, mês 12 | 245,38 | 20,14 | 146,28% | 4,08% | 8,15% | 100% | 100% |
| Fiscal após ajuste, ano 10 | 290,25 | 21,36 | 15,71% | 4,09% | 7,73% | 100% | 100% |

Base: imposto .25, orçamento .24, caixa 12 B, dívida 120 B, sem mudanças. Seca: mesmos parâmetros, multiplicador .60 nos seis primeiros meses. Fiscal: caixa zero, dívida 360 B, imposto .10 e orçamento .24 por seis meses; do mês 7 em diante imposto .40 e orçamento .15. Cobertura e financiamento correspondem aos fluxos do período; dívida/PIB usa saldos de fechamento. A recuperação fiscal tem custo social: saúde e educação recebem menos verba e desemprego inicialmente cresce. Não interpretar recuperação fiscal como estratégia universalmente superior.

**Achados:**

- O ensaio terminou sem violação das assertivas. As três contas fiscais reproduziram caixa 11,7/dívida 120; caixa 0/dívida 120,3; e caixa 0/dívida 360 com 0,7 B de juros não pagos, respectivamente.
- A seca aumenta a inflação gradualmente e a cobertura recupera após o choque. A recuperação fiscal é possível sem apagar dívida anterior.
- O cenário base fica com caixa zero antes do décimo ano e acumula dívida expressiva no horizonte de 100 anos. A política estática de orçamento .24 e imposto .25 não cobre juros persistentemente. Testar orçamento inicial .22 e/ou resposta fiscal da IA; comparar com .24 antes de escolher. Não chamar os valores atuais de equilíbrio.
- A produção fixa de P2 não acompanha população no longo prazo. O déficit secular evidencia a necessidade de testar comércio e tecnologia em M2, ou ajustar a sensibilidade da demografia à cobertura em P2. Não esconder problema com alimentos gratuitos. O cenário base representa ausência de decisão, não IA adaptativa.
- Confirmei a conta de Utility AI (.70) e a distribuição de votos dos scores 60/50/40 (4.675, 3.247, 2.078 pontos-base; total 10.000). Não executei campanhas completas, gerador de mapa, testes concorrentes ou múltiplas seeds nesta elaboração.

**Consequência:** esta calibração é candidata, não aceite de P2. Reproduzir cenários com engine TS e quantização, adicionar estratégia adaptativa e verificar recuperação. Equilíbrio eleitoral e diversão seguem não verificados.

## 18. Decisões pendentes e prioridades

| Prioridade | Decisão a validar | Marco |
|---|---|---|
| Alta | Cobertura inicial e demografia sem comércio | P1/P2 |
| Alta | Orçamento inicial, dívida e tratamento de juros não pagos | P2 |
| Alta | Convergência de PIB per capita e inflação | P2 |
| Alta | Pesos eleitorais, retorno decrescente, expoente e efeito do histórico | P3 |
| Alta | Regimes, autoridade e limite de mandatos | M1 |
| Média | Promessas interrompidas e influência de ministros | M1 |
| Alta | Reservas, preço e benefício por slot de comércio | M2 |
| Média | Manutenção tecnológica e utilidade de defesa | M2 |
| Média | Frequência de crises, relatórios e ritmo de partida | M3 |

Diplomacia formal, sanções, guerra, negociação territorial não recebem coeficientes aqui. Não criar ações fictícias indisponíveis para satisfazer este documento. Se um sistema não apresentar valor de jogabilidade, simplificar antes de sofisticar sua matemática. Teste de longa duração prova propriedades, não diversão.

## 19. Fontes externas consultadas

- **[R1] Positech Games — Democracy 4, Modding.** https://www.positech.co.uk/democracy4/modding.html ; políticas: https://www.positech.co.uk/democracy4/mod_policies.html ; variáveis: https://www.positech.co.uk/democracy4/mod_simulation.html ; eventos: https://www.positech.co.uk/democracy4/mod_events.html . Documentação oficial, efeitos, custos e inércia.
- **[R2] Joris Dormans — Simulating Mechanics to Study Emergence in Games.** https://research.hva.nl/en/publications/simulating-mechanics-to-study-emergence-in-games/ . Registro acadêmico e descrição do método Machinations; complemento https://machinations.io/why-machinations .
- **[R3] Freeciv — repositório público.** https://github.com/freeciv/freeciv ; arquivos de configuração: https://github.com/freeciv/freeciv/blob/main/data/classic/actions.ruleset e https://github.com/freeciv/freeciv/blob/main/data/classic/effects.ruleset . Estrutura de regras, não fonte dos coeficientes.
- **[R4] OpenTTD — Manual, Cargo income.** https://wiki.openttd.org/en/Manual/Game%20Mechanics/Cargo%20income ; repositório https://github.com/OpenTTD/OpenTTD . Referência de rendimento relacionado à duração/quantidade.
- **[R5] Kevin Dill e Dave Mark — Improving AI Decision Modeling Through Utility Theory.** https://www.gdcvault.com/play/1012841/Improving-AI-Decision-Modeling-Through ; coleção Game AI Pro https://www.gameaipro.com/ . Pontuações deste documento são próprias.
- **[R6] NetLogo — BehaviorSpace.** https://docs.netlogo.org/behaviorspace . Experimentos repetíveis e varredura paramétrica.
- **[R7] fast-check — Introdução e testes baseados em modelos.** https://fast-check.dev/docs/introduction ; https://fast-check.dev/docs/advanced/model-based-testing/ . Propriedades, seed e replay.

Consulta em 2026-12-08. Links de branches/documentação podem evoluir; para reutilizar código, fixar commit/tag e verificar licença. Não foi feita auditoria completa de repositórios nem reprodução de suas simulações. Fórmulas e resultados do ensaio são específicos de nosso modelo fictício.
