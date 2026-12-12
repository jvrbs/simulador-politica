import { initialProvinceSize, initialTerrainConfig, landTerrains, terrainRules } from '../config/terrain.ts'
import type { LandTerrain, TerrainConfig } from '../config/terrain.ts'
import { foodPotentialPerTile, materialPotentialPerTile } from '../config/terrainPotential.ts'
import { isPositiveInteger, isRecord } from '../model/jsonData.ts'
import type { CountryId, HexId, ProvinceId, WorldState } from '../model/world.ts'
import { getAllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import type { AllCountryTerritorialStats, CountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import type { ProvinceSize } from './generateProvinces.ts'
import { axialToIndex, getNeighbors } from './hexGeometry.ts'
import { measureTerrain } from './terrainMetrics.ts'
import type { TerrainMetrics } from './terrainMetrics.ts'
import { readWorldInput } from './worldValidationInput.ts'
import type { WorldValidationIssue } from './worldValidationInput.ts'

export type { WorldValidationCode, WorldValidationIssue } from './worldValidationInput.ts'

export interface WorldValidationDiagnostics {
  readonly terrain: TerrainMetrics
  readonly waterShare: number
  readonly provinceCoverage: number
  readonly countries: Partial<Record<CountryId, {
    readonly stats: CountryTerritorialStats
    readonly componentSizes: readonly number[]
    readonly mainArea: number
    readonly mainFields: number
  }>>
}

export type WorldValidationResult =
  | { readonly ok: true; readonly errors: readonly []; readonly warnings: readonly WorldValidationIssue[]; readonly diagnostics: WorldValidationDiagnostics }
  | { readonly ok: false; readonly errors: readonly WorldValidationIssue[]; readonly warnings: readonly WorldValidationIssue[]; readonly diagnostics: WorldValidationDiagnostics | null }

type ReadValidatedWorldResult =
  | (Extract<WorldValidationResult, { ok: true }> & {
    readonly world: WorldState
    readonly countryTerritorialStats: AllCountryTerritorialStats
  })
  | Extract<WorldValidationResult, { ok: false }>

// Mesma tolerância de arredondamento em contagens usada na geração de terrenos.
const roundingTolerance = 1e-9

function isFraction(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

export function isValidTerrainConfig(config: unknown): config is TerrainConfig {
  if (!isRecord(config) || !isRecord(config.water) || !isRecord(config.landTargets)) return false
  const { width, height, countryCount, landTilesPerCountry, fieldTilesPerCountry, maxAttempts, water, biomeTolerance, landTargets } = config
  const targets = landTerrains.map((terrain) => landTargets[terrain])
  return isPositiveInteger(width) && isPositiveInteger(height) && width * height <= terrainRules.maxTiles
    && isPositiveInteger(countryCount) && isPositiveInteger(landTilesPerCountry) && isPositiveInteger(fieldTilesPerCountry)
    && isPositiveInteger(maxAttempts) && maxAttempts <= terrainRules.maxAttempts
    && isFraction(water.min) && isFraction(water.target) && isFraction(water.max)
    && water.min <= water.target && water.target <= water.max
    && isFraction(biomeTolerance) && biomeTolerance <= terrainRules.maxBiomeTolerance
    && targets.every((target): target is number => isFraction(target) && target > 0)
    && Math.abs(targets.reduce((sum, target) => sum + target, 0) - 1) <= roundingTolerance
}

export function isValidProvinceSize(size: unknown): size is ProvinceSize {
  return isRecord(size) && isPositiveInteger(size.min) && isPositiveInteger(size.max)
    && size.min <= size.max && size.max <= terrainRules.maxTiles
}

function buildNeighbors(world: WorldState): number[][] {
  return world.tiles.map((tile) => {
    const positions = getNeighbors(tile, world)
    if (!positions) throw new Error('Hexágono de entrada validada não está na grade.')
    return positions.map((position) => {
      const index = axialToIndex(position, world)
      if (index === null) throw new Error('Vizinho de entrada validada não está na grade.')
      return index
    })
  })
}

function checkTerrain(world: WorldState, neighbors: readonly number[][], config: TerrainConfig, errors: WorldValidationIssue[]) {
  const terrain = measureTerrain(world.tiles.map((tile) => tile.terrain), neighbors, config.landTilesPerCountry)
  const { counts } = terrain
  const land = world.tiles.length - counts.sea
  const sea = counts.sea
  for (const kind of [...landTerrains, 'sea'] as const) {
    if (counts[kind] === 0) errors.push({ code: 'MISSING_TERRAIN', message: `Terreno ausente: ${kind}.` })
  }
  if (sea + roundingTolerance < config.water.min * world.tiles.length || sea - roundingTolerance > config.water.max * world.tiles.length) {
    errors.push({ code: 'WATER_RANGE', message: 'Proporção de água fora da faixa configurada.' })
  }
  for (const kind of landTerrains) {
    if (Math.abs(counts[kind] - config.landTargets[kind] * land) > config.biomeTolerance * land + roundingTolerance) {
      errors.push({ code: 'BIOME_RANGE', message: `Proporção terrestre fora da tolerância: ${kind}.` })
    }
  }
  if (land < config.countryCount * config.landTilesPerCountry) errors.push({ code: 'LAND_SHORTAGE', message: 'Terra insuficiente para os países configurados.' })
  if (counts.field < config.countryCount * config.fieldTilesPerCountry) errors.push({ code: 'FIELD_SHORTAGE', message: 'Campos insuficientes no mapa.' })
  if (terrain.territorialCapacity < config.countryCount) errors.push({ code: 'TERRITORIAL_CAPACITY', message: 'Capacidade territorial por componente abaixo do mínimo.' })
  if (land > 0 && terrain.landComponents[0] < land * terrainRules.minLargestLandShare) errors.push({ code: 'LAND_MASS', message: 'O maior componente terrestre é pequeno demais.' })
  if (terrain.smallIslandShare > terrainRules.maxSmallIslandShare) errors.push({ code: 'SMALL_ISLANDS', message: 'Terra em ilhas pequenas acima do limite.' })
  if (terrain.largestSeaComponent < sea * terrainRules.minLargestSeaShare) errors.push({ code: 'SEA_MASS', message: 'O maior componente marítimo é pequeno demais.' })
  if (terrain.sameBiomeEdgeShare < terrainRules.minSameBiomeEdgeShare) errors.push({ code: 'BIOME_CLUSTERING', message: 'O agrupamento dos biomas é insuficiente.' })
  return { ...terrain, smallIslandShare: land === 0 ? 0 : terrain.smallIslandShare }
}

function components(indices: readonly number[], neighbors: readonly number[][]): number[][] {
  const remaining = new Set(indices)
  const found: number[][] = []
  for (const index of indices) {
    if (!remaining.delete(index)) continue
    const component = [index]
    for (const tile of component) {
      for (const next of neighbors[tile]) {
        if (remaining.delete(next)) component.push(next)
      }
    }
    found.push(component)
  }
  return found
}

function groupTerritory(world: WorldState) {
  const byCountry = new Map<CountryId, number[]>()
  const byProvince = new Map<ProvinceId, number[]>()
  const tilesById = new Map<HexId, number>()
  for (const [index, tile] of world.tiles.entries()) {
    tilesById.set(tile.id, index)
    if (tile.terrain === 'sea') continue
    const national = byCountry.get(tile.countryId) ?? []
    national.push(index)
    byCountry.set(tile.countryId, national)
    if (tile.provinceId === null) continue
    const provincial = byProvince.get(tile.provinceId) ?? []
    provincial.push(index)
    byProvince.set(tile.provinceId, provincial)
  }
  return { byCountry, byProvince, tilesById }
}

function checkProvinces(
  world: WorldState, neighbors: readonly number[][], byProvince: ReadonlyMap<ProvinceId, readonly number[]>,
  size: ProvinceSize, errors: WorldValidationIssue[],
) {
  for (const province of Object.values(world.provinces)) {
    if (!province) continue
    const indices = byProvince.get(province.id) ?? []
    if (indices.length === 0) {
      errors.push({ code: 'PROVINCE_EMPTY', message: 'Província sem hexágonos.', entityId: province.id })
      continue
    }
    if (indices.length < size.min || indices.length > size.max) errors.push({ code: 'PROVINCE_SIZE', message: 'Área provincial fora da faixa.', entityId: province.id })
    if (components(indices, neighbors).length !== 1) errors.push({ code: 'PROVINCE_DISCONNECTED', message: 'A província possui componentes desconectados.', entityId: province.id })
  }
}

function countCountry(world: WorldState, indices: readonly number[]): CountryTerritorialStats {
  const terrainCounts: Record<LandTerrain, number> = { field: 0, forest: 0, mountain: 0, desert: 0 }
  const provinces = new Set<ProvinceId>()
  let unassignedLand = 0
  for (const index of indices) {
    const tile = world.tiles[index]
    if (tile.terrain === 'sea') continue
    terrainCounts[tile.terrain] += 1
    if (tile.provinceId === null) unassignedLand += 1
    else provinces.add(tile.provinceId)
  }
  return {
    area: indices.length, terrainCounts, provinceCount: provinces.size, unassignedLand,
    foodPotential: terrainCounts.field * foodPotentialPerTile.field,
    materialPotential: terrainCounts.forest * materialPotentialPerTile.forest + terrainCounts.mountain * materialPotentialPerTile.mountain,
  }
}

function checkCountries(
  world: WorldState, neighbors: readonly number[][], groups: ReturnType<typeof groupTerritory>,
  config: TerrainConfig, errors: WorldValidationIssue[], warnings: WorldValidationIssue[],
) {
  const result: WorldValidationDiagnostics['countries'] = {}
  if (Object.keys(world.countries).length !== config.countryCount) errors.push({ code: 'COUNTRY_COUNT', message: 'Quantidade de países divergente da configuração.' })
  for (const country of Object.values(world.countries)) {
    if (!country) continue
    const { id, capitalHexId } = country
    const indices = groups.byCountry.get(id) ?? []
    if (indices.length === 0) errors.push({ code: 'COUNTRY_EMPTY', message: 'País sem território.', entityId: id })
    if (indices.length < config.landTilesPerCountry) errors.push({ code: 'COUNTRY_AREA', message: 'Área total do país abaixo do mínimo.', entityId: id })

    const capitalIndex = groups.tilesById.get(capitalHexId)
    const capital = capitalIndex === undefined ? undefined : world.tiles[capitalIndex]
    if (!capital) errors.push({ code: 'CAPITAL_MISSING', message: 'O hexágono da capital não existe.', entityId: id, path: capitalHexId })
    else if (capital.terrain === 'sea') errors.push({ code: 'CAPITAL_AT_SEA', message: 'Capital no mar.', entityId: id, path: capitalHexId })
    else if (capital.countryId !== id) errors.push({ code: 'CAPITAL_WRONG_COUNTRY', message: 'Capital em outro país.', entityId: id, path: capitalHexId })

    const owned = components(indices, neighbors)
    const componentSizes = owned.map((component) => component.length).sort((a, b) => b - a)
    const main = capitalIndex === undefined ? undefined : owned.find((component) => component.includes(capitalIndex))
    const mainArea = main?.length ?? 0
    let mainFields = 0
    if (main) {
      mainFields = main.filter((index) => world.tiles[index].terrain === 'field').length
      if (mainArea < componentSizes[0]) errors.push({ code: 'CAPITAL_OUTSIDE_LARGEST', message: 'A capital não está em um dos maiores componentes.', entityId: id })
      if (mainArea < config.landTilesPerCountry) errors.push({ code: 'MAIN_AREA', message: 'Área do componente principal abaixo do mínimo.', entityId: id })
      if (mainFields < config.fieldTilesPerCountry) errors.push({ code: 'MAIN_FIELDS', message: 'Campos insuficientes no componente principal.', entityId: id })
    }
    const stats = countCountry(world, indices)
    if (indices.length > 0 && stats.materialPotential === 0) {
      warnings.push({ code: 'NO_MATERIAL_POTENTIAL', message: 'O país não tem potencial natural de materiais.', entityId: id })
    }
    result[id] = { stats, componentSizes, mainArea, mainFields }
  }
  return result
}

function checkDerived(
  world: WorldState, terrain: TerrainMetrics, countries: WorldValidationDiagnostics['countries'], errors: WorldValidationIssue[],
) {
  // Um dicionário com província vazia já tem diagnóstico específico. O seletor recusa essa entrada.
  if (errors.some(({ code }) => code === 'PROVINCE_EMPTY')) return null
  const derived = getAllCountryTerritorialStats(world)
  const totals: Record<LandTerrain, number> = { field: 0, forest: 0, mountain: 0, desert: 0 }
  let area = 0
  let food = 0
  let material = 0
  for (const country of Object.values(world.countries)) {
    if (!country) continue
    const reference = countries[country.id]?.stats
    const actual = derived[country.id]
    if (!actual || !reference || actual.area !== reference.area || actual.provinceCount !== reference.provinceCount
      || actual.unassignedLand !== reference.unassignedLand || actual.foodPotential !== reference.foodPotential
      || actual.materialPotential !== reference.materialPotential
      || landTerrains.some((kind) => actual.terrainCounts[kind] !== reference.terrainCounts[kind])) {
      errors.push({ code: 'DERIVED_STATS', message: 'Os indicadores derivados divergem das contagens nacionais.', entityId: country.id })
    }
    if (!actual) continue
    area += actual.area
    food += actual.foodPotential
    material += actual.materialPotential
    for (const kind of landTerrains) totals[kind] += actual.terrainCounts[kind]
  }
  const { counts } = terrain
  if (area !== world.tiles.length - counts.sea || landTerrains.some((kind) => totals[kind] !== counts[kind])
    || food !== counts.field * foodPotentialPerTile.field
    || material !== counts.forest * materialPotentialPerTile.forest + counts.mountain * materialPotentialPerTile.mountain) {
    errors.push({ code: 'DERIVED_STATS', message: 'As somas nacionais de terreno ou potencial divergem do mapa.' })
  }
  return derived
}

export function readValidatedWorld(
  input: unknown, config: TerrainConfig, provinceSize: ProvinceSize, strict = false,
): ReadValidatedWorldResult {
  const errors: WorldValidationIssue[] = []
  const warnings: WorldValidationIssue[] = []
  if (!isValidTerrainConfig(config) || !isValidProvinceSize(provinceSize)) {
    return { ok: false, errors: [{ code: 'INVALID_CONFIG', message: 'Configuração territorial ou provincial inválida.' }], warnings, diagnostics: null }
  }
  const world = readWorldInput(input, errors, strict)
  if (!world) return { ok: false, errors, warnings, diagnostics: null }
  if (world.width !== config.width || world.height !== config.height) {
    return { ok: false, errors: [{ code: 'INVALID_DIMENSIONS', message: 'As dimensões divergem da configuração.' }], warnings, diagnostics: null }
  }

  const neighbors = buildNeighbors(world)
  const terrain = checkTerrain(world, neighbors, config, errors)
  const groups = groupTerritory(world)
  checkProvinces(world, neighbors, groups.byProvince, provinceSize, errors)
  const countries = checkCountries(world, neighbors, groups, config, errors, warnings)
  const countryTerritorialStats = checkDerived(world, terrain, countries, errors)
  const land = world.tiles.length - terrain.counts.sea
  const assigned = [...groups.byProvince.values()].reduce((sum, tiles) => sum + tiles.length, 0)
  const diagnostics: WorldValidationDiagnostics = {
    terrain, waterShare: terrain.counts.sea / world.tiles.length, provinceCoverage: land > 0 ? assigned / land : 0, countries,
  }
  return errors.length === 0 && countryTerritorialStats
    ? { ok: true, errors: [], warnings, diagnostics, world, countryTerritorialStats }
    : { ok: false, errors, warnings, diagnostics }
}

export function validateWorld(
  input: unknown, config: TerrainConfig = initialTerrainConfig, provinceSize: ProvinceSize = initialProvinceSize,
): WorldValidationResult {
  const result = readValidatedWorld(input, config, provinceSize)
  return result.ok ? { ok: true, errors: result.errors, warnings: result.warnings, diagnostics: result.diagnostics } : result
}
