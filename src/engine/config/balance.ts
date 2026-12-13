import type { BudgetAllocation, SocialAllocation } from '../model/countryNationalState.ts'
import { findInvalidRecordPath, isPlainRecord } from '../model/jsonData.ts'
import { copyEvolutionConfig, evolutionConfig, invalidEvolutionConfigPath } from './evolution.ts'
import type { EvolutionConfig } from './evolution.ts'
import { fiscalConfig, invalidFiscalConfigPath, referenceBudgetAllocation, referenceSocialAllocation } from './fiscal.ts'
import type { FiscalConfig } from './fiscal.ts'
import { isFiniteInRange } from './nationalUnits.ts'

export const balanceVersion = 5
export const nationalInitializationVersion = 2
const previousNationalInitializationVersion = 1

export const { serviceFundingReferenceBudgetRate } = fiscalConfig

interface Range {
  readonly min: number
  readonly max: number
}

export interface BalanceConfig {
  readonly balanceVersion: typeof balanceVersion
  readonly initializationVersion: typeof previousNationalInitializationVersion | typeof nationalInitializationVersion
  readonly fiscal: FiscalConfig
  readonly evolution: EvolutionConfig
  readonly economy: {
    readonly perCapitaBase: number
    readonly perCapitaPerDevelopmentPoint: number
    readonly perCapitaVariation: number
    readonly annualGrowth: number
    readonly annualInflation: Range
    readonly unemployment: Range
    readonly debtShare: Range
    readonly treasuryShare: Range
    readonly taxRate: number
    readonly authorizedBudgetRate: number
    readonly policyRate: number
    readonly budgetAllocation: Readonly<BudgetAllocation>
    readonly socialAllocation: Readonly<SocialAllocation>
  }
  readonly population: {
    readonly millionsPerLandTile: Range
    readonly annualGrowth: number
  }
  readonly resources: {
    readonly minimumFoodCoverage: number
  }
  readonly development: {
    readonly level: Range
    readonly infrastructureVariation: number
    readonly technologyVariation: number
  }
  readonly social: {
    readonly serviceVariation: number
    readonly equality: Range
    readonly approval: Range
    readonly stability: Range
  }
}

function range(min: number, max: number): Range {
  return Object.freeze({ min, max })
}

// Domínios do estado. Os intervalos de sorteio iniciais são mais estreitos.
export const nationalDomains = Object.freeze({
  index: range(0, 100),
  annualGrowth: range(-8, 8),
  annualInflation: range(-2, 30),
  unemployment: range(2, 30),
  populationGrowth: range(-2, 2.5),
  fraction: range(0, 1),
  taxRate: range(0.05, 0.50),
  authorizedBudgetRate: range(0.08, 0.40),
  policyRate: range(0, 20),
})

export const initialBalanceConfig: BalanceConfig = Object.freeze({
  balanceVersion,
  initializationVersion: nationalInitializationVersion,
  fiscal: fiscalConfig,
  evolution: evolutionConfig,
  economy: Object.freeze({
    perCapitaBase: 5_000,
    perCapitaPerDevelopmentPoint: 250,
    perCapitaVariation: 1_500,
    annualGrowth: 2,
    annualInflation: range(3, 7),
    unemployment: range(5, 12),
    debtShare: range(0.20, 0.65),
    treasuryShare: range(0.03, 0.06),
    taxRate: 0.25,
    authorizedBudgetRate: 0.22,
    policyRate: 5,
    budgetAllocation: referenceBudgetAllocation,
    socialAllocation: referenceSocialAllocation,
  }),
  population: Object.freeze({ millionsPerLandTile: range(0.25, 0.50), annualGrowth: 0.7 }),
  resources: Object.freeze({ minimumFoodCoverage: 0.85 }),
  development: Object.freeze({ level: range(30, 70), infrastructureVariation: 10, technologyVariation: 15 }),
  social: Object.freeze({ serviceVariation: 8, equality: range(40, 65), approval: range(45, 65), stability: range(55, 80) }),
})

// Os perfis iniciais compartilham a mesma interpretação dos recursos.
export const nationalIndicatorRules = Object.freeze({
  productivity: Object.freeze({ base: 0.70, infrastructure: 0.004, technology: 0.006, min: 0.70, max: 1.70 }),
  foodPerMillionPeople: 10,
})

export const nationalInitializationLimits = Object.freeze({ minPopulation: 1_000_000, minFieldTiles: 2 })

export function copyBalanceConfig(config: BalanceConfig): BalanceConfig {
  const { economy, population, resources, development, social } = config
  return {
    ...config,
    fiscal: { ...config.fiscal },
    evolution: copyEvolutionConfig(config.evolution),
    economy: {
      ...economy,
      annualInflation: { ...economy.annualInflation },
      unemployment: { ...economy.unemployment },
      debtShare: { ...economy.debtShare },
      treasuryShare: { ...economy.treasuryShare },
      budgetAllocation: { ...economy.budgetAllocation },
      socialAllocation: { ...economy.socialAllocation },
    },
    population: { ...population, millionsPerLandTile: { ...population.millionsPerLandTile } },
    resources: { ...resources },
    development: { ...development, level: { ...development.level } },
    social: { ...social, equality: { ...social.equality }, approval: { ...social.approval }, stability: { ...social.stability } },
  }
}

