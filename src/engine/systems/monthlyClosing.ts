import type { AiCandidateExperiment } from '../ai/utility.ts'
import { runGovernorTurns } from '../ai/turns.ts'
import type { BalanceConfig } from '../config/balance.ts'
import type { FiscalConfig } from '../config/fiscal.ts'
import { economicMonthNumber, reachedMonthEnds } from '../core/calendar.ts'
import type { AllCountryNationalStates } from '../model/countryNationalState.ts'
import { appendDecision } from '../model/decisionJournal.ts'
import type { DecisionJournal } from '../model/decisionJournal.ts'
import type { Governors } from '../model/governor.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import type { CountryMonthlyClosing, EconomicMonth, MonthlyClosing } from '../model/monthlyClosing.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { calculateFiscalClosing, getFiscalClosingIndicators } from './fiscal.ts'
import { evolveNationalConditions, getEvolutionOpening } from './nationalEvolution.ts'
import type { EvolvedConditions } from './nationalEvolution.ts'
import { projectAllCountryResources } from './resources.ts'

interface MonthlyState {
  countryNationalStates: AllCountryNationalStates
  lastMonthlyClosing: MonthlyClosing | null
}

interface GovernedMonthlyState extends MonthlyState {
  governors: Governors
  decisionJournal: DecisionJournal
}

export function closeMonth(
  month: EconomicMonth, countries: AllCountryNationalStates, territory: AllCountryTerritorialStats,
  balance: Pick<BalanceConfig, 'fiscal' | 'evolution'>, previous: MonthlyClosing | null = null,
): MonthlyState & { lastMonthlyClosing: MonthlyClosing } {
  // S0 é a entrada de todos os países. Nenhuma cópia de saldo é publicada durante o cálculo.
  const projected = projectAllCountryResources(countries, territory)
  const results: MonthlyClosing['countries'] = {}
  const updated: AllCountryNationalStates = {}
  for (const [id, resources] of Object.entries(projected)) {
    if (!isCountryId(id)) throw new Error('Identificador de país inválido no fechamento.')
    const country = countries[id]
    if (!country || !resources) throw new Error(`Dados de abertura ausentes para ${id}.`)
    const { treasury, debt, taxRate, authorizedBudgetRate, budgetAllocation, socialAllocation } = country.publicFinances
    const { population } = country.demography
    const { infrastructure, productiveTechnology } = country.development
    const fiscal = calculateFiscalClosing({
      annualRealGdp: country.economy.annualRealGdp,
      treasury, debt, taxRate, authorizedBudgetRate, budgetAllocation, socialAllocation,
    }, balance.fiscal)
    const period = { resourceOpening: { population, infrastructure, productiveTechnology }, resources, fiscal }
    const funding = getFiscalClosingIndicators(fiscal, balance.fiscal)
    const { initialQualityOfLife } = country.publicPerception
    const previousQuality = previous?.countries[id]?.evolution.qualityOfLife ?? initialQualityOfLife
    const opening = getEvolutionOpening(country, previousQuality)
    const { closing, qualityOfLife, stanceEffective } = evolveNationalConditions(opening, period, funding, initialQualityOfLife, balance.evolution)
    results[id] = { ...period, evolution: { opening, qualityOfLife } }
    updated[id] = {
      ...country, ...closing,
      publicFinances: { ...country.publicFinances, ...funding.closingBalances },
      economicPolicy: stanceEffective === country.economicPolicy.stanceEffective
        ? country.economicPolicy
        : { ...country.economicPolicy, stanceEffective },
    }
  }

  return {
    countryNationalStates: updated,
    lastMonthlyClosing: { ...month, countries: results },
  }
}

// A abertura e a liquidação mensal são compartilhadas pelos mundos estáticos,
// pelas partidas comuns e pelo ensaio interno com o elenco completo.
export function closeMonthWithGovernors(
  month: EconomicMonth, opening: Omit<GovernedMonthlyState, 'decisionJournal'>, territory: AllCountryTerritorialStats,
  balance: Pick<BalanceConfig, 'fiscal' | 'evolution'>, experiment?: AiCandidateExperiment,
) {
  const { countryNationalStates, lastMonthlyClosing } = closeMonth(
    month, opening.countryNationalStates, territory, balance, opening.lastMonthlyClosing,
  )
  const result = runGovernorTurns(countryNationalStates, opening.governors, lastMonthlyClosing, economicMonthNumber(month), balance.fiscal, experiment)
  return { ...result, lastMonthlyClosing }
}

export function closeReachedMonths(
  fromDay: number, throughDay: number, opening: GovernedMonthlyState, territory: AllCountryTerritorialStats,
  balance: Pick<BalanceConfig, 'fiscal' | 'evolution'>,
): GovernedMonthlyState {
  let pending = opening
  for (const month of reachedMonthEnds(fromDay, throughDay)) {
    const { countryNationalStates, governors, lastMonthlyClosing, decisions, latest } = closeMonthWithGovernors(month, pending, territory, balance)
    let records = pending.decisionJournal.records
    if (decisions.length > 0) {
      records = { ...records }
      for (const decision of decisions) {
        const { countryId } = decision
        records[countryId] = appendDecision(records[countryId], decision)
      }
    }
    pending = { countryNationalStates, governors, lastMonthlyClosing, decisionJournal: { records, latest } }
  }
  return pending
}

type CountryMonthlyProjection = Omit<CountryMonthlyClosing, 'fiscal' | 'evolution'> & {
  fiscal: CountryMonthlyClosing['fiscal'] & ReturnType<typeof getFiscalClosingIndicators>
  evolution: CountryMonthlyClosing['evolution'] & { closing: EvolvedConditions }
}

export interface MonthlyClosingProjection extends EconomicMonth {
  countries: Partial<Record<CountryId, CountryMonthlyProjection>>
}

export function projectMonthlyClosing(
  { year, month, countries }: MonthlyClosing, closedCountries: AllCountryNationalStates, rules: FiscalConfig,
): MonthlyClosingProjection {
  const projection: MonthlyClosingProjection = { year, month, countries: {} }
  for (const [id, record] of Object.entries(countries)) {
    if (!isCountryId(id)) throw new Error('Identificador inválido no fechamento registrado.')
    const country = closedCountries[id]
    if (!country || !record) throw new Error(`Fechamento registrado sem estado nacional para ${id}.`)
    const { economy, demography, social, publicPerception } = country
    projection.countries[id] = {
      ...record,
      fiscal: { ...record.fiscal, ...getFiscalClosingIndicators(record.fiscal, rules) },
      evolution: { ...record.evolution, closing: { economy, demography, social, publicPerception } },
    }
  }
  return projection
}
