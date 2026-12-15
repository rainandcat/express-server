/* global document, localStorage */
const path = require('node:path')
const fs = require('node:fs/promises')
const { execFileSync } = require('node:child_process')
const { expect } = require('@playwright/test')

const button = (page, name) => page.getByRole('button', { name, exact: true })
const link = (page, name) => page.getByRole('link', { name, exact: true })
const row = (page, key) => page.getByRole('row').filter({ hasText: key })
// Dwell times set the pace of the clips. Assertions wait for application state.
const hold = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function seed(client, createSettings) {
  await client.project.update({
    where: { id: 'default' },
    data: { name: 'Atlas Commerce' },
  })
  const service = async (role) => {
    const actor = await client.user.findUniqueOrThrow({
      where: { email: role + '@example.test' },
    })
    return createSettings(client, 'default-staging', actor.id)
  }
  const editor = await service('editor')
  const admin = await service('admin')
  const entries = {
    'checkout.banner': 'Free delivery over $75',
    'checkout.express': true,
    'checkout.currencies': ['USD', 'EUR', 'TWD'],
    'delivery.freeThreshold': 75,
    'delivery.regions': ['Taipei', 'Taichung', 'Kaohsiung'],
    'inventory.lowStock': 10,
    'catalog.pageSize': 24,
    'catalog.showRatings': true,
    'catalog.sort': 'Popular',
    'search.suggestions': true,
    'store.currency': 'USD',
    'store.locale': 'en-US',
    'support.hours': '09:00 – 18:00',
    'returns.windowDays': 30,
    'store.navigation': {
      links: ['Shop', 'Collections', 'Sale'],
      featured: 'Spring',
    },
  }
  for (const [key, value] of Object.entries(entries)) {
    const type = typeof value === 'object' ? 'JSON' : value.constructor.name
    await editor.create({ key, type, value })
  }
  await admin.update({ key: 'catalog.pageSize', type: 'Number', value: 48 }, 1)
  await editor.update(
    {
      key: 'store.navigation',
      type: 'JSON',
      value: {
        links: ['Shop', 'Collections', 'New arrivals', 'Gift cards'],
        featured: 'Summer',
      },
    },
    1
  )
  await admin.update(
    { key: 'inventory.lowStock', type: 'Number', value: 12 },
    1
  )
  return Object.keys(entries).length
}

