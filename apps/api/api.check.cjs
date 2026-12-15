const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { randomUUID, createHash } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { createApp } = require('./dist/app')
const { ensureUser } = require('./dist/auth')
const { createRepository, seedDatabase } = require('./dist/repository')
const { importJsonFile, compareJsonFile } = require('./dist/database')
const password = 'config-test-password'

test('history snapshots, restore, filtered audit and transaction rollback stay consistent', async (t) => {
  const data = await setup(t)
  const { send, editor, admin, viewer, settings, scope, client, accounts } =
    data
  const history = settings + '/greeting/history'
  const restore = settings + '/greeting/restore'
  const events = scope + '/audit'
  assert.equal((await data.create('greeting', 'Hello')).status, 201)
  const repeated = await data.put('greeting', {
    type: 'String',
    value: 'Hello',
    version: 1,
  })
  assert.equal((await repeated.json()).version, 1)
  assert.equal(
    (
      await data.put('greeting', {
        type: 'JSON',
        value: { nested: [false, 0] },
        version: 1,
      })
    ).status,
    200
  )
  assert.equal(
    (await data.put('greeting', { type: 'String', value: 'World', version: 2 }))
      .status,
    200
  )
  const revisions = await (await send(history, 'GET', undefined, viewer)).json()
  assert.deepEqual(
    revisions.map(({ version, type, value }) => [version, type, value]),
    [
      [3, 'String', 'World'],
      [2, 'JSON', { nested: [false, 0] }],
      [1, 'String', 'Hello'],
    ]
  )
  assert.ok(
    revisions.every(
      (revision) =>
        revision.actor === accounts.Editor.email && revision.createdAt
    )
  )
  for (const token of [editor, viewer]) {
    assert.equal(
      (await send(restore, 'POST', { version: 3, targetVersion: 1 }, token))
        .status,
      403
    )
    assert.equal((await send(events, 'GET', undefined, token)).status, 403)
  }
  assert.equal(
    (await send(restore, 'POST', { version: 2, targetVersion: 1 }, admin))
      .status,
    409
  )
  const restored = await send(
    restore,
    'POST',
    { version: 3, targetVersion: 1 },
    admin
  )
  assert.equal(restored.status, 200)
  assert.deepEqual(await restored.json(), {
    key: 'greeting',
    type: 'String',
    value: 'Hello',
    version: 4,
  })
  const after = await (await send(history, 'GET', undefined, viewer)).json()
  assert.deepEqual(after.slice(1), revisions)
  const since = encodeURIComponent(new Date(Date.now() - 60000).toISOString())
  const found = await (
    await send(
      events +
        '?action=Restore&actor=' +
        encodeURIComponent(accounts.Admin.email) +
        '&since=' +
        since,
      'GET',
      undefined,
      admin
    )
  ).json()
  assert.equal(found.total, 1)
  assert.deepEqual(Object.keys(found.rows[0]).sort(), [
    'action',
    'actor',
    'createdAt',
    'id',
    'key',
    'version',
  ])
  await client.$executeRaw`ALTER TABLE "AuditEvent" ADD CONSTRAINT "test_audit_fail" CHECK ("key" <> 'greeting') NOT VALID`
  try {
    const failure = await data.put('greeting', {
      type: 'String',
      value: 'Rollback',
      version: 4,
    })
    assert.equal(failure.status, 500)
    assert.deepEqual((await data.list())[0], {
      key: 'greeting',
      type: 'String',
      value: 'Hello',
      version: 4,
    })
    assert.deepEqual(
      await (await send(history, 'GET', undefined, viewer)).json(),
      after
    )
    assert.equal(
      (await (await send(events, 'GET', undefined, admin)).json()).total,
      4
    )
  } finally {
    await client.$executeRaw`ALTER TABLE "AuditEvent" DROP CONSTRAINT "test_audit_fail"`
  }
  assert.equal(
    (await send(settings + '/greeting', 'DELETE', { version: 4 }, editor))
      .status,
    204
  )
  assert.equal(
    (await (await send(history, 'GET', undefined, viewer)).json())[0].deleted,
    true
  )
  const batch = {
    format: 1,
    settings: [
      { key: 'one', type: 'Number', value: 0 },
      { key: 'two', type: 'Boolean', value: false },
    ],
  }
  assert.equal(
    (await send(scope + '/import', 'POST', batch, editor)).status,
    200
  )
  for (const key of ['one', 'two']) {
    const entry = await (
      await send(settings + '/' + key + '/history', 'GET', undefined, viewer)
    ).json()
    assert.equal(entry[0].action, 'Import')
  }
})

function testClient() {
  if (!process.env.TEST_DATABASE_URL)
    throw new Error('Use the root npm run test:http command.')
  return new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
}

async function start(t, client) {
  const server = createApp(client).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = () =>
    server.listening
      ? new Promise((resolve) => server.close(resolve))
      : undefined
  t.after(close)
  const base = 'http://127.0.0.1:' + server.address().port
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
  return { close, send, login }
}

