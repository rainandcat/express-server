/* global document, getComputedStyle, localStorage */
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

if (process.env.PORTFOLIO_CAPTURE === '1') {
  test('portfolio capture', async ({ browser }, info) => {
    test.setTimeout(180000)
    const { capture } = require('./portfolio.cjs')
    await capture({ browser, info, client, baseURL, login, createSettings })
  })
}

if (process.env.PHASE09_CAPTURE) {
  test('capture the Phase 09 comparison', async ({ page }, testInfo) => {
    const service = createSettings(client, 'default-staging')
    for (const setting of [
      {
        key: 'feature.banner',
        type: 'String',
        value: 'Welcome to the workspace',
      },
      { key: 'feature.invites', type: 'Boolean', value: false },
      { key: 'limits.daily', type: 'Number', value: 0 },
      {
        key: 'layout.navigation',
        type: 'JSON',
        value: { links: ['Overview', 'Support'], label: '工作區' },
      },
      { key: 'notifications.digest', type: 'String', value: 'Weekly' },
    ])
      await service.create(setting)
    await service.update(
      {
        key: 'layout.navigation',
        type: 'JSON',
        value: { links: ['Overview', 'Help', 'Updates'], label: '工作區' },
      },
      1
    )
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(baseURL)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath('login.png'),
      animations: 'disabled',
    })
    await login(page, 'Admin')
    await page
      .getByLabel('Environment', { exact: true })
      .selectOption({ label: 'Staging' })
    const pages = [
      [
        'dashboard',
        '/dashboard',
        page.getByLabel('Total settings', { exact: true }),
      ],
      [
        'resources',
        '/',
        page.getByRole('cell', { name: 'layout.navigation', exact: true }),
      ],
      [
        'diff',
        '/history?key=layout.navigation',
        page.getByRole('region', { name: 'After' }),
      ],
    ]
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const theme of ['light', 'dark']) {
        await page.evaluate(
          (mode) => localStorage.setItem('config.theme', mode),
          theme
        )
        for (const [name, route, ready] of pages) {
          await page.goto(new URL(route, baseURL).href)
          await expect(ready).toBeVisible()
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth)
          ).toBeLessThanOrEqual(width)
          await page.screenshot({
            path: testInfo.outputPath(
              name + '-' + theme + '-' + width + '.png'
            ),
            animations: 'disabled',
            fullPage: true,
          })
        }
      }
    }
  })
}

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
      await expect(
        member.getByRole('link', { name: 'Audit', exact: true })
      ).toHaveCount(0)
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
  await expect(
    page.getByRole('link', { name: 'Audit', exact: true })
  ).toBeVisible()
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

  await row.getByRole('button', { name: 'Edit', exact: true }).click()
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

  await row.getByRole('button', { name: 'Edit', exact: true }).click()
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

const stage = 'default-staging'
const settingPath = '**/environments/'
const quick = (page, key) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: key, exact: true }) })
const scopeSelect = (page, environment) =>
  page
    .getByLabel('Environment', { exact: true })
    .selectOption({ label: environment })

async function phase09Capture(page, info, name) {
  if (!process.env.PHASE09_CAPTURE) return
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(page.viewportSize().width)
  await page.screenshot({
    path: info.outputPath(name + '.png'),
    animations: 'disabled',
    fullPage: true,
  })
}

