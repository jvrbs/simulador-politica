import { invalidAllocationPath, nationalDomains } from '../config/balance.ts'
import { fiscalConfig, invalidFiscalConfigPath, referenceBudgetAllocation, referenceSocialAllocation } from '../config/fiscal.ts'
import type { FiscalConfig } from '../config/fiscal.ts'
import { isAnnualRealGdp, isFiniteInRange, nationalUnits } from '../config/nationalUnits.ts'
import { isNonNegativeInteger } from '../model/jsonData.ts'
import type { FiscalLedger, FiscalOpening } from '../model/monthlyClosing.ts'

const { monthsPerYear, percentPointsPerUnit } = nationalUnits
const budgetOrder = ['economy', 'social', 'maintenance'] as const
const socialOrder = ['health', 'education', 'welfare'] as const

function minimum(a: bigint, b: bigint): bigint {
  return a < b ? a : b
}

function nonNegative(value: bigint): bigint {
  return value < 0n ? 0n : value
}

function safeMoney(value: bigint): number {
  const money = Number(value)
  if (!isNonNegativeInteger(money)) throw new RangeError('Resultado fiscal fora do intervalo monetário seguro e não negativo.')
  return money
}

// A menor representação decimal que retorna ao mesmo número no JSON é a taxa aplicada.
function decimalFraction(value: number): { numerator: bigint; denominator: bigint } {
  const [coefficient, exponent = '0'] = value.toString().split('e')
  const [integer, fraction = ''] = coefficient.split('.')
  const digits = BigInt(integer + fraction)
  const shift = Number(exponent) - fraction.length
  return shift >= 0
    ? { numerator: digits * 10n ** BigInt(shift), denominator: 1n }
    : { numerator: digits, denominator: 10n ** BigInt(-shift) }
}

function roundRatio(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator)
}

function debtInterestRatio(gdp: bigint, debt: bigint, rules: FiscalConfig): bigint {
  const rate = BigInt(rules.debtInterestBase) * gdp + BigInt(rules.debtInterestWeight) * debt
  const min = BigInt(rules.debtInterestMin) * gdp
  return rate < min ? min : minimum(rate, BigInt(rules.debtInterestMax) * gdp)
}

export function getAnnualDebtInterestRate(annualRealGdp: number, debt: number, rules: FiscalConfig = fiscalConfig): number {
  if (!isAnnualRealGdp(annualRealGdp) || !isNonNegativeInteger(debt)) throw new RangeError('PIB ou dívida inválido.')
  return Number(debtInterestRatio(BigInt(annualRealGdp), BigInt(debt), rules)) / annualRealGdp
}

function allocateSpending<Bucket extends string>(total: bigint, shares: Record<Bucket, number>, order: readonly Bucket[]): Record<Bucket, number> {
  const fractions = order.map((bucket) => decimalFraction(shares[bucket]))
  // Os denominadores são potências de dez. A soma exata dos pesos define a base do rateio.
  const scale = fractions.reduce((largest, { denominator }) => denominator > largest ? denominator : largest, 1n)
  const weights = fractions.map(({ numerator, denominator }) => numerator * (scale / denominator))
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0n)
  const quotas = order.map((bucket, index) => {
    const quota = total * weights[index]
    return { bucket, order: index, amount: quota / weightTotal, remainder: quota % weightTotal }
  })
  const leftovers = Number(total - quotas.reduce((sum, quota) => sum + quota.amount, 0n))
  const ranked = quotas.toSorted((a, b) => a.remainder === b.remainder ? a.order - b.order : a.remainder > b.remainder ? -1 : 1)
  for (const quota of ranked.slice(0, leftovers)) quota.amount += 1n
  return Object.fromEntries(quotas.map(({ bucket, amount }) => [bucket, safeMoney(amount)])) as Record<Bucket, number>
}

function validateOpening(opening: FiscalOpening, rules: FiscalConfig): void {
  const { annualRealGdp, treasury, debt, taxRate, authorizedBudgetRate, budgetAllocation, socialAllocation } = opening
  const { taxRate: tax, authorizedBudgetRate: budget } = nationalDomains
  if (!isAnnualRealGdp(annualRealGdp) || !isNonNegativeInteger(treasury) || !isNonNegativeInteger(debt)) {
    throw new RangeError('PIB, tesouro ou dívida fora do domínio monetário.')
  }
  if (!isFiniteInRange(taxRate, tax.min, tax.max) || !isFiniteInRange(authorizedBudgetRate, budget.min, budget.max)) {
    throw new RangeError('Tributos ou orçamento autorizado fora do domínio.')
  }
  const path = invalidAllocationPath(budgetAllocation, referenceBudgetAllocation, 'budgetAllocation')
    ?? invalidAllocationPath(socialAllocation, referenceSocialAllocation, 'socialAllocation')
    ?? (rules === fiscalConfig ? null : invalidFiscalConfigPath(rules, 'fiscal'))
  if (path !== null) throw new RangeError(`Configuração fiscal inválida em ${path}.`)
}

