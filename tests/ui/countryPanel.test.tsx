import { assert, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createGame } from '../../src/engine/core/game.ts'
import { CountryPanel } from '../../src/ui/features/country/CountryPanel.tsx'
import { CountryList } from '../../src/ui/features/country/CountryList.tsx'
import { MapModeSelector } from '../../src/ui/features/map/MapModeSelector.tsx'
import { WorldScreen } from '../../src/ui/screens/WorldScreen.tsx'
import { drawPoliticalMap, edgeStyles } from '../../src/ui/features/map/renderer.ts'
import type { MapDrawingContext } from '../../src/ui/features/map/renderer.ts'
import { projectPoliticalMap } from '../../src/ui/features/map/politicalMap.ts'
import { drawingBuffer, fitCamera } from '../../src/ui/features/map/camera.ts'

function snapshot(seed = '0') {
  const result = createGame(seed)
  assert(result.ok)
  return result.engine.getSnapshot()
}

describe('painel nacional', () => {
  it('exibe os indicadores reais de Arraélia da seed 0 e percentuais sobre a área terrestre', () => {
    const game = snapshot()
    const country = Object.values(game.world.countries).find((country) => country?.name === 'Arraélia')
    assert(country)
    expect(game.countryTerritorialStats[country.id]).toMatchObject({ area: 89, provinceCount: 6, terrainCounts: { field: 38, forest: 4, mountain: 41, desert: 6 }, foodPotential: 380, materialPotential: 524 })
    const html = renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={country.id} selectedHexId={country.capitalHexId} />)
    for (const text of ['Arraélia', '89', '42,7%', '4,5%', '46,1%', '6,7%', '380', '524', country.capitalHexId, 'Província:', 'Os fluxos realizados ficam em Economia']) expect(html).toContain(text)
  })

  it.each(['0', '32', '64'])('mantém contagens, percentuais e potenciais do snapshot para todos os países da seed %s', (seed) => {
    const game = snapshot(seed)
    for (const country of Object.values(game.world.countries)) {
      assert(country)
      const stats = game.countryTerritorialStats[country.id]
      assert(stats)
      const tiles = game.world.tiles.filter((tile) => tile.countryId === country.id)
      expect(stats.area).toBe(tiles.length)
      const fractions = Object.values(stats.terrainCounts).map((count) => count / stats.area)
      expect(fractions.reduce((total, fraction) => total + fraction, 0)).toBeCloseTo(1, 12)
      expect(stats.provinceCount).toBe(new Set(tiles.map((tile) => tile.provinceId).filter((id) => id !== null)).size)
      expect(stats.unassignedLand).toBe(tiles.filter((tile) => tile.provinceId === null).length)
      const html = renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={country.id} selectedHexId={null} />)
      for (const value of [stats.foodPotential, stats.materialPotential]) expect(html).toContain(`${new Intl.NumberFormat('pt-BR').format(value)} unidades/mês`)
    }
  })

  it('mostra orientação inicial, mar e terra sem província sem inventar dados', () => {
    const game = snapshot('4')
    const unassigned = game.world.tiles.find((tile) => tile.terrain !== 'sea' && tile.provinceId === null)
    const sea = game.world.tiles.find((tile) => tile.terrain === 'sea')
    assert(unassigned && sea)
    expect(renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={null} selectedHexId={null} />)).toContain('use a lista de países')
    expect(renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={null} selectedHexId={sea.id} />)).toContain('Sem país ou província')
    expect(renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={unassigned.countryId} selectedHexId={unassigned.id} />)).toContain('Terra sem província')
  })

  it('apresenta zero materiais de um país gerado sem tratar zero como ausência', () => {
    const game = snapshot('4')
    const country = Object.values(game.world.countries).find((country) => country && game.countryTerritorialStats[country.id]?.materialPotential === 0)
    assert(country)
    const html = renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={country.id} selectedHexId={null} />)
    expect(html).toContain('<dt>Materiais</dt><dd>0 unidades/mês</dd>')
  })

  it('lista os oito países reais como botões nativos e reflete a inspeção controlada', () => {
    const game = snapshot()
    const country = Object.values(game.world.countries)[0]
    assert(country)
    const html = renderToStaticMarkup(<CountryList countries={game.world.countries} inspectedCountryId={country.id} onInspect={() => {}} />)
    expect(html.match(/<button/g)).toHaveLength(8)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    for (const country of Object.values(game.world.countries)) {
      assert(country)
      expect(html).toContain(country.name)
      expect(html).toContain(country.color)
    }
  })

  it('inicia cada partida com modo político e sem inspeção ou escolha de nação na UI', () => {
    for (const seed of ['0', '32', '0']) {
      const html = renderToStaticMarkup(<WorldScreen game={snapshot(seed)} />)
      expect(html).toContain('Nenhuma nação selecionada')
      expect(html).toContain('Inspeção nacional')
      expect(html).not.toContain('aria-pressed="true"')
      expect(html).not.toContain('Escolher nação')
      expect(html).toContain('Mapa · Político')
    }
  })
})

