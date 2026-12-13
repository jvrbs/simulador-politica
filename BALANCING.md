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

Na P2-01, a moeda universal fictícia se chama provisoriamente **Lúmen** (plural **lúmens**, sigla **LM**). A representação interna continua em milhares da unidade monetária. LM 1 bilhão equivale a 1.000.000 de unidades internas. Um país de 20 milhões de pessoas com PIB per capita de LM 12.000 tem PIB anual de LM 240 bilhões, armazenado como `240_000_000`. O nome é ajustável independentemente da escala.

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

A configuração efetiva é copiada para `GameState.config.balance`. A P2-05 usa `balanceVersion: 4`, com os parâmetros fiscais em `balance.fiscal` e os coeficientes de evolução e orientação em `balance.evolution`. As regras 5 introduziram o catálogo e a orientação. As regras 6 acrescentam a decisão autônoma e identificam os parâmetros fixos aplicados em `config/utilityAi.ts`. A inicialização mantém `initializationVersion: 2`, os valores padrão da P2-02 e a sequência de sorteios. A geração geográfica conserva seus perfis e versões.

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

A direção aprovada é dificuldade econômica moderada, com condições equilibradas, vantagens e dificuldades diferentes entre países e caminhos de recuperação para crises futuras. Os coeficientes abaixo são experimentais. A simulação agrega por país e usa uma única moeda fictícia. A evolução econômica mensal começa em tarefas posteriores.

A geografia é gerada e validada primeiro. Cada país tem uma subseed `JSON.stringify(['national-initialization', 1, seedOriginal, countryId])`. A versão do domínio aleatório permanece em 1 para preservar os sorteios da P2-01. A ordem dos sorteios é D, infraestrutura, tecnologia produtiva, civil e militar, saúde, educação, igualdade, densidade, variação da renda, inflação, desemprego, dívida, tesouro, aprovação e estabilidade. D usa inteiro inclusivo. Variáveis reais usam intervalos semiabertos, com limites iguais representando um valor fixo. O PRNG de simulação conserva a subseed da P1. A restauração lê os campos salvos e reavalia somente as projeções.

| Parâmetro inicial | Unidade | Padrão | Domínio de configuração e finalidade |
| --- | --- | ---: | --- |
| Desenvolvimento latente D | índice inteiro | 30 a 70 | 0 a 100, associa renda, infraestrutura, tecnologia e serviços |
| Variação de infraestrutura / tecnologias | pontos de índice | ±10 / ±15 | amplitude 0 a 100, heterogeneidade com índices limitados a 0–100 |
| Variação de saúde / educação | pontos de índice | ±8 / ±8 | amplitude 0 a 100, serviços iniciais associados a D |
| Igualdade / aprovação / estabilidade | índice | 40–65 / 45–65 / 55–80 | 0 a 100 |
| Densidade antes do limite alimentar | milhões de pessoas por hexágono terrestre | 0,25–0,50 | 0,01 a 1, determina população antes do limite de capacidade. A faixa 0,35–0,75 serve de comparação |
| Cobertura mínima inicial | fração | 0,85 | 0,85 a 1, limita a população pela capacidade natural |
| Renda base / incremento por D / variação | LM por pessoa / por ponto de D / por pessoa | 5.000 / 250 / ±1.500 | respectivamente 1.000–100.000, 0–500 e 0–10.000 de amplitude, com renda mínima calculada de pelo menos LM 1 |
| Crescimento do PIB / da população | p.p. a.a. | 2 / 0,7 | −8 a 8 / −2 a 2,5 |
| Inflação / desemprego | p.p. | 3–7 / 5–12 | −2 a 30, anualizada / 2 a 30 |
| Dívida / tesouro iniciais | fração do PIB anual | 0,20–0,65 / 0,03–0,06 | sorteios de 0 a 1, usados uma vez para calcular saldos inteiros |
| Tributos / orçamento autorizado | fração do PIB anual | 0,25 / 0,22 | 0,05–0,50 / 0,08–0,40. O perfil alternativo usa 0,24, também referência de financiamento de serviços |
| Juros de política | p.p. a.a. | 5 | 0 a 20 |
| Economia / social / manutenção | fração do orçamento | 0,20 / 0,35 / 0,45 | cada parcela em 0 a 1, soma 1 com tolerância de 10⁻¹² |
| Saúde / educação / proteção | fração da verba social | 0,45 / 0,45 / 0,10 | cada parcela em 0 a 1, mesma tolerância de soma |

Sejam `F` campos, `W` florestas, `M` montanhas e `L` a área terrestre. A produtividade é `clamp(0.70 + 0.004*infra + 0.006*techProd, 0.70, 1.70)`. A população-alvo em milhões é `min(L × U[0.25, 0.50), F × produtividade / 0.85)`. O motor arredonda a meta por densidade à pessoa mais próxima e aplica o teto de capacidade contínua arredondado para baixo. Depois verifica a cobertura com a produção e a demanda em milésimos. Se o piso falhar após quantizar, reduz a população na menor quantidade necessária, por busca binária, até a cobertura requerida. Esse ajuste é exclusivo da criação. A inicialização exige dois campos e pelo menos um milhão de pessoas. Em caso de falha, informa o país e a causa. A cobertura é limitada a 100% para os indicadores, que exibem separadamente o potencial alimentar e a demanda estimada.

O PIB per capita alvo é `5000 + 250*D + U[-1500,1500)`. O PIB total é convertido em milhares de unidades monetárias e arredondado uma vez. Dívida e tesouro também são arredondados uma vez sobre o PIB resultante. O save guarda os saldos, indicadores sorteados e a configuração efetiva. Nem D nem os indicadores derivados são campos autoritativos. A validação do estado salvo admite escassez, dívida acima de 100% do PIB e população inferior a um milhão, respeitando os domínios da seção 3. A P2-02 projeta esses potenciais em milésimos para um mês de referência. A produção alimentar e a demanda quantizadas são a fonte da cobertura e da qualidade de vida no snapshot.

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

Em P1.3-01, `advance-days` aceita de 1 a 31 dias inteiros após a escolha da nação. Um lote iniciado no dia `d` percorre conceitualmente de `d + 1` até `d + n`, inclusive. O dia zero é a posição inicial. Na P2-03, o motor fecha cada último dia de mês no intervalo `(diaAnterior, diaDestino]` e acrescenta uma revisão por comando aceito. Em 2030, o dia 30 fecha janeiro e o dia 31 conserva o registro.

Em P1.3-02, a partida começa pausada em 1×. As opções são 1×, 2×, 5× e 10×, com um dia lógico por segundo real em 1×. A contribuição real por intervalo observado é limitada inicialmente a um segundo. A fração de dia continua válida durante a execução normal. Pausa e mudança de velocidade descartam o acúmulo. O relógio descarta o intervalo enquanto aguarda um avanço e mantém a partida pausada após o retorno de uma aba oculta. Ao carregar, o jogo recupera o dia e a revisão do save e começa pausado em 1×. O tempo offline fica fora da simulação. O horário civil é usado nos metadados do slot.

O fechamento ocorre no último dia de cada mês. Quando houver vencimentos diários, eles serão aplicados antes do fechamento. São doze fechamentos por ano, seguindo as durações gregorianas dos meses. A velocidade do relógio determina a frequência de avanço. As magnitudes das fórmulas continuam definidas por dia ou fechamento, conforme o sistema. Durante `Campaign`, `Debate` e `Result`, mundo e calendário ficam congelados, e NPCs participantes só alteram o estado da campanha. Eleições estrangeiras serão processadas em contexto isolado, com aplicação única em lote e sem congelamento global.

Ordem de fechamento (cada `monthId` uma vez):

1. Entregas/vencimentos do dia e efeitos programados pré-fechamento, na ordem estável dos IDs; revalidar e lançar transações. Em M2 o fornecedor só oferece estoque excedente disponível de produção já contabilizada, não produção futura.
2. Snapshot S0 de todos os países, políticas válidas, estoques e indicadores. Calcular produção/demanda e realizar consumo; em P2 excedente físico não utilizado é descartado explicitamente. Em M2 manter reserva; material usado por infraestrutura é debitado nesta fase com base no gasto financiável calculado a partir de S0.
3. Calcular plano fiscal, gasto efetivo e indicadores econômicos/populacionais usando S0 e resultados do período; desenvolvimento usa gastos efetivos e materiais atendidos. Aplicar em lote. Não usar PIB recém-calculado para receita do mesmo mês. Em implementação, plano fiscal pode ser calculado antes do consumo de materiais, sem modificar S0.
4. Calcular qualidade de vida, aprovação, estabilidade com novos indicadores nacionais e detectar condições de eventos; aplicar efeitos de eventos com duração futura no próximo ciclo, salvo efeitos imediatos explicitamente marcados.
5. IA decide com estado consistente. Planejar candidatos em snapshot; executar em ordem rotativa estável por mês e ID (reduz vantagem do primeiro); revalidar custos/permissões. Políticas e orçamento aprovados valem a partir do próximo fechamento. Comandos de gasto pontual/transferência são imediatos, não repetidos no orçamento.
6. Registrar histórico, publicar snapshot, verificar pausas e eleição agendada. Pausas críticas coincidentes com campanha ficam pendentes; nenhum fechamento parcial.

Na P2-04, cada país calcula produção, consumo e liquidação fiscal sobre S0. PIB de abertura determina receita e gasto, e população de abertura determina a demanda física. Com esses resultados, o motor calcula economia, depois serviços e população, depois qualidade de vida e percepção pública. Saúde e desemprego de abertura entram nas equações demográfica e de igualdade, como indicado pelas variáveis sem sufixo `Next`. Qualidade de vida usa os valores finais e a cobertura realizada. Cada novo mês usa os resultados do mês anterior. O motor publica dia, revisão, estados finais e registro mensal em uma transição. O armazenamento mantém apenas o último período. O par ano/mês é o cursor.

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

Na P2-02, `projectCountryResources` calcula um mês de referência. `projectAllCountryResources` usa os mesmos dados nacionais e territoriais em ordem de `CountryId`. Produção alimentar e demanda são multiplicadas pela escala e arredondadas uma vez para inteiros seguros em milésimos. Com `available = production`, o excedente classificado como descarte é `production - served`. Valem exatamente `production = served + discardedSurplus` e `demand = served + unmet`. Demanda quantizada igual a zero tem cobertura 1. Os indicadores do snapshot reutilizam essa conta, convertendo os milésimos para unidades de apresentação.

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
| Orçamento anual autorizado `spendRate` | .22 do PIB, intervalo [.08,.40] | Perfil alternativo .24 |
| Juros de política `policyRate` (estímulo econômico) | 5%; [0,20] | ±2 p.p. |
| Juros da dívida `debtRate` | `clamp(3 + 4*debtRatio, 3, 12)` % a.a. | coeficiente 2–6 |
| Limite de nova emissão | 1,50 × PIB anual de referência | 1,0–2,0 |
| Reserva fiscal alvo | 3% PIB anual | 1–5% |
| Amortização de superávit acima do alvo | 70% | .50–1 |
| Revisão de tax/orçamento/juros | a cada 3 meses no mínimo | 1–6 |
| Crescimento PIB alvo | [-8,8]% a.a. | estresse [-12,12] |
| Inflação alvo/estado | [-2,30]% a.a. | não capar sem log de saturação |
| Desemprego alvo/estado | [2,30]% | idem |

Orçamento de referência por ministério: economia 20%, desenvolvimento social 35%, defesa 15%, relações exteriores 0%, infraestrutura 20%, ciência 10%. Soma 100%. Relações Exteriores sem ação e sem custo até expansão formal. Antes de M2, defesa/infraestrutura/ciência são **manutenção abstrata sem progressão ativa**: manter a despesa como custo de funcionamento de fundo, identificada na interface, não permitir aumentar orçamento dessas áreas para obter benefício fictício. Em P2 a parcela pode ser agrupada como manutenção nacional 45%, ajustável apenas a partir de M2. P2 permite ajustar total, economia e social, mantendo a proporção de manutenção dentro de limites (proposta: alocação de manutenção fixa em 45% do total). Dividir social em 45% saúde, 45% educação, 10% proteção social. Financiamento de cada área = gasto efetivo / gasto de referência (`serviceFundingReferenceBudgetRate` × PIB anual / 12 × parcela padrão, com coeficiente fixo .24), limitado [0,2] para os efeitos; gastar acima disso é permitido somente se a interface avisar que não gera benefício marginal no modelo. Zero referência (exteriores) → sem efeito.

### 7.2 Fechamento financeiro e limite de crédito

As fórmulas conceituais usam uma mesma escala monetária. O motor trabalha em milhares de lúmens (kLM). `Y` é PIB anual no início do mês, `T` tesouro e `D` dívida de abertura (após transações diárias). `R=Y/12*tax`, `B=Y/12*spendRate`, `I=D*debtRate/1200`. `debtRatio=D/Y`. Juros de política e dívida são distintos: o primeiro afeta crescimento/inflação; o segundo é obrigação fiscal. Não simular banco central separado.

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

Na P2-03, `R`, `B` e `I` arredondam para o inteiro mais próximo em kLM, com empate para cima. O teto de emissão é `floor(1,50 × Y)` e o máximo amortizável por superávit é `floor(0,70 × surplus)`. A reserva fiscal alvo arredonda para cima, `ceil(0,03 × Y)`, de modo que a amortização financiada pelo caixa preserve o piso. O cálculo usa os valores decimais serializáveis das taxas e inteiros `bigint` nos intermediários para efetuar multiplicações, somas e arredondamentos exatos. Estado, snapshot e envelope usam números inteiros seguros. Um saldo final fora desse domínio interrompe o comando inteiro.

A operação é rateada em kLM por maiores restos, primeiro entre economia, social e manutenção, e depois entre saúde, educação e proteção social. Empates seguem essas respectivas ordens. Cada cota usa a soma exata dos pesos decimais validados como base do rateio. A soma das parcelas coincide com o gasto efetivo em ambos os níveis. O financiamento autorizado é `operatingPaid/B`, ou 1 se o orçamento quantizado for zero. O financiamento de referência divide a parcela efetiva pela verba do serviço baseada em 24% do PIB anual, usando as parcelas de referência e limitando o indicador a 2 para efeitos posteriores. Com 22% e operação integral, a razão de referência é aproximadamente 22/24 quando se usam as parcelas padrão.

O resultado fiscal registrado na leitura é receita menos juros pagos e operação paga. Uma crise com despesas limitadas pode ter saldo fiscal zero e ainda assim registrar juros não pagos e corte de operação. Emissão e amortização aparecem separadamente no fluxo de caixa.

Ratear `operatingPaid` conforme orçamento autorizado, em maiores restos. Não lançar gasto de política recorrente uma segunda vez: seus custos são parcelas do orçamento existente; políticas sem verba não produzem efeito pleno. Investimento pontual futuro usa comando separado validado e registrado. Principal amortizado não é gasto operacional; emissão não é receita tributária. Equações de conservação: `Tnext=T+R+borrow-expense-repay`, `Dnext=D+borrow-repay`. Fluxo comercial líquido não está nesses R/B; já foi lançado na abertura e aparece no demonstrativo próprio.

**Teto de emissão, não teto de saldo:** se PIB cair, dívida/PIB pode exceder 150%; não apagar dívida. Nesse caso emissão nova zero. Se caixa acabar, limitar despesas, registrar juros não pagos e corte forçado; o MVP simplifica juros não pagos como perda do credor no período (default abstrato, sem passivo acumulado/credores). Mostrar explicitamente no histórico, não chamar de juros pagos nem simular credibilidade real. A pressão fiscal usa essa falta, gerando penalidades e incentivo à recuperação. Este é um compromisso de design a validar em M1, não contabilidade soberana real. Não encerrar partida nem emitir dívida ilimitada.

Exemplo de déficit financiado pelo caixa: Y=240, T=12, D=120, tax=.25, spend=.24, debtRate=5 → R=5, B=4,8, I=.5; déficit .3; T'=11,7, D'=120. Se T=0, emitir .3 e D'=120,3. Se D=360, T=0, tax=.10 → R=2, I=2,7, crédito=0; pagar juros 2, operar 0, juros não pagos .7, corte 4,8, dívida permanece 360. Não inventar dinheiro para pagar a diferença.

Com orçamento de 22% no mesmo país, R=5, B=4,4 e I=0,5 em bilhões de LM. O superávit de 0,1 permite amortizar 0,07. O tesouro termina em 12,03 e a dívida em 119,93.

### 7.3 Crescimento e política econômica

Todos os alvos usam S0 e funding/coverage do período. `u=unemployment`, `pi=inflation`, `g=realGrowth` anualizado. `p=policyRate`, `f=foodCoverage`, `dr=D/Y`, `e=edu`, `i=infra`, `t=techProd`. Definir `stress = c01((dr-.65)/.85)`, `shortage=1-f`, `fiscalStress=max(stress,1-funding,unpaidInterest/max(I,epsilon))` (se I=0, termo zero). `stim` é orientação de política econômica [-1,1] efetiva suavizada; sem política ativa 0. `business` é incentivo 0..1, só M1; antes 0. `stim` e `business` multiplicados pelo financiamento da economia, limitado a 1; não cobrar separado.

```text
potentialPc = 5000 + 100*e + 120*i + 160*t   # UM/pessoa, escala fictícia
pc = Y*1000/P                              # Y em kLM e P em pessoas
catchup = clamp(ln(potentialPc/max(pc,1)), -4, 2)

gTarget = clamp(2 + 3*catchup + .025*(e-50) + .025*(i-50)
          + .020*(t-50) - .16*(p-5) - 8*(tax-.25)
          + 1.44*stim + .8*business - 6*shortage - 2*fiscalStress, -8, 8)
gNext = step(g, gTarget, .25, 1.5)
Ynext = Y*(1 + monthlyRate(gNext))

piTarget = clamp(3 + .45*gNext + 1.7*stim - .45*(p-5)
           + 18*shortage + 2*(1-funding), -2, 30)
piNext = step(pi, piTarget, .25, 2)

uTarget = clamp(8 - .9*(gNext-2) - .035*(e-50) + 5*shortage, 2, 30)
uNext = step(u, uTarget, .20, 1.2)
```

O termo de convergência reduz o crescimento relativo quando o PIB per capita ultrapassa a capacidade estimada; não é teto rígido de riqueza. Avaliar trajetória de 100 anos; uma taxa positiva constante ainda cresce exponencialmente, mesmo limitada. A hipótese exige teste de convergência de longo prazo; se houver disparada persistente, reforçar a convergência, não apenas aumentar teto de PIB. Crescimento negativo permitido; não truncar PIB a zero. A soma de termos não é uma previsão econômica real. Não usar essa fórmula para decisões fora do jogo.

Poder de compra derivado em §8; não existe mercado de preços. Taxa tributária aumenta receita no curto prazo, mas pressiona o crescimento; não existe curva de Laffer empiricamente estimada. Estímulo tem custo inflacionário. Juros afetam crescimento. A orientação de austeridade reduz a pressão de demanda, enquanto reduções do orçamento autorizado passam por uma decisão distinta. Coeficientes podem ser reduzidos se decisões parecerem excessivamente punitivas.

