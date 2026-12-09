import { landTerrains, terrainRules } from '../config/terrain.ts'
import type { Terrain, WorldState } from '../model/world.ts'
import { normalizeGeographicName } from './geographicNames.ts'
import { axialToIndex } from './hexGeometry.ts'

export type WorldValidationCode =
  | 'INVALID_CONFIG' | 'INVALID_JSON' | 'INVALID_STRUCTURE' | 'INVALID_DIMENSIONS'
  | 'TILE_COUNT' | 'INVALID_COORDINATES' | 'DUPLICATE_POSITION' | 'MISSING_POSITIONS' | 'ROW_MAJOR'
  | 'INVALID_ID' | 'DUPLICATE_ID' | 'DICTIONARY_KEY' | 'UNKNOWN_TERRAIN'
  | 'INVALID_NAME' | 'DUPLICATE_NAME' | 'INVALID_COLOR' | 'DUPLICATE_COLOR'
  | 'SEA_OWNERSHIP' | 'LAND_WITHOUT_COUNTRY' | 'UNKNOWN_COUNTRY' | 'UNKNOWN_PROVINCE' | 'PROVINCE_BORDER'
  | 'MISSING_TERRAIN' | 'WATER_RANGE' | 'BIOME_RANGE' | 'LAND_SHORTAGE' | 'FIELD_SHORTAGE'
  | 'TERRITORIAL_CAPACITY' | 'LAND_MASS' | 'SMALL_ISLANDS' | 'SEA_MASS' | 'BIOME_CLUSTERING'
  | 'COUNTRY_COUNT' | 'COUNTRY_EMPTY' | 'COUNTRY_AREA' | 'CAPITAL_MISSING' | 'CAPITAL_AT_SEA'
  | 'CAPITAL_WRONG_COUNTRY' | 'CAPITAL_OUTSIDE_LARGEST' | 'MAIN_AREA' | 'MAIN_FIELDS'
  | 'PROVINCE_EMPTY' | 'PROVINCE_SIZE' | 'PROVINCE_DISCONNECTED' | 'DERIVED_STATS' | 'NO_MATERIAL_POTENTIAL'

