import { assert, expect, it, vi } from 'vitest'
import { createGame } from '../../src/engine/core/game.ts'
import type { GameEngine } from '../../src/engine/core/game.ts'

const chooseCountry = { type: 'choose-country', countryId: 'country:1' } as const

function newEngine() {
  const game = createGame('0')
  assert(game.ok)
  return game.engine
}

function advance(engine: GameEngine, days: number) {
  return engine.dispatch({ type: 'advance-days', days })
}

it('exige a escolha da nação e mantém data e RNG ao escolher', () => {
  const engine = newEngine()
  const before = engine.getSnapshot()
  const original = engine.exportState()

  expect(advance(engine, 1)).toMatchObject({ ok: false, code: 'country-not-chosen', revision: 0 })
  expect(engine.getSnapshot()).toBe(before)
  expect(engine.exportState()).toEqual(original)

  expect(engine.dispatch(chooseCountry)).toEqual({ ok: true, revision: 1, events: [] })
  expect(engine.getSnapshot()).toMatchObject({
    day: 0, date: { year: 2030, month: 1, day: 1 }, revision: 1, selectedPlayerCountryId: 'country:1',
  })
  delete original.governors['country:1']
  expect(engine.exportState()).toEqual({ ...original, revision: 1, selectedPlayerCountryId: 'country:1' })
})

it.each([
  [1, { year: 2030, month: 1, day: 2 }],
  [31, { year: 2030, month: 2, day: 1 }],
] as const)('avança %i dia(s) em uma revisão e preserva os snapshots anteriores', (days, date) => {
  const engine = newEngine()
  assert(engine.dispatch(chooseCountry).ok)
  const before = engine.getSnapshot()
  const original = engine.exportState()

  expect(advance(engine, days)).toEqual({ ok: true, revision: 2, events: [], daysAdvanced: days })
  const after = engine.getSnapshot()
  expect(after).not.toBe(before)
  expect(after).toMatchObject({ day: days, date, revision: 2, selectedPlayerCountryId: 'country:1' })
  expect(engine.getSnapshot()).toBe(after)
  expect(after.world).toBe(before.world)
  expect(after.countryTerritorialStats).toBe(before.countryTerritorialStats)
  expect(before).toMatchObject({ day: 0, date: { year: 2030, month: 1, day: 1 }, revision: 1 })

  expect(Reflect.set(after, 'day', 0)).toBe(false)
  expect(Reflect.set(after, 'date', before.date)).toBe(false)
  expect(Reflect.set(after.date, 'year', 2000)).toBe(false)
  expect(Reflect.deleteProperty(before.date, 'day')).toBe(false)
  expect(after.date).toEqual(date)

  const exported = engine.exportState()
  if (days === 1) {
    expect(exported).toEqual({ ...original, day: days, revision: 2 })
  } else {
    expect(exported).toMatchObject({ ...original, countryNationalStates: expect.any(Object), governors: expect.any(Object), decisionJournal: expect.any(Object), day: days, revision: 2, lastMonthlyClosing: { year: 2030, month: 1 } })
    expect(before.lastMonthlyClosing).toBeNull()
    expect(Object.values(exported.governors).map((governor) => governor?.lastDecisionMonth)).toEqual(Array(7).fill(1))
    expect(after.lastMonthlyClosing?.countries['country:1']?.fiscal.opening.treasury)
      .toBe(original.countryNationalStates['country:1']?.publicFinances.treasury)
  }
  expect(exported).not.toHaveProperty('date')
  expect(JSON.parse(JSON.stringify(exported))).toEqual(exported)
  exported.day = 0
  expect(engine.exportState().day).toBe(days)
  expect(engine.getSnapshot()).toBe(after)
})

it.each([32, 0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '1', 1n, true, null, undefined])(
  'rejeita a quantidade %s sem alterar tempo, revisão, RNG ou snapshot',
  (days) => {
    const engine = newEngine()
    assert(engine.dispatch(chooseCountry).ok)
    assert(advance(engine, 1).ok)
    const before = engine.getSnapshot()
    const state = engine.exportState()

    expect(engine.dispatch({ type: 'advance-days', days })).toEqual({
      ok: false, code: 'invalid-days', message: expect.any(String), revision: 2,
    })
    expect(engine.getSnapshot()).toBe(before)
    expect(engine.exportState()).toEqual(state)
  },
)

