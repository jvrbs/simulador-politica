import { assert, expect, it } from 'vitest'
import { countryColorRules, nameRules } from '../../src/engine/config/identity.ts'
import { initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import type { CountryId, HexTile, WorldState } from '../../src/engine/model/world.ts'
import { createRandom } from '../../src/engine/random/random.ts'
import { generateGeographicWorld } from '../../src/engine/world/generateGeographicWorld.ts'
import { generateProvincialWorld } from '../../src/engine/world/generateProvincialWorld.ts'
import { generateWorldIdentities } from '../../src/engine/world/generateWorldIdentities.ts'
import { geographicFallbackCapacity, normalizeGeographicName, pickGeographicName } from '../../src/engine/world/geographicNames.ts'
import { inspectGeography } from './geographicInspection.ts'

function geographyWithoutIdentities(world: WorldState) {
  return {
    width: world.width, height: world.height, tiles: world.tiles,
    countries: Object.values(world.countries).flatMap((c) => c ? [{ id: c.id, capitalHexId: c.capitalHexId }] : [])
      .sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id)),
    provinces: Object.values(world.provinces).flatMap((p) => p ? [{ id: p.id, countryId: p.countryId }] : [])
      .sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id)),
  }
}

it('resolve uma colisão inicial de forma determinística e normaliza Unicode', () => {
  const starts = ['E\u0301ri']
  const initial = pickGeographicName(starts, createRandom('colisão'), new Set(), 0)
  const generate = () => pickGeographicName(starts, createRandom('colisão'), new Set([normalizeGeographicName(initial.name)]), 1)
  const result = generate()
  expect(result.fallback).toBe(false)
  expect(result.collisions).toBeGreaterThan(0)
  expect(result.name).not.toBe(initial.name)
  expect(result.name.startsWith('Éri')).toBe(true)
  expect(result.name.normalize('NFC')).toBe(result.name)
  expect(generate()).toEqual(result)
})

it('esgota tentativas e resolve a reserva com nomes exclusivos sem números', () => {
  const starts = ['Dar']
  const used = new Set(nameRules.syllables.flatMap((syllable) => nameRules.endings.map((ending) => normalizeGeographicName(starts[0] + syllable + ending))))
  const random = createRandom('sem combinações')
  const a = pickGeographicName(starts, random, used, 0)
  const b = pickGeographicName(starts, random, used, geographicFallbackCapacity - 1)
  expect(a).toEqual({ name: 'Navaba', collisions: nameRules.maxAttempts, fallback: true })
  expect(b.fallback).toBe(true)
  expect(b.name).toMatch(/^\p{L}{6,12}$/u)
  expect(b.name).not.toBe(a.name)
  expect(used.has(normalizeGeographicName(b.name))).toBe(true)
})

it('reaplica identidades sem mutar a entrada e separa diversidade de nomes da geografia', () => {
  const prior = generateProvincialWorld('0')
  assert(prior.ok)
  for (const tile of prior.world.tiles) Object.freeze(tile)
  for (const country of Object.values(prior.world.countries)) Object.freeze(country)
  for (const province of Object.values(prior.world.provinces)) Object.freeze(province)
  Object.freeze(prior.world.tiles)
  Object.freeze(prior.world.countries)
  Object.freeze(prior.world.provinces)
  Object.freeze(prior.world)
  const before = JSON.stringify(prior.world)
  const first = generateWorldIdentities(prior.world, '0')
  const second = generateWorldIdentities(prior.world, 'outra seed')
  assert(first.ok && second.ok)
  expect(JSON.stringify(prior.world)).toBe(before)
  expect(geographyWithoutIdentities(first.world)).toEqual(geographyWithoutIdentities(prior.world))
  expect(geographyWithoutIdentities(second.world)).toEqual(geographyWithoutIdentities(prior.world))
  expect(first.world.tiles[0]).not.toBe(prior.world.tiles[0])
  expect(first.world.countries['country:1']?.name).not.toBe(second.world.countries['country:1']?.name)
  expect(first.world.provinces['province:1']?.name).not.toBe(second.world.provinces['province:1']?.name)
  expect(generateWorldIdentities(first.world, '0')).toEqual(first)
  expect(generateWorldIdentities(first.world, 'outra seed')).toEqual(second)
  expect(JSON.parse(JSON.stringify(first))).toEqual(first)
})

