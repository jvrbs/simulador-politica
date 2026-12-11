import { assert, describe, expect, it } from 'vitest'
import { createGame } from '../../src/engine/core/game.ts'
import { axialToIndex, getAxialNeighbors } from '../../src/engine/world/hexGeometry.ts'
import { cellFill, projectPoliticalMap } from '../../src/ui/features/map/politicalMap.ts'
import { provinceColors, terrainPalette, unassignedLandColor } from '../../src/ui/features/map/mapMode.ts'
import { emptyInspection, inspectCountry, inspectHex } from '../../src/ui/features/map/inspection.ts'
import { axialToPoint, hexIndexAtPoint } from '../../src/ui/features/map/hexLayout.ts'
import type { Point } from '../../src/ui/features/map/hexLayout.ts'
import { fitCamera, panCamera, screenToWorld, worldToScreen, zoomCamera } from '../../src/ui/features/map/camera.ts'

function gameFor(seed: string) {
  const result = createGame(seed)
  assert(result.ok)
  return result.engine
}

describe.each(['0', '32', '64'])('modos e inspeção da seed %s', (seed) => {
  const engine = gameFor(seed)
  const game = engine.getSnapshot()
  const { world } = game
  const map = projectPoliticalMap(world)

  it('reutiliza cores nacionais e aplica a paleta exata aos cinco terrenos', () => {
    expect(Object.values(terrainPalette).map(({ color }) => color)).toEqual(['#A8BC79', '#3F734D', '#979DA5', '#DBBA7D', '#245577'])
    world.tiles.forEach((tile, index) => {
      expect(cellFill(map.cells[index], 'political')).toBe(tile.countryId === null ? '#245577' : world.countries[tile.countryId]?.color)
      expect(cellFill(map.cells[index], 'terrain')).toBe(terrainPalette[tile.terrain].color)
      if (tile.terrain === 'sea') expect(cellFill(map.cells[index], 'province')).toBe('#245577')
      else if (tile.provinceId === null) {
        expect(cellFill(map.cells[index], 'province')).toBe(unassignedLandColor)
        expect(map.cells[index].unassigned).toBe(true)
      }
    })
  })

  it('colore províncias vizinhas diferentemente com ordem estável e sem sorteios', () => {
    const colors = provinceColors(world)
    expect(provinceColors(world)).toEqual(colors)
    expect(provinceColors({ ...world, provinces: Object.fromEntries(Object.entries(world.provinces).reverse()) })).toEqual(colors)
    let adjacentPairs = 0
    for (const tile of world.tiles) {
      if (tile.provinceId === null) continue
      for (const position of getAxialNeighbors(tile)) {
        const index = axialToIndex(position, world)
        if (index === null) continue
        const other = world.tiles[index].provinceId
        if (other !== null && other !== tile.provinceId) {
          expect(colors.get(tile.provinceId)).not.toBe(colors.get(other))
          adjacentPairs += 1
        }
      }
    }
    expect(adjacentPairs).toBeGreaterThan(0)
  })

  it('separa fronteiras provinciais e nacionais sem emitir nenhuma aresta duplicada', () => {
    expect(map.edges.province.length).toBeGreaterThan(0)
    expect(map.edges.border.length).toBeGreaterThan(0)
    const pointKey = ({ x, y }: Point) => `${Math.round(x * 1e8)},${Math.round(y * 1e8)}`
    const keys = Object.values(map.edges).flat().map(({ start, end }) => [pointKey(start), pointKey(end)].sort().join('|'))
    expect(new Set(keys).size).toBe(keys.length)
    let national = 0
    let provincial = 0
    world.tiles.forEach((tile, tileIndex) => {
      for (const position of getAxialNeighbors(tile)) {
        const index = axialToIndex(position, world)
        if (index === null || index < tileIndex) continue
        const other = world.tiles[index]
        if (tile.countryId !== null && other.countryId !== null && tile.countryId !== other.countryId) national += 1
        if (tile.countryId === other.countryId && tile.provinceId !== other.provinceId) provincial += 1
      }
    })
    expect(map.edges.border).toHaveLength(national)
    expect(map.edges.province).toHaveLength(provincial)
  })

  it('preserva todas as capitais e encontra seus países após zoom e deslocamento', () => {
    const viewport = { width: 700, height: 400 }
    const fit = fitCamera(map.bounds, viewport)
    const camera = panCamera(zoomCamera(fit, 2, { x: 350, y: 200 }, map.bounds, viewport), { x: 30, y: -20 }, map.bounds, viewport)
    const before = { ...camera }
    expect(map.capitals).toEqual(world.tiles.filter((tile) => Object.values(world.countries).some((country) => country?.capitalHexId === tile.id)).map((tile) => axialToPoint(tile)))
    for (const capital of map.capitals) {
      const index = hexIndexAtPoint(screenToWorld(worldToScreen(capital, camera), camera), world)
      assert(index !== null)
      const inspection = inspectHex(world, world.tiles[index].id)
      expect(inspection.inspectedCountryId).toBe(world.tiles[index].countryId)
      expect(inspectCountry(world, world.tiles[index].countryId ?? 'country:missing').selectedHexId).toBeNull()
    }
    expect(camera).toEqual(before)
  })

  it('limpa a inspeção nacional no mar e fora da grade e a hexagonal na lista', () => {
    const land = world.tiles.find((tile) => tile.countryId !== null)
    const sea = world.tiles.find((tile) => tile.terrain === 'sea')
    assert(land?.countryId && sea)
    expect(inspectHex(world, land.id)).toEqual({ inspectedCountryId: land.countryId, selectedHexId: land.id })
    expect(inspectCountry(world, land.countryId)).toEqual({ inspectedCountryId: land.countryId, selectedHexId: null })
    expect(inspectHex(world, sea.id)).toEqual({ inspectedCountryId: null, selectedHexId: sea.id })
    expect(inspectHex(world, null)).toEqual(emptyInspection)
    expect(inspectHex(world, 'hex:missing')).toEqual(emptyInspection)
    expect(inspectCountry(world, 'country:missing')).toEqual(emptyInspection)
  })

  it('mantém referência do snapshot, revisão, RNG e escolha autoritativa após consultas', () => {
    const before = engine.exportState()
    for (const cell of map.cells) {
      for (const mode of ['political', 'terrain', 'province'] as const) cellFill(cell, mode)
      inspectHex(world, cell.id)
      if (cell.countryId !== null) inspectCountry(world, cell.countryId)
    }
    expect(engine.getSnapshot()).toBe(game)
    expect(engine.exportState()).toEqual(before)
    const country = Object.values(world.countries)[0]
    assert(country)
    engine.dispatch({ type: 'choose-country', countryId: country.id })
    const chosen = engine.exportState()
    for (const other of Object.values(world.countries)) if (other) inspectCountry(world, other.id)
    expect(engine.exportState()).toEqual(chosen)
    expect(chosen.selectedPlayerCountryId).toBe(country.id)
  })
})

