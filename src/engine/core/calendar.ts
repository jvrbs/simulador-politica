import { calendarConfig } from '../config/calendar.ts'
import type { GameDate } from '../model/calendar.ts'

const commonMonthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

function assertCalendarYear(year: number): void {
  if (!Number.isSafeInteger(year) || year < calendarConfig.minYear || year > calendarConfig.maxYear) {
    throw new RangeError('Ano fora do intervalo do calendário.')
  }
}

function isGregorianLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function monthLength(year: number, month: number): number {
  return month === 2 && isGregorianLeapYear(year) ? 29 : commonMonthLengths[month - 1]
}

// Conta anos completos e seus dias bissextos desde 01/01/0001.
function daysBeforeYear(year: number): number {
  const years = year - 1
  return 365 * years + Math.floor(years / 4) - Math.floor(years / 100) + Math.floor(years / 400)
}

function dateOrdinal(year: number, month: number, day: number): number {
  let ordinal = daysBeforeYear(year) + day - 1
  for (let previousMonth = 1; previousMonth < month; previousMonth += 1) {
    ordinal += monthLength(year, previousMonth)
  }
  return ordinal
}

const { origin, minYear, maxYear } = calendarConfig
const originOrdinal = dateOrdinal(origin.year, origin.month, origin.day)
const minCalendarDay = daysBeforeYear(minYear) - originOrdinal
export const maxGameDay = daysBeforeYear(maxYear + 1) - originOrdinal - 1

export function isLeapYear(year: number): boolean {
  assertCalendarYear(year)
  return isGregorianLeapYear(year)
}

export function daysInMonth(year: number, month: number): number {
  assertCalendarYear(year)
  if (!Number.isSafeInteger(month) || month < 1 || month > commonMonthLengths.length) {
    throw new RangeError('Mês fora do intervalo do calendário.')
  }
  return monthLength(year, month)
}

export function dateToDay(date: GameDate): number {
  if (typeof date !== 'object' || date === null || Array.isArray(date)) {
    throw new RangeError('Informe uma data com ano, mês e dia.')
  }
  const { year, month, day } = date
  const length = daysInMonth(year, month)
  if (!Number.isSafeInteger(day) || day < 1 || day > length) {
    throw new RangeError('Dia inválido para o mês informado.')
  }
  return dateOrdinal(year, month, day) - originOrdinal
}

export function dayToDate(day: number): GameDate {
  if (!Number.isSafeInteger(day) || day < minCalendarDay || day > maxGameDay) {
    throw new RangeError('Dia lógico fora do intervalo do calendário.')
  }

  const ordinal = originOrdinal + day
  let year = minYear
  let lastYear = maxYear
  // Procura o último ano cujo primeiro dia já foi alcançado.
  while (year < lastYear) {
    const middle = Math.ceil((year + lastYear) / 2)
    if (daysBeforeYear(middle) <= ordinal) year = middle
    else lastYear = middle - 1
  }

  let dayOfMonth = ordinal - daysBeforeYear(year) + 1
  let month = 1
  let length = monthLength(year, month)
  while (dayOfMonth > length) {
    dayOfMonth -= length
    month += 1
    length = monthLength(year, month)
  }
  return { year, month, day: dayOfMonth }
}

export function lastClosedMonth(day: number): { year: number; month: number } | null {
  const date = dayToDate(day)
  if (date.day === daysInMonth(date.year, date.month)) return { year: date.year, month: date.month }
  if (date.year === origin.year && date.month === origin.month) return null
  return date.month === 1 ? { year: date.year - 1, month: commonMonthLengths.length } : { year: date.year, month: date.month - 1 }
}

export function economicMonthNumber({ year, month }: { year: number; month: number }): number {
  return (year - origin.year) * commonMonthLengths.length + month - origin.month + 1
}

export function completedEconomicMonths(day: number): number {
  const last = lastClosedMonth(day)
  return last === null ? 0 : economicMonthNumber(last)
}

/** Últimos dias de mês no intervalo (fromDay, throughDay]. */
export function* reachedMonthEnds(fromDay: number, throughDay: number) {
  const from = dayToDate(fromDay)
  let { year, month } = from
  let end = fromDay + daysInMonth(year, month) - from.day
  while (end <= throughDay) {
    if (end > fromDay) yield { year, month }
    if (end === maxGameDay) break
    month += 1
    if (month > commonMonthLengths.length) {
      month = 1
      year += 1
    }
    end += daysInMonth(year, month)
  }
}
