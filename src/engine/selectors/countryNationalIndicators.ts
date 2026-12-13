import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import type { CountryMonthlyClosing, MonthlyClosing } from '../model/monthlyClosing.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { fromResourceMilli, projectCountryResources } from '../systems/resources.ts'
import { gdpPerCapita, getQualityOfLife } from './qualityOfLife.ts'
import type { AllCountryTerritorialStats, CountryTerritorialStats } from './countryTerritorialStats.ts'

export interface CountryNationalIndicators {
  gdpPerCapita: number
  debtToGdp: number
  productivity: number
  adjustedFoodPotential: number
  adjustedMaterialPotential: number
  estimatedFoodDemand: number
  foodCoverage: number
  realizedFoodCoverage: number | null
  qualityOfLife: number
}

export type AllCountryNationalIndicators = Partial<Record<CountryId, CountryNationalIndicators>>

// Recebe estado nacional e estatísticas territoriais já validados pelo motor.
export function getCountryNationalIndicators(
  country: CountryNationalState, territory: CountryTerritorialStats, lastClosing?: CountryMonthlyClosing,
): CountryNationalIndicators {
  const { annualRealGdp } = country.economy
  const { population } = country.demography
  const debtToGdp = country.publicFinances.debt / annualRealGdp
  const { productivity, food, materialProductionPotential } = projectCountryResources(territory, country.development, population)
  return {
    gdpPerCapita: gdpPerCapita(annualRealGdp, population), debtToGdp, productivity,
    adjustedFoodPotential: fromResourceMilli(food.production),
    adjustedMaterialPotential: fromResourceMilli(materialProductionPotential),
    estimatedFoodDemand: fromResourceMilli(food.demand),
    foodCoverage: food.coverage,
    realizedFoodCoverage: lastClosing?.resources.food.coverage ?? null,
    qualityOfLife: lastClosing?.evolution.qualityOfLife ?? getQualityOfLife(country, food.coverage),
  }
}

export function getAllCountryNationalIndicators(
  countries: AllCountryNationalStates, territorialStats: AllCountryTerritorialStats, lastClosing?: MonthlyClosing | null,
): AllCountryNationalIndicators {
  const indicators: AllCountryNationalIndicators = {}
  for (const [id, country] of Object.entries(countries)) {
    if (!isCountryId(id)) throw new Error('Identificador de país inválido.')
    const territory = territorialStats[id]
    if (!country || !territory) throw new Error(`Dados nacionais ou territoriais ausentes para ${id}.`)
    indicators[id] = getCountryNationalIndicators(country, territory, lastClosing?.countries[id])
  }
  return indicators
}
