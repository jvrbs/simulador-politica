import type { RandomState } from '../random/random.ts'
import type { CountryId } from './world.ts'

export const strategicPriorities = Object.freeze(['fiscal', 'prices', 'jobs', 'services'] as const)
export type StrategicPriority = typeof strategicPriorities[number]

export interface Governor {
  id: `governor:${CountryId}`
  countryId: CountryId
  name: string
  // Economia: intervenção (-) / mercado (+). Bem-estar: menor (-) / maior (+) provisão.
  economy: number
  welfare: number
  pragmatism: number
  priority: StrategicPriority
  lastDecisionMonth: number
  decisionRng: RandomState
}

export type Governors = Partial<Record<CountryId, Governor>>

export function copyGovernors(governors: Governors): Governors {
  return Object.fromEntries(Object.entries(governors).map(([id, governor]) =>
    [id, governor && { ...governor, decisionRng: { ...governor.decisionRng } }]))
}
