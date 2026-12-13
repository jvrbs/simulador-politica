import { invalidAllocationPath, nationalDomains } from '../config/balance.ts'
import { economicActionRules } from '../config/economicActions.ts'
import { utilityAiRules } from '../config/utilityAi.ts'
import { referenceBudgetAllocation } from '../config/fiscal.ts'
import { isFiniteInRange } from '../config/nationalUnits.ts'
import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import { countAcceptedDecisions, decisionHistoryLimit, decisionId } from '../model/decisionJournal.ts'
import { economicActionIds, isStance } from '../model/economicPolicy.ts'
import type { EconomicActionId } from '../model/economicPolicy.ts'
import { strategicPriorities } from '../model/governor.ts'
import { findInvalidJsonPath, findInvalidRecordPath, isNonNegativeInteger, isPlainRecord } from '../model/jsonData.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { completedEconomicMonths, dateToDay, daysInMonth, lastClosedMonth } from './calendar.ts'

const root = '$.decisionJournal'
const budgetFields = ['authorizedBudgetRate', 'economy', 'social', 'maintenance'] as const

function isActionId(value: unknown): value is EconomicActionId {
  return economicActionIds.some((id) => id === value)
}

function isPriority(value: unknown): boolean {
  return strategicPriorities.some((priority) => priority === value)
}

function validValue(action: EconomicActionId, value: unknown): boolean {
  if (action === 'policy.stance') return isStance(value)
  if (action === 'budget.set') {
    if (findInvalidRecordPath(value, budgetFields, '$') !== null || !isPlainRecord(value)) return false
    const { authorizedBudgetRate, ...allocation } = value
    const { min, max } = nationalDomains.authorizedBudgetRate
    return isFiniteInRange(authorizedBudgetRate, min, max)
      && invalidAllocationPath(allocation, referenceBudgetAllocation, '$') === null
  }
  const { min, max } = action === 'tax.set' ? nationalDomains.taxRate : nationalDomains.policyRate
  return isFiniteInRange(value, min, max)
}

function sameValue(a: unknown, b: unknown): boolean {
  return isPlainRecord(a) && isPlainRecord(b) ? budgetFields.every((key) => a[key] === b[key]) : a === b
}

function currentValue(country: CountryNationalState, action: EconomicActionId): unknown {
  const { taxRate, policyRate, authorizedBudgetRate, budgetAllocation } = country.publicFinances
  switch (action) {
    case 'tax.set': return taxRate
    case 'rate.set': return policyRate
    case 'budget.set': return { authorizedBudgetRate, ...budgetAllocation }
    case 'policy.stance': return country.economicPolicy.stanceTarget
  }
}

function invalidActorPath(actor: unknown, countryId: CountryId, player: boolean, path: string): string | null {
  const fields = player ? ['kind'] : ['kind', 'governorId', 'reason']
  const shape = findInvalidRecordPath(actor, fields, path)
  if (shape !== null || !isPlainRecord(actor)) return shape ?? path
  if (player) return actor.kind === 'player' ? null : `${path}.kind`
  if (actor.kind !== 'governor') return `${path}.kind`
  if (actor.governorId !== `governor:${countryId}`) return `${path}.governorId`
  const factors = ['score', 'urgency', 'benefit', 'affinity', 'objective', 'cost']
  const reason = actor.reason
  const reasonPath = findInvalidRecordPath(reason, [...factors, 'priority'], `${path}.reason`)
  if (reasonPath !== null || !isPlainRecord(reason)) return reasonPath ?? `${path}.reason`
  if (!isPriority(reason.priority)) return `${path}.reason.priority`
  for (const field of factors) {
    if (!isFiniteInRange(reason[field], 0, 1)) return `${path}.reason.${field}`
  }
  return null
}

