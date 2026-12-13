import { assert, expect, it, vi } from 'vitest'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { dateToDay } from '../../src/engine/core/calendar.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import type { GameEngine } from '../../src/engine/core/game.ts'
import { validateGameState } from '../../src/engine/core/gameStateValidation.ts'
import { getEconomicActionAvailability } from '../../src/engine/systems/economicActions.ts'
import type { EconomicActionCommand } from '../../src/engine/systems/economicActions.ts'

const id = 'country:1'
const choose = { type: 'choose-country', countryId: id } as const
const tax = (taxRate: number): EconomicActionCommand => ({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate } })
const rate = (policyRate: number): EconomicActionCommand => ({ type: 'economic-action', actionId: 'rate.set', payload: { policyRate } })
const budget = (authorizedBudgetRate: number, economyBasisPoints = 2_000): EconomicActionCommand => ({
  type: 'economic-action', actionId: 'budget.set', payload: { authorizedBudgetRate, economyBasisPoints },
})
const stance = (target: -1 | 0 | 1): EconomicActionCommand => ({ type: 'economic-action', actionId: 'policy.stance', payload: { target } })

function game(selected = true, rates: Partial<Pick<typeof initialBalanceConfig.economy, 'taxRate' | 'policyRate' | 'authorizedBudgetRate'>> = {}) {
  const created = createGame('0', { balance: { ...initialBalanceConfig, economy: { ...initialBalanceConfig.economy, ...rates } } })
  assert(created.ok)
  if (selected) assert(created.engine.dispatch(choose).ok)
  return created.engine
}

function advanceTo(engine: GameEngine, day: number, batch = 31) {
  while (engine.getSnapshot().day < day) {
    const days = Math.min(batch, day - engine.getSnapshot().day)
    assert(engine.dispatch({ type: 'advance-days', days }).ok)
  }
}

function player(engine: GameEngine) {
  const country = engine.getSnapshot().countryNationalStates[id]
  assert(country)
  return country
}

it('aceita as quatro ações no dia zero, altera só a nação escolhida e preserva snapshots e RNG', () => {
  const engine = game()
  const before = engine.getSnapshot()
  const rng = engine.exportState().rngState
  const actions = [tax(0.1 + 0.2), budget(0.26, 1_245), rate(7), stance(1)]
  for (const [index, command] of actions.entries()) {
    expect(getEconomicActionAvailability(engine.getSnapshot(), command)).toEqual({ ok: true })
    expect(engine.dispatch(command)).toEqual({ ok: true, revision: index + 2, events: [] })
  }
  const after = engine.getSnapshot()
  const state = player(engine)
  expect(after).toMatchObject({ day: 0, revision: 5, lastMonthlyClosing: null })
  expect(after.world).toBe(before.world)
  expect(after.countryNationalStates['country:2']).toBe(before.countryNationalStates['country:2'])
  expect(state.publicFinances).toMatchObject({
    taxRate: 0.30, authorizedBudgetRate: 0.26, policyRate: 7,
    budgetAllocation: { economy: 0.1245, social: 0.4255, maintenance: 0.45 },
    socialAllocation: { health: 0.45, education: 0.45, welfare: 0.10 },
  })
  expect(state.publicFinances.treasury).toBe(before.countryNationalStates[id]?.publicFinances.treasury)
  expect(state.publicFinances.debt).toBe(before.countryNationalStates[id]?.publicFinances.debt)
  expect(state.economicPolicy).toMatchObject({ stanceTarget: 1, stanceEffective: 0 })
  expect(before.countryNationalStates[id]?.publicFinances.taxRate).toBe(0.25)
  expect(Reflect.set(state.economicPolicy.actions['tax.set'], 'lastAcceptedMonth', 19)).toBe(false)
  expect(engine.exportState()).toMatchObject({ rngState: rng, config: { balance: { fiscal: { serviceFundingReferenceBudgetRate: 0.24 } } } })
  expect(validateGameState(engine.exportState()).ok).toBe(true)
})

it.each([
  [tax(0.05), { taxRate: 0.10 }],
  [tax(0.50), { taxRate: 0.45 }],
  [budget(0.08, 0), { authorizedBudgetRate: 0.12 }],
  [budget(0.40, 5_500), { authorizedBudgetRate: 0.36 }],
  [rate(0), { policyRate: 2 }],
  [rate(20), { policyRate: 18 }],
] as const)('aceita os extremos documentados e a maior mudança permitida de %j', (command, initial) => {
  const engine = game(true, initial)
  expect(engine.dispatch(command).ok).toBe(true)
})