/** Lança um mês sobre valores de abertura. Os intermediários exatos ficam restritos ao cálculo. */
export function calculateFiscalClosing(opening: FiscalOpening, rules: FiscalConfig = fiscalConfig): FiscalLedger {
  validateOpening(opening, rules)
  const { budgetAllocation, socialAllocation } = opening
  const gdp = BigInt(opening.annualRealGdp)
  const treasury = BigInt(opening.treasury)
  const debt = BigInt(opening.debt)
  const months = BigInt(monthsPerYear)
  const tax = decimalFraction(opening.taxRate)
  const budget = decimalFraction(opening.authorizedBudgetRate)
  const revenue = roundRatio(gdp * tax.numerator, months * tax.denominator)
  const authorizedOperating = roundRatio(gdp * budget.numerator, months * budget.denominator)
  const annualInterest = debtInterestRatio(gdp, debt, rules)
  const interestDue = roundRatio(debt * annualInterest, gdp * months * BigInt(percentPointsPerUnit))

  const issueLimit = decimalFraction(rules.debtIssuanceLimit)
  const credit = nonNegative(gdp * issueLimit.numerator / issueLimit.denominator - debt)
  const funds = treasury + revenue + credit
  const interestPaid = minimum(interestDue, funds)
  const operatingPaid = minimum(authorizedOperating, funds - interestPaid)
  const expense = interestPaid + operatingPaid
  const debtIssued = nonNegative(expense - treasury - revenue)
  const cash = treasury + revenue + debtIssued - expense
  const surplus = nonNegative(revenue - expense)
  const repaymentRate = decimalFraction(rules.surplusRepaymentRate)
  const reserve = decimalFraction(rules.treasuryReserveTarget)
  const reserveTarget = (gdp * reserve.numerator + reserve.denominator - 1n) / reserve.denominator
  const principalRepaid = minimum(debt + debtIssued, minimum(
    surplus * repaymentRate.numerator / repaymentRate.denominator,
    nonNegative(cash - reserveTarget),
  ))

  // Detecta excesso antes de publicar o mês, inclusive com entradas próximas ao limite seguro.
  safeMoney(cash - principalRepaid)
  safeMoney(debt + debtIssued - principalRepaid)
  const spending = allocateSpending(operatingPaid, budgetAllocation, budgetOrder)
  return {
    opening: { ...opening, budgetAllocation: { ...budgetAllocation }, socialAllocation: { ...socialAllocation } },
    revenue: safeMoney(revenue), authorizedOperating: safeMoney(authorizedOperating),
    interestDue: safeMoney(interestDue), interestPaid: safeMoney(interestPaid), operatingPaid: safeMoney(operatingPaid),
    debtIssued: safeMoney(debtIssued), principalRepaid: safeMoney(principalRepaid),
    spending: { budget: spending, social: allocateSpending(BigInt(spending.social), socialAllocation, socialOrder) },
  }
}

export function getFiscalClosingBalances(ledger: FiscalLedger) {
  const { opening, revenue, debtIssued, interestPaid, operatingPaid, principalRepaid } = ledger
  return {
    treasury: safeMoney(BigInt(opening.treasury) + BigInt(revenue) + BigInt(debtIssued)
      - BigInt(interestPaid) - BigInt(operatingPaid) - BigInt(principalRepaid)),
    debt: safeMoney(BigInt(opening.debt) + BigInt(debtIssued) - BigInt(principalRepaid)),
  }
}

export function getFiscalClosingIndicators(ledger: FiscalLedger, rules: FiscalConfig) {
  const { opening, revenue, authorizedOperating, interestDue, interestPaid, operatingPaid, spending } = ledger
  const expense = interestPaid + operatingPaid
  const monthlyReference = opening.annualRealGdp / monthsPerYear * rules.serviceFundingReferenceBudgetRate
  const economyReference = monthlyReference * referenceBudgetAllocation.economy
  const socialReference = monthlyReference * referenceBudgetAllocation.social
  const maintenanceReference = monthlyReference * referenceBudgetAllocation.maintenance
  const funding = (paid: number, reference: number) => Math.min(rules.maxServiceFunding, paid / reference)
  return {
    annualDebtRate: getAnnualDebtInterestRate(opening.annualRealGdp, opening.debt, rules),
    expense,
    balance: revenue - expense,
    interestUnpaid: interestDue - interestPaid,
    operatingUnfunded: authorizedOperating - operatingPaid,
    authorizedFunding: authorizedOperating === 0 ? 1 : operatingPaid / authorizedOperating,
    serviceFunding: {
      economy: funding(spending.budget.economy, economyReference),
      social: funding(spending.budget.social, socialReference),
      maintenance: funding(spending.budget.maintenance, maintenanceReference),
      health: funding(spending.social.health, socialReference * referenceSocialAllocation.health),
      education: funding(spending.social.education, socialReference * referenceSocialAllocation.education),
      welfare: funding(spending.social.welfare, socialReference * referenceSocialAllocation.welfare),
    },
    closingBalances: getFiscalClosingBalances(ledger),
  }
}
