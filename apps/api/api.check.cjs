const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { createApp } = require('./app')
const { createStore } = require('./utils/fileAsync')

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'config-'))
  const file = path.join(dir, 'data.json')
  await fs.writeFile(file, '{"menu":["A","B"],"msg":{}}')
  const server = createApp(createStore(file)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await fs.rm(dir, { recursive: true })
  })
  const url = 'http://127.0.0.1:' + server.address().port + '/resources'
  const request = (method, key, value) =>
    fetch(url + (key ? '/' + key : ''), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    })
  return { request, file }
}

test('CRUD persists values and compacts array indexes', async (t) => {
  const { request, file } = await setup(t)
  assert.equal(
    (await request('POST', '', { key: 'msg.count', value: 0 })).status,
    201
  )
  assert.equal((await request('PUT', 'msg.count', { value: 2 })).status, 200)
  assert.equal(JSON.parse(await fs.readFile(file)).msg.count, 2)
  assert.equal((await request('DELETE', 'menu[0]')).status, 204)
  assert.deepEqual(await (await request('GET')).json(), [
    { key: 'menu[0]', value: 'B' },
    { key: 'msg.count', value: 2 },
  ])
})

test('rejects invalid paths, duplicates, missing resources and container edits', async (t) => {
  const { request, file } = await setup(t)
  const before = await fs.readFile(file, 'utf8')
  for (const [key, status] of [
    ['menu[0]', 409],
    ['msg..a', 400],
    ['missing.a', 404],
    ['menu[4]', 400],
    ['__proto__.test', 400],
  ]) {
    assert.equal((await request('POST', '', { key, value: 1 })).status, status)
  }
  assert.equal((await request('PUT', 'menu', { value: 1 })).status, 409)
  assert.equal((await request('PUT', 'menu[0]', {})).status, 400)
  assert.equal((await request('DELETE', 'missing')).status, 404)
  assert.equal(await fs.readFile(file, 'utf8'), before)
})

test('concurrent creates survive a rejected request', async (t) => {
  const { request, file } = await setup(t)
  const create = (i) => request('POST', '', { key: 'msg.k' + i, value: i })
  const responses = await Promise.all([
    ...Array.from({ length: 12 }, (_, i) => create(i)),
    create(0),
  ])
  assert.equal(responses.filter((r) => r.status === 409).length, 1)
  assert.equal((await create(12)).status, 201)
  const { msg } = JSON.parse(await fs.readFile(file))
  for (let i = 0; i <= 12; i++) assert.equal(msg['k' + i], i)
})

test('failed replacement returns 500 and leaves original data intact', async (t) => {
  const { request, file } = await setup(t)
  const original = fs.rename
  t.mock.method(fs, 'rename', async (src, dest) => {
    if (dest === file) throw new Error('Simulated write failure')
    return original(src, dest)
  })
  t.mock.method(console, 'error', () => {})
  assert.equal((await request('DELETE', 'menu[0]')).status, 500)
  assert.deepEqual(JSON.parse(await fs.readFile(file)).menu, ['A', 'B'])
  assert.deepEqual(await fs.readdir(path.dirname(file)), ['data.json'])
})
