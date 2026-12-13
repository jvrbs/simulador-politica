import { dateToDay, daysInMonth } from '../core/calendar.ts'
import { recordDecision } from '../model/decisionJournal.ts'
import type { DecisionJournal, DecisionRecord } from '../model/decisionJournal.ts'
import type { FiscalConfig } from '../config/fiscal.ts'
import type { AllCountryNationalStates } from '../model/countryNationalState.ts'
import type { Governors } from '../model/governor.ts'
import type { MonthlyClosing } from '../model/monthlyClosing.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { restoreRandom } from '../random/random.ts'
import { prepareGovernorEconomicAction } from '../systems/economicActions.ts'
import { chooseAction, evaluateGovernor } from './utility.ts'
import type { AiCandidateExperiment } from './utility.ts'

export interface DecisionDiagnostic {
  governorId: string
  countryId: CountryId
  month: number
  evaluation: ReturnType<typeof evaluateGovernor>
  selected: string
  result: 'kept' | 'accepted' | 'rejected'
  rejection?: string
}

// Este ciclo interno recebe apenas o elenco controlado pelo motor. Nos ensaios, o elenco
// inicial completo permite oito NPCs sobre o mesmo fechamento, fora da API de comandos.
export function runGovernorTurns(
  countries: AllCountryNationalStates, governors: Governors, closing: MonthlyClosing, month: number, fiscal: FiscalConfig, experiment?: AiCandidateExperiment,
) {
  const sorted = Object.keys(countries).filter(isCountryId).sort()
  const offset = (month - 1) % sorted.length
  const ordered = [...sorted.slice(offset), ...sorted.slice(0, offset)]
  const plans = ordered.flatMap((id) => {
    const governor = governors[id]
    if (!governor) return []
    const country = countries[id]
    const record = closing.countries[id]
    if (!country || !record || governor.countryId !== id || governor.lastDecisionMonth !== month - 1) {
      throw new Error(`Ciclo de decisão do governante inconsistente: ${id}.`)
    }
    return [{ governor, id, evaluation: evaluateGovernor(governor, country, record, month, fiscal, experiment) }]
  })

  const nextCountries = { ...countries }
  const nextGovernors: Governors = {}
  const diagnostics: DecisionDiagnostic[] = []
  const decisions: DecisionRecord[] = []
  const latest: DecisionJournal['latest'] = {}
  const day = dateToDay({ ...closing, day: daysInMonth(closing.year, closing.month) })
  for (const { governor, id, evaluation } of plans) {
    const random = restoreRandom(governor.decisionRng)
    const selected = chooseAction(evaluation.eligible, random)
    const diagnostic: DecisionDiagnostic = {
      governorId: governor.id, countryId: id, month, evaluation, selected: selected.id, result: 'kept',
    }
    if ('command' in selected) {
      const country = nextCountries[id]
      if (!country) throw new Error(`País ausente na execução do governante: ${id}.`)
      const result = prepareGovernorEconomicAction(country, id, selected.command, month)
      if (result.ok) {
        nextCountries[id] = result.country
        diagnostic.result = 'accepted'
        decisions.push(recordDecision(id, day, {
          kind: 'governor', governorId: governor.id,
          reason: { priority: evaluation.priority, score: selected.score, ...selected.factors },
        }, result.actionId, country, result.country))
      } else {
        diagnostic.result = 'rejected'
        diagnostic.rejection = result.code
      }
    }
    nextGovernors[id] = {
      ...governor, priority: evaluation.priority, lastDecisionMonth: month,
      decisionRng: diagnostic.result === 'rejected' ? governor.decisionRng : random.getState(),
    }
    latest[id] = {
      day, governorId: governor.id, priority: evaluation.priority, result: diagnostic.result, score: selected.score,
      actionId: 'command' in selected ? selected.command.actionId : null,
      evaluatedCount: evaluation.evaluated.length, eligibleCount: evaluation.eligible.length,
    }
    diagnostics.push(diagnostic)
  }
  return { countryNationalStates: nextCountries, governors: nextGovernors, diagnostics, decisions, latest }
}