export function invalidAllocationPath(input: unknown, defaults: BudgetAllocation | SocialAllocation, path: string): string | null {
  const fields = Object.keys(defaults)
  const invalid = findInvalidRecordPath(input, fields, path)
  if (invalid !== null || !isPlainRecord(input)) return invalid ?? path

  let sum = 0
  for (const field of fields) {
    const share = input[field]
    if (!isFiniteInRange(share, 0, 1)) return `${path}.${field}`
    sum += share
  }
  return Math.abs(sum - 1) <= 1e-12 ? null : path
}

function invalidRangePath(input: unknown, allowed: Range, path: string, integer = false): string | null {
  const invalid = findInvalidRecordPath(input, ['min', 'max'], path)
  if (invalid !== null || !isPlainRecord(input)) return invalid ?? path
  const { min, max } = input
  if (!isFiniteInRange(min, allowed.min, allowed.max) || (integer && !Number.isSafeInteger(min))) return `${path}.min`
  if (!isFiniteInRange(max, min, allowed.max) || (integer && !Number.isSafeInteger(max))) return `${path}.max`
  return null
}

const { economy: initialEconomy } = initialBalanceConfig

const domains = nationalDomains
const scalarDomains = {
  economy: {
    perCapitaBase: { min: 1_000, max: 100_000 },
    perCapitaPerDevelopmentPoint: { min: 0, max: 500 },
    perCapitaVariation: { min: 0, max: 10_000 },
    annualGrowth: domains.annualGrowth,
    taxRate: domains.taxRate,
    authorizedBudgetRate: domains.authorizedBudgetRate,
    policyRate: domains.policyRate,
  },
  population: { annualGrowth: domains.populationGrowth },
  resources: { minimumFoodCoverage: { min: 0.85, max: 1 } },
  development: { infrastructureVariation: domains.index, technologyVariation: domains.index },
  social: { serviceVariation: domains.index },
}
const rangeDomains = {
  economy: { annualInflation: domains.annualInflation, unemployment: domains.unemployment, debtShare: domains.fraction, treasuryShare: domains.fraction },
  population: { millionsPerLandTile: { min: 0.01, max: 1 } },
  resources: {},
  development: { level: domains.index },
  social: { equality: domains.index, approval: domains.index, stability: domains.index },
}

// Formato estrito e domínios das opções iniciais, compartilhados entre criação e restauração.
function invalidBalanceFieldsPath(input: unknown, path: string): string | null {
  const invalid = findInvalidRecordPath(input, Object.keys(initialBalanceConfig), path)
  if (invalid !== null || !isPlainRecord(input)) return invalid ?? path
  if (input.balanceVersion !== balanceVersion) return `${path}.balanceVersion`
  if (input.initializationVersion !== nationalInitializationVersion
    && input.initializationVersion !== previousNationalInitializationVersion) return `${path}.initializationVersion`

  const rulesPath = invalidFiscalConfigPath(input.fiscal, `${path}.fiscal`)
    ?? invalidEvolutionConfigPath(input.evolution, `${path}.evolution`)
  if (rulesPath !== null) return rulesPath

  for (const group of ['economy', 'population', 'resources', 'development', 'social'] as const) {
    const value = input[group]
    const groupPath = `${path}.${group}`
    const shape = findInvalidRecordPath(value, Object.keys(initialBalanceConfig[group]), groupPath)
    if (shape !== null || !isPlainRecord(value)) return shape ?? groupPath
    for (const [field, limits] of Object.entries(scalarDomains[group])) {
      if (!isFiniteInRange(value[field], limits.min, limits.max)) return `${groupPath}.${field}`
    }
    for (const [field, limits] of Object.entries(rangeDomains[group])) {
      const rangePath = invalidRangePath(value[field], limits, `${groupPath}.${field}`, group === 'development')
      if (rangePath !== null) return rangePath
    }
    if (group === 'economy') {
      const allocationPath = invalidAllocationPath(value.budgetAllocation, initialEconomy.budgetAllocation, `${groupPath}.budgetAllocation`)
        ?? invalidAllocationPath(value.socialAllocation, initialEconomy.socialAllocation, `${groupPath}.socialAllocation`)
      if (allocationPath !== null) return allocationPath
    }
  }

  return null
}

export function readBalanceConfig(input: unknown, path: string):
  | { ok: true; config: BalanceConfig }
  | { ok: false; path: string } {
  const invalid = invalidBalanceFieldsPath(input, path)
  if (invalid !== null) return { ok: false, path: invalid }

  const config = input as BalanceConfig
  const { economy, development } = config
  if (economy.perCapitaBase + economy.perCapitaPerDevelopmentPoint * development.level.min - economy.perCapitaVariation < 1) {
    return { ok: false, path: `${path}.economy.perCapitaVariation` }
  }
  return { ok: true, config }
}
