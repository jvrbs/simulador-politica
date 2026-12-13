import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { initialBalanceConfig, nationalDomains } from '../src/engine/config/balance.ts'
import { economicActionRules } from '../src/engine/config/economicActions.ts'
import { initialTerrainConfig } from '../src/engine/config/terrain.ts'
import { utilityAiRules } from '../src/engine/config/utilityAi.ts'
import { dateToDay, daysInMonth } from '../src/engine/core/calendar.ts'
import { createGame } from '../src/engine/core/game.ts'
import { appendDecision, countAcceptedDecisions, decisionHistoryLimit, decisionId } from '../src/engine/model/decisionJournal.ts'
import { preparePlayerEconomicAction } from '../src/engine/systems/economicActions.ts'
import { closeMonth, closeMonthWithGovernors } from '../src/engine/systems/monthlyClosing.ts'
import { engineVersion, generatorVersion, rulesVersion } from '../src/engine/version.ts'

const player = 'country:1'
const checkpoints = [4, 10, 50, 100]
const sum = (object) => Object.values(object).reduce((a, b) => a + b, 0)
const bump = (object, key) => { object[key] = (object[key] ?? 0) + 1 }
const finiteDomain = (value, range) => Number.isFinite(value) && value >= range.min && value <= range.max

export const sourceDigest = () => createHash('sha256').update(
  readdirSync(new URL('../src/engine/', import.meta.url), { recursive: true }).filter((path) => path.endsWith('.ts')).sort()
    .map((path) => path + '\0' + readFileSync(new URL('../src/engine/' + path, import.meta.url), 'utf8')).join('\0'),
).digest('hex')

function auditMonth(id, before, after, period, config, day) {
  const f = period.fiscal
  const { opening: o } = f
  const { treasury, debt } = after.publicFinances
  const amounts = [o.annualRealGdp, o.treasury, o.debt, treasury, debt, f.revenue, f.authorizedOperating, f.interestDue,
    f.interestPaid, f.operatingPaid, f.debtIssued, f.principalRepaid, ...Object.values(f.spending.budget), ...Object.values(f.spending.social)]
  assert.ok(amounts.every((n) => Number.isSafeInteger(n) && n >= 0), `${id}: unidade monetária`)
  assert.ok(after.economy.annualRealGdp > 0 && Number.isSafeInteger(after.economy.annualRealGdp) &&
    after.demography.population > 0 && Number.isSafeInteger(after.demography.population), `${id}: PIB/população`)
  assert.equal(o.annualRealGdp, before.economy.annualRealGdp)
  assert.equal(period.resourceOpening.population, before.demography.population)
  assert.equal(treasury, o.treasury + f.revenue + f.debtIssued - f.interestPaid - f.operatingPaid - f.principalRepaid)
  assert.equal(debt, o.debt + f.debtIssued - f.principalRepaid)
  assert.ok(f.debtIssued <= Math.max(0, Math.floor(o.annualRealGdp * config.fiscal.debtIssuanceLimit) - o.debt))
  assert.ok(f.interestPaid <= f.interestDue && f.operatingPaid <= f.authorizedOperating)
  assert.equal(sum(f.spending.budget), f.operatingPaid)
  assert.equal(sum(f.spending.social), f.spending.budget.social)
  const p = period.resources.food
  assert.ok([p.production, p.demand, p.served, p.unmet, p.discardedSurplus, period.resources.materialProductionPotential]
    .every((n) => Number.isSafeInteger(n) && n >= 0))
  assert.equal(p.production, p.served + p.discardedSurplus)
  assert.equal(p.demand, p.served + p.unmet)
  assert.equal(p.coverage, p.demand === 0 ? 1 : p.served / p.demand)
  const { annualGrowth, annualInflation, unemployment } = after.economy
  for (const [key, value] of Object.entries({ annualGrowth, annualInflation, unemployment, populationGrowth: after.demography.annualGrowth,
    taxRate: after.publicFinances.taxRate, authorizedBudgetRate: after.publicFinances.authorizedBudgetRate, policyRate: after.publicFinances.policyRate })) {
    assert.ok(finiteDomain(value, nationalDomains[key]), `${id}:${key}`)
  }
  assert.ok([...Object.values(after.social), ...Object.values(after.publicPerception), period.evolution.qualityOfLife]
    .every((n) => finiteDomain(n, nationalDomains.index)))
  assert.strictEqual(after.development, before.development)
  assert.ok(Number.isSafeInteger(day))
}

