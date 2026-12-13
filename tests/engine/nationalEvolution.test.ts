import { assert, expect, it, vi } from 'vitest'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { evolutionConfig } from '../../src/engine/config/evolution.ts'
import { fiscalConfig, referenceBudgetAllocation, referenceSocialAllocation } from '../../src/engine/config/fiscal.ts'
import { nationalUnits } from '../../src/engine/config/nationalUnits.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import { validateGameState } from '../../src/engine/core/gameStateValidation.ts'
import type { EvolutionOpening, FiscalOpening } from '../../src/engine/model/monthlyClosing.ts'
import { combineQualityOfLife, getQualityOfLife } from '../../src/engine/selectors/qualityOfLife.ts'
import { calculateFiscalClosing, getFiscalClosingBalances, getFiscalClosingIndicators } from '../../src/engine/systems/fiscal.ts'
import { monthlyRate, safeRatio, step } from '../../src/engine/systems/monthlyMath.ts'
import { evolveNationalConditions } from '../../src/engine/systems/nationalEvolution.ts'
import * as evolution from '../../src/engine/systems/nationalEvolution.ts'
import { projectCountryResources } from '../../src/engine/systems/resources.ts'

const standardFiscal: FiscalOpening = Object.freeze({
  annualRealGdp: 240_000_000, treasury: 12_000_000, debt: 120_000_000, taxRate: 0.25, authorizedBudgetRate: 0.22,
  budgetAllocation: referenceBudgetAllocation, socialAllocation: referenceSocialAllocation,
})
const opening: EvolutionOpening = Object.freeze({
  annualGrowth: 2, annualInflation: 4, unemployment: 8, policyRate: 5, stanceTarget: 0, stanceEffective: 0, annualPopulationGrowth: 0.7,
  health: 50, education: 50, equality: 50, civilTechnology: 50, approval: 55, stability: 65, qualityOfLife: 60,
})
const resourceOpening = Object.freeze({ population: 20_000_000, infrastructure: 50, productiveTechnology: 50 })

function scenario(
  initial = opening, fiscalInput = standardFiscal, foodPotential = 200, initialQuality = 60,
) {
  const fiscal = calculateFiscalClosing(fiscalInput)
  const resources = projectCountryResources({ foodPotential, materialPotential: 140 }, resourceOpening, resourceOpening.population)
  const funding = getFiscalClosingIndicators(fiscal, fiscalConfig)
  const result = evolveNationalConditions(initial, { fiscal, resources, resourceOpening }, funding, initialQuality, evolutionConfig)
  return { ...result, fiscal, resources, funding }
}

it('compõe 12% ao ano em doze meses e aproxima com passo limitado', () => {
  const monthly = monthlyRate(12)
  expect((1 + monthly) ** 12 - 1).toBeCloseTo(0.12, 12)
  expect(monthlyRate(0)).toBe(0)
  expect(monthlyRate(-8)).toBeLessThan(0)
  expect(step(4, 10, 0.25, 2)).toBe(5.5)
  expect(step(4, 20, 0.25, 2)).toBe(6)
  expect(step(4, -10, 0.25, 2)).toBe(2)
  expect(safeRatio(0, 0)).toBe(0)
  expect(() => monthlyRate(NaN)).toThrow(RangeError)
  expect(() => step(1, Infinity, 0.25, 2)).toThrow(RangeError)
})

it('converge pela renda por pessoa, arredonda o PIB uma vez e admite recessão', () => {
  const base = scenario()
  const expected = 2 + 0.25 * 3 * Math.log(24_000 / 12_000)
  expect(base.closing.economy.annualGrowth).toBeCloseTo(expected, 12)
  expect(base.closing.economy.annualRealGdp).toBe(Math.round(240_000_000 * (1 + monthlyRate(expected))))
  const rich = scenario({ ...opening, annualGrowth: 0 }, { ...standardFiscal, annualRealGdp: 960_000_000 })
  expect(rich.closing.economy.annualGrowth).toBeLessThan(0)
  expect(rich.closing.economy.annualRealGdp).toBeLessThan(960_000_000)
  expect(base.fiscal.revenue).toBe(5_000_000)
})

it('juros de política e tributos afetam os alvos, preservando o papel dos juros da dívida', () => {
  const base = scenario()
  const interest = scenario({ ...opening, policyRate: 12 })
  const taxes = scenario(opening, { ...standardFiscal, taxRate: 0.40 })
  expect(interest.fiscal).toEqual(base.fiscal)
  expect(interest.closing.economy.annualGrowth).toBeLessThan(base.closing.economy.annualGrowth)
  expect(interest.closing.economy.annualInflation).toBeLessThan(base.closing.economy.annualInflation)
  expect(taxes.fiscal.revenue).toBeGreaterThan(base.fiscal.revenue)
  expect(taxes.closing.economy.annualGrowth).toBeLessThan(base.closing.economy.annualGrowth)
  expect(taxes.closing.social.equality).toBeGreaterThan(base.closing.social.equality)
})