test('phase 09 navigation exposes the current page and returns mobile drawer focus', async ({
  browser,
  page,
}) => {
  for (const [role, paths] of [
    ['Viewer', ['Dashboard', 'Resources', 'History', 'Projects']],
    [
      'Editor',
      [
        'Dashboard',
        'Resources',
        'Create resource',
        'Import settings',
        'History',
        'Projects',
      ],
    ],
    [
      'Admin',
      [
        'Dashboard',
        'Resources',
        'Create resource',
        'Import settings',
        'History',
        'Audit',
        'Projects',
        'Members',
      ],
    ],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    try {
      const member = await context.newPage()
      await login(member, role)
      const nav = member.getByRole('navigation', { name: 'Main navigation' })
      await expect(nav.getByRole('link')).toHaveCount(paths.length)
      for (const name of paths) {
        const link = nav.getByRole('link', { name, exact: true })
        await link.click()
        await expect(link).toHaveAttribute('aria-current', 'page')
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
      }
      if (role === 'Admin') {
        await member.getByRole('button', { name: 'Collapse sidebar' }).click()
        const dashboard = nav.getByRole('link', { name: 'Dashboard' })
        await member.keyboard.press('Tab')
        await expect(dashboard).toBeFocused()
        expect(
          await dashboard.evaluate(
            (element) => getComputedStyle(element).outlineStyle
          )
        ).not.toBe('none')
        await member.keyboard.press('Enter')
        await expect(
          member.getByRole('heading', { name: 'Dashboard' })
        ).toBeVisible()
      }
    } finally {
      await context.close()
    }
  }
  await page.setViewportSize({ width: 390, height: 900 })
  await login(page, 'Viewer')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0)
  await expect(menu).toBeFocused()
})

test('phase 09 dashboard keeps environment data and independent failure states', async ({
  browser,
  page,
}) => {
  const staging = createSettings(client, stage)
  await staging.create({
    key: 'dashboard.typed',
    value: false,
    type: 'Boolean',
  })
  const admin = await client.user.findUniqueOrThrow({
    where: { email: 'admin@example.test' },
  })
  await createSettings(client, stage, admin.id).create({
    key: 'dashboard.audit',
    value: 0,
    type: 'Number',
  })
  await login(page, 'Admin')
  const summary = page
    .waitForResponse(
      (result) =>
        result.url().includes('/default-development/summary') && result.ok()
    )
    .then((result) => result.json())
  await page.getByRole('link', { name: 'Dashboard' }).click()
  const first = await summary
  await expect(page.getByLabel('Total settings')).toHaveText(
    String(first.total)
  )
  const next = page
    .waitForResponse(
      (result) =>
        result.url().includes('/default-staging/summary') && result.ok()
    )
    .then((result) => result.json())
  await scopeSelect(page, 'Staging')
  const second = await next
  await expect(page.getByLabel('Total settings')).toHaveText(
    String(second.total)
  )
  for (const [type, count] of Object.entries(second.counts))
    await expect(
      page.locator('.distribution > div').filter({ hasText: type })
    ).toContainText(String(count))
  await expect(
    page.getByRole('region', { name: 'Recent activity' })
  ).toContainText('admin@example.test')
  await expect(
    page.getByRole('region', { name: 'Recent activity' })
  ).toContainText('dashboard.audit')

  let respond
  let requested
  const held = new Promise((resolve) => {
    respond = resolve
  })
  const started = new Promise((resolve) => {
    requested = resolve
  })
  await page.route(
    settingPath + 'default-development/summary',
    async (route) => {
      requested()
      await held
      await route.fulfill({
        json: {
          total: 999,
          counts: { String: 999, Number: 0, Boolean: 0, JSON: 0 },
        },
      })
    },
    { times: 1 }
  )
  await scopeSelect(page, 'Development')
  await started
  await scopeSelect(page, 'Production')
  await expect(page.getByLabel('Total settings')).toHaveText('1')
  const late = page.waitForResponse((result) =>
    result.url().includes('/default-development/summary')
  )
  respond()
  await (await late).finished()
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        document.defaultView.requestAnimationFrame(() =>
          document.defaultView.requestAnimationFrame(resolve)
        )
      })
  )
  await expect(page.getByLabel('Total settings')).toHaveText('1')

  await page.route(
    settingPath + 'default-staging/audit',
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: 'Audit temporarily unavailable.' },
      }),
    { times: 1 }
  )
  await scopeSelect(page, 'Staging')
  await expect(page.getByRole('alert')).toContainText(
    'Audit temporarily unavailable.'
  )
  await expect(page.getByLabel('Total settings')).toHaveText(
    String(second.total)
  )
  await page.getByRole('button', { name: 'Retry activity' }).click()
  await expect(page.getByText('dashboard.audit', { exact: true })).toBeVisible()
  await page.route(
    settingPath + 'default-production/summary',
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: 'Summary temporarily unavailable.' },
      }),
    { times: 1 }
  )
  await scopeSelect(page, 'Production')
  await expect(page.getByRole('alert')).toContainText(
    'Summary temporarily unavailable.'
  )
  await expect(
    page.getByRole('region', { name: 'Recent activity' })
  ).toBeVisible()
  await page.getByRole('button', { name: 'Retry summary' }).click()
  await expect(page.getByLabel('Total settings')).toHaveText('1')

  await client.environment.create({
    data: { id: 'phase09-empty', projectId: 'default', name: 'Empty QA' },
  })
  await page.reload()
  await scopeSelect(page, 'Empty QA')
  await expect(page.getByLabel('Total settings')).toHaveText('0')
  await expect(page.getByText('No recent activity.')).toBeVisible()

  for (const role of ['Viewer', 'Editor']) {
    const context = await browser.newContext()
    try {
      const member = await context.newPage()
      const audit = []
      member.on('request', (request) => {
        if (/\/api\/.*\/audit(?:\?|$)/.test(request.url()))
          audit.push(request.url())
      })
      await login(member, role)
      await member.getByRole('link', { name: 'Dashboard' }).click()
      await expect(member.getByLabel('Total settings')).toBeVisible()
      await expect(
        member.getByRole('region', { name: 'Recent activity' })
      ).toHaveCount(0)
      expect(audit).toEqual([])
    } finally {
      await context.close()
    }
  }
})

