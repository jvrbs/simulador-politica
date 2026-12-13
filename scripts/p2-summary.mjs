import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const fields = [
  'gdp', 'gdpPc', 'economicGrowth', 'inflation', 'unemployment', 'population', 'populationGrowth', 'food',
  'minFood', 'health', 'education', 'equality', 'quality', 'approval', 'stability', 'treasury', 'debtRatio',
  'issued', 'amortized', 'unpaid', 'cuts', 'maxCutStreak', 'maxShortageStreak', 'recurrentCuts', 'budgetIncreases', 'taxIncreases',
]

function distribution(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const percentile = (p) => {
    const position = p * (sorted.length - 1)
    const lower = Math.floor(position)
    return sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower)
  }
  return {
    min: sorted[0], p10: percentile(.10), median: percentile(.50), mean: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    p90: percentile(.90), max: sorted.at(-1),
  }
}

export function summarizeRuns(runs) {
  const groups = new Map()
  for (const run of runs) {
    if (run.error) continue
    const { strategy, initialBudget, water, profile, scenario, years } = run
    for (const { month, countries } of run.yearly) {
      const key = { strategy, initialBudget, water, profile, scenario, years, month }
      const index = JSON.stringify(key)
      if (!groups.has(index)) groups.set(index, { ...key, rows: [], worldGdp: [], worldPopulation: [] })
      const group = groups.get(index)
      group.rows.push(...countries.map((row) => ({ ...row, seed: run.seed })))
      group.worldGdp.push(countries.reduce((sum, country) => sum + country.gdp, 0))
      group.worldPopulation.push(countries.reduce((sum, country) => sum + country.population, 0))
    }
  }
  return [...groups.values()].map(({ rows, worldGdp, worldPopulation, ...group }) => ({
    ...group, samples: rows.length,
    metrics: Object.fromEntries(fields.map((field) => [field, distribution(rows.map((row) => row[field]))])),
    worldGdp: distribution(worldGdp), worldPopulation: distribution(worldPopulation),
    alerts: {
      perCapitaOver10xAt50Years: group.month === 600 ? rows.filter((row) => row.gdpPcGrowthFactor > 10).length : null,
      cutsOver24Months: rows.filter((row) => row.maxCutStreak > 24).length,
      foodBelowHalfFor12Months: rows.filter((row) => row.maxShortageStreak >= 12).length,
    },
    extremes: Object.fromEntries(['maxCutStreak', 'maxShortageStreak', 'debtRatio', 'minFood', 'quality'].map((field) => {
      const worst = rows.reduce((a, b) => (field === 'minFood' || field === 'quality' ? b[field] < a[field] : b[field] > a[field]) ? b : a)
      return [field, { seed: worst.seed, countryId: worst.id, name: worst.name, value: worst[field] }]
    })),
  }))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const files = process.argv.slice(2)
  if (!files.length) throw new Error('Informe os arquivos JSON do runner.')
  console.log(JSON.stringify(files.map((file) => {
    const { metadata, runs } = JSON.parse(readFileSync(file, 'utf8'))
    return { metadata, summary: summarizeRuns(runs), failures: runs.filter((run) => run.error) }
  }), null, 2))
}
