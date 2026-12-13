import { dateToDay, daysInMonth } from '../../src/engine/core/calendar.ts'
import { createGame } from '../../src/engine/core/game.ts'
import { appendDecision, recordDecision } from '../../src/engine/model/decisionJournal.ts'
import type { DecisionActor, LatestGovernorEvaluation } from '../../src/engine/model/decisionJournal.ts'
import { isCountryId } from '../../src/engine/model/world.ts'
import { prepareGovernorEconomicAction, preparePlayerEconomicAction } from '../../src/engine/systems/economicActions.ts'
import { closeMonth } from '../../src/engine/systems/monthlyClosing.ts'

export function fullDecisionJournal() {
  const player = 'country:1'
  const game = createGame('0')
  if (!game.ok || !game.engine.dispatch({ type: 'choose-country', countryId: player }).ok) throw new Error('Fixture sem sessão inicial.')
  const state = game.engine.exportState()
  const { countryTerritorialStats } = game.engine.getSnapshot()
  for (let month = 1; month <= 186; month++) {
    const period = { year: 2030 + Math.floor((month - 1) / 12), month: (month - 1) % 12 + 1 }
    const closed = closeMonth(period, state.countryNationalStates, countryTerritorialStats, state.config.balance, state.lastMonthlyClosing)
    state.lastMonthlyClosing = closed.lastMonthlyClosing
    state.countryNationalStates = closed.countryNationalStates
    state.day = dateToDay({ ...period, day: daysInMonth(period.year, period.month) })
    state.revision++
    const change = month % 3 === 0
    for (const [id, country] of Object.entries(state.countryNationalStates)) {
      if (!isCountryId(id) || !country) throw new Error('País ausente na fixture.')
      const governor = state.governors[id]
      if (governor) {
        governor.lastDecisionMonth = month
        const latest: LatestGovernorEvaluation = {
          day: state.day, governorId: governor.id, priority: governor.priority, score: 0.6,
          actionId: change ? 'tax.set' : null, result: change ? 'accepted' : 'kept',
          evaluatedCount: change ? 1 : 0, eligibleCount: 1,
        }
        state.decisionJournal.latest[id] = latest
      }
      if (!change) continue
      const command = { type: 'economic-action', actionId: 'tax.set', payload: { taxRate: month % 6 === 3 ? 0.27 : 0.25 } } as const
      const action = governor ? prepareGovernorEconomicAction(country, id, command, month) : preparePlayerEconomicAction(state, command)
      if (!action.ok) throw new Error(`Ação inválida na fixture: ${action.code}.`)
      const actor: DecisionActor = governor
        ? { kind: 'governor', governorId: governor.id, reason: { priority: governor.priority, score: 0.6, urgency: 0.6, benefit: 0.6, affinity: 0.6, objective: 0.6, cost: 0.4 } }
        : { kind: 'player' }
      state.decisionJournal.records[id] = appendDecision(state.decisionJournal.records[id],
        recordDecision(id, state.day, actor, action.actionId, country, action.country))
      state.countryNationalStates[id] = action.country
      if (!governor) state.revision++
    }
  }
  return state
}