Na P2-05, `stim` usa a orientação efetiva do mês e seu financiamento, conforme seção 7.4. `business` permanece zero. A razão de juros não pagos usa os kLM devidos e vale zero quando os juros devidos são zero. O denominador positivo mínimo é 1 kLM. PIB per capita é `PIB em kLM / população em pessoas × 1.000`. A taxa de crescimento é anualizada e aplicada pela conversão mensal composta. O novo PIB é arredondado uma vez ao kLM mais próximo. O motor rejeita atomicamente um resultado fora de 1 a 10¹² kLM e informa o valor calculado. Esse limite existe para diagnosticar excesso, sem truncar riqueza. Inflação e desemprego são recalculados uma vez por fechamento usando o crescimento atualizado. A inflação continua como indicador de pressão e poder de compra.

### 7.4 Ações econômicas iniciais

| ID | Payload público | Limites | Cooldown |
|---|---|---|---:|
| `tax.set` | `{ taxRate: 0.30 }` | 5–50% do PIB, passo de 1 p.p., mudança de até 5 p.p. | 3 fechamentos |
| `budget.set` | `{ authorizedBudgetRate: 0.24, economyBasisPoints: 2000 }` | 8–40% do PIB, mudança de até 4 p.p. e repartição conforme abaixo | 3 fechamentos |
| `rate.set` | `{ policyRate: 6.5 }` | 0–20 p.p. ao ano, passo de 0,5 p.p., mudança de até 2 p.p. | 3 fechamentos |
| `policy.stance` | `{ target: 1 }` | −1 austeridade, 0 neutra, +1 estímulo | 6 fechamentos |

O comando tem `type: 'economic-action'` e recebe um `actionId` da tabela. A nação escolhida determina a autoridade provisória da P2. A aceitação muda as políticas nacionais e a revisão. Tributo, orçamento e juros de política passam a valer na próxima abertura mensal. Os juros da dívida seguem a fórmula da seção 7.2.

A repartição do orçamento usa 10.000 pontos-base. A economia pode receber de 0 a 5.500 pontos-base inteiros, o desenvolvimento social recebe o restante dos 5.500 e a manutenção recebe 4.500. A soma é exata nessa representação. O gasto efetivo é distribuído pelo rateio fiscal em kLM. Para mudar só o orçamento total no perfil padrão, envie 2.000 pontos-base à economia. Para mudar só a repartição, envie o total vigente. A divisão interna do social e as proporções de referência dos serviços continuam independentes da ação. O perfil inicial continua 20% economia, 35% social, 45% manutenção e 45% saúde, 45% educação, 10% proteção social dentro da parcela social. Imposto e juros de política são normalizados para suas grades após validar o ruído de ponto flutuante. A decisão equivalente ao valor vigente é rejeitada.

Ao fechar o mês, o motor calcula `stimEffective = step(stimEffectiveAnterior, stimTarget, 0.25, 0.30)`. Após os pagamentos, a evolução usa essa nova intensidade multiplicada por `min(1, financiamentoEfetivoDaEconomia)`. As contribuições ao alvo são `1.44 × stim` para crescimento e `1.7 × stim` para inflação, antes da aproximação gradual dos indicadores. O crescimento atualizado também entra no alvo de inflação. O financiamento da economia usa como referência a sua parcela de 20% no orçamento de 24% do PIB. Qualquer custo está contido nos gastos operacionais já calculados. Austeridade muda o alvo da orientação e mantém a autorização vigente.

O cooldown conta fechamentos lógicos desde a última aceitação para cada país e ação. Uma decisão no dia zero com cooldown 3 libera outra no próprio fechamento de março. Se ocorrer após fechar janeiro, libera no fechamento de abril. A orientação começa com alvo e intensidade zero. Um alvo +1 definido antes de janeiro resulta em intensidade 0,25 após janeiro e 0,4375 após fevereiro. Saves preservam o alvo e a intensidade vigente, o mês da última aceitação e a contagem aceita por ação.

`policy.business` e `social.allocate` ficam fora do catálogo desta etapa. O incentivo empresarial segue neutro. A validação de cargos e votações pertence aos sistemas políticos futuros.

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

O crescimento demográfico usa a taxa mensal composta e arredonda uma vez à pessoa mais próxima. O domínio permanente é de 1 a 10⁹ pessoas. O mínimo de um milhão é específico da geração inicial. Um resultado fora do domínio permanente interrompe o lote com diagnóstico.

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

No snapshot, `foodCoverage` projeta o abastecimento com a população atual. `realizedFoodCoverage` vem do último fechamento, com a demanda da população de abertura, e vale `null` antes de janeiro fechar. `qualityOfLife` usa o valor registrado no último mês. Antes do primeiro mês, o indicador é calculado com as condições iniciais. Uma nova projeção de abastecimento pode ser consultada a cada snapshot sem alterar a qualidade registrada.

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

A P2-04 conserva `qStart` como `initialQualityOfLife` no estado nacional. No primeiro mês, Q0 é esse valor. Depois, Q0 é a qualidade registrada no mês anterior. A fórmula usa apoio neutro 50 e choque político zero. Os efeitos das seções 7.3 e 8 são aplicados uma vez a cada fechamento, com coeficientes e limites registrados em `balance.evolution`. Os alvos de crescimento, inflação, desemprego e taxa demográfica usam os domínios aprovados em pontos percentuais. Os índices sociais e de percepção usam 0–100.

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
| aumentar juros 1 p.p. | inflação >5,5 | inflação .8; custo crescimento |
| reduzir juros 1 p.p. | desemprego >9, inflação <4,5 | emprego .7; custo inflação |
| alternar orientação econômica | política sem cooldown e necessidade distinta | urgência relevante; custo trade-off |
| manter | sempre | score especial acima |

Respeitar limites e cooldown da seção 7, comando válido mesmo para candidato que já atingiu limite (mas não gerar ação sem alteração). `maxUrgency` usa maior urgência do escopo do papel. Carisma, competência, diplomacia, ambição e pragmatismo são NPC-only; usar competência no departamento a partir de M1, carisma para preferência por discurso, competência por estudo/dados, ambição por assumir cargos, pragmatismo na fórmula. Diplomacia passa a influenciar coalizão (proposta: +.05*(diplomacy/100-.5) em utility de ofertas válidas; não muda regra de autoridade). Não habilitar atributos apenas decorativos antes do marco correspondente. Política social/institucional/diplomática do perfil só recebe peso quando há ação representada.

### 13.3 Frequência e campanha

P2: uma decisão estratégica por governante por mês; M1 pode chegar a três por governante e uma por ministro por mês, mas começa em 1/1. Reavaliar orçamento e taxa trimestralmente, objetivos semestralmente ou crise nova; resposta a evento conforme evento; políticas vigentes continuam automaticamente. Revalidar ações concorrentes. Campanha: usar utility para ações válidas, incluir planejamento curto de energia/fundo (em semanas 3/4 e 7/8, priorizar energia suficiente para pelo menos duas respostas de 12; preparação alvo 60; estudo se ainda houver energia e slot). Ganho eleitoral marginal com retornos decrescentes é benefício; fundo baixo aumenta urgência de arrecadar; energia baixa aumenta urgência de descansar. NPC não vê resultados ocultos futuros nem usa RNG de pesquisa para prever sorteios. Eleições estrangeiras em lote usam mesmas regras, sem congelar mundo. Testar se estratégia de fundos infinitos ou estudo inútil domina; registrar ações escolhidas por semana. Não simular diplomacia avançada neste motor até expansão.

### 13.4 Contrato experimental da P2-06

Cada país recebe um candidato a governante na criação. O id é ligado ao `CountryId`. Nome, economia, bem-estar e pragmatismo vêm de sorteios independentes do mapa. Economia vai de −100 (intervenção) a +100 (mercado). Bem-estar vai de −100 (menor provisão estatal) a +100 (maior provisão). Pragmatismo vai de 0 a 1. Os eixos alteram preferências e o pragmatismo muda os pesos. A prioridade começa na necessidade mais alta e é revista ao fechar junho e dezembro, antes de avaliar as ações. Empates seguem fiscal, preços, emprego e serviços. O escopo alimentar entra no diagnóstico e no risco de expansão. As ações atuais operam sobre finanças, serviços, inflação e emprego.

Os critérios da seção 13.2 usam o encerramento do mês. Déficit é gasto efetivo menos receita, ambos do mês encerrado. Orçamentos e juros são considerados em março, junho, setembro e dezembro. O orçamento só sobe com saúde ou educação abaixo de 55, sem corte ou juros não pagos no mês encerrado, quando a margem do próximo orçamento após juros cabe na receita estimada mais o caixa que excede a reserva fiscal de 3% do PIB. A estimativa usa PIB, dívida e tesouro atuais, sem contar crédito novo. O ajuste orçamentário mantém a repartição registrada. Um perfil personalizado cuja repartição não cabe exatamente no payload da P2-05 recebe o diagnóstico de indisponibilidade. Valores que atingem o limite passam pela validação do catálogo. Propostas sem mudança são excluídas.

Entre 4,5% e 5,5% de inflação, inclusive nos limites, a IA deixa de considerar movimentos de juros. Os limiares de juros só afetam os candidatos trimestrais da IA. A disponibilidade de `rate.set` para o jogador continua definida pelo catálogo.

Para orientação, inflação acima de 5% gera austeridade. Desemprego acima de 9% com inflação abaixo de 8% gera estímulo. Se o alvo vigente for estímulo sob inflação alta ou austeridade sob desemprego com inflação abaixo de 8%, também se considera voltar ao neutro. Quando os gatilhos coexistem, ambas as direções competem. O benefício de neutralizar usa a direção da mudança. Como a triagem reusa o catálogo, cooldowns, limites e payloads se aplicam igualmente a todos.

As necessidades são limitadas a [0,1]. Fiscal usa o maior valor entre `(dívida/PIB − 0,60)/0,70`, déficit anualizado/PIB dividido por 0,10, fração de orçamento cortado e fração de juros não pagos. Preços e emprego usam `(inflação − 4)/10` e `(desemprego − 6)/12`. Serviços usa `(55 − min(saúde, educação))/35`. Alimentos usa `(0,98 − cobertura)/0,35`. Cada decisão usa a urgência da coluna que promove.

| Direção | Promove | Contraria | Benefício base | Vetor economia / bem-estar |
| --- | --- | --- | ---: | --- |
| Subir tributo | Fiscal | Emprego | 0,8 | −1 / 0 |
| Baixar tributo | Emprego | Fiscal | 0,7 | +1 / 0 |
| Baixar orçamento | Fiscal | Serviços | 0,8 | +1 / −1 |
| Subir orçamento | Serviços | Fiscal | 0,7 | −1 / +1 |
| Subir juros | Preços | Emprego | 0,8 | 0 / 0 |
| Baixar juros | Emprego | Preços | 0,7 | 0 / 0 |
| Mover a orientação para estímulo | Emprego | Preços | 0,7 | −1 / 0 |
| Mover a orientação para austeridade | Preços | Emprego | 0,8 | +1 / 0 |

O benefício base cai linearmente de 0,7 a 0,3 entre inflação de 4% e 8% para ações que pressionam preços. Benefício e custo são ponderados pela proporção da magnitude usual (tributo ou orçamento 2 p.p., juros 1 p.p., orientação 1 unidade entre alvo proposto e intensidade vigente), limitada a 1. Custo base é `0,15 + 0,85 × risco`, com risco igual à necessidade contrariada. Em estímulo, também conta o máximo entre risco fiscal, inflação e escassez. A afinidade usa somente eixos com vetor diferente de zero. O objetivo vale 1 se promovido, 0 se contrariado e 0,5 nos demais casos. A fórmula da seção 13.1 produz 0,70 no exemplo documentado.

Após validar os candidatos, calcular a utilidade e a pontuação de manter. Para o piso de manter, usar a maior urgência entre as quatro prioridades. Excluir alternativas abaixo desse piso ou abaixo de 65% da maior pontuação do conjunto. Ordenar por utilidade decrescente e ID crescente e conservar três opções no total, contando manter se passar pelos mesmos critérios. Com opção única, usar essa decisão diretamente. Com mais de uma, fazer um sorteio com pesos U³ no stream do país. O diagnóstico temporário inclui prioridade, necessidades, candidatos com fatores, exclusões, conjunto elegível e validação final.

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

Use `npm run sim -- --seeds 0:99 --years 50 --strategy static,ai --budget 22,24 --water 45 --out /tmp/p2-review.json`. Para o smoke, troque seeds e horizonte por `100:119` e `10`; para o estresse, por `120:139` e `100`. As faixas são inclusivas. `--csv /tmp/p2-review.csv` é opcional. `node scripts/p2-summary.mjs /tmp/p2-review.json` gera as distribuições com interpolação linear para P10 e P90. `--profile baseline` usa as regras vigentes. Use `--profile previousP2,baseline` para repetir a calibração pareada. `previousP2` reproduz os parâmetros das regras 7 para comparação. As variantes food22, rateBand, budgetRunway, growthLow/High, inflationLow/High e pricesLow/High são sensíveis a um grupo de parâmetros por vez sobre essa mesma referência anterior. `--scenario` aceita normal, fiscal, debt, recession, inflation, unemployment, services, shortage e simultaneous. Exportar CSV com `rulesVersion,seed,scenario,month,countryId,gdp,pop,foodCoverage,treasury,debt,unpaidInterest,funding,inflation,unemployment,quality,approval,stability,...` e JSON de metadados/ações. Evitar guardar snapshots diários completos; registrar mensal e eventos. Resumo: p50/p90, extremos, primeiro erro e seed. Não versionar saídas gigantes; versionar configurações, pequenas fixtures e relatórios resumidos.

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

### 17.1 P2-01 — 300 mundos e seus dois perfis orçamentários

Ensaio de dia zero em Node.js 26.14.0, usando `createGame`, os seletores de indicadores nacionais e `projectInitialFiscalPosition`. Foram usados os alvos de água de 35%, 45% e 55% e as seeds textuais `0` a `99` para cada alvo, com 800 países por grupo. Cada mundo foi inicializado nos dois perfis. A comparação dos estados completos confirmou igualdade de geografia, PRNG e condições nacionais, descontado apenas `authorizedBudgetRate`. Foram 300 pares (2.400 países por perfil) e zero falhas de geração ou inicialização.

#### Distribuições nacionais e mundiais

Cada célula segue a ordem **mínimo / mediana / média / máximo**. Os indicadores abaixo são idênticos entre 22% e 24%. População em milhões de pessoas, PIB anual em bilhões de LM, PIB per capita em LM/pessoa e materiais em unidades potenciais por mês.

| Indicador | Água 35% | Água 45% | Água 55% |
| --- | ---: | ---: | ---: |
| População nacional | 2,21 / 25,69 / 29,28 / 98,31 | 2,27 / 21,48 / 24,76 / 91,18 | 2,40 / 18,04 / 20,00 / 65,35 |
| População mundial | 181,16 / 236,54 / 234,26 / 288,66 | 159,64 / 197,18 / 198,06 / 233,20 | 129,02 / 161,17 / 160,03 / 187,93 |
| PIB nacional | 30,34 / 431,34 / 516,18 / 2.037,11 | 29,81 / 366,35 / 435,87 / 2.004,45 | 37,66 / 307,95 / 350,78 / 1.279,99 |
| PIB mundial | 2.660,57 / 4.142,42 / 4.129,44 / 5.708,21 | 2.514,07 / 3.452,34 / 3.486,97 / 4.516,92 | 2.003,54 / 2.789,13 / 2.806,27 / 3.620,84 |
| PIB per capita | 11.092 / 17.412 / 17.463 / 23.876 | 11.092 / 17.412 / 17.463 / 23.876 | 11.092 / 17.412 / 17.463 / 23.876 |
| Infraestrutura | 20,03 / 49,49 / 49,61 / 79,94 | 20,03 / 49,49 / 49,61 / 79,94 | 20,03 / 49,49 / 49,61 / 79,94 |
| Tecnologia produtiva | 15,13 / 49,53 / 49,86 / 83,73 | 15,13 / 49,53 / 49,86 / 83,73 | 15,13 / 49,53 / 49,86 / 83,73 |
| Tecnologia civil | 16,02 / 49,51 / 49,75 / 83,98 | 16,02 / 49,51 / 49,75 / 83,98 | 16,02 / 49,51 / 49,75 / 83,98 |
| Tecnologia militar | 17,13 / 49,28 / 49,79 / 84,95 | 17,13 / 49,28 / 49,79 / 84,95 | 17,13 / 49,28 / 49,79 / 84,95 |
| Saúde | 22,25 / 49,29 / 49,91 / 77,73 | 22,25 / 49,29 / 49,91 / 77,73 | 22,25 / 49,29 / 49,91 / 77,73 |
| Educação | 22,17 / 49,08 / 49,82 / 77,57 | 22,17 / 49,08 / 49,82 / 77,57 | 22,17 / 49,08 / 49,82 / 77,57 |
| Dívida/PIB (%) | 20,02 / 43,89 / 42,66 / 64,98 | 20,02 / 43,89 / 42,66 / 64,98 | 20,02 / 43,89 / 42,66 / 64,98 |
| Cobertura alimentar (%) | 85,00 / 95,54 / 92,78 / 100,00 | 85,00 / 96,47 / 93,03 / 100,00 | 85,00 / 96,17 / 92,92 / 100,00 |
| Potencial de materiais | 0,00 / 297,04 / 328,92 / 1.608,86 | 0,00 / 235,55 / 279,27 / 1.129,98 | 0,00 / 200,86 / 226,88 / 920,22 |

#### Abastecimento

| Água | Países com cobertura abaixo de 95% | Mundos com pelo menos seis países a 95% ou mais | Países com potencial material zero |
| --- | ---: | ---: | ---: |
| 35% | 399/800 | 8/100 | 18 |
| 45% | 393/800 | 10/100 | 34 |
| 55% | 395/800 | 8/100 | 43 |

O piso de 85% e a população mínima foram atendidos em todos os países. A meta de seis países com 95% foi atingida em 26/300 mundos (8,7%). No perfil padrão, 393/800 países ficaram abaixo de 95%. A densidade sorteada e a distribuição territorial de campos fazem com que muitos países cheguem perto do limite de população imposto pela cobertura de 85%. Na seed `4` com água a 45%, Velleana (`country:2`) manteve o aviso `NO_MATERIAL_POTENTIAL`, com 11.960.156 habitantes e cobertura alimentar de 100%.