async function capture({
  browser,
  info,
  client,
  baseURL,
  login,
  createSettings,
}) {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  const run = (...args) =>
    execFileSync(
      ffmpeg,
      ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      { stdio: 'inherit' }
    )
  run('-version')
  const total = await seed(client, createSettings)
  const out = (name) => info.outputPath('portfolio', name)
  await fs.mkdir(info.outputPath('portfolio'), { recursive: true })
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: out(name + '.png'), animations: 'disabled' })
  }
  const desktop = { width: 1440, height: 900 }
  async function open(role, route, options = {}) {
    const auth = await browser.newPage()
    await login(auth, role)
    await auth
      .getByLabel('Environment', { exact: true })
      .selectOption({ label: 'Staging' })
    const storageState = await auth.context().storageState()
    await auth.close()
    const viewport = options.viewport || desktop
    const page = await browser.newPage({
      viewport,
      storageState,
      ...(options.record && {
        recordVideo: { dir: info.outputPath('raw'), size: viewport },
      }),
    })
    await page.addInitScript(
      ({ dark, compact }) => {
        localStorage.setItem('config.theme', dark ? 'dark' : 'light')
        localStorage.setItem('config.sidebar', compact ? 'closed' : 'open')
      },
      { dark: !!options.dark, compact: !!options.viewport }
    )
    await page.goto(new URL(route, baseURL).href)
    await expect(page.getByLabel('Environment', { exact: true })).toHaveValue(
      'default-staging'
    )
    return page
  }
  async function finish(page) {
    const video = page.video()
    await page.context().close()
    return video.path()
  }
  const dashboard = await open('Admin', '/dashboard')
  await expect(dashboard.getByLabel('Total settings')).toHaveText(String(total))
  await expect(
    dashboard.getByText('inventory.lowStock', { exact: true })
  ).toBeVisible()
  await shot(dashboard, 'dashboard')
  await button(dashboard, 'Dark theme').click()
  await expect(dashboard.locator('html')).toHaveClass(/dark/)
  await shot(dashboard, 'dark')
  await dashboard.close()

  const page = await open('Editor', '/', { record: true })
  await expect(row(page, 'checkout.banner')).toBeVisible()
  await shot(page, 'settings')
  await hold(1100)
  await link(page, 'Create resource').click()
  const key = 'checkout.timeout'
  await page
    .getByLabel('Resource JSON')
    .fill(JSON.stringify({ key, value: 20 }, null, 2))
  await hold(1400)
  await button(page, 'Save').click()
  await button(page, 'Confirm').click()
  await page.getByPlaceholder('Please enter key').fill(key)
  const item = row(page, key)
  await expect(item).toContainText('20')
  await hold(1000)
  await button(item, 'Quick edit').click()
  await page.getByLabel('Quick edit value').fill('30')
  await hold(1300)
  await button(item, 'Save').click()
  await expect(page.getByText('Saved ' + key + '.')).toBeVisible()
  await expect(item).toContainText('30')
  await hold(1400)
  await button(item, 'Delete').click()
  await hold(1300)
  await button(page, 'Confirm').click()
  await expect(page.getByText('No resources found.')).toBeVisible()
  await hold(1000)
  const crud = await finish(page)

  const edit = '/edit?key=checkout.banner'
  const viewport = { width: 860, height: 800 }
  const [left, right] = await Promise.all(
    [false, true].map((dark) =>
      open('Editor', edit, { dark, record: true, viewport })
    )
  )
  const value = (p) => p.getByLabel('Resource value')
  for (const p of [left, right])
    await expect(value(p)).toHaveValue('Free delivery over $75')
  await hold(1500)
  await value(left).fill('Free delivery over $60')
  await hold(900)
  await value(right).fill('Free weekend delivery')
  await hold(1300)
  await button(left, 'Save').click()
  await expect(
    left.getByText('Saved successfully', { exact: true })
  ).toBeVisible()
  await hold(1600)
  const conflict = right.waitForResponse(
    (r) => r.status() === 409 && r.url().includes('checkout.banner')
  )
  await button(right, 'Save').click()
  await conflict
  await hold(1600)
  await button(right, 'Reload current version').click()
  await expect(
    right.getByRole('status').filter({ hasText: 'Free delivery over $60' })
  ).toBeVisible()
  await expect(value(right)).toHaveValue('Free weekend delivery')
  await hold(2800)
  const [first, second] = await Promise.all([finish(left), finish(right)])

  const admin = await open('Admin', '/history?key=store.navigation', {
    dark: true,
    record: true,
  })
  await expect(admin.getByRole('region', { name: 'After' })).toContainText(
    'Gift cards'
  )
  await hold(1800)
  await shot(admin, 'diff')
  await button(admin, 'Restore earlier version').click()
  await hold(2100)
  await button(admin, 'Confirm restore').click()
  await expect(
    admin.getByText('Version restored.', { exact: true })
  ).toBeVisible()
  await hold(2000)
  await link(admin, 'Audit').click()
  await expect(
    admin.getByText('Restore · store.navigation · V3', { exact: true })
  ).toBeVisible()
  await hold(1600)
  await shot(admin, 'audit')
  await hold(1300)
  const restore = await finish(admin)

  const encode = (name, ...inputs) =>
    run(
      ...inputs,
      '-an',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '18',
      '-movflags',
      '+faststart',
      out(name + '.mp4')
    )
  encode('crud', '-i', crud)
  encode('restore', '-i', restore)
  encode(
    'conflict',
    '-i',
    first,
    '-i',
    second,
    '-filter_complex',
    'hstack=inputs=2:shortest=1'
  )
  run(
    '-i',
    out('conflict.mp4'),
    '-filter_complex',
    'fps=4,scale=1204:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer',
    '-loop',
    '0',
    out('conflict.gif')
  )
  // Publish only after all UI assertions and encodes succeed.
  await fs.cp(
    info.outputPath('portfolio'),
    path.resolve(__dirname, '../docs/demo'),
    { recursive: true }
  )
}

module.exports = { capture }
