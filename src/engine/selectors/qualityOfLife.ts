import { evolutionConfig } from '../config/evolution.ts'
import type { EvolutionConfig } from '../config/evolution.ts'
import { isAnnualRealGdp, isPopulation, nationalUnits } from '../config/nationalUnits.ts'
import type { CountryNationalState } from '../model/countryNationalState.ts'
import { c100 } from '../systems/monthlyMath.ts'

type QualityWeights = EvolutionConfig['quality']

interface QualityComponents {
  health: number
  education: number
  equality: number
  employment: number
  purchasingPower: number
  foodCoverage: number
}

export function gdpPerCapita(annualRealGdp: number, population: number): number {
  if (!isAnnualRealGdp(annualRealGdp) || !isPopulation(population)) throw new RangeError('PIB ou população fora do domínio.')
  return annualRealGdp / population * nationalUnits.currencyUnitsPerMoneyUnit
}

export function combineQualityOfLife(components: QualityComponents, rules: QualityWeights = evolutionConfig.quality): number {
  const { health, education, equality, employment, purchasingPower, foodCoverage } = components
  return c100(rules.health * health + rules.education * education + rules.employment * employment
    + rules.purchasingPower * purchasingPower + rules.food * 100 * foodCoverage + rules.equality * equality)
}

export function getQualityOfLife(
  country: Pick<CountryNationalState, 'economy' | 'social' | 'demography'>,
  foodCoverage: number,
  rules: QualityWeights = evolutionConfig.quality,
): number {
  const { unemployment, annualInflation, annualRealGdp } = country.economy
  const perCapita = gdpPerCapita(annualRealGdp, country.demography.population)
  const employment = c100(100 - rules.employmentPenalty * unemployment)
  const prices = c100(rules.priceBase - rules.inflationPenalty * Math.max(0, annualInflation - rules.referenceInflation)
    - rules.deflationPenalty * Math.max(0, -annualInflation))
  const income = c100(rules.incomeBase + rules.incomeWeight * Math.log(Math.max(1, perCapita) / rules.referencePerCapita))
  return combineQualityOfLife({
    ...country.social, employment, foodCoverage,
    purchasingPower: rules.purchaseIncomeWeight * income + rules.purchasePricesWeight * prices,
  }, rules)
}
