import { initialBalanceConfig, invalidAllocationPath, nationalDomains } from '../config/balance.ts'
import { isAnnualRealGdp, isFiniteInRange, isPopulation } from '../config/nationalUnits.ts'
import { copyCountryNationalState } from '../model/countryNationalState.ts'
import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import { findInvalidRecordPath, isNonNegativeInteger, isPlainRecord } from '../model/jsonData.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId, WorldState } from '../model/world.ts'
import { invalidEconomicPolicyPath } from './economicPolicyValidation.ts'

const { index, annualGrowth, annualInflation, unemployment, populationGrowth, taxRate, authorizedBudgetRate, policyRate } = nationalDomains

const validators = {
  economy: {
    annualRealGdp: isAnnualRealGdp,
    annualGrowth,
    annualInflation,
    unemployment,
  },
  publicFinances: {
    treasury: isNonNegativeInteger,
    debt: isNonNegativeInteger,
    taxRate,
    authorizedBudgetRate,
    policyRate,
    budgetAllocation: initialBalanceConfig.economy.budgetAllocation,
    socialAllocation: initialBalanceConfig.economy.socialAllocation,
  },
  demography: { population: isPopulation, annualGrowth: populationGrowth },
  social: { health: index, education: index, equality: index },
  development: { infrastructure: index, productiveTechnology: index, civilTechnology: index, militaryTechnology: index },
  publicPerception: { initialQualityOfLife: index, approval: index, stability: index },
} satisfies { [Group in Exclude<keyof CountryNationalState, 'economicPolicy'>]: Record<keyof CountryNationalState[Group], unknown> }

function invalidCountryPath(input: unknown, hasAuthority: boolean, completed: number, path: string): string | null {
  const shape = findInvalidRecordPath(input, [...Object.keys(validators), 'economicPolicy'], path)
  if (shape !== null || !isPlainRecord(input)) return shape ?? path

  for (const [group, fields] of Object.entries(validators)) {
    const values = input[group]
    const groupPath = `${path}.${group}`
    const groupShape = findInvalidRecordPath(values, Object.keys(fields), groupPath)
    if (groupShape !== null || !isPlainRecord(values)) return groupShape ?? groupPath
    for (const [field, rule] of Object.entries(fields)) {
      const fieldPath = `${groupPath}.${field}`
      const fieldValue = values[field]
      if (typeof rule === 'function') {
        if (!rule(fieldValue)) return fieldPath
      } else if ('min' in rule) {
        if (!isFiniteInRange(fieldValue, rule.min, rule.max)) return fieldPath
      } else {
        const allocationPath = invalidAllocationPath(fieldValue, rule, fieldPath)
        if (allocationPath !== null) return allocationPath
      }
    }
  }
  return invalidEconomicPolicyPath(input.economicPolicy, hasAuthority, completed, `${path}.economicPolicy`)
}

export function readNationalStates(
  input: unknown, geography: WorldState['countries'], selected: CountryId | null, completed: number, path: string,
):
  | { ok: true; countries: AllCountryNationalStates }
  | { ok: false; path: string } {
  const ids = Object.keys(geography).filter(isCountryId)
  const shape = findInvalidRecordPath(input, ids, path)
  if (shape !== null || !isPlainRecord(input)) return { ok: false, path: shape ?? path }

  const countries: AllCountryNationalStates = {}
  for (const id of ids) {
    const country: unknown = input[id]
    const invalid = invalidCountryPath(country, id === selected, completed, `${path}.${id}`)
    if (invalid !== null) return { ok: false, path: invalid }
    countries[id] = copyCountryNationalState(country as CountryNationalState)
  }
  return { ok: true, countries }
}
