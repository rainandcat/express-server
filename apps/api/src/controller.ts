import path from 'node:path'
import { Router, type RequestHandler } from 'express'
import type { UpdateMethod } from './legacyData'
import type { createResourceService } from './service'
import type { createAuth } from './auth'

export function createRoutes(
  service: ReturnType<typeof createResourceService>,
  auth: ReturnType<typeof createAuth>
) {
  const router = Router()
  const readers = auth.authorize('Viewer', 'Editor', 'Admin')
  const writers = auth.authorize('Editor', 'Admin')
  router.get('/', (_req, res) => {
    res.send('JSON Config Manager API')
  })
  router.get('/download/example', writers, (_req, res) => {
    res.download(path.resolve(__dirname, '../file/example.xlsx'))
  })
  router.get('/resources', readers, async (_req, res, next) => {
    try {
      res.json(await service.list())
    } catch (error) {
      next(error)
    }
  })
  const change =
    (method: UpdateMethod): RequestHandler =>
    async (req, res, next) => {
      try {
        const key = method === 'POST' ? req.body?.key : req.params.key
        const value = req.body?.value
        await service.change(method, key, value)
        if (method === 'DELETE') res.status(204).end()
        else res.status(method === 'POST' ? 201 : 200).json({ key, value })
      } catch (error) {
        next(error)
      }
    }
  router.post('/resources', writers, change('POST'))
  router.put('/resources/:key', writers, change('PUT'))
  router.delete('/resources/:key', writers, change('DELETE'))
  return router
}
