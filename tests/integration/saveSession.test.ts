import { assert, expect, it, vi } from 'vitest'
import { createSimulationClock } from '../../src/application/clock/simulationClock.ts'
import { createSaveEnvelope, validateSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import type { GameSession } from '../../src/application/session/gameSession.ts'
import { createLocalEngine, restoreLocalEngine, restoreLocalEngineFromSave } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { controlledClock } from './controlledClock.ts'

const choose = { type: 'choose-country', countryId: 'country:1' } as const
const metadata = {
  id: 'slot-1', name: 'Ensaio de continuidade',
  createdAt: '2026-12-11T19:30:00.000Z', updatedAt: '2026-12-11T19:30:00.000Z',
}

function localPort(seed = '0') {
  const result = createLocalEngine(seed)
  assert(result.ok)
  return result.port
}

async function advanceFiveYears(session: GameSession) {
  // 2030–2035 inclui 2032, e 2035–2040 inclui 2036.
  for (let remaining = 1826; remaining > 0;) {
    const days = Math.min(remaining, 31)
    const result = await session.dispatch({ type: 'advance-days', days })
    assert(result.ok && result.daysAdvanced === days)
    remaining -= days
  }
}

it.each(['0', '32', '64'])('reproduz dez anos com round-trip no quinto ano para a seed %s', async (seed) => {
  const direct = await createGameSession(localPort(seed))
  const original = await createGameSession(localPort(seed))
  try {
    for (const session of [direct, original]) {
      assert((await session.dispatch(choose)).ok)
      await advanceFiveYears(session)
      expect(session.getSnapshot().game).toMatchObject({
        day: 1826, revision: 60, date: { year: 2035, month: 1, day: 1 },
      })
    }

    const midway = await original.exportState()
    const save = createSaveEnvelope(midway, metadata)
    assert(save.ok)
    const parsed: unknown = JSON.parse(JSON.stringify(save.envelope))
    const adapted = restoreLocalEngineFromSave(parsed)
    assert(adapted.ok)
    const restored = await createGameSession(adapted.port)
    try {
      expect(await restored.exportState()).toEqual(midway)
      const before = restored.getSnapshot().game
      expect(before).toEqual(original.getSnapshot().game)
      expect(before?.world).not.toBe(original.getSnapshot().game?.world)
      original.dispose()
      await advanceFiveYears(direct)
      await advanceFiveYears(restored)
      expect(await restored.exportState()).toEqual(await direct.exportState())
      expect(restored.getSnapshot().game).toMatchObject({
        day: 3652, revision: 119, date: { year: 2040, month: 1, day: 1 },
      })
      expect(restored.getSnapshot().game?.world).toBe(before?.world)
    } finally {
      restored.dispose()
    }
  } finally {
    direct.dispose()
    original.dispose()
  }
})

it('aceita avisos geográficos ao criar, validar e restaurar o envelope da seed 4', async () => {
  const original = await createGameSession(localPort('4'))
  const state = await original.exportState()
  const save = createSaveEnvelope(state, metadata)
  assert(save.ok)
  expect(save.warnings).toContainEqual(expect.objectContaining({ code: 'NO_MATERIAL_POTENTIAL' }))
  expect(validateSaveEnvelope(save.envelope)).toMatchObject({ ok: true, warnings: save.warnings })
  const adapted = restoreLocalEngineFromSave(save.envelope)
  assert(adapted.ok)
  expect(adapted.warnings).toEqual(save.warnings)
  const restored = await createGameSession(adapted.port)
  expect(await restored.exportState()).toEqual(state)
  original.dispose()
  restored.dispose()
})

it('exporta a fronteira entre lotes, restaura a mesma revisão e inicia um relógio novo pausado', async () => {
  const port = localPort()
  const original = await createGameSession(port)
  const dispatch = port.dispatch
  let unblock = () => {}
  const delay = new Promise<void>((resolve) => { unblock = resolve })
  const dispatchSpy = vi.spyOn(port, 'dispatch')
    .mockImplementationOnce(dispatch)
    .mockImplementationOnce(async (command) => {
      await delay
      return dispatch(command)
    })

  const chose = original.dispatch(choose)
  const advance = original.dispatch({ type: 'advance-days', days: 31 })
  const exporting = original.exportState()
  const subsequent = original.dispatch({ type: 'advance-days', days: 1 })
  expect(original.getSnapshot().game?.revision).toBe(0)
  await expect(chose).resolves.toMatchObject({ ok: true, revision: 1 })
  expect(original.getSnapshot().game?.day).toBe(0)
  unblock()
  await expect(advance).resolves.toMatchObject({ ok: true, revision: 2, daysAdvanced: 31 })
  const atBoundary = await exporting
  await expect(subsequent).resolves.toMatchObject({ ok: true, revision: 3 })
  expect(dispatchSpy).toHaveBeenCalledTimes(3)
  expect(original.getSnapshot().game?.day).toBe(32)
  const save = createSaveEnvelope(atBoundary, metadata)
  assert(save.ok)
  const stored: unknown = JSON.parse(JSON.stringify(save.envelope))
  const adapted = restoreLocalEngineFromSave(stored)
  assert(adapted.ok)
  const restored = await createGameSession(adapted.port)
  expect(restored.getSnapshot().game).toMatchObject({
    day: 31, date: { year: 2030, month: 2, day: 1 }, revision: 2, selectedPlayerCountryId: 'country:1',
  })

  const time = controlledClock()
  time.elapse(86_400_000)
  const clock = createSimulationClock(restored, time.environment)
  expect(clock.getSnapshot()).toMatchObject({ status: 'paused', speed: 1, finishingAdvance: false })
  expect(time.getTimer()).toBeNull()
  expect(await restored.exportState()).toEqual(atBoundary)
  clock.resume()
  expect(time.getTimer()?.delayMs).toBe(1000)
  clock.dispose()
  restored.dispose()
  expect(original.getSnapshot().status).toBe('ready')
  original.dispose()
})

it('rejeita exportação enfileirada de sessão descartada e preserva outra sessão restaurada', async () => {
  const port = localPort()
  const original = await createGameSession(port)
  assert((await original.dispatch(choose)).ok)
  const state = await original.exportState()
  const adapted = restoreLocalEngine(state)
  assert(adapted.ok)
  const restored = await createGameSession(adapted.port)
  expect(restoreLocalEngineFromSave({ saveFormatVersion: 1 })).toMatchObject({ ok: false, code: 'invalid-envelope' })
  expect(await original.exportState()).toEqual(state)

  const dispatch = port.dispatch
  let unblock = () => {}
  const pending = new Promise<void>((resolve) => { unblock = resolve })
  vi.spyOn(port, 'dispatch').mockImplementationOnce(async (command) => {
    await pending
    return dispatch(command)
  })
  const operations = Promise.allSettled([
    original.dispatch({ type: 'advance-days', days: 31 }),
    original.exportState(),
  ])
  original.dispose()
  await expect(operations).resolves.toMatchObject([
    { status: 'rejected', reason: { code: 'session-disposed' } },
    { status: 'rejected', reason: { code: 'session-disposed' } },
  ])
  unblock()
  expect(await restored.exportState()).toEqual(state)
  restored.dispose()
})

it('libera a porta restaurada se a abertura da nova sessão falhar', async () => {
  const original = await createGameSession(localPort())
  const state = await original.exportState()
  const adapted = restoreLocalEngine(state)
  assert(adapted.ok)
  const cause = new Error('Falha de leitura da partida restaurada.')
  vi.spyOn(adapted.port, 'getSnapshot').mockRejectedValueOnce(cause)
  const dispose = vi.spyOn(adapted.port, 'dispose')
  await expect(createGameSession(adapted.port)).rejects.toMatchObject({ code: 'session-failed', cause })
  expect(dispose).toHaveBeenCalledTimes(1)
  await expect(adapted.port.exportState()).rejects.toMatchObject({ code: 'engine-disposed' })
  expect(await original.exportState()).toEqual(state)
  original.dispose()
})
