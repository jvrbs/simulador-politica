import { allocationBasis, economicActionRules, maintenanceBasisPoints } from '../config/economicActions.ts'
import { isFiniteInRange } from '../config/nationalUnits.ts'
import { completedEconomicMonths } from '../core/calendar.ts'
import type { CountryNationalState } from '../model/countryNationalState.ts'
import { economicActionIds, isStance } from '../model/economicPolicy.ts'
import type { EconomicActionId, EconomicPolicy, Stance } from '../model/economicPolicy.ts'
import type { GameSnapshot } from '../model/game.ts'
import { findInvalidRecordPath, getOwnDataField, isNonNegativeInteger, isPlainRecord } from '../model/jsonData.ts'
import type { CountryId } from '../model/world.ts'

interface ActionPayloads {
  'tax.set': { readonly taxRate: number }
  'budget.set': { readonly authorizedBudgetRate: number; readonly economyBasisPoints: number }
  'rate.set': { readonly policyRate: number }
  'policy.stance': { readonly target: Stance }
}

export type EconomicActionCommand = {
  [Id in EconomicActionId]: {
    readonly type: 'economic-action'
    readonly actionId: Id
    readonly payload: ActionPayloads[Id]
  }
}[EconomicActionId]

type RejectCode = 'unknown-action' | 'invalid-action-payload' | 'action-out-of-range' | 'action-invalid-increment'
  | 'action-change-too-large' | 'action-no-authority' | 'country-not-found' | 'action-cooldown' | 'action-no-change'

type ActionFailure = { readonly ok: false; readonly message: string }
  & ({ readonly code: 'action-cooldown'; readonly remainingMonths: number }
    | { readonly code: Exclude<RejectCode, 'action-cooldown'> })
type Available = { readonly ok: true }
export type EconomicActionAvailability = Available | ActionFailure

type ActionEffect = Pick<CountryNationalState, 'publicFinances' | 'economicPolicy'>
type EffectResult = { readonly ok: true; readonly effect: ActionEffect } | ActionFailure
type ActionContext = Pick<GameSnapshot, 'day' | 'selectedPlayerCountryId' | 'countryNationalStates' | 'world'>
type PreparedAction = { readonly ok: true; readonly countryId: CountryId; readonly actionId: EconomicActionId; readonly country: CountryNationalState } | ActionFailure
type Definition<Id extends EconomicActionId> = {
  readonly fields: readonly (keyof ActionPayloads[Id])[]
  // eslint-disable-next-line no-unused-vars -- Parâmetros do efeito no contrato TypeScript.
  apply(country: ActionEffect, payload: Record<string, unknown>): EffectResult
}

// Margem exclusiva para ruído binário ao comparar limites e grades decimais.
const decimalTolerance = 8 * Number.EPSILON

function reject(code: Exclude<RejectCode, 'action-cooldown'>, message: string): ActionFailure {
  return { ok: false, code, message }
}

function setScalar(
  country: ActionEffect, field: 'taxRate' | 'policyRate', requested: unknown,
  rules: { min: number; max: number; stepsPerUnit: number; maxChange: number },
): EffectResult {
  if (!isFiniteInRange(requested, rules.min, rules.max)) return reject('action-out-of-range', 'Taxa fora do intervalo permitido.')
  const rate = Math.round(requested * rules.stepsPerUnit) / rules.stepsPerUnit
  if (Math.abs(requested - rate) > decimalTolerance) return reject('action-invalid-increment', 'A taxa deve respeitar o incremento da ação.')
  const change = Math.abs(rate - country.publicFinances[field])
  if (change <= decimalTolerance) return reject('action-no-change', 'A decisão manteria a taxa vigente.')
  if (change - rules.maxChange > decimalTolerance) return reject('action-change-too-large', 'A alteração da taxa excede o limite por decisão.')
  return { ok: true, effect: { ...country, publicFinances: { ...country.publicFinances, [field]: rate } } }
}

const remainingBasisPoints = allocationBasis - maintenanceBasisPoints

const catalog = {
  'tax.set': {
    fields: ['taxRate'],
    apply: (country, payload) => setScalar(country, 'taxRate', payload.taxRate, economicActionRules['tax.set']),
  },
  'budget.set': {
    fields: ['authorizedBudgetRate', 'economyBasisPoints'],
    apply(country, { authorizedBudgetRate, economyBasisPoints }) {
      const { min, max, maxChange } = economicActionRules['budget.set']
      if (!isFiniteInRange(authorizedBudgetRate, min, max)) return reject('action-out-of-range', 'Orçamento fora do intervalo permitido.')
      if (!isNonNegativeInteger(economyBasisPoints) || economyBasisPoints > remainingBasisPoints) {
        return reject('invalid-action-payload', `Informe a parcela da economia em pontos-base inteiros de 0 a ${remainingBasisPoints}.`)
      }
      const previousRate = country.publicFinances.authorizedBudgetRate
      const change = Math.abs(authorizedBudgetRate - previousRate)
      if (change - maxChange > decimalTolerance) return reject('action-change-too-large', 'A alteração do orçamento excede o limite por decisão.')
      const budgetAllocation = {
        economy: economyBasisPoints / allocationBasis,
        social: (remainingBasisPoints - economyBasisPoints) / allocationBasis,
        maintenance: maintenanceBasisPoints / allocationBasis,
      }
      const previous = country.publicFinances.budgetAllocation
      if (change <= decimalTolerance && previous.economy === budgetAllocation.economy
        && previous.social === budgetAllocation.social && previous.maintenance === budgetAllocation.maintenance) {
        return reject('action-no-change', 'A decisão manteria o orçamento e a repartição vigentes.')
      }
      const nextRate = change <= decimalTolerance ? previousRate : authorizedBudgetRate
      return {
        ok: true,
        effect: { ...country, publicFinances: { ...country.publicFinances, authorizedBudgetRate: nextRate, budgetAllocation } },
      }
    },
  },
  'rate.set': {
    fields: ['policyRate'],
    apply: (country, payload) => setScalar(country, 'policyRate', payload.policyRate, economicActionRules['rate.set']),
  },
  'policy.stance': {
    fields: ['target'],
    apply(country, { target }) {
      if (!isStance(target)) return reject('action-out-of-range', 'A orientação deve ser -1, 0 ou +1.')
      if (target === country.economicPolicy.stanceTarget) return reject('action-no-change', 'A decisão manteria a orientação desejada.')
      return { ok: true, effect: { ...country, economicPolicy: { ...country.economicPolicy, stanceTarget: target } } }
    },
  },
} satisfies { [Id in EconomicActionId]: Definition<Id> }