test('phase 09 quick edit preserves types, cancels cleanly and handles duplicates and conflicts', async ({
  browser,
  page,
}, testInfo) => {
  const service = createSettings(client, stage)
  for (const item of [
    { key: 'inline.number', value: 42, type: 'Number' },
    { key: 'inline.flag', value: true, type: 'Boolean' },
    { key: 'inline.text', value: 'Draft', type: 'String' },
    { key: 'inline.conflict', value: 'Initial', type: 'String' },
  ])
    await service.create(item)
  await login(page, 'Editor')
  await scopeSelect(page, 'Staging')
  const search = page.getByLabel('Filter by key')
  await search.focus()
  await page.keyboard.type('inline.')
  const requestWrites = []
  page.on('request', (request) => {
    if (
      request.method() === 'PUT' &&
      request.url().includes('/settings/inline.')
    )
      requestWrites.push(request.url())
  })

  const number = quick(page, 'inline.number')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await number.getByRole('button', { name: 'Copy key' }).click()
  await expect(page.getByRole('status')).toContainText('Copied inline.number.')
  const trigger = number.getByRole('button', { name: 'Quick edit' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Quick edit value')).toBeFocused()
  await page.getByLabel('Quick edit value').fill('9')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(requestWrites).toHaveLength(0)
  expect((await service.get('inline.number')).value).toBe(42)

  for (const [key, draft, expected, type] of [
    ['inline.number', '0', 0, 'Number'],
    ['inline.flag', 'false', false, 'Boolean'],
    ['inline.text', '', '', 'String'],
  ]) {
    const row = quick(page, key)
    await row.getByRole('button', { name: 'Quick edit' }).click()
    const field = page.getByLabel('Quick edit value')
    if (type === 'Boolean') await field.selectOption(draft)
    else await field.fill(draft)
    const baseline = requestWrites.length
    let release
    const delayed = new Promise((resolve) => {
      release = resolve
    })
    const route = settingPath + 'default-staging/settings/' + key
    await page.route(
      route,
      async (request) => {
        await delayed
        await request.continue()
      },
      { times: 1 }
    )
    await row.getByRole('button', { name: 'Save' }).click()
    await expect(row.getByRole('button', { name: 'Save' })).toBeDisabled()
    await row.getByRole('button', { name: 'Save' }).dispatchEvent('click')
    release()
    await expect(
      page.getByText('Saved ' + key + '.', { exact: true })
    ).toBeVisible()
    expect(await service.get(key)).toMatchObject({ value: expected, type })
    expect(requestWrites.length).toBe(baseline + 1)
  }

  const context = await browser.newContext()
  try {
    const other = await context.newPage()
    await login(other, 'Editor')
    await scopeSelect(other, 'Staging')
    await quick(other, 'inline.conflict')
      .getByRole('button', { name: 'Quick edit' })
      .click()
    const mine = quick(page, 'inline.conflict')
    await mine.getByRole('button', { name: 'Quick edit' }).click()
    await page.getByLabel('Quick edit value').fill('First writer')
    await mine.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByText('Saved inline.conflict.', { exact: true })
    ).toBeVisible()
    await other.getByLabel('Quick edit value').fill('Kept draft')
    await quick(other, 'inline.conflict')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(other.getByRole('alert')).toContainText('changed')
    await expect(other.getByText('Current version 2')).toBeVisible()
    await expect(other.getByLabel('Quick edit value')).toHaveValue('Kept draft')
    expect((await service.get('inline.conflict')).value).toBe('First writer')
    await phase09Capture(other, testInfo, 'inline-conflict')
  } finally {
    await context.close()
  }

  await search.fill('inline.number')
  await quick(page, 'inline.number')
    .getByRole('button', { name: 'Delete' })
    .focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Staging')
  await page.getByRole('button', { name: 'Confirm', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(quick(page, 'inline.number')).toHaveCount(0)
  expect((await service.get('inline.flag')).value).toBe(false)
  await page.setViewportSize({ width: 390, height: 900 })
  await search.fill('inline.text')
  await quick(page, 'inline.text')
    .getByRole('button', { name: 'Quick edit' })
    .click()
  await page.getByLabel('Quick edit value').fill('Edited on mobile')
  await quick(page, 'inline.text')
    .getByRole('button', { name: 'Save', exact: true })
    .click()
  await expect(
    page.getByText('Saved inline.text.', { exact: true })
  ).toBeVisible()
  expect(await service.get('inline.text')).toMatchObject({
    type: 'String',
    value: 'Edited on mobile',
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await scopeSelect(page, 'Production')
  await search.fill('messages.example')
  await quick(page, 'messages.example')
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(page.getByRole('dialog')).toContainText('Default project')
  await expect(page.getByRole('dialog')).toContainText('Production')
  await phase09Capture(page, testInfo, 'production-confirmation')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(
    (await createSettings(client, 'default-production').get('messages.example'))
      .value
  ).toBe('Production')
})

test('phase 09 formatted JSON and atomic import keep drafts and data intact', async ({
  page,
}, testInfo) => {
  const service = createSettings(client, stage)
  await login(page, 'Editor')
  await scopeSelect(page, 'Staging')
  await page.getByRole('link', { name: 'Create resource', exact: true }).click()
  const editor = page.getByLabel('Resource JSON')
  const payload = {
    key: 'phase09.json',
    type: 'JSON',
    value: { label: '設定', rows: [false, 0, { long: '資料'.repeat(450) }] },
  }
  await editor.fill(JSON.stringify(payload))
  await page.getByRole('button', { name: 'Format JSON' }).click()
  expect(JSON.parse(await editor.inputValue())).toEqual(payload)
  expect(await editor.inputValue()).toContain('\n')
  const broken = '{\n  "key": '
  await editor.fill(broken)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('line 2')
  await expect(editor).toHaveValue(broken)
  await phase09Capture(page, testInfo, 'json-error')
  await expect(service.get(payload.key)).rejects.toThrow('Setting not found')
  await editor.fill(JSON.stringify(payload))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  expect((await service.get(payload.key)).value).toEqual(payload.value)

  await service.update(
    { ...payload, value: { ...payload.value, extra: false } },
    1
  )
  await page.setViewportSize({ width: 390, height: 900 })
  await page.goto(new URL('/history?key=phase09.json', baseURL).href)
  const unified = page.getByRole('region', { name: 'Line differences' })
  await expect(
    unified.getByText('"extra": false', { exact: false }).first()
  ).toBeVisible()
  const scroller = unified.getByLabel('Unified diff lines')
  expect(
    await scroller.evaluate(
      (element) => element.scrollWidth > element.clientWidth
    )
  ).toBe(true)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390)
  await service.remove(payload.key, 2)
  await page.getByRole('button', { name: 'Load history' }).click()
  await expect(page.getByRole('region', { name: 'After' })).toContainText(
    'Deleted'
  )
  await expect(unified.locator('[data-kind=removed]').first()).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.getByRole('link', { name: 'Import settings', exact: true }).click()
  const draft = page.getByLabel('Settings JSON')
  const valid = {
    format: 1,
    settings: [{ key: 'phase09.literal', type: 'String', value: 'false' }],
  }
  await draft.fill(JSON.stringify(valid))
  await page.getByRole('button', { name: 'Format JSON' }).click()
  expect(JSON.parse(await draft.inputValue())).toEqual(valid)
  await page.getByRole('button', { name: 'Preview import' }).click()
  await expect(page.getByRole('status')).toContainText('1 setting ready')
  await page.getByRole('button', { name: 'Cancel preview' }).click()
  await expect(
    page.getByRole('button', { name: 'Import', exact: true })
  ).toBeDisabled()
  await expect(service.get('phase09.literal')).rejects.toThrow(
    'Setting not found'
  )
  await draft.fill(
    JSON.stringify({
      ...valid,
      settings: [
        ...valid.settings,
        { key: 'phase09.bad', type: 'Number', value: '22' },
      ],
    })
  )
  await page.getByRole('button', { name: 'Preview import' }).click()
  await expect(page.getByRole('alert')).toContainText('Row 2')
  await expect(page.getByRole('status')).toContainText('1 of 2 rows valid')
  await expect(
    page.getByRole('button', { name: 'Import', exact: true })
  ).toBeDisabled()
  await expect(service.get('phase09.literal')).rejects.toThrow(
    'Setting not found'
  )
  await draft.fill(JSON.stringify(valid))
  await page.getByRole('button', { name: 'Preview import' }).click()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Imported 1')
  expect(await service.get('phase09.literal')).toMatchObject({
    type: 'String',
    value: 'false',
  })
})

test('phase 09 three-role demonstration restores V1 into V4 and retains audit filters', async ({
  browser,
  page,
}, testInfo) => {
  const key = 'phase09.demo'
  const staging = createSettings(client, stage)
  const prod = createSettings(client, 'default-production')
  await staging.create({ key, type: 'String', value: 'Hello' })
  await prod.create({ key, type: 'String', value: 'Production stable' })
  const editUrl = new URL('/edit?key=' + key, baseURL).href
  const historyUrl = new URL('/history?key=' + key, baseURL).href
  const first = await browser.newContext()
  const second = await browser.newContext()
  try {
    const editor = await first.newPage()
    const colleague = await second.newPage()
    for (const member of [editor, colleague]) {
      await login(member, 'Editor')
      await scopeSelect(member, 'Staging')
      await member.goto(editUrl)
      await expect(member.getByLabel('Resource value')).toHaveValue('Hello')
    }
    await editor.getByLabel('Resource value').fill('Interim')
    await editor.getByRole('button', { name: 'Save' }).click()
    await expect(
      editor.getByText('Saved successfully', { exact: true })
    ).toBeVisible()
    await colleague.getByLabel('Resource value').fill('Unsent draft')
    await colleague.getByRole('button', { name: 'Save' }).click()
    await expect(colleague.getByRole('alert')).toContainText('changed')
    await expect(colleague.getByLabel('Resource value')).toHaveValue(
      'Unsent draft'
    )
    await colleague.goto(historyUrl)
    await expect(
      colleague.getByRole('region', { name: 'After' })
    ).toContainText('Interim')
    await expect(
      colleague.getByRole('button', { name: 'Restore earlier version' })
    ).toHaveCount(0)

    await login(page, 'Admin')
    await scopeSelect(page, 'Staging')
    await page.goto(historyUrl)
    await page.getByLabel('Earlier version').selectOption('1')
    await page.getByRole('button', { name: 'Restore earlier version' }).click()
    await expect(page.getByRole('dialog')).toContainText('Staging')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    expect(await staging.get(key)).toMatchObject({
      value: 'Interim',
      version: 2,
    })

    await page.getByRole('button', { name: 'Restore earlier version' }).click()
    await staging.update({ key, type: 'String', value: 'World' }, 2)
    await page
      .getByRole('button', { name: 'Confirm restore', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('changed')
    await page.getByRole('button', { name: 'Reload versions' }).click()
    await page.getByLabel('Earlier version').selectOption('1')
    await page.getByRole('button', { name: 'Restore earlier version' }).click()
    await expect(page.getByRole('dialog')).toContainText('Current V3')
    await expect(page.getByRole('dialog')).toContainText('Restore V1')
    await page
      .getByRole('button', { name: 'Confirm restore', exact: true })
      .click()
    await expect(page.getByRole('status')).toContainText('Version restored')
    await expect(page.getByRole('region', { name: 'After' })).toContainText(
      'Hello'
    )
    await expect(
      page.getByRole('region', { name: 'Saved versions' }).getByRole('listitem')
    ).toHaveCount(4)
    expect(await staging.get(key)).toMatchObject({ value: 'Hello', version: 4 })

    await page.getByRole('link', { name: 'Audit', exact: true }).click()
    await page.getByLabel('Action', { exact: true }).selectOption('Restore')
    await page.getByLabel('Actor').fill('admin@example.test')
    await page.getByLabel('From', { exact: true }).fill('2020-01-01T00:00')
    await page.getByRole('button', { name: 'Filter audit' }).click()
    const event = page
      .getByRole('listitem')
      .filter({ hasText: 'Restore · ' + key + ' · V4' })
    await expect(event).toContainText('admin@example.test')
    await expect(event.locator('time')).toContainText('UTC')
    await phase09Capture(page, testInfo, 'audit-restore')
    await event.getByRole('link', { name: 'View version' }).click()
    await expect(page.getByLabel('Later version')).toHaveValue('4')
    await page.getByRole('link', { name: 'Back to audit' }).click()
    await expect(page.getByLabel('Actor')).toHaveValue('admin@example.test')
    await expect(page.getByLabel('Action', { exact: true })).toHaveValue(
      'Restore'
    )
    await expect(event).toBeVisible()

    await page.getByLabel('Actor').fill('nobody@example.test')
    await page.getByRole('button', { name: 'Filter audit' }).click()
    await expect(page.getByRole('status')).toContainText(
      'No audit events found'
    )
    await page.getByRole('button', { name: 'Reset filters' }).click()
    await expect(page.getByLabel('Actor')).toHaveValue('')
    await expect(event).toBeVisible()

    const admin = await client.user.findUniqueOrThrow({
      where: { email: 'admin@example.test' },
    })
    await createSettings(client, stage, admin.id).batch(
      {
        format: 1,
        settings: Array.from({ length: 26 }, (_, index) => ({
          key: 'phase09.audit-row-' + index,
          type: 'Number',
          value: index,
        })),
      },
      false
    )
    await page.getByRole('button', { name: 'Filter audit' }).click()
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText(/Page 2 of/)).toBeVisible()
    await page.getByRole('link', { name: 'View version' }).first().click()
    await page.getByRole('link', { name: 'Back to audit' }).click()
    await expect(page.getByText(/Page 2 of/)).toBeVisible()
    await scopeSelect(page, 'Production')
    await expect(event).toHaveCount(0)

    const viewerContext = await browser.newContext()
    try {
      const viewer = await viewerContext.newPage()
      await login(viewer, 'Viewer')
      await scopeSelect(viewer, 'Staging')
      await viewer.goto(historyUrl)
      await expect(viewer.getByRole('region', { name: 'After' })).toContainText(
        'Hello'
      )
      await expect(
        viewer.getByRole('button', { name: 'Restore earlier version' })
      ).toHaveCount(0)
      await viewer.goto(new URL('/audit', baseURL).href)
      await expect(viewer.getByRole('alert')).toContainText('permission')
      await scopeSelect(viewer, 'Production')
      await expect(
        viewer.getByRole('cell', { name: 'Production stable', exact: true })
      ).toBeVisible()
    } finally {
      await viewerContext.close()
    }
  } finally {
    await first.close()
    await second.close()
  }
})