it('inclui ilhas no destaque por país sem depender de uma busca de conectividade', () => {
  const world = gameFor('13').getSnapshot().world
  const island = world.tiles.find((tile) => tile.countryId !== null && getAxialNeighbors(tile).every((position) => {
    const index = axialToIndex(position, world)
    return index === null || world.tiles[index].countryId !== tile.countryId
  }))
  assert(island?.countryId)
  const inspection = inspectHex(world, island.id)
  const highlighted = projectPoliticalMap(world).cells.filter((cell) => cell.countryId === inspection.inspectedCountryId)
  expect(highlighted.some((cell) => cell.id === island.id)).toBe(true)
  expect(highlighted).toHaveLength(world.tiles.filter((tile) => tile.countryId === island.countryId).length)
})

it('diferencia terras sem província de qualquer província e do mar', () => {
  const world = gameFor('4').getSnapshot().world
  const map = projectPoliticalMap(world)
  const unassigned = map.cells.filter((cell) => cell.unassigned)
  expect(unassigned.length).toBeGreaterThan(0)
  for (const cell of unassigned) {
    expect(cellFill(cell, 'province')).toBe(unassignedLandColor)
    expect(cellFill(cell, 'province')).not.toBe(terrainPalette.sea.color)
    expect([...provinceColors(world).values()]).not.toContain(cellFill(cell, 'province'))
    const inspection = inspectHex(world, cell.id)
    expect(inspection.inspectedCountryId).toBe(cell.countryId)
    expect(inspection.selectedHexId).toBe(cell.id)
  }
})
