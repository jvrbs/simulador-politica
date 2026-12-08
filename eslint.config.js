import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import oxcParser from 'eslint-parser-oxc'
import reactHooks from 'eslint-plugin-react-hooks'

export default defineConfig([
  globalIgnores(['dist/', 'dist-ssr/', '.vitest/']),
  {
    files: ['eslint.config.js', '**/*.{ts,tsx}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: oxcParser },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { document: 'readonly' },
    },
    extends: [reactHooks.configs.flat.recommended],
  },
])
