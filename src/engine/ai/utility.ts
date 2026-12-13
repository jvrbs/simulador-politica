import { candidateRules, utilityAiRules as rules } from '../config/utilityAi.ts'
import type { FiscalConfig } from '../config/fiscal.ts'
import { allocationBasis, economicActionRules, maintenanceBasisPoints } from '../config/economicActions.ts'
import { clamp, isFiniteInRange, nationalUnits } from '../config/nationalUnits.ts'
import type { CountryNationalState } from '../model/countryNationalState.ts'
import type { Stance } from '../model/economicPolicy.ts'
import type { Governor } from '../model/governor.ts'
import type { CountryMonthlyClosing } from '../model/monthlyClosing.ts'
import { prepareGovernorEconomicAction } from '../systems/economicActions.ts'
import type { EconomicActionCommand } from '../systems/economicActions.ts'
import { getAnnualDebtInterestRate } from '../systems/fiscal.ts'
import { c01 } from '../systems/monthlyMath.ts'
import { assessNeeds, choosePriority } from './governors.ts'
import type { NationalNeeds } from './governors.ts'

// Ajustes exclusivos do runner que chama o ciclo interno. A partida usa as regras versionadas.
export interface AiCandidateExperiment {
  readonly rateInflationIncrease?: number
  readonly rateInflationCutCeiling?: number
  readonly budgetDeficitReserveMonths?: number
}

type CandidateId = keyof typeof candidateRules | 'stance.neutral'

interface Candidate {
  id: CandidateId
  command: EconomicActionCommand
  magnitude: number
}

interface Factors {
  urgency: number
  benefit: number
  affinity: number
  objective: number
  cost: number
}

type Evaluated = Candidate & { factors: Factors; score: number }
const { scoring } = rules
const { monthsPerYear, percentPointsPerUnit } = nationalUnits

function newTax(current: number, delta: number): Extract<EconomicActionCommand, { actionId: 'tax.set' }> {
  const { min, max, stepsPerUnit } = economicActionRules['tax.set']
  // A grade é a mesma do catálogo, inclusive a partir de uma taxa inicial fracionária.
  const taxRate = clamp(Math.round((current + delta) * stepsPerUnit) / stepsPerUnit, min, max)
  return { type: 'economic-action', actionId: 'tax.set', payload: { taxRate } }
}

function newRate(current: number, delta: number): Extract<EconomicActionCommand, { actionId: 'rate.set' }> {
  const { min, max, stepsPerUnit } = economicActionRules['rate.set']
  const policyRate = clamp(Math.round((current + delta) * stepsPerUnit) / stepsPerUnit, min, max)
  return { type: 'economic-action', actionId: 'rate.set', payload: { policyRate } }
}

function canFundBudget(country: CountryNationalState, target: number, closing: CountryMonthlyClosing, rules: FiscalConfig, reserveMonths: number): boolean {
  const { annualRealGdp } = country.economy
  const { taxRate, debt, treasury } = country.publicFinances
  const { operatingPaid, authorizedOperating, interestPaid, interestDue } = closing.fiscal
  if (operatingPaid < authorizedOperating || interestPaid < interestDue) return false
  const interest = debt * getAnnualDebtInterestRate(annualRealGdp, debt, rules) / (monthsPerYear * percentPointsPerUnit)
  const recurringMargin = annualRealGdp / monthsPerYear * (taxRate - target) - interest
  return recurringMargin * reserveMonths + Math.max(0, treasury - rules.treasuryReserveTarget * annualRealGdp) >= 0
}

