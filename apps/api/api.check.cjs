const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { randomUUID, createHash } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { createApp } = require('./dist/app')
const { createRepository, seedDatabase } = require('./dist/repository')
const { importJsonFile, compareJsonFile } = require('./dist/database')
const { ensureUser } = require('./dist/auth')
const password = 'config-test-password'

function testClient() {
  if (!process.env.TEST_DATABASE_URL)
    throw new Error('Use the root npm run test:http command.')
  return new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
}

async function start(t, client, id, account) {
  const server = createApp(createRepository(client, id), client, id).listen(
    0,
    '127.0.0.1'
  )
  await once(server, 'listening')
  const close = () =>
    server.listening
      ? new Promise((resolve) => server.close(resolve))
      : undefined
  t.after(close)
  const base = 'http://127.0.0.1:' + server.address().port
  let token
  if (account) {
    const response = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account.email, password }),
    })
    assert.equal(response.status, 200)
    token = (await response.json()).accessToken
  }
  const request = (method, key, value) =>
    fetch(base + '/resources' + (key ? '/' + encodeURIComponent(key) : ''), {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(value),
    })
  return { request, close, base }
}

async function setup(t) {
  const client = testClient()
  t.after(() => client.$disconnect())
  const id = randomUUID()
  await client.project.create({ data: { id, name: 'Test project' } })
  await client.environment.create({
    data: {
      id,
      projectId: id,
      name: 'Development',
      document: { create: { data: { menu: ['A', 'B'], msg: {} } } },
    },
  })
  const account = await ensureUser(client, id + '@example.test', password)
  await client.membership.create({
    data: { projectId: id, userId: account.id, role: 'Editor' },
  })
  const { request, close, base } = await start(t, client, id, account)
  return { client, id, account, request, close, base }
}

test('CRUD persists values across API instances and compacts array indexes', async (t) => {
  const { client, id, account, request, close } = await setup(t)
  assert.equal(
    (await request('POST', '', { key: 'msg.count', value: 0 })).status,
    201
  )
  assert.equal((await request('PUT', 'msg.count', { value: 2 })).status, 200)
  assert.equal((await request('DELETE', 'menu[0]')).status, 204)
  await close()
  const restarted = testClient()
  t.after(() => restarted.$disconnect())
  const { request: readAfterRestart } = await start(t, restarted, id, account)
  const rows = await (await readAfterRestart('GET')).json()
  assert.deepEqual(
    rows.sort((left, right) => left.key.localeCompare(right.key)),
    [
      { key: 'menu[0]', value: 'B' },
      { key: 'msg.count', value: 2 },
    ]
  )
  assert.equal(
    await client.configDocument.count({ where: { environmentId: id } }),
    1
  )
})

test('rejects invalid paths, duplicates, missing resources and container edits', async (t) => {
  const { request } = await setup(t)
  const before = await (await request('GET')).json()
  for (const [key, status] of [
    ['menu[0]', 409],
    ['msg..a', 400],
    ['missing.a', 404],
    ['menu[4]', 400],
  ]) {
    const response = await request('POST', '', { key, value: 1 })
    assert.equal(response.status, status)
    assert.equal(typeof (await response.json()).error, 'string')
  }
  assert.equal((await request('PUT', 'menu', { value: 1 })).status, 409)
  assert.equal((await request('PUT', 'menu[0]', {})).status, 400)
  assert.equal((await request('DELETE', 'missing')).status, 404)
  assert.deepEqual(await (await request('GET')).json(), before)
})

test('concurrent writes serialize and preserve every unique key', async (t) => {
  const { request } = await setup(t)
  const create = (i) => request('POST', '', { key: 'msg.k' + i, value: i })
  const responses = await Promise.all([
    ...Array.from({ length: 12 }, (_, i) => create(i)),
    create(0),
  ])
  assert.equal(
    responses.filter((response) => response.status === 201).length,
    12
  )
  assert.equal(
    responses.filter((response) => response.status === 409).length,
    1
  )
  const rows = await (await request('GET')).json()
  for (let i = 0; i < 12; i++)
    assert.deepEqual(
      rows.find(({ key }) => key === 'msg.k' + i),
      { key: 'msg.k' + i, value: i }
    )
})

test('database write failure returns 500 and the transaction keeps all original data', async (t) => {
  const { client, request } = await setup(t)
  const before = await (await request('GET')).json()
  await client.$executeRaw`ALTER TABLE "ConfigDocument" ADD CONSTRAINT "test_menu_size" CHECK (NOT ("data" ? 'menu') OR jsonb_array_length("data"->'menu') = 2) NOT VALID`
  try {
    const response = await request('DELETE', 'menu[0]')
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), {
      error: 'Could not access configuration.',
    })
    assert.deepEqual(await (await request('GET')).json(), before)
  } finally {
    await client.$executeRaw`ALTER TABLE "ConfigDocument" DROP CONSTRAINT "test_menu_size"`
  }
  assert.equal((await request('DELETE', 'menu[0]')).status, 204)
})

