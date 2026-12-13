import { dateToDay, daysInMonth, lastClosedMonth } from '../../src/engine/core/calendar.ts'
import type { DecisionJournal } from '../../src/engine/model/decisionJournal.ts'
import type { Governors } from '../../src/engine/model/governor.ts'

// Os testes do relógio usam uma abertura sintética perto do limite gregoriano.
export function terminalEvaluations(governors: Governors, day: number): DecisionJournal['latest'] {
  const month = lastClosedMonth(day)
  if (!month) throw new Error('A fixture terminal precisa de um fechamento.')
  const closingDay = dateToDay({ ...month, day: daysInMonth(month.year, month.month) })
  return Object.fromEntries(Object.entries(governors).map(([id, governor]) => {
    if (!governor) throw new Error('Falta um governante na fixture terminal.')
    return [id, {
      day: closingDay, governorId: governor.id, priority: governor.priority,
      actionId: null, result: 'kept', score: 0.6, evaluatedCount: 0, eligibleCount: 1,
    } satisfies NonNullable<DecisionJournal['latest'][keyof DecisionJournal['latest']]>]
  }))
}