describe('desenho compartilhado', () => {
  it.each(['political', 'terrain', 'province'] as const)('usa hachura apenas nas terras sem província do modo provincial: %s', (mode) => {
    const game = snapshot('4')
    const map = projectPoliticalMap(game.world)
    const buffer = drawingBuffer({ width: 700, height: 400 }, 1)
    const camera = fitCamera(map.bounds, { width: 700, height: 400 })
    const context: MapDrawingContext = {
      beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
      stroke: vi.fn(), arc: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), clip: vi.fn(), restore: vi.fn(),
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'round',
    }
    drawPoliticalMap(context, map, camera, buffer, null, mode)
    const count = game.world.tiles.filter((tile) => tile.terrain !== 'sea' && tile.provinceId === null).length
    expect(count).toBeGreaterThan(0)
    expect(context.clip).toHaveBeenCalledTimes(mode === 'province' ? count : 0)
    expect(context.restore).toHaveBeenCalledTimes(mode === 'province' ? count : 0)
  })

  it.each(['political', 'terrain', 'province'] as const)('preserva a câmera, desenha oito capitais e destaca todos os territórios no modo %s', (mode) => {
    const game = snapshot()
    const map = projectPoliticalMap(game.world)
    const country = Object.values(game.world.countries)[0]
    assert(country)
    const buffer = drawingBuffer({ width: 700, height: 400 }, 1)
    const camera = Object.freeze({ ...fitCamera(map.bounds, { width: 700, height: 400 }), zoom: 15 })
    let highlighted = 0
    const context: MapDrawingContext = {
      beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
      fill() { if (this.fillStyle === 'rgba(255, 237, 184, 0.28)') highlighted += 1 },
      stroke: vi.fn(), arc: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), clip: vi.fn(), restore: vi.fn(),
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'round',
    }
    drawPoliticalMap(context, map, camera, buffer, null, mode, country.id)
    expect(context.arc).toHaveBeenCalledTimes(16)
    expect(highlighted).toBe(game.countryTerritorialStats[country.id]?.area)
    expect(context.setTransform).toHaveBeenLastCalledWith(camera.zoom, 0, 0, camera.zoom, camera.x, camera.y)
    expect(edgeStyles.border.width).toBeGreaterThan(edgeStyles.province.width)
  })

  it('oferece legendas coerentes e controles de modo nativos', () => {
    const html = renderToStaticMarkup(<MapModeSelector mode="terrain" onChange={() => {}} />)
    expect(html.match(/type="radio"/g)).toHaveLength(3)
    for (const label of ['Campo', 'Floresta', 'Montanha', 'Deserto', 'Mar']) expect(html).toContain(label)
    expect(renderToStaticMarkup(<MapModeSelector mode="province" onChange={() => {}} />)).toContain('Terra sem província')
  })
})
