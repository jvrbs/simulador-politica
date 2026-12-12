export type Terrain = 'field' | 'forest' | 'desert' | 'sea' | 'mountain'

export type HexId = `hex:${string}`
export type CountryId = `country:${string}`
export type ProvinceId = `province:${string}`

export function isCountryId(value: unknown): value is CountryId {
  return typeof value === 'string' && value.startsWith('country:') && value.length > 'country:'.length
}

interface HexPosition {
  readonly id: HexId
  // Coordenadas axiais. O grid retangular usará pointy-top com offset odd-r.
  q: number
  r: number
}

export type HexTile = HexPosition & (
  | { terrain: 'sea'; countryId: null; provinceId: null }
  | { terrain: Exclude<Terrain, 'sea'>; countryId: CountryId; provinceId: ProvinceId | null }
)

export interface Country {
  readonly id: CountryId
  name: string
  color: string
  capitalHexId: HexId
}

export interface Province {
  readonly id: ProvinceId
  name: string
  countryId: CountryId
}

export interface WorldState {
  width: number
  height: number
  // Os hexágonos são a fonte canônica das associações territoriais.
  tiles: HexTile[]
  countries: Partial<Record<CountryId, Country>>
  provinces: Partial<Record<ProvinceId, Province>>
}
