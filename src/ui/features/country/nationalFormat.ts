import { nationalUnits } from '../../../engine/config/nationalUnits.ts'
import type { EconomicActionId, Stance } from '../../../engine/model/economicPolicy.ts'
import type { StrategicPriority } from '../../../engine/model/governor.ts'
import { fromResourceMilli } from '../../../engine/systems/resources.ts'

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const physical = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const fraction = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 2 })
const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const { currencyUnitsPerMoneyUnit, percentPointsPerUnit } = nationalUnits

export const formatPeople = integer.format
export const formatIndex = decimal.format
export const formatFraction = fraction.format
export const formatPercentage = (value: number) => fraction.format(value / percentPointsPerUnit)
export const formatPercentagePoints = (value: number) => `${decimal.format(value)} p.p.`
export const formatPerCapita = (value: number) => `LM ${integer.format(value)}`
export const formatPhysical = (value: number) => `${physical.format(value)} un.`
export const formatResource = (value: number) => formatPhysical(fromResourceMilli(value))
export const formatPeriod = (year: number, monthNumber: number) => `${month.format(Date.UTC(2000, monthNumber - 1))} de ${year}`

export function formatMoney(thousands: number): string {
  const amount = thousands * currencyUnitsPerMoneyUnit
  const absolute = Math.abs(amount)
  const scale = absolute >= 1e12 ? 1e12 : absolute >= 1e9 ? 1e9 : absolute >= 1e6 ? 1e6 : 1
  const units = scale === 1e12 ? ' tri' : scale === 1e9 ? ' bi' : scale === 1e6 ? ' mi' : ''
  return `${amount < 0 ? '−' : ''}LM ${decimal.format(absolute / scale)}${units}`
}

export const actionLabels: Record<EconomicActionId, string> = {
  'tax.set': 'Carga tributária', 'budget.set': 'Orçamento operacional',
  'rate.set': 'Juros de política', 'policy.stance': 'Orientação econômica',
}

export const priorityLabels: Record<StrategicPriority, string> = {
  fiscal: 'Equilíbrio fiscal', prices: 'Controle da inflação', jobs: 'Emprego', services: 'Serviços públicos',
}

export const stanceLabel = (stance: Stance) => stance === -1 ? 'Austeridade' : stance === 1 ? 'Estímulo' : 'Neutra'