it.each([
  [tax(0.04), 'action-out-of-range'], [tax(0.51), 'action-out-of-range'], [tax(0.251), 'action-invalid-increment'],
  [tax(0.31), 'action-change-too-large'], [tax(0.25), 'action-no-change'],
  [rate(NaN), 'action-out-of-range'], [rate(20.5), 'action-out-of-range'], [rate(5.25), 'action-invalid-increment'],
  [rate(7.5), 'action-change-too-large'], [rate(5), 'action-no-change'],
  [budget(0.07), 'action-out-of-range'], [budget(0.41), 'action-out-of-range'], [budget(0.26001), 'action-change-too-large'],
  [budget(0.23, -1), 'invalid-action-payload'], [budget(0.23, 2_000.5), 'invalid-action-payload'],
  [budget(0.23, 5_501), 'invalid-action-payload'], [budget(0.23, Infinity), 'invalid-action-payload'],
  [budget(0.22), 'action-no-change'], [stance(0), 'action-no-change'],
  [{ ...stance(1), payload: { target: 0.5 } }, 'action-out-of-range'],
  [{ ...tax(0.26), payload: {} }, 'invalid-action-payload'],
  [{ ...tax(0.26), payload: { taxRate: 0.26, countryId: 'country:2' } }, 'invalid-action-payload'],
  [{ ...tax(0.26), countryId: 'country:2' }, 'invalid-action-payload'],
  [{ ...tax(0.26), actor: { countryId: 'country:2', role: 'npc' } }, 'invalid-action-payload'],
  [{ ...budget(0.23), payload: { authorizedBudgetRate: 0.23, economyBasisPoints: 2_000, maintenance: 0 } }, 'invalid-action-payload'],
  [{ ...tax(0.26), actionId: 'social.allocate' }, 'unknown-action'],
  [{ ...tax(0.26), actionId: 'constructor' }, 'unknown-action'],
] as const)('rejeita %j com %s na consulta e na execução, sem qualquer transição', (command, code) => {
  const engine = game()
  const before = engine.getSnapshot()
  const exported = engine.exportState()
  const availability = getEconomicActionAvailability(before, command)
  expect(availability).toMatchObject({ ok: false, code, message: expect.any(String) })
  expect(engine.dispatch(command)).toEqual({ ...availability, revision: 1 })
  expect(engine.getSnapshot()).toBe(before)
  expect(engine.exportState()).toEqual(exported)
})

it('rejeita antes da escolha, diagnostica país ausente e ignora getters no payload', () => {
  const engine = game(false)
  const before = engine.getSnapshot()
  expect(engine.dispatch(tax(0.28))).toMatchObject({ ok: false, code: 'action-no-authority', revision: 0 })
  expect(getEconomicActionAvailability({ ...before, selectedPlayerCountryId: 'country:999' }, tax(0.28)))
    .toMatchObject({ ok: false, code: 'country-not-found' })
  const getter = vi.fn(() => 0.28)
  const payload = Object.defineProperty({}, 'taxRate', { get: getter, enumerable: true })
  expect(engine.dispatch({ ...tax(0.28), payload })).toMatchObject({ ok: false, code: 'invalid-action-payload' })
  expect(getter).not.toHaveBeenCalled()
  expect(engine.getSnapshot()).toBe(before)
})

