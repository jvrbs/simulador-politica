import { createHash } from 'node:crypto'
import { assert, expect, it, vi } from 'vitest'
import { initialProvinceSize } from '../../src/engine/config/terrain.ts'
import { generateGeographicWorld } from '../../src/engine/world/generateGeographicWorld.ts'
import * as validation from '../../src/engine/world/validateWorld.ts'
import { inspectCompleteWorld, validationBatches, validationProfile } from './worldValidationReference.ts'

// SHA-256 do resultado serializado da P1.1-07, capturado antes da integração do validador.
const snapshots = [
  [0.45, '0', '7e53495bad632dd76037158b227c9844ae49aef3fd4765e952733da3a73c7acb'],
  [0.45, '32', '9f045a19cce704cb6e99d3d52de48227473a766d3e6d53c66f21b414c9e797fa'],
  [0.45, '33', '347db93b85eec58b968b58928b442dec1d40cec3d5be7ca5a714e84819a506f1'],
  [0.45, '64', '4e950427f77c94949309dbb5bc8bf531a47c918c880385562d4aa93d0e32908f'],
  [0.45, '70', '6b3c9e781d11adf2a5248db4cedc26ee6193ee9accd702fb551a5f886629c9ab'],
  [0.45, '90', 'c8c5d6250dbb1890797759d467c34314699bbf1cb3fe51c2842367d6f0557a07'],
  [0.35, '27', '4eadfe164b974839100d6530765a4830530f8d9305fbde44940f9103e25dbebd'],
  [0.35, '66', '50eeab57d9c74830774c06390f6b5b0f47bdc3dd7f257ce03549d2ca98b7adbe'],
  [0.55, '93', '1c8da064cc292858d680f74f3b5188685cca78c11a60613f4e81f8ddac99cea0'],
  [0.55, '98', '270f2974a13497b78bb02e24ebac142843f21b020905fd0e9cd5d7ef4f19d47b'],
] as const

it.each(snapshots)('preserva o resultado anterior a %s de água na seed %s', (target, seed, expected) => {
  const config = validationProfile(target)
  const result = generateGeographicWorld(seed, config)
  assert(result.ok)
  const serialized = JSON.stringify(result)
  expect(createHash('sha256').update(serialized).digest('hex')).toBe(expected)
  expect(JSON.parse(serialized)).toEqual(result)
  expect(validation.validateWorld(JSON.parse(JSON.stringify(result.world)), config).ok).toBe(true)
  if (seed === '33') expect(result.batches.map((batch) => [batch.terrainAttempts, batch.territoryAttempts])).toEqual([[1, 32], [3, 4]])
})

it('preserva configurações congeladas e a independência de gerações repetidas', () => {
  const profile = validationProfile(0.45)
  const config = Object.freeze({ ...profile, water: Object.freeze(profile.water), landTargets: Object.freeze({ ...profile.landTargets }) })
  const size = Object.freeze({ ...initialProvinceSize })
  const first = generateGeographicWorld('0', config, size)
  const second = generateGeographicWorld('0', config, size)
  assert(first.ok && second.ok)
  expect(first).toEqual(second)
  expect(first.world.tiles[0]).not.toBe(second.world.tiles[0])
  const unmodified = second.world.tiles[0].id
  first.world.tiles[0] = { ...first.world.tiles[0], id: 'hex:mutado' }
  expect(second.world.tiles[0].id).toBe(unmodified)
  expect(generateGeographicWorld('0', config, size)).toEqual(second)
  expect(config).toEqual(validationProfile(0.45))
  expect(size).toEqual(initialProvinceSize)
})

it('distingue falha de validação de falha de geração, sem publicar o mundo inválido', () => {
  const validator = vi.spyOn(validation, 'validateWorld')
  const failure = {
    ok: false, errors: [{ code: 'DERIVED_STATS', message: 'Falha simulada.' }], warnings: [], diagnostics: null,
  } as const
  validator.mockReturnValueOnce(failure)
  try {
    expect(generateGeographicWorld('0')).toEqual({ ok: false, seed: '0', stage: 'validation', failure })
    expect(validator).toHaveBeenCalledTimes(1)
    expect(generateGeographicWorld('0', { ...validationProfile(0.45), width: 0 }))
      .toMatchObject({ ok: false, stage: 'territorial' })
    expect(validator).toHaveBeenCalledTimes(1)
  } finally {
    validator.mockRestore()
  }
})

it.each(validationBatches)('verifica e reproduz os 100 mundos de $label', ({ target, first }) => {
  const config = validationProfile(target)
  for (let seedNumber = first; seedNumber < first + 100; seedNumber += 1) {
    const seed = String(seedNumber)
    const result = generateGeographicWorld(seed, config)
    if (!result.ok) throw new Error(JSON.stringify({ seed, result }))
    const reference = inspectCompleteWorld(result.world, result.terrain, config, initialProvinceSize)
    expect(reference.violations, seed).toEqual([])
    expect(generateGeographicWorld(seed, config), seed).toEqual(result)
  }
}, 30000)
