import type { GameDate as LogicalDate } from '../../../engine/model/calendar.ts'

const months = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const

export function GameDate({ date }: { date: LogicalDate }) {
  const day = String(date.day).padStart(2, '0')
  const month = String(date.month).padStart(2, '0')
  const year = String(date.year).padStart(4, '0')
  return <time dateTime={`${year}-${month}-${day}`}>{day} de {months[date.month - 1]} de {date.year}</time>
}
