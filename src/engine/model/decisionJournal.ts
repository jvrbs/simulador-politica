import type { BudgetAllocation, CountryNationalState } from './countryNationalState.ts'
import type { EconomicActionId, Stance } from './economicPolicy.ts'
import type { Governor, StrategicPriority } from './governor.ts'
import type { CountryId } from './world.ts'

export const decisionHistoryLimit = 60

type BudgetPolicy = BudgetAllocation & { authorizedBudgetRate: number }
export type DecisionChange =
  | { actionId: 'tax.set' | 'rate.set'; before: number; after: number }
  | { actionId: 'policy.stance'; before: Stance; after: Stance }
  | { actionId: 'budget.set'; before: BudgetPolicy; after: BudgetPolicy }

export interface DecisionReason {
  priority: StrategicPriority
  score: number
  urgency: number
  benefit: number
  affinity: number
  objective: number
  cost: number
}

export type DecisionActor =
  | { kind: 'player' }
  | { kind: 'governor'; governorId: Governor['id']; reason: DecisionReason }

export interface DecisionRecord {
  id: string
  day: number
  countryId: CountryId
  actor: DecisionActor
  change: DecisionChange
}

export interface LatestGovernorEvaluation {
  day: number
  governorId: Governor['id']
  priority: StrategicPriority
  actionId: EconomicActionId | null
  result: 'accepted' | 'kept' | 'rejected'
  score: number
  evaluatedCount: number
  eligibleCount: number
}

export interface DecisionJournal {
  records: Partial<Record<CountryId, readonly DecisionRecord[]>>
  latest: Partial<Record<CountryId, LatestGovernorEvaluation>>
}

export function countAcceptedDecisions(country: CountryNationalState): number {
  return Object.values(country.economicPolicy.actions).reduce((total, timing) => total + timing.acceptedCount, 0)
}

export function decisionId(countryId: CountryId, sequence: number): string {
  return `decision:${countryId}:${sequence}`
}

function budget(country: CountryNationalState): BudgetPolicy {
  const { authorizedBudgetRate, budgetAllocation } = country.publicFinances
  return { authorizedBudgetRate, ...budgetAllocation }
}

export function recordDecision(
  countryId: CountryId, day: number, actor: DecisionActor, actionId: EconomicActionId,
  previous: CountryNationalState, current: CountryNationalState,
): DecisionRecord {
  let change: DecisionChange
  switch (actionId) {
    case 'tax.set': change = { actionId, before: previous.publicFinances.taxRate, after: current.publicFinances.taxRate }; break
    case 'rate.set': change = { actionId, before: previous.publicFinances.policyRate, after: current.publicFinances.policyRate }; break
    case 'budget.set': change = { actionId, before: budget(previous), after: budget(current) }; break
    case 'policy.stance': change = { actionId, before: previous.economicPolicy.stanceTarget, after: current.economicPolicy.stanceTarget }
  }
  return { id: decisionId(countryId, countAcceptedDecisions(current)), day, countryId, actor, change }
}

export function appendDecision(previous: readonly DecisionRecord[] | undefined, decision: DecisionRecord): readonly DecisionRecord[] {
  return [...(previous?.slice(1 - decisionHistoryLimit) ?? []), decision]
}

export function copyDecisionJournal(journal: DecisionJournal): DecisionJournal {
  return {
    records: Object.fromEntries(Object.entries(journal.records).map(([id, records]) => [id, records?.map((record) => ({
      ...record,
      actor: record.actor.kind === 'player' ? { ...record.actor } : { ...record.actor, reason: { ...record.actor.reason } },
      change: record.change.actionId === 'budget.set'
        ? { ...record.change, before: { ...record.change.before }, after: { ...record.change.after } }
        : { ...record.change },
    }))])),
    latest: Object.fromEntries(Object.entries(journal.latest).map(([id, item]) => [id, item && { ...item }])),
  }
}