async function setup(t) {
  const client = testClient()
  t.after(() => client.$disconnect())
  const id = randomUUID()
  const production = randomUUID()
  const otherProject = randomUUID()
  const otherEnvironment = randomUUID()
  for (const [projectId, environments] of [
    [
      id,
      [
        [id, 'Staging'],
        [production, 'Production'],
      ],
    ],
    [otherProject, [[otherEnvironment, 'Staging']]],
  ]) {
    await client.project.create({
      data: {
        id: projectId,
        name: projectId,
        environments: {
          create: environments.map(([id, name]) => ({ id, name })),
        },
      },
    })
  }
  const accounts = {}
  for (const role of ['Admin', 'Editor', 'Viewer']) {
    const user = await ensureUser(
      client,
      id + '-' + role + '@example.test',
      password
    )
    accounts[role] = user
    await client.membership.create({
      data: { projectId: id, userId: user.id, role },
    })
  }
  await client.membership.create({
    data: { projectId: otherProject, userId: accounts.Admin.id, role: 'Admin' },
  })
  const { send, close, login } = await start(t, client)
  const editor = (await (await login(accounts.Editor)).json()).accessToken
  const admin = (await (await login(accounts.Admin)).json()).accessToken
  const viewer = (await (await login(accounts.Viewer)).json()).accessToken
  const scope = '/projects/' + id + '/environments/' + id
  const settings = scope + '/settings'
  const put = (key, body, token = editor) =>
    send(settings + '/' + key, 'PUT', body, token)
  const create = (
    key,
    value,
    type = typeof value === 'number' ? 'Number' : 'String'
  ) => send(settings, 'POST', { key, value, type }, editor)
  const list = async (root = scope, token = editor, query = '') =>
    (
      await (
        await send(root + '/settings' + query, 'GET', undefined, token)
      ).json()
    ).rows
  return {
    client,
    id,
    close,
    send,
    login,
    accounts,
    editor,
    admin,
    viewer,
    scope,
    settings,
    put,
    create,
    list,
    production: '/projects/' + id + '/environments/' + production,
    other: '/projects/' + otherProject + '/environments/' + otherEnvironment,
  }
}

test('typed values persist across API restart and pagination is stable', async (t) => {
  const data = await setup(t)
  const values = [
    ['example.empty', '', 'String'],
    ['example.zero', 0, 'Number'],
    ['example.false', false, 'Boolean'],
    ['example.json', { nested: [null, { x: 1 }] }, 'JSON'],
  ]
  for (const args of values)
    assert.equal((await data.create(...args)).status, 201)
  assert.equal((await data.create('example.zero', 1)).status, 409)
  assert.equal((await data.create('example.bad', '12', 'Number')).status, 400)
  assert.equal((await data.create('example.invalid..path', 1)).status, 400)
  assert.equal(
    (
      await data.put('example.missing', {
        value: 1,
        type: 'Number',
        version: 1,
      })
    ).status,
    404
  )
  const first = await data.list(data.scope, data.editor, '?size=2')
  const second = await data.list(data.scope, data.editor, '?size=2&page=2')
  assert.equal(new Set([...first, ...second].map(({ key }) => key)).size, 4)
  await data.close()
  const restarted = testClient()
  t.after(() => restarted.$disconnect())
  const { send } = await start(t, restarted)
  const response = await send(data.settings, 'GET', undefined, data.editor)
  assert.equal(response.status, 200)
  const { rows } = await response.json()
  for (const [key, value, type] of values)
    assert.deepEqual(
      rows.find((row) => row.key === key),
      { key, value, type, version: 1 }
    )
})

test('scope and version isolate Staging from Production, other projects, and stale clients', async (t) => {
  const data = await setup(t)
  assert.equal(
    (await data.send('/projects', 'POST', { name: 'Denied' }, data.editor))
      .status,
    403
  )
  const createdProject = await data.send(
    '/projects',
    'POST',
    { name: 'Project C' },
    data.admin
  )
  assert.equal(createdProject.status, 201)
  const project = await createdProject.json()
  const environments = '/projects/' + project.id + '/environments'
  assert.equal(
    (await (await data.send(environments, 'GET', undefined, data.admin)).json())
      .length,
    3
  )
  assert.equal(
    (await data.send(environments, 'POST', { name: 'QA' }, data.admin)).status,
    201
  )
  assert.equal((await data.create('greeting', 'Hello')).status, 201)
  for (const [scope, value] of [
    [data.production, 'production'],
    [data.other, 'other'],
  ]) {
    assert.equal(
      (
        await data.send(
          scope + '/settings',
          'POST',
          { key: 'greeting', type: 'String', value },
          data.admin
        )
      ).status,
      201
    )
  }
  const body = { type: 'String', value: 'World', version: 1 }
  assert.equal((await data.put('greeting', body)).status, 200)
  assert.equal(
    (await data.put('greeting', { ...body, value: 'stale' })).status,
    409
  )
  assert.equal((await data.list())[0].value, 'World')
  assert.equal((await data.list(data.production))[0].value, 'production')
  assert.equal((await data.list(data.other, data.admin))[0].value, 'other')
  assert.equal(
    (await data.send(data.other + '/settings', 'GET', undefined, data.editor))
      .status,
    403
  )
  assert.equal(
    (await data.send('/resources', 'GET', undefined, data.admin)).status,
    404
  )
})

