export const utilityAiRules = Object.freeze({
  streamVersion: 1,
  ideologyLimit: 100,
  budgetAndRateInterval: 3,
  priorityInterval: 6,
  taxStep: 0.02,
  budgetStep: 0.02,
  rateStep: 1,
  rateInflationIncrease: 5.5,
  rateInflationCutCeiling: 4.5,
  debtTrigger: 0.70,
  treasuryTrigger: 0.05,
  servicesTrigger: 55,
  pricesTrigger: 5,
  taxEmploymentTrigger: 8,
  stimulusEmploymentTrigger: 9,
  stimulusPricesLimit: 8,
  needs: Object.freeze({
    debtBase: 0.60, debtSpan: 0.70, deficitSpan: 0.10, foodBase: 0.98, foodSpan: 0.35,
    pricesBase: 4, pricesSpan: 10, jobsBase: 6, jobsSpan: 12, servicesSpan: 35,
  }),
  scoring: Object.freeze({
    urgency: 0.25, ideology: 0.25, pragmatismShift: 0.20, benefit: 0.25, objective: 0.15, cost: 0.10,
    keepBase: 0.60, keepSlope: 0.35, keepMin: 0.20, topShare: 0.65, topCount: 3, exponent: 3,
    inflationSensitiveBenefit: 0.30, fullBenefitInflation: 4,
    riskFloor: 0.15, riskWeight: 0.85,
  }),
})

export const candidateRules = Object.freeze({
  'tax.increase': Object.freeze({ benefit: 0.8, helps: 'fiscal', risks: 'jobs', economy: -1, welfare: 0 }),
  'tax.reduce': Object.freeze({ benefit: 0.7, helps: 'jobs', risks: 'fiscal', economy: 1, welfare: 0 }),
  'budget.reduce': Object.freeze({ benefit: 0.8, helps: 'fiscal', risks: 'services', economy: 1, welfare: -1 }),
  'budget.increase': Object.freeze({ benefit: 0.7, helps: 'services', risks: 'fiscal', economy: -1, welfare: 1 }),
  'rate.increase': Object.freeze({ benefit: 0.8, helps: 'prices', risks: 'jobs', economy: 0, welfare: 0 }),
  'rate.reduce': Object.freeze({ benefit: 0.7, helps: 'jobs', risks: 'prices', economy: 0, welfare: 0 }),
  'stance.expand': Object.freeze({ benefit: 0.7, helps: 'jobs', risks: 'prices', economy: -1, welfare: 0 }),
  'stance.tighten': Object.freeze({ benefit: 0.8, helps: 'prices', risks: 'jobs', economy: 1, welfare: 0 }),
})
