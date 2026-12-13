import { assert, expect, it, vi } from 'vitest'
import { initialBalanceConfig, serviceFundingReferenceBudgetRate } from '../../src/engine/config/balance.ts'
import { annualGdpFromPerCapita, nationalUnits } from '../../src/engine/config/nationalUnits.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import { validateGameState } from '../../src/engine/core/gameStateValidation.ts'
import { initializeNationalStates } from '../../src/engine/core/initializeNationalStates.ts'
import type { CountryNationalState } from '../../src/engine/model/countryNationalState.ts'
import { isCountryId } from '../../src/engine/model/world.ts'
import * as random from '../../src/engine/random/random.ts'
import { getCountryNationalIndicators } from '../../src/engine/selectors/countryNationalIndicators.ts'
import { projectInitialFiscalPosition } from '../../src/engine/selectors/initialFiscalProjection.ts'

function newEngine(seed = '0', balance = initialBalanceConfig) {
  const game = createGame(seed, { balance })
  assert(game.ok, JSON.stringify(game))
  return game.engine
}

it.each(['0', '4', '33', '  ÁGUA 雪  '])('inicializa todos os países da seed %s com os limites e recursos da geografia', (seed) => {
  const snapshot = newEngine(seed).getSnapshot()
  expect(snapshot).toMatchObject({ seed, day: 0, revision: 0, date: { year: 2030, month: 1, day: 1 }, selectedPlayerCountryId: null })
  expect(Object.keys(snapshot.countryNationalStates)).toEqual(Object.keys(snapshot.world.countries))
  expect(Object.keys(snapshot.countryNationalIndicators)).toEqual(Object.keys(snapshot.world.countries))
  for (const id of Object.keys(snapshot.world.countries)) {
    assert(isCountryId(id))
    const country = snapshot.countryNationalStates[id]
    const indicators = snapshot.countryNationalIndicators[id]
    const territory = snapshot.countryTerritorialStats[id]
    assert(country && indicators && territory)
    expect(country.demography.population).toBeGreaterThanOrEqual(1_000_000)
    expect(country.demography.population).toBeLessThanOrEqual(Math.round(territory.area * 500_000))
    expect(Number.isSafeInteger(country.demography.population)).toBe(true)
    expect(indicators.foodCoverage).toBeGreaterThanOrEqual(0.85)
    expect(indicators.foodCoverage).toBeLessThanOrEqual(1)
    expect(indicators.adjustedFoodPotential).toBeCloseTo(territory.terrainCounts.field * 10 * indicators.productivity)
    expect(indicators.adjustedMaterialPotential).toBeCloseTo(
      (territory.terrainCounts.forest * 8 + territory.terrainCounts.mountain * 12) * indicators.productivity,
    )
    expect(indicators.gdpPerCapita).toBeGreaterThanOrEqual(10_999.9995)
    expect(indicators.gdpPerCapita).toBeLessThanOrEqual(24_000.0005)
    expect(indicators.debtToGdp).toBeCloseTo(Math.min(0.65, Math.max(0.20, indicators.debtToGdp)), 5)
    expect(country.publicFinances.treasury / country.economy.annualRealGdp).toBeCloseTo(
      Math.min(0.06, Math.max(0.03, country.publicFinances.treasury / country.economy.annualRealGdp)), 5,
    )
    expect(country.economy).toMatchObject({ annualGrowth: 2 })
    expect(country.demography.annualGrowth).toBe(0.7)
    expect(country.publicFinances).toMatchObject({
      taxRate: 0.25, authorizedBudgetRate: 0.22, policyRate: 5,
      budgetAllocation: { economy: 0.20, social: 0.35, maintenance: 0.45 },
      socialAllocation: { health: 0.45, education: 0.45, welfare: 0.10 },
    })
  }
})

it('reproduz a inicialização por seed, diferencia seeds e preserva a sequência do PRNG de simulação da P1', () => {
  const seed = '  Arraélia  '
  const first = newEngine(seed).exportState()
  expect(first).toEqual(newEngine(seed).exportState())
  expect(first.countryNationalStates).not.toEqual(newEngine('Arraélia').exportState().countryNationalStates)
  expect(first.rngState).toEqual(random.createRandom(JSON.stringify(['simulation', 1, seed])).getState())
})

it('isola países de mudanças territoriais, remoção de vizinhos e ordem de entrada', () => {
  const { countryTerritorialStats, countryNationalStates } = newEngine().getSnapshot()
  const first = countryTerritorialStats['country:1']
  const second = countryTerritorialStats['country:2']
  assert(first && second)
  const solo = initializeNationalStates('0', { 'country:2': second }, initialBalanceConfig)
  const reordered = initializeNationalStates('0', {
    'country:2': second, 'country:1': { ...first, area: first.area + 2, foodPotential: first.foodPotential + 20 },
  }, initialBalanceConfig)
  assert(solo.ok && reordered.ok)
  expect(solo.countries['country:2']).toEqual(countryNationalStates['country:2'])
  expect(reordered.countries['country:2']).toEqual(solo.countries['country:2'])
  expect(reordered.countries['country:1']).not.toEqual(countryNationalStates['country:1'])
})

