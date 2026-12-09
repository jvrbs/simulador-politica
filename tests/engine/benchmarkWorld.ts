import { Buffer } from 'node:buffer'
import console from 'node:console'
import { cpus, release } from 'node:os'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { initialProvinceSize } from '../../src/engine/config/terrain.ts'
import { generateGeographicWorld } from '../../src/engine/world/generateGeographicWorld.ts'
import { generateProvincialWorld } from '../../src/engine/world/generateProvincialWorld.ts'
import { generateWorldIdentities } from '../../src/engine/world/generateWorldIdentities.ts'
import { validateWorld } from '../../src/engine/world/validateWorld.ts'
import { inspectCompleteWorld, validationBatches, validationProfile } from './worldValidationReference.ts'

function summarize(samples: readonly number[]) {
  if (samples.length === 0) return null
  const values = [...samples].sort((a, b) => a - b)
  const total = values.reduce((sum, value) => sum + value, 0)
  const mid = Math.floor(values.length / 2)
  return {
    min: values[0], mean: total / values.length,
    median: values.length % 2 === 0 ? (values[mid - 1] + values[mid]) / 2 : values[mid],
    p95: values[Math.ceil(values.length * 0.95) - 1], max: values[values.length - 1], total,
  }
}

function runBatch(profile: typeof validationBatches[number]) {
  const wallStarted = performance.now()
  const config = validationProfile(profile.target)
  const generationMs: number[] = []
  const validationMs: number[] = []
  const worldBytes: number[] = []
  const attemptsTerrain: number[] = []
  const attemptsTerritory: number[] = []
  const countryAreas: number[] = []
  const principalFields: number[] = []
  const provinceCounts: number[] = []
  const provinceSizes: number[] = []
  const provinceCoverages: number[] = []
  const waterShares: number[] = []
  const foodPotential: number[] = []
  const materialPotential: number[] = []
  const namesCountry = new Set<string>()
  const namesProvince = new Set<string>()
  const palettes = new Set<string>()
  const failures: unknown[] = []
  const regenerated: unknown[] = []
  let landlocked = 0
  let replayed = 0
  let countries = 0
  let provinces = 0
  let collisions = 0
  let fallback = 0
  for (let index = profile.first; index < profile.first + 100; index += 1) {
    const seed = String(index)
    const generationStarted = performance.now()
    const provincial = generateProvincialWorld(seed, config)
    if (!provincial.ok) {
      generationMs.push(performance.now() - generationStarted)
      failures.push({ seed, ...provincial })
      continue
    }
    const identified = generateWorldIdentities(provincial.world, seed)
    generationMs.push(performance.now() - generationStarted)
    if (!identified.ok) {
      failures.push({ seed, stage: 'identities', ...identified })
      continue
    }
    const { world } = identified
    const validationStarted = performance.now()
    const validation = validateWorld(world, config)
    validationMs.push(performance.now() - validationStarted)
    if (!validation.ok) {
      failures.push({ seed, stage: 'validation', errors: validation.errors })
      continue
    }

    const reference = inspectCompleteWorld(world, provincial.terrain, config, initialProvinceSize)
    const expected = { ...provincial, world, identityGeneration: identified.diagnostics }
    if (reference.violations.length > 0) {
      failures.push({ seed, stage: 'reference', errors: reference.violations })
      continue
    }
    const regeneratedWorld = generateGeographicWorld(seed, config)
    if (JSON.stringify(regeneratedWorld) !== JSON.stringify(expected)) {
      failures.push({ seed, stage: 'replay' })
      continue
    }
    replayed += 1
    if (provincial.batches.length > 1) regenerated.push({ seed, batches: provincial.batches.map((batch) => ({
      terrainAttempts: batch.terrainAttempts, territoryAttempts: batch.territoryAttempts, failure: batch.failure?.reason,
    })) })
    attemptsTerrain.push(provincial.batches.reduce((sum, batch) => sum + batch.terrainAttempts, 0))
    attemptsTerritory.push(provincial.batches.reduce((sum, batch) => sum + batch.territoryAttempts, 0))
    worldBytes.push(Buffer.byteLength(JSON.stringify(world), 'utf8'))
    provinceCounts.push(reference.provincial.provinceCount)
    provinceCoverages.push(validation.diagnostics.provinceCoverage)
    waterShares.push(validation.diagnostics.waterShare)
    for (const country of reference.provincial.countries) provinceSizes.push(...country.sizes)
    for (const country of reference.geography.countries) {
      countryAreas.push(country.area)
      foodPotential.push(country.foodPotential)
      materialPotential.push(country.materialPotential)
    }
    for (const diagnostic of Object.values(validation.diagnostics.countries)) {
      if (diagnostic) principalFields.push(diagnostic.mainFields)
    }
    landlocked += reference.territorial.countries.filter(({ coastal }) => !coastal).length
    const palette: string[] = []
    for (const country of Object.values(world.countries)) {
      if (!country) continue
      countries += 1
      namesCountry.add(country.name.toLowerCase())
      palette.push(country.color)
    }
    palettes.add(palette.sort().join(','))
    for (const province of Object.values(world.provinces)) {
      if (!province) continue
      provinces += 1
      namesProvince.add(province.name.toLowerCase())
    }
    collisions += identified.diagnostics.countryCollisions + identified.diagnostics.provinceCollisions
    fallback += identified.diagnostics.countryFallbacks + identified.diagnostics.provinceFallbacks
  }
  return {
    batch: profile.label, validAndReplayed: replayed, failures, regenerated, worldBytes: summarize(worldBytes),
    generationMs: summarize(generationMs), validationMs: summarize(validationMs), wallMs: performance.now() - wallStarted,
    attemptsTerrain: summarize(attemptsTerrain), attemptsTerritory: summarize(attemptsTerritory),
    countryAreas: summarize(countryAreas), provinceCounts: summarize(provinceCounts), provinceSizes: summarize(provinceSizes),
    provinceCoverages: summarize(provinceCoverages), waterShares: summarize(waterShares),
    foodPotential: summarize(foodPotential), materialPotential: summarize(materialPotential),
    countries, provinces, landlocked,
    twoFieldsInMain: principalFields.filter((fields) => fields === 2).length,
    zeroMaterial: materialPotential.filter((amount) => amount === 0).length,
    distinctCountryNames: namesCountry.size, distinctProvinceNames: namesProvince.size, distinctPalettes: palettes.size, collisions, fallback,
  }
}

const warmupSeeds = 20
for (let index = 0; index < warmupSeeds; index += 1) generateGeographicWorld(`aquecimento-${index}`)
console.log(JSON.stringify({ node: process.version, platform: process.platform, architecture: process.arch, release: release(), cpu: cpus()[0]?.model, warmupSeeds }))
for (const profile of validationBatches) {
  const stats = runBatch(profile)
  console.log(JSON.stringify(stats))
  if (stats.failures.length > 0) process.exitCode = 1
}
