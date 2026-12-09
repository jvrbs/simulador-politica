import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import oxcParser from 'eslint-parser-oxc'
import reactHooks from 'eslint-plugin-react-hooks'

const engineDirectory = fileURLToPath(new URL('./src/engine/', import.meta.url))

const engineImports = {
  meta: {
    schema: [],
    messages: { external: 'O motor só pode importar módulos relativos internos a src/engine.' },
  },
  create(context) {
    function checkSource({ source }) {
      if (!source) return

      const specifier = source.value
      const target = resolve(dirname(context.filename), specifier)
      const pathFromEngine = relative(engineDirectory, target)
      const isInternal = pathFromEngine !== '..'
        && !pathFromEngine.startsWith(`..${sep}`)
        && !isAbsolute(pathFromEngine)

      if (!/^\.\.?\//.test(specifier) || !isInternal) {
        context.report({ node: source, messageId: 'external' })
      }
    }

    return {
      ImportDeclaration: checkSource,
      ExportNamedDeclaration: checkSource,
      ExportAllDeclaration: checkSource,
    }
  },
}

export default defineConfig([
  globalIgnores(['dist/', 'dist-ssr/', '.vitest/']),
  {
    files: ['eslint.config.js', '**/*.{ts,tsx,mts,cts}', 'src/engine/**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    languageOptions: { parser: oxcParser },
  },
  {
    files: ['src/main.tsx', 'src/ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['src/main.tsx'],
    languageOptions: {
      globals: { document: 'readonly' },
    },
  },
  {
    files: ['src/engine/**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    plugins: { architecture: { rules: { 'engine-imports': engineImports } } },
    rules: {
      'architecture/engine-imports': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression, TSImportType, TSImportEqualsDeclaration, MetaProperty[meta.name="import"]',
          message: 'Use apenas declarações estáticas de importação ou exportação no motor.',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'globalThis', message: 'O motor não acessa o objeto global do ambiente.' },
        { name: 'Date', message: 'Use o calendário lógico do jogo.' },
        { name: 'Temporal', message: 'Use o calendário lógico do jogo.' },
        { name: 'Intl', message: 'Formatação e localização pertencem à interface.' },
        { name: 'require', message: 'Use declarações de importação ES.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use uma fonte explícita de aleatoriedade.' },
      ],
    },
  },
])
