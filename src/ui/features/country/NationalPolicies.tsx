import { useEffect, useRef, useState } from 'react'
import type { ComponentRef, FormEvent } from 'react'
import { allocationBasis, economicActionRules, maintenanceBasisPoints } from '../../../engine/config/economicActions.ts'
import type { CommandResult } from '../../../engine/core/game.ts'
import type { CountryNationalState } from '../../../engine/model/countryNationalState.ts'
import { economicActionIds, isStance } from '../../../engine/model/economicPolicy.ts'
import type { EconomicActionId } from '../../../engine/model/economicPolicy.ts'
import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { CountryId } from '../../../engine/model/world.ts'
import { getEconomicActionAvailability, getEconomicActionCooldowns } from '../../../engine/systems/economicActions.ts'
import type { EconomicActionCommand } from '../../../engine/systems/economicActions.ts'
import layout from '../../styles/layout.module.css'
import { FigureList } from './NationalFigures.tsx'
import { actionLabels, formatFraction, formatIndex, formatPercentage, formatPercentagePoints, stanceLabel } from './nationalFormat.ts'
import styles from './NationalPanel.module.css'

// eslint-disable-next-line no-unused-vars -- Assinatura do callback de despacho da sessão.
export type SubmitEconomicAction = (command: EconomicActionCommand) => Promise<CommandResult | null>

function readDecimal(text: string): number {
  const value = text.trim()
  return /^[+-]?\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : NaN
}

export function economicProposal(actionId: EconomicActionId, value: string, economy: string): EconomicActionCommand | null {
  const number = readDecimal(value)
  if (!Number.isFinite(number)) return null
  const type = 'economic-action'
  switch (actionId) {
    case 'tax.set': return { type, actionId, payload: { taxRate: number / 100 } }
    case 'rate.set': return { type, actionId, payload: { policyRate: number } }
    case 'policy.stance': return isStance(number) ? { type, actionId, payload: { target: number } } : null
    case 'budget.set': {
      const scaled = readDecimal(economy) * (allocationBasis / 100)
      if (!Number.isFinite(scaled)) return null
      const nearest = Math.round(scaled)
      const points = Math.abs(scaled - nearest) <= Math.abs(scaled) * Number.EPSILON * 2 ? nearest : scaled
      return { type, actionId, payload: { authorizedBudgetRate: number / 100, economyBasisPoints: points } }
    }
  }
}

function actionLimits(id: EconomicActionId): string {
  if (id === 'policy.stance') return 'Austeridade, neutra ou estímulo'
  const rule = economicActionRules[id]
  const format = id === 'rate.set' ? formatPercentage : formatFraction
  const scale = id === 'rate.set' ? 1 : 100
  const range = `${format(rule.min)} a ${format(rule.max)} · alteração de até ${formatPercentagePoints(rule.maxChange * scale)}`
  return 'stepsPerUnit' in rule ? `${range} · passo de ${formatPercentagePoints(scale / rule.stepsPerUnit)}` : range
}

function proposedValue(command: EconomicActionCommand): string {
  switch (command.actionId) {
    case 'tax.set': return formatFraction(command.payload.taxRate)
    case 'budget.set': return `${formatFraction(command.payload.authorizedBudgetRate)} do PIB · ${formatFraction(command.payload.economyBasisPoints / allocationBasis)} para economia`
    case 'rate.set': return formatPercentage(command.payload.policyRate)
    case 'policy.stance': return stanceLabel(command.payload.target)
  }
}

function draftPercent(fraction: number): string {
  const [coefficient, exponent] = fraction.toExponential().split('e')
  return String(Number(`${coefficient}e${Number(exponent) + 2}`)).replace('.', ',')
}

function initialDraft(country: CountryNationalState, action: EconomicActionId) {
  const { taxRate, authorizedBudgetRate, policyRate, budgetAllocation } = country.publicFinances
  const value = action === 'tax.set' ? draftPercent(taxRate) : action === 'budget.set' ? draftPercent(authorizedBudgetRate)
    : action === 'rate.set' ? String(policyRate).replace('.', ',') : String(country.economicPolicy.stanceTarget)
  return { value, economy: draftPercent(budgetAllocation.economy) }
}

