module.exports = {
  root: true,
  env: { es2022: true, node: true },
  parserOptions: { ecmaVersion: 'latest' },
  extends: ['eslint:recommended'],
  overrides: [
    {
      files: ['apps/web/**/*.{js,vue}'],
      env: { browser: true },
      parserOptions: { sourceType: 'module' },
      extends: ['plugin:vue/essential'],
    },
  ],
}
