const { once } = require('node:events')
const fs = require('node:fs/promises')
const path = require('node:path')
const { createRequire } = require('node:module')
const { expect, test } = require('@playwright/test')
const { createApp } = require('../apps/api/dist/app')
const { ensureUser } = require('../apps/api/dist/auth')
const {
  createRepository,
  seedDatabase,
} = require('../apps/api/dist/repository')
const { PrismaClient } = createRequire(
  path.resolve(__dirname, '../apps/api/package.json')
)('@prisma/client')

let api
let web
let baseURL
let client
const password = 'config-test-password'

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
  const repository = createRepository(client)
  await repository.change(() => ({ messages: { example: 'Hello' } }))
  api = createApp(repository, client).listen(0, '127.0.0.1')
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
  const edited = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/resources') && response.status() === 200
  )
  await page.reload()
  await search.fill(key)
  await expect(row.getByRole('cell', { name: '42', exact: true })).toBeVisible()
  expect(await (await edited).json()).toContainEqual({ key, value: 42 })

  await row.getByRole('button', { name: 'Delete' }).click()
  await confirm.click()
  await expect(row).toHaveCount(0)
  const response = page.waitForResponse(
    (result) =>
      result.url().endsWith('/api/resources') && result.status() === 200
  )
  await page.reload()
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()
  await expect(row).toHaveCount(0)
  expect(await (await response).json()).toEqual([
    { key: 'messages.example', value: 'Hello' },
  ])
})

test('handles delayed, empty and unavailable responses, and keeps a conflicting draft', async ({
  page,
}) => {
  await login(page, 'Editor')
  const endpoint = '**/api/resources'
  let respond
  const delayed = new Promise((resolve) => {
    respond = resolve
  })
  await page.route(
    endpoint,
    async (route) => {
      await delayed
      await route.fulfill({ json: [] })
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
    page.getByRole('cell', { name: 'messages.example' })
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
