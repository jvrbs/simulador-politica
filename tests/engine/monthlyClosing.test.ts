import { assert, expect, it, vi } from 'vitest'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { dateToDay } from '../../src/engine/core/calendar.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import type { GameEngine } from '../../src/engine/core/game.ts'
import { validateGameState } from '../../src/engine/core/gameStateValidation.ts'
import type { GameState } from '../../src/engine/model/game.ts'
import * as monthly from '../../src/engine/systems/monthlyClosing.ts'

const choice = { type: 'choose-country', countryId: 'country:1' } as const
function selectedGame(seed = '0') {
  const created = createGame(seed)
  assert(created.ok)
  assert(created.engine.dispatch(choice).ok)
  return created.engine
}

function advance(engine: GameEngine, days: number) {
  const result = engine.dispatch({ type: 'advance-days', days })
  assert(result.ok, JSON.stringify(result))
}

function goTo(engine: GameEngine, day: number, batch = 31) {
  while (engine.getSnapshot().day < day) advance(engine, Math.min(batch, day - engine.getSnapshot().day))
}

it('fecha janeiro no último dia, registra S0, congela resultados e reaproveita referências fora do fechamento', () => {
  const engine = selectedGame()
  const opening = engine.getSnapshot()
  advance(engine, 29)
  expect(engine.getSnapshot().countryNationalStates).toBe(opening.countryNationalStates)
  expect(engine.getSnapshot().lastMonthlyClosing).toBeNull()
  advance(engine, 1)
  const closed = engine.getSnapshot()
  const last = closed.lastMonthlyClosing
  const openingCountry = opening.countryNationalStates['country:1']
  const closingCountry = closed.countryNationalStates['country:1']
  const record = last?.countries['country:1']
  assert(last && openingCountry && closingCountry && record)
  expect(last).toMatchObject({ year: 2030, month: 1 })
  expect(record.fiscal.opening.treasury).toBe(openingCountry.publicFinances.treasury)
  expect(record.fiscal.closingBalances).toMatchObject({ treasury: closingCountry.publicFinances.treasury, debt: closingCountry.publicFinances.debt })
  expect(record.fiscal.opening.annualRealGdp).toBe(openingCountry.economy.annualRealGdp)
  expect(record.resourceOpening.population).toBe(openingCountry.demography.population)
  expect(closingCountry.economy.annualRealGdp).not.toBe(openingCountry.economy.annualRealGdp)
  expect(closingCountry.demography.population).not.toBe(openingCountry.demography.population)
  expect(closingCountry.development).toBe(openingCountry.development)
  expect(closingCountry.social).not.toEqual(openingCountry.social)
  expect(closingCountry.publicPerception.initialQualityOfLife).toBe(openingCountry.publicPerception.initialQualityOfLife)
  expect(record.evolution.closing.economy).toBe(closingCountry.economy)
  expect(closed.world).toBe(opening.world)
  expect(Reflect.set(record.resources.food, 'production', 0)).toBe(false)
  expect(Reflect.set(record.fiscal.spending.budget, 'social', 0)).toBe(false)
  const exported = engine.exportState()
  expect(exported.lastMonthlyClosing?.countries['country:1']?.fiscal).not.toHaveProperty('closingBalances')
  assert(exported.lastMonthlyClosing?.countries['country:1'])
  exported.lastMonthlyClosing.countries['country:1'].fiscal.revenue = 0
  expect(record.fiscal.revenue).toBeGreaterThan(0)
  advance(engine, 1)
  expect(engine.getSnapshot()).toMatchObject({ day: 31, date: { year: 2030, month: 2, day: 1 } })
  expect(engine.getSnapshot().lastMonthlyClosing).toBe(last)
  expect(engine.getSnapshot().countryNationalStates).toBe(closed.countryNationalStates)
  expect(engine.getSnapshot().countryNationalIndicators).toBe(closed.countryNationalIndicators)
})

it.each([
  { year: 2030, month: 2, day: 28 }, { year: 2032, month: 2, day: 29 }, { year: 2030, month: 12, day: 31 },
])('fecha apenas no último dia de $month/$year, mesmo em ano bissexto e na virada do ano', (date) => {
  const engine = selectedGame()
  const closeDay = dateToDay(date)
  goTo(engine, closeDay - 1)
  const previous = engine.getSnapshot().lastMonthlyClosing
  expect(previous).toMatchObject({ year: date.year, month: date.month - 1 })
  advance(engine, 1)
  const next = engine.getSnapshot().lastMonthlyClosing
  expect(next).toMatchObject({ year: date.year, month: date.month })
  advance(engine, 1)
  expect(engine.getSnapshot().lastMonthlyClosing).toBe(next)
})

it('processa dois fechamentos em um lote, com a abertura de fevereiro usando o resultado de janeiro', () => {
  const multi = selectedGame()
  const separate = selectedGame()
  for (const engine of [multi, separate]) advance(engine, 29)
  advance(multi, 31)
  advance(separate, 1)
  const january = separate.getSnapshot().lastMonthlyClosing
  advance(separate, 30)
  expect(multi.exportState()).toEqual({ ...separate.exportState(), revision: 3 })
  expect(multi.getSnapshot().lastMonthlyClosing?.countries['country:1']?.fiscal.opening.treasury)
    .toBe(january?.countries['country:1']?.fiscal.closingBalances.treasury)
})

