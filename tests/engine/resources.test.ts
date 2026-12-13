import { assert, expect, it, vi } from 'vitest'
import { createGame } from '../../src/engine/core/game.ts'
import { isCountryId } from '../../src/engine/model/world.ts'
import type { HexTile, WorldState } from '../../src/engine/model/world.ts'
import * as random from '../../src/engine/random/random.ts'
import { getCountryNationalIndicators } from '../../src/engine/selectors/countryNationalIndicators.ts'
import { getAllCountryTerritorialStats } from '../../src/engine/selectors/countryTerritorialStats.ts'
import {
  calculateFoodFlow, fromResourceMilli, getFoodDemand, getProductivity,
  projectAllCountryResources, projectCountryResources, toResourceMilli,
} from '../../src/engine/systems/resources.ts'

const countryId = 'country:1'
const development = { infrastructure: 50, productiveTechnology: 50 }
const territorialPotential = Object.freeze({ foodPotential: 200, materialPotential: 140 })

it('converte unidades físicas em milésimos e arredonda no limite de meio milésimo', () => {
  expect(toResourceMilli(240)).toBe(240_000)
  expect(toResourceMilli(1.23449)).toBe(1_234)
  expect(toResourceMilli(1.23450)).toBe(1_235)
  expect(fromResourceMilli(1_235)).toBe(1.235)
  expect(fromResourceMilli(Number.MAX_SAFE_INTEGER)).toBeGreaterThan(0)
})

it.each([NaN, Infinity, -1, -0, Number.MAX_SAFE_INTEGER])('rejeita quantidade física inválida na conversão: %s', (units) => {
  expect(() => toResourceMilli(units)).toThrow(RangeError)
})

it.each([NaN, Infinity, -1, -0, 0.25, Number.MAX_SAFE_INTEGER + 1])('rejeita milésimos inválidos na leitura e na conta: %s', (quantity) => {
  expect(() => fromResourceMilli(quantity)).toThrow(RangeError)
  expect(() => calculateFoodFlow(quantity, 5)).toThrow(RangeError)
  expect(() => calculateFoodFlow(5, quantity)).toThrow(RangeError)
})

it('calcula os limites da produtividade e a demanda em pessoas com quantização única', () => {
  expect(getProductivity({ infrastructure: 0, productiveTechnology: 0 })).toBe(0.70)
  expect(getProductivity({ infrastructure: 100, productiveTechnology: 100 })).toBe(1.70)
  expect(getFoodDemand(20_000_000)).toBe(200_000)
  expect(getFoodDemand(1_000_049)).toBe(10_000)
  expect(getFoodDemand(1_000_050)).toBe(10_001)
  expect(getFoodDemand(1_000_000_000)).toBe(10_000_000)
  expect(getFoodDemand(0)).toBe(0)
})

it.each([
  { territory: territorialPotential, development, population: 1_000_000_001 },
  { territory: territorialPotential, development, population: 1_000_000.5 },
  { territory: territorialPotential, development: { ...development, infrastructure: -1 }, population: 1_000_000 },
  { territory: territorialPotential, development: { ...development, productiveTechnology: NaN }, population: 1_000_000 },
  { territory: { ...territorialPotential, materialPotential: Infinity }, development, population: 1_000_000 },
  { territory: { ...territorialPotential, foodPotential: -1 }, development, population: 1_000_000 },
  { territory: { ...territorialPotential, foodPotential: Number.MAX_SAFE_INTEGER }, development, population: 1_000_000 },
])('rejeita entrada inválida ao projetar país', ({ territory, development, population }) => {
  expect(() => projectCountryResources(territory, development, population)).toThrow(RangeError)
})