it('escassez aumenta inflação e desemprego previstos e reduz a taxa demográfica', () => {
  const ample = scenario()
  const scarce = scenario(opening, standardFiscal, 120)
  expect(scarce.resources.food.coverage).toBe(0.72)
  expect(scarce.closing.economy.annualInflation).toBeGreaterThan(ample.closing.economy.annualInflation)
  expect(scarce.closing.economy.unemployment).toBeGreaterThan(ample.closing.economy.unemployment)
  expect(scarce.closing.economy.annualGrowth).toBeLessThan(ample.closing.economy.annualGrowth)
  expect(scarce.closing.demography.population).toBeLessThan(ample.closing.demography.population)
  const contraction = scenario({ ...opening, annualPopulationGrowth: 0, health: 20 }, standardFiscal, 120)
  expect(contraction.closing.demography.population).toBeLessThan(resourceOpening.population)
  expect(ample.closing.demography.population).toBeGreaterThan(resourceOpening.population)
})

it('mede efeitos dos gastos efetivos a 24%, com retornos decrescentes e deterioração sem verba', () => {
  const base = scenario()
  const alternative = scenario(opening, { ...standardFiscal, authorizedBudgetRate: 0.24 })
  expect(base.funding.authorizedFunding).toBe(1)
  expect(base.funding.serviceFunding.health).toBeCloseTo(22 / 24, 12)
  expect(alternative.closing.social.health).toBeGreaterThan(base.closing.social.health)
  expect(alternative.closing.social.education).toBeGreaterThan(base.closing.social.education)
  const crisis = scenario(opening, { ...standardFiscal, treasury: 0, debt: 360_000_000, taxRate: 0.10 })
  expect(crisis.fiscal.interestDue - crisis.fiscal.interestPaid).toBe(700_000)
  expect(crisis.funding.serviceFunding.health).toBe(0)
  expect(crisis.closing.social.health).toBeCloseTo(49.85, 12)
  expect(crisis.closing.social.education).toBeCloseTo(49.875, 12)
  const low = scenario({ ...opening, health: 20, education: 20 })
  const high = scenario({ ...opening, health: 80, education: 80 })
  expect(low.closing.social.health - 20).toBeGreaterThan(high.closing.social.health - 80)
  expect(low.closing.social.education - 20).toBeGreaterThan(high.closing.social.education - 80)
  const efficient = scenario({ ...opening, civilTechnology: 100 })
  expect(efficient.closing.social.health).toBeGreaterThan(base.closing.social.health)
})

it('reproduz 70,75 e usa a qualidade anterior e a referência inicial na percepção pública', () => {
  expect(combineQualityOfLife({ health: 70, education: 65, employment: 80, purchasingPower: 60, foodCoverage: 0.95, equality: 45 }))
    .toBeCloseTo(70.75, 12)
  const sample = scenario()
  const strongStart = scenario(opening, standardFiscal, 200, 85)
  const negativeTrend = scenario({ ...opening, qualityOfLife: 90 })
  expect(sample.qualityOfLife).toBeCloseTo(getQualityOfLife(sample.closing, 1), 12)
  expect(sample.closing.publicPerception.approval).not.toBe(sample.qualityOfLife)
  expect(sample.closing.publicPerception.approval).toBeGreaterThan(strongStart.closing.publicPerception.approval)
  expect(sample.closing.publicPerception.approval).toBeGreaterThan(negativeTrend.closing.publicPerception.approval)
  expect(sample.closing.publicPerception.stability).toBeGreaterThan(strongStart.closing.publicPerception.stability)
})

it('limita taxas e índices, rejeita abertura inválida e preserva a fronteira de PIB', () => {
  const extreme = scenario({ ...opening, annualGrowth: -8, annualInflation: 30, unemployment: 30,
    annualPopulationGrowth: -2, health: 0, education: 0, equality: 0, approval: 0, stability: 100, civilTechnology: 0, policyRate: 20,
  }, { ...standardFiscal, treasury: 0, debt: 360_000_000, taxRate: 0.10 }, 0)
  expect(extreme.closing.economy.annualInflation).toBeLessThanOrEqual(30)
  expect(extreme.closing.economy.annualGrowth).toBeGreaterThanOrEqual(-8)
  expect(extreme.closing.economy.unemployment).toBeLessThanOrEqual(30)
  expect(extreme.closing.demography.annualGrowth).toBeGreaterThanOrEqual(-2)
  expect(extreme.closing.social.health).toBe(0)
  expect(extreme.closing.publicPerception.stability).toBeLessThan(100)
  expect(() => scenario({ ...opening, civilTechnology: Infinity })).toThrow(RangeError)
  expect(() => scenario({ ...opening, annualGrowth: 8 }, { ...standardFiscal, annualRealGdp: nationalUnits.maxAnnualRealGdp })).toThrow('PIB real anual fora do domínio')
})