test('seed and import are idempotent and malformed input leaves the database intact', async (t) => {
  const client = testClient()
  t.after(() => client.$disconnect())
  await seedDatabase(client)
  await seedDatabase(client)
  assert.equal(await client.project.count({ where: { id: 'default' } }), 1)
  assert.equal(
    await client.environment.count({ where: { projectId: 'default' } }),
    3
  )
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'config-import-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const original = path.join(__dirname, 'mockData/DB.json')
  const filename = path.join(dir, 'DB.json')
  const hash = async (file) =>
    createHash('sha256')
      .update(await fs.readFile(file))
      .digest('hex')
  const before = await hash(original)
  await fs.copyFile(original, filename)
  await fs.writeFile(path.join(dir, 'invalid.json'), '{"messages":')
  await assert.rejects(
    importJsonFile(client, path.join(dir, 'invalid.json')),
    /Invalid JSON/
  )
  assert.deepEqual(await createRepository(client).read(), {})
  assert.equal(await importJsonFile(client, filename), true)
  assert.equal(await importJsonFile(client, filename), false)
  assert.equal(await compareJsonFile(client, filename), 13)
  assert.equal(await hash(original), before)
  assert.equal(await hash(filename), before)
})

test('session expiry, refresh rotation, revocation and project roles are enforced by HTTP', async (t) => {
  const { client, id, account, base } = await setup(t)
  const viewer = await ensureUser(client, id + '-viewer@example.test', password)
  const admin = await ensureUser(client, id + '-admin@example.test', password)
  for (const [user, role] of [
    [viewer, 'Viewer'],
    [admin, 'Admin'],
  ]) {
    await client.membership.create({
      data: { projectId: id, userId: user.id, role },
    })
  }
  const send = (url, method = 'GET', body, token, cookie) =>
    fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    })
  const login = (user, secret = password) =>
    send('/auth/login', 'POST', { email: user.email, password: secret })
  const cookieOf = (response) =>
    response.headers.get('set-cookie').split(';')[0]
  assert.equal((await login(account, 'incorrect')).status, 401)
  assert.notEqual(account.passwordHash, password)
  assert.equal((await send('/resources')).status, 401)
  const viewerToken = (await (await login(viewer)).json()).accessToken
  assert.equal(
    (await send('/resources', 'GET', undefined, viewerToken)).status,
    200
  )
  assert.equal(
    (await send('/resources', 'POST', { key: 'msg.x', value: 0 }, viewerToken))
      .status,
    403
  )
  assert.equal(
    (await send('/download/example', 'GET', undefined, viewerToken)).status,
    403
  )
  const active = await login(account)
  const oldCookie = cookieOf(active)
  assert.match(active.headers.get('set-cookie'), /HttpOnly/)
  const editorToken = (await active.json()).accessToken
  assert.equal(
    (
      await send(
        '/members',
        'PUT',
        { email: viewer.email, role: 'Editor' },
        editorToken
      )
    ).status,
    403
  )
  const adminToken = (await (await login(admin)).json()).accessToken
  assert.equal(
    (await send('/members', 'GET', undefined, adminToken)).status,
    200
  )
  assert.equal(
    (
      await send(
        '/members',
        'PUT',
        { email: viewer.email, role: 'Editor' },
        adminToken
      )
    ).status,
    200
  )
  assert.equal(
    (await send('/resources', 'POST', { key: 'msg.x', value: 0 }, viewerToken))
      .status,
    201
  )

  await client.session.updateMany({
    where: { userId: account.id },
    data: { accessUntil: new Date(0) },
  })
  assert.equal(
    (await send('/resources', 'GET', undefined, editorToken)).status,
    401
  )
  const refreshed = await send(
    '/auth/refresh',
    'POST',
    undefined,
    undefined,
    oldCookie
  )
  assert.equal(refreshed.status, 200)
  const newCookie = cookieOf(refreshed)
  const newToken = (await refreshed.json()).accessToken
  assert.notEqual(newCookie, oldCookie)
  assert.equal(
    (await send('/auth/refresh', 'POST', undefined, undefined, oldCookie))
      .status,
    401
  )
  assert.equal(
    (await send('/resources', 'GET', undefined, newToken)).status,
    200
  )
  assert.equal(
    (await send('/auth/logout', 'POST', undefined, newToken, newCookie)).status,
    204
  )
  assert.equal(
    (await send('/auth/refresh', 'POST', undefined, undefined, newCookie))
      .status,
    401
  )
})
