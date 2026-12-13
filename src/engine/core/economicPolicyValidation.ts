import { economicActionRules } from '../config/economicActions.ts'
import { utilityAiRules } from '../config/utilityAi.ts'
import { isFiniteInRange } from '../config/nationalUnits.ts'
import { economicActionIds, isStance } from '../model/economicPolicy.ts'
import { findInvalidRecordPath, isNonNegativeInteger, isPlainRecord } from '../model/jsonData.ts'

export function invalidEconomicPolicyPath(
  input: unknown, isPlayer: boolean, completed: number, path: string,
): string | null {
  const shape = findInvalidRecordPath(input, ['stanceTarget', 'stanceEffective', 'actions'], path)
  if (shape !== null || !isPlainRecord(input)) return shape ?? path
  if (!isStance(input.stanceTarget)) return `${path}.stanceTarget`
  if (!isFiniteInRange(input.stanceEffective, -1, 1)) return `${path}.stanceEffective`

  const actionsPath = `${path}.actions`
  const { actions } = input
  const actionsShape = findInvalidRecordPath(actions, economicActionIds, actionsPath)
  if (actionsShape !== null || !isPlainRecord(actions)) return actionsShape ?? actionsPath
  const npcMonths = new Set<number>()
  let total = 0
  for (const id of economicActionIds) {
    const timing = actions[id]
    const actionPath = `${actionsPath}.${id}`
    const timingShape = findInvalidRecordPath(timing, ['lastAcceptedMonth', 'acceptedCount'], actionPath)
    if (timingShape !== null || !isPlainRecord(timing)) return timingShape ?? actionPath
    const { lastAcceptedMonth, acceptedCount } = timing
    if (!isNonNegativeInteger(acceptedCount)) return `${actionPath}.acceptedCount`
    if (lastAcceptedMonth === null) {
      if (acceptedCount !== 0) return `${actionPath}.acceptedCount`
    } else {
      const quarterly = !isPlayer && (id === 'budget.set' || id === 'rate.set')
      const firstMonth = isPlayer ? 0 : quarterly ? utilityAiRules.budgetAndRateInterval : 1
      if (!isNonNegativeInteger(lastAcceptedMonth) || lastAcceptedMonth < firstMonth || lastAcceptedMonth > completed
        || (quarterly && lastAcceptedMonth % utilityAiRules.budgetAndRateInterval !== 0)) {
        return `${actionPath}.lastAcceptedMonth`
      }
      if (!isPlayer && npcMonths.has(lastAcceptedMonth)) return `${actionPath}.lastAcceptedMonth`
      npcMonths.add(lastAcceptedMonth)
      if (acceptedCount === 0 || acceptedCount > 1 + Math.floor((lastAcceptedMonth - firstMonth) / economicActionRules[id].cooldown)) {
        return `${actionPath}.acceptedCount`
      }
    }
    total += acceptedCount
    if (id === 'policy.stance' && acceptedCount === 0) {
      if (input.stanceTarget !== 0) return `${path}.stanceTarget`
      if (input.stanceEffective !== 0) return `${path}.stanceEffective`
    }
  }
  if (!isPlayer && total > completed) return actionsPath
  if (completed === 0 && input.stanceEffective !== 0) return `${path}.stanceEffective`
  return null
}
