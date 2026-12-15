const { spawnSync } = require('node:child_process')

for (const args of [
  [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
  ['dist/database.js', 'seed'],
]) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
