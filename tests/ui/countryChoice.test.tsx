import { renderToStaticMarkup } from 'react-dom/server'
import { assert, expect, it } from 'vitest'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import { createLocalEngine } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { CountryList } from '../../src/ui/features/country/CountryList.tsx'
import { CountryPanel } from '../../src/ui/features/country/CountryPanel.tsx'
import { WorldScreen } from '../../src/ui/screens/WorldScreen.tsx'

async function fixture() {
  const local = createLocalEngine('0')
  assert(local.ok)
  const session = await createGameSession(local.port)
  const { game } = session.getSnapshot()
  assert(game)
  const countries = Object.values(game.world.countries)
  const arra = countries.find((country) => country?.name === 'Arraélia')
  const celseena = countries.find((country) => country?.name === 'Celseena')
  assert(arra && celseena)
  return { session, game, arra, celseena }
}

const actions = { onRequest: () => {}, onCancel: () => {}, onConfirm: () => {} }

it('começa na revisão zero e não oferece escolha sem inspeção no WorldScreen', async () => {
  const { session, game } = await fixture()
  expect(game).toMatchObject({ selectedPlayerCountryId: null, revision: 0 })
  const html = renderToStaticMarkup(<WorldScreen game={game} onChooseCountry={() => {}} />)
  expect(html).toContain('Nenhuma nação selecionada')
  expect(html).not.toContain('Jogar com')
  session.dispose()
})

it('exibe na confirmação exatamente o país inspecionado e o aviso de definitividade', async () => {
  const { session, game, arra } = await fixture()
  const html = renderToStaticMarkup(
    <CountryPanel game={game} inspectedCountryId={arra.id} selectedHexId={null} choice={{ ...actions, confirming: true }} />,
  )
  expect(html).toContain('Escolher <strong>Arraélia</strong>? A escolha é definitiva nesta partida.')
  expect(html).toContain('Confirmar escolha')
  expect(html).toContain('Cancelar')
  session.dispose()
})

it('identifica no cabeçalho, painel e lista a nação publicada e preserva a inspeção estrangeira', async () => {
  const { session, arra, celseena } = await fixture()
  await session.dispatch({ type: 'choose-country', countryId: arra.id })
  const { game } = session.getSnapshot()
  assert(game)
  const screen = renderToStaticMarkup(<WorldScreen game={game} />)
  const own = renderToStaticMarkup(<CountryPanel game={game} inspectedCountryId={arra.id} selectedHexId={null} />)
  const foreign = renderToStaticMarkup(
    <CountryPanel game={game} inspectedCountryId={celseena.id} selectedHexId={null} choice={{ ...actions, confirming: false }} />,
  )
  const list = renderToStaticMarkup(
    <CountryList countries={game.world.countries} inspectedCountryId={celseena.id} onInspect={() => {}}
      selectedPlayerCountryId={game.selectedPlayerCountryId} />,
  )
  expect(screen).toContain('<strong>Minha nação</strong> · Arraélia')
  expect(own).toContain('Minha nação · Escolha definitiva nesta partida')
  expect(foreign).toContain('Nação estrangeira')
  expect(foreign).not.toContain('Jogar com')
  expect(list).toMatch(/aria-pressed="false"[^>]*>.*?Arraélia<small[^>]*>Minha nação/)
  expect(list).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Celseena/)
  session.dispose()
})

it('publica uma única revisão, conserva geografia e RNG e rejeita uma troca de país', async () => {
  const { session, game, arra, celseena } = await fixture()
  const before = await session.exportState()
  const result = await session.dispatch({ type: 'choose-country', countryId: arra.id })
  expect(result).toMatchObject({ ok: true, revision: 1 })
  const accepted = session.getSnapshot()
  expect(accepted.game?.selectedPlayerCountryId).toBe(arra.id)
  expect(accepted.game?.world).toBe(game.world)
  expect(accepted.game?.countryTerritorialStats).toBe(game.countryTerritorialStats)
  expect(await session.dispatch({ type: 'choose-country', countryId: celseena.id }))
    .toMatchObject({ ok: false, code: 'country-already-chosen', revision: 1 })
  expect(session.getSnapshot()).toBe(accepted)
  delete before.governors[arra.id]
  expect(await session.exportState()).toEqual({ ...before, selectedPlayerCountryId: arra.id, revision: 1 })
  session.dispose()
})

it('encerra a escolha com a sessão e volta à revisão zero na mesma seed', async () => {
  const first = await fixture()
  await first.session.dispatch({ type: 'choose-country', countryId: first.arra.id })
  first.session.dispose()
  const second = await fixture()
  expect(first.session.getSnapshot()).toEqual({ status: 'disposed', game: null })
  expect(second.session.getSnapshot().game).toMatchObject({ selectedPlayerCountryId: null, revision: 0 })
  expect(second.game.world).toEqual(first.game.world)
  expect(second.game.world).not.toBe(first.game.world)
  second.session.dispose()
})
