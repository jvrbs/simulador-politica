import { nationalDomains } from '../config/balance.ts'
import type { EvolutionConfig } from '../config/evolution.ts'
import { clamp, isAnnualRealGdp, isFiniteInRange, isPopulation } from '../config/nationalUnits.ts'
import { isStance } from '../model/economicPolicy.ts'
import type { CountryNationalState } from '../model/countryNationalState.ts'
import type { CountryMonthlyClosing, EvolutionOpening } from '../model/monthlyClosing.ts'
import { gdpPerCapita, getQualityOfLife } from '../selectors/qualityOfLife.ts'
import type { getFiscalClosingIndicators } from './fiscal.ts'
import { c01, c100, monthlyRate, safeRatio, step } from './monthlyMath.ts'

export type EvolvedConditions = Pick<CountryNationalState, 'economy' | 'demography' | 'social' | 'publicPerception'>

export const evolutionOpeningDomains = Object.freeze({
  annualGrowth: nationalDomains.annualGrowth,
  annualInflation: nationalDomains.annualInflation,
  unemployment: nationalDomains.unemployment,
  policyRate: nationalDomains.policyRate,
  stanceEffective: Object.freeze({ min: -1, max: 1 }),
  annualPopulationGrowth: nationalDomains.populationGrowth,
  health: nationalDomains.index,
  education: nationalDomains.index,
  equality: nationalDomains.index,
  civilTechnology: nationalDomains.index,
  approval: nationalDomains.index,
  stability: nationalDomains.index,
  qualityOfLife: nationalDomains.index,
} satisfies Record<Exclude<keyof EvolutionOpening, 'stanceTarget'>, { readonly min: number; readonly max: number }>)

const openingFields = Object.keys(evolutionOpeningDomains) as (keyof typeof evolutionOpeningDomains)[]

type PeriodInputs = Pick<CountryMonthlyClosing, 'fiscal' | 'resources' | 'resourceOpening'>
type FundingInputs = Pick<ReturnType<typeof getFiscalClosingIndicators>, 'authorizedFunding' | 'serviceFunding' | 'interestUnpaid'>

export function getEvolutionOpening(country: CountryNationalState, previousQuality: number): EvolutionOpening {
  const { annualGrowth, annualInflation, unemployment } = country.economy
  const { health, education, equality } = country.social
  return {
    annualGrowth, annualInflation, unemployment, health, education, equality,
    policyRate: country.publicFinances.policyRate, annualPopulationGrowth: country.demography.annualGrowth,
    stanceTarget: country.economicPolicy.stanceTarget, stanceEffective: country.economicPolicy.stanceEffective,
    civilTechnology: country.development.civilTechnology,
    approval: country.publicPerception.approval, stability: country.publicPerception.stability, qualityOfLife: previousQuality,
  }
}

function improve(index: number, funding: number, gain: number, decay: number, efficiency: number): number {
  // O financiamento já chega limitado pelas regras fiscais. O espaço para melhorar diminui com o índice.
  return c100(index + gain * funding * efficiency * (1 - index / 100) - decay * index / 100)
}

export function updateStance(opening: Pick<EvolutionOpening, 'stanceTarget' | 'stanceEffective'>, rules: EvolutionConfig['stance']): number {
  const { stanceTarget, stanceEffective } = opening
  if (!isStance(stanceTarget) || !isFiniteInRange(stanceEffective, -1, 1)) throw new RangeError('Orientação econômica inválida.')
  return step(stanceEffective, stanceTarget, rules.alpha, rules.maxDelta)
}

function evolveEconomy(
  opening: EvolutionOpening, period: PeriodInputs, funding: FundingInputs, stimulus: number, rules: EvolutionConfig,
): CountryNationalState['economy'] {
  const { annualRealGdp, debt, taxRate } = period.fiscal.opening
  const { infrastructure, productiveTechnology, population } = period.resourceOpening
  const { education, policyRate } = opening
  const { growth, inflation, employment } = rules
  const shortage = 1 - period.resources.food.coverage
  const debtStress = c01((debt / annualRealGdp - growth.stressDebtBase) / growth.stressDebtSpan)
  const missingFunds = 1 - funding.authorizedFunding
  const fiscalStress = Math.max(debtStress, missingFunds, safeRatio(funding.interestUnpaid, period.fiscal.interestDue))
  const potential = growth.potentialBase + growth.potentialEducation * education
    + growth.potentialInfrastructure * infrastructure + growth.potentialTechnology * productiveTechnology
  const relativeIncome = Math.log(potential / Math.max(gdpPerCapita(annualRealGdp, population), 1))
  const convergence = clamp(relativeIncome, growth.convergenceMin, growth.convergenceMax)
  const growthTarget = clamp(growth.base + growth.convergenceWeight * convergence
    + growth.educationWeight * (education - growth.developmentReference)
    + growth.infrastructureWeight * (infrastructure - growth.developmentReference)
    + growth.technologyWeight * (productiveTechnology - growth.developmentReference)
    - growth.policyRatePenalty * (policyRate - growth.policyRateReference)
    - growth.taxPenalty * (taxRate - growth.taxReference) - growth.shortagePenalty * shortage
    + rules.stance.growthWeight * stimulus - growth.fiscalPenalty * fiscalStress, nationalDomains.annualGrowth.min, nationalDomains.annualGrowth.max)
  const annualGrowth = step(opening.annualGrowth, growthTarget, growth.alpha, growth.maxDelta)
  const nextGdp = Math.round(annualRealGdp * (1 + monthlyRate(annualGrowth)))
  if (!isAnnualRealGdp(nextGdp)) throw new RangeError(`PIB real anual fora do domínio após o fechamento: ${nextGdp} kLM.`)

  const inflationTarget = clamp(inflation.base + inflation.growthWeight * annualGrowth
    - inflation.policyRatePenalty * (policyRate - growth.policyRateReference) + inflation.shortageWeight * shortage
    + rules.stance.inflationWeight * stimulus + inflation.fiscalWeight * missingFunds, nationalDomains.annualInflation.min, nationalDomains.annualInflation.max)
  const unemploymentTarget = clamp(employment.unemploymentBase - employment.growthWeight * (annualGrowth - growth.base)
    - employment.educationWeight * (education - growth.developmentReference) + employment.shortageWeight * shortage,
  nationalDomains.unemployment.min, nationalDomains.unemployment.max)

  return {
    annualRealGdp: nextGdp, annualGrowth,
    annualInflation: step(opening.annualInflation, inflationTarget, inflation.alpha, inflation.maxDelta),
    unemployment: step(opening.unemployment, unemploymentTarget, employment.alpha, employment.maxDelta),
  }
}

