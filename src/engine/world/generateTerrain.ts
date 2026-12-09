import { initialTerrainConfig, landTerrains, terrainRules } from '../config/terrain.ts'
import type { LandTerrain, TerrainConfig } from '../config/terrain.ts'
import type { TerrainMap } from '../model/terrain.ts'
import type { Terrain } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import type { Random } from '../random/random.ts'
import { axialToIndex, getNeighbors, indexToOffset, offsetToAxial } from './hexGeometry.ts'
import type { AxialCoord } from './hexGeometry.ts'
import { measureTerrain } from './terrainMetrics.ts'
import type { TerrainMetrics } from './terrainMetrics.ts'

export const terrainGeneratorVersion = 1

type RejectionReason =
  | 'territorial-capacity'
  | 'largest-land-component'
  | 'small-islands'
  | 'largest-sea-component'
  | 'biome-clustering'

interface RejectedAttempt {
  readonly attempt: number
  readonly reasons: readonly RejectionReason[]
  readonly metrics: TerrainMetrics
}

export type TerrainGenerationResult =
  | { readonly ok: true; readonly map: TerrainMap; readonly metrics: TerrainMetrics; readonly rejections: readonly RejectedAttempt[] }
  | { readonly ok: false; readonly reason: 'invalid-config'; readonly seed: string; readonly message: string }
  | { readonly ok: false; readonly reason: 'attempts-exhausted'; readonly seed: string; readonly attempts: number; readonly rejections: readonly RejectedAttempt[] }

const roundingTolerance = 1e-9
const minCount = (value: number) => Math.ceil(value - roundingTolerance)
const maxCount = (value: number) => Math.floor(value + roundingTolerance)
const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0
const isFraction = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1

function allocateBiomes(landCount: number, config: TerrainConfig): Record<LandTerrain, number> | null {
  const { landTargets, biomeTolerance } = config
  const minFields = config.countryCount * config.fieldTilesPerCountry
  const counts: Record<LandTerrain, number> = { field: 0, forest: 0, mountain: 0, desert: 0 }
  const limits = landTerrains.map((terrain) => ({
    terrain,
    ideal: landTargets[terrain] * landCount,
    max: maxCount((landTargets[terrain] + biomeTolerance) * landCount),
  }))
  let allocated = 0
  let capacity = 0
  for (const { terrain, max } of limits) {
    const min = Math.max(terrain === 'field' ? minFields : 1, minCount((landTargets[terrain] - biomeTolerance) * landCount))
    if (max < min) return null
    counts[terrain] = min
    allocated += min
    capacity += max
  }
  if (allocated > landCount || capacity < landCount) return null

  while (allocated < landCount) {
    // A capacidade já foi verificada. Empates preservam a ordem de landTerrains.
    const available = limits.filter(({ terrain, max }) => counts[terrain] < max)
    const best = available.reduce((a, b) => b.ideal - counts[b.terrain] > a.ideal - counts[a.terrain] ? b : a)
    counts[best.terrain] += 1
    allocated += 1
  }
  return counts
}

function planTerrain(config: TerrainConfig) {
  if (!config || !config.water || !config.landTargets) return 'Configuração de terrenos incompleta.'
  const { width, height, water, countryCount, landTilesPerCountry, fieldTilesPerCountry, maxAttempts, biomeTolerance } = config
  if (!positiveInteger(width) || !positiveInteger(height) || width * height > terrainRules.maxTiles) {
    return 'As dimensões devem ser inteiros positivos dentro do limite de células do gerador.'
  }
  const size = width * height
  if (!positiveInteger(countryCount) || !positiveInteger(landTilesPerCountry) || !positiveInteger(fieldTilesPerCountry)) {
    return 'A quantidade de países e os requisitos de terra e campo devem ser inteiros positivos.'
  }
  if (![water.min, water.target, water.max].every(isFraction) || water.min > water.target || water.target > water.max) {
    return 'A meta de água deve estar dentro de uma faixa válida.'
  }
  if (!isFraction(biomeTolerance) || biomeTolerance > terrainRules.maxBiomeTolerance
    || !landTerrains.every((terrain) => isFraction(config.landTargets[terrain]) && config.landTargets[terrain] > 0)
    || Math.abs(landTerrains.reduce((sum, terrain) => sum + config.landTargets[terrain], 0) - 1) > roundingTolerance) {
    return 'Os alvos dos biomas devem ser positivos, somar 100% e respeitar a tolerância máxima.'
  }
  if (!positiveInteger(maxAttempts) || maxAttempts > terrainRules.maxAttempts) {
    return 'O limite de tentativas é inválido.'
  }

  const minimumWater = Math.max(1, minCount(water.min * size))
  const minimumLand = Math.max(countryCount * landTilesPerCountry, countryCount * fieldTilesPerCountry + landTerrains.length - 1)
  const maximumWater = Math.min(maxCount(water.max * size), size - minimumLand)
  if (minimumWater > maximumWater) return 'A faixa de água deixa terra insuficiente para os requisitos territoriais.'

  // Procura os inteiros mais próximos do alvo, com preferência pelo maior em caso de empate.
  const target = Math.min(maximumWater, Math.max(minimumWater, water.target * size))
  let lower = Math.ceil(target) - 1
  let upper = Math.ceil(target)
  while (lower >= minimumWater || upper <= maximumWater) {
    const useUpper = upper <= maximumWater && (lower < minimumWater || upper - target <= target - lower)
    const seaCount = useUpper ? upper++ : lower--
    const biomes = allocateBiomes(size - seaCount, config)
    if (biomes) return { size, seaCount, biomes }
  }
  return 'As proporções dos biomas e a reserva de campos não cabem em números inteiros de hexágonos.'
}