it('aplica o limite de alimento e diagnostica configurações que exigiriam população abaixo de um milhão', () => {
  const territory = {
    area: 20, terrainCounts: { field: 2, forest: 0, mountain: 0, desert: 18 },
    provinceCount: 1, unassignedLand: 0, foodPotential: 20, materialPotential: 0,
  }
  const balance = {
    ...initialBalanceConfig,
    development: { level: { min: 0, max: 0 }, infrastructureVariation: 0, technologyVariation: 0 },
  }
  const result = initializeNationalStates('0', { 'country:1': territory }, balance)
  assert(result.ok && result.countries['country:1'])
  const country = result.countries['country:1']
  const indicators = getCountryNationalIndicators(country, territory)
  expect(indicators.foodCoverage).toBeGreaterThanOrEqual(0.85)
  expect(indicators.foodCoverage).toBeCloseTo(0.85, 4)
  expect(country.demography.population).toBe(1_647_049)
  const extraPerson = { ...country, demography: { ...country.demography, population: country.demography.population + 1 } }
  expect(getCountryNationalIndicators(extraPerson, territory).foodCoverage).toBeLessThan(0.85)
  const fewFields = { ...territory, terrainCounts: { ...territory.terrainCounts, field: 1 } }
  expect(initializeNationalStates('0', { 'country:1': fewFields }, initialBalanceConfig)).toMatchObject({
    ok: false, reason: 'insufficient-fields', countryId: 'country:1',
  })
  const sparse = { ...initialBalanceConfig, population: { ...initialBalanceConfig.population, millionsPerLandTile: { min: 0.01, max: 0.01 } } }
  expect(createGame('0', { balance: sparse })).toMatchObject({ ok: false, stage: 'national', failure: { reason: 'population-out-of-range' } })
})

it('aplica perfil personalizado e preserva a cópia efetiva após mutação da entrada e serialização', () => {
  const variant = {
    ...initialBalanceConfig,
    economy: { ...initialBalanceConfig.economy, authorizedBudgetRate: Number(serviceFundingReferenceBudgetRate), taxRate: 0.31 },
    development: { level: { min: 30, max: 30 }, infrastructureVariation: 0, technologyVariation: 0 },
    social: { ...initialBalanceConfig.social, serviceVariation: 0 },
  }
  const engine = newEngine('0', variant)
  const exported = engine.exportState()
  expect(exported.config.balance).toEqual(variant)
  variant.economy.authorizedBudgetRate = 0.27
  variant.development.level.min = 0
  expect(engine.exportState()).toEqual(exported)
  expect(Object.values(exported.countryNationalStates)).toHaveLength(8)
  for (const country of Object.values(exported.countryNationalStates)) {
    expect(country?.development).toEqual({ infrastructure: 30, productiveTechnology: 30, civilTechnology: 30, militaryTechnology: 30 })
    expect(country?.social).toMatchObject({ health: 30, education: 30 })
    expect(country?.publicFinances).toMatchObject({ authorizedBudgetRate: serviceFundingReferenceBudgetRate, taxRate: 0.31 })
  }
  const decoded: unknown = JSON.parse(JSON.stringify(exported))
  const restored = restoreGame(decoded)
  assert(restored.ok)
  expect(restored.engine.exportState()).toEqual(exported)
  expect(restored.engine.getSnapshot()).toEqual(engine.getSnapshot())
  expect(Reflect.set(initialBalanceConfig.economy.annualInflation, 'max', 99)).toBe(false)
})

it('converte PIB em milhares de lúmens, com arredondamento único e limites explícitos', () => {
  expect(annualGdpFromPerCapita(20_000_000, 12_000)).toBe(240_000_000)
  expect(annualGdpFromPerCapita(20_000_001, 12_000)).toBe(240_000_012)
  expect(annualGdpFromPerCapita(1, 1_500)).toBe(2)
  expect(() => annualGdpFromPerCapita(1, 1)).toThrow(RangeError)
  expect(() => annualGdpFromPerCapita(0, 12_000)).toThrow(RangeError)
  expect(() => annualGdpFromPerCapita(1.1, 12_000)).toThrow(RangeError)
  expect(() => annualGdpFromPerCapita(nationalUnits.maxPopulation + 1, 1)).toThrow(RangeError)
  expect(() => annualGdpFromPerCapita(1, Infinity)).toThrow(RangeError)
  expect(() => annualGdpFromPerCapita(nationalUnits.maxPopulation, 1_000_001)).toThrow(RangeError)
})

