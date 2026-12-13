import { assert, expect, it, vi } from 'vitest'
import { assessNeeds, initializeGovernors } from '../../src/engine/ai/governors.ts'
import * as turns from '../../src/engine/ai/turns.ts'
import { chooseAction, eligibleChoices, enumerateCandidates, evaluateGovernor, ideologicalAffinity, utility } from '../../src/engine/ai/utility.ts'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import type { GameEngine } from '../../src/engine/core/game.ts'
import type { EconomicActionId } from '../../src/engine/model/economicPolicy.ts'
import { createRandom } from '../../src/engine/random/random.ts'
import * as economic from '../../src/engine/systems/economicActions.ts'
import { closeMonth, closeMonthWithGovernors } from '../../src/engine/systems/monthlyClosing.ts'

const id = 'country:1'
const period = { year: 2030, month: 1 }
const choose = { type: 'choose-country', countryId: id } as const
const advance = (days: number) => ({ type: 'advance-days', days })

function game() {
  const created = createGame('0')
  assert(created.ok)
  return created.engine
}

function compareSetup() {
  const engine = game()
  const state = engine.exportState()
  const snapshot = engine.getSnapshot()
  const country = state.countryNationalStates[id]
  const governor = state.governors[id]
  assert(country && governor)
  const simulated = closeMonth(period, state.countryNationalStates, snapshot.countryTerritorialStats, state.config.balance)
  const closing = simulated.lastMonthlyClosing.countries[id]
  assert(closing)
  return { country, governor, closing, engine, state, snapshot }
}

it('gera identidades e perfis por país a partir de streams independentes', () => {
  const { state, snapshot, engine } = compareSetup()
  const second = game()
  const before = second.getSnapshot()
  expect(Object.keys(snapshot.governors)).toHaveLength(8)
  expect(before.governors).toEqual(snapshot.governors)
  expect(before.governors[id]).not.toBe(snapshot.governors[id])
  expect(Reflect.set(before.governors[id]?.decisionRng ?? {}, 'state', 123)).toBe(false)
  const { ['country:2']: omitted, ...other } = state.countryNationalStates
  assert(omitted)
  const regenerated = initializeGovernors(state.seed, other)
  expect(regenerated[id]).toEqual(before.governors[id])
  expect(regenerated[id]?.decisionRng).toEqual(createRandom(JSON.stringify(['governor-decisions', 1, '0', id])).getState())
  assert(engine.dispatch(choose).ok)
  expect(engine.getSnapshot().governors[id]).toBeUndefined()
  expect(snapshot.governors[id]).toBeDefined()
  expect(engine.getSnapshot().governors['country:2']).toBe(snapshot.governors['country:2'])
})

it('reproduz a utilidade 0,70 e desloca o peso de ideologia para urgência com pragmatismo', () => {
  expect(utility({ urgency: 0.8, benefit: 0.7, affinity: 0.6, objective: 0.5, cost: 0.2 }, 0.5)).toBeCloseTo(0.70, 14)
  const factors = { urgency: 1, benefit: 0.7, affinity: 0, objective: 0.5, cost: 0.2 }
  expect(utility(factors, 1) - utility(factors, 0)).toBeCloseTo(0.20, 14)
  expect(() => utility({ ...factors, cost: NaN }, 0.5)).toThrow(RangeError)
  expect(ideologicalAffinity({ economy: 100, welfare: -100 }, { economy: 1, welfare: -1 })).toBe(1)
  expect(ideologicalAffinity({ economy: 100, welfare: -100 }, { economy: -1, welfare: 1 })).toBe(0)
  expect(ideologicalAffinity({ economy: 100, welfare: -100 }, { economy: 0, welfare: 0 })).toBe(0.5)
})

