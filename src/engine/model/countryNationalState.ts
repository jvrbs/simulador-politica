import { copyEconomicPolicy } from './economicPolicy.ts'
import type { EconomicPolicy } from './economicPolicy.ts'
import type { CountryId } from './world.ts'

export interface BudgetAllocation {
  economy: number
  social: number
  maintenance: number
}

export interface SocialAllocation {
  health: number
  education: number
  welfare: number
}

export interface CountryNationalState {
  economicPolicy: EconomicPolicy
  economy: {
    annualRealGdp: number
    annualGrowth: number
    annualInflation: number
    unemployment: number
  }
  publicFinances: {
    treasury: number
    debt: number
    taxRate: number
    authorizedBudgetRate: number
    policyRate: number
    budgetAllocation: BudgetAllocation
    socialAllocation: SocialAllocation
  }
  demography: {
    population: number
    annualGrowth: number
  }
  social: {
    health: number
    education: number
    equality: number
  }
  development: {
    infrastructure: number
    productiveTechnology: number
    civilTechnology: number
    militaryTechnology: number
  }
  publicPerception: {
    initialQualityOfLife: number
    approval: number
    stability: number
  }
}

export type AllCountryNationalStates = Partial<Record<CountryId, CountryNationalState>>

export function copyCountryNationalState(country: CountryNationalState): CountryNationalState {
  return {
    economy: { ...country.economy },
    economicPolicy: copyEconomicPolicy(country.economicPolicy),
    publicFinances: {
      ...country.publicFinances,
      budgetAllocation: { ...country.publicFinances.budgetAllocation },
      socialAllocation: { ...country.publicFinances.socialAllocation },
    },
    demography: { ...country.demography },
    social: { ...country.social },
    development: { ...country.development },
    publicPerception: { ...country.publicPerception },
  }
}