it('deriva indicadores e projeta os dois orçamentos para o país de referência sem alterar o estado', () => {
  const country = newEngine().exportState().countryNationalStates['country:1']
  assert(country)
  Object.assign(country.economy, { annualRealGdp: 240_000_000, unemployment: 8, annualInflation: 3 })
  Object.assign(country.publicFinances, { debt: 120_000_000, treasury: 12_000_000, policyRate: 20 })
  Object.assign(country.development, { infrastructure: 50, productiveTechnology: 50 })
  Object.assign(country.social, { health: 70, education: 65, equality: 45 })
  country.demography.population = 20_000_000
  const territory = {
    area: 35, terrainCounts: { field: 20, forest: 10, mountain: 5, desert: 0 },
    provinceCount: 3, unassignedLand: 0, foodPotential: 200, materialPotential: 140,
  }
  expect(getCountryNationalIndicators(country, territory)).toMatchObject({
    gdpPerCapita: 12_000, debtToGdp: 0.50, productivity: 1.20, adjustedFoodPotential: 240, adjustedMaterialPotential: 168,
    estimatedFoodDemand: 200, foodCoverage: 1, qualityOfLife: expect.closeTo(70.7686, 4),
  })
  const prior = JSON.stringify(country)
  expect(projectInitialFiscalPosition(country)).toMatchObject({
    monthlyRevenue: 5_000_000, monthlyOperatingBudget: 4_400_000, annualDebtRate: 5,
    monthlyDebtInterest: 500_000, monthlyBalance: 100_000, treasuryMonths: null, monthlySocialBudget: 1_540_000,
  })
  const alternative = { ...country, publicFinances: { ...country.publicFinances, authorizedBudgetRate: serviceFundingReferenceBudgetRate } }
  expect(projectInitialFiscalPosition(alternative)).toMatchObject({
    monthlyOperatingBudget: 4_800_000, monthlyBalance: -300_000, treasuryMonths: 40, monthlySocialBudget: 1_680_000,
  })
  expect(JSON.stringify(country)).toBe(prior)
})

it('mantém estado e indicadores de leitura congelados antes do primeiro fechamento', () => {
  const engine = newEngine()
  const original = engine.getSnapshot()
  const country = original.countryNationalStates['country:1']
  const indicators = original.countryNationalIndicators['country:1']
  assert(country && indicators)
  expect(Reflect.deleteProperty(original.countryNationalStates, 'country:1')).toBe(false)
  expect(Reflect.set(country.publicFinances.budgetAllocation, 'social', 1)).toBe(false)
  expect(Reflect.set(indicators, 'foodCoverage', 0)).toBe(false)
  const exported = engine.exportState()
  const mutable = exported.countryNationalStates['country:1']
  assert(mutable)
  mutable.publicFinances.socialAllocation.health = 0
  expect(country.publicFinances.socialAllocation.health).toBe(0.45)
  assert(engine.dispatch({ type: 'choose-country', countryId: 'country:1' }).ok)
  assert(engine.dispatch({ type: 'advance-days', days: 29 }).ok)
  expect(engine.getSnapshot().countryNationalStates).toBe(original.countryNationalStates)
  expect(engine.getSnapshot().countryNationalIndicators).toBe(original.countryNationalIndicators)
  expect(engine.getSnapshot().world).toBe(original.world)
  expect(engine.exportState().rngState).toEqual(exported.rngState)
})

it('restaura o estado salvo e aceita escassez, dívida alta e população abaixo da faixa de inicialização', () => {
  const engine = newEngine()
  const input = engine.exportState()
  const vulnerable = input.countryNationalStates['country:1']
  const small = input.countryNationalStates['country:2']
  assert(vulnerable && small)
  vulnerable.demography.population = nationalUnits.maxPopulation
  vulnerable.publicFinances.debt = vulnerable.economy.annualRealGdp * 2
  vulnerable.publicFinances.treasury = 0
  vulnerable.economy.annualInflation = -2
  small.demography.population = 10
  const prng = vi.spyOn(random, 'createRandom')
  try {
    const restored = restoreGame(input)
    assert(restored.ok)
    expect(prng).not.toHaveBeenCalled()
    expect(restored.engine.exportState()).toEqual(input)
    const indicators = restored.engine.getSnapshot().countryNationalIndicators['country:1']
    expect(indicators?.foodCoverage).toBeLessThan(0.85)
    expect(indicators?.debtToGdp).toBe(2)
    expect(restored.engine.getSnapshot().countryNationalStates['country:2']?.demography.population).toBe(10)
  } finally {
    prng.mockRestore()
  }
})