it('filtra pelo piso de manter e 65%, ordena empates pelo ID e sorteia pelo cubo somente entre alternativas', () => {
  const random = { next: vi.fn(() => 0.75) }
  expect(chooseAction(eligibleChoices([{ id: 'low', score: 0.30 }], 0), random).id).toBe('keep')
  expect(random.next).not.toHaveBeenCalled()
  const pool = eligibleChoices([{ id: 'z', score: 0.70 }, { id: 'a', score: 0.70 }, { id: 'b', score: 0.52 }, { id: 'excluded', score: 0.45 }], 1)
  expect(pool.map(({ id }) => id)).toEqual(['a', 'z', 'b'])
  expect(chooseAction(pool, random).id).toBe('z')
  expect(random.next).toHaveBeenCalledTimes(1)
  expect(eligibleChoices([{ id: 'high', score: 0.62 }], 0).map(({ id }) => id)).toEqual(['high', 'keep'])
})

it('normaliza pressões observáveis, distingue alimento da ação e revisa prioridade no semestre', () => {
  const { country, governor, closing, state } = compareSetup()
  Object.assign(country.economy, { annualInflation: 20, unemployment: 10 })
  Object.assign(country.social, { health: 55, education: 55 })
  country.publicFinances.debt = 0
  closing.resources.food.coverage = 0.5
  governor.priority = 'jobs'
  const needs = assessNeeds(country, closing)
  expect(needs).toMatchObject({ prices: 1, jobs: 1 / 3, services: 0, food: 1 })
  expect(evaluateGovernor(governor, country, closing, 5, state.config.balance.fiscal).priority).toBe('jobs')
  const semester = evaluateGovernor(governor, country, closing, 6, state.config.balance.fiscal)
  expect(semester.priority).toBe('prices')
  expect(semester.evaluated.find(({ id }) => id === 'rate.increase')?.factors.objective).toBe(1)
})

it('avalia orçamento e juros no trimestre, preserva repartição e exclui candidatos em cooldown', () => {
  const { country, governor, closing, state } = compareSetup()
  Object.assign(country.economy, { annualInflation: 7, unemployment: 10 })
  Object.assign(country.publicFinances, { debt: 0, treasury: 60_000_000, taxRate: 0.30 })
  closing.fiscal.operatingPaid = closing.fiscal.authorizedOperating
  closing.fiscal.interestPaid = closing.fiscal.interestDue
  const fiscal = state.config.balance.fiscal
  expect(enumerateCandidates(country, closing, 2, fiscal).candidates.map(({ id }) => id))
    .not.toContain('budget.increase')
  expect(enumerateCandidates(country, closing, 3, fiscal).candidates).toContainEqual(expect.objectContaining({
    id: 'budget.increase', command: { type: 'economic-action', actionId: 'budget.set', payload: { authorizedBudgetRate: 0.24, economyBasisPoints: 2000 } },
  }))
  country.economicPolicy.actions['rate.set'] = { lastAcceptedMonth: 2, acceptedCount: 1 }
  const before = JSON.stringify({ country, governor, closing })
  const evaluation = evaluateGovernor(governor, country, closing, 3, fiscal)
  expect(evaluation.excluded).toContainEqual({ id: 'rate.increase', reason: 'action-cooldown' })
  expect(evaluation.evaluated.map(({ id }) => id)).not.toContain('rate.increase')
  expect(JSON.stringify({ country, governor, closing })).toBe(before)
  closing.fiscal.operatingPaid = 0
  expect(enumerateCandidates(country, closing, 3, fiscal).excluded).toContainEqual({ id: 'budget.increase', reason: 'funding-unavailable' })
})

