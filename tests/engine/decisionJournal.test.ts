import { fullDecisionJournal } from "../fixtures/fullDecisionJournal.ts"
import { assert, expect, it, vi } from 'vitest'
import * as turns from '../../src/engine/ai/turns.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import type { GameEngine } from '../../src/engine/core/game.ts'
import { decisionHistoryLimit } from '../../src/engine/model/decisionJournal.ts'

const id = 'country:1'
const tax = (taxRate: number) => ({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate } } as const)
const rate = { type: 'economic-action', actionId: 'rate.set', payload: { policyRate: 3 } } as const
const stance = { type: 'economic-action', actionId: 'policy.stance', payload: { target: 1 } } as const
const days = (count: number) => ({ type: 'advance-days', days: count })

function setup() {
  const created = createGame('0')
  assert(created.ok)
  assert(created.engine.dispatch({ type: 'choose-country', countryId: id }).ok)
  return created.engine
}

function advance(engine: GameEngine, count: number) {
  for (let total = 0; total < count; total += 31) assert(engine.dispatch(days(Math.min(31, count - total))).ok)
}

it('ordena políticas do jogador no mesmo dia, preserva snapshots e ignora rejeições', () => {
  const engine = setup()
  const previous = engine.getSnapshot()
  assert(engine.dispatch(tax(0.30)).ok && engine.dispatch(rate).ok && engine.dispatch(stance).ok)
  const snapshot = engine.getSnapshot()
  expect(snapshot.decisionJournal.records[id]).toEqual([
    { id: 'decision:country:1:1', day: 0, countryId: id, actor: { kind: 'player' }, change: { actionId: 'tax.set', before: 0.25, after: 0.30 } },
    { id: 'decision:country:1:2', day: 0, countryId: id, actor: { kind: 'player' }, change: { actionId: 'rate.set', before: 5, after: 3 } },
    { id: 'decision:country:1:3', day: 0, countryId: id, actor: { kind: 'player' }, change: { actionId: 'policy.stance', before: 0, after: 1 } },
  ])
  expect(previous.decisionJournal.records[id]).toBeUndefined()
  expect(engine.dispatch(tax(0.31))).toMatchObject({ ok: false, code: 'action-cooldown' })
  expect(engine.getSnapshot()).toBe(snapshot)
  advance(engine, 10)
  expect(engine.getSnapshot().decisionJournal).toBe(snapshot.decisionJournal)
  expect(engine.getSnapshot().world).toBe(snapshot.world)
})

it('registra NPCs e a última avaliação de manter sem criar ação ou revisão extra', () => {
  const engine = setup()
  advance(engine, 30)
  const first = engine.getSnapshot()
  expect(first.revision).toBe(2)
  const separate = first.decisionJournal.latest
  expect(Object.keys(separate)).toHaveLength(7)
  expect(Object.values(separate).some((evaluation) => evaluation?.result === 'kept')).toBe(true)
  expect(first.decisionJournal.records['country:5']?.[0]).toMatchObject({
    day: 30, actor: { kind: 'governor', governorId: 'governor:country:5', reason: { priority: 'jobs', score: expect.any(Number) } },
  })
  expect(first.decisionJournal.records[id]).toBeUndefined()
  expect(separate[id]).toBeUndefined()
  advance(engine, 28)
  expect(engine.getSnapshot().decisionJournal.latest['country:5']?.day).toBe(58)
  expect(first.decisionJournal.latest['country:5']?.day).toBe(30)
  const restored = restoreGame(JSON.parse(JSON.stringify(engine.exportState())))
  assert(restored.ok)
  for (const item of [engine, restored.engine]) advance(item, 95)
  expect(restored.engine.exportState()).toEqual(engine.exportState())
})

it('retém só as 60 decisões mais recentes mantendo IDs e o histórico restaurável', () => {
  const engine = setup()
  for (let ordinal = 1; ordinal <= 65; ordinal++) {
    assert(engine.dispatch(tax(ordinal % 2 === 1 ? 0.30 : 0.25)).ok)
    if (ordinal !== 65) advance(engine, 93)
  }
  const records = engine.getSnapshot().decisionJournal.records[id]
  assert(records)
  expect(records).toHaveLength(decisionHistoryLimit)
  expect(records[0].id).toBe('decision:country:1:6')
  expect(records.at(-1)?.id).toBe('decision:country:1:65')
  const restored = restoreGame(engine.exportState())
  assert(restored.ok)
  expect(restored.engine.getSnapshot().decisionJournal).toEqual(engine.getSnapshot().decisionJournal)
})

