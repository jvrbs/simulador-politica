import { dayToDate } from '../../../engine/core/calendar.ts'
import type { DecisionChange } from '../../../engine/model/decisionJournal.ts'
import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { CountryId } from '../../../engine/model/world.ts'
import { actionLabels, formatFraction, formatIndex, formatPercentage, priorityLabels, stanceLabel } from './nationalFormat.ts'
import styles from './NationalPanel.module.css'

function displayDate(logicalDay: number): string {
  const { day, month, year } = dayToDate(logicalDay)
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
}

function displayChange(change: DecisionChange): string {
  switch (change.actionId) {
    case 'tax.set': return `${formatFraction(change.before)} → ${formatFraction(change.after)}`
    case 'rate.set': return `${formatPercentage(change.before)} → ${formatPercentage(change.after)} ao ano`
    case 'policy.stance': return `${stanceLabel(change.before)} → ${stanceLabel(change.after)}`
    case 'budget.set': {
      const describe = (policy: typeof change.before) => `${formatFraction(policy.authorizedBudgetRate)} do PIB · ${formatFraction(policy.economy)} economia / ${formatFraction(policy.social)} social`
      return `${describe(change.before)} → ${describe(change.after)}`
    }
  }
}

export function NationalHistory({ game, countryId }: { game: GameSnapshot; countryId: CountryId }) {
  const { records, latest } = game.decisionJournal
  const evaluation = latest[countryId]
  const log = records[countryId]
  return <>
    {game.governors[countryId] && <>
      <h3>Última avaliação autônoma</h3>
      {evaluation ? <div className={styles.evaluation}>
        <strong>{evaluation.actionId === null ? 'Manteve as políticas' : evaluation.result === 'accepted'
          ? actionLabels[evaluation.actionId] : `Proposta rejeitada · ${actionLabels[evaluation.actionId]}`}</strong>
        <p>{displayDate(evaluation.day)} · {priorityLabels[evaluation.priority]}</p>
        <p>Utilidade {formatIndex(evaluation.score)} · {evaluation.evaluatedCount} propostas válidas</p>
      </div> : <p className={styles.note}>A primeira avaliação acontece no fechamento mensal.</p>}
    </>}
    <h3>Decisões aceitas</h3>
    {!log?.length ? <p className={styles.note}>Nenhuma decisão registrada.</p> : <ol className={styles.history}>
      {log.toReversed().map((record) => (
        <li key={record.id}>
          <div><strong>{actionLabels[record.change.actionId]}</strong><span>{displayDate(record.day)}</span></div>
          <p>{displayChange(record.change)}</p>
          <span>{record.actor.kind === 'player' ? 'Jogador' : game.governors[countryId]?.name ?? record.actor.governorId}</span>
          {record.actor.kind === 'governor' && <details>
            <summary>{priorityLabels[record.actor.reason.priority]} · Utilidade {formatIndex(record.actor.reason.score)}</summary>
            <p>Urgência {formatIndex(record.actor.reason.urgency)} · Benefício {formatIndex(record.actor.reason.benefit)}
              {' · '}Afinidade {formatIndex(record.actor.reason.affinity)} · Objetivo {formatIndex(record.actor.reason.objective)}
              {' · '}Custo {formatIndex(record.actor.reason.cost)}</p>
          </details>}
        </li>
      ))}
    </ol>}
  </>
}
