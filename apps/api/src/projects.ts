import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { Router, type RequestHandler } from 'express'
import type { createAuth } from './auth'
import { ResourceError } from './resourceError'
import { createSettings, settingInput, versionInput } from './settings'
import { readAudit, readHistory } from './history'

function label(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) {
    throw new ResourceError(400, 'Enter a name up to 100 characters.')
  }
  return value.trim()
}

function text(value: unknown) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > 256)
    throw new ResourceError(400, 'Invalid search filter.')
  return value
}

function integer(value: unknown, fallback: number, max: number) {
  const numeric = value === undefined ? fallback : Number(value)
  if (!Number.isInteger(numeric) || numeric < 1 || numeric > max)
    throw new ResourceError(400, 'Invalid pagination.')
  return numeric
}

function run(action: RequestHandler): RequestHandler {
  return async (req, res, next) => {
    try {
      await action(req, res, next)
    } catch (error) {
      next(error)
    }
  }
}

export function projectRoutes(
  client: PrismaClient,
  auth: ReturnType<typeof createAuth>
) {
  const router = Router()
  const readers = auth.authorize('Viewer', 'Editor', 'Admin')
  const writers = auth.authorize('Editor', 'Admin')
  const admins = auth.authorize('Admin')
  const scope = '/projects/:projectId/environments'
  const environment = scope + '/:environmentId'
  const settings = environment + '/settings'

  const validScope: RequestHandler = run(async (req, _res, next) => {
    const found = await client.environment.findFirst({
      where: { id: req.params.environmentId, projectId: req.params.projectId },
      select: { id: true },
    })
    if (!found) throw new ResourceError(404, 'Environment not found.')
    next()
  })

  router.get(
    '/projects',
    run(async (req, res) => {
      const identity = await auth.identity(req)
      const memberships = await client.membership.findMany({
        where: { userId: identity.id },
        include: { project: true },
        orderBy: { project: { name: 'asc' } },
      })
      res.json(memberships.map(({ project, role }) => ({ ...project, role })))
    })
  )
  router.post(
    '/projects',
    run(async (req, res) => {
      const identity = await auth.identity(req)
      if (
        !(await client.membership.findFirst({
          where: { userId: identity.id, role: 'Admin' },
        }))
      ) {
        throw new ResourceError(403, 'This action is not allowed.')
      }
      const id = randomUUID()
      const project = await client.project.create({
        data: {
          id,
          name: label(req.body?.name),
          members: { create: { userId: identity.id, role: 'Admin' } },
          environments: {
            create: ['Development', 'Staging', 'Production'].map((name) => ({
              id: randomUUID(),
              name,
            })),
          },
        },
      })
      res.status(201).json({ ...project, role: 'Admin' })
    })
  )
  router.get(
    scope,
    readers,
    run(async (req, res) => {
      res.json(
        await client.environment.findMany({
          where: { projectId: req.params.projectId },
          orderBy: { name: 'asc' },
          select: { id: true, name: true },
        })
      )
    })
  )
  router.post(
    scope,
    admins,
    run(async (req, res) => {
      const name = label(req.body?.name)
      try {
        res.status(201).json(
          await client.environment.create({
            data: { id: randomUUID(), projectId: req.params.projectId, name },
          })
        )
      } catch (issue) {
        if (
          typeof issue === 'object' &&
          issue &&
          'code' in issue &&
          issue.code === 'P2002'
        ) {
          throw new ResourceError(409, 'Environment name already exists.')
        }
        throw issue
      }
    })
  )
  router.get(
    environment + '/example',
    writers,
    validScope,
    run(async (_req, res) => {
      res.download(
        require('node:path').resolve(__dirname, '../file/example.xlsx')
      )
    })
  )
  router.get(
    settings,
    readers,
    validScope,
    run(async (req, res) => {
      const service = createSettings(client, req.params.environmentId)
      res.json(
        await service.list(
          text(req.query.q),
          text(req.query.value),
          integer(req.query.page, 1, 100000),
          integer(req.query.size, 25, 100)
        )
      )
    })
  )
  router.get(
    settings + '/:key',
    readers,
    validScope,
    run(async (req, res) => {
      res.json(
        await createSettings(client, req.params.environmentId).get(
          req.params.key
        )
      )
    })
  )
  router.post(
    settings,
    writers,
    validScope,
    run(async (req, res) => {
      res
        .status(201)
        .json(
          await createSettings(
            client,
            req.params.environmentId,
            res.locals.user.id
          ).create(settingInput(req.body))
        )
    })
  )
  router.put(
    settings + '/:key',
    writers,
    validScope,
    run(async (req, res) => {
      const input = settingInput({ ...req.body, key: req.params.key })
      res.json(
        await createSettings(
          client,
          req.params.environmentId,
          res.locals.user.id
        ).update(input, versionInput(req.body?.version))
      )
    })
  )
  router.delete(
    settings + '/:key',
    writers,
    validScope,
    run(async (req, res) => {
      await createSettings(
        client,
        req.params.environmentId,
        res.locals.user.id
      ).remove(req.params.key, versionInput(req.body?.version))
      res.status(204).end()
    })
  )
  router.get(
    environment + '/export',
    writers,
    validScope,
    run(async (req, res) => {
      res.json(
        await createSettings(client, req.params.environmentId).exportAll()
      )
    })
  )
  router.post(
    environment + '/import',
    writers,
    validScope,
    run(async (req, res) => {
      const preview = req.query.preview === 'true'
      const result = await createSettings(
        client,
        req.params.environmentId,
        res.locals.user.id
      ).batch(req.body, preview)
      res.status(result.errors.length && !preview ? 409 : 200).json(result)
    })
  )
  router.get(
    settings + '/:key/history',
    readers,
    validScope,
    run(async (req, res) => {
      res.json(
        await readHistory(client, req.params.environmentId, req.params.key)
      )
    })
  )
  router.post(
    settings + '/:key/restore',
    admins,
    validScope,
    run(async (req, res) => {
      res.json(
        await createSettings(
          client,
          req.params.environmentId,
          res.locals.user.id
        ).restore(
          req.params.key,
          versionInput(req.body?.version),
          versionInput(req.body?.targetVersion)
        )
      )
    })
  )
  router.get(
    environment + '/audit',
    admins,
    validScope,
    run(async (req, res) => {
      res.json(
        await readAudit(
          client,
          req.params.environmentId,
          req.query,
          integer(req.query.page, 1, 100000)
        )
      )
    })
  )
  router.get(
    environment + '/summary',
    readers,
    validScope,
    run(async (req, res) => {
      const rows = await client.setting.groupBy({
        by: ['type'],
        where: { environmentId: req.params.environmentId, deleted: false },
        _count: { _all: true },
      })
      const counts = { String: 0, Number: 0, Boolean: 0, JSON: 0 }
      for (const row of rows) counts[row.type] = row._count._all
      res.json({
        counts,
        total: Object.values(counts).reduce((sum, count) => sum + count, 0),
      })
    })
  )
  return router
}
