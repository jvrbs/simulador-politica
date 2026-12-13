import { nationalUnits } from '../config/nationalUnits.ts'
import type { CountryNationalState } from '../model/countryNationalState.ts'
import { getAnnualDebtInterestRate } from '../systems/fiscal.ts'

// Projeção em kLM/mês sem quantização contábil ou aplicação no estado.
export function projectInitialFiscalPosition(country: CountryNationalState) {
  const { annualRealGdp } = country.economy
  const { debt, treasury, taxRate, authorizedBudgetRate, budgetAllocation, socialAllocation } = country.publicFinances
  const { monthsPerYear, percentPointsPerUnit } = nationalUnits
  const monthlyGdp = annualRealGdp / monthsPerYear
  const monthlyRevenue = monthlyGdp * taxRate
  const monthlyOperatingBudget = monthlyGdp * authorizedBudgetRate
  const annualDebtRate = getAnnualDebtInterestRate(annualRealGdp, debt)
  const monthlyDebtInterest = debt / monthsPerYear * (annualDebtRate / percentPointsPerUnit)
  const monthlyBalance = monthlyRevenue - monthlyOperatingBudget - monthlyDebtInterest
  const monthlySocialBudget = monthlyOperatingBudget * budgetAllocation.social
  return {
    monthlyRevenue, monthlyOperatingBudget, annualDebtRate, monthlyDebtInterest, monthlyBalance,
    annualizedBalanceToGdp: monthlyBalance / monthlyGdp,
    treasuryMonths: monthlyBalance < 0 ? treasury / -monthlyBalance : null,
    monthlySocialBudget,
    monthlyHealthBudget: monthlySocialBudget * socialAllocation.health,
    monthlyEducationBudget: monthlySocialBudget * socialAllocation.education,
    monthlyWelfareBudget: monthlySocialBudget * socialAllocation.welfare,
  }
}
