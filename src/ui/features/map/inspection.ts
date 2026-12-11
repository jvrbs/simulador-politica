import type { CountryId, HexId } from '../../../engine/model/world.ts'
import type { MapWorld } from './hexLayout.ts'

export interface MapInspection {
  readonly inspectedCountryId: CountryId | null
  readonly selectedHexId: HexId | null
}

export const emptyInspection: MapInspection = { inspectedCountryId: null, selectedHexId: null }

export function inspectHex(world: MapWorld, hexId: HexId | null): MapInspection {
  const tile = hexId === null ? undefined : world.tiles.find((tile) => tile.id === hexId)
  return { inspectedCountryId: tile?.countryId ?? null, selectedHexId: tile?.id ?? null }
}

export function inspectCountry(world: MapWorld, countryId: CountryId): MapInspection {
  return world.countries[countryId] ? { inspectedCountryId: countryId, selectedHexId: null } : emptyInspection
}
