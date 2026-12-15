const { spawnSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')

function command(exe, args, options) {
  const result = spawnSync(exe, args, options)
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(
      exe + ' ' + args[0] + ' exited with status ' + result.status
    )
  }
  return result.stdout?.trim()
}

async function run() {
  const test = process.argv[2]
  if (!['http', 'e2e', 'portfolio'].includes(test))
    throw new Error('Select http, e2e or portfolio.')
  const name = 'express-server-test-' + randomBytes(6).toString('hex')
  const password = randomBytes(24).toString('hex')
  const docker = (...args) => command('docker', args, { encoding: 'utf8' })
  const npm = (...args) =>
    command(process.execPath, [process.env.npm_execpath, ...args], {
      stdio: 'inherit',
    })
  let running = false
  try {
    docker(
      'run',
      '--detach',
      '--rm',
      '--name',
      name,
      '--publish',
      '127.0.0.1::5432',
      '--env',
      'POSTGRES_DB=config_test',
      '--env',
      'POSTGRES_PASSWORD=' + password,
      'postgres:16-alpine'
    )
    running = true
    let ready = false
    for (let attempt = 0; attempt < 60; attempt++) {
      const probe = spawnSync(
        'docker',
        ['exec', name, 'pg_isready', '-h', '127.0.0.1'],
        { stdio: 'ignore' }
      )
      if (probe.status === 0) {
        ready = true
        break
      }
      await delay(500)
    }
    if (!ready)
      throw new Error('The isolated PostgreSQL container did not start.')
    const address = docker('port', name, '5432/tcp')
    if (!/^127\.0\.0\.1:\d+$/.test(address))
      throw new Error('Expected a local test port.')
    process.env.TEST_DATABASE_URL =
      'postgresql://postgres:' + password + '@' + address + '/config_test'
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
    npm('run', 'db:migrate')
    if (test === 'http') npm('run', 'db:migrate')
    npm('run', 'build:api')
    if (test === 'http')
      npm('run', 'test:http', '--workspace', '@config-manager/api')
    else if (test === 'portfolio') {
      process.env.PORTFOLIO_CAPTURE = '1'
      npm(
        'exec',
        '--',
        'playwright',
        'test',
        'editor.spec.cjs',
        '-g',
        'portfolio capture',
        '--workers=1'
      )
    } else npm('exec', '--', 'playwright', 'test', ...process.argv.slice(3))
  } finally {
    if (running) docker('stop', '--time', '2', name)
  }
}

run().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