it('rejeita ordinais, decisões retroativas e diagnósticos adulterados', () => {
  const engine = setup()
  assert(engine.dispatch(tax(0.29)).ok)
  advance(engine, 30)
  const state = engine.exportState()
  const decision = state.decisionJournal.records[id]?.[0]
  const evaluation = state.decisionJournal.latest['country:2']
  assert(decision && evaluation)
  const originalId = decision.id
  decision.id = 'outro'
  expect(restoreGame(state)).toMatchObject({ ok: false, path: '$.decisionJournal.records.country:1.0.id' })
  decision.id = originalId
  evaluation.day = 29
  expect(restoreGame(state)).toMatchObject({ ok: false, path: '$.decisionJournal.latest.country:2.day' })
  evaluation.day = 30
  if (decision.change.actionId !== 'tax.set') throw new Error('Decisão da fixture deveria ser tributária.')
  decision.change.after = 0.30
  expect(restoreGame(state)).toMatchObject({ ok: false, path: '$.decisionJournal.records.country:1' })
})

it('descarta o histórico novo quando a segunda decisão mensal falha no mesmo lote', () => {
  const engine = setup()
  assert(engine.dispatch(tax(0.29)).ok && engine.dispatch(days(29)).ok)
  const before = engine.getSnapshot()
  const mock = vi.spyOn(turns, 'runGovernorTurns').mockImplementationOnce(turns.runGovernorTurns)
    .mockImplementationOnce(() => { throw new Error('Falha na segunda avaliação') })
  try {
    expect(() => engine.dispatch(days(31))).toThrow('Falha na segunda avaliação')
    expect(engine.getSnapshot().decisionJournal).toBe(before.decisionJournal)
    expect(engine.getSnapshot().revision).toBe(before.revision)
  } finally {
    mock.mockRestore()
  }
})


it('rejeita duas decisões históricas no mesmo cooldown mesmo com o último marcador legítimo', () => {
  const engine = setup()
  assert(engine.dispatch(tax(0.30)).ok)
  advance(engine, 93)
  assert(engine.dispatch(tax(0.25)).ok)
  advance(engine, 93)
  assert(engine.dispatch(tax(0.30)).ok)
  const state = engine.exportState()
  expect(restoreGame(state).ok).toBe(true)
  const second = state.decisionJournal.records[id]?.[1]
  assert(second)
  second.day = state.day - 30
  expect(restoreGame(state)).toMatchObject({ ok: false, path: '$.decisionJournal.records.country:1.2.day' })
})

it('satura os oito países, preserva os ordinais e continua após múltiplas restaurações e mudança de lote', () => {
  const filled = fullDecisionJournal()
  const history = Object.values(filled.decisionJournal.records)
  expect(history.map((records) => records?.length)).toEqual(Array(8).fill(60))
  for (const [countryId, records] of Object.entries(filled.decisionJournal.records)) {
    expect(records?.[0].id).toBe(`decision:${countryId}:3`)
    expect(records?.at(-1)?.id).toBe(`decision:${countryId}:62`)
  }
  const continuous = restoreGame(filled)
  let paused = restoreGame(JSON.parse(JSON.stringify(filled)))
  assert(continuous.ok && paused.ok)
  for (let span = 0; span < 3; span++) {
    advance(continuous.engine, 93)
    for (let i = 0; i < 93; i++) assert(paused.engine.dispatch(days(1)).ok)
    assert(continuous.engine.dispatch(tax(span % 2 === 0 ? 0.27 : 0.25)).ok)
    assert(paused.engine.dispatch(tax(span % 2 === 0 ? 0.27 : 0.25)).ok)
    paused = restoreGame(JSON.parse(JSON.stringify(paused.engine.exportState())))
    assert(paused.ok)
  }
  expect(paused.engine.exportState()).toEqual({ ...continuous.engine.exportState(), revision: paused.engine.getSnapshot().revision })
})
