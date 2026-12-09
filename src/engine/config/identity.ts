export const nameRules = Object.freeze({
  maxAttempts: 8,
  syllables: Object.freeze(['va', 'le', 'ri', 'no', 'mi', 'ta', 'se', 'lo', 've', 'ra', 'di', 'na', 'vi', 'lu', 'ma', 'ro']),
  endings: Object.freeze(['ria', 'ana', 'élia', 'ora', 'ena', 'ália', 'ara', 'íria', 'osa', 'una']),
  countryStarts: Object.freeze(['Ar', 'Bel', 'Cal', 'Cel', 'Cor', 'Dar', 'Éri', 'Fal', 'Il', 'Ló', 'Mel', 'Mir', 'Nó', 'Or', 'Ser', 'Vel']),
  provinceStarts: Object.freeze(['Ala', 'Aro', 'Ave', 'Bri', 'Cau', 'Dó', 'Es', 'Fai', 'Gal', 'Lau', 'Lí', 'Lor', 'Mon', 'Né', 'Pra', 'Ria', 'Sá', 'Tal']),
  fallbackPrefix: 'Nava',
  fallbackSyllables: Object.freeze(['ba', 'be', 'bi', 'bo', 'ca', 'ce', 'da', 'de', 'do', 'fa', 'ga', 'je', 'li', 'ma', 'na', 'pa', 'ra', 'sa', 'te', 'vi']),
  fallbackDigits: 4,
})

export const countryColorRules = Object.freeze({
  seaReference: '#245577',
  palette: Object.freeze([
    '#E76F51', '#F2C14E', '#68A94C', '#A77BD0', '#E995BC', '#A36138',
    '#5BD1BA', '#F2A45F', '#8E8EDB', '#BE4A78', '#B6CF60', '#D8463F',
    '#E4C99D', '#638A42', '#C8A8EE', '#DF846C', '#A05CA5', '#A5DAAE',
    '#DAA52A', '#6BB9B2', '#F5C0B4', '#C76599', '#EAE27E', '#B08C68',
  ]),
  overflowChannelLevels: 128,
  overflowChannelMinimums: Object.freeze([112, 48, 48] as const),
  overflowStep: 104729,
})