it('preserva a dívida acima de 150% quando o PIB cai, e impede nova emissão no mês seguinte', () => {
  const recession = scenario({ ...opening, annualGrowth: -4, policyRate: 20 },
    { ...standardFiscal, debt: 360_000_000, treasury: 0, taxRate: 0.10 }, 120)
  const closing = getFiscalClosingBalances(recession.fiscal)
  expect(closing.debt).toBe(360_000_000)
  expect(closing.debt / recession.closing.economy.annualRealGdp).toBeGreaterThan(1.5)
  const next = calculateFiscalClosing({ ...recession.fiscal.opening, ...closing, annualRealGdp: recession.closing.economy.annualRealGdp })
  expect(next.debtIssued).toBe(0)
  expect(getFiscalClosingBalances(next).debt).toBe(closing.debt)
})

it('mantém cobertura realizada, projeção e referências temporais distintas após restaurar', () => {
  const game = createGame('0')
  assert(game.ok)
  const { engine } = game
  const initial = engine.getSnapshot()
  const id = 'country:8'
  const initialQuality = initial.countryNationalStates[id]?.publicPerception.initialQualityOfLife
  expect(initialQuality).toBe(initial.countryNationalIndicators[id]?.qualityOfLife)
  expect(initial.countryNationalIndicators[id]?.realizedFoodCoverage).toBeNull()
  assert(engine.dispatch({ type: 'choose-country', countryId: id }).ok)
  assert(engine.dispatch({ type: 'advance-days', days: 30 }).ok)
  const january = engine.getSnapshot()
  const first = january.lastMonthlyClosing?.countries[id]
  const janIndicators = january.countryNationalIndicators[id]
  const national = january.countryNationalStates[id]
  assert(first && janIndicators && national)
  expect(first.evolution.opening.qualityOfLife).toBe(initialQuality)
  expect(janIndicators.realizedFoodCoverage).toBe(first.resources.food.coverage)
  expect(janIndicators.foodCoverage).not.toBe(janIndicators.realizedFoodCoverage)
  expect(janIndicators.qualityOfLife).toBe(getQualityOfLife(national, first.resources.food.coverage))
  expect(janIndicators.qualityOfLife).not.toBe(getQualityOfLife(national, janIndicators.foodCoverage))

  const validation = vi.spyOn(evolution, 'evolveNationalConditions')
  const restored = restoreGame(JSON.parse(JSON.stringify(engine.exportState())))
  assert(restored.ok)
  expect(validation).not.toHaveBeenCalled()
  validation.mockRestore()
  expect(restored.engine.getSnapshot()).toEqual(january)
  assert(restored.engine.dispatch({ type: 'advance-days', days: 28 }).ok)
  const feb = restored.engine.getSnapshot().lastMonthlyClosing?.countries[id]
  assert(feb)
  expect(feb.evolution.opening.qualityOfLife).toBe(janIndicators.qualityOfLife)
  expect(feb.evolution.closing.publicPerception.initialQualityOfLife).toBe(initialQuality)

  const changed = restored.engine.exportState()
  const record = changed.lastMonthlyClosing?.countries[id]
  assert(record)
  record.evolution.qualityOfLife = 0
  expect(validateGameState(changed)).toMatchObject({ ok: false, path: '$.lastMonthlyClosing.countries.country:8.evolution.qualityOfLife' })
})

it('mantém um país abaixo de um milhão válido após fechar e restaurar', () => {
  const game = createGame('0')
  assert(game.ok)
  const state = game.engine.exportState()
  const small = state.countryNationalStates['country:1']
  assert(small)
  small.demography.population = 500_000
  const accepted = restoreGame(state)
  assert(accepted.ok)
  assert(accepted.engine.dispatch({ type: 'choose-country', countryId: 'country:1' }).ok)
  assert(accepted.engine.dispatch({ type: 'advance-days', days: 30 }).ok)
  const after = accepted.engine.exportState()
  expect(after.countryNationalStates['country:1']?.demography.population).toBeLessThan(1_000_000)
  expect(restoreGame(after).ok).toBe(true)
})

it('rejeita coeficiente de evolução incompatível no save e preserva o estado ao exceder o PIB máximo', () => {
  const game = createGame('0')
  assert(game.ok)
  const state = game.engine.exportState()
  const balance = initialBalanceConfig
  const changed = { ...balance.evolution, growth: { ...balance.evolution.growth, convergenceWeight: 5 } }
  expect(validateGameState({ ...state, config: { ...state.config, balance: { ...balance, evolution: changed } } }))
    .toMatchObject({ ok: false, path: '$.config.balance.evolution.growth.convergenceWeight' })
  const extreme = state.countryNationalStates['country:8']
  assert(extreme)
  Object.assign(extreme.economy, { annualRealGdp: nationalUnits.maxAnnualRealGdp, annualGrowth: 8 })
  const accepted = restoreGame(state)
  assert(accepted.ok)
  assert(accepted.engine.dispatch({ type: 'choose-country', countryId: 'country:1' }).ok)
  const previous = accepted.engine.getSnapshot()
  expect(() => accepted.engine.dispatch({ type: 'advance-days', days: 31 })).toThrow('PIB real anual fora do domínio')
  expect(accepted.engine.getSnapshot()).toBe(previous)
})
