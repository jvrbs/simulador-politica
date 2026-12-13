import { expect, it } from 'vitest'
import { fiscalConfig, referenceBudgetAllocation, referenceSocialAllocation } from '../../src/engine/config/fiscal.ts'
import type { FiscalOpening } from '../../src/engine/model/monthlyClosing.ts'
import { calculateFiscalClosing, getFiscalClosingBalances, getFiscalClosingIndicators } from '../../src/engine/systems/fiscal.ts'

const opening: FiscalOpening = Object.freeze({
  annualRealGdp: 240_000_000, treasury: 12_000_000, debt: 120_000_000, taxRate: 0.25, authorizedBudgetRate: 0.24,
  budgetAllocation: referenceBudgetAllocation, socialAllocation: referenceSocialAllocation,
})

it.each([
  {
    name: 'A: déficit coberto pelo tesouro', input: opening,
    expected: { revenue: 5_000_000, authorizedOperating: 4_800_000, operatingPaid: 4_800_000, interestDue: 500_000, interestPaid: 500_000, debtIssued: 0, principalRepaid: 0 },
    indicators: { balance: -300_000, closingBalances: { treasury: 11_700_000, debt: 120_000_000 } },
  },
  {
    name: 'B: déficit coberto por emissão', input: { ...opening, treasury: 0 },
    expected: { revenue: 5_000_000, authorizedOperating: 4_800_000, operatingPaid: 4_800_000, interestDue: 500_000, interestPaid: 500_000, debtIssued: 300_000, principalRepaid: 0 },
    indicators: { balance: -300_000, closingBalances: { treasury: 0, debt: 120_300_000 } },
  },
  {
    name: 'C: crise com juros não pagos', input: { ...opening, treasury: 0, debt: 360_000_000, taxRate: 0.10 },
    expected: { revenue: 2_000_000, authorizedOperating: 4_800_000, operatingPaid: 0, interestDue: 2_700_000, interestPaid: 2_000_000, debtIssued: 0, principalRepaid: 0 },
    indicators: { balance: 0, authorizedFunding: 0, interestUnpaid: 700_000, operatingUnfunded: 4_800_000, closingBalances: { treasury: 0, debt: 360_000_000 } },
  },
  {
    name: 'D: superávit e amortização com 22%', input: { ...opening, authorizedBudgetRate: 0.22 },
    expected: { revenue: 5_000_000, authorizedOperating: 4_400_000, operatingPaid: 4_400_000, interestDue: 500_000, interestPaid: 500_000, debtIssued: 0, principalRepaid: 70_000 },
    indicators: { balance: 100_000, authorizedFunding: 1, closingBalances: { treasury: 12_030_000, debt: 119_930_000 } },
  },
])('reproduz o cenário $name e conserva caixa, dívida e rateios exatamente', ({ input, expected, indicators }) => {
  const original = JSON.stringify(input)
  const ledger = calculateFiscalClosing(input)
  expect(ledger).toMatchObject(expected)
  const view = getFiscalClosingIndicators(ledger, fiscalConfig)
  expect(view).toMatchObject(indicators)
  expect(view.expense).toBe(ledger.interestPaid + ledger.operatingPaid)
  expect(view.closingBalances.treasury).toBe(input.treasury + ledger.revenue + ledger.debtIssued - view.expense - ledger.principalRepaid)
  expect(view.closingBalances.debt).toBe(input.debt + ledger.debtIssued - ledger.principalRepaid)
  expect(Object.values(ledger.spending.budget).reduce((sum, n) => sum + n, 0)).toBe(ledger.operatingPaid)
  expect(Object.values(ledger.spending.social).reduce((sum, n) => sum + n, 0)).toBe(ledger.spending.budget.social)
  expect(JSON.stringify(input)).toBe(original)
})

it('prioriza juros, corta operação e arredonda para baixo o teto de emissão', () => {
  const ledger = calculateFiscalClosing({
    ...opening, annualRealGdp: 10_007, treasury: 0, debt: 15_009, taxRate: 0.20, authorizedBudgetRate: 0.40,
  })
  expect(ledger).toMatchObject({ revenue: 167, interestDue: 113, interestPaid: 113, authorizedOperating: 334, operatingPaid: 55, debtIssued: 1 })
  expect(getFiscalClosingBalances(ledger)).toEqual({ treasury: 0, debt: 15_010 })
})

it('preserva dívida acima do teto e a perda de juros fica no período, sem capitalização', () => {
  const ledger = calculateFiscalClosing({ ...opening, debt: 999_999_999, treasury: 0, taxRate: 0.05 })
  const view = getFiscalClosingIndicators(ledger, fiscalConfig)
  expect(view.annualDebtRate).toBe(12)
  expect(view.interestUnpaid).toBeGreaterThan(0)
  expect(ledger.operatingPaid).toBe(0)
  expect(ledger.debtIssued).toBe(0)
  expect(view.closingBalances).toEqual({ treasury: 0, debt: 999_999_999 })
})

