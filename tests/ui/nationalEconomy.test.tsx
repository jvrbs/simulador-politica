import { assert, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createGame } from '../../src/engine/core/game.ts'
import { getEconomicActionAvailability } from '../../src/engine/systems/economicActions.ts'
import { CountryPanel } from '../../src/ui/features/country/CountryPanel.tsx'
import { NationalEconomy } from '../../src/ui/features/country/NationalFigures.tsx'
import { NationalHistory } from '../../src/ui/features/country/NationalHistory.tsx'
import { economicProposal, NationalPolicies } from '../../src/ui/features/country/NationalPolicies.tsx'
import { formatFraction, formatMoney, formatPeople, formatPercentage, formatResource } from '../../src/ui/features/country/nationalFormat.ts'

const id = 'country:1'
const tax = { type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.29 } } as const

function setup() {
  const game = createGame('0')
  assert(game.ok && game.engine.dispatch({ type: 'choose-country', countryId: id }).ok)
  return game.engine
}

it('formata moeda, pontos percentuais, pessoas e recursos nas respectivas unidades', () => {
  expect(formatMoney(240_000_000)).toBe('LM 240 bi')
  expect(formatMoney(-1_500)).toBe('−LM 1,5 mi')
  expect(formatResource(240_001)).toBe('240,001 un.')
  expect(formatPeople(20_000_000)).toBe('20.000.000')
  expect(formatFraction(0.225)).toBe('22,5%')
  expect(formatPercentage(6.5)).toBe('6,5%')
})

it('apresenta quatro áreas e reserva o formulário econômico para a nação escolhida', () => {
  const state = setup().getSnapshot()
  const overview = renderToStaticMarkup(<CountryPanel game={state} inspectedCountryId={id} selectedHexId={null} />)
  for (const section of ['Visão geral', 'Economia', 'Políticas', 'Histórico']) expect(overview).toContain(section)
  expect(overview).toContain('PIB real anual')
  const foreign = renderToStaticMarkup(<CountryPanel game={state} inspectedCountryId="country:2" selectedHexId={null} />)
  expect(foreign).toContain('Sávia Avenor')
  expect(foreign).toContain('Nação estrangeira')
  const policies = renderToStaticMarkup(<NationalPolicies game={state} countryId="country:2" onSubmit={async () => null} />)
  expect(policies).toContain('Somente sua nação aceita comandos')
  expect(policies).not.toContain('<form')
})

it('diferencia projeção inicial, fechamento realizado, cooldown e política no histórico', () => {
  const engine = setup()
  const initial = renderToStaticMarkup(<NationalEconomy game={engine.getSnapshot()} countryId={id} />)
  expect(initial).toContain('Ainda não existem resultados mensais')
  expect(initial).toContain('Cobertura projetada')
  expect(initial).not.toContain('Receita tributária')
  assert(engine.dispatch(tax).ok && engine.dispatch({ type: 'advance-days', days: 30 }).ok)
  const game = engine.getSnapshot()
  const next = renderToStaticMarkup(<NationalEconomy game={game} countryId={id} />)
  expect(next).toContain('janeiro de 2030')
  expect(next).toContain('Receita tributária')
  expect(next).toContain('Cobertura realizada')
  expect(next).toContain('Cobertura projetada')
  const policies = renderToStaticMarkup(<NationalPolicies game={game} countryId={id} onSubmit={async () => null} />)
  expect(policies).toContain('Cooldown · 2 fechamentos')
  const history = renderToStaticMarkup(<NationalHistory game={game} countryId={id} />)
  expect(history).toContain('25% → 29%')
  expect(history).toContain('01/01/2030')
  expect(history).toContain('Jogador')
  const ai = renderToStaticMarkup(<NationalHistory game={game} countryId="country:5" />)
  expect(ai).toContain('Última avaliação autônoma')
  expect(ai).toContain('Orel Dorenal')
})

it('converte entrada pt-BR e deixa limite, incremento e autoridade com o motor', () => {
  const game = setup().getSnapshot()
  const proposal = economicProposal('budget.set', '24,00', '17,29')
  expect(proposal).toEqual({ type: 'economic-action', actionId: 'budget.set', payload: { authorizedBudgetRate: 0.24, economyBasisPoints: 1729 } })
  expect(getEconomicActionAvailability(game, proposal)).toEqual({ ok: true })
  expect(getEconomicActionAvailability(game, economicProposal('tax.set', '80', ''))).toMatchObject({ ok: false, code: 'action-out-of-range' })
  expect(getEconomicActionAvailability(game, economicProposal('rate.set', '6,25', ''))).toMatchObject({ ok: false, code: 'action-invalid-increment' })
  expect(getEconomicActionAvailability(game, economicProposal('budget.set', '24', '17,299'))).toMatchObject({ ok: false, code: 'invalid-action-payload' })
  expect(economicProposal('tax.set', '', '')).toBeNull()
})
