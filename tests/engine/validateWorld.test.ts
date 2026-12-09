import { expect, it, vi } from 'vitest'
import type { WorldState } from '../../src/engine/model/world.ts'
import * as random from '../../src/engine/random/random.ts'
import * as selectors from '../../src/engine/selectors/countryTerritorialStats.ts'
import { getAllCountryTerritorialStats, getCountryTerritorialStats } from '../../src/engine/selectors/countryTerritorialStats.ts'
import { validateWorld } from '../../src/engine/world/validateWorld.ts'
import type { WorldValidationCode } from '../../src/engine/world/validateWorld.ts'
import { validationConfig, validationFixture, validationProvinceSize } from './worldValidationFixture.ts'

const validate = (value: unknown) => validateWorld(value, validationConfig, validationProvinceSize)
const world = validationFixture()

function withTile(index: number, overrides: Record<string, unknown>) {
  return { ...world, tiles: world.tiles.map((tile, i) => i === index ? { ...tile, ...overrides } : tile) }
}

function withCountry(overrides: Record<string, unknown>) {
  return { ...world, countries: { ...world.countries, 'country:a': { ...world.countries['country:a'], ...overrides } } }
}

function withProvince(overrides: Record<string, unknown>) {
  return { ...world, provinces: { ...world.provinces, 'province:a': { ...world.provinces['province:a'], ...overrides } } }
}

it('aceita o mapa manual com ilha, sobras provinciais e país sem potencial de materiais', () => {
  const result = validate(world)
  expect(result.ok, JSON.stringify(result.errors)).toBe(true)
  expect(result.errors).toEqual([])
  expect(result.warnings).toEqual([{ code: 'NO_MATERIAL_POTENTIAL', entityId: 'country:a', message: expect.any(String) }])
  expect(result.diagnostics).toMatchObject({
    terrain: { counts: { field: 21, forest: 8, mountain: 8, desert: 4, sea: 43 }, landComponents: [40, 1] },
    countries: {
      'country:a': { componentSizes: [20, 1], mainArea: 20, mainFields: 18, stats: { area: 21, materialPotential: 0, foodPotential: 190, unassignedLand: 11 } },
      'country:b': { componentSizes: [20], mainArea: 20, mainFields: 2, stats: { area: 20, materialPotential: 160, foodPotential: 20, unassignedLand: 10 } },
    },
  })
  expect(result.diagnostics?.provinceCoverage).toBe(20 / 41)
  expect(validate(JSON.parse(JSON.stringify(world)))).toEqual(result)
})

