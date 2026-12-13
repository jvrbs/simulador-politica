import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { CountryId } from '../../../engine/model/world.ts'
import {
  formatFraction, formatIndex, formatMoney, formatPeople, formatPerCapita, formatPercentage, formatPeriod,
  formatPhysical, formatResource, priorityLabels,
} from './nationalFormat.ts'
import styles from './NationalPanel.module.css'

export function FigureList({ values }: { values: readonly (readonly [string, string])[] }) {
  return (
    <dl className={styles.figures}>
      {values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  )
}

interface NationProps {
  game: GameSnapshot
  countryId: CountryId
}

export function NationalOverview({ game, countryId }: NationProps) {
  const country = game.countryNationalStates[countryId]
  const indicators = game.countryNationalIndicators[countryId]
  if (!country || !indicators) return null
  const { economy, publicFinances, demography, development, social, publicPerception } = country
  const governor = game.governors[countryId]
  return <>
    <FigureList values={[
      ['PIB real anual', formatMoney(economy.annualRealGdp)], ['PIB per capita', formatPerCapita(indicators.gdpPerCapita)],
      ['População', formatPeople(demography.population)], ['Crescimento econômico anualizado', formatPercentage(economy.annualGrowth)],
      ['Crescimento demográfico anualizado', formatPercentage(demography.annualGrowth)],
      ['Inflação', formatPercentage(economy.annualInflation)], ['Desemprego', formatPercentage(economy.unemployment)],
      ['Tesouro', formatMoney(publicFinances.treasury)], ['Dívida / PIB', formatFraction(indicators.debtToGdp)],
      ['Cobertura alimentar projetada', formatFraction(indicators.foodCoverage)],
      ...(indicators.realizedFoodCoverage === null ? [] : [['Cobertura alimentar realizada', formatFraction(indicators.realizedFoodCoverage)] as const]),
    ]} />
    <h3>Condições nacionais</h3>
    <FigureList values={[
      ['Saúde', formatIndex(social.health)], ['Educação', formatIndex(social.education)], ['Igualdade', formatIndex(social.equality)],
      [game.lastMonthlyClosing ? 'Qualidade de vida realizada' : 'Qualidade de vida inicial', formatIndex(indicators.qualityOfLife)],
      ['Aprovação', formatIndex(publicPerception.approval)], ['Estabilidade', formatIndex(publicPerception.stability)],
    ]} />
    {governor && game.selectedPlayerCountryId !== null && <>
      <h3>Governo estrangeiro</h3>
      <FigureList values={[
        ['Governante', governor.name],
        ['Economia', describeAxis(governor.economy, 'Intervenção estatal', 'Livre mercado')],
        ['Bem-estar', describeAxis(governor.welfare, 'Menor provisão estatal', 'Maior provisão estatal')],
        ['Pragmatismo', formatFraction(governor.pragmatism)], ['Prioridade', priorityLabels[governor.priority]],
      ]} />
    </>}
    <details className={styles.details}>
      <summary>Infraestrutura e tecnologia</summary>
      <FigureList values={[
        ['Infraestrutura', formatIndex(development.infrastructure)], ['Tecnologia produtiva', formatIndex(development.productiveTechnology)],
        ['Tecnologia civil', formatIndex(development.civilTechnology)], ['Tecnologia militar', formatIndex(development.militaryTechnology)],
      ]} />
    </details>
  </>
}

function describeAxis(value: number, negative: string, positive: string): string {
  if (value === 0) return 'Centro (0)'
  return `${value < 0 ? negative : positive} (${value > 0 ? '+' : ''}${formatIndex(value)})`
}

export function NationalEconomy({ game, countryId }: NationProps) {
  const closing = game.lastMonthlyClosing
  const record = closing?.countries[countryId]
  const projected = game.countryNationalIndicators[countryId]
  if (!projected) return null
  return <>
    {record && closing ? <>
      <h3>Último fechamento · {formatPeriod(closing.year, closing.month)}</h3>
      <FiscalFigures fiscal={record.fiscal} />
      <h3>Alimentos realizados</h3>
      <FigureList values={[
        ['Produção', formatResource(record.resources.food.production)], ['Demanda', formatResource(record.resources.food.demand)],
        ['Consumo atendido', formatResource(record.resources.food.served)], ['Déficit', formatResource(record.resources.food.unmet)],
        ['Excedente descartado', formatResource(record.resources.food.discardedSurplus)], ['Cobertura realizada', formatFraction(record.resources.food.coverage)],
        ['Capacidade material no período', formatResource(record.resources.materialProductionPotential)],
      ]} />
    </> : <p className={styles.note}>Ainda não existem resultados mensais. O primeiro fechamento acontece no último dia do mês.</p>}
    <h3>Projeção do próximo fechamento</h3>
    <FigureList values={[
      ['Produção alimentar estimada', formatPhysical(projected.adjustedFoodPotential)], ['Demanda alimentar estimada', formatPhysical(projected.estimatedFoodDemand)],
      ['Cobertura projetada', formatFraction(projected.foodCoverage)], ['Capacidade material estimada', formatPhysical(projected.adjustedMaterialPotential)],
    ]} />
    <p className={styles.note}>Materiais representam capacidade potencial. Estoques e consumo industrial ficam fora desta etapa.</p>
  </>
}

type Closing = NonNullable<NonNullable<GameSnapshot['lastMonthlyClosing']>['countries'][CountryId]>

function FiscalFigures({ fiscal }: { fiscal: Closing['fiscal'] }) {
  return <>
    <FigureList values={[
      ['Receita tributária', formatMoney(fiscal.revenue)], ['Orçamento autorizado', formatMoney(fiscal.authorizedOperating)],
      ['Despesas operacionais efetivas', formatMoney(fiscal.operatingPaid)], ['Juros devidos', formatMoney(fiscal.interestDue)],
      ['Juros pagos', formatMoney(fiscal.interestPaid)], ['Juros não pagos', formatMoney(fiscal.interestUnpaid)],
      ['Saldo fiscal', formatMoney(fiscal.balance)], ['Emissão de dívida', formatMoney(fiscal.debtIssued)],
      ['Amortização de dívida', formatMoney(fiscal.principalRepaid)], ['Tesouro ao fechar', formatMoney(fiscal.closingBalances.treasury)],
      ['Dívida ao fechar', formatMoney(fiscal.closingBalances.debt)],
    ]} />
    <h3>Financiamento dos serviços</h3>
    <FigureList values={[
      ['Do orçamento autorizado', formatFraction(fiscal.authorizedFunding)],
      ['Economia', formatFraction(fiscal.serviceFunding.economy)], ['Desenvolvimento social', formatFraction(fiscal.serviceFunding.social)],
      ['Manutenção nacional', formatFraction(fiscal.serviceFunding.maintenance)], ['Saúde', formatFraction(fiscal.serviceFunding.health)],
      ['Educação', formatFraction(fiscal.serviceFunding.education)], ['Proteção social', formatFraction(fiscal.serviceFunding.welfare)],
    ]} />
  </>
}