const countryPath = '$.countryNationalStates.country:1'
// eslint-disable-next-line no-unused-vars -- Parâmetro da função que altera a fixture.
type Patch = (country: CountryNationalState) => void

it.each<[string, Patch]>([
  ['demography.population', (c) => { c.demography.population = 1.5 }],
  ['demography.population', (c) => { c.demography.population = nationalUnits.maxPopulation + 1 }],
  ['demography.population', (c) => { c.demography.population = 0 }],
  ['demography.annualGrowth', (c) => { c.demography.annualGrowth = -2.01 }],
  ['economy.annualRealGdp', (c) => { c.economy.annualRealGdp = 0 }],
  ['economy.annualRealGdp', (c) => { c.economy.annualRealGdp = nationalUnits.maxAnnualRealGdp + 1 }],
  ['economy.annualGrowth', (c) => { c.economy.annualGrowth = -9 }],
  ['economy.annualInflation', (c) => { c.economy.annualInflation = NaN }],
  ['economy.unemployment', (c) => { c.economy.unemployment = -1 }],
  ['publicFinances.debt', (c) => { c.publicFinances.debt = Number.MAX_SAFE_INTEGER + 1 }],
  ['publicFinances.treasury', (c) => { c.publicFinances.treasury = -1 }],
  ['publicFinances.taxRate', (c) => { c.publicFinances.taxRate = 25 }],
  ['publicFinances.authorizedBudgetRate', (c) => { c.publicFinances.authorizedBudgetRate = 1 }],
  ['publicFinances.policyRate', (c) => { c.publicFinances.policyRate = Infinity }],
  ['publicFinances.budgetAllocation', (c) => { c.publicFinances.budgetAllocation.social = 0.99 }],
  ['publicFinances.socialAllocation.health', (c) => { c.publicFinances.socialAllocation.health = -0 }],
  ['social.health', (c) => { c.social.health = 101 }],
  ['development.productiveTechnology', (c) => { Reflect.deleteProperty(c.development, 'productiveTechnology') }],
  ['publicPerception.approval', (c) => { Object.defineProperty(c.publicPerception, 'approval', { get: () => { throw new Error('getter executado') } }) }],
  ['publicPerception.extra', (c) => { Reflect.set(c.publicPerception, 'extra', 0) }],
])('rejeita estado nacional inválido em %s', (field, patch) => {
  const state = newEngine().exportState()
  const country = state.countryNationalStates['country:1']
  assert(country)
  patch(country)
  expect(validateGameState(state)).toMatchObject({ ok: false, code: 'invalid-state', path: `${countryPath}.${field}` })
})

it('rejeita país nacional ausente e órfão', () => {
  const state = newEngine().exportState()
  const country = state.countryNationalStates['country:1']
  assert(country)
  delete state.countryNationalStates['country:1']
  expect(validateGameState(state)).toMatchObject({ ok: false, path: countryPath })
  state.countryNationalStates['country:1'] = country
  state.countryNationalStates['country:999'] = country
  expect(validateGameState(state)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:999' })
})

it.each([
  [{ ...initialBalanceConfig, initializationVersion: 99 }, 'initializationVersion'],
  [{ ...initialBalanceConfig, economy: { ...initialBalanceConfig.economy, debtShare: { min: 0.7, max: 0.2 } } }, 'economy.debtShare.max'],
  [{ ...initialBalanceConfig, economy: { ...initialBalanceConfig.economy, perCapitaVariation: 9_000, perCapitaPerDevelopmentPoint: 0 } }, 'economy.perCapitaVariation'],
  [{ ...initialBalanceConfig, economy: { ...initialBalanceConfig.economy, socialAllocation: { health: 0.1, education: 0.1, welfare: 0.1 } } }, 'economy.socialAllocation'],
  [{ ...initialBalanceConfig, development: { ...initialBalanceConfig.development, level: { min: 31.1, max: 70 } } }, 'development.level.min'],
  [{ ...initialBalanceConfig, resources: { minimumFoodCoverage: 0.84 } }, 'resources.minimumFoodCoverage'],
] as const)('rejeita configuração inválida na restauração em %s', (balance, field) => {
  const state = newEngine().exportState()
  expect(validateGameState({ ...state, config: { ...state.config, balance } })).toMatchObject({
    ok: false, code: 'invalid-state', path: `$.config.balance.${field}`,
  })
})

it('rejeita um perfil inválido durante a criação, antes de publicar a partida', () => {
  const balance = { ...initialBalanceConfig, economy: { ...initialBalanceConfig.economy, authorizedBudgetRate: 22 } }
  expect(createGame('0', { balance })).toMatchObject({
    ok: false, stage: 'national', failure: { reason: 'invalid-config', path: '$.config.balance.economy.authorizedBudgetRate' },
  })
})
