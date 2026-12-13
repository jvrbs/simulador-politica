// Valores monetários persistidos em milhares de unidades monetárias, população em pessoas.
export const nationalUnits = Object.freeze({
  currencyUnitsPerMoneyUnit: 1_000,
  resourceMilliPerUnit: 1_000,
  peoplePerMillion: 1_000_000,
  maxPopulation: 1_000_000_000,
  maxAnnualRealGdp: 1_000_000_000_000,
  monthsPerYear: 12,
  percentPointsPerUnit: 100,
})

export function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0) && value >= min && value <= max
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function isPopulation(value: unknown): value is number {
  return isFiniteInRange(value, 1, nationalUnits.maxPopulation) && Number.isSafeInteger(value)
}

export function isAnnualRealGdp(value: unknown): value is number {
  return isFiniteInRange(value, 1, nationalUnits.maxAnnualRealGdp) && Number.isSafeInteger(value)
}

export function annualGdpFromPerCapita(population: number, perCapita: number): number {
  if (!isPopulation(population) || !Number.isFinite(perCapita) || perCapita <= 0) {
    throw new RangeError('População ou PIB per capita inválido.')
  }
  const annualGdp = Math.round(population / nationalUnits.currencyUnitsPerMoneyUnit * perCapita)
  if (!isAnnualRealGdp(annualGdp)) throw new RangeError('PIB real anual fora do limite monetário.')
  return annualGdp
}
