import { assert, beforeAll, expect, it, vi } from 'vitest'
import { createSaveEnvelope, restoreSave, validateSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import type { SaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGame } from '../../src/engine/core/game.ts'
import type { GameState } from '../../src/engine/model/game.ts'
import * as worldValidation from '../../src/engine/world/validateWorld.ts'

const metadata = {
  id: 'partida_0',
  name: '  Arraélia  ',
  createdAt: '2026-12-11T19:30:00.000Z',
  updatedAt: '2026-12-11T19:31:00.000Z',
}

let state: GameState
let envelope: SaveEnvelope
beforeAll(() => {
  const result = createGame('0')
  assert(result.ok)
  state = result.engine.exportState()
  const created = createSaveEnvelope(state, metadata)
  assert(created.ok)
  envelope = created.envelope
})

it('cria e valida o envelope v1 com os metadados literais e estado schema 2', () => {
  expect(envelope).toEqual({
    ...metadata, saveFormatVersion: 1, engineVersion: '0.0.0',
    generatorVersion: 'terrain-1.territory-1.province-1.identity-1', rulesVersion: '1', state,
  })
  const decoded: unknown = JSON.parse(JSON.stringify(envelope))
  const validated = validateSaveEnvelope(decoded)
  assert(validated.ok)
  expect(validated.envelope).toEqual(envelope)
  expect(validated.envelope.state).not.toBe(envelope.state)
  expect(validated.envelope.state.world.tiles[0]).not.toBe(envelope.state.world.tiles[0])
  expect(envelope.state.world.tiles[0]).not.toBe(state.world.tiles[0])
  expect(envelope.state).not.toHaveProperty('createdAt')
})

it('valida e restaura cada envelope por uma única passagem geográfica', () => {
  const validate = vi.spyOn(worldValidation, 'readValidatedWorld')
  try {
    const restored = restoreSave(envelope)
    assert(restored.ok)
    expect(restored.engine.exportState()).toEqual(state)
    expect(validate).toHaveBeenCalledTimes(1)
    expect(validateSaveEnvelope(envelope).ok).toBe(true)
    expect(validate).toHaveBeenCalledTimes(2)
  } finally {
    validate.mockRestore()
  }
})

it.each([
  ['saveFormatVersion', 9, 'incompatible-save-format', 1],
  ['engineVersion', '2.0', 'incompatible-engine-version', '0.0.0'],
  ['generatorVersion', 'terrain-9', 'incompatible-generator-version', 'terrain-1.territory-1.province-1.identity-1'],
  ['rulesVersion', '9', 'incompatible-rules-version', '1'],
] as const)('rejeita a versão incompatível de %s e preserva o conteúdo original', (field, actual, code, expected) => {
  const input = { ...envelope, [field]: actual }
  const before = JSON.stringify(input)
  const diagnostic = { ok: false, code, actual, expected, path: `$.${field}` }
  expect(restoreSave(input)).toMatchObject(diagnostic)
  expect(validateSaveEnvelope(input)).toMatchObject(diagnostic)
  expect(JSON.stringify(input)).toBe(before)
})

it('distingue formato anterior, schema anterior, estrutura inválida e estado inválido', () => {
  expect(restoreSave({ saveFormatVersion: 0 })).toMatchObject({ ok: false, code: 'incompatible-save-format' })
  expect(restoreSave({ ...envelope, state: { schemaVersion: 1 } })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', path: '$.state.schemaVersion',
  })
  expect(restoreSave({ ...envelope, state: { ...state, day: 99 } })).toMatchObject({
    ok: false, code: 'invalid-state', path: '$.state.day',
  })
  expect(createSaveEnvelope({ ...state, day: 99 }, metadata)).toMatchObject({
    ok: false, code: 'invalid-state', path: '$.state.day',
  })
  expect(restoreSave({ ...envelope, rulesVersion: undefined })).toMatchObject({
    ok: false, code: 'invalid-envelope', path: '$.rulesVersion',
  })
  expect(restoreSave({ ...envelope, saveFormatVersion: '1' })).toMatchObject({
    ok: false, code: 'invalid-envelope', path: '$.saveFormatVersion',
  })
})

it.each([
  [{ id: '' }, '$.id'], [{ id: 'a/b' }, '$.id'], [{ id: 'a\n' }, '$.id'], [{ id: 'a'.repeat(65) }, '$.id'],
  [{ name: '  ' }, '$.name'], [{ name: 'a'.repeat(101) }, '$.name'],
  [{ createdAt: '2026-02-29T19:30:00.000Z' }, '$.createdAt'],
  [{ createdAt: '2026-12-11T19:30:00.000-03:00' }, '$.createdAt'],
  [{ updatedAt: '2026-12-11T19:31:00Z' }, '$.updatedAt'],
  [{ updatedAt: '2026-12-11T19:29:59.999Z' }, '$.updatedAt'],
] as const)('rejeita o metadado inválido %s na criação e na leitura', (overrides, path) => {
  expect(createSaveEnvelope(state, { ...metadata, ...overrides })).toMatchObject({ ok: false, code: 'invalid-envelope', path })
  expect(validateSaveEnvelope({ ...envelope, ...overrides })).toMatchObject({ ok: false, code: 'invalid-envelope', path })
})

it('aceita datas UTC bissextas e atualização no mesmo instante da criação', () => {
  const timestamp = '2024-02-29T12:30:00.123Z'
  const result = createSaveEnvelope(state, { ...metadata, createdAt: timestamp, updatedAt: timestamp })
  assert(result.ok)
  expect(result.envelope.createdAt).toBe(timestamp)
  expect(result.envelope.updatedAt).toBe(timestamp)
})

it('rejeita getters, propriedades herdadas, campos extras e obrigatórios ausentes', () => {
  const getter = vi.fn(() => state)
  const { state: saved, ...incomplete } = envelope
  const accessor = Object.defineProperty({ ...envelope }, 'state', { get: getter })
  expect(restoreSave(accessor)).toMatchObject({ ok: false, code: 'invalid-envelope', path: '$.state' })
  expect(restoreSave(incomplete)).toMatchObject({ ok: false, code: 'invalid-envelope', path: '$.state' })
  expect(restoreSave(Object.assign(Object.create({ state: saved }), incomplete))).toMatchObject({
    ok: false, code: 'invalid-envelope', path: '$',
  })
  expect(restoreSave({ ...envelope, camera: {} })).toMatchObject({ ok: false, code: 'invalid-envelope', path: '$.camera' })
  expect(restoreSave([])).toMatchObject({ ok: false, code: 'invalid-envelope', path: '$' })
  expect(getter).not.toHaveBeenCalled()
})
