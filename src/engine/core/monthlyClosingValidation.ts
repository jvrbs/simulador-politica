import type { BalanceConfig } from '../config/balance.ts'
import { calendarConfig } from '../config/calendar.ts'
import { isFiniteInRange, isPopulation } from '../config/nationalUnits.ts'
import type { AllCountryNationalStates } from '../model/countryNationalState.ts'
import { isStance } from '../model/economicPolicy.ts'
import { findInvalidRecordPath, getOwnDataField, isPlainRecord } from '../model/jsonData.ts'
import type { EvolutionOpening, FiscalOpening, MonthlyClosing } from '../model/monthlyClosing.ts'
import { isCountryId } from '../model/world.ts'
import { getQualityOfLife } from '../selectors/qualityOfLife.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { calculateFiscalClosing, getFiscalClosingBalances } from '../systems/fiscal.ts'
import { evolutionOpeningDomains, updateStance } from '../systems/nationalEvolution.ts'
import { projectCountryResources } from '../systems/resources.ts'
import { lastClosedMonth } from './calendar.ts'

const openingFields = [
  'annualRealGdp', 'treasury', 'debt', 'taxRate', 'authorizedBudgetRate', 'budgetAllocation', 'socialAllocation',
] as const
const resourceOpeningFields = ['population', 'infrastructure', 'productiveTechnology'] as const

// A comparação é com um registro fixo calculado a partir da abertura registrada, sem aplicar lançamentos.
function findDifferentValue(input: unknown, expected: unknown, path: string): string | null {
  if (!isPlainRecord(expected)) return Object.is(input, expected) ? null : path
  const shape = findInvalidRecordPath(input, Object.keys(expected), path)
  if (shape !== null || !isPlainRecord(input)) return shape ?? path
  for (const [key, value] of Object.entries(expected)) {
    const difference = findDifferentValue(input[key], value, `${path}.${key}`)
    if (difference !== null) return difference
  }
  return null
}