Em diagnóstico adicional, usar densidade de 0,25–0,50 milhão por hexágono elevou a meta para 75/100, 69/100 e 66/100 mundos, respectivamente, sem falhas nas mesmas seeds. A população mundial média no perfil padrão caiu de 198,06 para 147,47 milhões (−25,5%). A faixa intermediária de 0,30–0,55 atingiu 47/100, 49/100 e 44/100, com média de 163,92 milhões no perfil padrão. Com 0,35–0,60, foram 20/100, 30/100 e 25/100, com média de 179,22 milhões no perfil padrão. A alteração de densidade afeta a escala de população e PIB. A proposta para revisão é testar a faixa 0,25–0,50 com seeds inéditas e com os efeitos demográficos posteriores antes de alterar o padrão de 0,35–0,75.

#### Comparação fiscal

O diagnóstico aplica `R=PIB/12*taxa`, `B=PIB/12*orçamento` e `I=dívida*clamp(3+4*dívida/PIB,3,12)/1200`. O saldo projetado é `R-B-I`. O prazo de caixa é `tesouro/(-saldo)` quando há déficit, com fluxos constantes e sem considerar financiamento. Os juros de política são 5 p.p. ao ano e independem do cálculo de juros da dívida. Os valores diagnósticos são fracionários, sem arredondamento de lançamentos.

O saldo anualizado em relação ao PIB corresponde a doze saldos mensais divididos pelo PIB anual. Para obter o percentual de um único mês sobre o PIB anual, divida a coluna por 12. A coluna de meses reúne somente países deficitários. País vulnerável neste diagnóstico tem menos de 24 meses de caixa projetado. Todos os países se classificaram como deficitários ou superavitários.

| Água | Orçamento | Déficit | Superávit | Vulneráveis | Saldo anualizado/PIB (%) mín / med / média / máx | Meses de caixa mín / med / média / máx |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 35% | 22% | 148 | 652 | 0 | -0,64 / 0,91 / 0,92 / 2,24 | 63,26 / 214,06 / 1.236,72 / 103.209,95 |
| 35% | 24% | 698 | 102 | 102 | -2,64 / -1,09 / -1,08 / 0,24 | 14,94 / 42,06 / 153,88 / 12.244,16 |
| 45% | 22% | 148 | 652 | 0 | -0,64 / 0,91 / 0,92 / 2,24 | 63,26 / 214,06 / 1.236,71 / 103.208,90 |
| 45% | 24% | 698 | 102 | 102 | -2,64 / -1,09 / -1,08 / 0,24 | 14,94 / 42,06 / 153,88 / 12.244,16 |
| 55% | 22% | 148 | 652 | 0 | -0,64 / 0,91 / 0,92 / 2,24 | 63,26 / 214,06 / 1.236,71 / 103.209,48 |
| 55% | 24% | 698 | 102 | 102 | -2,64 / -1,09 / -1,08 / 0,24 | 14,94 / 42,06 / 153,88 / 12.244,17 |

Fluxos mensais em bilhões de LM, também na ordem mínimo / mediana / média / máximo. Receita e juros são iguais nos dois orçamentos. A verba social abaixo é autorizada e representa 35% do orçamento operacional.

| Água | Orçamento | Receita | Orçamento operacional | Juros da dívida | Saldo | Verba social |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 35% | 22% | 0,632 / 8,986 / 10,754 / 42,440 | 0,556 / 7,908 / 9,463 / 37,347 | 0,047 / 0,679 / 0,903 / 5,201 | -0,720 / 0,280 / 0,387 / 3,098 | 0,195 / 2,768 / 3,312 / 13,071 |
| 35% | 24% | 0,632 / 8,986 / 10,754 / 42,440 | 0,607 / 8,627 / 10,324 / 40,742 | 0,047 / 0,679 / 0,903 / 5,201 | -3,540 / -0,303 / -0,473 / 0,219 | 0,212 / 3,019 / 3,613 / 14,260 |
| 45% | 22% | 0,621 / 7,632 / 9,081 / 41,759 | 0,547 / 6,716 / 7,991 / 36,748 | 0,042 / 0,590 / 0,742 / 4,926 | -0,842 / 0,240 / 0,347 / 2,753 | 0,191 / 2,351 / 2,797 / 12,862 |
| 45% | 24% | 0,621 / 7,632 / 9,081 / 41,759 | 0,596 / 7,327 / 8,717 / 40,089 | 0,042 / 0,590 / 0,742 / 4,926 | -3,564 / -0,268 / -0,379 / 0,224 | 0,209 / 2,564 / 3,051 / 14,031 |
| 55% | 22% | 0,785 / 6,416 / 7,308 / 26,666 | 0,690 / 5,646 / 6,431 / 23,466 | 0,041 / 0,485 / 0,602 / 3,410 | -0,525 / 0,202 / 0,275 / 2,280 | 0,242 / 1,976 / 2,251 / 8,213 |
| 55% | 24% | 0,785 / 6,416 / 7,308 / 26,666 | 0,753 / 6,159 / 7,016 / 25,600 | 0,041 / 0,485 / 0,602 / 3,410 | -2,449 / -0,237 / -0,309 / 0,146 | 0,264 / 2,156 / 2,455 / 8,960 |

Os extremos de caixa foram reproduzidos nos três perfis de água porque os sorteios das frações de dívida e tesouro usam a seed e o ID do país. Com 45% de água e orçamento de 24%, os menores prazos foram Belloíria (seed `8`, 14,94 meses), Mellouna (`79`, 14,98) e Serleuna (`59`, 15,21). Com 22%, foram Mellouna (63,26), Belloíria (68,50) e Ortaália (`64`, 70,45). A grande distância entre a mediana e o máximo ocorre quando o déficit é próximo de zero.

**Recomendação na P2-01.** Usar 22% como candidato ao padrão. Na amostra, os déficits caíram de 2.094 para 444 países e o menor prazo de caixa passou de 14,94 para 63,26 meses. Isso oferece margem inicial coerente com a dificuldade moderada. A contrapartida é 8,33% a menos no orçamento operacional e na autorização para cada serviço. No perfil de 45% de água, a verba social média cai de LM 3,051 para 2,797 bilhões por mês. Saúde e educação passam de LM 1,373 para 1,259 bilhão por mês cada, e proteção social de LM 0,305 para 0,280 bilhão. O saldo anualizado melhora 2 p.p. do PIB por país. A projeção usa condições estáticas do dia zero. A resposta de serviços, crédito, crescimento e recuperação depende de ciclos posteriores. Na P2-02, o proprietário autorizou 22% como padrão experimental e manteve a referência de financiamento em 24%.

#### Seed `0` com 45% de água

As colunas de população e PIB são os valores persistidos, em pessoas e milhares de LM. Tesouro em bilhões de LM, PIB per capita em LM por pessoa e dívida como proporção do PIB. L/F/W/M mostra terra total, campos, florestas e montanhas. O potencial de materiais está em unidades abstratas por mês.

| ID / Nação | L/F/W/M | População | PIB anual (kLM) | PIB per capita | Dívida / PIB | Tesouro (B LM) | Cobertura | Materiais |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 Arraélia | 89/38/4/41 | 34.371.539 | 510.665.405 | 14.857 | 53,60% | 24,05 | 100,00% | 518,46 |
| 2 Darriélia | 38/25/10/3 | 25.171.498 | 370.694.769 | 14.727 | 39,25% | 11,59 | 95,44% | 111,47 |
| 3 Celseena | 35/11/24/0 | 13.006.166 | 207.764.559 | 15.974 | 38,85% | 10,40 | 92,86% | 210,82 |
| 4 Mirseara | 63/27/14/0 | 33.328.650 | 475.857.940 | 14.278 | 49,34% | 24,41 | 85,00% | 117,51 |
| 5 Ilvaíria | 31/19/0/12 | 12.071.922 | 252.812.038 | 20.942 | 33,76% | 11,64 | 100,00% | 188,44 |
| 6 Éridiana | 57/21/29/0 | 33.637.635 | 655.682.451 | 19.493 | 50,61% | 22,59 | 85,00% | 315,87 |
| 7 Calroosa | 60/31/23/0 | 37.169.211 | 440.022.440 | 11.838 | 29,44% | 15,85 | 85,00% | 187,52 |
| 8 Faltauna | 49/18/2/28 | 21.856.332 | 318.213.145 | 14.559 | 50,82% | 16,96 | 85,00% | 363,30 |

| Nação | Infra / tecnologias produtiva, civil e militar | Saúde / educação / igualdade | Inflação / desemprego (%) | Aprovação / estabilidade | Qualidade de vida |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 30,91 / 27,63 / 46,76 / 42,86 | 29,56 / 30,13 / 63,84 | 4,82 / 11,70 | 45,14 / 79,21 | 56,02 |
| Darriélia | 29,97 / 23,52 / 28,11 / 29,36 | 37,89 / 32,85 / 58,60 | 4,69 / 8,84 | 63,24 / 55,14 | 58,45 |
| Celseena | 35,13 / 42,91 / 26,31 / 38,79 | 42,73 / 38,36 / 43,71 | 6,33 / 7,17 | 61,60 / 66,68 | 59,46 |
| Mirseara | 26,35 / 40,64 / 21,93 / 43,59 | 39,08 / 29,31 / 47,43 | 4,56 / 6,50 | 60,74 / 59,15 | 56,41 |
| Ilvaíria | 63,99 / 58,78 / 66,03 / 58,03 | 66,04 / 73,07 / 48,69 | 5,24 / 10,93 | 51,04 / 74,18 | 71,56 |
| Éridiana | 64,89 / 66,99 / 48,15 / 61,70 | 49,91 / 61,70 / 47,96 | 4,84 / 9,06 | 59,47 / 56,31 | 64,55 |
| Calroosa | 33,23 / 31,04 / 20,96 / 43,25 | 25,35 / 32,99 / 47,07 | 6,22 / 10,23 | 46,79 / 66,72 | 51,82 |
| Faltauna | 26,92 / 37,40 / 40,63 / 25,59 | 36,21 / 42,00 / 43,21 | 5,27 / 5,22 | 56,22 / 67,16 | 58,55 |

Crescimento do PIB de 2% a.a., crescimento populacional de 0,7% a.a., tributos de 25%, juros de política de 5% a.a. e as duas distribuições orçamentárias da seção 4.1 valem para os oito países. A tabela fiscal usa bilhões de LM por mês, com os pares na ordem 22% / 24%. O traço indica superávit, sem prazo de esgotamento neste cálculo.

| Nação | Dívida (B LM) | Receita | Juros da dívida | Orçamento (22 / 24) | Saldo (22 / 24) | Caixa em meses (22 / 24) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 273,72 | 10,639 | 1,173 | 9,362 / 10,213 | 0,103 / -0,748 | — / 32,16 |
| Darriélia | 145,51 | 7,723 | 0,554 | 6,796 / 7,414 | 0,373 / -0,245 | — / 47,25 |
| Celseena | 80,72 | 4,328 | 0,306 | 3,809 / 4,155 | 0,213 / -0,133 | — / 78,08 |
| Mirseara | 234,79 | 9,914 | 0,973 | 8,724 / 9,517 | 0,217 / -0,577 | — / 42,34 |
| Ilvaíria | 85,34 | 5,267 | 0,309 | 4,635 / 5,056 | 0,323 / -0,099 | — / 117,92 |
| Éridiana | 331,84 | 13,660 | 1,389 | 12,021 / 13,114 | 0,250 / -0,843 | — / 26,80 |
| Calroosa | 129,54 | 9,167 | 0,451 | 8,067 / 8,800 | 0,649 / -0,084 | — / 188,00 |
| Faltauna | 161,71 | 6,629 | 0,678 | 5,834 / 6,364 | 0,117 / -0,413 | — / 41,08 |

### 17.2 P2-02 — Densidade e recursos em 300 mundos inéditos

Comparação de dia zero com seeds textuais `100` a `199` para cada alvo de água. Foram usadas as faixas de 0,35–0,75 e 0,25–0,50 milhão de pessoas por hexágono, ambas com orçamento de 22%. O motor gerou 600 partidas em 300 pares, com a mesma geografia, os mesmos sorteios e os demais parâmetros constantes. Saldos proporcionais e PIB são recalculados a partir da população de cada perfil. Houve zero falhas nos dois perfis. As 4.800 projeções nacionais passaram nas identidades de conservação, nos domínios inteiros e no piso alimentar. O mínimo observado foi superior a um milhão de habitantes nos seis grupos.

#### População, PIB e cobertura

Cada célula segue a ordem **mínimo / mediana / média / máximo**. População em milhões de pessoas, PIB real anual em bilhões de LM e cobertura em %.

| Água | Densidade | População nacional | População mundial | PIB nacional | PIB mundial | Cobertura |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 35% | 0,35–0,75 | 2,32 / 25,76 / 29,45 / 101,92 | 184,54 / 237,05 / 235,59 / 273,73 | 28,57 / 445,60 / 517,79 / 2.224,50 | 2.924,44 / 4.151,82 / 4.142,36 / 5.122,29 | 85,00 / 95,07 / 92,83 / 100,00 |
| 35% | 0,25–0,50 | 2,32 / 19,25 / 21,92 / 78,93 | 140,12 / 174,46 / 175,36 / 200,86 | 28,57 / 335,64 / 384,75 / 1.507,22 | 2.193,39 / 3.104,79 / 3.077,99 / 3.710,82 | 85,00 / 100,00 / 96,39 / 100,00 |
| 45% | 0,35–0,75 | 2,45 / 22,53 / 24,91 / 91,00 | 152,17 / 200,67 / 199,28 / 231,15 | 33,89 / 381,38 / 438,22 / 1.921,50 | 2.456,18 / 3.520,63 / 3.505,79 / 4.417,29 | 85,00 / 95,90 / 92,94 / 100,00 |
| 45% | 0,25–0,50 | 2,45 / 16,47 / 18,45 / 61,91 | 117,79 / 148,21 / 147,60 / 174,75 | 33,89 / 283,53 / 323,85 / 1.307,17 | 1.975,78 / 2.573,39 / 2.590,81 / 3.305,81 | 85,00 / 100,00 / 96,50 / 100,00 |
| 55% | 0,35–0,75 | 2,36 / 17,59 / 20,09 / 74,57 | 118,66 / 161,82 / 160,72 / 198,26 | 32,36 / 303,98 / 353,95 / 1.461,55 | 1.979,30 / 2.813,49 / 2.831,60 / 3.686,81 | 85,00 / 98,16 / 93,19 / 100,00 |
| 55% | 0,25–0,50 | 2,36 / 13,15 / 14,98 / 51,32 | 87,68 / 120,02 / 119,86 / 148,50 | 32,36 / 229,83 / 263,16 / 983,57 | 1.464,15 / 2.092,42 / 2.105,29 / 2.717,82 | 85,00 / 100,00 / 96,29 / 100,00 |

| Água | Densidade | Cobertura exatamente 85% | Cobertura de 85% até abaixo de 85,01% | Países com ≥95% | Mundos com seis ou mais países a ≥95% |
| --- | --- | ---: | ---: | ---: | ---: |
| 35% | 0,35–0,75 | 22/800 | 334/800 | 400/800 | 5/100 |
| 35% | 0,25–0,50 | 16/800 | 168/800 | 600/800 | 71/100 |
| 45% | 0,35–0,75 | 14/800 | 327/800 | 407/800 | 8/100 |
| 45% | 0,25–0,50 | 8/800 | 160/800 | 603/800 | 76/100 |
| 55% | 0,35–0,75 | 15/800 | 321/800 | 425/800 | 13/100 |
| 55% | 0,25–0,50 | 5/800 | 171/800 | 594/800 | 71/100 |

A faixa de 0,25–0,50 foi adotada como padrão experimental. A meta passou de 26/300 (8,7%) para 218/300 (72,7%), acima da referência de 70% nos três alvos de água. A população e o PIB mundiais médios ficaram cerca de 25–26% menores. A redução da população melhora a cobertura e diminui a escala inicial da economia. Os efeitos sobre a evolução demográfica e fiscal serão avaliados nos ciclos posteriores. Por país, a classificação de cobertura exatamente 85% usa a igualdade dos inteiros `100 × served = 85 × demand`.

#### Efeito da quantização sobre as partidas da P2-01

A mesma amostra foi gerada com a implementação da P2-01, usando a faixa original. A projeção quantizada desses estados ficou abaixo de 85% em 155, 151 e 156 países nos três perfis. O maior desvio absoluto em relação ao indicador contínuo, preservando a população, foi 0,00253 ponto percentual. Nenhum país cruzou o corte de 95%. Ao criar partidas pela P2-02 com a faixa original, o limite quantizado reduziu a população nesses 462 países, com ajuste máximo de 102 pessoas. Na restauração de registros antigos preservam-se os saldos e a população, inclusive quando a nova projeção fica ligeiramente abaixo de 85%.

#### Seed `0` com 45% de água

Cada par segue a ordem original / alternativa. Os fluxos são expressos em unidades abstratas por mês, com três casas decimais. Produtividade e potencial de materiais são iguais nos dois perfis. O excedente alimentar corresponde ao descarte projetado.

| Nação | População | Produtividade | Produção alimentar | Demanda | Consumo atendido | Déficit | Excedente | Cobertura | Potencial material |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 34.371.539 / 24.263.462 | 0,989 | 375,985 | 343,715 / 242,635 | 343,715 / 242,635 | 0,000 / 0,000 | 32,270 / 133,350 | 100,00% / 100,00% | 518,464 |
| Darriélia | 25.171.498 / 16.919.686 | 0,961 | 240,247 | 251,715 / 169,197 | 240,247 / 169,197 | 11,468 / 0,000 | 0,000 / 71,050 | 95,44% / 100,00% | 111,475 |
| Celseena | 13.006.166 / 9.222.604 | 1,098 | 120,780 | 130,062 / 92,226 | 120,780 / 92,226 | 9,282 / 0,000 | 0,000 / 28,554 | 92,86% / 100,00% | 210,816 |
| Mirseara | 33.328.650 / 28.483.733 | 1,049 | 283,294 | 333,287 / 284,837 | 283,294 / 283,294 | 49,993 / 1,543 | 0,000 / 0,000 | 85,00% / 99,46% | 117,514 |
| Ilvaíria | 12.071.922 / 8.513.701 | 1,309 | 248,642 | 120,719 / 85,137 | 120,719 / 85,137 | 0,000 / 0,000 | 127,923 / 163,505 | 100,00% / 100,00% | 188,444 |
| Éridiana | 33.637.635 / 27.682.114 | 1,362 | 285,920 | 336,376 / 276,821 | 285,920 / 276,821 | 50,456 / 0,000 | 0,000 / 9,099 | 85,00% / 100,00% | 315,873 |
| Calroosa | 37.169.149 / 29.409.486 | 1,019 | 315,938 | 371,691 / 294,095 | 315,938 / 294,095 | 55,753 / 0,000 | 0,000 / 21,843 | 85,00% / 100,00% | 187,525 |
| Faltauna | 21.856.332 / 21.477.584 | 1,032 | 185,779 | 218,563 / 214,776 | 185,779 / 185,779 | 32,784 / 28,997 | 0,000 / 0,000 | 85,00% / 86,50% | 363,301 |