it('independe da ordem dos países na entrada fiscal', () => {
  const snapshot = selectedGame().getSnapshot()
  const reversed = Object.fromEntries(Object.entries(snapshot.countryNationalStates).reverse())
  const targets = { year: 2030, month: 1 }
  const first = monthly.closeMonth(targets, snapshot.countryNationalStates, snapshot.countryTerritorialStats, initialBalanceConfig)
  const last = monthly.closeMonth(targets, reversed, snapshot.countryTerritorialStats, initialBalanceConfig)
  expect(last).toEqual(first)
  expect(JSON.stringify(last)).toBe(JSON.stringify(first))
  expect(Object.keys(last.lastMonthlyClosing?.countries ?? {})).toEqual(Object.keys(first.lastMonthlyClosing?.countries ?? {}))
})

it('preserva dia, revisão, RNG e todos os saldos se um país falha no segundo fechamento do lote', () => {
  const initial = selectedGame()
  advance(initial, 29)
  const input = initial.exportState()
  const country = input.countryNationalStates['country:8']
  assert(country)
  country.economy.annualRealGdp = 240_000_000
  Object.assign(country.publicFinances, { treasury: Number.MAX_SAFE_INTEGER - 900_000, debt: 0 })
  const result = restoreGame(input)
  const separate = restoreGame(input)
  assert(result.ok && separate.ok)
  advance(separate.engine, 1)
  expect(separate.engine.getSnapshot().lastMonthlyClosing?.month).toBe(1)
  const before = result.engine.getSnapshot()
  expect(() => result.engine.dispatch({ type: 'advance-days', days: 31 })).toThrow(RangeError)
  expect(result.engine.getSnapshot()).toBe(before)
  expect(result.engine.exportState()).toEqual(input)
})

it('equivale dias unitários e lotes de 31 dias, inclusive após múltiplas restaurações', () => {
  const daily = selectedGame('4')
  let interrupted = selectedGame('4')
  const bound = dateToDay({ year: 2035, month: 1, day: 1 })
  const savedRng = daily.exportState().rngState
  goTo(daily, bound, 1)
  for (const day of [0, 29, 30, 31, 365, 790, bound]) {
    goTo(interrupted, day)
    const input = interrupted.exportState()
    const close = vi.spyOn(monthly, 'closeReachedMonths')
    try {
      const restored = restoreGame(JSON.parse(JSON.stringify(input)))
      assert(restored.ok)
      expect(close).not.toHaveBeenCalled()
      expect(restored.engine.exportState()).toEqual(input)
      expect(restored.engine.getSnapshot()).toEqual(interrupted.getSnapshot())
      interrupted = restored.engine
    } finally {
      close.mockRestore()
    }
  }
  expect(interrupted.exportState()).toEqual({ ...daily.exportState(), revision: interrupted.getSnapshot().revision, rngState: savedRng })
  expect(daily.getSnapshot().lastMonthlyClosing).toMatchObject({ year: 2034, month: 12 })
})

function closedState(): GameState {
  const engine = selectedGame()
  advance(engine, 30)
  return engine.exportState()
}

it.each([
  [null, '$.lastMonthlyClosing'],
  [{ year: 2030, month: 1, countries: {} }, '$.lastMonthlyClosing.countries.country:1'],
  [{ year: 2030, month: 2, countries: {} }, '$.lastMonthlyClosing.month'],
  [{ year: 2031, month: 1, countries: {} }, '$.lastMonthlyClosing.year'],
] as const)('rejeita cursor ou dicionário mensal incoerente', (lastMonthlyClosing, path) => {
  expect(validateGameState({ ...closedState(), lastMonthlyClosing })).toMatchObject({ ok: false, path })
})

it('rejeita registro alterado, fluxo físico adulterado e saldo nacional incoerente', () => {
  const input = closedState()
  const record = input.lastMonthlyClosing?.countries['country:1']
  const country = input.countryNationalStates['country:1']
  assert(record && country)
  record.fiscal.revenue += 1
  expect(validateGameState(input)).toMatchObject({ ok: false, path: '$.lastMonthlyClosing.countries.country:1.fiscal.revenue' })
  record.fiscal.revenue -= 1
  record.resources.food.served -= 1
  expect(validateGameState(input)).toMatchObject({ ok: false, path: '$.lastMonthlyClosing.countries.country:1.resources.food.served' })
  record.resources.food.served += 1
  country.publicFinances.treasury += 1
  expect(validateGameState(input)).toMatchObject({ ok: false, path: '$.countryNationalStates.country:1.publicFinances' })
})

it('rejeita configuração fiscal alterada e registro antes do primeiro fechamento', () => {
  const early = selectedGame().exportState()
  const { lastMonthlyClosing } = closedState()
  expect(validateGameState({ ...early, lastMonthlyClosing })).toMatchObject({ ok: false, path: '$.lastMonthlyClosing' })
  const balance = early.config.balance
  const fiscal = { ...balance.fiscal, debtIssuanceLimit: 2 }
  expect(validateGameState({ ...early, config: { ...early.config, balance: { ...balance, fiscal } } }))
    .toMatchObject({ ok: false, path: '$.config.balance.fiscal.debtIssuanceLimit' })
})