const countryStats = () => ({
  issued: 0, amortized: 0, unpaid: 0, cuts: 0, cutStreak: 0, maxCutStreak: 0,
  shortage: 0, shortageStreak: 0, maxShortageStreak: 0, minFood: 1, noCash: 0,
  budgetIncreases: 0, taxIncreases: 0, debtOver70: 0, debtOver150: 0, recurrentCuts: 0,
})
const makeCommand = (actionId, payload) => ({ type: 'economic-action', actionId, payload })
const tax = (value) => makeCommand('tax.set', { taxRate: value })
const budget = (value, bp = 2000) => makeCommand('budget.set', { authorizedBudgetRate: value, economyBasisPoints: bp })
const rate = (value) => makeCommand('rate.set', { policyRate: value })
const stance = (target) => makeCommand('policy.stance', { target })
const fixedPlans = {
  static: {},
  conservative: { 0: [tax(.27), budget(.20)], 3: [tax(.28)] },
  social: { 0: [budget(.25, 1200)], 3: [budget(.27, 1200)] },
  lowRate: { 0: [rate(3)], 3: [rate(2)] },
  stimulus: { 0: [stance(1)] },
  combined: { 0: [rate(3), stance(1)], 3: [rate(2)] },
  austerity: { 0: [stance(-1)] },
  inflation: { 0: [rate(7), stance(-1)], 3: [rate(9)] },
}
export const strategies = [...Object.keys(fixedPlans), 'ai', 'adaptive']

function adaptivePlan(c) {
  const { annualInflation, unemployment, annualRealGdp } = c.economy
  const { debt, taxRate, policyRate, authorizedBudgetRate } = c.publicFinances
  if (debt / annualRealGdp > .85) return [
    tax(Math.min(.40, Math.round((taxRate + .02) * 100) / 100)),
    budget(Math.max(.15, Math.round((authorizedBudgetRate - .02) * 100) / 100)),
  ]
  if (annualInflation > 6) return [rate(Math.min(20, policyRate + 1)), stance(-1)]
  if (unemployment > 9 && annualInflation < 5) return [rate(Math.max(0, policyRate - 1)), stance(1)]
  if (annualInflation < 4 && debt / annualRealGdp < .55) return [stance(0)]
  return []
}