As seeds `4`, `32` e `64` também passaram pelas verificações físicas nos dois perfis com água a 45%. Velleana (`country:2`, seed `4`) mantém potencial material zero. Os resultados representam projeções para um mês de referência. O efeito da combinação de densidade e orçamento sobre a recuperação de crises e a trajetória demográfica ainda depende da simulação mensal.

### 17.3 P2-03 — Fechamento fiscal por 1, 5 e 10 anos

Foram usadas as seeds textuais `0`, `4`, `32` e `64` com água a 45%, densidade de 0,25–0,50, tributos de 25% e oito países por mundo. Cada par foi comparado integralmente na abertura, descontando apenas a taxa autorizada de 22% ou 24%. Após escolher a nação, os comandos apenas avançaram o calendário. Os horizontes foram 12, 60 e 120 fechamentos, com PIB, população, taxas e índices constantes. São ensaios fiscais estáticos. A projeção de recuperação das próximas tarefas depende de efeitos ausentes neste ensaio.

O quadro agrega os valores dos 32 países dos quatro mundos por orçamento. Valores em bilhões de LM. Receita e PIB foram iguais entre perfis em cada horizonte. O maior índice de dívida/PIB refere-se a um país no fim de cada horizonte.

| Anos | Orçamento | PIB anual | Receita acumulada | Tesouro final | Dívida final | Dívida/PIB agregada | Maior dívida/PIB nacional | Juros pagos acumulados | Emissão acumulada | Amortização acumulada | País-meses sem caixa |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22% | 9.545,17 | 2.386,29 | 422,91 | 4.121,12 | 43,17% | 64,54% | 202,79 | 0,00 | 61,75 | 0 |
| 1 | 24% | 9.545,17 | 2.386,29 | 291,77 | 4.182,49 | 43,82% | 64,54% | 204,39 | 0,00 | 0,38 | 0 |
| 5 | 22% | 9.545,17 | 11.931,46 | 521,14 | 3.848,47 | 40,32% | 64,54% | 977,33 | 0,00 | 334,40 | 0 |
| 5 | 24% | 9.545,17 | 11.931,46 | 97,17 | 4.450,31 | 46,62% | 75,59% | 1.048,62 | 269,49 | 2,05 | 528 |
| 10 | 22% | 9.545,17 | 23.862,92 | 683,27 | 3.460,66 | 36,26% | 67,49% | 1.859,17 | 15,04 | 737,25 | 91 |
| 10 | 24% | 9.545,17 | 23.862,92 | 61,51 | 5.201,44 | 54,49% | 98,28% | 2.312,67 | 1.023,04 | 4,47 | 1.795 |

Em todos os horizontes e perfis, os juros não pagos e os cortes operacionais foram zero. Nenhum país chegou à faixa de 135% do PIB, usada como referência de proximidade a 90% do teto de emissão. Houve 3.840 país-meses por perfil no horizonte de dez anos. Nos meses sem caixa, os pagamentos puderam continuar por arrecadação e crédito. O menor orçamento conservou mais caixa e amortizou mais principal, ao custo de menor verba de serviços.

#### Resultados por seed

Cada célula traz os três horizontes na ordem **1 / 5 / 10 anos**. PIB, caixa, dívida, receita, juros, emissão e amortização em bilhões de LM. A dívida/PIB usa as somas dos países do próprio mundo. Juros não pagos, cortes e proximidade do teto foram zero nas quatro seeds.

| Seed | Orçamento | PIB | Tesouro final | Dívida final | Dívida/PIB (%) | Receita acumulada | Juros pagos | Emissão | Amortização | País-meses sem caixa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `0` | 22% | 2.542,42 | 115,33 / 143,45 / 185,64 | 1.128,86 / 1.063,25 / 964,82 | 44,40 / 41,82 / 37,95 | 635,60 / 3.178,02 / 6.356,04 | 55,20 / 266,56 / 507,31 | 0,00 / 0,00 / 0,00 | 14,75 / 80,36 / 178,79 | 0 / 0 / 0 |
| `0` | 24% | 2.542,42 | 78,82 / 14,28 / 4,53 | 1.143,61 / 1.204,39 / 1.401,59 | 44,98 / 47,37 / 55,13 | 635,60 / 3.178,02 / 6.356,04 | 55,61 / 282,64 / 616,70 | 0,00 / 60,78 / 257,98 | 0,00 / 0,00 / 0,00 | 0 / 112 / 457 |
| `4` | 22% | 2.168,18 | 103,80 / 152,42 / 222,98 | 640,33 / 526,89 / 362,25 | 29,53 / 24,30 / 16,71 | 542,05 / 2.710,23 / 5.420,46 | 28,02 / 126,14 / 216,17 | 0,00 / 0,00 / 0,00 | 25,92 / 139,36 / 304,00 | 0 / 0 / 0 |
| `4` | 24% | 2.168,18 | 85,36 / 59,08 / 45,13 | 665,87 / 667,33 / 692,41 | 30,71 / 30,78 / 31,94 | 542,05 / 2.710,23 / 5.420,46 | 28,64 / 143,11 / 290,54 | 0,00 / 3,13 / 30,64 | 0,38 / 2,05 / 4,47 | 0 / 33 / 211 |
| `32` | 22% | 2.099,31 | 92,59 / 106,23 / 130,55 | 1.006,99 / 964,32 / 902,60 | 47,97 / 45,94 / 42,99 | 524,83 / 2.624,14 / 5.248,29 | 50,50 / 246,11 / 474,96 | 0,00 / 0,00 / 2,83 | 9,55 / 52,22 / 116,78 | 0 / 0 / 41 |
| `32` | 24% | 2.099,31 | 59,88 / 6,96 / 2,25 | 1.016,54 / 1.090,08 / 1.300,98 | 48,42 / 51,93 / 61,97 | 524,83 / 2.624,14 / 5.248,29 | 50,77 / 261,20 / 581,79 | 0,00 / 73,54 / 284,44 | 0,00 / 0,00 / 0,00 | 0 / 205 / 625 |
| `64` | 22% | 2.735,25 | 111,18 / 119,04 / 144,10 | 1.344,94 / 1.294,01 / 1.231,00 | 49,17 / 47,31 / 45,00 | 683,81 / 3.419,07 / 6.838,13 | 69,07 / 338,51 / 660,72 | 0,00 / 0,00 / 12,20 | 11,54 / 62,47 / 137,68 | 0 / 0 / 50 |
| `64` | 24% | 2.735,25 | 67,71 / 16,85 / 9,59 | 1.356,48 / 1.488,51 / 1.806,46 | 49,59 / 54,42 / 66,04 | 683,81 / 3.419,07 / 6.838,13 | 69,37 / 361,67 / 823,64 | 0,00 / 132,03 / 449,98 | 0,00 / 0,00 / 0,00 | 0 / 178 / 502 |

#### Seed `0` — primeiro fechamento, 31/01/2030

Valores em bilhões de LM. Receitas, saldos de abertura e juros devidos são os mesmos nos dois perfis. A operação efetiva coincidiu com a autorizada e os juros foram pagos integralmente em todos os casos. A emissão foi zero. Pares na ordem **22% / 24%**.

| Nação | PIB anual | Tesouro inicial | Dívida inicial | Receita | Juros devidos e pagos | Operação | Saldo fiscal | Amortização | Tesouro final | Dívida final |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 360,488 | 16,978 | 193,222 | 7,510 | 0,828 | 6,609 / 7,210 | 0,073 / -0,528 | 0,051 / 0,000 | 17,000 / 16,450 | 193,171 / 193,222 |
| Darriélia | 249,172 | 7,789 | 97,810 | 5,191 | 0,373 | 4,568 / 4,983 | 0,250 / -0,165 | 0,175 / 0,000 | 7,865 / 7,625 | 97,634 / 97,810 |
| Celseena | 147,325 | 7,375 | 57,237 | 3,069 | 0,217 | 2,701 / 2,946 | 0,151 / -0,094 | 0,106 / 0,000 | 7,420 / 7,280 | 57,131 / 57,237 |
| Mirseara | 406,683 | 20,862 | 200,660 | 8,473 | 0,832 | 7,456 / 8,134 | 0,185 / -0,493 | 0,130 / 0,000 | 20,918 / 20,370 | 200,531 / 200,660 |
| Ilvaíria | 178,295 | 8,210 | 60,189 | 3,714 | 0,218 | 3,269 / 3,566 | 0,228 / -0,070 | 0,159 / 0,000 | 8,278 / 8,140 | 60,030 / 60,189 |
| Éridiana | 539,594 | 18,591 | 273,089 | 11,242 | 1,143 | 9,893 / 10,792 | 0,206 / -0,694 | 0,144 / 0,000 | 18,652 / 17,897 | 272,945 / 273,089 |
| Calroosa | 348,160 | 12,538 | 102,497 | 7,253 | 0,357 | 6,383 / 6,963 | 0,514 / -0,067 | 0,360 / 0,000 | 12,692 / 12,471 | 102,137 / 102,497 |
| Faltauna | 312,699 | 16,670 | 158,903 | 6,515 | 0,666 | 5,733 / 6,254 | 0,115 / -0,406 | 0,081 / 0,000 | 16,704 / 16,264 | 158,822 / 158,903 |

Para os recursos da mesma abertura, os fluxos do primeiro mês coincidiram com a projeção quantizada do perfil adotado na seção 17.2. Materiais foram registrados como capacidade potencial.

#### Crise e recuperação sintéticas

O país de referência inicia com PIB de LM 240 bilhões, dívida de LM 360 bilhões e tesouro zero. Com tributos de 10% e orçamento de 24%, o crédito foi zero, os juros não pagos somaram LM 0,7 bilhão por mês e a operação ficou integralmente sem financiamento nos seis primeiros meses. No mês 7, foi montada uma nova entrada para a função pura, com tributos de 40% e orçamento de 15%. A operação voltou a ser financiada já nesse mês. O cenário mantém PIB e índices fixos durante todo o ensaio.

| Mês | Operação paga (B LM) | Juros não pagos (B LM) | Tesouro final (B LM) | Dívida final (B LM) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0,000 | 0,700 | 0,000 | 360,000 |
| 6 | 0,000 | 0,700 | 0,000 | 360,000 |
| 7 | 3,000 | 0,000 | 2,300 | 360,000 |
| 12 | 3,000 | 0,000 | 8,988 | 355,128 |
| 60 | 3,000 | 0,000 | 50,309 | 258,712 |
| 120 | 3,000 | 0,000 | 123,630 | 87,631 |

A continuação foi comparada nas oito partidas (quatro seeds, dois orçamentos), com a mesma divisão dos comandos e até dez restaurações por partida. Foram usados pontos antes, no dia e após janeiro, além de pontos intermediários até 2040. Nos três horizontes, o estado inteiro, incluindo o PRNG e o último lançamento, coincidiu com a partida contínua. O teste automatizado também verificou a equivalência entre avanços diários e lotes de até 31 dias, descontando a revisão.

### 17.4 P2-04 — Evolução no motor TypeScript real

As seeds `0`, `4`, `32` e `64`, com água a 45%, foram executadas por 100 anos em cada orçamento. A comparação pareada mudou apenas 22% para 24% do PIB. O perfil inicial usou tributos de 25%, densidade de 0,25–0,50 milhão por hexágono e a referência de 24% para financiar serviços. Após escolher a nação, os comandos só avançaram o calendário. Foram verificadas 76.800 transições país-mês na amostra de referência e 38.400 no smoke de dez anos com as 20 seeds adicionais `100` a `119`, também pareadas. Os pontos de leitura são o último fechamento de cada horizonte. O ensaio usa produção física fixa, sem comércio, investimentos, decisões do jogador ou IA.

Em cada mês, os ensaios conferiram as identidades físicas e fiscais, PIB e população positivos, faixas dos indicadores, o vínculo entre abertura e mês anterior e a igualdade de infraestrutura e tecnologia. As oito trajetórias de referência permaneceram idênticas após sete restaurações por partida, incluindo a abertura, janeiro e as cinco datas do ensaio. Estado, cursor, qualidade registrada e PRNG coincidiram.

#### Distribuições nacionais aos 1, 5, 10, 50 e 100 anos

Cada célula contém **mínimo / mediana / máximo** dos 32 países de cada orçamento. PIB em bilhões de LM, PIB per capita em LM por pessoa, população em milhões de pessoas e taxas e cobertura em %.

| Anos | Orçamento | PIB por país | PIB per capita | PIB, taxa anual | Inflação | Desemprego | População | Taxa demográfica anual | Cobertura realizada |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22% | 39,52 / 294,71 / 738,68 | 11.522 / 15.409 / 24.011 | 0,58 / 2,07 / 4,57 | 3,38 / 4,25 / 7,37 | 5,49 / 8,37 / 10,01 | 2,51 / 20,82 / 37,16 | 0,23 / 0,53 / 1,08 | 84,36 / 100,00 / 100,00 |
| 1 | 24% | 39,52 / 294,71 / 738,69 | 11.522 / 15.409 / 24.011 | 0,59 / 2,08 / 4,58 | 3,38 / 4,25 / 7,37 | 5,49 / 8,37 / 10,00 | 2,51 / 20,83 / 37,16 | 0,24 / 0,53 / 1,08 | 84,36 / 100,00 / 100,00 |
| 5 | 22% | 41,86 / 316,20 / 846,08 | 11.894 / 16.483 / 27.297 | 0,66 / 1,86 / 4,14 | 3,32 / 4,15 / 7,63 | 5,40 / 8,53 / 10,40 | 2,53 / 21,17 / 38,19 | 0,21 / 0,54 / 1,05 | 81,65 / 100,00 / 100,00 |
| 5 | 24% | 41,89 / 316,43 / 846,36 | 11.898 / 16.489 / 27.301 | 0,69 / 1,87 / 4,15 | 3,34 / 4,16 / 7,64 | 5,37 / 8,50 / 10,35 | 2,53 / 21,18 / 38,20 | 0,22 / 0,55 / 1,06 | 81,64 / 100,00 / 100,00 |
| 10 | 22% | 43,27 / 337,88 / 974,96 | 12.353 / 17.740 / 31.371 | 0,66 / 1,73 / 3,60 | 3,40 / 4,12 / 7,78 | 6,02 / 8,62 / 10,34 | 2,57 / 21,54 / 39,53 | 0,25 / 0,55 / 0,96 | 78,98 / 100,00 / 100,00 |
| 10 | 24% | 43,38 / 338,64 / 976,18 | 12.371 / 17.758 / 31.388 | 0,70 / 1,78 / 3,62 | 3,42 / 4,14 / 7,80 | 5,97 / 8,54 / 10,27 | 2,57 / 21,57 / 39,58 | 0,27 / 0,58 / 0,98 | 78,93 / 100,00 / 100,00 |
| 50 | 22% | 51,96 / 577,42 / 1.653,67 | 14.381 / 23.931 / 56.250 | 0,19 / 0,85 / 1,54 | 3,41 / 4,34 / 8,74 | 8,20 / 9,33 / 10,88 | 2,88 / 26,18 / 52,58 | 0,21 / 0,60 / 0,79 | 68,99 / 94,40 / 100,00 |
| 50 | 24% | 43,08 / 526,33 / 1.686,78 | 10.171 / 19.998 / 56.593 | -1,16 / 0,40 / 1,59 | 2,86 / 4,59 / 9,40 | 8,08 / 10,10 / 12,48 | 2,91 / 26,28 / 53,29 | -0,05 / 0,50 / 0,83 | 69,66 / 94,79 / 100,00 |
| 100 | 22% | 54,58 / 795,05 / 2.074,77 | 13.024 / 22.649 / 67.842 | -0,03 / 0,04 / 0,95 | 3,35 / 7,26 / 9,49 | 8,75 / 10,95 / 11,43 | 3,14 / 34,70 / 66,35 | 0,11 / 0,28 / 0,79 | 64,00 / 76,31 / 100,00 |
| 100 | 24% | 28,62 / 458,32 / 2.109,05 | 7.500 / 16.437 / 49.893 | -1,49 / -0,32 / 0,93 | 3,41 / 7,08 / 9,80 | 8,74 / 11,13 / 13,06 | 2,67 / 31,75 / 67,70 | -0,40 / 0,22 / 0,80 | 64,15 / 86,27 / 100,00 |

| Anos | Orçamento | Saúde | Educação | Igualdade | Qualidade | Aprovação | Estabilidade | Tesouro (B LM) | Dívida/PIB (%) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22% | 26,04 / 41,36 / 75,90 | 28,72 / 42,18 / 71,87 | 42,44 / 45,43 / 52,55 | 54,80 / 60,53 / 75,81 | 51,47 / 55,30 / 63,10 | 52,87 / 57,06 / 64,87 | 2,01 / 12,27 / 29,67 | 21,30 / 43,55 / 63,03 |
| 1 | 24% | 26,28 / 41,54 / 75,99 | 28,93 / 42,35 / 71,96 | 43,64 / 46,59 / 52,79 | 55,01 / 60,71 / 75,96 | 51,61 / 55,43 / 63,23 | 52,91 / 57,15 / 64,94 | 1,31 / 8,62 / 19,56 | 22,70 / 44,15 / 63,03 |
| 5 | 22% | 31,90 / 43,67 / 69,86 | 33,71 / 44,16 / 67,90 | 41,41 / 42,95 / 45,51 | 56,21 / 61,15 / 74,24 | 50,41 / 55,62 / 61,20 | 51,26 / 56,39 / 63,82 | 2,27 / 16,02 / 39,47 | 12,55 / 36,02 / 57,96 |
| 5 | 24% | 32,79 / 44,48 / 70,26 | 34,56 / 44,84 / 68,33 | 43,10 / 44,64 / 47,19 | 56,71 / 61,64 / 74,60 | 51,04 / 56,26 / 61,66 | 51,63 / 56,71 / 64,08 | 0,00 / 0,00 / 19,80 | 19,53 / 40,97 / 66,64 |
| 10 | 22% | 36,53 / 45,76 / 64,50 | 37,86 / 45,78 / 64,35 | 41,45 / 42,84 / 44,99 | 57,29 / 62,16 / 72,61 | 51,48 / 56,40 / 59,41 | 52,05 / 56,10 / 62,48 | 2,84 / 22,33 / 68,71 | 1,87 / 27,12 / 53,32 |
| 10 | 24% | 37,98 / 47,08 / 65,28 | 39,12 / 46,92 / 65,14 | 43,18 / 44,57 / 46,69 | 57,99 / 62,87 / 73,13 | 52,41 / 57,34 / 60,35 | 52,58 / 56,63 / 62,87 | 0,00 / 0,00 / 23,48 | 15,76 / 41,61 / 76,93 |
| 50 | 22% | 47,05 / 50,50 / 55,21 | 47,57 / 50,95 / 56,11 | 41,04 / 42,32 / 43,19 | 57,70 / 63,34 / 69,43 | 45,06 / 57,22 / 65,57 | 50,42 / 57,29 / 60,36 | 38,80 / 421,93 / 1.494,63 | 0,00 / 0,00 / 0,00 |
| 50 | 24% | 33,58 / 50,63 / 57,25 | 36,12 / 50,96 / 58,09 | 25,07 / 43,30 / 44,95 | 48,90 / 61,45 / 70,48 | 27,97 / 55,65 / 67,13 | 30,32 / 55,20 / 61,26 | 0,00 / 0,00 / 335,10 | 0,00 / 68,97 / 194,52 |
| 100 | 22% | 47,74 / 50,79 / 54,83 | 48,42 / 51,48 / 55,54 | 40,59 / 40,98 / 42,74 | 56,52 / 60,08 / 69,41 | 43,20 / 53,64 / 64,07 | 48,84 / 52,62 / 60,07 | 134,34 / 1.451,72 / 4.410,57 | 0,00 / 0,00 / 0,00 |
| 100 | 24% | 6,05 / 32,53 / 55,76 | 8,61 / 34,18 / 56,47 | 20,97 / 28,67 / 44,41 | 38,34 / 52,27 / 69,20 | 9,55 / 39,42 / 64,74 | 18,54 / 37,42 / 60,96 | 0,00 / 0,00 / 1.324,08 | 0,00 / 177,91 / 319,22 |

