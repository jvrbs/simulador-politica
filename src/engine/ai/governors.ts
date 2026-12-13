import { utilityAiRules as rules } from '../config/utilityAi.ts'
import { isFiniteInRange } from '../config/nationalUnits.ts'
import type { AllCountryNationalStates, CountryNationalState } from '../model/countryNationalState.ts'
import { strategicPriorities } from '../model/governor.ts'
import type { Governors, StrategicPriority } from '../model/governor.ts'
import { findInvalidRecordPath, isPlainRecord } from '../model/jsonData.ts'
import type { CountryMonthlyClosing } from '../model/monthlyClosing.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { createRandom, restoreRandom } from '../random/random.ts'
import { c01, safeRatio } from '../systems/monthlyMath.ts'

const givenNames = ['Alvena', 'Beran', 'Céria', 'Dáven', 'Elvara', 'Feren', 'Íria', 'Jorvan', 'Lúria', 'Norven', 'Orel', 'Sávia']
const familyNames = ['Avenor', 'Belarim', 'Calven', 'Dorenal', 'Esmar', 'Fessari', 'Ilvaren', 'Lavenor', 'Meralis', 'Norvani', 'Soreval', 'Taviren']

export type NationalNeeds = Record<StrategicPriority | 'food', number>

export function assessNeeds(country: CountryNationalState, closing?: CountryMonthlyClosing): NationalNeeds {
  const { annualRealGdp, annualInflation, unemployment } = country.economy
  const { debt } = country.publicFinances
  const { health, education } = country.social
  const { needs, servicesTrigger } = rules
  const ledger = closing?.fiscal
  const deficit = ledger ? (ledger.interestPaid + ledger.operatingPaid - ledger.revenue) * 12 / ledger.opening.annualRealGdp : 0
  const cut = ledger ? 1 - safeRatio(ledger.operatingPaid, ledger.authorizedOperating, 1) : 0
  const arrears = ledger ? safeRatio(ledger.interestDue - ledger.interestPaid, ledger.interestDue) : 0
  return {
    fiscal: Math.max(c01((debt / annualRealGdp - needs.debtBase) / needs.debtSpan), c01(deficit / needs.deficitSpan), cut, arrears),
    prices: c01((annualInflation - needs.pricesBase) / needs.pricesSpan),
    jobs: c01((unemployment - needs.jobsBase) / needs.jobsSpan),
    services: c01((servicesTrigger - Math.min(health, education)) / needs.servicesSpan),
    food: c01((needs.foodBase - (closing?.resources.food.coverage ?? 1)) / needs.foodSpan),
  }
}

export function choosePriority(needs: NationalNeeds): StrategicPriority {
  return strategicPriorities.reduce((best, next) => needs[next] > needs[best] ? next : best)
}

export function initializeGovernors(seed: string, countries: AllCountryNationalStates): Governors {
  const governors: Governors = {}
  for (const id of Object.keys(countries).filter(isCountryId).sort()) {
    const country = countries[id]
    if (!country) throw new Error(`País sem estado nacional para gerar governante: ${id}.`)
    const random = createRandom(JSON.stringify(['governor-profile', rules.streamVersion, seed, id]))
    governors[id] = {
      id: `governor:${id}`, countryId: id,
      name: `${givenNames[random.nextInt(0, givenNames.length - 1)]} ${familyNames[random.nextInt(0, familyNames.length - 1)]}`,
      economy: random.nextInt(-rules.ideologyLimit, rules.ideologyLimit),
      welfare: random.nextInt(-rules.ideologyLimit, rules.ideologyLimit),
      pragmatism: random.next(),
      priority: choosePriority(assessNeeds(country)),
      lastDecisionMonth: 0,
      decisionRng: createRandom(JSON.stringify(['governor-decisions', rules.streamVersion, seed, id])).getState(),
    }
  }
  return governors
}

const governorFields = ['id', 'countryId', 'name', 'economy', 'welfare', 'pragmatism', 'priority', 'lastDecisionMonth', 'decisionRng']
const rngFields = ['algorithm', 'version', 'state']

export function invalidGovernorsPath(
  input: unknown, ids: readonly CountryId[], completed: number,
): string | null {
  const root = '$.governors'
  const shape = findInvalidRecordPath(input, ids, root)
  if (shape !== null || !isPlainRecord(input)) return shape ?? root
  for (const id of ids) {
    const path = `${root}.${id}`
    const governor = input[id]
    const record = findInvalidRecordPath(governor, governorFields, path)
    if (record !== null || !isPlainRecord(governor)) return record ?? path
    if (governor.id !== `governor:${id}`) return `${path}.id`
    if (governor.countryId !== id) return `${path}.countryId`
    if (typeof governor.name !== 'string' || governor.name.trim() === '' || governor.name.length > 80) return `${path}.name`
    for (const axis of ['economy', 'welfare']) {
      if (!isFiniteInRange(governor[axis], -rules.ideologyLimit, rules.ideologyLimit)) return `${path}.${axis}`
    }
    if (!isFiniteInRange(governor.pragmatism, 0, 1)) return `${path}.pragmatism`
    if (!strategicPriorities.some((priority) => priority === governor.priority)) return `${path}.priority`
    if (!Object.is(governor.lastDecisionMonth, completed)) return `${path}.lastDecisionMonth`
    const rngPath = findInvalidRecordPath(governor.decisionRng, rngFields, `${path}.decisionRng`)
    if (rngPath !== null) return rngPath
    try {
      restoreRandom(governor.decisionRng)
    } catch (error) {
      if (error instanceof RangeError || error instanceof TypeError) return `${path}.decisionRng`
      throw error
    }
  }
  return null
}
