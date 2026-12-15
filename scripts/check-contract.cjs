const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { parse } = require('yaml')
const { createApp } = require('../apps/api/dist/app')
const requireApi = createRequire(
  path.resolve(__dirname, '../apps/api/package.json')
)
const { PrismaClient } = requireApi('@prisma/client')

const spec = parse(
  fs.readFileSync(
    path.resolve(__dirname, '../packages/contracts/openapi.yaml'),
    'utf8'
  )
)
const methods = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
])
const documented = []
for (const [route, operations] of Object.entries(spec.paths)) {
  for (const [method, operation] of Object.entries(operations)) {
    if (!methods.has(method)) continue
    assert.ok(
      operation.operationId,
      method + ' ' + route + ' needs an operation ID'
    )
    assert.ok(
      Object.keys(operation.responses).some((key) => /^2\d\d$/.test(key)),
      'Missing successful response for ' + route
    )
    for (const [, name] of route.matchAll(/\{([^}]+)\}/g)) {
      const parameters = [
        ...(operations.parameters ?? []),
        ...(operation.parameters ?? []),
      ]
      assert.ok(
        parameters.some(
          (parameter) =>
            parameter.in === 'path' &&
            parameter.name === name &&
            parameter.required
        ),
        'Missing path parameter ' + name
      )
    }
    documented.push(method + ' ' + route)
  }
}

function checkRefs(value) {
  if (!value || typeof value !== 'object') return
  if ('$ref' in value) {
    assert.ok(
      value.$ref.startsWith('#/'),
      'Only local contract references are expected'
    )
    const segments = value.$ref
      .slice(2)
      .split('/')
      .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
    assert.ok(
      segments.reduce((node, segment) => node?.[segment], spec),
      'Unresolved contract reference ' + value.$ref
    )
  }
  for (const child of Object.values(value)) checkRefs(child)
}

function collect(layers) {
  return layers.flatMap(({ route, handle }) => {
    if (route) {
      const normalized = route.path.replace(/:([\w]+)/g, '{$1}')
      return Object.keys(route.methods).map(
        (method) => method + ' ' + normalized
      )
    }
    return handle.stack ? collect(handle.stack) : []
  })
}

const client = new PrismaClient()
const app = createApp(client)
const implemented = collect(app._router.stack)
checkRefs(spec)
assert.deepEqual(
  documented.sort(),
  implemented.sort(),
  'OpenAPI and Express routes differ'
)
console.log(
  'OpenAPI matches ' +
    documented.length +
    ' Express operations, with all local references and path parameters resolved'
)
