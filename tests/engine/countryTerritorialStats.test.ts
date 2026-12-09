import { expect, it, vi } from 'vitest'
import type { HexTile, WorldState } from '../../src/engine/model/world.ts'
import * as random from '../../src/engine/random/random.ts'
import { getAllCountryTerritorialStats, getCountryTerritorialStats } from '../../src/engine/selectors/countryTerritorialStats.ts'
import { indexToAxial } from '../../src/engine/world/hexGeometry.ts'

type FixtureTile = Omit<Extract<HexTile, { terrain: 'sea' }>, 'id' | 'q' | 'r'>
  | Omit<Exclude<HexTile, { terrain: 'sea' }>, 'id' | 'q' | 'r'>

const tiles: FixtureTile[] = [
  { terrain: 'field', countryId: 'country:a', provinceId: 'province:a' },
  { terrain: 'forest', countryId: 'country:a', provinceId: 'province:a' },
  { terrain: 'desert', countryId: 'country:b', provinceId: null },
  { terrain: 'sea', countryId: null, provinceId: null },
  { terrain: 'mountain', countryId: 'country:a', provinceId: null },
  { terrain: 'sea', countryId: null, provinceId: null },
  { terrain: 'field', countryId: 'country:a', provinceId: null },
  { terrain: 'desert', countryId: 'country:b', provinceId: 'province:b' },
  { terrain: 'desert', countryId: 'country:b', provinceId: 'province:b' },
  { terrain: 'sea', countryId: null, provinceId: null },
  { terrain: 'sea', countryId: null, provinceId: null },
  { terrain: 'mountain', countryId: 'country:a', provinceId: null },
]
const dimensions = { width: 6, height: 2 }
const fixture: WorldState = {
  ...dimensions,
  tiles: tiles.map<HexTile>((tile, index) => {
    const axial = indexToAxial(index, dimensions)
    if (!axial) throw new Error('Fixture fora do mapa.')
    return { ...axial, id: `hex:${index}`, ...tile }
  }),
  countries: {
    'country:a': { id: 'country:a', name: 'A', color: '#ffffff', capitalHexId: 'hex:0' },
    'country:b': { id: 'country:b', name: 'B', color: '#808080', capitalHexId: 'hex:2' },
  },
  provinces: {
    'province:a': { id: 'province:a', name: 'A', countryId: 'country:a' },
    'province:b': { id: 'province:b', name: 'B', countryId: 'country:b' },
  },
}

it('conta ilhas, exclui mar e calcula os potenciais da fixture manual', () => {
  const result = getAllCountryTerritorialStats(fixture)
  expect(result).toEqual({
    'country:a': {
      area: 5, terrainCounts: { field: 2, forest: 1, mountain: 2, desert: 0 },
      provinceCount: 1, unassignedLand: 3, foodPotential: 20, materialPotential: 32,
    },
    'country:b': {
      area: 3, terrainCounts: { field: 0, forest: 0, mountain: 0, desert: 3 },
      provinceCount: 1, unassignedLand: 1, foodPotential: 0, materialPotential: 0,
    },
  })
  expect(getCountryTerritorialStats(fixture, 'country:a')).toEqual(result['country:a'])
  expect(getCountryTerritorialStats(fixture, 'country:b')).toEqual(result['country:b'])
  expect(getCountryTerritorialStats(fixture, 'country:ausente')).toBeNull()
})

it('deriva sem mutação, sem PRNG e sem cache que retenha dados obsoletos', () => {
  const world = { ...fixture, tiles: fixture.tiles.map((tile) => ({ ...tile })) }
  for (const tile of world.tiles) Object.freeze(tile)
  Object.freeze(world.tiles)
  Object.freeze(world)
  const createRandom = vi.spyOn(random, 'createRandom')
  try {
    const stats = getAllCountryTerritorialStats(world)
    const country = stats['country:a']
    if (!country) throw new Error('País de referência ausente.')
    country.terrainCounts.field = 100
    expect(getCountryTerritorialStats(world, 'country:a')?.terrainCounts.field).toBe(2)
    expect(createRandom).not.toHaveBeenCalled()
    expect(world).toEqual(fixture)
  } finally {
    createRandom.mockRestore()
  }
})

it('sinaliza referências inválidas e distingue um ID malformado de um país ausente', () => {
  expect(() => getCountryTerritorialStats(fixture, 'country:')).toThrow(TypeError)
  expect(() => getAllCountryTerritorialStats({ ...fixture, countries: {} })).toThrow('sem país')
  expect(() => getAllCountryTerritorialStats({ ...fixture, provinces: {} })).toThrow('de província inválida')
  expect(() => getAllCountryTerritorialStats({
    ...fixture, provinces: { ...fixture.provinces, 'province:vazia': { id: 'province:vazia', name: '', countryId: 'country:a' } },
  })).toThrow('sem hexágonos')
  expect(() => getAllCountryTerritorialStats({
    ...fixture, provinces: { ...fixture.provinces, 'province:a': { id: 'province:a', name: '', countryId: 'country:b' } },
  })).toThrow('de província inválida')
})
