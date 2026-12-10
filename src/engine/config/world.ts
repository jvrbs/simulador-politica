export interface WorldConfig {
  readonly width: number
  readonly height: number
  readonly countryCount: number
}

export const initialWorldConfig: WorldConfig = Object.freeze({
  width: 32,
  height: 24,
  countryCount: 8,
})

export const initialTileCount = initialWorldConfig.width * initialWorldConfig.height
