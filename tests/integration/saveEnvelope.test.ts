import { assert, beforeAll, expect, it, vi } from 'vitest'
import { createSaveEnvelope, restoreSave, validateSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import type { SaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGame } from '../../src/engine/core/game.ts'
import type { GameState } from '../../src/engine/model/game.ts'
import { projectAllCountryResources } from '../../src/engine/systems/resources.ts'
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

it('cria e valida o envelope v1 com os metadados literais e estado schema 8', () => {
  expect(envelope).toEqual({
    ...metadata, saveFormatVersion: 1, engineVersion: '0.0.0',
    generatorVersion: 'terrain-1.territory-1.province-1.identity-1', rulesVersion: '8', state,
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
  ['rulesVersion', '9', 'incompatible-rules-version', '8'],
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

it('identifica um envelope P1 pela versão das regras e o estado P1 pelo schema', () => {
  const { seed, rngState, day, revision, selectedPlayerCountryId, world, config: { terrain, provinceSize } } = state
  const oldState = { schemaVersion: 2, seed, rngState, day, revision, selectedPlayerCountryId, world, config: { terrain, provinceSize } }
  const legacy = { ...envelope, rulesVersion: '1', state: oldState }
  const original = JSON.stringify(legacy)
  const incompatibleRules = { ok: false, code: 'incompatible-rules-version', path: '$.rulesVersion', expected: '8', actual: '1' }
  expect(validateSaveEnvelope(legacy)).toMatchObject(incompatibleRules)
  expect(restoreSave(legacy)).toMatchObject(incompatibleRules)
  expect(restoreSave({ ...envelope, state: oldState })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', path: '$.state.schemaVersion', expected: 8, actual: 2,
  })
  expect(JSON.stringify(legacy)).toBe(original)
})

it('rejeita um save schema 3 com meses avançados preservando o envelope anterior', () => {
  const balance = { ...state.config.balance, balanceVersion: 1 }
  Reflect.deleteProperty(balance, 'fiscal')
  const past = {
    schemaVersion: 3, seed: state.seed, config: { ...state.config, balance }, rngState: state.rngState,
    day: 60, revision: 3, selectedPlayerCountryId: 'country:1', world: state.world, countryNationalStates: state.countryNationalStates,
  }
  const legacy = { ...envelope, rulesVersion: '2', state: past }
  const bytes = JSON.stringify(legacy)
  expect(validateSaveEnvelope(legacy)).toMatchObject({ ok: false, code: 'incompatible-rules-version', expected: '8', actual: '2' })
  expect(restoreSave(legacy)).toMatchObject({ ok: false, code: 'incompatible-rules-version' })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', expected: 8, actual: 3,
  })
  expect(JSON.stringify(legacy)).toBe(bytes)
})

it('identifica um envelope schema 4 sem qualidade histórica pela versão, antes da leitura do estado', () => {
  const legacy = { ...envelope, rulesVersion: '3', state: { ...state, schemaVersion: 4 } }
  const serialized = JSON.stringify(legacy)
  expect(validateSaveEnvelope(legacy)).toMatchObject({
    ok: false, code: 'incompatible-rules-version', expected: '8', actual: '3',
  })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', expected: 8, actual: 4,
  })
  expect(JSON.stringify(legacy)).toBe(serialized)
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

it('preserva os perfis de 24% e 22% e os lançamentos após cruzar meses e restaurar', () => {
  const priorProfile = {
    ...state.config.balance,
    initializationVersion: 1 as const,
    economy: { ...state.config.balance.economy, authorizedBudgetRate: 0.24 },
    population: { ...state.config.balance.population, millionsPerLandTile: { min: 0.35, max: 0.75 } },
  }
  const prior = createGame('0', { balance: { ...priorProfile, initializationVersion: 2 } })
  assert(prior.ok)
  const priorState = prior.engine.exportState()
  priorState.config.balance = priorProfile

  for (const saved of [priorState, state]) {
    const created = createSaveEnvelope(saved, metadata)
    assert(created.ok)
    const start = restoreSave(created.envelope)
    assert(start.ok)
    const opening = start.engine.getSnapshot()
    expect(start.engine.exportState()).toEqual(saved)
    expect(start.engine.dispatch({ type: 'choose-country', countryId: 'country:1' }).ok).toBe(true)
    for (let month = 0; month < 4; month++) {
      expect(start.engine.dispatch({ type: 'advance-days', days: 31 })).toMatchObject({ ok: true, events: [] })
    }
    const after = start.engine.exportState()
    expect(after).toMatchObject({
      ...saved, countryNationalStates: expect.any(Object), governors: expect.any(Object), decisionJournal: expect.any(Object), lastMonthlyClosing: { year: 2030, month: 4 },
      selectedPlayerCountryId: 'country:1', day: 124, revision: 5,
    })
    expect(after.governors['country:1']).toBeUndefined()
    expect(Object.values(after.governors).map((governor) => governor?.lastDecisionMonth)).toEqual(Array(7).fill(4))
    const afterSnapshot = start.engine.getSnapshot()
    expect(afterSnapshot.world).toBe(opening.world)
    expect(afterSnapshot.lastMonthlyClosing).toMatchObject({ year: 2030, month: 4 })
    const advanced = createSaveEnvelope(after, metadata)
    assert(advanced.ok)
    const restored = restoreSave(JSON.parse(JSON.stringify(advanced.envelope)))
    assert(restored.ok)
    const resumed = restored.engine.getSnapshot()
    expect(restored.engine.exportState()).toEqual(after)
    const projected = projectAllCountryResources(afterSnapshot.countryNationalStates, afterSnapshot.countryTerritorialStats)
    expect(projectAllCountryResources(resumed.countryNationalStates, resumed.countryTerritorialStats)).toEqual(projected)
    expect(resumed.lastMonthlyClosing).toEqual(afterSnapshot.lastMonthlyClosing)
    expect(resumed.countryNationalStates['country:1']?.economy.annualRealGdp).not.toBe(opening.countryNationalStates['country:1']?.economy.annualRealGdp)
    expect(resumed.countryNationalIndicators).toEqual(afterSnapshot.countryNationalIndicators)
    expect(resumed.countryNationalStates['country:1']?.publicFinances.authorizedBudgetRate).toBe(saved.config.balance.economy.authorizedBudgetRate)
  }

  expect(createGame('0', { balance: priorProfile })).toMatchObject({
    ok: false, stage: 'national', failure: { path: '$.config.balance.initializationVersion' },
  })
})

it('preserva um envelope das regras 4 e separa a incompatibilidade do schema 5', () => {
  const legacy = { ...envelope, rulesVersion: '4', state: { ...state, schemaVersion: 5 } }
  const bytes = JSON.stringify(legacy)
  expect(restoreSave(legacy)).toMatchObject({ ok: false, code: 'incompatible-rules-version', expected: '8', actual: '4' })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', expected: 8, actual: 5,
  })
  expect(JSON.stringify(legacy)).toBe(bytes)
})