PIB e população nas colunas seguintes são somas dos quatro mundos. Fluxos fiscais acumulados em bilhões de LM. Cortes e cobertura abaixo de 85% contam países-mês. A dívida/PIB das distribuições acima é nacional, com cada país pesando igualmente.

| Anos | Orçamento | PIB total | População total | Emissões | Amortizações | Juros não pagos | Cortes operacionais | Cobertura <85% |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22% | 9.764,47 | 605,11 | 0,00 | 63,96 | 0,00 | 0 | 88 |
| 1 | 24% | 9.764,64 | 605,11 | 0,00 | 0,45 | 0,00 | 0 | 88 |
| 5 | 22% | 10.695,92 | 618,34 | 0,00 | 402,38 | 0,00 | 0 | 472 |
| 5 | 24% | 10.701,97 | 618,53 | 228,78 | 4,59 | 0,00 | 0 | 472 |
| 10 | 22% | 11.880,70 | 635,80 | 0,00 | 1.033,41 | 0,00 | 0 | 996 |
| 10 | 24% | 11.901,77 | 636,54 | 799,48 | 16,82 | 0,00 | 0 | 998 |
| 50 | 22% | 20.500,69 | 796,12 | 0,00 | 4.182,87 | 0,00 | 0 | 5.705 |
| 50 | 24% | 18.887,83 | 799,94 | 9.149,74 | 592,06 | 0,00 | 2.764 | 5.760 |
| 100 | 22% | 26.511,28 | 998,97 | 0,00 | 4.182,87 | 0,00 | 0 | 15.807 |
| 100 | 24% | 18.764,59 | 942,95 | 14.242,79 | 881,81 | 2.358,72 | 13.604 | 15.068 |

No smoke, cada orçamento chegou a 19.200 países-mês. Ambos terminaram sem corte ou juros não pagos. Com 22%, a emissão foi zero e a amortização somou LM 6.082,12 bilhões. Com 24%, foram LM 4.140,97 bilhões de emissão e 100,85 de amortização. Ao fim, a cobertura mínima foi 79,42% e 79,37%, respectivamente, e os maiores índices de dívida foram 57,68% e 80,20%.

#### Trajetórias da seed `0`

Cada sequência segue a ordem **início / 1 / 5 / 10 / 50 / 100 anos**. Valores monetários em bilhões de LM, população em milhões e cobertura em %. A coluna de dívida mostra dívida/PIB. As condições iniciais são comuns aos dois orçamentos.

| País | Orçamento | PIB | População | Cobertura | Dívida/PIB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 22% | 360,5 / 364,5 / 378,3 / 398,5 / 620,7 / 839,6 | 24,3 / 24,4 / 24,8 / 25,4 / 33,0 / 45,0 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 83,6 | 53,6 / 52,8 / 49,8 / 45,0 / 0,0 / 0,0 |
| Arraélia | 24% | 360,5 / 364,5 / 378,6 / 399,8 / 414,8 / 382,8 | 24,3 / 24,4 / 24,8 / 25,4 / 32,5 / 39,1 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 96,2 | 53,6 / 53,0 / 55,0 / 62,4 / 163,7 / 177,4 |
| Darriélia | 22% | 249,2 / 251,8 / 260,0 / 271,9 / 401,4 / 483,4 | 16,9 / 17,0 / 17,4 / 17,9 / 23,1 / 29,7 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 80,9 | 39,3 / 38,0 / 32,9 / 25,3 / 0,0 / 0,0 |
| Darriélia | 24% | 249,2 / 251,8 / 260,2 / 272,7 / 383,5 / 238,9 | 16,9 / 17,0 / 17,4 / 17,9 / 23,4 / 26,9 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 89,3 | 39,3 / 38,8 / 38,3 / 40,4 / 133,7 / 239,2 |
| Celseena | 22% | 147,3 / 150,1 / 161,3 / 175,9 / 299,3 / 342,0 | 9,2 / 9,3 / 9,5 / 9,8 / 12,7 / 15,5 | 100,0 / 100,0 / 100,0 / 100,0 / 95,3 / 77,7 | 38,9 / 37,2 / 30,6 / 21,5 / 0,0 / 0,0 |
| Celseena | 24% | 147,3 / 150,1 / 161,4 / 176,3 / 305,1 / 348,1 | 9,2 / 9,3 / 9,5 / 9,8 / 12,8 / 15,9 | 100,0 / 100,0 / 100,0 / 100,0 / 94,1 / 76,2 | 38,9 / 38,1 / 35,5 / 33,5 / 29,4 / 57,4 |
| Mirseara | 22% | 406,7 / 412,6 / 433,9 / 460,5 / 610,2 / 649,8 | 28,5 / 28,6 / 29,2 / 29,9 / 35,2 / 39,3 | 99,5 / 98,9 / 97,0 / 94,6 / 80,6 / 72,0 | 49,3 / 48,2 / 43,8 / 37,4 / 0,0 / 0,0 |
| Mirseara | 24% | 406,7 / 412,6 / 434,2 / 461,6 / 441,1 / 274,8 | 28,5 / 28,6 / 29,2 / 30,0 / 35,0 / 32,5 | 99,5 / 98,9 / 97,0 / 94,5 / 81,0 / 87,2 | 49,3 / 48,6 / 48,0 / 52,4 / 178,6 / 286,8 |
| Ilvaíria | 22% | 178,3 / 184,7 / 214,2 / 252,0 / 550,3 / 925,9 | 8,5 / 8,6 / 8,9 / 9,3 / 12,8 / 18,8 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 100,0 | 33,8 / 31,5 / 22,2 / 11,1 / 0,0 / 0,0 |
| Ilvaíria | 24% | 178,3 / 184,7 / 214,3 / 252,3 / 561,1 / 966,8 | 8,5 / 8,6 / 8,9 / 9,3 / 13,0 / 19,4 | 100,0 / 100,0 / 100,0 / 100,0 / 100,0 / 100,0 | 33,8 / 32,6 / 28,1 / 23,9 / 0,0 / 0,0 |
| Éridiana | 22% | 539,6 / 559,5 / 653,4 / 771,8 / 1.415,6 / 1.594,7 | 27,7 / 27,9 / 28,7 / 29,7 / 36,0 / 41,0 | 100,0 / 100,0 / 99,8 / 96,5 / 79,4 / 69,8 | 50,6 / 48,5 / 39,1 / 28,1 / 0,0 / 0,0 |
| Éridiana | 24% | 539,6 / 559,5 / 653,6 / 772,8 / 1.429,7 / 874,1 | 27,7 / 27,9 / 28,7 / 29,7 / 36,4 / 38,0 | 100,0 / 100,0 / 99,8 / 96,4 / 78,5 / 75,3 | 50,6 / 48,8 / 44,8 / 42,8 / 71,8 / 239,2 |
| Calroosa | 22% | 348,2 / 354,9 / 382,3 / 418,1 / 647,4 / 703,8 | 29,4 / 29,5 / 29,9 / 30,5 / 36,9 / 42,5 | 100,0 / 100,0 / 100,0 / 100,0 / 85,6 / 74,3 | 29,4 / 27,6 / 20,1 / 10,2 / 0,0 / 0,0 |
| Calroosa | 24% | 348,2 / 354,9 / 382,5 / 419,1 / 657,6 / 717,6 | 29,4 / 29,5 / 29,9 / 30,6 / 37,4 / 43,4 | 100,0 / 100,0 / 100,0 / 100,0 / 84,6 / 72,8 | 29,4 / 28,9 / 26,8 / 24,5 / 5,7 / 0,0 |
| Faltauna | 22% | 312,7 / 316,2 / 326,9 / 339,7 / 404,0 / 416,8 | 21,5 / 21,6 / 21,8 / 22,1 / 24,8 / 27,3 | 86,5 / 86,2 / 85,3 / 84,1 / 74,8 / 68,1 | 50,8 / 49,9 / 46,6 / 41,8 / 0,0 / 0,0 |
| Faltauna | 24% | 312,7 / 316,2 / 327,1 / 340,5 / 270,7 / 164,9 | 21,5 / 21,6 / 21,8 / 22,1 / 24,4 / 21,5 | 86,5 / 86,2 / 85,3 / 84,0 / 76,2 / 86,4 | 50,8 / 50,2 / 50,8 / 57,6 / 194,5 / 319,2 |

| País | Orçamento | Saúde | Educação | Igualdade | Qualidade de vida | Aprovação | Estabilidade |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arraélia | 22% | 29,6 / 31,1 / 36,3 / 40,9 / 50,7 / 51,3 | 30,1 / 31,5 / 36,0 / 40,3 / 51,0 / 51,9 | 63,8 / 51,8 / 42,2 / 42,4 / 42,7 / 41,4 | 56,0 / 56,6 / 57,8 / 59,8 / 64,5 / 61,0 | 45,1 / 52,3 / 54,8 / 57,5 / 64,1 / 59,5 | 79,2 / 55,7 / 54,6 / 56,2 / 60,0 / 55,8 |
| Arraélia | 24% | 29,6 / 31,3 / 37,2 / 42,4 / 38,3 / 27,9 | 30,1 / 31,7 / 36,8 / 41,7 / 39,7 / 29,1 | 63,8 / 51,9 / 43,9 / 44,1 / 30,9 / 28,7 | 56,0 / 56,7 / 58,3 / 60,6 / 56,8 / 50,8 | 45,1 / 52,4 / 55,5 / 58,6 / 49,0 / 40,0 | 79,2 / 55,8 / 55,0 / 56,8 / 43,7 / 37,0 |
| Darriélia | 22% | 37,9 / 38,6 / 41,1 / 43,4 / 48,5 / 48,8 | 32,9 / 33,8 / 37,1 / 40,3 / 48,6 / 49,4 | 58,6 / 47,8 / 42,1 / 42,3 / 42,5 / 41,1 | 59,1 / 58,2 / 58,9 / 60,1 / 63,3 / 59,1 | 63,2 / 54,6 / 53,6 / 55,3 / 59,7 / 54,1 | 55,1 / 55,3 / 54,8 / 55,8 / 58,4 / 53,2 |
| Darriélia | 24% | 37,9 / 38,8 / 41,9 / 44,7 / 50,6 / 16,2 | 32,9 / 34,0 / 37,9 / 41,6 / 50,8 / 19,3 | 58,6 / 48,5 / 43,8 / 44,0 / 43,5 / 21,5 | 59,1 / 58,4 / 59,4 / 60,8 / 63,6 / 43,5 | 63,2 / 54,7 / 54,2 / 56,3 / 60,3 / 25,2 | 55,1 / 55,4 / 55,2 / 56,4 / 58,7 / 24,9 |
| Celseena | 22% | 42,7 / 43,1 / 44,4 / 45,7 / 48,4 / 48,5 | 38,4 / 39,0 / 41,1 / 43,2 / 48,7 / 49,2 | 43,7 / 43,4 / 42,9 / 42,9 / 42,3 / 41,0 | 60,5 / 60,4 / 61,2 / 62,0 / 63,0 / 59,1 | 61,6 / 55,6 / 55,5 / 56,6 / 58,2 / 52,8 | 66,7 / 57,0 / 56,3 / 57,0 / 57,5 / 52,6 |
| Celseena | 24% | 42,7 / 43,3 / 45,2 / 46,9 / 50,5 / 50,7 | 38,4 / 39,1 / 41,8 / 44,4 / 50,8 / 51,4 | 43,7 / 44,6 / 44,6 / 44,7 / 44,0 / 42,7 | 60,5 / 60,6 / 61,6 / 62,7 / 63,9 / 59,8 | 61,6 / 55,8 / 56,1 / 57,5 / 59,3 / 53,8 | 66,7 / 57,1 / 56,7 / 57,5 / 58,0 / 53,0 |
| Mirseara | 22% | 39,1 / 39,7 / 41,7 / 43,5 / 47,6 / 47,9 | 29,3 / 30,4 / 34,2 / 37,9 / 47,6 / 48,5 | 47,4 / 44,3 / 42,2 / 42,2 / 41,3 / 40,7 | 58,6 / 57,3 / 57,9 / 58,6 / 58,7 / 56,9 | 60,7 / 53,6 / 52,8 / 53,9 / 54,0 / 51,7 | 59,2 / 54,8 / 53,9 / 54,3 / 53,0 / 50,7 |
| Mirseara | 24% | 39,1 / 39,8 / 42,4 / 44,7 / 37,2 / 7,5 | 29,3 / 30,6 / 35,0 / 39,1 / 38,3 / 10,0 | 47,4 / 45,5 / 43,9 / 43,9 / 27,7 / 21,4 | 58,6 / 57,5 / 58,4 / 59,3 / 51,8 / 39,4 | 60,7 / 53,8 / 53,5 / 54,8 / 39,3 / 20,0 | 59,2 / 54,9 / 54,3 / 54,8 / 35,7 / 21,5 |
| Ilvaíria | 22% | 66,0 / 65,1 / 62,0 / 59,3 / 53,9 / 53,6 | 73,1 / 71,9 / 67,8 / 64,0 / 55,0 / 54,3 | 48,7 / 45,2 / 45,1 / 44,6 / 43,0 / 42,7 | 71,6 / 73,4 / 72,3 / 70,9 / 68,2 / 68,1 | 51,0 / 60,3 / 60,8 / 59,0 / 55,1 / 55,0 | 74,2 / 63,4 / 62,8 / 61,7 / 59,5 / 59,4 |
| Ilvaíria | 24% | 66,0 / 65,2 / 62,6 / 60,3 / 55,9 / 55,8 | 73,1 / 72,0 / 68,2 / 64,8 / 57,0 / 56,5 | 48,7 / 46,4 / 46,8 / 46,3 / 44,8 / 44,4 | 71,6 / 73,6 / 72,6 / 71,5 / 69,2 / 69,2 | 51,0 / 60,5 / 61,3 / 59,7 / 56,5 / 56,5 | 74,2 / 63,5 / 63,1 / 62,1 / 60,3 / 60,3 |
| Éridiana | 22% | 49,9 / 50,0 / 50,4 / 50,7 / 51,4 / 51,4 | 61,7 / 61,1 / 59,1 / 57,2 / 52,6 / 52,2 | 48,0 / 45,2 / 44,9 / 44,3 / 41,6 / 40,8 | 66,8 / 68,0 / 67,9 / 66,9 / 62,4 / 60,1 | 59,5 / 59,0 / 59,2 / 57,8 / 51,7 / 48,5 | 56,3 / 60,0 / 60,4 / 59,3 / 54,0 / 51,2 |
| Éridiana | 24% | 49,9 / 50,2 / 51,1 / 51,9 / 53,5 / 20,1 | 61,7 / 61,2 / 59,6 / 58,1 / 54,6 / 23,7 | 48,0 / 46,4 / 46,6 / 46,0 / 43,3 / 21,1 | 66,8 / 68,2 / 68,4 / 67,5 / 63,2 / 44,8 | 59,5 / 59,1 / 59,7 / 58,6 / 52,8 / 20,0 | 56,3 / 60,1 / 60,7 / 59,7 / 54,5 / 22,7 |
| Calroosa | 22% | 25,4 / 26,8 / 31,9 / 36,5 / 47,1 / 47,7 | 33,0 / 33,9 / 36,9 / 39,8 / 47,6 / 48,4 | 47,1 / 43,7 / 42,9 / 42,9 / 41,6 / 40,8 | 54,1 / 55,3 / 57,1 / 58,8 / 59,7 / 57,3 | 46,8 / 52,3 / 55,6 / 58,0 / 59,4 / 56,3 | 66,7 / 53,6 / 54,5 / 55,9 / 55,3 / 52,3 |
| Calroosa | 24% | 25,4 / 27,1 / 32,8 / 38,0 / 49,3 / 49,9 | 33,0 / 34,0 / 37,6 / 41,0 / 49,8 / 50,6 | 47,1 / 44,9 / 44,5 / 44,6 / 43,3 / 42,5 | 54,1 / 55,5 / 57,6 / 59,5 / 60,6 / 58,1 | 46,8 / 52,5 / 56,3 / 59,0 / 60,7 / 57,3 | 66,7 / 53,7 / 54,9 / 56,4 / 55,9 / 52,8 |
| Faltauna | 22% | 36,2 / 37,2 / 40,6 / 43,6 / 50,1 / 50,5 | 42,0 / 42,5 / 44,4 / 46,2 / 50,8 / 51,2 | 43,2 / 43,1 / 41,7 / 41,7 / 41,1 / 40,7 | 58,8 / 56,8 / 57,4 / 58,2 / 58,5 / 57,0 | 56,2 / 52,3 / 52,0 / 53,1 / 53,6 / 51,6 | 67,2 / 53,6 / 52,3 / 52,8 / 52,2 / 50,4 |
| Faltauna | 24% | 36,2 / 37,4 / 41,4 / 45,0 / 34,3 / 6,0 | 42,0 / 42,7 / 45,1 / 47,4 / 36,8 / 8,6 | 43,2 / 44,3 / 43,4 / 43,4 / 25,1 / 21,4 | 58,8 / 57,0 / 57,9 / 58,9 / 49,3 / 38,4 | 56,2 / 52,5 / 52,6 / 54,0 / 34,8 / 18,5 | 67,2 / 53,7 / 52,7 / 53,4 / 31,2 / 20,5 |

#### Alertas, recuperação e sensibilidade

