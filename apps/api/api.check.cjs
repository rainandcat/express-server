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

function testClient() {
  if (!process.env.TEST_DATABASE_URL)
    throw new Error('Use the root npm run test:http command.')
  return new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
}

async function start(t, client, id) {
  const server = createApp(createRepository(client, id)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = () =>
    server.listening
      ? new Promise((resolve) => server.close(resolve))
      : undefined
  t.after(close)
  const url = 'http://127.0.0.1:' + server.address().port + '/resources'
  const request = (method, key, value) =>
    fetch(url + (key ? '/' + encodeURIComponent(key) : ''), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    })
  return { request, close }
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
  const { request, close } = await start(t, client, id)
  return { client, id, request, close }
}

test('CRUD persists values across API instances and compacts array indexes', async (t) => {
  const { client, id, request, close } = await setup(t)
  assert.equal(
    (await request('POST', '', { key: 'msg.count', value: 0 })).status,
    201
  )
  assert.equal((await request('PUT', 'msg.count', { value: 2 })).status, 200)
  assert.equal((await request('DELETE', 'menu[0]')).status, 204)
  await close()
  const restarted = testClient()
  t.after(() => restarted.$disconnect())
  const { request: readAfterRestart } = await start(t, restarted, id)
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
