import type { Stance } from './economicPolicy.ts'
import type { CountryResourceProjection } from '../systems/resources.ts'
import type { BudgetAllocation, SocialAllocation } from './countryNationalState.ts'
import type { CountryId } from './world.ts'

export interface FiscalOpening {
  annualRealGdp: number
  treasury: number
  debt: number
  taxRate: number
  authorizedBudgetRate: number
  budgetAllocation: BudgetAllocation
  socialAllocation: SocialAllocation
}

export interface FiscalLedger {
  opening: FiscalOpening
  revenue: number
  authorizedOperating: number
  interestDue: number
  interestPaid: number
  operatingPaid: number
  debtIssued: number
  principalRepaid: number
  spending: { budget: BudgetAllocation; social: SocialAllocation }
}

export interface EvolutionOpening {
  annualGrowth: number
  annualInflation: number
  unemployment: number
  policyRate: number
  stanceTarget: Stance
  stanceEffective: number
  annualPopulationGrowth: number
  health: number
  education: number
  equality: number
  civilTechnology: number
  approval: number
  stability: number
  qualityOfLife: number
}

export interface CountryMonthlyClosing {
  resourceOpening: {
    population: number
    infrastructure: number
    productiveTechnology: number
  }
  resources: CountryResourceProjection
  fiscal: FiscalLedger
  evolution: { opening: EvolutionOpening; qualityOfLife: number }
}

export interface EconomicMonth {
  year: number
  month: number
}

export interface MonthlyClosing extends EconomicMonth {
  countries: Partial<Record<CountryId, CountryMonthlyClosing>>
}

export function copyMonthlyClosing({ year, month, countries }: MonthlyClosing): MonthlyClosing {
  return {
    year, month,
    countries: Object.fromEntries(Object.entries(countries).map(([id, record]) => [id, record && {
      resourceOpening: { ...record.resourceOpening },
      resources: { ...record.resources, food: { ...record.resources.food } },
      evolution: { qualityOfLife: record.evolution.qualityOfLife, opening: { ...record.evolution.opening } },
      fiscal: {
        ...record.fiscal,
        opening: {
          ...record.fiscal.opening,
          budgetAllocation: { ...record.fiscal.opening.budgetAllocation },
          socialAllocation: { ...record.fiscal.opening.socialAllocation },
        },
        spending: { budget: { ...record.fiscal.spending.budget }, social: { ...record.fiscal.spending.social } },
      },
    }])),
  }
}