export function readMonthlyClosing(
  input: unknown, day: number, countries: AllCountryNationalStates, territory: AllCountryTerritorialStats,
  balance: Pick<BalanceConfig, 'fiscal' | 'evolution'>,
): { ok: true; closing: MonthlyClosing | null } | { ok: false; path: string } {
  const root = '$.lastMonthlyClosing'
  const period = lastClosedMonth(day)
  if (period === null) return input === null ? { ok: true, closing: null } : { ok: false, path: root }

  const shape = findInvalidRecordPath(input, ['year', 'month', 'countries'], root)
  if (shape !== null || !isPlainRecord(input)) return { ok: false, path: shape ?? root }
  if (input.year !== period.year) return { ok: false, path: `${root}.year` }
  if (input.month !== period.month) return { ok: false, path: `${root}.month` }

  const ids = Object.keys(countries).filter(isCountryId).sort()
  const records = input.countries
  const recordPath = findInvalidRecordPath(records, ids, `${root}.countries`)
  if (recordPath !== null || !isPlainRecord(records)) return { ok: false, path: recordPath ?? `${root}.countries` }
  const closing: MonthlyClosing = { ...period, countries: {} }

  for (const id of ids) {
    const path = `${root}.countries.${id}`
    const record = records[id]
    const country = countries[id]
    const stats = territory[id]
    const shape = findInvalidRecordPath(record, ['resourceOpening', 'resources', 'fiscal', 'evolution'], path)
    if (shape !== null || !isPlainRecord(record) || !country || !stats) return { ok: false, path: shape ?? path }
    const { resourceOpening, fiscal } = record
    const resourcePath = findInvalidRecordPath(resourceOpening, resourceOpeningFields, `${path}.resourceOpening`)
    if (resourcePath !== null || !isPlainRecord(resourceOpening)) return { ok: false, path: resourcePath ?? `${path}.resourceOpening` }
    const { population, infrastructure, productiveTechnology } = resourceOpening
    if (!isPopulation(population)) return { ok: false, path: `${path}.resourceOpening.population` }
    if (typeof infrastructure !== 'number' || typeof productiveTechnology !== 'number') return { ok: false, path: `${path}.resourceOpening` }
    if (!isPlainRecord(fiscal)) return { ok: false, path: `${path}.fiscal` }
    const opening = getOwnDataField(fiscal, 'opening')
    const fiscalPath = findInvalidRecordPath(opening, openingFields, `${path}.fiscal.opening`)
    if (fiscalPath !== null) return { ok: false, path: fiscalPath }

    let expectedFiscal
    let expectedResources
    try {
      expectedResources = projectCountryResources(stats, { infrastructure, productiveTechnology }, population)
    } catch (error) {
      if (error instanceof RangeError) return { ok: false, path: `${path}.resourceOpening` }
      throw error
    }
    try {
      expectedFiscal = calculateFiscalClosing(opening as FiscalOpening, balance.fiscal)
    } catch (error) {
      if (error instanceof RangeError) return { ok: false, path: `${path}.fiscal.opening` }
      throw error
    }
    const different = findDifferentValue(fiscal, expectedFiscal, `${path}.fiscal`)
      ?? findDifferentValue(record.resources, expectedResources, `${path}.resources`)
    if (different !== null) return { ok: false, path: different }
    const { treasury, debt } = getFiscalClosingBalances(expectedFiscal)
    if (treasury !== country.publicFinances.treasury || debt !== country.publicFinances.debt) {
      return { ok: false, path: `$.countryNationalStates.${id}.publicFinances` }
    }

    const evolutionPath = `${path}.evolution`
    const evolutionShape = findInvalidRecordPath(record.evolution, ['opening', 'qualityOfLife'], evolutionPath)
    if (evolutionShape !== null || !isPlainRecord(record.evolution)) return { ok: false, path: evolutionShape ?? evolutionPath }
    const { opening: conditionsOpening, qualityOfLife } = record.evolution
    const openingPath = `${evolutionPath}.opening`
    const openingShape = findInvalidRecordPath(conditionsOpening, [...Object.keys(evolutionOpeningDomains), 'stanceTarget'], openingPath)
    if (openingShape !== null || !isPlainRecord(conditionsOpening)) return { ok: false, path: openingShape ?? openingPath }
    for (const [field, domain] of Object.entries(evolutionOpeningDomains)) {
      if (!isFiniteInRange(conditionsOpening[field], domain.min, domain.max)) return { ok: false, path: `${openingPath}.${field}` }
    }
    const { stanceTarget, stanceEffective } = conditionsOpening
    if (!isStance(stanceTarget)) return { ok: false, path: `${openingPath}.stanceTarget` }
    if (typeof stanceEffective !== 'number'
      || updateStance({ stanceTarget, stanceEffective }, balance.evolution.stance) !== country.economicPolicy.stanceEffective) {
      return { ok: false, path: `${openingPath}.stanceEffective` }
    }
    const { origin } = calendarConfig
    if (period.year === origin.year && period.month === origin.month) {
      if (stanceEffective !== 0) return { ok: false, path: `${openingPath}.stanceEffective` }
      if (conditionsOpening.qualityOfLife !== country.publicPerception.initialQualityOfLife) {
        return { ok: false, path: `${openingPath}.qualityOfLife` }
      }
    }
    // Este indicador usa os valores finais e a cobertura realizada. Os lançamentos acima usam a abertura.
    const expectedQuality = getQualityOfLife(country, expectedResources.food.coverage, balance.evolution.quality)
    if (qualityOfLife !== expectedQuality) return { ok: false, path: `${evolutionPath}.qualityOfLife` }

    closing.countries[id] = {
      resourceOpening: { population, infrastructure, productiveTechnology },
      resources: expectedResources,
      fiscal: expectedFiscal,
      evolution: { opening: { ...(conditionsOpening as EvolutionOpening & Record<string, unknown>) }, qualityOfLife: expectedQuality },
    }
  }
  return { ok: true, closing }
}
