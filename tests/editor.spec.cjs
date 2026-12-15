/* global document */
const { once } = require('node:events')
const fs = require('node:fs/promises')
const path = require('node:path')
const { createRequire } = require('node:module')
const { expect, test } = require('@playwright/test')
const { createApp } = require('../apps/api/dist/app')
const { ensureUser } = require('../apps/api/dist/auth')
const { seedDatabase } = require('../apps/api/dist/repository')
const { createSettings } = require('../apps/api/dist/settings')
const { PrismaClient } = createRequire(
  path.resolve(__dirname, '../apps/api/package.json')
)('@prisma/client')

let api
let web
let baseURL
let client
const password = 'config-test-password'

test('dashboard respects project roles and the admin screens fit both themes and support keyboard dialogs', async ({
  page,
  browser,
}, testInfo) => {
  const errors = []
  for (const role of ['Viewer', 'Editor']) {
    const context = await browser.newContext()
    try {
      const member = await context.newPage()
      await login(member, role)
      await member.getByRole('link', { name: 'Dashboard' }).click()
      await expect(
        member.getByRole('heading', { name: 'Dashboard' })
      ).toBeVisible()
      await expect(member.getByRole('link', { name: 'Audit' })).toHaveCount(0)
      await expect(member.getByRole('link', { name: 'Members' })).toHaveCount(0)
      expect(
        await member.getByRole('link', { name: 'Create resource' }).count()
      ).toBe(role === 'Editor' ? 1 : 0)
    } finally {
      await context.close()
    }
  }

  await login(page, 'Admin')
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Audit' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Members' })).toBeVisible()
  const expected = await client.setting.count({
    where: { environmentId: 'default-development', deleted: false },
  })
  await expect(page.getByLabel('Total settings', { exact: true })).toHaveText(
    String(expected)
  )
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.locator('html')).not.toHaveClass('dark')
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width)
    await page.screenshot({
      path: testInfo.outputPath('dashboard-light-' + width + '.png'),
    })
    await page.getByRole('button', { name: 'Dark theme' }).click()
    await expect(page.locator('html')).toHaveClass('dark')
    await page.screenshot({
      path: testInfo.outputPath('dashboard-dark-' + width + '.png'),
    })
    await page.getByRole('button', { name: 'Light theme' }).click()
  }
  await page.getByRole('button', { name: 'Dark theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass('dark')
  await page.getByRole('button', { name: 'Light theme' }).click()
  await page.getByRole('link', { name: 'Resources', exact: true }).click()
  const row = page.getByRole('row').filter({ hasText: 'messages.example' })
  const deleteButton = row.getByRole('button', { name: 'Delete' })
  await deleteButton.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(deleteButton).toBeFocused()

  await row.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Type').selectOption('JSON')
  await page.getByLabel('Resource value').fill('{')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('JSON')
  await page.setViewportSize({ width: 390, height: 900 })
  await page.screenshot({
    path: testInfo.outputPath('editor-invalid-json-390.png'),
  })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390)
  await page
    .getByLabel('Environment', { exact: true })
    .selectOption({ label: 'Production' })
  await expect(page.locator('.environment-token')).toHaveAttribute(
    'data-production',
    'true'
  )
  await expect(
    page.getByRole('cell', { name: 'Production', exact: true })
  ).toBeVisible()
  await page.screenshot({
    path: testInfo.outputPath('production-settings-390.png'),
  })
  expect(errors).toEqual([])
})