it('preserva o envelope P2-05 e identifica a incompatibilidade antes de restaurar', () => {
  const legacy = { ...envelope, rulesVersion: '5', state: { ...state, schemaVersion: 6 } }
  const original = JSON.stringify(legacy)
  expect(restoreSave(legacy)).toMatchObject({ ok: false, code: 'incompatible-rules-version', actual: '5', expected: '8' })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', actual: 6, expected: 8,
  })
  expect(JSON.stringify(legacy)).toBe(original)
})


it('identifica o envelope P2-06 e mantém intacto o schema 7 original', () => {
  const legacy = { ...envelope, rulesVersion: '6', state: { ...state, schemaVersion: 7 } }
  const before = JSON.stringify(legacy)
  expect(restoreSave(legacy)).toMatchObject({ ok: false, code: 'incompatible-rules-version', expected: '8', actual: '6' })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({ ok: false, code: 'incompatible-state-schema', expected: 8, actual: 7 })
  expect(JSON.stringify(legacy)).toBe(before)
})

it('preserva o save das regras 7 mesmo com o mesmo schema estrutural', () => {
  const legacy = {
    ...envelope,
    rulesVersion: '7',
    state: {
      ...state,
      config: {
        ...state.config,
        balance: {
          ...state.config.balance,
          balanceVersion: 4,
          evolution: {
            ...state.config.balance.evolution,
            stance: { ...state.config.balance.evolution.stance, growthWeight: 1.8 },
          },
        },
      },
    },
  }
  const original = JSON.stringify(legacy)
  expect(restoreSave(legacy)).toMatchObject({
    ok: false, code: 'incompatible-rules-version', expected: '8', actual: '7',
  })
  expect(restoreSave({ ...legacy, rulesVersion: '8' })).toMatchObject({
    ok: false, code: 'invalid-state', path: '$.state.config.balance.balanceVersion',
  })
  expect(JSON.stringify(legacy)).toBe(original)
})
