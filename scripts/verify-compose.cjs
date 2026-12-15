const { spawnSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const path = require('node:path')
const { verifyInterview } = require('./rehearse-interview.cjs')

const identity = randomBytes(4).toString('hex')
const project = 'config-rehearsal-' + identity
const admin = 'compose-admin@example.test'
const password = randomBytes(24).toString('hex')
const databasePassword = randomBytes(24).toString('hex')
const env = {
  ...process.env,
  WEB_PORT: '0',
  POSTGRES_PASSWORD: databasePassword,
  INITIAL_ADMIN_EMAIL: admin,
  INITIAL_ADMIN_PASSWORD: password,
  COOKIE_SECURE: 'false',
  APP_VERSION: identity + '-current',
}
const previousVersion = identity + '-previous'

function docker(args, { capture = false, status = 0 } = {}) {
  const result = spawnSync('docker', args, {
    env,
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
    maxBuffer: 4 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== status)
    throw new Error('Docker command failed: ' + args.slice(0, 4).join(' '))
  return result.stdout?.trim()
}

const compose = (args, options) =>
  docker(['compose', '-p', project, ...args], options)

function address() {
  const result = compose(['port', 'web', '80'], { capture: true })
  assert.match(result, /^127\.0\.0\.1:\d+$/)
  return 'http://' + result
}

async function version(base) {
  const result = await fetch(base + '/version.txt')
  assert.equal(result.status, 200)
  return (await result.text()).trim()
}

async function checkSetting(base) {
  const signed = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin, password }),
  })
  assert.equal(signed.status, 200)
  const { accessToken } = await signed.json()
  const result = await fetch(
    base +
      '/api/projects/default/environments/default-staging/settings/compose.rehearsal',
    {
      headers: { Authorization: 'Bearer ' + accessToken },
    }
  )
  assert.equal(result.status, 200)
  assert.deepEqual(await result.json(), {
    key: 'compose.rehearsal',
    type: 'String',
    value: 'Hello',
    version: 3,
  })
}

async function checkBrowser(base) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const button = (name) => page.getByRole('button', { name, exact: true })
    await page.goto(base + '/')
    await page.getByLabel('Email').fill(admin)
    await page.getByLabel('Password').fill(password)
    await button('Sign in').click()
    await page
      .getByLabel('Environment', { exact: true })
      .selectOption({ label: 'Staging' })
    await page.getByRole('link', { name: 'Create resource' }).click()
    await page
      .getByLabel('Resource JSON')
      .fill(JSON.stringify({ key: 'compose.rehearsal', value: 'Hello' }))
    await button('Save').click()
    await page.getByText('Saved successfully', { exact: true }).waitFor()
    await button('Confirm').click()
    await page
      .getByRole('cell', { name: 'compose.rehearsal', exact: true })
      .waitFor()
    const editUrl = base + '/edit?key=compose.rehearsal'
    assert.equal((await page.goto(editUrl)).status(), 200)
    await page.getByLabel('Resource value').fill('World')
    await button('Save').click()
    await page.getByText('Saved successfully', { exact: true }).waitFor()
    await button('Confirm').click()
    await page
      .getByRole('link', { name: 'History for compose.rehearsal', exact: true })
      .click()
    await button('Restore earlier version').click()
    await button('Confirm restore').click()
    await page.getByText('Version restored.', { exact: true }).waitFor()
    await page.getByRole('link', { name: 'Audit', exact: true }).click()
    await page
      .getByText('Restore · compose.rehearsal · V3', { exact: true })
      .waitFor()
  } finally {
    await browser.close()
  }
}

async function run() {
  const currentVersion = env.APP_VERSION
  try {
    compose(['config', '--quiet'])
    env.APP_VERSION = previousVersion
    compose(['build', 'api', 'web'])
    env.APP_VERSION = currentVersion
    compose(['up', '--build', '--detach', '--wait', '--wait-timeout', '120'])
    let base = address()
    assert.equal(await version(base), currentVersion)
    const health = await fetch(base + '/api/health')
    assert.equal(health.status, 200)
    await checkBrowser(base)
    await checkSetting(base)
    console.log(
      'Production browser: login, Staging create/update/restore, audit and deep route passed'
    )
    if (process.argv.includes('--release')) {
      const reset = () =>
        compose([
          'run',
          '--rm',
          '-T',
          '-e',
          'ALLOW_DEMO_RESET=true',
          '-e',
          'DEMO_PASSWORD=local-interview-demo',
          'init',
          'node',
          'dist/database.js',
          'demo',
        ])
      await verifyInterview(base, reset, path.resolve('docs/evidence'))
    }

    compose(['restart', 'db', 'api', 'web'])
    compose(['up', '--no-build', '--detach', '--wait', '--wait-timeout', '120'])
    base = address()
    await checkSetting(base)
    console.log('Restart: PostgreSQL data and restored setting retained')

    const imageInfo = docker(
      [
        'image',
        'inspect',
        'config-manager-api:' + currentVersion,
        'config-manager-web:' + currentVersion,
      ],
      { capture: true }
    )
    const logs = compose(['logs', '--no-color', 'web', 'api', 'init'], {
      capture: true,
    })
    for (const secret of [password, databasePassword]) {
      assert.ok(
        !imageInfo.includes(secret) && !logs.includes(secret),
        'Test credentials appeared in image configuration or logs.'
      )
      compose(
        ['exec', '-T', 'web', 'grep', '-RqF', secret, '/usr/share/nginx/html'],
        { capture: true, status: 1 }
      )
    }

    env.APP_VERSION = previousVersion
    compose(['up', '--no-build', '--detach', '--wait', '--wait-timeout', '120'])
    base = address()
    assert.equal(await version(base), previousVersion)
    await checkSetting(base)
    console.log(
      'Rollback: previous image version served with restored data intact'
    )
  } finally {
    compose(['down', '--volumes', '--remove-orphans'])
  }
}

run().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