it('desbloqueia após 3 ou 6 fechamentos completos, independentemente da ação e do dia da decisão', () => {
  const engine = game()
  assert(engine.dispatch(tax(0.29)).ok)
  assert(engine.dispatch(stance(-1)).ok)
  advanceTo(engine, 30)
  assert(engine.dispatch(budget(0.22, 0)).ok)
  expect(player(engine).publicFinances.budgetAllocation).toEqual({ economy: 0, social: 0.55, maintenance: 0.45 })
  expect(player(engine).economicPolicy.stanceEffective).toBe(-0.25)

  const march = dateToDay({ year: 2030, month: 3, day: 31 })
  advanceTo(engine, march - 1)
  expect(getEconomicActionAvailability(engine.getSnapshot(), tax(0.30))).toMatchObject({ code: 'action-cooldown', remainingMonths: 1 })
  advanceTo(engine, march)
  expect(engine.dispatch(tax(0.30)).ok).toBe(true)
  expect(getEconomicActionAvailability(engine.getSnapshot(), budget(0.21))).toMatchObject({ code: 'action-cooldown', remainingMonths: 1 })
  const april = dateToDay({ year: 2030, month: 4, day: 30 })
  advanceTo(engine, april)
  expect(engine.dispatch(budget(0.21)).ok).toBe(true)
  expect(engine.dispatch(rate(6.5)).ok).toBe(true)
  const june = dateToDay({ year: 2030, month: 6, day: 30 })
  advanceTo(engine, june - 1)
  expect(getEconomicActionAvailability(engine.getSnapshot(), stance(1))).toMatchObject({ code: 'action-cooldown', remainingMonths: 1 })
  advanceTo(engine, june)
  assert(engine.dispatch(stance(1)).ok)
  const effective = player(engine).economicPolicy.stanceEffective
  const july = dateToDay({ year: 2030, month: 7, day: 31 })
  advanceTo(engine, july)
  expect(player(engine).economicPolicy.stanceEffective).toBeCloseTo(effective + 0.30, 14)
  expect(validateGameState(engine.exportState()).ok).toBe(true)
})

it('executa política e orçamento somente a partir da abertura seguinte e conserva a contabilidade', () => {
  const control = game()
  const changed = game()
  const noEconomy = game()
  const noEconomyControl = game()
  for (const engine of [control, changed, noEconomy, noEconomyControl]) advanceTo(engine, 29)
  assert(changed.dispatch(stance(1)).ok)
  assert(noEconomy.dispatch(stance(1)).ok)
  for (const engine of [noEconomy, noEconomyControl]) assert(engine.dispatch(budget(0.22, 0)).ok)
  for (const engine of [control, changed, noEconomy, noEconomyControl]) advanceTo(engine, 30)

  const first = changed.getSnapshot().lastMonthlyClosing
  const baseline = control.getSnapshot().lastMonthlyClosing?.countries[id]
  const paid = first?.countries[id]?.fiscal
  assert(first && paid && baseline)
  expect(paid).toEqual(baseline.fiscal)
  expect(paid.serviceFunding.economy).toBeCloseTo(0.22 / 0.24, 5)
  expect(player(changed).economicPolicy.stanceEffective).toBe(0.25)
  const deltaGrowth = 0.25 * 1.44 * 0.25 * paid.serviceFunding.economy
  expect(player(changed).economy.annualGrowth - player(control).economy.annualGrowth).toBeCloseTo(deltaGrowth, 10)
  expect(player(changed).economy.annualInflation - player(control).economy.annualInflation)
    .toBeCloseTo(0.25 * (1.7 * 0.25 * paid.serviceFunding.economy + 0.45 * deltaGrowth), 10)
  expect(player(noEconomy).economicPolicy.stanceEffective).toBe(0.25)
  expect(player(noEconomy).economy).toEqual(player(noEconomyControl).economy)
  expect(player(noEconomy).publicFinances).toEqual(player(noEconomyControl).publicFinances)

  assert(changed.dispatch(tax(0.30)).ok)
  assert(changed.dispatch(budget(0.24, 1_800)).ok)
  assert(changed.dispatch(rate(6.5)).ok)
  expect(changed.getSnapshot().lastMonthlyClosing).toBe(first)
  expect(validateGameState(changed.exportState()).ok).toBe(true)
  advanceTo(changed, 58)
  const next = changed.getSnapshot().lastMonthlyClosing?.countries[id]
  expect(next?.fiscal.opening).toMatchObject({ taxRate: 0.30, authorizedBudgetRate: 0.24, budgetAllocation: { economy: 0.18 } })
  expect(next?.evolution.opening).toMatchObject({ policyRate: 6.5, stanceTarget: 1, stanceEffective: 0.25 })
  expect(first.countries[id]?.fiscal.opening).toMatchObject({ taxRate: 0.25, authorizedBudgetRate: 0.22 })
})