const corruptions: readonly { name: string; data: unknown; code: WorldValidationCode; id?: string }[] = [
  { name: 'hexágono duplicado', data: withTile(1, { ...world.tiles[0] }), code: 'DUPLICATE_ID', id: 'hex:0' },
  { name: 'posição duplicada', data: withTile(1, { q: 0, r: 0 }), code: 'DUPLICATE_POSITION', id: 'hex:1' },
  { name: 'hexágono ausente', data: { ...world, tiles: world.tiles.slice(1) }, code: 'TILE_COUNT' },
  { name: 'posição ausente', data: { ...world, tiles: world.tiles.slice(1) }, code: 'MISSING_POSITIONS' },
  { name: 'row-major', data: { ...world, tiles: [...world.tiles].reverse() }, code: 'ROW_MAJOR' },
  { name: 'coordenada fracionária', data: withTile(1, { q: 0.5 }), code: 'INVALID_COORDINATES', id: 'hex:1' },
  { name: 'coordenada externa', data: withTile(1, { r: -1 }), code: 'INVALID_COORDINATES', id: 'hex:1' },
  { name: 'terreno desconhecido', data: withTile(13, { terrain: 'swamp' }), code: 'UNKNOWN_TERRAIN', id: 'hex:13' },
  { name: 'mar com país', data: withTile(0, { countryId: 'country:a' }), code: 'SEA_OWNERSHIP', id: 'hex:0' },
  { name: 'mar em província', data: withTile(0, { provinceId: 'province:a' }), code: 'SEA_OWNERSHIP', id: 'hex:0' },
  { name: 'terra sem país', data: withTile(13, { countryId: null }), code: 'LAND_WITHOUT_COUNTRY', id: 'hex:13' },
  { name: 'país inexistente', data: withTile(13, { countryId: 'country:unknown' }), code: 'UNKNOWN_COUNTRY', id: 'hex:13' },
  { name: 'capital inexistente', data: withCountry({ capitalHexId: 'hex:unknown' }), code: 'CAPITAL_MISSING', id: 'country:a' },
  { name: 'capital marítima', data: withCountry({ capitalHexId: 'hex:0' }), code: 'CAPITAL_AT_SEA', id: 'country:a' },
  { name: 'país sem terra', data: { ...world, countries: { ...world.countries, 'country:empty': { id: 'country:empty', name: 'Calviora', color: '#FFFFFF', capitalHexId: 'hex:0' } } }, code: 'COUNTRY_EMPTY', id: 'country:empty' },
  { name: 'capital estrangeira', data: withCountry({ capitalHexId: 'hex:18' }), code: 'CAPITAL_WRONG_COUNTRY', id: 'country:a' },
  { name: 'capital na ilha', data: withCountry({ capitalHexId: 'hex:76' }), code: 'CAPITAL_OUTSIDE_LARGEST', id: 'country:a' },
  { name: 'principal insuficiente', data: withCountry({ capitalHexId: 'hex:76' }), code: 'MAIN_AREA', id: 'country:a' },
  { name: 'principal com um campo', data: withTile(19, { terrain: 'forest' }), code: 'MAIN_FIELDS', id: 'country:b' },
  { name: 'província inexistente', data: withTile(13, { provinceId: 'province:unknown' }), code: 'UNKNOWN_PROVINCE', id: 'hex:13' },
  { name: 'província vazia', data: { ...world, provinces: { ...world.provinces, 'province:empty': { id: 'province:empty', name: 'Briviana', countryId: 'country:a' } } }, code: 'PROVINCE_EMPTY', id: 'province:empty' },
  { name: 'província desconectada', data: withTile(76, { provinceId: 'province:a' }), code: 'PROVINCE_DISCONNECTED', id: 'province:a' },
  { name: 'província com uma célula', data: { ...world, tiles: world.tiles.map((tile, i) => tile.provinceId === 'province:a' && i !== 13 ? { ...tile, provinceId: null } : tile) }, code: 'PROVINCE_SIZE', id: 'province:a' },
  { name: 'província sobre fronteira', data: withTile(18, { provinceId: 'province:a' }), code: 'PROVINCE_BORDER', id: 'province:a' },
  { name: 'chave incompatível', data: withProvince({ id: 'province:outro' }), code: 'DICTIONARY_KEY', id: 'province:outro' },
  { name: 'prefixo inválido', data: withTile(1, { id: 'country:1' }), code: 'INVALID_ID' },
  { name: 'nome duplicado em caixa distinta', data: withCountry({ name: 'sÁLUOSA' }), code: 'DUPLICATE_NAME', id: 'province:a' },
  { name: 'nome não NFC', data: withCountry({ name: 'Arrae\u0301lia' }), code: 'INVALID_NAME', id: 'country:a' },
  { name: 'cor inválida', data: withCountry({ color: '#rrggbb' }), code: 'INVALID_COLOR', id: 'country:a' },
  { name: 'cor duplicada com caixa distinta', data: withCountry({ color: '#6bb9b2' }), code: 'DUPLICATE_COLOR', id: 'country:b' },
  { name: 'NaN', data: withTile(1, { q: NaN }), code: 'INVALID_JSON' },
  { name: 'Infinity', data: withTile(1, { q: Infinity }), code: 'INVALID_JSON' },
  { name: 'BigInt', data: { ...world, extra: 1n }, code: 'INVALID_JSON' },
  { name: 'objeto incompleto', data: { width: 12, height: 7, tiles: [] }, code: 'INVALID_STRUCTURE' },
  { name: 'tipo inesperado', data: 'world', code: 'INVALID_STRUCTURE' },
  { name: 'dimensões inválidas', data: { ...world, width: 0 }, code: 'INVALID_DIMENSIONS' },
]

it.each(corruptions)('detecta $name pelo código $code', ({ data, code, id }) => {
  const result = validate(data)
  expect(result.ok).toBe(false)
  expect(result.errors).toContainEqual(expect.objectContaining({ code, ...(id === undefined ? {} : { entityId: id }) }))
})

it('recusa ciclos, arrays esparsos e acessores sem invocar código de serialização', () => {
  const cycle = { ...world, extra: {} }
  cycle.extra = cycle
  const getter = vi.fn(() => 'valor')
  const accessor = Object.defineProperty({ ...world }, 'extra', { get: getter, enumerable: true })
  const sparse: unknown[] = world.tiles.slice()
  sparse.length += 1
  for (const bad of [cycle, accessor, { ...world, tiles: sparse }, { ...world, toJSON: () => null }]) {
    expect(validate(bad)).toMatchObject({ ok: false, errors: [{ code: 'INVALID_JSON' }] })
  }
  expect(getter).not.toHaveBeenCalled()
})

