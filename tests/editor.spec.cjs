const { once } = require('node:events')
const fs = require('node:fs/promises')
const path = require('node:path')
const { createRequire } = require('node:module')
const { expect, test } = require('@playwright/test')
const { createApp } = require('../apps/api/app')
const { createStore } = require('../apps/api/utils/fileAsync')

let api
let web
let baseURL

// Playwright requires a destructured fixture argument, even when unused.
// eslint-disable-next-line no-empty-pattern
test.beforeAll(async ({}, testInfo) => {
  const dataFile = testInfo.outputPath('settings.json')
  await fs.mkdir(path.dirname(dataFile), { recursive: true })
  await fs.writeFile(
    dataFile,
    JSON.stringify({ messages: { example: 'Hello' } })
  )
  api = createApp(createStore(dataFile)).listen(0, '127.0.0.1')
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
  }
})

test('downloads the example and persists a create, edit and delete through the editor', async ({
  page,
}) => {
  const search = page.getByPlaceholder('Please enter key')
  const key = 'messages.phase00'
  const row = page.getByRole('row').filter({ hasText: key })
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true })

  await page.goto(baseURL)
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
  await page.reload()
  await search.fill(key)
  await expect(row.getByRole('cell', { name: '42', exact: true })).toBeVisible()
  const edited = await page.request.get(new URL('/api/resources', baseURL).href)
  expect(await edited.json()).toContainEqual({ key, value: 42 })

  await row.getByRole('button', { name: 'Delete' }).click()
  await confirm.click()
  await expect(row).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('cell', { name: 'messages.example', exact: true })
  ).toBeVisible()
  await expect(row).toHaveCount(0)
  const response = await page.request.get(
    new URL('/api/resources', baseURL).href
  )
  expect(await response.json()).toEqual([
    { key: 'messages.example', value: 'Hello' },
  ])
})

test('handles delayed, empty and unavailable responses, and keeps a conflicting draft', async ({
  page,
}) => {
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
