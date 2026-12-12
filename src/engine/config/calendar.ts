import type { GameDate } from '../model/calendar.ts'

interface CalendarConfig {
  readonly origin: GameDate
  readonly minYear: number
  readonly maxYear: number
  readonly maxDaysPerCommand: number
}

export const calendarConfig: CalendarConfig = Object.freeze({
  origin: Object.freeze({ year: 2030, month: 1, day: 1 }),
  minYear: 1,
  maxYear: 9999,
  maxDaysPerCommand: 31,
})
