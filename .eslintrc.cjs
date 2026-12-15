module.exports = {
  root: true,
  env: { es2022: true, node: true },
  parserOptions: { ecmaVersion: 'latest' },
  extends: ['eslint:recommended'],
  overrides: [
    {
      files: ['apps/api/**/*.ts'],
      parser: '@typescript-eslint/parser',
      parserOptions: { sourceType: 'module' },
      rules: {
        'no-undef': 'off',
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': 'error',
      },
    },
    {
      files: ['apps/web/**/*.{js,ts,vue}', 'packages/**/*.ts'],
      env: { browser: true },
      parserOptions: {
        sourceType: 'module',
        parser: '@typescript-eslint/parser',
      },
      extends: ['plugin:vue/vue3-essential'],
    },
    {
      files: ['apps/web/**/*.{ts,vue}', 'packages/**/*.ts'],
      rules: {
        'no-undef': 'off',
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': 'error',
      },
    },
  ],
  plugins: ['@typescript-eslint'],
}