function invalidRecordsPath(
  records: unknown[], country: CountryNationalState, id: CountryId, day: number, player: boolean, total: number,
): string | null {
  const path = `${root}.records.${id}`
  if (records.length !== Math.min(total, decisionHistoryLimit)) return path
  const seen = new Map<EconomicActionId, { month: number; after: unknown; count: number }>()
  let previousDay = -1
  for (const [index, record] of records.entries()) {
    const row = `${path}.${index}`
    const shape = findInvalidRecordPath(record, ['id', 'day', 'countryId', 'actor', 'change'], row)
    if (shape !== null || !isPlainRecord(record)) return shape ?? row
    const sequence = total - records.length + index + 1
    if (record.id !== decisionId(id, sequence)) return `${row}.id`
    if (record.countryId !== id) return `${row}.countryId`
    if (!isNonNegativeInteger(record.day) || record.day > day || record.day < previousDay || (!player && record.day === previousDay)) {
      return `${row}.day`
    }
    if (!player) {
      const month = lastClosedMonth(record.day)
      if (!month || dateToDay({ ...month, day: daysInMonth(month.year, month.month) }) !== record.day) return `${row}.day`
    }
    previousDay = record.day
    const actor = invalidActorPath(record.actor, id, player, `${row}.actor`)
    if (actor !== null) return actor

    const changePath = `${row}.change`
    const change = record.change
    const fields = findInvalidRecordPath(change, ['actionId', 'before', 'after'], changePath)
    if (fields !== null || !isPlainRecord(change)) return fields ?? changePath
    const { actionId, before, after } = change
    if (!isActionId(actionId)) return `${changePath}.actionId`
    const month = completedEconomicMonths(record.day)
    const prior = seen.get(actionId)
    if (prior && month - prior.month < economicActionRules[actionId].cooldown) return `${row}.day`
    if (!player && (actionId === 'budget.set' || actionId === 'rate.set') && month % utilityAiRules.budgetAndRateInterval !== 0) {
      return `${row}.day`
    }
    if (!validValue(actionId, before) || (prior && !sameValue(prior.after, before))) return `${changePath}.before`
    if (!validValue(actionId, after) || sameValue(before, after)) return `${changePath}.after`
    seen.set(actionId, { month, after, count: (prior?.count ?? 0) + 1 })
  }
  for (const [actionId, last] of seen) {
    const timing = country.economicPolicy.actions[actionId]
    if (last.count > timing.acceptedCount || (total <= decisionHistoryLimit && last.count !== timing.acceptedCount)
      || last.month !== timing.lastAcceptedMonth
      || !sameValue(last.after, currentValue(country, actionId))) return path
  }
  return null
}

export function invalidDecisionJournalPath(
  journal: unknown, countries: AllCountryNationalStates, playerId: CountryId | null, day: number,
): string | null {
  const json = findInvalidJsonPath(journal)
  if (json !== null) return `${root}${json.slice(1)}`
  const shape = findInvalidRecordPath(journal, ['records', 'latest'], root)
  if (shape !== null || !isPlainRecord(journal)) return shape ?? root
  const { records, latest } = journal
  if (!isPlainRecord(records)) return `${root}.records`
  const month = lastClosedMonth(day)
  const closingDay = month === null ? null : dateToDay({ ...month, day: daysInMonth(month.year, month.month) })
  const ids = Object.keys(countries).filter(isCountryId)
  const latestIds = closingDay === null ? [] : ids.filter((id) => id !== playerId)
  const latestShape = findInvalidRecordPath(latest, latestIds, `${root}.latest`)
  if (latestShape !== null || !isPlainRecord(latest)) return latestShape ?? `${root}.latest`
  const recordedIds: CountryId[] = []
  for (const id of ids) {
    const country = countries[id]
    if (!country) return root
    const total = countAcceptedDecisions(country)
    if (total > 0) {
      recordedIds.push(id)
      const entries: unknown = records[id]
      if (!Array.isArray(entries)) return `${root}.records.${id}`
      const invalid = invalidRecordsPath(entries, country, id, day, id === playerId, total)
      if (invalid !== null) return invalid
    }
  }
  for (const id of latestIds) {
    const path = `${root}.latest.${id}`
    const item = latest[id]
    const fields = findInvalidRecordPath(item, ['day', 'governorId', 'priority', 'result', 'actionId', 'score', 'evaluatedCount', 'eligibleCount'], path)
    if (fields !== null || !isPlainRecord(item)) return fields ?? path
    if (item.day !== closingDay) return `${path}.day`
    if (item.governorId !== `governor:${id}`) return `${path}.governorId`
    if (!isPriority(item.priority)) return `${path}.priority`
    if (!isFiniteInRange(item.score, 0, 1)) return `${path}.score`
    if (!isNonNegativeInteger(item.evaluatedCount) || item.evaluatedCount > 9) return `${path}.evaluatedCount`
    if (!isNonNegativeInteger(item.eligibleCount) || item.eligibleCount < 1
      || item.eligibleCount > Math.min(3, item.evaluatedCount + 1)) return `${path}.eligibleCount`
    if (item.result === 'kept') {
      if (item.actionId !== null) return `${path}.actionId`
    } else if ((item.result !== 'accepted' && item.result !== 'rejected') || !isActionId(item.actionId)) {
      return path
    }
    const entries: unknown = records[id]
    const last: unknown = Array.isArray(entries) ? entries.at(-1) : undefined
    const acceptedNow = isPlainRecord(last) && last.day === closingDay
    if (acceptedNow !== (item.result === 'accepted')) return `${path}.result`
    if (acceptedNow && (!isPlainRecord(last.change) || last.change.actionId !== item.actionId)) return `${path}.actionId`
  }
  return findInvalidRecordPath(records, recordedIds, `${root}.records`)
}