it.each([
  { inflation: 4.4999, unemployment: 10, expected: ['rate.reduce'] },
  { inflation: 4.4999, unemployment: 9, expected: [] },
  { inflation: 4.5, unemployment: 10, expected: [] },
  { inflation: 5.25, unemployment: 10, expected: [] },
  { inflation: 5.5, unemployment: 10, expected: [] },
  { inflation: 5.5001, unemployment: 10, expected: ['rate.increase'] },
])('limita a direção dos juros da IA com inflação de $inflation e desemprego de $unemployment', ({ inflation, unemployment, expected }) => {
  const { country, closing, state } = compareSetup()
  Object.assign(country.economy, { annualInflation: inflation, unemployment })
  const { candidates } = enumerateCandidates(country, closing, 3, state.config.balance.fiscal)
  expect(candidates.filter(({ id }) => id.startsWith('rate.')).map(({ id }) => id)).toEqual(expected)
})

it('preserva os gatilhos de orientação e a disponibilidade pública de juros dentro da faixa da IA', () => {
  const { country, closing, state, engine } = compareSetup()
  Object.assign(country.economy, { annualInflation: 5.25, unemployment: 10 })
  const { candidates } = enumerateCandidates(country, closing, 3, state.config.balance.fiscal)
  expect(candidates.map(({ id }) => id)).toEqual(expect.arrayContaining(['stance.expand', 'stance.tighten']))
  const action = { type: 'economic-action', actionId: 'rate.set', payload: { policyRate: 6 } } as const
  expect(engine.dispatch(choose).ok).toBe(true)
  expect(engine.dispatch(action).ok).toBe(true)
  expect(engine.getSnapshot().countryNationalStates[id]?.publicFinances.policyRate).toBe(6)
})

it('prefere candidatos diferentes com ideologias opostas e o mesmo contexto e sorteio', () => {
  const { country, governor, closing, state } = compareSetup()
  Object.assign(country.economy, { unemployment: 9, annualInflation: 3 })
  Object.assign(country.publicFinances, { treasury: 60_000_000, debt: 0, taxRate: 0.30 })
  Object.assign(country.social, { health: 24, education: 25 })
  Object.assign(closing.fiscal, { revenue: closing.fiscal.operatingPaid + closing.fiscal.interestPaid + 1 })
  const fiscal = state.config.balance.fiscal
  const social = evaluateGovernor({ ...governor, economy: -100, welfare: 100, pragmatism: 0, priority: 'services' }, country, closing, 3, fiscal)
  const market = evaluateGovernor({ ...governor, economy: 100, welfare: -100, pragmatism: 0, priority: 'services' }, country, closing, 3, fiscal)
  const rng = { next: () => 0.02 }
  expect(chooseAction(social.eligible, rng).id).toBe('budget.increase')
  expect(chooseAction(market.eligible, rng).id).toBe('tax.reduce')
})

it('planeja sobre o fechamento comum e só aplica políticas estrangeiras ao próximo mês', () => {
  const engine = game()
  assert(engine.dispatch(choose).ok)
  const state = engine.exportState()
  const territory = engine.getSnapshot().countryTerritorialStats
  const staticMonth = closeMonth(period, state.countryNationalStates, territory, initialBalanceConfig)
  const internal = closeMonthWithGovernors(period, state, territory, initialBalanceConfig)
  expect(internal.diagnostics).toHaveLength(7)
  expect(internal.diagnostics[0]?.countryId).toBe('country:2')
  expect(internal.diagnostics.some((record) => record.result === 'accepted')).toBe(true)
  expect(internal.lastMonthlyClosing).toEqual(staticMonth.lastMonthlyClosing)
  expect(internal.countryNationalStates[id]).toEqual(staticMonth.countryNationalStates[id])
  assert(engine.dispatch(advance(30)).ok)
  const after = engine.exportState()
  expect(after).toMatchObject({
    day: 30, revision: 2, rngState: state.rngState, governors: internal.governors,
    countryNationalStates: internal.countryNationalStates,
  })
  const next = closeMonthWithGovernors({ year: 2030, month: 2 }, after, territory, initialBalanceConfig)
  const change = internal.diagnostics.find(({ result }) => result === 'accepted')
  assert(change)
  const command = change.evaluation.evaluated.find(({ id }) => id === change.selected)?.command
  assert(command)
  const { actionId } = command
  const last = next.lastMonthlyClosing.countries[change.countryId]
  assert(last)
  if (actionId === 'tax.set') expect(last.fiscal.opening.taxRate).toBe(command.payload.taxRate)
  if (actionId === 'policy.stance') expect(last.evolution.opening.stanceTarget).toBe(command.payload.target)
  expect(next.diagnostics[0]?.countryId).toBe('country:2')
  for (const diagnostic of next.diagnostics) {
    const country = next.countryNationalStates[diagnostic.countryId]
    assert(country)
    const accepted = Object.values(country.economicPolicy.actions).filter(({ lastAcceptedMonth }) => lastAcceptedMonth === 2)
    expect(accepted).toHaveLength(diagnostic.result === 'accepted' ? 1 : 0)
  }
  expect(engine.dispatch({ ...command, countryId: change.countryId })).toMatchObject({ ok: false, code: 'invalid-action-payload' })
})