export interface WorldValidationIssue {
  readonly code: WorldValidationCode
  readonly message: string
  readonly entityId?: string
  readonly path?: string
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId<Prefix extends string>(value: unknown, prefix: Prefix): value is `${Prefix}:${string}` {
  return typeof value === 'string' && value.startsWith(`${prefix}:`) && value.length > prefix.length + 1
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function findInvalidJsonPath(input: unknown): string | null {
  type Visit = { value: unknown; path: string; leave?: boolean }
  const pending: Visit[] = [{ value: input, path: '$' }]
  const active = new WeakSet<object>()
  const checked = new WeakSet<object>()
  while (pending.length > 0) {
    const item = pending.pop()
    if (!item) break
    const { value, path } = item
    if (value === null || typeof value === 'boolean' || typeof value === 'string'
      || (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0))) continue
    if (typeof value !== 'object' || active.has(value) && !item.leave) return path
    if (item.leave) {
      active.delete(value)
      checked.add(value)
      continue
    }
    if (checked.has(value)) continue
    const proto: unknown = Object.getPrototypeOf(value)
    const keys = Reflect.ownKeys(value)
    if (Array.isArray(value)) {
      if (proto !== Array.prototype || keys.length !== value.length + 1) return path
    } else if (proto !== Object.prototype && proto !== null) {
      return path
    }
    active.add(value)
    pending.push({ value, path, leave: true })
    for (const key of keys) {
      if (Array.isArray(value) && key === 'length') continue
      if (typeof key !== 'string' || (Array.isArray(value) && (!/^\d+$/.test(key) || String(Number(key)) !== key || Number(key) >= value.length))) return path
      const property = Object.getOwnPropertyDescriptor(value, key)
      const child = `${path}.${key}`
      if (!property?.enumerable || !('value' in property)) return child
      pending.push({ value: property.value, path: child })
    }
  }
  return null
}

function checkName(value: unknown, id: string, seen: Set<string>, issues: WorldValidationIssue[]): value is string {
  if (typeof value !== 'string' || !/^\p{L}{6,12}$/u.test(value) || value !== value.normalize('NFC')) {
    issues.push({ code: 'INVALID_NAME', message: 'O nome deve ter de 6 a 12 letras em Unicode NFC.', entityId: id })
    return false
  }
  const key = normalizeGeographicName(value)
  if (seen.has(key)) issues.push({ code: 'DUPLICATE_NAME', message: 'Nome repetido após normalização.', entityId: id })
  seen.add(key)
  return true
}

function checkEntityId(key: string, id: unknown, prefix: 'country' | 'province', seen: Set<string>, issues: WorldValidationIssue[]) {
  if (!isId(id, prefix)) {
    issues.push({ code: 'INVALID_ID', message: 'Identificador de entidade malformado.', entityId: key })
    return
  }
  if (seen.has(id)) issues.push({ code: 'DUPLICATE_ID', message: 'Identificador de entidade repetido.', entityId: id })
  seen.add(id)
  if (id !== key) issues.push({ code: 'DICTIONARY_KEY', message: 'A chave do dicionário diverge do ID.', entityId: id, path: key })
}

function readEntities(countryInput: Record<string, unknown>, provinceInput: Record<string, unknown>, issues: WorldValidationIssue[]) {
  const countries: WorldState['countries'] = {}
  const provinces: WorldState['provinces'] = {}
  const names = new Set<string>()
  const ids = new Set<string>()
  const colors = new Set<string>()
  for (const [key, record] of Object.entries(countryInput)) {
    if (!isRecord(record)) {
      issues.push({ code: 'INVALID_STRUCTURE', message: 'País deve ser um objeto.', entityId: key })
      continue
    }
    const { id, name, color, capitalHexId } = record
    checkEntityId(key, id, 'country', ids, issues)
    const validName = checkName(name, key, names, issues)
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
      issues.push({ code: 'INVALID_COLOR', message: 'A cor precisa estar no formato hexadecimal RGB.', entityId: key })
      continue
    }
    const normalizedColor = color.toLowerCase()
    if (colors.has(normalizedColor)) issues.push({ code: 'DUPLICATE_COLOR', message: 'Cor nacional repetida.', entityId: key })
    colors.add(normalizedColor)
    if (!isId(capitalHexId, 'hex')) issues.push({ code: 'INVALID_ID', message: 'Identificador da capital malformado.', entityId: key })
    if (validName && isId(id, 'country') && isId(capitalHexId, 'hex')) countries[id] = { id, name, color, capitalHexId }
  }
  for (const [key, record] of Object.entries(provinceInput)) {
    if (!isRecord(record)) {
      issues.push({ code: 'INVALID_STRUCTURE', message: 'Província deve ser um objeto.', entityId: key })
      continue
    }
    const { id, name, countryId } = record
    checkEntityId(key, id, 'province', ids, issues)
    const validName = checkName(name, key, names, issues)
    if (!isId(countryId, 'country') || !Object.hasOwn(countryInput, countryId)) {
      issues.push({ code: 'UNKNOWN_COUNTRY', message: 'A província referencia um país inexistente ou inválido.', entityId: key })
    }
    if (validName && isId(id, 'province') && isId(countryId, 'country')) provinces[id] = { id, name, countryId }
  }
  return { countries, provinces }
}

function isTerrain(terrain: unknown): terrain is Terrain {
  return terrain === 'sea' || landTerrains.some((land) => land === terrain)
}