export function enumerateCandidates(
  country: CountryNationalState, closing: CountryMonthlyClosing, month: number, fiscal: FiscalConfig,
  experiment?: AiCandidateExperiment,
) {
  const { annualRealGdp, annualInflation, unemployment } = country.economy
  const { health, education } = country.social
  const { taxRate, authorizedBudgetRate, policyRate, treasury, debt, budgetAllocation } = country.publicFinances
  const { stanceTarget } = country.economicPolicy
  const { revenue, interestPaid, operatingPaid, authorizedOperating } = closing.fiscal
  const balance = revenue - interestPaid - operatingPaid
  const debtHigh = debt / annualRealGdp > rules.debtTrigger
  const candidates: Candidate[] = []
  const excluded: { id: CandidateId; reason: string }[] = []
  function tax(id: 'tax.increase' | 'tax.reduce', delta: number) {
    const command = newTax(taxRate, delta)
    const applied = Math.abs(command.payload.taxRate - taxRate)
    candidates.push({ id, command, magnitude: c01(applied / rules.taxStep) })
  }
  function rate(id: 'rate.increase' | 'rate.reduce', delta: number) {
    const command = newRate(policyRate, delta)
    const applied = Math.abs(command.payload.policyRate - policyRate)
    candidates.push({ id, command, magnitude: c01(applied / rules.rateStep) })
  }
  function budget(id: 'budget.increase' | 'budget.reduce', target: number) {
    const points = Math.round(budgetAllocation.economy * allocationBasis)
    const social = (allocationBasis - maintenanceBasisPoints - points) / allocationBasis
    if (points / allocationBasis !== budgetAllocation.economy || social !== budgetAllocation.social
      || maintenanceBasisPoints / allocationBasis !== budgetAllocation.maintenance) {
      excluded.push({ id, reason: 'budget-allocation-not-representable' })
      return
    }
    candidates.push({
      id, command: { type: 'economic-action', actionId: 'budget.set', payload: { authorizedBudgetRate: target, economyBasisPoints: points } },
      magnitude: c01(Math.abs(target - authorizedBudgetRate) / rules.budgetStep),
    })
  }
  function stance(id: 'stance.expand' | 'stance.tighten' | 'stance.neutral', target: Stance) {
    if (target === stanceTarget) return
    candidates.push({
      id, command: { type: 'economic-action', actionId: 'policy.stance', payload: { target } },
      magnitude: c01(Math.abs(target - country.economicPolicy.stanceEffective)),
    })
  }

  if (balance < 0 || debtHigh) tax('tax.increase', rules.taxStep)
  if ((balance > 0 || treasury / annualRealGdp > rules.treasuryTrigger) && unemployment > rules.taxEmploymentTrigger) {
    tax('tax.reduce', -rules.taxStep)
  }
  const highPrices = annualInflation > rules.pricesTrigger
  const weakJobs = unemployment > rules.stimulusEmploymentTrigger && annualInflation < rules.stimulusPricesLimit
  if (month % rules.budgetAndRateInterval === 0) {
    const { min, max } = economicActionRules['budget.set']
    const percent = Math.round(authorizedBudgetRate * percentPointsPerUnit)
    const step = Math.round(rules.budgetStep * percentPointsPerUnit)
    const onPercentGrid = percent / percentPointsPerUnit === authorizedBudgetRate
    const lower = onPercentGrid ? (percent - step) / percentPointsPerUnit : authorizedBudgetRate - rules.budgetStep
    const higher = onPercentGrid ? (percent + step) / percentPointsPerUnit : authorizedBudgetRate + rules.budgetStep
    if (debtHigh || operatingPaid < authorizedOperating) {
      budget('budget.reduce', Math.max(min, lower))
    }
    const next = Math.min(max, higher)
    if (Math.min(health, education) < rules.servicesTrigger) {
      if (canFundBudget(country, next, closing, fiscal, experiment?.budgetDeficitReserveMonths ?? 1)) budget('budget.increase', next)
      else excluded.push({ id: 'budget.increase', reason: 'funding-unavailable' })
    }
    if (annualInflation > (experiment?.rateInflationIncrease ?? rules.rateInflationIncrease)) rate('rate.increase', rules.rateStep)
    if (unemployment > rules.stimulusEmploymentTrigger
      && annualInflation < (experiment?.rateInflationCutCeiling ?? rules.rateInflationCutCeiling)) rate('rate.reduce', -rules.rateStep)
  }
  if (highPrices) stance('stance.tighten', -1)
  if (weakJobs) stance('stance.expand', 1)
  if ((stanceTarget === 1 && highPrices) || (stanceTarget === -1 && weakJobs)) stance('stance.neutral', 0)
  return { candidates, excluded }
}