export function NationalPolicies({ game, countryId, onSubmit }: {
  game: GameSnapshot
  countryId: CountryId
  onSubmit?: SubmitEconomicAction
}) {
  const country = game.countryNationalStates[countryId]
  if (!country) return null
  const current = country.publicFinances
  const { budgetAllocation, socialAllocation } = current
  const canAct = game.selectedPlayerCountryId === countryId
  const remaining = getEconomicActionCooldowns(game.day, country)
  return <>
    <h3>Políticas vigentes</h3>
    <FigureList values={[
      ['Carga tributária', formatFraction(current.taxRate)], ['Orçamento operacional', formatFraction(current.authorizedBudgetRate)],
      ['Juros de política ao ano', formatPercentage(current.policyRate)],
      ['Orientação desejada', stanceLabel(country.economicPolicy.stanceTarget)],
      ['Intensidade efetiva (−1 a +1)', formatIndex(country.economicPolicy.stanceEffective)],
    ]} />
    <details className={styles.details}>
      <summary>Repartição vigente do orçamento</summary>
      <FigureList values={[
        ['Economia', formatFraction(budgetAllocation.economy)], ['Desenvolvimento social', formatFraction(budgetAllocation.social)],
        ['Manutenção nacional', formatFraction(budgetAllocation.maintenance)], ['Saúde dentro do social', formatFraction(socialAllocation.health)],
        ['Educação dentro do social', formatFraction(socialAllocation.education)], ['Proteção social dentro do social', formatFraction(socialAllocation.welfare)],
      ]} />
    </details>
    <h3>Disponibilidade</h3>
    <FigureList values={remaining.map(({ id, remainingMonths }) => [
      actionLabels[id],
      remainingMonths > 0 ? `Cooldown · ${remainingMonths} ${remainingMonths === 1 ? 'fechamento' : 'fechamentos'}`
        : canAct ? 'Disponível' : 'Consulta',
    ])} />
    {canAct ? <PolicyForm game={game} country={country} onSubmit={onSubmit} /> : <p className={styles.note}>
      {game.selectedPlayerCountryId === null ? 'Escolha uma nação para tomar decisões econômicas.' : 'Somente sua nação aceita comandos do jogador.'}
    </p>}
  </>
}