export function readWorldInput(input: unknown, issues: WorldValidationIssue[]): WorldState | null {
  const jsonPath = findInvalidJsonPath(input)
  if (jsonPath !== null) {
    issues.push({ code: 'INVALID_JSON', message: 'O valor não preserva a representação JSON do mundo.', path: jsonPath })
    return null
  }
  if (!isRecord(input) || !Array.isArray(input.tiles) || !isRecord(input.countries) || !isRecord(input.provinces)) {
    issues.push({ code: 'INVALID_STRUCTURE', message: 'O mundo exige hexágonos e dicionários de países e províncias.' })
    return null
  }
  const { width, height } = input
  if (!isPositiveInteger(width) || !isPositiveInteger(height) || width * height > terrainRules.maxTiles) {
    issues.push({ code: 'INVALID_DIMENSIONS', message: 'Dimensões inválidas ou acima do limite do gerador.' })
    return null
  }
  const dimensions = { width, height }
  const { countries, provinces } = readEntities(input.countries, input.provinces, issues)
  const tiles: WorldState['tiles'] = []
  const ids = new Set<string>()
  const positions = new Set<number>()
  if (input.tiles.length !== width * height) issues.push({ code: 'TILE_COUNT', message: 'Quantidade de hexágonos divergente da área da grade.' })
  const rawTiles: readonly unknown[] = input.tiles
  for (const [index, tile] of rawTiles.entries()) {
    const path = `tiles.${index}`
    if (!isRecord(tile)) {
      issues.push({ code: 'INVALID_STRUCTURE', message: 'Hexágono deve ser um objeto.', path })
      continue
    }
    const { id, q, r, terrain, countryId, provinceId } = tile
    if (!isId(id, 'hex')) {
      issues.push({ code: 'INVALID_ID', message: 'Identificador de hexágono malformado.', path })
      continue
    }
    if (ids.has(id)) issues.push({ code: 'DUPLICATE_ID', message: 'Identificador de hexágono repetido.', entityId: id, path })
    ids.add(id)
    const position = typeof q === 'number' && typeof r === 'number' && Number.isSafeInteger(q) && Number.isSafeInteger(r)
      ? axialToIndex({ q, r }, dimensions) : null
    if (position === null || typeof q !== 'number' || typeof r !== 'number') {
      issues.push({ code: 'INVALID_COORDINATES', message: 'Coordenadas axiais inválidas ou fora da grade.', entityId: id, path })
      continue
    }
    if (positions.has(position)) issues.push({ code: 'DUPLICATE_POSITION', message: 'Posição ocupada por mais de um hexágono.', entityId: id, path })
    positions.add(position)
    if (position !== index) issues.push({ code: 'ROW_MAJOR', message: 'A posição axial diverge do índice row-major.', entityId: id, path })
    if (!isTerrain(terrain)) {
      issues.push({ code: 'UNKNOWN_TERRAIN', message: 'Terreno desconhecido.', entityId: id, path })
      continue
    }
    if (terrain === 'sea') {
      if (countryId !== null || provinceId !== null) issues.push({ code: 'SEA_OWNERSHIP', message: 'O mar não pode ter país ou província.', entityId: id, path })
      tiles.push({ id, q, r, terrain, countryId: null, provinceId: null })
      continue
    }
    if (countryId === null) {
      issues.push({ code: 'LAND_WITHOUT_COUNTRY', message: 'Terra sem país proprietário.', entityId: id, path })
      continue
    }
    if (!isId(countryId, 'country') || !Object.hasOwn(input.countries, countryId)) {
      issues.push({ code: 'UNKNOWN_COUNTRY', message: 'País proprietário inexistente ou inválido.', entityId: id, path })
      continue
    }
    if (provinceId !== null) {
      if (!isId(provinceId, 'province') || !Object.hasOwn(input.provinces, provinceId)) {
        issues.push({ code: 'UNKNOWN_PROVINCE', message: 'Província inexistente ou inválida.', entityId: id, path })
        continue
      }
      if (provinces[provinceId] && provinces[provinceId]?.countryId !== countryId) {
        issues.push({ code: 'PROVINCE_BORDER', message: 'A província pertence a outro país.', entityId: provinceId, path })
      }
    }
    tiles.push({ id, q, r, terrain, countryId, provinceId })
  }
  if (positions.size !== width * height) issues.push({ code: 'MISSING_POSITIONS', message: 'Há posições sem hexágono na grade.' })
  return issues.length === 0 ? { ...dimensions, countries, provinces, tiles } : null
}