it('verifica limites de terreno, países e províncias usando a configuração informada', () => {
  const changed: WorldState = {
    ...world,
    tiles: world.tiles.map((tile) => tile.terrain === 'sea' || tile.terrain === 'field' ? tile : { ...tile, terrain: 'field' }),
  }
  const terrainConfig = { ...validationConfig, water: { min: 0.35, target: 0.40, max: 0.45 }, countryCount: 3 }
  const result = validateWorld(changed, terrainConfig, { min: 4, max: 9 })
  expect(result.errors.map(({ code }) => code)).toEqual(expect.arrayContaining([
    'MISSING_TERRAIN', 'WATER_RANGE', 'BIOME_RANGE', 'LAND_SHORTAGE', 'TERRITORIAL_CAPACITY', 'COUNTRY_COUNT', 'PROVINCE_SIZE',
  ]))
  expect(validateWorld(world, { ...validationConfig, countryCount: 0 })).toMatchObject({ ok: false, errors: [{ code: 'INVALID_CONFIG' }] })
  expect(validateWorld(world, validationConfig, { min: 8, max: 7 })).toMatchObject({ ok: false, errors: [{ code: 'INVALID_CONFIG' }] })
})

it('detecta fragmentação de terra e mar e perda de agrupamento dos biomas', () => {
  const landBreak: WorldState = {
    ...world, tiles: world.tiles.map((tile, i) => i % 12 === 5 || i % 12 === 6
      ? { ...tile, terrain: 'sea', countryId: null, provinceId: null } : tile),
  }
  const seaBreak: WorldState = {
    ...world, tiles: world.tiles.map((tile, i) => i === 36 || i === 47
      ? { ...tile, terrain: 'field', countryId: i === 36 ? 'country:a' : 'country:b', provinceId: null } : tile),
  }
  const extraIslands: WorldState = {
    ...world, tiles: world.tiles.map((tile, i) => i === 72 || i === 83
      ? { ...tile, terrain: 'field', countryId: 'country:a', provinceId: null } : tile),
  }
  const noisy: WorldState = {
    ...world, tiles: world.tiles.map((tile, i) => tile.terrain === 'sea' ? tile : { ...tile, terrain: i % 2 ? 'field' : 'forest' }),
  }
  expect(validate(landBreak).errors).toContainEqual(expect.objectContaining({ code: 'LAND_MASS' }))
  expect(validate(seaBreak).errors).toContainEqual(expect.objectContaining({ code: 'SEA_MASS' }))
  expect(validate(extraIslands).errors).toContainEqual(expect.objectContaining({ code: 'SMALL_ISLANDS' }))
  expect(validate(noisy).errors).toContainEqual(expect.objectContaining({ code: 'BIOME_CLUSTERING' }))
})

it('sinaliza divergência entre os hexágonos e o resultado do seletor', () => {
  const stats = getAllCountryTerritorialStats(world)
  const country = stats['country:a']
  if (!country) throw new Error('País de referência ausente.')
  country.materialPotential = 1
  const selector = vi.spyOn(selectors, 'getAllCountryTerritorialStats').mockReturnValueOnce(stats)
  try {
    expect(validate(world).errors).toContainEqual(expect.objectContaining({ code: 'DERIVED_STATS', entityId: 'country:a' }))
  } finally {
    selector.mockRestore()
  }
})

it('é puro e os seletores concordam com a validação sem consumir PRNG', () => {
  const input = validationFixture()
  Object.freeze(input)
  Object.freeze(input.tiles)
  for (const tile of input.tiles) Object.freeze(tile)
  const createRandom = vi.spyOn(random, 'createRandom')
  const config = Object.freeze({ ...validationConfig, water: Object.freeze({ ...validationConfig.water }), landTargets: Object.freeze({ ...validationConfig.landTargets }) })
  try {
    const first = validateWorld(input, config, validationProvinceSize)
    expect(validateWorld(input, config, validationProvinceSize)).toEqual(first)
    for (const [id, stats] of Object.entries(getAllCountryTerritorialStats(input))) {
      if (id === 'country:a' || id === 'country:b') {
        expect(getCountryTerritorialStats(input, id)).toEqual(stats)
        expect(first.diagnostics?.countries[id]?.stats).toEqual(stats)
      }
    }
    expect(input).toEqual(validationFixture())
    expect(config).toEqual(validationConfig)
    expect(createRandom).not.toHaveBeenCalled()
  } finally {
    createRandom.mockRestore()
  }
})