it('atribui cores exclusivas além da paleta principal e preserva o mapa', () => {
  const width = countryColorRules.palette.length + 3
  const countries: WorldState['countries'] = {}
  const tiles = Array.from({ length: width }, (_, index): HexTile => {
    const id = `hex:${index}` as const
    const countryId: CountryId = `country:${index}`
    countries[countryId] = { id: countryId, name: '', color: '', capitalHexId: id }
    return { id, q: index, r: 0, terrain: 'field', countryId, provinceId: null }
  })
  const world = { width, height: 1, tiles, countries, provinces: {} }
  const result = generateWorldIdentities(world, 'paleta estendida')
  assert(result.ok)
  expect(result.diagnostics.overflowCountries).toBe(3)
  const report = inspectGeography(result.world)
  expect(report.violations).toEqual([])
  expect(report.adjacentDistances).toHaveLength(width - 1)
  expect(Math.min(...report.seaDistances)).toBeGreaterThanOrEqual(76)
  expect(result.world.tiles).toEqual(world.tiles)
})

it('distingue seed inválida de mapa malformado, ordem inválida e capital incompatível', () => {
  const prior = generateProvincialWorld('0')
  assert(prior.ok)
  const { world } = prior
  expect(Reflect.apply(generateWorldIdentities, undefined, [world, 0])).toMatchObject({ ok: false, reason: 'invalid-seed' })
  expect(generateWorldIdentities({ ...world, width: 0 }, '0')).toMatchObject({ ok: false, reason: 'invalid-world' })
  expect(generateWorldIdentities({ ...world, tiles: [...world.tiles].reverse() }, '0')).toMatchObject({ ok: false, reason: 'invalid-world' })
  expect(generateWorldIdentities({
    ...world, countries: {
      ...world.countries, 'country:1': { id: 'country:1', name: '', color: '', capitalHexId: 'hex:ausente' },
    },
  }, '0')).toMatchObject({ ok: false, reason: 'invalid-world' })
})

it('preserva a regressão da seed 33 e mantém o fluxo alternativo de cinco países', () => {
  const prior = generateProvincialWorld('33')
  const result = generateGeographicWorld('33')
  assert(prior.ok && result.ok)
  expect(geographyWithoutIdentities(result.world)).toEqual(geographyWithoutIdentities(prior.world))
  expect(result.batches).toEqual(prior.batches)
  expect(result.batches.map((b) => [b.terrainAttempts, b.territoryAttempts])).toEqual([[1, 32], [3, 4]])
  expect(result.terrain).toEqual(prior.terrain)
  expect(result.provinceGeneration).toEqual(prior.provinceGeneration)
  const alternative = generateGeographicWorld('0', { ...initialTerrainConfig, width: 24, height: 20, countryCount: 5 })
  assert(alternative.ok)
  expect(Object.keys(alternative.world.countries)).toHaveLength(5)
  expect(inspectGeography(alternative.world).violations).toEqual([])
})

it.each([0.35, 0.45, 0.55])('confere os 100 mundos de água %s com as contagens diretas', (target) => {
  const config = { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target } }
  for (let index = 0; index < 100; index += 1) {
    const seed = String(index)
    const result = generateGeographicWorld(seed, config)
    if (!result.ok) throw new Error(JSON.stringify({ seed, result }))
    const report = inspectGeography(result.world)
    expect(report.violations, seed).toEqual([])
    expect(report.countries).toHaveLength(initialTerrainConfig.countryCount)
    expect(report.names).toHaveLength(initialTerrainConfig.countryCount + result.provinceGeneration.provinceCount)
  }
}, 20000)
