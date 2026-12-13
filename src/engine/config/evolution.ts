import { findInvalidRecordPath, isPlainRecord } from '../model/jsonData.ts'

// Coeficientes experimentais do contrato de balanceamento. Taxas de estado são anualizadas.
export const evolutionConfig = Object.freeze({
  stance: Object.freeze({ alpha: 0.25, maxDelta: 0.30, maxFunding: 1, growthWeight: 1.44, inflationWeight: 1.7 }),
  growth: Object.freeze({
    potentialBase: 5_000, potentialEducation: 100, potentialInfrastructure: 120, potentialTechnology: 160,
    convergenceMin: -4, convergenceMax: 2, convergenceWeight: 3,
    base: 2, developmentReference: 50, educationWeight: 0.025, infrastructureWeight: 0.025, technologyWeight: 0.020,
    policyRateReference: 5, policyRatePenalty: 0.16, taxReference: 0.25, taxPenalty: 8,
    shortagePenalty: 6, fiscalPenalty: 2, stressDebtBase: 0.65, stressDebtSpan: 0.85,
    alpha: 0.25, maxDelta: 1.5,
  }),
  inflation: Object.freeze({
    base: 3, growthWeight: 0.45, policyRatePenalty: 0.45, shortageWeight: 18, fiscalWeight: 2,
    alpha: 0.25, maxDelta: 2,
  }),
  employment: Object.freeze({
    unemploymentBase: 8, growthWeight: 0.9, educationWeight: 0.035, shortageWeight: 5, alpha: 0.20, maxDelta: 1.2,
  }),
  services: Object.freeze({
    civilBase: 0.75, civilTechnologyWeight: 0.005, healthGain: 0.35, healthDecay: 0.30, educationGain: 0.30, educationDecay: 0.25,
    equalityBase: 45, welfareWeight: 20, taxWeight: 30, unemploymentPenalty: 0.8, equalityAlpha: 0.10, equalityMaxDelta: 1,
  }),
  population: Object.freeze({
    base: 0.7, healthReference: 50, healthWeight: 0.018, shortagePenalty: 1.8, alpha: 0.15, maxDelta: 0.30,
  }),
  perception: Object.freeze({
    approvalBase: 50, qualityWeight: 0.45, sinceStartWeight: 0.9, recentQualityWeight: 0.50, fundingPenalty: 8,
    approvalAlpha: 0.15, approvalMaxDelta: 2, institutionalSupport: 50,
    stabilityQualityWeight: 0.45, stabilityApprovalWeight: 0.25, stabilitySupportWeight: 0.30,
    stabilityFundingPenalty: 15, stabilityShortagePenalty: 10, stabilityAlpha: 0.20, stabilityMaxDelta: 3,
  }),
  quality: Object.freeze({
    health: 0.20, education: 0.20, employment: 0.20, purchasingPower: 0.15, food: 0.15, equality: 0.10,
    employmentPenalty: 2.5, priceBase: 75, referenceInflation: 3, inflationPenalty: 2.5, deflationPenalty: 2,
    incomeBase: 50, incomeWeight: 25, referencePerCapita: 15_000, purchaseIncomeWeight: 0.65, purchasePricesWeight: 0.35,
  }),
})

export type EvolutionConfig = typeof evolutionConfig

export function invalidEvolutionConfigPath(input: unknown, path: string): string | null {
  const groups = Object.keys(evolutionConfig) as (keyof EvolutionConfig)[]
  const shape = findInvalidRecordPath(input, groups, path)
  if (shape !== null || !isPlainRecord(input)) return shape ?? path
  for (const group of groups) {
    const actual = input[group]
    const expected = evolutionConfig[group]
    const keys = Object.keys(expected)
    const groupPath = `${path}.${group}`
    const shape = findInvalidRecordPath(actual, keys, groupPath)
    if (shape !== null || !isPlainRecord(actual)) return shape ?? groupPath
    for (const [key, coefficient] of Object.entries(expected)) {
      if (actual[key] !== coefficient) return `${groupPath}.${key}`
    }
  }
  return null
}

export function copyEvolutionConfig(config: EvolutionConfig): EvolutionConfig {
  return {
    stance: { ...config.stance }, growth: { ...config.growth }, inflation: { ...config.inflation }, employment: { ...config.employment },
    services: { ...config.services }, population: { ...config.population },
    perception: { ...config.perception }, quality: { ...config.quality },
  }
}
