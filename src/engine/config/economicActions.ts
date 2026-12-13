import { nationalDomains } from './balance.ts'
import { referenceBudgetAllocation } from './fiscal.ts'

export const economicActionRules = Object.freeze({
  'tax.set': Object.freeze({ ...nationalDomains.taxRate, stepsPerUnit: 100, maxChange: 0.05, cooldown: 3 }),
  'budget.set': Object.freeze({ ...nationalDomains.authorizedBudgetRate, maxChange: 0.04, cooldown: 3 }),
  'rate.set': Object.freeze({ ...nationalDomains.policyRate, stepsPerUnit: 2, maxChange: 2, cooldown: 3 }),
  'policy.stance': Object.freeze({ cooldown: 6 }),
})

export const allocationBasis = 10_000
export const maintenanceBasisPoints = referenceBudgetAllocation.maintenance * allocationBasis