it('ordena e rotaciona os países em todos os elencos e conserva o RNG quando manter é a única escolha', () => {
  const { engine, state, snapshot } = compareSetup()
  const reverse = {
    ...state,
    governors: Object.fromEntries(Object.entries(state.governors).reverse()),
    countryNationalStates: Object.fromEntries(Object.entries(state.countryNationalStates).reverse()),
  }
  const first = closeMonthWithGovernors(period, state, snapshot.countryTerritorialStats, initialBalanceConfig)
  const reordered = closeMonthWithGovernors(period, reverse, snapshot.countryTerritorialStats, initialBalanceConfig)
  expect(reordered).toEqual(first)
  expect(first.diagnostics.map(({ countryId }) => countryId)).toEqual(Object.keys(state.governors).sort())
  const feb = closeMonthWithGovernors({ year: 2030, month: 2 }, first, snapshot.countryTerritorialStats, initialBalanceConfig)
  expect(feb.diagnostics.at(0)?.countryId).toBe('country:2')
  expect(feb.diagnostics.at(-1)?.countryId).toBe(id)
  const only = { ...state, governors: { [id]: state.governors[id] } }
  const stable = only.countryNationalStates[id]
  assert(stable)
  Object.assign(stable.economy, { annualInflation: 3, unemployment: 4 })
  Object.assign(stable.publicFinances, { debt: 0, taxRate: 0.32 })
  const quiet = closeMonthWithGovernors(period, only, snapshot.countryTerritorialStats, initialBalanceConfig)
  expect(quiet.diagnostics).toMatchObject([{ selected: 'keep', result: 'kept' }])
  expect(quiet.governors[id]?.decisionRng).toEqual(state.governors[id]?.decisionRng)
  expect(engine.getSnapshot()).toBe(snapshot)
})

it('descarta decisões e PRNG dos NPCs se a fase de governo falhar no segundo mês do lote', () => {
  const engine = game()
  assert(engine.dispatch(choose).ok && engine.dispatch(advance(29)).ok)
  const before = engine.getSnapshot()
  const saved = engine.exportState()
  const run = turns.runGovernorTurns
  const spy = vi.spyOn(turns, 'runGovernorTurns')
    .mockImplementationOnce(run)
    .mockImplementationOnce(() => { throw new Error('Falha no segundo mês') })
  try {
    expect(() => engine.dispatch(advance(31))).toThrow('Falha no segundo mês')
    expect(spy).toHaveBeenCalledTimes(2)
    expect(engine.getSnapshot()).toBe(before)
    expect(engine.exportState()).toEqual(saved)
  } finally {
    spy.mockRestore()
  }
})

