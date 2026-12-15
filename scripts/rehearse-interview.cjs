const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { performance } = require('node:perf_hooks')
const { chromium } = require('playwright')
const { measure } = require('./benchmark.cjs')

const password = 'local-interview-demo'
const endpoint =
  '/api/projects/interview-demo/environments/interview-demo-staging'
const expectedStatus = (response, status) => {
  assert.equal(response.status, status)
  return response
}

async function token(base, user) {
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo-' + user + '@example.test', password }),
  })
  const { accessToken } = await expectedStatus(response, 200).json()
  return accessToken
}

async function login(page, base, role) {
  await page.goto(base)
  await page.getByLabel('Email').fill('demo-' + role + '@example.test')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page
    .getByLabel('Environment', { exact: true })
    .selectOption({ label: 'Staging' })
}

async function demo(base) {
  const browser = await chromium.launch()
  const started = performance.now()
  const timeline = []
  async function timed(step, action) {
    const previous = performance.now()
    await action()
    timeline.push({
      step,
      seconds: Number(((performance.now() - previous) / 1000).toFixed(3)),
    })
  }
  try {
    const editor = await browser.newPage()
    const colleague = await browser.newPage()
    const admin = await browser.newPage()
    const viewer = await browser.newPage()
    await timed(
      'Editor and colleague sign in and open the same Staging version',
      async () => {
        for (const page of [editor, colleague]) {
          await login(page, base, 'editor')
          const row = page
            .getByRole('row')
            .filter({ hasText: 'feature.banner' })
          await row.getByRole('button', { name: 'Edit' }).click()
          await page.getByLabel('Resource value').waitFor()
          assert.equal(
            await page.getByLabel('Resource value').inputValue(),
            'Hello'
          )
        }
      }
    )
    await timed(
      'Editor updates Staging and colleague receives a stale-version conflict',
      async () => {
        await editor.getByLabel('Resource value').fill('Staging update')
        await editor.getByRole('button', { name: 'Save', exact: true }).click()
        await editor.getByText('Saved successfully', { exact: true }).waitFor()
        await colleague.getByLabel('Resource value').fill('Colleague draft')
        await colleague
          .getByRole('button', { name: 'Save', exact: true })
          .click()
        await colleague
          .getByText('This setting changed.', { exact: false })
          .waitFor()
        assert.equal(
          await colleague.getByLabel('Resource value').inputValue(),
          'Colleague draft'
        )
      }
    )
    await timed(
      'Admin compares and restores the original setting, then locates the audit event',
      async () => {
        await login(admin, base, 'admin')
        await admin
          .getByRole('link', { name: 'History for feature.banner' })
          .click()
        await admin
          .getByRole('region', { name: 'Before' })
          .getByText('String: Hello', { exact: true })
          .waitFor()
        await admin
          .getByRole('region', { name: 'After' })
          .getByText('String: Staging update', { exact: true })
          .waitFor()
        await admin
          .getByRole('button', { name: 'Restore earlier version', exact: true })
          .click()
        await admin
          .getByRole('button', { name: 'Confirm restore', exact: true })
          .click()
        await admin.getByText('Version restored.', { exact: true }).waitFor()
        await admin.getByRole('link', { name: 'Audit', exact: true }).click()
        await admin
          .getByText('Restore · feature.banner · V3', { exact: true })
          .waitFor()
      }
    )
    await timed(
      'Viewer verifies the restored Staging setting and unchanged Production',
      async () => {
        await login(viewer, base, 'viewer')
        await viewer.getByRole('cell', { name: 'Hello', exact: true }).waitFor()
        assert.equal(
          await viewer.getByRole('button', { name: 'Edit' }).count(),
          0
        )
        await viewer
          .getByLabel('Environment', { exact: true })
          .selectOption({ label: 'Production' })
        await viewer
          .getByRole('cell', { name: 'Production stable', exact: true })
          .waitFor()
      }
    )
    return {
      seconds: Number(((performance.now() - started) / 1000).toFixed(3)),
      timeline,
    }
  } finally {
    await browser.close()
  }
}

async function verifyInterview(base, reset, directory) {
  reset()
  const first = await demo(base)
  reset()
  const second = await demo(base)
  assert.ok(first.seconds < 300 && second.seconds < 300)
  reset()
  const admin = await token(base, 'admin')
  const settings = Array.from({ length: 96 }, (_, offset) => ({
    key: 'measurement.key-' + String(offset + 1).padStart(3, '0'),
    type: 'Number',
    value: offset,
  }))
  const added = await fetch(base + endpoint + '/import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + admin,
    },
    body: JSON.stringify({ format: 1, settings }),
  })
  assert.equal((await expectedStatus(added, 200).json()).count, settings.length)
  const viewer = await token(base, 'viewer')
  const results = [await measure(base, viewer), await measure(base, viewer)]
  for (const result of results) assert.equal(result.errorRate, 0)
  await fs.mkdir(directory, { recursive: true })
  const write = (filename, value) =>
    fs.writeFile(
      path.join(directory, filename),
      JSON.stringify(value, null, 2) + '\n'
    )
  await write('interview-runs.json', [first, second])
  for (const [index, result] of results.entries())
    await write('benchmark-' + (index + 1) + '.json', result)
  console.log(
    'Interview runs: ' +
      first.seconds +
      's and ' +
      second.seconds +
      's; benchmark error rates: 0 and 0'
  )
}

module.exports = { verifyInterview }
