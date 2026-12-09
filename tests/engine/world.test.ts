import { expect, it } from 'vitest'
import { initialTileCount, initialWorldConfig } from '../../src/engine/config/world.ts'
import type { WorldState } from '../../src/engine/model/world.ts'

const world: WorldState = {
  width: 3,
  height: 1,
  tiles: [
    { id: 'hex:a', q: 0, r: 0, terrain: 'field', countryId: 'country:a', provinceId: null },
    { id: 'hex:b', q: 1, r: 0, terrain: 'forest', countryId: 'country:a', provinceId: 'province:a' },
    { id: 'hex:c', q: 2, r: 0, terrain: 'sea', countryId: null, provinceId: null },
  ],
  countries: {
    'country:a': { id: 'country:a', name: 'Aurora', color: '#4d783d', capitalHexId: 'hex:a' },
  },
  provinces: {
    'province:a': { id: 'province:a', name: 'Vale', countryId: 'country:a' },
  },
}

it('configura um mapa de 32 por 24 com 768 hexágonos e oito países', () => {
  expect(initialWorldConfig).toEqual({ width: 32, height: 24, countryCount: 8 })
  expect(initialTileCount).toBe(768)
})

it('preserva entidades, referências e ausências explícitas no round-trip JSON', () => {
  const restored: unknown = JSON.parse(JSON.stringify(world))

  expect(restored).toEqual(world)
  expect(restored).toMatchObject({
    tiles: [
      { terrain: 'field', countryId: 'country:a', provinceId: null },
      { terrain: 'forest', countryId: 'country:a', provinceId: 'province:a' },
      { terrain: 'sea', countryId: null, provinceId: null },
    ],
  })
})