it('preserva cursores, políticas e os oito streams relevantes após lotes e várias restaurações', () => {
  const daily = game()
  let batch = game()
  for (const engine of [daily, batch]) assert(engine.dispatch(choose).ok)
  for (const end of [58, 181, 367]) {
    while (daily.getSnapshot().day < end) assert(daily.dispatch(advance(1)).ok)
    while (batch.getSnapshot().day < end) assert(batch.dispatch(advance(Math.min(31, end - batch.getSnapshot().day))).ok)
    const restored = restoreGame(JSON.parse(JSON.stringify(batch.exportState())))
    assert(restored.ok)
    batch = restored.engine
    const expected = daily.exportState()
    expect(batch.exportState()).toEqual({ ...expected, revision: batch.getSnapshot().revision })
  }
  const saved = batch.exportState()
  const npc = saved.governors['country:2']
  assert(npc)
  npc.lastDecisionMonth--
  expect(restoreGame(saved)).toMatchObject({ ok: false, path: '$.governors.country:2.lastDecisionMonth' })
  npc.lastDecisionMonth++
  npc.decisionRng.state = 2 ** 32
  expect(restoreGame(saved)).toMatchObject({ ok: false, path: '$.governors.country:2.decisionRng' })
})

it('valida marcadores de decisão interna sem incluir ações estrangeiras na revisão pública', () => {
  const engine: GameEngine = game()
  assert(engine.dispatch(choose).ok && engine.dispatch(advance(30)).ok)
  const state = engine.exportState()
  const country = Object.values(state.countryNationalStates).find((country) => country && Object.values(country.economicPolicy.actions)
    .some(({ acceptedCount }) => acceptedCount > 0))
  assert(country)
  const changed = Object.keys(country.economicPolicy.actions).find((key) =>
    country.economicPolicy.actions[key as EconomicActionId].acceptedCount > 0)
  assert(changed)
  expect(state.revision).toBe(2)
  expect(restoreGame(state).ok).toBe(true)
  const timing = country.economicPolicy.actions[changed as EconomicActionId]
  timing.lastAcceptedMonth = 0
  expect(restoreGame(state)).toMatchObject({ ok: false, path: expect.stringContaining('lastAcceptedMonth') })
})


it('revalida a escolha antes de aplicar e descarta a política e o sorteio se a ação for bloqueada', () => {
  const { state, snapshot } = compareSetup()
  const only = { [id]: state.governors[id] }
  const closing = closeMonth(period, state.countryNationalStates, snapshot.countryTerritorialStats, initialBalanceConfig)
  const fiscal = state.config.balance.fiscal
  const preview = turns.runGovernorTurns(closing.countryNationalStates, only, closing.lastMonthlyClosing, 1, fiscal)
  const planned = preview.diagnostics[0]
  assert(planned?.result === 'accepted')
  const command = planned.evaluation.evaluated.find(({ id }) => id === planned.selected)?.command
  assert(command)
  const prepare = economic.prepareGovernorEconomicAction
  let prepared = false
  const spy = vi.spyOn(economic, 'prepareGovernorEconomicAction').mockImplementation((...args) => {
    if (JSON.stringify(args[2]) === JSON.stringify(command)) {
      if (prepared) return { ok: false, code: 'action-cooldown', remainingMonths: 1, message: 'Ação indisponível após o planejamento.' }
      prepared = true
    }
    return prepare(...args)
  })
  try {
    const outcome = turns.runGovernorTurns(closing.countryNationalStates, only, closing.lastMonthlyClosing, 1, fiscal)
    expect(outcome.diagnostics).toMatchObject([{ result: 'rejected', rejection: 'action-cooldown' }])
    expect(outcome.countryNationalStates[id]).toBe(closing.countryNationalStates[id])
    expect(outcome.governors[id]?.decisionRng).toEqual(only[id]?.decisionRng)
    expect(() => turns.runGovernorTurns(outcome.countryNationalStates, outcome.governors, closing.lastMonthlyClosing, 1, fiscal))
      .toThrow('Ciclo de decisão')
  } finally {
    spy.mockRestore()
  }
})