function PolicyForm({ game, country, onSubmit }: { game: GameSnapshot; country: CountryNationalState; onSubmit?: SubmitEconomicAction }) {
  const [actionId, setActionId] = useState<EconomicActionId>('tax.set')
  const [draft, setDraft] = useState<{ value: string; economy: string } | null>(null)
  const [confirmation, setConfirmation] = useState<EconomicActionCommand | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null)
  const active = useRef<object | null>(null)
  const confirmButton = useRef<ComponentRef<'button'>>(null)
  const actionSelect = useRef<ComponentRef<'select'>>(null)
  useEffect(() => () => { active.current = null }, [])
  useEffect(() => {
    if (confirmation) confirmButton.current?.focus()
  }, [confirmation])

  const shown = draft ?? initialDraft(country, actionId)
  const proposal = economicProposal(actionId, shown.value, shown.economy)
  const availability = proposal && getEconomicActionAvailability(game, proposal)
  const valid = availability?.ok === true
  const reason = !availability ? 'Informe um valor válido.' : availability.ok ? 'Proposta disponível.'
    : availability.code === 'action-no-change' ? 'Altere a proposta para enviar uma decisão.'
    : availability.message
  const budget = actionId === 'budget.set'
  const isStanceAction = actionId === 'policy.stance'
  const ready = Boolean(onSubmit && valid && !pending)
  const remainingToSocial = (allocationBasis - maintenanceBasisPoints) / allocationBasis - readDecimal(shown.economy) / 100

  function edit(next: typeof shown) {
    setDraft(next)
    setConfirmation(null)
    setFeedback(null)
  }

  function request(event: FormEvent<globalThis.HTMLFormElement>) {
    event.preventDefault()
    if (ready && proposal && !active.current) setConfirmation(proposal)
  }

  async function confirm() {
    if (!confirmation || !ready || !onSubmit || active.current) return
    const token = {}
    active.current = token
    setPending(true)
    setFeedback(null)
    try {
      const result = await onSubmit(confirmation)
      if (active.current !== token) return
      if (result?.ok) {
        setFeedback({ error: false, message: 'Decisão aceita. O novo valor entra no próximo fechamento.' })
        setDraft(null)
      } else {
        setFeedback({ error: true, message: result?.message ?? 'A decisão não pôde ser enviada nesta tela.' })
      }
    } catch {
      if (active.current === token) setFeedback({ error: true, message: 'Não foi possível enviar a decisão à sessão.' })
    } finally {
      if (active.current === token) {
        active.current = null
        setPending(false)
        setConfirmation(null)
        actionSelect.current?.focus()
      }
    }
  }

  return <form aria-label="Propor política econômica" onSubmit={request} className={styles.form} noValidate>
    <h3>Propor alteração</h3>
    <p className={styles.note}>A decisão pode ser tomada em pausa. Seus efeitos começam no próximo fechamento.</p>
    <fieldset disabled={pending || !onSubmit}>
      <label>Ação econômica
        <select ref={actionSelect} value={actionId} onChange={(event) => {
          const next = economicActionIds.find((id) => id === event.currentTarget.value)
          if (next) { setActionId(next); setDraft(null); setConfirmation(null); setFeedback(null) }
        }}>
          {economicActionIds.map((id) => <option value={id} key={id}>{actionLabels[id]}</option>)}
        </select>
      </label>
      <label>Valor proposto{!isStanceAction && ' (%)'}
        {isStanceAction
          ? <select value={shown.value} onChange={(event) => edit({ ...shown, value: event.currentTarget.value })}>
            <option value="-1">Austeridade</option><option value="0">Neutra</option><option value="1">Estímulo</option>
          </select>
          : <input type="text" inputMode="decimal" value={shown.value} onChange={(event) => edit({ ...shown, value: event.currentTarget.value })} />}
      </label>
      {budget && <>
        <label>Parcela da economia (% do orçamento)
          <input inputMode="decimal" value={shown.economy} onChange={(event) => edit({ ...shown, economy: event.currentTarget.value })} />
        </label>
        <p className={styles.note}>
          Social recebe {Number.isFinite(remainingToSocial) && remainingToSocial >= 0 ? formatFraction(remainingToSocial) : 'o restante'}.
          {' '}Manutenção fixa em {formatFraction(maintenanceBasisPoints / allocationBasis)}.
        </p>
      </>}
    </fieldset>
    <p className={styles.note}>{actionLimits(actionId)} · cooldown de {economicActionRules[actionId].cooldown} fechamentos</p>
    <p className={styles.proposalStatus} aria-live="polite">{pending ? 'Comando pendente…' : !onSubmit ? 'Controle temporariamente indisponível.' : reason}</p>
    <div className={styles.formActions}>
      <button type="submit" className={layout.primary} disabled={!ready || confirmation !== null}>Revisar proposta</button>
    </div>
    {confirmation && <div className={styles.evaluation} role="group" aria-label="Confirmar decisão econômica">
      <p>{actionLabels[confirmation.actionId]} · {proposedValue(confirmation)}</p>
      <div className={styles.formActions}>
        <button ref={confirmButton} className={layout.primary} type="button" onClick={() => void confirm()} disabled={!ready}>Confirmar decisão</button>
        <button className={layout.secondary} type="button" onClick={() => { setConfirmation(null); actionSelect.current?.focus() }} disabled={pending}>Cancelar proposta</button>
      </div>
    </div>}
    {feedback && <p role={feedback.error ? 'alert' : 'status'} className={feedback.error ? styles.error : styles.proposalStatus}>{feedback.message}</p>}
  </form>
}