test('admin compares historical values, previews restore and finds the audit event', async ({
  page,
}) => {
  const service = createSettings(client, 'default-development')
  await service.create({ key: 'history.demo', value: 'Hello', type: 'String' })
  await service.update(
    { key: 'history.demo', value: { info: [false, 0] }, type: 'JSON' },
    1
  )
  await service.update(
    { key: 'history.demo', value: 'World', type: 'String' },
    2
  )
  await login(page, 'Admin')
  await page.getByRole('link', { name: 'History for history.demo' }).click()
  await expect(page.getByRole('region', { name: 'Before' })).toContainText(
    'JSON'
  )
  await expect(page.getByRole('region', { name: 'After' })).toContainText(
    'World'
  )
  await page.getByLabel('Earlier version').selectOption('1')
  await page.getByRole('button', { name: 'Restore earlier version' }).click()
  await expect(page.getByRole('dialog')).toContainText('Hello')
  await page
    .getByRole('button', { name: 'Confirm restore', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText('Version restored')
  await expect(page.getByRole('region', { name: 'After' })).toContainText(
    'Hello'
  )
  await page.getByRole('link', { name: 'Audit', exact: true }).click()
  await page.getByLabel('Action').selectOption('Restore')
  await page.getByRole('button', { name: 'Filter audit' }).click()
  await expect(page.getByText('Restore · history.demo · V4')).toBeVisible()
})
const settingsRequest =
  /\/api\/projects\/[^/]+\/environments\/[^/]+\/settings(?:\?|$)/

async function login(page, role) {
  await page.goto(baseURL)
  await page.getByLabel('Email').fill(role.toLowerCase() + '@example.test')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
}

// Playwright requires a destructured fixture argument, even when unused.
// eslint-disable-next-line no-empty-pattern
test.beforeAll(async ({}) => {
  if (!process.env.TEST_DATABASE_URL) throw new Error('Use npm run test:e2e.')
  client = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
  await seedDatabase(client)
  for (const role of ['Viewer', 'Editor', 'Admin']) {
    const user = await ensureUser(
      client,
      role.toLowerCase() + '@example.test',
      password
    )
    await client.membership.upsert({
      where: { projectId_userId: { projectId: 'default', userId: user.id } },
      create: { projectId: 'default', userId: user.id, role },
      update: { role },
    })
  }
  for (const [environmentId, value] of [
    ['default-development', 'Hello'],
    ['default-production', 'Production'],
  ]) {
    const key = 'messages.example'
    const columns = { type: 'String', value, displayValue: value }
    await client.setting.upsert({
      where: { environmentId_key: { environmentId, key } },
      create: { environmentId, key, ...columns },
      update: {},
    })
  }
  api = createApp(client).listen(0, '127.0.0.1')
  await once(api, 'listening')

  const webRoot = path.resolve(__dirname, '../apps/web')
  const { createServer } = createRequire(path.join(webRoot, 'package.json'))(
    'vite'
  )
  web = await createServer({
    root: webRoot,
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': { target: 'http://127.0.0.1:' + api.address().port } },
    },
  })
  await web.listen()
  baseURL = web.resolvedUrls.local[0]
})

test.afterAll(async () => {
  try {
    await web?.close()
  } finally {
    if (api?.listening) {
      await new Promise((resolve, reject) => {
        api.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await client?.$disconnect()
  }
})

test('downloads the example and persists a create, edit and delete through the editor', async ({
  page,
}) => {
  const search = page.getByPlaceholder('Please enter key')
  const key = 'messages.phase00'
  const row = page.getByRole('row').filter({ hasText: key })
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true })

  await login(page, 'Editor')
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()
  await page.getByRole('link', { name: 'Create resource' }).click()
  await expect(page).toHaveURL(/\/create$/)
  await page.reload()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download XLSX example' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('example.xlsx')
  const exampleFile = path.resolve(__dirname, '../apps/api/file/example.xlsx')
  expect(await fs.readFile(await download.path())).toEqual(
    await fs.readFile(exampleFile)
  )

  await page.getByRole('textbox').fill(JSON.stringify({ key, value: 0 }))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved successfully')).toBeVisible()
  await confirm.click()
  await search.fill(key)
  await expect(row.getByRole('cell', { name: '0', exact: true })).toBeVisible()

  await row.getByRole('button', { name: 'Edit' }).click()
  await expect(page).toHaveURL(/\/edit\?key=/)
  await page.reload()
  await expect(page.getByRole('textbox').nth(1)).toHaveValue('0')
  await page.getByRole('textbox').nth(1).fill('42')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved successfully')).toBeVisible()
  await confirm.click()
  await expect(page).toHaveURL(baseURL)
  await expect(row.getByRole('cell', { name: '42', exact: true })).toBeVisible()
  const edited = page
    .waitForResponse(
      (response) =>
        settingsRequest.test(response.url()) && response.status() === 200
    )
    .then((response) => response.json())
  await page.reload()
  expect((await edited).rows).toContainEqual(
    expect.objectContaining({ key, value: 42 })
  )
  await search.fill(key)
  await expect(row.getByRole('cell', { name: '42', exact: true })).toBeVisible()

  await row.getByRole('button', { name: 'Delete' }).click()
  await confirm.click()
  await expect(row).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('No resources found.')
  const response = page
    .waitForResponse(
      (result) => settingsRequest.test(result.url()) && result.status() === 200
    )
    .then((result) => result.json())
  await page.reload()
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()
  await expect(row).toHaveCount(0)
  const remaining = (await response).rows
  expect(remaining).toContainEqual(
    expect.objectContaining({ key: 'messages.example', value: 'Hello' })
  )
  expect(remaining.some((resource) => resource.key === key)).toBe(false)
})

test('handles delayed, empty and unavailable responses, and keeps a conflicting draft', async ({
  page,
}) => {
  await login(page, 'Editor')
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()
  const endpoint = settingsRequest
  let respond
  const delayed = new Promise((resolve) => {
    respond = resolve
  })
  await page.route(
    endpoint,
    async (route) => {
      await delayed
      await route.fulfill({ json: { rows: [], total: 0, page: 1, size: 25 } })
    },
    { times: 1 }
  )
  await page.goto(baseURL)
  await expect(page.getByRole('status')).toContainText('Loading resources')
  respond()
  await expect(page.getByRole('status')).toContainText('No resources found')

  await page.route(endpoint, (route) => route.abort('failed'), { times: 1 })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText(
    'Could not load resources'
  )
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()

  await page.goto(new URL('/edit', baseURL).href)
  await expect(page.getByRole('alert')).toContainText(
    'Select a resource from the list'
  )
  await expect(
    page.getByRole('link', { name: 'Back to resources' })
  ).toBeVisible()

  await page.goto(new URL('/create', baseURL).href)
  const draft = JSON.stringify({ key: 'messages.example', value: 'Try again' })
  const textbox = page.getByRole('textbox', { name: 'Resource JSON' })
  await textbox.fill(draft)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('Key already exists')
  await expect(textbox).toHaveValue(draft)
})

test('two browsers detect stale edits and environment switching loads the selected scope', async ({
  browser,
  page,
}) => {
  const otherContext = await browser.newContext()
  try {
    const other = await otherContext.newPage()
    await login(page, 'Editor')
    await login(other, 'Editor')
    for (const tab of [page, other]) {
      await tab.goto(new URL('/edit?key=messages.example', baseURL).href)
      await expect(tab.getByLabel('Resource value')).toHaveValue('Hello')
    }
    await page.getByLabel('Resource value').fill('First edit')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Saved successfully')).toBeVisible()
    await page.getByRole('button', { name: 'Confirm' }).click()
    await other.getByLabel('Resource value').fill('Second edit')
    await other.getByRole('button', { name: 'Save' }).click()
    await expect(other.getByRole('alert')).toContainText('changed')
    await expect(other.getByLabel('Resource value')).toHaveValue('Second edit')
    await other.getByRole('button', { name: 'Reload current version' }).click()
    await expect(other.getByRole('status')).toContainText('First edit')
    await expect(other.getByLabel('Resource value')).toHaveValue('Second edit')
    await expect(page.getByRole('cell', { name: 'First edit' })).toBeVisible()
    await page
      .getByLabel('Environment', { exact: true })
      .selectOption({ label: 'Production' })
    await expect(page.getByRole('cell', { name: 'Production' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'First edit' })).toHaveCount(0)
  } finally {
    await otherContext.close()
  }
})

test('viewer and editor routes are guarded and an admin can manage members and sign out', async ({
  page,
}) => {
  await login(page, 'Viewer')
  await expect(page.getByRole('link', { name: 'Create resource' })).toHaveCount(
    0
  )
  await page.goto(new URL('/edit?key=messages.example', baseURL).href)
  await expect(page.getByRole('alert')).toContainText('permission')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

  await login(page, 'Editor')
  await page.goto(new URL('/members', baseURL).href)
  await expect(page.getByRole('alert')).toContainText('permission')
  await page.getByRole('link', { name: 'Create resource' }).click()
  await expect(
    page.getByRole('heading', { name: 'Create resource' })
  ).toBeVisible()
  await client.session.updateMany({
    where: { user: { email: 'editor@example.test' } },
    data: { accessUntil: new Date(0), refreshUntil: new Date(0) },
  })
  await page.getByRole('link', { name: 'Resources', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('session expired')

  await login(page, 'Admin')
  await page.getByRole('link', { name: 'Members' }).click()
  await expect(
    page.getByRole('heading', { name: 'Project members' })
  ).toBeVisible()
  await page.getByLabel('Member email').fill('new-viewer@example.test')
  await page.getByLabel('New account password').fill(password)
  await page.getByRole('button', { name: 'Save member' }).click()
  await expect(
    page.getByRole('row').filter({ hasText: 'new-viewer@example.test' })
  ).toContainText('Viewer')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})
