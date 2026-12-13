export const economicActionIds = Object.freeze(['tax.set', 'budget.set', 'rate.set', 'policy.stance'] as const)
export type EconomicActionId = typeof economicActionIds[number]
export type Stance = -1 | 0 | 1

export interface ActionTiming {
  lastAcceptedMonth: number | null
  acceptedCount: number
}

export interface EconomicPolicy {
  stanceTarget: Stance
  stanceEffective: number
  actions: Record<EconomicActionId, ActionTiming>
}

export function isStance(value: unknown): value is Stance {
  return value === -1 || Object.is(value, 0) || value === 1
}

export function initialEconomicPolicy(): EconomicPolicy {
  return {
    stanceTarget: 0,
    stanceEffective: 0,
    actions: {
      'tax.set': { lastAcceptedMonth: null, acceptedCount: 0 },
      'budget.set': { lastAcceptedMonth: null, acceptedCount: 0 },
      'rate.set': { lastAcceptedMonth: null, acceptedCount: 0 },
      'policy.stance': { lastAcceptedMonth: null, acceptedCount: 0 },
    },
  }
}

export function copyEconomicPolicy(policy: EconomicPolicy): EconomicPolicy {
  return {
    ...policy,
    actions: {
      'tax.set': { ...policy.actions['tax.set'] },
      'budget.set': { ...policy.actions['budget.set'] },
      'rate.set': { ...policy.actions['rate.set'] },
      'policy.stance': { ...policy.actions['policy.stance'] },
    },
  }
}
