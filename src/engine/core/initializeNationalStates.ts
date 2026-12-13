import { initialEconomicPolicy } from '../model/economicPolicy.ts'
import { nationalDomains, nationalIndicatorRules, nationalInitializationLimits } from '../config/balance.ts'
import type { BalanceConfig } from '../config/balance.ts'
import { annualGdpFromPerCapita, clamp, nationalUnits } from '../config/nationalUnits.ts'
import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { getQualityOfLife } from '../selectors/qualityOfLife.ts'
import { calculateFoodFlow, getAdjustedPotential, getFoodDemand, getProductivity, toResourceMilli } from '../systems/resources.ts'
import type { AllCountryTerritorialStats, CountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'

// A quantização mudou o limite populacional. Os sorteios mantêm o namespace da P2-01.
const nationalInitializationRandomVersion = 1

function constrainPopulationByFood(people: number, productionUnits: number, minimumCoverage: number): number {
  const production = toResourceMilli(productionUnits)
  const meetsCoverage = (population: number) => calculateFoodFlow(production, getFoodDemand(population)).coverage >= minimumCoverage
  if (meetsCoverage(people)) return people

  // A demanda em milésimos tem degraus. Busca a maior população que ainda atende à cobertura.
  let valid = 0
  let invalid = people
  while (invalid - valid > 1) {
    const middle = valid + Math.floor((invalid - valid) / 2)
    if (meetsCoverage(middle)) valid = middle
    else invalid = middle
  }
  return valid
}

type CountryInitialization =
  | { ok: true; country: CountryNationalState }
  | { ok: false; reason: 'insufficient-fields' | 'population-out-of-range'; countryId: CountryId; message: string }

function initializeCountry(
  seed: string, countryId: CountryId, territory: CountryTerritorialStats, config: BalanceConfig,
): CountryInitialization {
  if (territory.terrainCounts.field < nationalInitializationLimits.minFieldTiles) {
    return { ok: false, reason: 'insufficient-fields', countryId, message: `O país ${countryId} precisa de pelo menos dois campos.` }
  }

  const random = createRandom(JSON.stringify(['national-initialization', nationalInitializationRandomVersion, seed, countryId]))
  const uniform = (min: number, max: number) => min + (max - min) * random.next()
  const { economy, population, resources, development, social } = config
  const level = random.nextInt(development.level.min, development.level.max)
  const index = (variation: number) => clamp(level + uniform(-variation, variation), nationalDomains.index.min, nationalDomains.index.max)
  const developmentState = {
    infrastructure: index(development.infrastructureVariation),
    productiveTechnology: index(development.technologyVariation),
    civilTechnology: index(development.technologyVariation),
    militaryTechnology: index(development.technologyVariation),
  }
  const socialState = {
    health: index(social.serviceVariation),
    education: index(social.serviceVariation),
    equality: uniform(social.equality.min, social.equality.max),
  }

  const productionUnits = getAdjustedPotential(territory.foodPotential, getProductivity(developmentState))
  const density = uniform(population.millionsPerLandTile.min, population.millionsPerLandTile.max)
  const targetPeople = Math.round(territory.area * density * nationalUnits.peoplePerMillion)
  const foodPerPerson = nationalIndicatorRules.foodPerMillionPeople / nationalUnits.peoplePerMillion
  const foodLimit = Math.floor(productionUnits / foodPerPerson / resources.minimumFoodCoverage)
  const candidate = Math.min(targetPeople, foodLimit)
  // Preserva o teto de capacidade contínua e reconfere o piso com o fluxo quantizado.
  const people = candidate >= nationalInitializationLimits.minPopulation && candidate <= nationalUnits.maxPopulation
    ? constrainPopulationByFood(candidate, productionUnits, resources.minimumFoodCoverage)
    : candidate
  if (people < nationalInitializationLimits.minPopulation || people > nationalUnits.maxPopulation) {
    return {
      ok: false, reason: 'population-out-of-range', countryId,
      message: `A população inicial de ${countryId} (${people}) está fora dos limites de inicialização.`,
    }
  }

  const perCapita = economy.perCapitaBase + economy.perCapitaPerDevelopmentPoint * level
    + uniform(-economy.perCapitaVariation, economy.perCapitaVariation)
  const annualRealGdp = annualGdpFromPerCapita(people, perCapita)
  const annualInflation = uniform(economy.annualInflation.min, economy.annualInflation.max)
  const unemployment = uniform(economy.unemployment.min, economy.unemployment.max)
  const debt = Math.round(annualRealGdp * uniform(economy.debtShare.min, economy.debtShare.max))
  const treasury = Math.round(annualRealGdp * uniform(economy.treasuryShare.min, economy.treasuryShare.max))
  const economyState = { annualRealGdp, annualGrowth: economy.annualGrowth, annualInflation, unemployment }
  const demography = { population: people, annualGrowth: population.annualGrowth }
  const coverage = calculateFoodFlow(toResourceMilli(productionUnits), getFoodDemand(people)).coverage
  const initialQualityOfLife = getQualityOfLife({ economy: economyState, demography, social: socialState }, coverage, config.evolution.quality)
  return {
    ok: true,
    country: {
      economy: economyState,
      economicPolicy: initialEconomicPolicy(),
      publicFinances: {
        treasury, debt, taxRate: economy.taxRate, authorizedBudgetRate: economy.authorizedBudgetRate, policyRate: economy.policyRate,
        budgetAllocation: { ...economy.budgetAllocation }, socialAllocation: { ...economy.socialAllocation },
      },
      demography,
      social: socialState,
      development: developmentState,
      publicPerception: {
        initialQualityOfLife,
        approval: uniform(social.approval.min, social.approval.max),
        stability: uniform(social.stability.min, social.stability.max),
      },
    },
  }
}

export function initializeNationalStates(seed: string, territorialStats: AllCountryTerritorialStats, config: BalanceConfig):
  | { ok: true; countries: AllCountryNationalStates }
  | Extract<CountryInitialization, { ok: false }> {
  const countries: AllCountryNationalStates = {}
  for (const [id, territory] of Object.entries(territorialStats).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    if (!isCountryId(id) || !territory) throw new Error('Estatísticas territoriais sem país válido.')
    const result = initializeCountry(seed, id, territory, config)
    if (!result.ok) return result
    countries[id] = result.country
  }
  return { ok: true, countries }
}