it('usa o potencial de cada terreno e reproduz o mês de referência do balanceamento', () => {
  const tiles: HexTile[] = [{ id: 'hex:0', q: 0, r: 0, terrain: 'sea', countryId: null, provinceId: null }]
  for (const [terrain, count] of [['field', 20], ['forest', 10], ['mountain', 5], ['desert', 3]] as const) {
    for (let i = 0; i < count; i++) {
      tiles.push({ id: `hex:${tiles.length}`, q: tiles.length, r: 0, terrain, countryId, provinceId: null })
    }
  }
  const world: WorldState = {
    width: tiles.length, height: 1, tiles, provinces: {},
    countries: { [countryId]: { id: countryId, name: 'Origem', color: '#FFFFFF', capitalHexId: 'hex:1' } },
  }
  const territory = getAllCountryTerritorialStats(world)[countryId]
  assert(territory)
  expect(territory).toMatchObject(territorialPotential)
  expect(projectCountryResources(territory, development, 20_000_000)).toEqual({
    productivity: 1.20,
    food: { production: 240_000, demand: 200_000, served: 200_000, unmet: 0, discardedSurplus: 40_000, coverage: 1 },
    materialProductionPotential: 168_000,
  })
})

it('contabiliza déficit, pleno abastecimento, demanda nula e materiais ausentes', () => {
  expect(calculateFoodFlow(200, 300)).toEqual({
    production: 200, demand: 300, served: 200, unmet: 100, discardedSurplus: 0, coverage: 2 / 3,
  })
  expect(calculateFoodFlow(200, 200)).toMatchObject({ served: 200, unmet: 0, discardedSurplus: 0, coverage: 1 })
  expect(calculateFoodFlow(200, 0)).toMatchObject({ served: 0, unmet: 0, discardedSurplus: 200, coverage: 1 })
  expect(calculateFoodFlow(0, 200)).toMatchObject({ served: 0, unmet: 200, discardedSurplus: 0, coverage: 0 })
  expect(calculateFoodFlow(0, 0)).toMatchObject({ served: 0, unmet: 0, discardedSurplus: 0, coverage: 1 })
  const projection = projectCountryResources({ foodPotential: 200, materialPotential: 0 }, development, 20_000_000)
  expect(projection.materialProductionPotential).toBe(0)
})

it('conserva produção e demanda com fronteiras de arredondamento e inteiros seguros', () => {
  const quantities = [toResourceMilli(0.00049), toResourceMilli(0.0005), 120_030, Number.MAX_SAFE_INTEGER]
  for (const production of quantities) {
    for (const demand of quantities) {
      const flow = calculateFoodFlow(production, demand)
      expect(flow.served + flow.discardedSurplus).toBe(production)
      expect(flow.served + flow.unmet).toBe(demand)
      expect(flow.served).toBeLessThanOrEqual(Math.min(production, demand))
      expect(flow.coverage).toBeGreaterThanOrEqual(0)
      expect(flow.coverage).toBeLessThanOrEqual(1)
    }
  }
})

it('projeta países em ordem estável, com as mesmas entradas do snapshot e sem sorteios nem mutação', () => {
  const result = createGame('4')
  assert(result.ok)
  const { engine } = result
  const before = engine.exportState()
  const { countryNationalStates, countryTerritorialStats, countryNationalIndicators } = engine.getSnapshot()
  const reversed = Object.fromEntries(Object.entries(countryNationalStates).reverse())
  const draw = vi.spyOn(random, 'createRandom')
  try {
    const all = projectAllCountryResources(countryNationalStates, countryTerritorialStats)
    const again = projectAllCountryResources(reversed, countryTerritorialStats)
    expect(Object.keys(again)).toEqual(Object.keys(all).sort())
    expect(again).toEqual(all)
    expect(again['country:2']?.materialProductionPotential).toBe(0)
    for (const [id, indicators] of Object.entries(countryNationalIndicators)) {
      assert(isCountryId(id))
      const country = countryNationalStates[id]
      const territory = countryTerritorialStats[id]
      const flow = all[id]
      assert(country && territory && flow)
      expect(getCountryNationalIndicators(country, territory)).toEqual(indicators)
      expect(indicators).toMatchObject({
        productivity: flow.productivity,
        foodCoverage: flow.food.coverage,
        adjustedFoodPotential: fromResourceMilli(flow.food.production),
        estimatedFoodDemand: fromResourceMilli(flow.food.demand),
        adjustedMaterialPotential: fromResourceMilli(flow.materialProductionPotential),
      })
    }
    expect(draw).not.toHaveBeenCalled()
    expect(engine.exportState()).toEqual(before)
  } finally {
    draw.mockRestore()
  }
})
