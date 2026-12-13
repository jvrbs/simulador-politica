import { clamp, isFiniteInRange, nationalUnits } from '../config/nationalUnits.ts'

export function c01(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('Proporção mensal não finita.')
  return clamp(value, 0, 1)
}

export function c100(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('Índice mensal não finito.')
  return clamp(value, 0, 100)
}

export function step(old: number, target: number, alpha: number, maxDelta: number): number {
  const delta = alpha * (target - old)
  if (!Number.isFinite(delta) || !isFiniteInRange(alpha, 0, 1) || !isFiniteInRange(maxDelta, 0, Number.MAX_VALUE)) {
    throw new RangeError('Parâmetros de aproximação mensal inválidos.')
  }
  const result = old + clamp(delta, -maxDelta, maxDelta)
  if (!Number.isFinite(result)) throw new RangeError('Resultado de aproximação mensal não finito.')
  return result
}

export function monthlyRate(annualPct: number): number {
  if (!Number.isFinite(annualPct) || annualPct < -nationalUnits.percentPointsPerUnit) throw new RangeError('Taxa anual inválida.')
  return Math.pow(1 + annualPct / nationalUnits.percentPointsPerUnit, 1 / nationalUnits.monthsPerYear) - 1
}

export function safeRatio(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || !Number.isFinite(fallback)) {
    throw new RangeError('Componentes da razão mensal inválidos.')
  }
  const result = denominator > 0 ? numerator / denominator : fallback
  if (!Number.isFinite(result)) throw new RangeError('Razão mensal não finita.')
  return result
}
