import { nationalDomains, nationalIndicatorRules } from '../config/balance.ts'
import { clamp, isFiniteInRange, nationalUnits } from '../config/nationalUnits.ts'
import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import { isNonNegativeInteger } from '../model/jsonData.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import type { AllCountryTerritorialStats, CountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'

const { resourceMilliPerUnit, peoplePerMillion, maxPopulation } = nationalUnits
const { foodPerMillionPeople } = nationalIndicatorRules

/** As quantidades do fluxo de referência são inteiros em milésimos de unidade. */
export interface FoodFlow {
  production: number
  demand: number
  served: number
  unmet: number
  discardedSurplus: number
  coverage: number
}

export interface CountryResourceProjection {
  productivity: number
  food: FoodFlow
  materialProductionPotential: number
}

export type AllCountryResourceProjections = Partial<Record<CountryId, CountryResourceProjection>>

function roundResourceMilli(value: number): number {
  const rounded = Math.round(value)
  if (!isNonNegativeInteger(rounded)) throw new RangeError('Quantidade física fora do domínio de milésimos inteiros seguros.')
  return rounded
}

export function toResourceMilli(units: number): number {
  if (!isFiniteInRange(units, 0, Number.MAX_VALUE)) throw new RangeError('Quantidade física inválida.')
  return roundResourceMilli(units * resourceMilliPerUnit)
}

export function fromResourceMilli(quantity: number): number {
  if (!isNonNegativeInteger(quantity)) throw new RangeError('Quantidade física em milésimos inválida.')
  return quantity / resourceMilliPerUnit
}

type ProductiveDevelopment = Pick<CountryNationalState['development'], 'infrastructure' | 'productiveTechnology'>
type TerritorialPotential = Pick<CountryTerritorialStats, 'foodPotential' | 'materialPotential'>

export function getProductivity({ infrastructure, productiveTechnology }: ProductiveDevelopment): number {
  const { min, max } = nationalDomains.index
  if (!isFiniteInRange(infrastructure, min, max) || !isFiniteInRange(productiveTechnology, min, max)) {
    throw new RangeError('Infraestrutura ou tecnologia produtiva fora do domínio.')
  }
  const rules = nationalIndicatorRules.productivity
  return clamp(rules.base + rules.infrastructure * infrastructure + rules.technology * productiveTechnology, rules.min, rules.max)
}

export function getAdjustedPotential(territorialPotential: number, productivity: number): number {
  if (!isNonNegativeInteger(territorialPotential)) throw new RangeError('Potencial territorial inválido.')
  const { min, max } = nationalIndicatorRules.productivity
  if (!isFiniteInRange(productivity, min, max)) throw new RangeError('Produtividade fora do domínio.')
  return territorialPotential * productivity
}

export function getFoodDemand(population: number): number {
  if (!isNonNegativeInteger(population) || population > maxPopulation) throw new RangeError('População fora do domínio.')
  // Converte diretamente para milésimos. O numerador permanece inteiro no domínio de população.
  return roundResourceMilli(population * foodPerMillionPeople / (peoplePerMillion / resourceMilliPerUnit))
}

export function calculateFoodFlow(production: number, demand: number): FoodFlow {
  if (!isNonNegativeInteger(production) || !isNonNegativeInteger(demand)) {
    throw new RangeError('Produção e demanda devem ser inteiros não negativos em milésimos.')
  }
  const served = Math.min(production, demand)
  return {
    production, demand, served,
    unmet: demand - served,
    discardedSurplus: production - served,
    coverage: demand === 0 ? 1 : served / demand,
  }
}

/** Projeta um mês com os dados recebidos, sem aplicar transações ou guardar reservas. */
export function projectCountryResources(
  territory: TerritorialPotential, development: ProductiveDevelopment, population: number,
): CountryResourceProjection {
  const productivity = getProductivity(development)
  const production = toResourceMilli(getAdjustedPotential(territory.foodPotential, productivity))
  return {
    productivity,
    food: calculateFoodFlow(production, getFoodDemand(population)),
    materialProductionPotential: toResourceMilli(getAdjustedPotential(territory.materialPotential, productivity)),
  }
}

export function projectAllCountryResources(
  countries: AllCountryNationalStates, territorialStats: AllCountryTerritorialStats,
): AllCountryResourceProjections {
  const projections: AllCountryResourceProjections = {}
  for (const id of Object.keys(countries).sort()) {
    if (!isCountryId(id)) throw new Error('Identificador de país inválido.')
    const country = countries[id]
    const territory = territorialStats[id]
    if (!country || !territory) throw new Error(`Dados nacionais ou territoriais ausentes para ${id}.`)
    projections[id] = projectCountryResources(territory, country.development, country.demography.population)
  }
  return projections
}