export function runWorld({ seed, years, initialBudget = .22, strategy = 'static', water = .45, profile = 'baseline', scenario = 'normal' }) {
  const terrain = { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target: water } }
  const made = createGame(seed, { terrain, balance: { ...initialBalanceConfig,
    economy: { ...initialBalanceConfig.economy, authorizedBudgetRate: initialBudget },
  } })
  assert.ok(made.ok, JSON.stringify(made))
  const snapshot = made.engine.getSnapshot()
  const initial = made.engine.exportState()
  const focus = initial.countryNationalStates[player]
  const applyScenario = scenarios[scenario]
  assert.ok(applyScenario, `Cenário desconhecido: ${scenario}`)
  applyScenario(focus)
  const config = experimentalBalance(initial.config.balance, profile)
  const geography = JSON.stringify(initial.world)
  const ids = Object.keys(initial.countryNationalStates).sort()
  const starting = Object.fromEntries(ids.map((id) => [id, { ...initial.countryNationalStates[id].economy, population: initial.countryNationalStates[id].demography.population }]))
  const counters = Object.fromEntries(ids.map((id) => [id, countryStats()]))
  const stats = { actions: {}, reversals: {}, byActor: {}, rateChanges: 0, rateIntervals: 0, rateIntervalSum: 0,
    rateOverlap: 0, rateReversalsAtFirst: 0, overlapsAtDecision: 0, rateTrend: {}, saturation: {}, transitions: 0,
    rejectedNpc: 0, rejectedStrategy: 0 }
  const lastActions = {}
  const nextRateObservations = {}
  const yearly = []
  const actionHistory = { records: {}, latest: {} }
  let state = initial
  let completed = 0
  try {
    for (let n = 1; n <= years * 12; n++) {
      const month = { year: 2030 + Math.floor((n - 1) / 12), month: (n - 1) % 12 + 1 }
      const day = dateToDay({ ...month, day: daysInMonth(month.year, month.month) })
      const before = state.countryNationalStates
      if (strategy !== 'ai') {
        const commands = strategy === 'adaptive' ? (n % 3 === 1 ? adaptivePlan(before[player]) : []) : fixedPlans[strategy][n - 1] ?? []
        for (const command of commands) {
          const action = preparePlayerEconomicAction({ ...initial, day: n === 1 ? 0 : dateToDay({
            ...state.lastMonthlyClosing, day: daysInMonth(state.lastMonthlyClosing.year, state.lastMonthlyClosing.month),
          }), selectedPlayerCountryId: player, countryNationalStates: before }, command)
          if (!action.ok) {
            if (strategy !== 'adaptive') throw new Error(`Sequência inválida: ${command.actionId} (${action.code})`)
            stats.rejectedStrategy++
          } else before[player] = action.country
        }
      }
      const next = strategy === 'ai'
        ? closeMonthWithGovernors(month, state, snapshot.countryTerritorialStats, config, experimentalAi(profile))
        : closeMonth(month, before, snapshot.countryTerritorialStats, config, state.lastMonthlyClosing)
      assert.equal(next.lastMonthlyClosing.month, month.month)
      assert.equal(next.lastMonthlyClosing.year, month.year)
      if (strategy === 'ai') {
        assert.equal(new Set(next.diagnostics.map((d) => d.countryId)).size, ids.length)
        assert.equal(next.diagnostics.length, ids.length)
        assert.equal(next.decisions.length, next.diagnostics.filter((d) => d.result === 'accepted').length)
        actionHistory.latest = next.latest
        for (const entry of next.decisions) {
          const id = entry.countryId
          assert.equal(entry.actor.kind, 'governor')
          assert.equal(entry.actor.governorId, next.governors[id].id)
          assert.equal(entry.day, day)
          assert.equal(entry.id, decisionId(id, countAcceptedDecisions(next.countryNationalStates[id])))
          const history = actionHistory.records[id]
          if (history?.length) assert.ok(history.at(-1).day < entry.day)
          actionHistory.records[id] = appendDecision(history, entry)
          assert.ok(actionHistory.records[id].length <= decisionHistoryLimit)
        }
      }

      const decisionByCountry = new Map(next.diagnostics?.map((decision) => [decision.countryId, decision]))
      for (const id of ids) {
        const a = next.countryNationalStates[id], p = next.lastMonthlyClosing.countries[id], c = counters[id]
        auditMonth(id, before[id], a, p, config, day)
        c.issued += p.fiscal.debtIssued
        c.amortized += p.fiscal.principalRepaid
        c.unpaid += p.fiscal.interestDue - p.fiscal.interestPaid
        const cut = p.fiscal.operatingPaid < p.fiscal.authorizedOperating
        if (cut && c.cutStreak === 0 && c.cuts > 0) c.recurrentCuts++
        c.cuts += Number(cut)
        c.cutStreak = cut ? c.cutStreak + 1 : 0
        c.maxCutStreak = Math.max(c.maxCutStreak, c.cutStreak)
        const food = p.resources.food.coverage
        c.shortage += Number(food < .5)
        c.shortageStreak = food < .5 ? c.shortageStreak + 1 : 0
        c.maxShortageStreak = Math.max(c.maxShortageStreak, c.shortageStreak)
        c.minFood = Math.min(c.minFood, food)
        c.noCash += Number(a.publicFinances.treasury === 0)
        c.debtOver70 += Number(a.publicFinances.debt / a.economy.annualRealGdp > .70)
        c.debtOver150 += Number(a.publicFinances.debt / a.economy.annualRealGdp > 1.5)
        stats.transitions++
        const { annualInflation, unemployment, annualGrowth } = a.economy
        const values = { annualInflation, unemployment, annualGrowth, populationGrowth: a.demography.annualGrowth }
        for (const [key, value] of Object.entries({ ...values, ...a.social, ...a.publicPerception, quality: p.evolution.qualityOfLife })) {
          const { min, max } = nationalDomains[key] ?? nationalDomains.index
          if (value === min || value === max) bump(stats.saturation, key)
        }
        const observation = nextRateObservations[id]
        if (observation) {
          observation.piAfter += annualInflation
          observation.jobsAfter += unemployment
          observation.followups++
          delete nextRateObservations[id]
        }
        const d = decisionByCountry.get(id)
        if (!d) continue
        assert.equal(next.governors[id].lastDecisionMonth, n)
        if (d.result === 'rejected') {
          stats.rejectedNpc++
          throw new Error(`Decisão inválida no país ${id}: ${d.rejection}`)
        }
        if (n % 3 === 0 && annualInflation > 5 && annualInflation < 8 && unemployment > 9) stats.rateOverlap++
        bump(stats.actions, d.selected)
        const actor = (stats.byActor[id] ??= {})
        bump(actor, d.selected)
        if (d.result !== 'accepted') continue
        const chosen = d.evaluation.evaluated.find(({ id }) => id === d.selected)
        assert.ok(chosen)
        const { actionId } = chosen.command
        const previous = lastActions[id + '/' + actionId]
        if (previous) {
          const gap = n - previous.n
          assert.ok(gap >= economicActionRules[actionId].cooldown)
          if (actionId === 'rate.set') {
            stats.rateIntervals++
            stats.rateIntervalSum += gap
            if (previous.selected !== d.selected && gap === 3) stats.rateReversalsAtFirst++
          }
          if (previous.selected !== d.selected) bump(stats.reversals, actionId)
        }
        lastActions[id + '/' + actionId] = { n, selected: d.selected }
        if (d.selected === 'budget.increase') c.budgetIncreases++
        if (d.selected === 'tax.increase') c.taxIncreases++
        if (actionId === 'rate.set') {
          stats.rateChanges++
          if (annualInflation > 5 && annualInflation < 8 && unemployment > 9) stats.overlapsAtDecision++
          const trend = (stats.rateTrend[d.selected] ??= { n: 0, piBefore: 0, jobsBefore: 0, piAfter: 0, jobsAfter: 0, followups: 0 })
          trend.n++
          trend.piBefore += annualInflation
          trend.jobsBefore += unemployment
          nextRateObservations[id] = trend
        }
      }
      state = next
      completed = n
      if ([1, 6, 12, 24, 60, ...checkpoints.map((y) => y * 12), years * 12].includes(n)) {
        yearly.push({ month: n, countries: ids.map((id) => {
          const a = state.countryNationalStates[id], p = state.lastMonthlyClosing.countries[id], c = counters[id]
          const { treasury, debt, taxRate, authorizedBudgetRate, policyRate } = a.publicFinances
          return { id, name: initial.world.countries[id].name, fields: snapshot.countryTerritorialStats[id].terrainCounts.field,
            roughTerrain: snapshot.countryTerritorialStats[id].terrainCounts.forest + snapshot.countryTerritorialStats[id].terrainCounts.mountain,
            gdp: a.economy.annualRealGdp, gdpPc: 1000 * a.economy.annualRealGdp / a.demography.population,
            gdpPcGrowthFactor: (a.economy.annualRealGdp / a.demography.population) / (starting[id].annualRealGdp / starting[id].population),
            economicGrowth: a.economy.annualGrowth, inflation: a.economy.annualInflation, unemployment: a.economy.unemployment,
            ...a.social, ...a.publicPerception, population: a.demography.population, populationGrowth: a.demography.annualGrowth, treasury, debt, debtRatio: debt / a.economy.annualRealGdp,
            taxRate, authorizedBudgetRate, policyRate, stance: a.economicPolicy.stanceTarget, food: p.resources.food.coverage,
            quality: p.evolution.qualityOfLife, ...c }
        }) })
      }
    }
    assert.strictEqual(made.engine.getSnapshot().world, snapshot.world)
    assert.equal(JSON.stringify(initial.world), geography)
  } catch (error) {
    return { seed, years, strategy, initialBudget, water, profile, scenario, completed, error: String(error), yearly, stats }
  }
  return { seed, years, strategy, initialBudget, water, profile, scenario, completed, yearly, stats }
}