it('rejeita avanços incompletos ou com campos herdados ou acessores', () => {
  const engine = newEngine()
  assert(engine.dispatch(chooseCountry).ok)
  const before = engine.getSnapshot()
  const state = engine.exportState()
  const daysGetter = vi.fn(() => 1)
  const typeGetter = vi.fn(() => 'advance-days')
  const invalid: unknown[] = [
    { type: 'advance-days' },
    { days: 1 },
    [{ type: 'advance-days', days: 1 }],
    Object.assign(Object.create({ days: 1 }), { type: 'advance-days' }),
    Object.defineProperty({ type: 'advance-days' }, 'days', { get: daysGetter }),
    Object.defineProperty({ days: 1 }, 'type', { get: typeGetter }),
  ]

  for (const command of invalid) {
    expect(engine.dispatch(command)).toMatchObject({ ok: false, code: 'invalid-command', revision: 1 })
    expect(engine.getSnapshot()).toBe(before)
    expect(engine.exportState()).toEqual(state)
  }
  expect(daysGetter).not.toHaveBeenCalled()
  expect(typeGetter).not.toHaveBeenCalled()
})

it('reproduz o estado inteiro com a mesma seed e sequência de comandos', () => {
  const first = newEngine()
  const second = newEngine()

  for (const engine of [first, second]) {
    assert(engine.dispatch(chooseCountry).ok)
    assert(advance(engine, 31).ok)
    assert(advance(engine, 28).ok)
    assert(advance(engine, 1).ok)
  }

  expect(JSON.stringify(first.exportState())).toBe(JSON.stringify(second.exportState()))
  expect(first.getSnapshot()).toEqual(second.getSnapshot())
})

it('isola o tempo de cada partida e equivale um lote de 30 a 30 avanços unitários', () => {
  const batch = newEngine()
  const daily = newEngine()
  const originalRng = batch.exportState().rngState
  assert(batch.dispatch(chooseCountry).ok)
  assert(daily.dispatch(chooseCountry).ok)
  const initialDaily = daily.getSnapshot()

  assert(advance(batch, 30).ok)
  expect(daily.getSnapshot()).toBe(initialDaily)
  expect(daily.exportState().day).toBe(0)
  for (let day = 0; day < 30; day += 1) assert(advance(daily, 1).ok)

  const batchState = batch.exportState()
  expect(batchState).toMatchObject({ day: 30, revision: 2, rngState: originalRng })
  expect(daily.exportState()).toEqual({ ...batchState, revision: 31 })
  expect(batch.getSnapshot().date).toEqual({ year: 2030, month: 1, day: 31 })
  expect(daily.getSnapshot().date).toEqual(batch.getSnapshot().date)
})

it('simula 100 anos em lotes e confere cada destino com o calendário UTC de referência do Node', () => {
  const engine = newEngine()
  const initial = engine.getSnapshot()
  const rngState = engine.exportState().rngState
  assert(engine.dispatch(chooseCountry).ok)

  const utcOrigin = Date.UTC(2030, 0, 1)
  const millisecondsPerDay = 86_400_000
  const finalDay = 36_524
  let revision = 1
  for (let day = 0; day < finalDay;) {
    const days = Math.min(31, finalDay - day)
    day += days
    revision += 1
    expect(advance(engine, days)).toEqual({ ok: true, revision, events: [], daysAdvanced: days })

    const reference = new Date(utcOrigin + day * millisecondsPerDay)
    const snapshot = engine.getSnapshot()
    expect(snapshot.day).toBe(day)
    expect(snapshot.revision).toBe(revision)
    expect(snapshot.date).toEqual({
      year: reference.getUTCFullYear(), month: reference.getUTCMonth() + 1, day: reference.getUTCDate(),
    })
    expect(snapshot.world).toBe(initial.world)
    expect(snapshot.countryTerritorialStats).toBe(initial.countryTerritorialStats)
  }

  expect(engine.getSnapshot()).toMatchObject({
    day: 36_524, date: { year: 2130, month: 1, day: 1 }, revision: 1180, selectedPlayerCountryId: 'country:1',
  })
  expect(engine.exportState().rngState).toEqual(rngState)
})

it('alcança 31/12/9999 e rejeita integralmente lotes que ultrapassam o calendário', () => {
  const engine = newEngine()
  assert(engine.dispatch(chooseCountry).ok)
  const penultimateDay = 2_910_980
  for (let day = 0; day < penultimateDay;) {
    const days = Math.min(31, penultimateDay - day)
    assert(advance(engine, days).ok)
    day += days
  }

  const before = engine.getSnapshot()
  const state = engine.exportState()
  expect(before.date).toEqual({ year: 9999, month: 12, day: 30 })
  expect(advance(engine, 2)).toMatchObject({
    ok: false, code: 'day-limit-exceeded', revision: before.revision,
  })
  expect(engine.getSnapshot()).toBe(before)
  expect(engine.exportState()).toEqual(state)

  expect(advance(engine, 1)).toMatchObject({ ok: true, daysAdvanced: 1, revision: before.revision + 1 })
  const last = engine.getSnapshot()
  expect(last).toMatchObject({ day: 2_910_981, date: { year: 9999, month: 12, day: 31 } })
  expect(advance(engine, 1)).toMatchObject({ ok: false, code: 'day-limit-exceeded', revision: last.revision })
  expect(engine.getSnapshot()).toBe(last)
}, 120_000)