- **Convergência e limites.** Nas duas amostras, todos os indicadores permaneceram finitos e dentro dos domínios. A contagem de saturações nos pisos e tetos dos índices e taxas monitorados foi zero, usando tolerância de 10⁻¹⁰ exclusivamente no relatório. O maior ganho de PIB per capita até o ano 50 foi 2,43× o inicial (Melvaria, seed `64`, 24%). Até o ano 100 o maior foi 2,91× (a mesma nação, com 22%). A verificação automatizada cobre a falha atômica se o PIB exceder o teto.
- **Orçamento e serviços.** Aos dez anos, 24% elevou as medianas de saúde e educação em cerca de 1,3 e 1,1 ponto, e a qualidade mediana em 0,71 ponto. No ano 100, a mediana de qualidade caiu para 52,27 em 24% e ficou em 60,08 em 22%. Com 24%, 21 de 32 países tiveram mais de 24 cortes consecutivos até o fim do ensaio. A maior sequência foi de 940 meses. Faltauna, na seed `0`, chegou a dívida de 319,22% do PIB. A queda do PIB elevou a razão sobre o principal acumulado. Servaora, seed `32`, atingiu qualidade 38,34. Com 22%, houve zero cortes e emissões na amostra. Recomenda-se manter 22% como padrão experimental e reexaminar a comparação quando houver decisões fiscais de recuperação.
- **Capacidade alimentar.** Nenhum país caiu abaixo de 50% de cobertura. Mesmo assim, com 22%, 15.807 dos 38.400 países-mês de referência ficaram abaixo de 85% e Ilnoana, seed `32`, chegou a 64,00%. O crescimento da demanda com produção fixa é um limite estrutural. Com 24%, a cobertura mediana de 86,27% no ano 100 coincidiu com população total menor e crises fiscais mais graves. A cobertura isolada seria uma leitura incompleta desse resultado.
- **Sensibilidade pareada.** Em uma cópia isolada do motor, elevar apenas o peso da escassez na demografia de 1,8 para 2,2 elevou, com 22%, a cobertura mínima de 64,00% para 68,31% e a mediana de 76,31% para 78,07% no ano 100. A população nacional média caiu de 31,22 para 30,51 milhões. Com 24%, a cobertura mínima passou de 64,15% para 68,29% e ainda houve 13.575 países-mês com corte. A proposta é testar a sensibilidade demográfica em mais seeds e acompanhar o acúmulo de escassez. O padrão de 1,8 permanece no motor.


As crises abaixo usam o fechamento real sobre entradas sintéticas. O cenário alimentar usa 72% de cobertura no primeiro mês, com potencial reduzido na fixture, e recupera o potencial original no mês 7. Os perfis de recuperação fiscal e social mudam tributação e orçamento somente na preparação da entrada do mês 7. A comparação de desemprego baixa juros de 5% para 2% a partir desse mês. O cenário de recessão começa com PIB per capita alto, política de juros a 20% e dívida de 150% do PIB.

| Cenário | Mês | PIB (B LM) | Inflação | Desemprego | Cobertura | Saúde | Educação | Qualidade | Dívida/PIB | Juros não pagos (B LM) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Escassez alimentar | 1 | 240,42 | 5,25 | 8,26 | 72,00 | 50,01 | 50,01 | 59,13 | 49,88 | 0,00 |
| Escassez alimentar | 6 | 242,66 | 8,17 | 8,87 | 71,85 | 50,06 | 50,07 | 58,38 | 49,27 | 0,00 |
| Escassez alimentar | 7 | 243,21 | 7,19 | 8,56 | 100,00 | 50,07 | 50,09 | 62,89 | 49,13 | 0,00 |
| Escassez alimentar | 12 | 246,67 | 5,21 | 7,26 | 100,00 | 50,12 | 50,15 | 63,82 | 48,27 | 0,00 |
| Desemprego elevado | 1 | 240,50 | 4,03 | 16,80 | 100,00 | 50,01 | 50,01 | 59,14 | 49,87 | 0,00 |
| Desemprego elevado | 6 | 243,83 | 4,43 | 10,89 | 100,00 | 50,06 | 50,07 | 61,86 | 49,03 | 0,00 |
| Desemprego elevado | 7 | 244,59 | 4,50 | 9,99 | 100,00 | 50,07 | 50,09 | 62,31 | 48,85 | 0,00 |
| Desemprego elevado | 12 | 248,53 | 4,71 | 7,48 | 100,00 | 50,12 | 50,15 | 63,64 | 47,90 | 0,00 |
| Desemprego com juros reduzidos | 1 | 240,50 | 4,03 | 16,80 | 100,00 | 50,01 | 50,01 | 59,14 | 49,87 | 0,00 |
| Desemprego com juros reduzidos | 6 | 243,83 | 4,43 | 10,89 | 100,00 | 50,06 | 50,07 | 61,86 | 49,03 | 0,00 |
| Desemprego com juros reduzidos | 7 | 244,61 | 4,85 | 9,97 | 100,00 | 50,07 | 50,09 | 62,27 | 48,84 | 0,00 |
| Desemprego com juros reduzidos | 12 | 248,87 | 5,93 | 7,28 | 100,00 | 50,12 | 50,15 | 63,59 | 47,83 | 0,00 |
| Crise fiscal contínua | 1 | 240,46 | 4,51 | 7,94 | 100,00 | 49,85 | 49,88 | 63,45 | 149,71 | 0,70 |
| Crise fiscal contínua | 6 | 243,27 | 5,84 | 7,46 | 100,00 | 49,13 | 49,27 | 62,77 | 149,63 | 0,00 |
| Crise fiscal contínua | 7 | 243,89 | 5,95 | 7,38 | 100,00 | 48,99 | 49,15 | 62,65 | 149,62 | 0,00 |
| Crise fiscal contínua | 12 | 247,06 | 6,23 | 7,12 | 100,00 | 48,30 | 48,58 | 62,01 | 149,61 | 0,00 |
| Recuperação fiscal | 1 | 240,46 | 4,51 | 7,94 | 100,00 | 49,85 | 49,88 | 63,45 | 149,71 | 0,70 |
| Recuperação fiscal | 6 | 243,27 | 5,84 | 7,46 | 100,00 | 49,13 | 49,27 | 62,77 | 149,63 | 0,00 |
| Recuperação fiscal | 7 | 243,77 | 5,41 | 7,48 | 100,00 | 49,09 | 49,24 | 62,84 | 149,32 | 0,00 |
| Recuperação fiscal | 12 | 245,38 | 4,08 | 8,15 | 100,00 | 48,91 | 49,10 | 62,74 | 146,28 | 0,00 |
| Baixo desenvolvimento social | 1 | 240,39 | 4,47 | 8,25 | 100,00 | 11,96 | 14,96 | 46,97 | 149,75 | 0,70 |
| Baixo desenvolvimento social | 6 | 242,33 | 5,54 | 8,94 | 100,00 | 11,79 | 14,78 | 46,17 | 149,76 | 0,12 |
| Baixo desenvolvimento social | 7 | 242,60 | 5,06 | 9,12 | 100,00 | 12,03 | 14,97 | 46,34 | 149,60 | 0,00 |
| Baixo desenvolvimento social | 12 | 242,95 | 3,57 | 10,24 | 100,00 | 13,25 | 15,95 | 46,91 | 149,38 | 0,00 |
| Recessão e dívida elevada | 1 | 956,89 | 2,50 | 9,05 | 100,00 | 49,85 | 49,88 | 66,46 | 150,49 | 2,80 |
| Recessão e dívida elevada | 6 | 942,72 | -0,93 | 11,67 | 100,00 | 49,11 | 49,25 | 64,23 | 152,75 | 3,03 |
| Recessão e dívida elevada | 7 | 940,04 | -0,33 | 11,91 | 100,00 | 49,07 | 49,23 | 64,16 | 153,18 | 0,00 |
| Recessão e dívida elevada | 12 | 927,07 | 1,09 | 12,49 | 100,00 | 48,89 | 49,09 | 63,78 | 153,41 | 0,00 |
| Recessão e dívida elevada | 120 | 746,32 | 2,41 | 11,11 | 100,00 | 46,00 | 46,74 | 62,80 | 93,76 | 0,00 |

Ao recuperar a capacidade alimentar, a inflação caiu de 8,17% no mês 6 para 5,21% no mês 12. A redução de juros melhorou o desemprego em 0,20 p.p. no mês 12, com inflação 1,22 p.p. maior que no controle. No cenário fiscal, a operação paga subiu de LM 0,19 bilhão no mês 6 para LM 3,04 bilhões no mês 7. No cenário de baixo desenvolvimento, a saúde foi de 11,79 no mês 6 para 13,25 no mês 12 com a volta do financiamento. Na recessão, a dívida/PIB superou 150% pela queda do PIB e a preservação do principal. As melhorias decorreram de condições explicitamente alteradas nas fixtures. A evolução preserva os parâmetros aprovados e deixa o ensaio mais amplo de 100 seeds por 50 anos para P2-08.

### 17.5 P2-05 — Decisões econômicas por dez anos

O ensaio usou o motor TypeScript, água de referência em 45%, as seeds `0`, `4`, `32` e `64` e `country:1` em todos os pares. Foram executadas 20 partidas de 120 fechamentos, com 19.200 transições país-mês. Os países estrangeiros terminaram com os mesmos estados do controle em cada seed e o RNG foi preservado. A ordem definida antes do ensaio foi a seguinte. O número do mês indica quantos fechamentos já ocorreram.

| Estratégia | Mês 0 | Mês 3 |
| --- | --- | --- |
| Inicial | Políticas da criação | Manter |
| Conservadora | Tributo 27%, orçamento 20%, economia 20% do orçamento | Tributo 28% |
| Social | Orçamento 25%, economia 12% do orçamento | Orçamento 27%, economia 12% do orçamento |
| Estímulo | Juros de política 3% a.a., orientação +1 | Juros de política 2% a.a. |
| Controle de inflação | Juros de política 7% a.a., orientação −1 | Juros de política 9% a.a. |

Os resultados por nação controlada no mês 120 usam cobertura realizada, tesouro e dívida no encerramento. As partidas usaram infraestrutura e tecnologia fixas e seguiram sem comércio.