export const scenarios = {
  normal: () => {},
  fiscal: (c) => Object.assign(c.publicFinances, { treasury: 0, debt: Math.floor(c.economy.annualRealGdp * 1.5), taxRate: .10, authorizedBudgetRate: .24 }),
  debt: (c) => { c.publicFinances.debt = Math.floor(c.economy.annualRealGdp * 1.65) },
  recession: (c) => Object.assign(c.economy, { annualGrowth: -7, unemployment: 19 }),
  inflation: (c) => { c.economy.annualInflation = 21; c.publicFinances.policyRate = 1 },
  unemployment: (c) => Object.assign(c.economy, { unemployment: 23, annualInflation: 2 }),
  services: (c) => Object.assign(c.social, { health: 15, education: 17, equality: 22 }),
  shortage: (c) => { c.demography.population *= 3 },
  simultaneous: (c) => { scenarios.fiscal(c); scenarios.recession(c); scenarios.inflation(c); scenarios.shortage(c) },
}
function experimentalBalance(current, profile) {
  if (profile === 'baseline') return current
  // Perfis anteriores isolam cada hipótese sobre a mesma referência das regras 7.
  const evolution = { ...current.evolution, stance: { ...current.evolution.stance, growthWeight: 1.8 } }
  const base = { ...current, evolution }
  if (profile === 'food22') return { ...base, evolution: { ...evolution, population: { ...evolution.population, shortagePenalty: 2.2 } } }
  const direction = profile.endsWith('Low') ? .8 : 1.2
  if (profile.startsWith('growth')) return { ...base, evolution: { ...evolution, stance: { ...evolution.stance, growthWeight: evolution.stance.growthWeight * direction } } }
  if (profile.startsWith('inflation')) return { ...base, evolution: { ...evolution, stance: { ...evolution.stance, inflationWeight: evolution.stance.inflationWeight * direction } } }
  if (profile.startsWith('prices')) return { ...base, evolution: { ...evolution, quality: { ...evolution.quality, inflationPenalty: evolution.quality.inflationPenalty * direction } } }
  return base
}