export function utility(factors: Factors, pragmatism: number): number {
  if (!isFiniteInRange(pragmatism, 0, 1) || Object.values(factors).some((value) => !isFiniteInRange(value, 0, 1))) {
    throw new RangeError('Todos os fatores de utilidade devem estar entre 0 e 1.')
  }
  const shift = scoring.pragmatismShift * pragmatism
  const { urgency, benefit, affinity, objective, cost } = factors
  return c01((scoring.urgency + shift) * urgency + scoring.benefit * benefit + (scoring.ideology - shift) * affinity
    + scoring.objective * objective + scoring.cost * (1 - cost))
}

export function ideologicalAffinity(
  governor: Pick<Governor, 'economy' | 'welfare'>, vector: { economy: number; welfare: number },
): number {
  const axes = (['economy', 'welfare'] as const).filter((axis) => vector[axis] !== 0)
  if (axes.length === 0) return 0.5
  const alignment = axes.reduce((sum, axis) => sum + governor[axis] / rules.ideologyLimit * vector[axis], 0)
  return c01(0.5 + 0.5 * alignment / axes.length)
}

export function scoreAction(candidate: Candidate, governor: Governor, needs: NationalNeeds, country: CountryNationalState): Evaluated {
  const id = candidate.id === 'stance.neutral'
    ? country.economicPolicy.stanceTarget === 1 ? 'stance.tighten' : 'stance.expand'
    : candidate.id
  const action = candidateRules[id]
  const urgency = needs[action.helps]
  const inflationExposure = c01((country.economy.annualInflation - scoring.fullBenefitInflation)
    / (rules.stimulusPricesLimit - scoring.fullBenefitInflation))
  const baseBenefit = action.risks === 'prices'
    ? action.benefit - (action.benefit - scoring.inflationSensitiveBenefit) * inflationExposure
    : action.benefit
  const risk = id === 'stance.expand' ? Math.max(needs.prices, needs.fiscal, needs.food) : needs[action.risks]
  const factors: Factors = {
    urgency,
    benefit: baseBenefit * candidate.magnitude,
    affinity: ideologicalAffinity(governor, action),
    objective: governor.priority === action.helps ? 1 : governor.priority === action.risks ? 0 : 0.5,
    cost: candidate.magnitude * (scoring.riskFloor + scoring.riskWeight * risk),
  }
  return { ...candidate, factors, score: utility(factors, governor.pragmatism) }
}

interface Choice { id: string; score: number }

export function eligibleChoices<T extends Choice>(actions: readonly T[], maxUrgency: number) {
  const keep = { id: 'keep' as const, score: clamp(scoring.keepBase - scoring.keepSlope * maxUrgency, scoring.keepMin, scoring.keepBase) }
  const top = actions.reduce((best, item) => Math.max(best, item.score), keep.score)
  return [...actions, keep]
    .filter((item) => item.score >= keep.score && item.score >= scoring.topShare * top)
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, scoring.topCount)
}

export function chooseAction<T extends Choice>(eligible: readonly T[], random: { next(): number }): T {
  const first = eligible[0]
  if (!first) throw new Error('A IA precisa de uma opção elegível.')
  if (eligible.length === 1) return first
  const weights = eligible.map(({ score }) => score ** scoring.exponent)
  let threshold = random.next() * weights.reduce((sum, weight) => sum + weight, 0)
  for (const [index, choice] of eligible.entries()) {
    threshold -= weights[index]
    if (threshold < 0) return choice
  }
  return eligible.at(-1) ?? first
}

export function evaluateGovernor(
  governor: Governor, country: CountryNationalState, closing: CountryMonthlyClosing, month: number, fiscal: FiscalConfig,
  experiment?: AiCandidateExperiment,
) {
  const needs = assessNeeds(country, closing)
  const priority = month % rules.priorityInterval === 0 ? choosePriority(needs) : governor.priority
  const { candidates, excluded } = enumerateCandidates(country, closing, month, fiscal, experiment)
  const evaluated: Evaluated[] = []
  for (const candidate of candidates) {
    const result = prepareGovernorEconomicAction(country, governor.countryId, candidate.command, month)
    if (!result.ok) excluded.push({ id: candidate.id, reason: result.code })
    else evaluated.push(scoreAction(candidate, { ...governor, priority }, needs, country))
  }
  const { fiscal: fiscalNeed, prices, jobs, services } = needs
  return { needs, priority, evaluated, excluded, eligible: eligibleChoices(evaluated, Math.max(fiscalNeed, prices, jobs, services)) }
}
