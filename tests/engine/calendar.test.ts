import { expect, it } from 'vitest'
import { calendarConfig } from '../../src/engine/config/calendar.ts'
import { dateToDay, daysInMonth, dayToDate, isLeapYear, maxGameDay } from '../../src/engine/core/calendar.ts'
import type { GameDate } from '../../src/engine/model/calendar.ts'

it('protege a origem e os limites da configuração', () => {
  expect(calendarConfig).toEqual({
    origin: { year: 2030, month: 1, day: 1 }, minYear: 1, maxYear: 9999, maxDaysPerCommand: 31,
  })
  expect(Reflect.set(calendarConfig.origin, 'year', 2000)).toBe(false)
  expect(Reflect.set(calendarConfig, 'maxYear', 2000)).toBe(false)
  expect(Reflect.set(calendarConfig, 'maxDaysPerCommand', 32)).toBe(false)
})

it('usa as durações gregorianas nos doze meses do ano comum', () => {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  expect(lengths.map((_, index) => daysInMonth(2030, index + 1))).toEqual(lengths)
})

it.each([
  [2030, false, 28], [2032, true, 29], [2100, false, 28], [2400, true, 29],
] as const)('aplica a regra gregoriana ao ano %i', (year, leap, februaryLength) => {
  expect(isLeapYear(year)).toBe(leap)
  expect(daysInMonth(year, 2)).toBe(februaryLength)
})

// Offsets de referência obtidos pela diferença entre datas com datetime.date do Python.
const referenceDates = [
  [-741_077, { year: 1, month: 1, day: 1 }],
  [-1, { year: 2029, month: 12, day: 31 }],
  [0, { year: 2030, month: 1, day: 1 }],
  [30, { year: 2030, month: 1, day: 31 }],
  [31, { year: 2030, month: 2, day: 1 }],
  [58, { year: 2030, month: 2, day: 28 }],
  [59, { year: 2030, month: 3, day: 1 }],
  [364, { year: 2030, month: 12, day: 31 }],
  [365, { year: 2031, month: 1, day: 1 }],
  [789, { year: 2032, month: 2, day: 29 }],
  [790, { year: 2032, month: 3, day: 1 }],
  [25_625, { year: 2100, month: 2, day: 28 }],
  [25_626, { year: 2100, month: 3, day: 1 }],
  [135_197, { year: 2400, month: 2, day: 28 }],
  [135_198, { year: 2400, month: 2, day: 29 }],
  [135_199, { year: 2400, month: 3, day: 1 }],
  [2_910_981, { year: 9999, month: 12, day: 31 }],
] as const

it.each(referenceDates)('converte o dia lógico %i nos dois sentidos', (day, date) => {
  expect(dayToDate(day)).toEqual(date)
  expect(dateToDay(date)).toBe(day)
})

it.each([0, -1, 10_000, 2030.5, NaN, Infinity])('rejeita o ano inválido %s', (year) => {
  expect(() => isLeapYear(year)).toThrow(RangeError)
  expect(() => daysInMonth(year, 1)).toThrow(RangeError)
  expect(() => dateToDay({ year, month: 1, day: 1 })).toThrow(RangeError)
})

it.each([0, -1, 13, 1.5, NaN, Infinity])('rejeita o mês inválido %s', (month) => {
  expect(() => daysInMonth(2030, month)).toThrow(RangeError)
  expect(() => dateToDay({ year: 2030, month, day: 1 })).toThrow(RangeError)
})

it.each<GameDate>([
  { year: 2030, month: 1, day: 0 },
  { year: 2030, month: 1, day: -1 },
  { year: 2030, month: 1, day: 1.5 },
  { year: 2030, month: 1, day: NaN },
  { year: 2030, month: 1, day: Infinity },
  { year: 2030, month: 4, day: 31 },
  { year: 2030, month: 2, day: 29 },
  { year: 2100, month: 2, day: 29 },
  { year: 2400, month: 2, day: 30 },
])('rejeita a data impossível $year-$month-$day', (date) => {
  expect(() => dateToDay(date)).toThrow(RangeError)
})

it.each([-741_078, 2_910_982, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  'rejeita o dia lógico inválido %s',
  (day) => {
    expect(maxGameDay).toBe(2_910_981)
    expect(() => dayToDate(day)).toThrow(RangeError)
  },
)