| Seed | Estratégia | PIB pc. (LM) | Inflação (%) | Desemprego (%) | Qualidade de vida | Saúde | Educação | Tesouro (bi LM) | Dívida/PIB (%) | Cobertura (%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | Inicial | 15.698 | 3,49 | 9,17 | 59,75 | 40,92 | 40,30 | 22,97 | 44,97 | 100 |
| 0 | Conservadora | 15.361 | 3,38 | 9,43 | 58,89 | 39,35 | 38,87 | 91,16 | 5,17 | 100 |
| 0 | Social | 15.465 | 3,25 | 9,39 | 63,59 | 48,83 | 47,54 | 0,00 | 106,41 | 100 |
| 0 | Estímulo | 18.701 | 7,13 | 7,70 | 60,56 | 40,92 | 40,30 | 27,68 | 35,44 | 100 |
| 0 | Controle de inflação | 12.966 | -0,65 | 10,75 | 58,37 | 40,92 | 40,30 | 17,78 | 57,90 | 100 |
| 4 | Inicial | 19.176 | 4,26 | 7,34 | 64,65 | 50,04 | 48,39 | 68,71 | 1,87 | 100 |
| 4 | Conservadora | 18.781 | 4,16 | 7,59 | 63,90 | 48,78 | 47,20 | 393,79 | 0,00 | 100 |
| 4 | Social | 19.278 | 4,35 | 6,96 | 68,28 | 56,39 | 54,44 | 0,00 | 43,54 | 100 |
| 4 | Estímulo | 22.776 | 7,90 | 5,86 | 65,45 | 50,04 | 48,39 | 74,98 | 0,00 | 100 |
| 4 | Controle de inflação | 15.890 | 0,11 | 8,93 | 63,43 | 50,04 | 48,39 | 62,73 | 4,48 | 100 |
| 32 | Inicial | 20.568 | 4,17 | 7,47 | 64,96 | 49,75 | 49,70 | 44,56 | 24,26 | 100 |
| 32 | Conservadora | 20.145 | 4,07 | 7,71 | 64,22 | 48,45 | 48,53 | 188,87 | 0,00 | 100 |
| 32 | Social | 20.654 | 4,22 | 7,16 | 68,57 | 56,26 | 55,66 | 0,00 | 71,25 | 100 |
| 32 | Estímulo | 24.436 | 7,82 | 5,99 | 65,77 | 49,75 | 49,70 | 49,86 | 18,59 | 100 |
| 32 | Controle de inflação | 17.038 | 0,02 | 9,05 | 63,74 | 49,75 | 49,70 | 39,19 | 31,95 | 100 |
| 64 | Inicial | 19.778 | 4,01 | 7,73 | 65,63 | 52,56 | 51,36 | 16,10 | 41,19 | 100 |
| 64 | Conservadora | 19.368 | 3,91 | 7,97 | 64,90 | 51,32 | 50,20 | 73,55 | 4,13 | 100 |
| 64 | Social | 19.479 | 3,80 | 7,95 | 68,85 | 58,77 | 57,25 | 0,00 | 100,14 | 100 |
| 64 | Estímulo | 23.511 | 7,66 | 6,25 | 66,44 | 52,56 | 51,36 | 20,06 | 32,50 | 100 |
| 64 | Controle de inflação | 16.373 | -0,14 | 9,31 | 64,37 | 52,56 | 51,36 | 11,94 | 53,00 | 100 |

Nenhuma das 20 partidas cortou a operação ou deixou juros por pagar na nação controlada. A expansão social financiou a melhora com emissões entre LM 196,59 e 227,81 bilhões e deixou o caixa zerado em 104–110 dos 120 meses. O perfil conservador terminou com dívida zero em duas seeds, com menor qualidade de vida nas quatro. Juros menores com estímulo aumentaram a renda e o emprego nos quatro pares e produziram inflação de 7,13–7,90%. Juros altos e austeridade trouxeram deflação em duas seeds e desemprego mais alto nas quatro.

A combinação de estímulo permanente e juros baixos merece atenção na P2-08. O custo aparece na inflação e no poder de compra. Nestas quatro seeds, o ganho de renda e emprego ainda elevou a qualidade de vida no mês 120. Vale testar decisões em condições de escassez e horizontes maiores antes de avaliar dominância. A melhora social sustentada por emissão também pede ensaio mais longo, porque o corte pode começar só depois de atingir o limite. O coeficiente de resposta demográfica à escassez permanece **1,8**. **2,2** é uma hipótese separada para investigação pareada na P2-08. Estes resultados mantêm o orçamento experimental de 22% e a referência de 24%.

#### Recuperação fiscal com comandos

Na seed 0, a fixture de Arraélia começa com tesouro zero, dívida de LM 540,73 bilhões (150% do PIB), imposto de 10% e orçamento de 24%. Após abrir a partida, somente comandos do catálogo e avanços foram aceitos. No ajuste fiscal, reduzir o orçamento para 20% e 16% nos meses 0 e 3 e subir o imposto para 15%, 20%, 25% e 30% nos meses 0, 3, 6 e 9. Uma segunda experiência manteve a sequência tributária e testou combinar orçamento de 20%, 16% e 12% nos meses 0, 3 e 6, com parcela econômica de 20%, 25% e 30%, juros de 3% e depois 1%, e estímulo desde o início.

| Sequência | Mês | Operação paga (bi LM/mês) | Caixa (bi LM) | Dívida/PIB (%) | Qualidade de vida | Meses com corte | Juros não pagos acumulados (bi LM) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sem ação | 12 | 0,00 | 0,00 | 149,99 | 55,05 | 12 | 10,00 |
| Sem ação | 24 | 0,00 | 0,00 | 150,02 | 53,40 | 24 | 22,61 |
| Sem ação | 120 | 0,00 | 0,00 | 151,57 | 48,39 | 120 | 126,24 |
| Só ajuste fiscal | 12 | 4,80 | 0,40 | 150,67 | 55,33 | 9 | 0,00 |
| Só ajuste fiscal | 24 | 4,73 | 1,30 | 152,88 | 54,29 | 9 | 0,00 |
| Só ajuste fiscal | 120 | 3,67 | 0,00 | 168,23 | 55,25 | 85 | 0,00 |
| Ajuste, juros e estímulo | 12 | 3,63 | 4,12 | 149,62 | 55,36 | 6 | 0,00 |
| Ajuste, juros e estímulo | 24 | 3,65 | 13,94 | 147,01 | 54,15 | 6 | 0,00 |
| Ajuste, juros e estímulo | 120 | 3,92 | 86,42 | 93,54 | 53,89 | 6 | 0,00 |

O ajuste fiscal isolado pôs os juros em dia e recuperou a operação inicialmente. A queda do PIB elevou dívida/PIB e os cortes voltaram. O ajuste combinado recuperou o orçamento integral a partir do sétimo fechamento e amortizou LM 176,32 bilhões em dez anos. A dívida final foi LM 367,06 bilhões, com inflação de 6,74% e qualidade de vida de 53,89. Esta trajetória demonstra recuperação sob um conjunto de decisões e mantém o custo da crise. É uma fixture com três sequências específicas.

### 17.6 P2-06 — Mundos estáticos e autônomos

As seeds `0`, `4`, `32` e `64` foram simuladas por 50 anos, com leituras nos anos 10 e 50. O comparativo estático usa as mesmas aberturas, fechamentos físicos, fiscais e evolução. O ensaio autônomo usa o mesmo orquestrador mensal das partidas e mantém o elenco inicial de oito governantes no contexto interno. O smoke fez dez anos nas 20 seeds `100` a `119`. Água de 45%, tributo inicial de 25%, orçamento inicial de 22% e demais parâmetros nacionais aprovados. A tabela mostra mínimo / mediana / máximo entre 32 países.

| Horizonte | Perfil | Qualidade de vida | PIB per capita (LM) | Inflação (%) | Desemprego (%) | Dívida/PIB (%) | Cobertura (%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 anos | Estático | 57,29 / 62,16 / 72,61 | 12.353 / 17.740 / 31.371 | 3,40 / 4,12 / 7,78 | 6,02 / 8,62 / 10,34 | 1,87 / 27,12 / 53,32 | 78,98 / 100,00 / 100,00 |
| 10 anos | Autônomo | 57,96 / 64,31 / 71,65 | 12.735 / 17.047 / 27.154 | 1,47 / 4,67 / 8,23 | 6,94 / 8,59 / 10,52 | 20,35 / 39,26 / 63,42 | 78,98 / 100,00 / 100,00 |
| 50 anos | Estático | 57,70 / 63,34 / 69,43 | 14.381 / 23.931 / 56.250 | 3,41 / 4,34 / 8,74 | 8,20 / 9,33 / 10,88 | 0,00 / 0,00 / 0,00 | 68,99 / 94,40 / 100,00 |
| 50 anos | Autônomo | 51,25 / 65,51 / 73,46 | 13.700 / 22.469 / 38.137 | 1,04 / 5,19 / 8,87 | 7,91 / 8,85 / 11,57 | 0,00 / 45,08 / 81,21 | 69,04 / 92,30 / 100,00 |

#### Frequência das decisões

| Decisão | 4 seeds × 10 anos | 4 seeds × 50 anos | Smoke 20 × 10 anos |
| --- | ---: | ---: | ---: |
| Manter | 3.007 | 16.082 | 16.556 |
| Tributo + | 168 | 450 | 492 |
| Tributo − | 113 | 425 | 360 |
| Orçamento + | 83 | 97 | 238 |
| Orçamento − | 0 | 55 | 3 |
| Juros + | 122 | 659 | 443 |
| Juros − | 134 | 647 | 447 |
| Estímulo | 84 | 296 | 250 |
| Austeridade | 73 | 278 | 261 |
| Neutra | 56 | 211 | 150 |

Os dois lotes autônomos de 19.200 oportunidades cada tiveram zero rejeições na aplicação final e zero violações de cooldown. Nenhum país nos quatro pares ou no smoke sofreu corte operacional nem deixou juros por pagar. Nos pares de 50 anos, foram excluídos 6.793 candidatos em cooldown, 3.738 por falta de financiamento e 567 sem mudança. A IA emitiu LM 4.714,45 bilhões e amortizou LM 749,57 bilhões. No controle, a emissão foi zero e a amortização somou LM 4.182,87 bilhões. De 32 governantes, 19 usaram oito ou nove direções de ajuste em 50 anos. Dois usaram uma direção. Num teste controlado com a mesma prioridade social, pragmatismo, economia e sorteio, o perfil intervencionista com alta provisão escolheu ampliar orçamento, enquanto o pró-mercado com baixa provisão escolheu reduzir tributo.

Foram 654 inversões de tributo, 622 de juros, 16 de orçamento e 759 mudanças de direção de orientação, incluindo passagens pelo neutro. Dessas, 252, 177, 1 e 219, respectivamente, ocorreram no primeiro mês legal. O cooldown funciona, mas a pontuação mensal reage ao lado atual dos limiares. Por exemplo, na seed 0, Dáven baixou tributos de 25% a 23% no mês 2 e os devolveu a 25% assim que ficou elegível no mês 5. Vale comparar faixas de entrada e saída distintas e persistência do diagnóstico na P2-08. Com estímulo desejado e juros até 2% houve 708 de 19.200 país-meses (3,69%). A combinação foi pouco adotada pela IA nesta amostra. O possível ganho de mantê-la por longos períodos, observado na P2-05, continua pendente de investigação na P2-08.

#### Seed 0 no primeiro ano

Cada coluna é um governante potencial. T indica novo tributo, O novo orçamento, J novos juros de política e — indica manter. Em uma partida padrão, a coluna da nação escolhida é substituída pelas decisões do jogador.

| Mês | 1 · Íria Avenor | 2 · Sávia Avenor | 3 · Alvena Ilvaren | 4 · Norven Lavenor | 5 · Orel Dorenal | 6 · Íria Soreval | 7 · Dáven Taviren | 8 · Lúria Lavenor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | Estímulo | — | Austeridade | — | T 23% | — | Austeridade | Austeridade |
| 2 | T 23% | T 23% | — | — | Estímulo | — | T 23% | — |
| 3 | J 4% | — | O 24% | O 24% | — | — | O 24% | J 6% |
| 4 | — | Estímulo | T 27% | T 27% | — | — | — | — |
| 5 | — | T 25% | — | — | — | — | T 25% | T 23% |
| 6 | O 24% | — | — | O 26% | — | O 24% | O 26% | O 24% |
| 7 | T 25% | — | — | T 29% | — | — | Neutra | — |
| 8 | Austeridade | T 23% | T 25% | — | — | — | — | T 25% |
| 9 | O 26% | J 4% | O 26% | O 28% | Neutra | — | J 4% | O 26% |
| 10 | — | — | Estímulo | T 31% | — | — | — | Estímulo |
| 11 | T 27% | — | T 27% | Estímulo | — | — | T 27% | — |
| 12 | — | Austeridade | J 4% | O 30% | — | T 27% | J 3% | J 5% |

No mês 1, Orel baixou tributos a 23% com prioridade de emprego (utilidade 0,604). No mês 3, Norven ampliou o orçamento a 24% com prioridade de serviços (0,785), após passar a verificação de financiamento. No mês 7, Dáven voltou ao neutro (0,390). No mês 12, Íria Soreval elevou tributos para 27% após revisar a prioridade para fiscal (0,624). A receita já registrada em dezembro conserva a política que estava em vigor na sua abertura.

#### Cenários controlados

Os sete cenários partiram da seed 0, com uma alteração inicial de condição na nação `country:1`: indicadores já estáveis, caixa zero e dívida de 150% com tributo de 10%, inflação de 19%, desemprego de 23%, saúde/educação de 15/17, necessidades fiscais e macroeconômicas conflitantes ou população triplicada, respectivamente. As condições foram pareadas com o controle. As decisões subsequentes vieram da IA.

| Cenário | Indicador no mês 120 | Estático | Autônomo |
| --- | --- | ---: | ---: |
| Estabilidade | Qualidade de vida | 67,11 | 67,11 |
| Crise fiscal | Dívida/PIB (%) | 151,57 | 66,51 |
| Inflação elevada | Inflação (%) | 5,51 | 5,36 |
| Desemprego elevado | Desemprego (%) | 9,94 | 8,16 |
| Baixo desenvolvimento social | Saúde | 33,98 | 42,51 |
| Necessidades conflitantes | Dívida/PIB (%) | 128,72 | 72,03 |
| Escassez alimentar | Cobertura alimentar (%) | 53,54 | 53,47 |

O país estável manteve as políticas nos 120 meses. Na crise fiscal, a IA reduziu os cortes de 120 para 22 meses, os juros não pagos de LM 126,24 bilhões para LM 1,14 bilhão e elevou a qualidade de vida final de 48,39 para 59,08. No mês 120, tributo e orçamento chegaram a 38% e 40% do PIB. No cenário de escassez, juros e orientação alteraram a inflação de 11,95% para 8,62% no mês 120, enquanto ambos terminaram com 53,5% de cobertura. A IA consegue reagir aos indicadores econômicos da escassez. A capacidade alimentar fixa limita a resposta física nesta etapa.

### 17.7 P2-07 — Leitura do fechamento e das decisões

O orçamento inicial segue em 22% do PIB, com perfil alternativo e referência de financiamento de 24%. A resposta demográfica à escassez permanece em 1,8. Os pesos, as alternativas e o uso de PRNG da Utility AI preservam a P2-06. O limite experimental do histórico é de 60 decisões aceitas por país. As decisões mais antigas saem à medida que entram novas, na ordem lógica do país. A última avaliação de cada governante fica disponível independentemente de haver decisão aceita.

O painel exibe os fluxos físicos e financeiros realizados no último fechamento. A cobertura projetada usa a população atual e está identificada separadamente. A capacidade de materiais segue potencial. Cooldowns mostram os fechamentos que ainda faltam e são derivados da mesma regra aplicada no despacho.

Para a P2-08, continuam pendentes a frequência de inversões de juros da IA, a sustentabilidade após recuperação fiscal, o teste de possível vantagem excessiva do estímulo permanente com juros baixos e o ensaio demográfico de 1,8 frente à hipótese 2,2 para a sensibilidade à escassez.

### 17.8 P2-08 — Revisão econômica de longa duração

A referência foi coletada antes das variantes. Motor 0.0.0, regras 7, schema 8, balanceamento 4, inicialização 2. SHA-256 da árvore TypeScript do motor da coleta inicial `84377f37990050f139cee398784fb855fc0c49dd679e1a9aad6d35a4de79d1ec`. A repetição fechada após a auditoria registrou `5268e40e5b0cb81c31083cf87ddee5d7ae4bde3fc61174169aa4c5d1377c436e`. Configuração inicial de 22% ou 24%, referência de serviços 24%, tributo 25%, densidade de 0,25–0,50 milhão por hexágono, resposta demográfica 1,8, Utility AI da P2-06 e retenção de 60 decisões por país. Dez anos nas seeds 100–119, cinquenta nas 0–99 e cem nas 120–139. Foram 560 partidas e 2.764.800 transições país-mês. As seeds 0, 4, 32 e 64 repetiram os quatro perfis a 35% e 55% de água nominal por 50 anos, mais 153.600 transições. Todos os lotes terminaram sem violações detectadas. Cada perfil de um par tem o mesmo território, as mesmas posições iniciais de RNG e o mesmo país em comparação.

O fechamento físico e fiscal é o do motor. A IA executa pelo contexto interno de oito governantes, com validação do catálogo e retenção real dos registros. O perfil estático só chama os sistemas mensais com políticas iniciais. As estratégias guiadas resolvem a autoridade econômica pelo mesmo preparador público, sobre a própria nação, com os demais países estáticos. As variantes experimentais chamam o ciclo puro com coeficientes controlados. Os saves públicos continuam reconhecendo a configuração aprovada. Foram reservadas as seeds 140–159 até fechar as hipóteses de teste. O CSV e o JSON permitem inspecionar cada país. O resumo calcula mínimo, P10, mediana, média, P90 e máximo por perfil e horizonte, incluindo PIB total, renda, taxas, população, alimentos, serviços, percepção e contas públicas.

A tabela mostra as medianas por país no horizonte final. As dívidas usam PIB de encerramento e os cortes usam o maior intervalo consecutivo. Cobertura é realizada. Os perfis autônomos podem alterar o orçamento depois do início.

| Horizonte | Perfil | PIB per capita (LM) | Crescimento (%) | Inflação (%) | Desemprego (%) | População (milhões) | Qualidade | Alimentos (%) | Dívida/PIB (%) | Países com corte >24 meses |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 anos | Estático 22% | 22.033 | 2,21 | 4,37 | 7,89 | 18,24 | 65,06 | 100,00 | 24,91 | 0 |
| 10 anos | Estático 24% | 22.052 | 2,24 | 4,38 | 7,83 | 18,26 | 65,71 | 100,00 | 37,75 | 0 |
| 10 anos | Autônomo 22% | 21.130 | 2,13 | 4,37 | 7,97 | 18,31 | 65,69 | 100,00 | 34,99 | 0 |
| 10 anos | Autônomo 24% | 21.129 | 2,13 | 4,45 | 7,94 | 18,36 | 66,18 | 100,00 | 35,80 | 0 |
| 50 anos | Estático 22% | 28.555 | 1,03 | 3,74 | 8,91 | 21,72 | 64,42 | 98,68 | 0,00 | 0 |
| 50 anos | Estático 24% | 26.033 | 0,44 | 4,09 | 9,96 | 21,86 | 63,35 | 97,52 | 43,73 | 270 |
| 50 anos | Autônomo 22% | 26.533 | 1,12 | 4,62 | 8,82 | 22,34 | 66,12 | 95,94 | 29,69 | 0 |
| 50 anos | Autônomo 24% | 25.450 | 1,10 | 4,86 | 8,81 | 22,44 | 66,74 | 94,87 | 31,29 | 0 |
| 100 anos | Estático 22% | 30.847 | 0,08 | 6,59 | 10,68 | 29,03 | 61,85 | 80,11 | 0,00 | 0 |
| 100 anos | Estático 24% | 23.329 | 0,03 | 6,71 | 10,91 | 27,49 | 58,84 | 85,67 | 136,84 | 80 |
| 100 anos | Autônomo 22% | 28.444 | 0,27 | 6,53 | 10,82 | 30,40 | 63,21 | 77,20 | 55,60 | 0 |
| 100 anos | Autônomo 24% | 27.561 | 0,40 | 6,64 | 10,77 | 30,63 | 63,35 | 76,64 | 49,75 | 0 |

A 45%, o perfil estático de 24% teve 270 de 800 países com mais de 24 meses consecutivos de cortes aos 50 anos, e 80 de 160 aos 100. O pior intervalo no estresse foi de 955 meses na seed 133, país 2. A dívida/PIB máxima do perfil chegou a 320,41%. Recessão comprime o denominador e pode deixar o principal acima do teto de emissão. A regra bloqueou nova emissão acima do teto e preservou o principal. O caso depende de política mantida sem reação, com receita de 25% e operação autorizada de 24% antes dos juros. Nenhum perfil autônomo ou estático de 22% teve cortes nos lotes centrais. Aos 50 anos, o PIB per capita permaneceu abaixo de 10 vezes o inicial em todos os perfis. Nenhum país ficou abaixo de 50% de cobertura por 12 meses nos lotes centrais. Nenhum dos indicadores com escala limitada atingiu saturação de 10% país-mês. Nos perfis periféricos de água, 27 de 64 países do perfil estático de 24% tiveram mais de 24 meses consecutivos de cortes.

Nos 960.000 turnos autônomos aos 50 anos, 841.544 mantiveram as políticas. A contagem de mudanças foi 26.153 altas e 25.796 baixas de juros, 15.739 altas e 14.220 baixas de tributos, 11.472 austeridades, 11.197 estímulos, 8.624 neutralizações, 3.525 aumentos e 1.730 reduções de orçamento. A concentração em manter foi de 87,66% nesse horizonte e 81,46% no estresse. Nenhuma decisão inválida chegou a ser aplicada. A repetição dos 592 ensaios centrais e de água com a versão auditada produziu igualdade integral das saídas por país e dos contadores, comparada à coleta inicial. Uma exportação CSV separada nas seeds 0, 4, 32 e 64 também confirmou os 16 pares no mês 120.

#### Juros e sustentabilidade fiscal

As regras de juros sobrepunham inflação acima de 5% e abaixo de 8% com desemprego acima de 9%. A proposta `rateBand` exige inflação acima de 5,5% para aumentar e abaixo de 4,5% para reduzir, mantendo o gatilho de emprego e o calendário originais. O intervalo de 1 p.p. ao redor de 5% elimina a sobreposição e reserva decisões expansionistas para pressão inflacionária mais baixa. Em oito seeds de desenvolvimento por 50 anos, as inversões caíram de 1.118/2.392 (46,74 a cada 100 decisões) para 226/571 (39,58). Inversões no primeiro trimestre legal foram de 332 para uma. Intervalo médio passou de 7,30 a 22,25 meses. Nas 20 seeds reservadas, foram de 2.325/5.177 (44,91 a cada 100) para 510/1.227 (41,56), com 738 para cinco inversões no primeiro trimestre. Desemprego mediano passou de 8,89% a 8,93%, inflação de 5,17% a 4,92% e dívida/PIB de 27,24% a 31,53%. Nos cenários de inflação alta, a mediana no mês 12 ficou em 4,66% com e sem a faixa. A mudança reduz atividade de juros além da propensão a inverter. Recomenda-se aprovar a faixa como candidata separada, com atenção ao maior intervalo de resposta e ao custo fiscal observado em seeds inéditas.

Na reserva de 20 seeds, as médias no fechamento da decisão e no fechamento seguinte foram as seguintes. A coluna seguinte possui apenas decisões com um mês posterior observado. Outras políticas e a evolução do país também entram no resultado.

| Regra | Decisão | Inflação antes → depois (%) | Desemprego antes → depois (%) |
| --- | --- | ---: | ---: |
| Vigente | Subir juros | 7,43 → 7,24 | 9,67 → 9,66 |
| Vigente | Baixar juros | 5,95 → 6,13 | 10,28 → 10,28 |
| Faixa 4,5–5,5% | Subir juros | 6,60 → 6,38 | 8,88 → 8,89 |
| Faixa 4,5–5,5% | Baixar juros | 3,86 → 4,03 | 9,94 → 9,98 |

A proposta fiscal `budgetRunway` troca a cobertura de um mês por seis meses de déficit recorrente estimado acima da reserva atual. Uma margem não negativa segue autorizável. A variante reduziu expansões de 396 para 333 nas seeds reservadas; dívida mediana praticamente igual, em 27,24% e 27,11%, e qualidade de 65,67 para 65,37. Nos cenários de crise das quatro seeds por dez anos, os 89 meses de corte e LM 5,01 bilhões de juros não pagos permaneceram iguais na comparação de financiamento. Recomenda-se manter o critério de um mês até haver evidência de reincidência fiscal relevante atribuível ao critério. Na revisão de referência, os autônomos não sofreram cortes, mas terminaram com mais dívida que o perfil estático de 22%. A combinação dos dois ajustes não foi testada.

#### Política permanente e custo da inflação

As cinco estratégias originais da P2-05 foram ampliadas com juros baixos isolados, estímulo isolado, austeridade isolada e uma regra adaptativa. As seeds 0, 4, 32 e 64 usam a própria nação, condições iniciais pareadas e comandos autorizados. Juros baixos passam de 5% a 3% e depois 2%; estímulo isolado mantém juros de 5%; a combinação usa ambos; austeridade usa alvo −1 sem mudar automaticamente o orçamento. O adaptativo primeiro trata dívida acima de 85%, depois inflação e emprego, nas fronteiras trimestrais.

| Estratégia | PIB pc. em 10 / 50 / 100 anos (LM) | Qualidade em 10 / 50 / 100 anos | Inflação em 100 anos (%) | Desemprego em 100 anos (%) | Dívida/PIB em 100 anos (%) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Neutra | 19.477 / 29.818 / 30.594 | 64,81 / 65,06 / 61,04 | 6,56 | 10,64 | 0,00 |
| Conservadora | 19.074 / 27.833 / 28.466 | 64,06 / 64,01 / 60,18 | 6,21 | 10,62 | 0,00 |
| Expansão social | 19.378 / 19.022 / 16.109 | 68,43 / 59,85 / 53,99 | 6,66 | 11,03 | 161,35 |
| Juros baixos | 20.263 / 33.732 / 35.611 | 64,90 / 65,23 / 61,24 | 7,92 | 10,62 | 0,00 |
| Estímulo isolado | 22.256 / 45.507 / 51.547 | 65,52 / 66,06 / 62,14 | 8,16 | 10,56 | 0,00 |
| Juros baixos e estímulo | 23.143 / 51.457 / 59.993 | 65,61 / 66,24 / 62,35 | 9,52 | 10,54 | 0,00 |
| Austeridade | 17.017 / 19.507 / 18.150 | 63,97 / 63,93 / 59,93 | 4,96 | 10,72 | 0,00 |
| Controle inflacionário | 16.132 / 16.536 / 14.820 | 63,58 / 63,47 / 59,63 | 3,15 | 10,75 | 0,00 |
| Adaptativa | 19.237 / 29.755 / 26.375 | 64,81 / 65,16 / 60,83 | 4,88 | 11,00 | 0,00 |

A combinação liderou o PIB per capita nos três horizontes e a qualidade em 50 e 100 anos. Em dez anos, a estratégia social teve qualidade de vida superior, até os cortes prolongados que passaram a afetá-la. Aos cem anos, a combinação manteve emprego ligeiramente melhor que a base, com inflação mediana de 9,52% ante 6,56%. Em escassez sintética aos 50 anos, a cobertura continuou 53,85% e a inflação da combinação chegou a 14,77%. Em crise fiscal sem ajuste de tributo ou orçamento, a verba econômica insuficiente neutralizou praticamente todo o efeito do coeficiente.

Os ensaios alteraram um grupo por vez em ±20%: crescimento do estímulo 1,8 → 1,44/2,16; impacto inflacionário 1,7 → 1,36/2,04; penalidade da inflação no poder de compra 2,5 → 2,0/3,0. Em condições normais aos 50 anos, a mudança de crescimento levou a renda da combinação de LM 51.457 para LM 47.295 ou LM 55.981. A mudança de inflação alterou a inflação de 6,94% para 6,62% ou 7,25%, com a mesma renda. Alterar a penalidade moveu a qualidade de 66,24 para 66,34 ou 66,14. O poder de compra reage, mas mudar apenas seu peso direto pouco reduziu a vantagem. Na reserva de 20 seeds por 100 anos, reduzir o peso de crescimento para 1,44 baixou a renda da combinação de LM 53.403 para LM 48.115 e a qualidade de 63,07 para 62,81. A política neutra alcançou LM 27.234 e qualidade 61,76. Recomenda-se manter o peso vigente para revisão de jogo, com 1,44 como hipótese caso o ganho de longo prazo se confirme excessivo na prática. A mudança não elimina a liderança em renda.

#### Demografia e recuperação

A resposta à escassez 1,8 → 2,2 mudou pouco a mediana de cobertura no perfil autônomo de oito seeds a 50 anos (92,3% → 92,5%). Nas seeds reservadas ambos ficaram em aproximadamente 94,1%, com menor população mediana em 2,2. No choque sintético, a fixture triplicou a população existente e manteve a capacidade de produção. A partir daí, a variante de 2,2 elevou a cobertura mediana autônoma final de 56,43% para 58,90% e reduziu o pior período abaixo de 50% de 600 para 548 meses. A inflação mediana autônoma subiu de 7,84% para 8,74%, e a qualidade subiu de 51,38 para 56,49%. A alteração mitiga parte da pressão demográfica. Países com pouca área de campo e mais florestas e montanhas continuam limitados pela oferta fixa. Recomenda-se discutir 2,2 como ajuste moderador, preservando a decisão de oferta para M2.

Os casos controlados usaram Arraélia na seed 0 por 50 anos. A tabela mostra o estado final e o total de meses cortados. As políticas foram decididas pelo mesmo catálogo, sem alterar saldos no meio do ensaio.

| Crise | Qualidade estática / autônoma / adaptativa | Cortes estático / autônomo / adaptativo | Cobertura estática / autônoma / adaptativa (%) |
| --- | ---: | ---: | ---: |
| Fiscal | 41,30 / 72,02 / 59,31 | 600 / 22 / 27 | 100,00 / 100,00 / 100,00 |
| Endividamento | 43,58 / 72,09 / 59,47 | 596 / 7 / 0 | 100,00 / 100,00 / 100,00 |
| Recessão | 64,49 / 66,81 / 64,36 | 0 / 0 / 0 | 100,00 / 100,00 / 100,00 |
| Inflação | 64,73 / 67,70 / 64,54 | 0 / 0 / 0 | 100,00 / 100,00 / 100,00 |
| Desemprego | 64,49 / 66,75 / 64,50 | 0 / 0 / 0 | 100,00 / 100,00 / 100,00 |
| Desenvolvimento social | 64,26 / 66,68 / 64,19 | 0 / 0 / 0 | 100,00 / 100,00 / 100,00 |
| Escassez | 53,74 / 46,47 / 50,00 | 0 / 0 / 0 | 56,66 / 59,24 / 56,95 |
| Simultânea | 34,26 / 50,96 / 48,67 | 600 / 26 / 27 | 71,45 / 55,75 / 60,13 |

Na crise fiscal reproduzida da P2-06, o cenário autônomo conservou 22 meses de corte aos 50 anos, sem reincidência, com dívida/PIB final de 63,58% e qualidade de 72,02. O adaptativo amortizou tudo e manteve qualidade inferior (59,31), após 27 meses de corte. Na crise simultânea, a IA sofreu uma reincidência de corte e terminou com cobertura de 55,8%. A escassez isolada piorou a qualidade com IA frente ao controle apesar da menor inflação. Trata-se de reação macroeconômica à escassez, sem instrumento para elevar diretamente a produção alimentar.

### 17.9 P2-08 — Calibração integrada

Aplicados em conjunto os limites estritos de inflação de 5,5% para elevar e 4,5% para reduzir juros da IA, e o peso de crescimento do estímulo de 1,8 para 1,44. A redução continua exigindo desemprego acima de 9%. Os limiares anteriores eram 5% e 8%. Os gatilhos de orientação, a função de utilidade e os limites do catálogo do jogador continuam vigentes. O coeficiente de 1,44 passa pela mesma evolução mensal para jogador e governantes. O peso inflacionário direto permanece 1,7.

#### Método e matriz pareada

Regras 8, schema 8, balanceamento 5, inicialização 2 e Node 26.14.0. O runner usa `previousP2` para as condições econômicas das regras 7 e `baseline` para a configuração calibrada. Os resultados do controle coincidiram com os resultados arquivados da seção 17.8 nos meses comuns, incluindo os contadores de ações. Foi acrescentado o mês 48 para avaliar um horizonte de quatro anos. Cada coorte usa os mesmos países e condições iniciais em ambos os perfis da comparação. Horizontes com seeds diferentes representam coortes diferentes.

Para reproduzir cada linha, use `npm run sim -- --seeds 0:99 --years 50 --strategy static,ai --budget 22,24 --water 45 --profile previousP2,baseline --out /tmp/p2-calibracao.json`, substituindo seeds e anos conforme a tabela. A matriz principal totalizou 1.120 partidas pareadas em 560 comparações e 5.529.600 transições país-mês. A reserva e o ensaio independente acrescentaram 224 partidas e 1.075.200 transições. O runner conferiu contabilidade, domínios, conservação, crédito, fechamento e decisões em cada transição. Nenhuma execução da matriz reportou falha. O perfil autônomo usa oito governantes autorizados pelo contexto interno. Orçamentos de 22% e 24% nesse perfil são pontos de partida. Os resultados compilados incluem distribuições com mínimo, P10, mediana, média, P90, máximo, extremos por seed e alertas.

Medianas entre países no último mês, na ordem anterior → calibrado. Valores únicos indicam igualdade exata antes da formatação. A última coluna conta países com mais de 24 meses consecutivos de corte.

| Anos | Perfil | PIB pc. (LM) | Inflação (%) | Desemprego (%) | Qualidade | Dívida/PIB (%) | Alimento (%) | Corte prolongado |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | Estático 22% | 22.033 | 4,37 | 7,89 | 65,06 | 24,91 | 100,00 | 0 |
| 10 | Estático 24% | 22.052 | 4,38 | 7,83 | 65,71 | 37,75 | 100,00 | 0 |
| 10 | Autônomo 22% | 21.130 → 21.307 | 4,37 → 4,37 | 7,97 → 8,03 | 65,69 → 65,67 | 34,99 → 35,24 | 100,00 | 0 |
| 10 | Autônomo 24% | 21.129 → 21.497 | 4,45 → 4,40 | 7,94 → 7,97 | 66,18 → 66,11 | 35,80 → 36,16 | 100,00 | 0 |
| 50 | Estático 22% | 28.555 | 3,74 | 8,91 | 64,42 | 0,00 | 98,68 | 0 |
| 50 | Estático 24% | 26.033 | 4,09 | 9,96 | 63,35 | 43,73 | 97,52 | 270 |
| 50 | Autônomo 22% | 26.533 → 26.695 | 4,62 → 4,86 | 8,82 → 8,78 | 66,12 → 66,22 | 29,69 → 33,56 | 95,94 | 0 |
| 50 | Autônomo 24% | 25.450 → 26.588 | 4,86 → 4,87 | 8,81 → 8,77 | 66,74 → 66,75 | 31,29 → 39,55 | 94,87 → 95,01 | 0 |
| 100 | Estático 22% | 30.847 | 6,59 | 10,68 | 61,85 | 0,00 | 80,11 | 0 |
| 100 | Estático 24% | 23.329 | 6,71 | 10,91 | 58,84 | 136,84 | 85,67 | 80 |
| 100 | Autônomo 22% | 28.444 → 28.527 | 6,53 → 5,42 | 10,82 → 10,60 | 63,21 → 63,37 | 55,60 → 60,66 | 77,20 → 77,36 | 0 |
| 100 | Autônomo 24% | 27.561 → 28.617 | 6,64 → 5,40 | 10,77 → 10,68 | 63,35 → 63,44 | 49,75 → 60,72 | 76,64 → 76,50 | 0 |

Nenhum perfil autônomo ou estático de 22% teve corte ou juros não pagos na matriz ou nas reservas. A exposição estática de 24% permanece, com LM 3,95 bilhões de juros não pagos aos cinquenta anos e LM 8.360,16 bilhões no estresse, somados separadamente por coorte. O pior corte durou 955 meses na seed 133 e a dívida/PIB chegou a 320,41% no extremo final do estresse. A contabilidade permite dívida acima do limite após queda do PIB e bloqueia nova emissão quando falta margem. Com as regras calibradas, a menor cobertura dos perfis autônomos foi de 58,58% no estresse e a maior razão de PIB per capita sobre o início aos cinquenta anos ficou abaixo de 3. Oferta alimentar fixa e maior dívida autônoma de longo prazo seguem como riscos de jogo.

#### Atividade de juros e decisão de manter

A tabela soma os dois pontos de partida autônomos. O primeiro trimestre é o primeiro fechamento legal para repetir uma decisão de juros. O intervalo é a média entre decisões do mesmo governante. A proporção de manter considera todos os turnos autônomos da respectiva coorte. Os contadores `rateOverlap` e `overlapsAtDecision` no JSON continuam medindo a faixa antiga de 5% a 8% para comparação entre coortes. A disponibilidade nova tem teste nas fronteiras e nenhuma inflação habilita simultaneamente as duas direções.

| Seeds | Anos | Decisões de juros | Inversões | Inversões por 100 | Inversões no primeiro trimestre | Intervalo (meses) | Manter (%) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100–119 | 10 | 1.796 → 878 | 747 → 299 | 41,59 → 34,05 | 223 → 17 | 6,91 → 11,50 | 86,40 → 89,09 |
| 0–99 | 50 | 51.949 → 9.371 | 23.314 → 3.378 | 44,88 → 36,05 | 7.432 → 59 | 7,47 → 27,67 | 87,66 → 93,97 |
| 120–139 | 100 | 30.303 → 3.606 | 14.098 → 1.457 | 46,52 → 40,40 | 5.701 → 15 | 7,36 → 51,50 | 81,46 → 88,69 |
| 140–159 | 50 | 10.531 → 1.989 | 4.659 → 724 | 44,24 → 36,40 | 1.522 → 17 | 7,25 → 25,86 | 87,31 → 93,66 |
| 200–207 | 50 | 3.263 → 694 | 1.487 → 249 | 45,57 → 35,88 | 395 → 9 | 8,14 → 25,31 | 89,34 → 94,42 |

No ensaio de 50 anos das 100 seeds, estes foram os totais por direção entre 960.000 turnos de cada configuração.

| Escolha | Anterior | Calibrada |
| --- | ---: | ---: |
| budget.increase | 3.525 | 4.048 |
| budget.reduce | 1.730 | 3.269 |
| keep | 841.544 | 902.149 |
| rate.increase | 26.153 | 6.203 |
| rate.reduce | 25.796 | 3.168 |
| stance.expand | 11.197 | 6.775 |
| stance.neutral | 8.624 | 4.176 |
| stance.tighten | 11.472 | 5.575 |
| tax.increase | 15.739 | 12.612 |
| tax.reduce | 14.220 | 12.025 |

Os governantes reagem menos vezes a juros e passam, em média, mais tempo entre movimentos. A inflação mediana caiu perto de 1,2 p.p. no estresse, enquanto dívida/PIB cresceu 5,06 p.p. no perfil autônomo de 22% e 10,97 p.p. no de 24%. Na reserva, o perfil inicial de 24% teve aumento de dívida mediana de 28,83% para 40,04%, com cobertura final de 93,97% para 93,38%. O ensaio independente reproduziu a queda de inversões e preservou o financiamento na amostra normal. Esses dados sustentam manter a faixa nesta calibração, com acompanhamento de dívida e capacidade de resposta.

#### Estímulo em quatro horizontes

Seeds 0, 4, 32 e 64, orçamento 22%, mesma geografia e comandos autorizados descritos na seção 17.8. A tabela traz o PIB per capita mediano do país escolhido. Os planos neutro e de juros baixos não usam orientação e reproduziram as mesmas trajetórias.

| Estratégia | 4 anos (LM) | 10 anos (LM) | 50 anos (LM) | 100 anos (LM) |
| --- | ---: | ---: | ---: | ---: |
| Neutra | 17.388 | 19.477 | 29.818 | 30.594 |
| Juros baixos | 17.674 | 20.263 | 33.732 | 35.611 |
| Estímulo isolado | 18.341 → 18.147 | 22.256 → 21.673 | 45.507 → 41.823 | 51.547 → 46.442 |
| Juros baixos e estímulo | 18.638 → 18.442 | 23.143 → 22.539 | 51.457 → 47.295 | 59.993 → 54.052 |

No quarto ano calibrado, a combinação teve inflação de 7,87%, desemprego de 5,89%, qualidade de 64,64 e dívida de 40,71% do PIB. A estratégia neutra teve 4,22%, 7,38%, 64,12 e 43,51%, respectivamente. Estímulo isolado trouxe inflação de 6,32%, desemprego de 6,29% e qualidade de 64,58. Em 100 anos, a combinação terminou com inflação de 9,51% e qualidade de 62,09, ante 6,56% e 61,04 na neutra. Os quatro planos terminaram sem dívida mediana e com cobertura mediana de 80,32%. A vantagem de renda e emprego da combinação pede revisão na P3, quando as consequências durante o mandato puderem ser avaliadas na prática.

#### Choques e decisões de calibração

Foram executadas 144 partidas em 72 pares controlados nas seeds 0, 4, 32 e 64 por 50 anos. Para reproduzir, use `--seeds 0,4,32,64 --years 50 --budget 22 --strategy static,ai,adaptive --profile previousP2,baseline --scenario fiscal,inflation,unemployment,recession,shortage,simultaneous`. Cada choque entra uma vez na fixture de abertura. A recuperação usa as decisões econômicas existentes e os fluxos ordinários.

- **Fiscal.** Cortes autônomos somados nas quatro seeds foram de 89 para 86 meses. Os juros não pagos acumulados ficaram em LM 5,01 bilhões e as duas configurações passaram o restante do ensaio sem reincidência. Na seed 0, os cortes continuaram em 22 meses e a dívida/PIB final caiu de 63,58% para 36,25%. Nas quatro seeds, a mediana de dívida/PIB caiu de 31,79% para 18,12%, com custo em PIB per capita de LM 25.460 para LM 19.720 aos cinquenta anos. O adaptativo amortizou a dívida nas duas configurações.
- **Inflação e emprego.** O choque começa com inflação de 21% ou desemprego de 23%, conforme o cenário. Aos 12 meses, a inflação autônoma mediana caiu para 4,66% com as regras anteriores e 4,77% com as calibradas. O desemprego mediano no cenário de emprego caiu para 9,17% e 9,29%, respectivamente, com inflação de 6,50% e 6,14%.
- **Recessão.** Todos os países afetados recuperaram crescimento positivo até o sexto mês. O crescimento no mês seis com os ajustes variou de 0,13% a 1,38% ao ano, ante 0,28% a 1,49%. Nenhum cortou operação.
- **Escassez.** A cobertura autônoma mediana de abertura ficou perto de 48,89%. Aos cinquenta anos foi de 56,43% para 56,70%, com inflação de 7,84% para 5,82%. Na seed 32 houve 600 meses seguidos abaixo de 50% nas duas configurações. Política econômica permite responder aos preços e à demanda, com oferta de alimentos fixa nesta fase.
- **Simultânea.** Os cortes autônomos somados foram de 107 para 106 meses, com uma reincidência no perfil anterior e zero no calibrado. O pior corte durou 29 meses em ambos e os juros não pagos somaram LM 15,54 bilhões. Após cinquenta anos, desemprego mediano de 10,84% para 11,40% e inflação de 7,72% para 5,60% mostram o custo da recuperação desigual.

Mantidos os dois ajustes autorizados com caráter experimental. As regressões e as simulações preservaram os caminhos de recuperação observados. A exigência de seis meses de caixa para expansão da IA fica arquivada como variante. No ensaio separado da seção 17.8, reduziu expansões de 396 para 333 na reserva de 20 seeds, com dívida quase igual, menor qualidade mediana e os mesmos 89 meses de cortes nos quatro choques fiscais comparados. Mantém-se o critério de um mês. O coeficiente demográfico continua em 1,8. A hipótese 2,2 reduziu a população e pouco elevou a cobertura em partidas normais. No choque sintético, a cobertura melhorou 2,47 p.p. e a inflação aumentou 0,90 p.p. Os instrumentos de oferta alimentar pertencem à M2. Mantidos o orçamento inicial de 22%, o alternativo e a referência de 24%, a carga tributária de 25%, a densidade de 0,25–0,50 milhão por hexágono, os cooldowns e a retenção de 60 decisões.

#### Configuração aprovada para a P2

O proprietário aprovou esta calibração como referência de encerramento da P2. Os parâmetros abaixo correspondem às regras 8 e ao balanceamento 5. A aprovação estabelece os padrões desta entrega e preserva as questões de balanceamento para ensaios futuros.

| Parâmetro | Valor na P2 |
| --- | --- |
| Estado inicial | Tributos de 25%, juros de política de 5% ao ano e orientação neutra |
| Orçamento inicial | 22% do PIB. O perfil alternativo e a referência de financiamento dos serviços usam 24% |
| População inicial | 0,25–0,50 milhão por hexágono terrestre, sujeita ao limite alimentar |
| Crédito e caixa | Limite de nova emissão em 150% do PIB, reserva-alvo de 3% e amortização de até 70% do superávit fiscal |
| Oferta e demografia | Cobertura alimentar inicial de pelo menos 85% e coeficiente demográfico de escassez de 1,8 |
| Orientação econômica | Peso de 1,44 no crescimento e 1,7 no efeito direto sobre a inflação |
| Seleção de juros da IA | Alta somente acima de 5,5% de inflação. Redução abaixo de 4,5% com desemprego acima de 9% |
| Expansão orçamentária da IA | Caixa acima da reserva cobre um mês da necessidade estimada, sem contar novo crédito |
| Cooldowns e retenção | Três fechamentos para tributos, orçamento e juros. Seis para orientação. Até 60 decisões aceitas por país |

## 18. Questões para marcos seguintes

| Prioridade | Decisão a validar | Marco |
|---|---|---|
| Alta | Escassez alimentar estrutural e efeitos da expansão da oferta sobre a demografia | M2 |
| Alta | Sustentabilidade da dívida e dos gastos após crises, inclusive juros não pagos | Acompanhar nos próximos ensaios |
| Alta | Vantagem de estímulo permanente com juros baixos e seus efeitos sobre renda, inflação e emprego | P3 |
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
