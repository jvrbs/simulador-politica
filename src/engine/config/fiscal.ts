import { findInvalidRecordPath, isPlainRecord } from '../model/jsonData.ts'

export const fiscalConfig = Object.freeze({
  debtInterestBase: 3,
  debtInterestWeight: 4,
  debtInterestMin: 3,
  debtInterestMax: 12,
  debtIssuanceLimit: 1.50,
  treasuryReserveTarget: 0.03,
  surplusRepaymentRate: 0.70,
  serviceFundingReferenceBudgetRate: 0.24,
  maxServiceFunding: 2,
})

export type FiscalConfig = typeof fiscalConfig

export const referenceBudgetAllocation = Object.freeze({ economy: 0.20, social: 0.35, maintenance: 0.45 })
export const referenceSocialAllocation = Object.freeze({ health: 0.45, education: 0.45, welfare: 0.10 })

// As regras 3 reconhecem a calibração aprovada. A cópia no save torna os coeficientes explícitos.
export function invalidFiscalConfigPath(input: unknown, path: string): string | null {
  const keys = Object.keys(fiscalConfig) as (keyof FiscalConfig)[]
  const shape = findInvalidRecordPath(input, keys, path)
  if (shape !== null || !isPlainRecord(input)) return shape ?? path
  for (const key of keys) {
    if (input[key] !== fiscalConfig[key]) return `${path}.${key}`
  }
  return null
}