function experimentalAi(profile) {
  if (profile === 'baseline') return undefined
  if (profile === 'rateBand') return { rateInflationIncrease: 5.5, rateInflationCutCeiling: 4.5 }
  const previousRates = { rateInflationIncrease: 5, rateInflationCutCeiling: 8 }
  return profile === 'budgetRunway' ? { ...previousRates, budgetDeficitReserveMonths: 6 } : previousRates
}

export const profiles = ['baseline', 'previousP2', 'food22', 'rateBand', 'budgetRunway', 'growthLow', 'growthHigh', 'inflationLow', 'inflationHigh', 'pricesLow', 'pricesHigh']

export function listSeeds(text) {
  return text.split(',').flatMap((seed) => {
    if (!seed.includes(':')) return [seed]
    const [from, to] = seed.split(':').map(Number)
    assert.ok(Number.isSafeInteger(from) && Number.isSafeInteger(to) && to >= from && to - from <= 1000, 'Faixa de seeds inválida.')
    return Array.from({ length: to - from + 1 }, (_, index) => String(from + index))
  })
}

function execute(args) {
  const engineDigest = sourceDigest()
  const { values } = parseArgs({ args, options: {
    seeds: { type: 'string', default: '0' }, years: { type: 'string', default: '10' }, strategy: { type: 'string', default: 'static,ai' },
    budget: { type: 'string', default: '22,24' }, water: { type: 'string', default: '45' }, profile: { type: 'string', default: 'baseline' },
    scenario: { type: 'string', default: 'normal' }, out: { type: 'string' }, csv: { type: 'string' },
  } })
  const seeds = listSeeds(values.seeds), years = Number(values.years)
  assert.ok(Number.isInteger(years) && years >= 1 && years <= 100, 'Use horizonte inteiro entre 1 e 100 anos.')
  const plans = values.strategy.split(','), budgets = values.budget.split(',').map((n) => Number(n) / 100)
  const variants = values.profile.split(','), waters = values.water.split(',').map((n) => Number(n) / 100)
  const cases = values.scenario.split(',')
  assert.ok(plans.every((p) => strategies.includes(p)) && variants.every((p) => profiles.includes(p)) && cases.every((s) => Object.hasOwn(scenarios, s)))
  assert.ok(budgets.every((n) => n === .22 || n === .24) && waters.every((n) => [.35, .45, .55].includes(n)))
  const runs = []
  for (const seed of seeds) for (const initialBudget of budgets) for (const water of waters)
    for (const strategy of plans) for (const profile of variants) for (const scenario of cases) {
      const options = { seed, years, initialBudget, strategy, water, profile, scenario }
      try { runs.push(runWorld(options)) } catch (error) { runs.push({ ...options, error: String(error) }) }
    }
  const metadata = { ...values, engineVersion, generatorVersion, rulesVersion, node: process.version, engineDigest,
    baseline: initialBalanceConfig, baselineAi: utilityAiRules, evolutionVariants: Object.fromEntries(variants.map((p) => [p, experimentalBalance(initialBalanceConfig, p).evolution])),
    aiVariants: Object.fromEntries(variants.map((p) => [p, experimentalAi(p)])), strategies: fixedPlans, terrain: initialTerrainConfig }
  const json = JSON.stringify({ metadata, runs })
  if (values.out) writeFileSync(values.out, json + '\n')
  else console.log(json)
  if (values.csv) {
    const rows = runs.flatMap((r) => (r.yearly ?? []).flatMap(({ month, countries }) => countries.map((c) =>
      ({ seed: r.seed, profile: r.profile, strategy: r.strategy, initialBudget: r.initialBudget, water: r.water, scenario: r.scenario, month, ...c }))))
    if (rows.length) {
      const headers = Object.keys(rows[0])
      const csv = [headers.join(','), ...rows.map((row) => headers.map((key) => '"' + String(row[key]).replaceAll('"', '""') + '"').join(','))].join('\n')
      writeFileSync(values.csv, csv + '\n')
    }
  }
  if (runs.some((run) => run.error)) process.exitCode = 1
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) execute(process.argv.slice(2))