test('batch import and export round-trip with all-or-nothing validation', async (t) => {
  const data = await setup(t)
  assert.equal((await data.create('greeting', false, 'Boolean')).status, 201)
  const exportResponse = await data.send(
    data.scope + '/export',
    'GET',
    undefined,
    data.editor
  )
  const document = await exportResponse.json()
  const preview = await data.send(
    data.production + '/import?preview=true',
    'POST',
    document,
    data.editor
  )
  assert.deepEqual(await preview.json(), { errors: [], count: 1 })
  assert.deepEqual(await data.list(data.production), [])
  assert.equal(
    (
      await data.send(
        data.production + '/import',
        'POST',
        document,
        data.editor
      )
    ).status,
    200
  )
  assert.deepEqual(
    await (
      await data.send(
        data.production + '/export',
        'GET',
        undefined,
        data.editor
      )
    ).json(),
    document
  )
  const invalid = {
    format: 1,
    settings: [
      { key: 'valid', type: 'Number', value: 1 },
      { key: 'greeting', type: 'Boolean', value: true },
    ],
  }
  const rejected = await data.send(
    data.production + '/import',
    'POST',
    invalid,
    data.editor
  )
  assert.equal(rejected.status, 409)
  assert.equal((await rejected.json()).errors[0].row, 2)
  assert.equal((await data.list(data.production)).length, 1)
  assert.equal(
    (await data.send(data.scope + '/export', 'GET', undefined, data.viewer))
      .status,
    403
  )
  assert.equal(
    (await data.send(data.scope + '/import', 'POST', document, data.viewer))
      .status,
    403
  )
})

test('concurrent writes preserve each key and failed transactions preserve the stored value', async (t) => {
  const data = await setup(t)
  const responses = await Promise.all(
    [0, 1, 2, 3, 4, 0].map((index) => data.create('p' + index, index))
  )
  assert.equal(
    responses.filter((response) => response.status === 201).length,
    5
  )
  assert.equal(
    responses.filter((response) => response.status === 409).length,
    1
  )
  await data.client
    .$executeRaw`ALTER TABLE "Setting" ADD CONSTRAINT "test_display" CHECK ("displayValue" <> 'reject') NOT VALID`
  try {
    const failed = await data.put('p0', {
      type: 'String',
      value: 'reject',
      version: 1,
    })
    assert.equal(failed.status, 500)
    assert.deepEqual(await failed.json(), {
      error: 'Could not access configuration.',
    })
    assert.deepEqual((await data.list())[0], {
      key: 'p0',
      value: 0,
      type: 'Number',
      version: 1,
    })
  } finally {
    await data.client
      .$executeRaw`ALTER TABLE "Setting" DROP CONSTRAINT "test_display"`
  }
})

test('seed and legacy import are idempotent and malformed input leaves the database intact', async (t) => {
  const client = testClient()
  t.after(() => client.$disconnect())
  await seedDatabase(client)
  await seedDatabase(client)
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

test('session expiry, refresh rotation, revocation and project roles are enforced', async (t) => {
  const { send, login, client, settings, id, accounts, admin, editor, viewer } =
    await setup(t)
  const projectMembers = '/projects/' + id + '/members'
  const cookieOf = (response) =>
    response.headers.get('set-cookie').split(';')[0]
  assert.equal((await login(accounts.Editor, 'incorrect')).status, 401)
  assert.notEqual(accounts.Editor.passwordHash, password)
  assert.equal((await send(settings)).status, 401)
  assert.equal((await send(settings, 'GET', undefined, viewer)).status, 200)
  assert.equal(
    (
      await send(
        settings,
        'POST',
        { key: 'x', type: 'Number', value: 0 },
        viewer
      )
    ).status,
    403
  )
  assert.equal(
    (
      await send(
        projectMembers,
        'PUT',
        { email: accounts.Viewer.email, role: 'Editor' },
        editor
      )
    ).status,
    403
  )
  assert.equal(
    (
      await send(
        projectMembers,
        'PUT',
        { email: accounts.Viewer.email, role: 'Editor' },
        admin
      )
    ).status,
    200
  )
  assert.equal(
    (
      await send(
        settings,
        'POST',
        { key: 'x', type: 'Number', value: 0 },
        viewer
      )
    ).status,
    201
  )
  const active = await login(accounts.Editor)
  const oldCookie = cookieOf(active)
  assert.match(active.headers.get('set-cookie'), /HttpOnly/)
  const editorToken = (await active.json()).accessToken
  await client.session.updateMany({
    where: { userId: accounts.Editor.id },
    data: { accessUntil: new Date(0) },
  })
  assert.equal(
    (await send(settings, 'GET', undefined, editorToken)).status,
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
  assert.equal((await send(settings, 'GET', undefined, newToken)).status, 200)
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