function isActionId(value: unknown): value is EconomicActionId {
  return typeof value === 'string' && Object.hasOwn(catalog, value)
}

function remainingCooldown(country: ActionEffect, id: EconomicActionId, completed: number): number {
  const { lastAcceptedMonth } = country.economicPolicy.actions[id]
  return lastAcceptedMonth === null ? 0 : Math.max(0, lastAcceptedMonth + economicActionRules[id].cooldown - completed)
}

export function getEconomicActionCooldowns(day: number, country: ActionEffect): ReadonlyArray<{ id: EconomicActionId; remainingMonths: number }> {
  const completed = completedEconomicMonths(day)
  return economicActionIds.map((id) => ({ id, remainingMonths: remainingCooldown(country, id, completed) }))
}

// Recebe um país cuja autoridade foi resolvida pelo motor, separada do payload público.
function validateForCountry(
  country: CountryNationalState, id: EconomicActionId, payload: Record<string, unknown>, completed: number,
): EffectResult {
  const remainingMonths = remainingCooldown(country, id, completed)
  if (remainingMonths > 0) {
    return { ok: false, code: 'action-cooldown', remainingMonths, message: `Aguarde ${remainingMonths} fechamento(s) mensal(is).` }
  }
  const { publicFinances, economicPolicy } = country
  return catalog[id].apply({ publicFinances, economicPolicy }, payload)
}

function readAction(command: unknown) {
  if (!isPlainRecord(command) || findInvalidRecordPath(command, ['type', 'actionId', 'payload'], '$') !== null
    || getOwnDataField(command, 'type') !== 'economic-action') {
    return reject('invalid-action-payload', 'Informe somente o tipo, o ID da ação e o payload.')
  }
  const { actionId, payload } = command
  if (!isActionId(actionId)) return reject('unknown-action', 'Ação econômica desconhecida.')
  if (!isPlainRecord(payload) || findInvalidRecordPath(payload, catalog[actionId].fields, '$.payload') !== null) {
    return reject('invalid-action-payload', 'Os campos do payload não correspondem à ação.')
  }
  return { ok: true, actionId, payload } as const
}

function validatePlayerAction(context: ActionContext, command: unknown) {
  const request = readAction(command)
  if (!request.ok) return request
  const countryId = context.selectedPlayerCountryId
  if (countryId === null) return reject('action-no-authority', 'Escolha uma nação antes de tomar decisões econômicas.')
  const country = context.countryNationalStates[countryId]
  if (!Object.hasOwn(context.world.countries, countryId) || !country) return reject('country-not-found', 'A nação escolhida não existe na partida.')
  return prepareAuthorizedAction(country, countryId, request, completedEconomicMonths(context.day))
}

export function getEconomicActionAvailability(snapshot: ActionContext, command: unknown): EconomicActionAvailability {
  const result = validatePlayerAction(snapshot, command)
  return result.ok ? { ok: true } : result
}

export function preparePlayerEconomicAction(state: ActionContext, command: unknown): PreparedAction {
  return validatePlayerAction(state, command)
}

// Usado pelo ciclo interno após resolver o titular. Nenhum contexto entra pelo dispatch público.
export function prepareGovernorEconomicAction(
  country: CountryNationalState, countryId: CountryId, command: EconomicActionCommand, completed: number,
): PreparedAction {
  const request = readAction(command)
  return request.ok ? prepareAuthorizedAction(country, countryId, request, completed) : request
}

function prepareAuthorizedAction(
  country: CountryNationalState, countryId: CountryId,
  { actionId, payload }: Extract<ReturnType<typeof readAction>, { ok: true }>, completed: number,
): PreparedAction {
  const result = validateForCountry(country, actionId, payload, completed)
  if (!result.ok) return result
  const { effect } = result
  const policy: EconomicPolicy = effect.economicPolicy
  const timing = policy.actions[actionId]
  return {
    ok: true, countryId, actionId,
    country: {
      ...country, ...effect,
      economicPolicy: {
        ...policy,
        actions: { ...policy.actions, [actionId]: { lastAcceptedMonth: completed, acceptedCount: timing.acceptedCount + 1 } },
      },
    },
  }
}