export function evolveNationalConditions(
  opening: EvolutionOpening, period: PeriodInputs, funding: FundingInputs, initialQualityOfLife: number, rules: EvolutionConfig,
): { closing: EvolvedConditions; qualityOfLife: number; stanceEffective: number } {
  for (const field of openingFields) {
    const { min, max } = evolutionOpeningDomains[field]
    if (!isFiniteInRange(opening[field], min, max)) throw new RangeError(`Abertura econômica fora do domínio em ${field}.`)
  }
  const { infrastructure, productiveTechnology } = period.resourceOpening
  if (!isFiniteInRange(infrastructure, 0, 100) || !isFiniteInRange(productiveTechnology, 0, 100)) {
    throw new RangeError('Infraestrutura ou tecnologia produtiva fora do domínio.')
  }
  const foodCoverage = period.resources.food.coverage
  if (!isFiniteInRange(foodCoverage, 0, 1) || !isFiniteInRange(initialQualityOfLife, 0, 100)) {
    throw new RangeError('Cobertura ou qualidade de vida inicial fora do domínio.')
  }
  const stanceEffective = updateStance(opening, rules.stance)
  const stimulus = stanceEffective * Math.min(rules.stance.maxFunding, funding.serviceFunding.economy)
  const economy = evolveEconomy(opening, period, funding, stimulus, rules)
  const { services, population: populationRules, perception } = rules
  const civilFactor = services.civilBase + services.civilTechnologyWeight * opening.civilTechnology
  const { health, education, welfare } = funding.serviceFunding
  const equalityTarget = c100(services.equalityBase + services.welfareWeight * (welfare - 1)
    + services.taxWeight * (period.fiscal.opening.taxRate - rules.growth.taxReference)
    - services.unemploymentPenalty * (opening.unemployment - rules.employment.unemploymentBase))
  const social = {
    health: improve(opening.health, health, services.healthGain, services.healthDecay, civilFactor),
    education: improve(opening.education, education, services.educationGain, services.educationDecay, civilFactor),
    equality: step(opening.equality, equalityTarget, services.equalityAlpha, services.equalityMaxDelta),
  }

  // Na demografia, a saúde de abertura combina com a cobertura realizada neste mês.
  const shortage = 1 - foodCoverage
  const targetPopulationRate = clamp(populationRules.base + populationRules.healthWeight * (opening.health - populationRules.healthReference)
    - populationRules.shortagePenalty * shortage, nationalDomains.populationGrowth.min, nationalDomains.populationGrowth.max)
  const annualGrowth = step(opening.annualPopulationGrowth, targetPopulationRate, populationRules.alpha, populationRules.maxDelta)
  const population = Math.round(period.resourceOpening.population * (1 + monthlyRate(annualGrowth)))
  if (!isPopulation(population)) throw new RangeError(`População fora do domínio após o fechamento: ${population} pessoas.`)
  const demography = { population, annualGrowth }

  const qualityOfLife = getQualityOfLife({ economy, social, demography }, foodCoverage, rules.quality)
  const missingFunds = 1 - funding.authorizedFunding
  const approvalTarget = c100(perception.approvalBase + perception.qualityWeight * (qualityOfLife - perception.approvalBase)
    + perception.sinceStartWeight * (qualityOfLife - initialQualityOfLife)
    + perception.recentQualityWeight * (qualityOfLife - opening.qualityOfLife) - perception.fundingPenalty * missingFunds)
  const approval = step(opening.approval, approvalTarget, perception.approvalAlpha, perception.approvalMaxDelta)
  const stabilityTarget = c100(perception.stabilityQualityWeight * qualityOfLife + perception.stabilityApprovalWeight * approval
    + perception.stabilitySupportWeight * perception.institutionalSupport - perception.stabilityFundingPenalty * missingFunds
    - perception.stabilityShortagePenalty * shortage)
  const stability = step(opening.stability, stabilityTarget, perception.stabilityAlpha, perception.stabilityMaxDelta)
  return { closing: { economy, demography, social, publicPerception: { initialQualityOfLife, approval, stability } }, qualityOfLife, stanceEffective }
}