function normalizedEdge(position: number, extent: number): number {
  return extent === 1 ? 0 : Math.abs(2 * position / (extent - 1) - 1)
}

function buildGrid(dimensions: TerrainConfig, size: number) {
  const positions: AxialCoord[] = []
  const neighbors: number[][] = []
  const coastPenalties: number[] = []
  for (let index = 0; index < size; index += 1) {
    const offset = indexToOffset(index, dimensions)
    if (!offset) throw new Error('Índice inválido na grade de terrenos.')
    const position = offsetToAxial(offset)
    const adjacent = getNeighbors(position, dimensions)
    if (!adjacent) throw new Error('Posição fora da grade de terrenos.')
    positions.push(position)
    neighbors.push(adjacent.map((neighbor) => {
      const neighborIndex = axialToIndex(neighbor, dimensions)
      if (neighborIndex === null) throw new Error('Vizinho fora da grade de terrenos.')
      return neighborIndex
    }))
    const edge = Math.max(normalizedEdge(offset.col, dimensions.width), normalizedEdge(offset.row, dimensions.height))
    coastPenalties.push(terrainRules.coastWeight * edge ** terrainRules.coastExponent)
  }
  return { positions, neighbors, coastPenalties }
}

function smoothNoise(random: Random, neighbors: readonly (readonly number[])[], passes: number): number[] {
  let values = neighbors.map(() => random.next())
  let buffer = new Array<number>(values.length)
  for (let pass = 0; pass < passes; pass += 1) {
    for (const [index, adjacent] of neighbors.entries()) {
      let sum = values[index]
      for (const neighbor of adjacent) sum += values[neighbor]
      buffer[index] = sum / (adjacent.length + 1)
    }
    const previous = values
    values = buffer
    buffer = previous
  }
  return values
}

function classifyTerrain(
  elevation: readonly number[],
  moisture: readonly number[],
  coastPenalties: readonly number[],
  seaCount: number,
  biomes: Readonly<Record<LandTerrain, number>>,
): Terrain[] {
  const byCoastElevation = elevation.map((value, index) => value - coastPenalties[index])
  const byScore = (a: number, b: number) => byCoastElevation[a] - byCoastElevation[b] || a - b
  const ranked = elevation.map((_, index) => index).sort(byScore)
  const terrains = elevation.map<Terrain>(() => 'field')
  for (const index of ranked.slice(0, seaCount)) terrains[index] = 'sea'

  const land = ranked.slice(seaCount).sort((a, b) => elevation[b] - elevation[a] || a - b)
  for (const index of land.slice(0, biomes.mountain)) terrains[index] = 'mountain'

  const lowlands = land.slice(biomes.mountain).sort((a, b) => moisture[a] - moisture[b] || a - b)
  for (const index of lowlands.slice(0, biomes.desert)) terrains[index] = 'desert'
  for (const index of lowlands.slice(-biomes.forest)) terrains[index] = 'forest'
  return terrains
}

function rejectionReasons(metrics: TerrainMetrics, countryCount: number): RejectionReason[] {
  const reasons: RejectionReason[] = []
  const landCount = metrics.landComponents.reduce((total, size) => total + size, 0)
  if (metrics.territorialCapacity < countryCount) reasons.push('territorial-capacity')
  if (metrics.landComponents[0] < landCount * terrainRules.minLargestLandShare) reasons.push('largest-land-component')
  if (metrics.smallIslandShare > terrainRules.maxSmallIslandShare) reasons.push('small-islands')
  if (metrics.largestSeaComponent < metrics.counts.sea * terrainRules.minLargestSeaShare) reasons.push('largest-sea-component')
  if (metrics.sameBiomeEdgeShare < terrainRules.minSameBiomeEdgeShare) reasons.push('biome-clustering')
  return reasons
}

export function generateTerrain(seed: string, config: TerrainConfig = initialTerrainConfig): TerrainGenerationResult {
  if (typeof seed !== 'string') throw new TypeError('A seed deve ser uma string.')
  const plan = planTerrain(config)
  if (typeof plan === 'string') return { ok: false, reason: 'invalid-config', seed, message: plan }

  const { width, height, water, countryCount, landTilesPerCountry, fieldTilesPerCountry, landTargets, biomeTolerance, maxAttempts } = config
  const { positions, neighbors, coastPenalties } = buildGrid(config, plan.size)
  const rejections: RejectedAttempt[] = []
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const random = createRandom(JSON.stringify(['terrain', terrainGeneratorVersion, seed, attempt]))
    const elevation = smoothNoise(random, neighbors, terrainRules.elevationPasses)
    const moisture = smoothNoise(random, neighbors, terrainRules.moisturePasses)
    const terrains = classifyTerrain(elevation, moisture, coastPenalties, plan.seaCount, plan.biomes)
    const metrics = measureTerrain(terrains, neighbors, landTilesPerCountry)
    const reasons = rejectionReasons(metrics, countryCount)
    if (reasons.length > 0) {
      rejections.push({ attempt, reasons, metrics })
      continue
    }

    const map: TerrainMap = {
      width,
      height,
      tiles: positions.map(({ q, r }, index) => ({ id: `hex:${index}`, q, r, terrain: terrains[index] })),
      generation: {
        seed,
        version: terrainGeneratorVersion,
        attempt,
        settings: {
          countryCount, landTilesPerCountry, fieldTilesPerCountry, biomeTolerance, maxAttempts,
          water: { min: water.min, target: water.target, max: water.max },
          landTargets: { field: landTargets.field, forest: landTargets.forest, mountain: landTargets.mountain, desert: landTargets.desert },
        },
      },
    }
    return { ok: true, map, metrics, rejections }
  }
  return { ok: false, reason: 'attempts-exhausted', seed, attempts: maxAttempts, rejections }
}