it('prioriza a reserva antes da amortização e aplica limites de caixa e de principal', () => {
  const poor = calculateFiscalClosing({ ...opening, treasury: 0, authorizedBudgetRate: 0.22 })
  expect(poor.principalRepaid).toBe(0)
  expect(getFiscalClosingBalances(poor).treasury).toBe(100_000)
  const fractionalReserve = calculateFiscalClosing({
    ...opening, annualRealGdp: 10_001, treasury: 0, debt: 100, taxRate: 0.50, authorizedBudgetRate: 0.08,
  })
  expect(fractionalReserve.principalRepaid).toBe(49)
  expect(getFiscalClosingBalances(fractionalReserve)).toEqual({ treasury: 301, debt: 51 })
  const littleDebt = calculateFiscalClosing({ ...opening, debt: 1, authorizedBudgetRate: 0.22 })
  expect(littleDebt.principalRepaid).toBe(1)
  expect(getFiscalClosingBalances(littleDebt).debt).toBe(0)
})

it('conserva a unidade disponível, com desempates em ordem fixa em ambos os níveis', () => {
  const tiny = { ...opening, annualRealGdp: 36, treasury: 10, debt: 0, authorizedBudgetRate: 0.40 }
  const balanced = { economy: 1 / 3, social: 1 / 3, maintenance: 1 / 3 }
  const regular = calculateFiscalClosing({ ...tiny, budgetAllocation: balanced })
  const reordered = calculateFiscalClosing({
    ...tiny, budgetAllocation: { maintenance: balanced.maintenance, social: balanced.social, economy: balanced.economy },
  })
  expect(regular.operatingPaid).toBe(1)
  expect(regular.spending.budget).toEqual({ economy: 1, social: 0, maintenance: 0 })
  expect(reordered.spending).toEqual(regular.spending)
  const social = calculateFiscalClosing({ ...tiny, budgetAllocation: { economy: 0, social: 1, maintenance: 0 } })
  expect(social.spending.social).toEqual({ health: 1, education: 0, welfare: 0 })
})

it('mede financiamento autorizado e de referência separadamente e limita efeitos a 2', () => {
  const ledger = calculateFiscalClosing({ ...opening, authorizedBudgetRate: 0.22 })
  const values = getFiscalClosingIndicators(ledger, fiscalConfig)
  expect(values.authorizedFunding).toBe(1)
  expect(values.serviceFunding.health).toBeCloseTo(22 / 24, 12)
  const concentration = calculateFiscalClosing({ ...opening, authorizedBudgetRate: 0.40,
    budgetAllocation: { economy: 0, social: 1, maintenance: 0 },
    socialAllocation: { health: 1, education: 0, welfare: 0 },
  })
  expect(getFiscalClosingIndicators(concentration, fiscalConfig).serviceFunding.health).toBe(2)
  const tiny = calculateFiscalClosing({ ...opening, annualRealGdp: 1, treasury: 0, debt: 0 })
  expect(getFiscalClosingIndicators(tiny, fiscalConfig).authorizedFunding).toBe(1)
})

it('mantém precisão inteira mesmo quando um intermediário ultrapassa o limite de number', () => {
  const input = { ...opening, treasury: Number.MAX_SAFE_INTEGER, debt: Number.MAX_SAFE_INTEGER }
  const ledger = calculateFiscalClosing(input)
  const result = getFiscalClosingBalances(ledger)
  const exact = BigInt(input.treasury) + BigInt(ledger.revenue) - BigInt(ledger.interestPaid) - BigInt(ledger.operatingPaid)
  expect(BigInt(result.treasury)).toBe(exact)
  expect(result.debt).toBe(input.debt)
  expect(() => calculateFiscalClosing({ ...opening, treasury: Number.MAX_SAFE_INTEGER, debt: 0, authorizedBudgetRate: 0.22 }))
    .toThrow(RangeError)
})

it.each([
  { annualRealGdp: 0 }, { annualRealGdp: 1.5 }, { treasury: -1 }, { debt: Infinity },
  { debt: Number.MAX_SAFE_INTEGER + 1 }, { taxRate: NaN }, { authorizedBudgetRate: 1 },
  { budgetAllocation: { economy: 1, social: 1, maintenance: 1 } },
  { socialAllocation: { health: 0, education: 0, welfare: 0 } },
])('rejeita uma entrada fiscal inválida (%s)', (patch) => {
  expect(() => calculateFiscalClosing({ ...opening, ...patch })).toThrow(RangeError)
})