it('restaura decisões pendentes e em cooldown e mantém lotes e dias avulsos economicamente equivalentes', () => {
  const reference = game()
  for (const command of [tax(0.30), budget(0.24), rate(3), stance(1)]) assert(reference.dispatch(command).ok)
  const pending = reference.exportState()
  const reopened = restoreGame(JSON.parse(JSON.stringify(pending)))
  assert(reopened.ok)
  advanceTo(reference, 59, 1)
  advanceTo(reopened.engine, 59)
  const mid = restoreGame(reopened.engine.exportState())
  assert(mid.ok)
  expect(getEconomicActionAvailability(mid.engine.getSnapshot(), tax(0.31))).toMatchObject({ code: 'action-cooldown', remainingMonths: 1 })
  expect(getEconomicActionAvailability(mid.engine.getSnapshot(), stance(-1))).toMatchObject({ code: 'action-cooldown', remainingMonths: 4 })
  for (const engine of [reference, mid.engine]) {
    advanceTo(engine, 89, engine === reference ? 1 : 31)
    assert(engine.dispatch(tax(0.31)).ok)
    advanceTo(engine, 220, engine === reference ? 1 : 31)
    assert(engine.dispatch(stance(0)).ok)
    advanceTo(engine, 280, engine === reference ? 1 : 31)
  }
  const { revision, ...expected } = reference.exportState()
  const { revision: batchRevision, ...actual } = mid.engine.exportState()
  expect(revision).toBeGreaterThan(batchRevision)
  expect(actual).toEqual(expected)
  expect(actual.rngState).toEqual(pending.rngState)
})

it('rejeita save com cooldown futuro, quantidade impossível, orientação inválida ou revisão incompatível', () => {
  const engine = game()
  assert(engine.dispatch(tax(0.26)).ok)
  assert(engine.dispatch(stance(1)).ok)
  const state = engine.exportState()
  const country = state.countryNationalStates[id]
  const foreign = state.countryNationalStates['country:2']
  assert(country && foreign)
  const timing = country.economicPolicy.actions['tax.set']
  expect(validateGameState({ ...state, revision: state.revision + 1 })).toMatchObject({ ok: false, path: '$.revision' })
  timing.lastAcceptedMonth = 1
  expect(validateGameState(state)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:1.economicPolicy.actions.tax.set.lastAcceptedMonth' })
  timing.lastAcceptedMonth = 0
  timing.acceptedCount = 2
  expect(validateGameState(state)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:1.economicPolicy.actions.tax.set.acceptedCount' })
  timing.acceptedCount = 1
  foreign.economicPolicy.actions['tax.set'] = { ...timing }
  expect(validateGameState(state)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:2.economicPolicy.actions.tax.set.lastAcceptedMonth' })
  foreign.economicPolicy.actions['tax.set'] = { lastAcceptedMonth: null, acceptedCount: 0 }
  country.economicPolicy.stanceEffective = 0.25
  expect(validateGameState(state)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:1.economicPolicy.stanceEffective' })
})

it('mantém o contexto de política histórica após trocar o alvo e rejeita adulterações na abertura', () => {
  const engine = game()
  assert(engine.dispatch(stance(1)).ok)
  advanceTo(engine, dateToDay({ year: 2030, month: 6, day: 30 }))
  assert(engine.dispatch(stance(-1)).ok)
  const state = engine.exportState()
  const opening = state.lastMonthlyClosing?.countries[id]?.evolution.opening
  assert(opening)
  expect(opening.stanceTarget).toBe(1)
  expect(validateGameState(state).ok).toBe(true)
  opening.stanceTarget = -1
  expect(validateGameState(state)).toMatchObject({
    ok: false, path: '$.lastMonthlyClosing.countries.country:1.evolution.opening.stanceEffective',
  })
})

it('limita o efeito da orientação a 100% do financiamento de referência e separa juros de política dos juros da dívida', () => {
  const control = game()
  const stimulus = game()
  const highRate = game()
  for (const engine of [control, stimulus, highRate]) assert(engine.dispatch(budget(0.22, 5_500)).ok)
  assert(stimulus.dispatch(stance(1)).ok)
  assert(highRate.dispatch(rate(7)).ok)
  for (const engine of [control, stimulus, highRate]) advanceTo(engine, 30)
  const ledger = (engine: GameEngine) => engine.getSnapshot().lastMonthlyClosing?.countries[id]?.fiscal
  expect(ledger(stimulus)?.serviceFunding.economy).toBeGreaterThan(1)
  expect(ledger(stimulus)).toEqual(ledger(control))
  expect(ledger(highRate)).toEqual(ledger(control))
  expect(player(stimulus).economy.annualGrowth - player(control).economy.annualGrowth).toBeCloseTo(0.25 * 1.44 * 0.25, 12)
  expect(player(highRate).economy.annualInflation).toBeLessThan(player(control).economy.annualInflation)
})
