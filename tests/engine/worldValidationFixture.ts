import { initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import type { HexTile, WorldState } from '../../src/engine/model/world.ts'

const terrainRows = [
  '~~~~~~~~~~~~',
  '~.......FFF~',
  '~.....FFFFF~',
  '~.....MMMMM~',
  '~DD...MMMDD~',
  '~~~~~~~~~~~~',
  '~~~~.~~~~~~~',
]

export const validationConfig = { ...initialTerrainConfig, width: 12, height: 7, countryCount: 2 }
export const validationProvinceSize = { min: 5, max: 15 }

export function validationFixture(): WorldState {
  const tiles = terrainRows.flatMap((line, r) => Array.from(line, (symbol, col): HexTile => {
    const id = `hex:${r * validationConfig.width + col}` as const
    const position = { id, q: col - Math.floor(r / 2), r }
    if (symbol === '~') return { ...position, terrain: 'sea', countryId: null, provinceId: null }
    const countryId = col < 6 ? 'country:a' : 'country:b'
    const provinceId = countryId === 'country:a' && r >= 1 && r <= 2 ? 'province:a'
      : countryId === 'country:b' && r >= 2 && r <= 3 ? 'province:b' : null
    const terrain = symbol === 'F' ? 'forest' : symbol === 'M' ? 'mountain' : symbol === 'D' ? 'desert' : 'field'
    return { ...position, terrain, countryId, provinceId }
  }))
  return {
    width: validationConfig.width, height: validationConfig.height, tiles,
    countries: {
      'country:a': { id: 'country:a', name: 'Arraélia', color: '#B6CF60', capitalHexId: 'hex:13' },
      'country:b': { id: 'country:b', name: 'Darriélia', color: '#6BB9B2', capitalHexId: 'hex:18' },
    },
    provinces: {
      'province:a': { id: 'province:a', name: 'Sáluosa', countryId: 'country:a' },
      'province:b': { id: 'province:b', name: 'Briviélia', countryId: 'country:b' },
    },
  }
}
