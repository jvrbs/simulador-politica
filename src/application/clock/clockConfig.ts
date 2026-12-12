const speeds = Object.freeze([1, 2, 5, 10] as const)

export type SimulationSpeed = typeof speeds[number]

interface SimulationClockConfig {
  readonly speeds: typeof speeds
  readonly initialSpeed: SimulationSpeed
  readonly initialStatus: 'paused'
  readonly millisecondsPerDayAtBaseSpeed: number
  readonly maxElapsedMilliseconds: number
}

export const clockConfig: SimulationClockConfig = Object.freeze({
  speeds,
  initialSpeed: 1,
  initialStatus: 'paused',
  millisecondsPerDayAtBaseSpeed: 1000,
  maxElapsedMilliseconds: 1000,
})
